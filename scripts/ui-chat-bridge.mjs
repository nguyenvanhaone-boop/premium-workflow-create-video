// "OpenAI cho viết kịch bản" (Studio → Khoá API): n8n's AI agents keep calling
// Gemini through /api/ai/gemini, and when an admin turns this on, plain text
// requests are answered by an OpenAI chat model instead, translated both ways.
// Anything this cannot carry faithfully (speech, images, tools, response
// schemas) still goes to Gemini, and so does every request OpenAI fails.

import {POOL_PLACEHOLDER} from './ui-keys.mjs';

export const DEFAULT_CHAT_MODEL = 'gpt-5-mini';

/** A Gemini generateContent body as OpenAI chat messages, or null when it is not plain text. */
export function geminiToOpenAI(body, model) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.contents)) return null;
  const config = body.generationConfig || {};
  // Speech (TTS), schemas and tools need Gemini's own behaviour.
  if (body.tools?.length || body.toolConfig || config.responseSchema || config.responseJsonSchema || (config.responseModalities || []).some((m) => String(m).toUpperCase() !== 'TEXT') || config.speechConfig) return null;
  const textOf = (parts) => {
    if (!Array.isArray(parts) || parts.some((p) => typeof p?.text !== 'string' || Object.keys(p).some((k) => !['text', 'thought'].includes(k)))) return null;
    return parts.filter((p) => !p.thought).map((p) => p.text).join('');
  };
  const messages = [];
  if (body.systemInstruction) {
    const system = textOf(body.systemInstruction.parts);
    if (system === null) return null;
    if (system) messages.push({role: 'system', content: system});
  }
  for (const turn of body.contents) {
    const text = textOf(turn?.parts);
    if (text === null) return null;
    messages.push({role: turn.role === 'model' ? 'assistant' : 'user', content: text});
  }
  if (!messages.some((m) => m.role === 'user')) return null;
  // Reasoning models (gpt-5, o-series) only take the default temperature and a reasoning effort.
  const reasoning = /^(gpt-5|o\d)/.test(model);
  const out = {model, messages};
  if (!reasoning && typeof config.temperature === 'number') out.temperature = Math.min(2, Math.max(0, config.temperature));
  if (reasoning) out.reasoning_effort = 'low';
  if (Number.isInteger(config.maxOutputTokens) && config.maxOutputTokens > 0) out.max_completion_tokens = config.maxOutputTokens;
  return out;
}

/** An OpenAI chat completion as the Gemini answer the caller expects. */
export function openAIToGemini(json, model) {
  const choice = json?.choices?.[0];
  const text = typeof choice?.message?.content === 'string' ? choice.message.content : '';
  const finish = {stop: 'STOP', length: 'MAX_TOKENS', content_filter: 'SAFETY'}[choice?.finish_reason] || 'STOP';
  return {
    candidates: [{content: {role: 'model', parts: [{text}]}, finishReason: finish, index: 0}],
    usageMetadata: {promptTokenCount: json?.usage?.prompt_tokens || 0, candidatesTokenCount: json?.usage?.completion_tokens || 0, totalTokenCount: json?.usage?.total_tokens || 0},
    modelVersion: `openai/${json?.model || model}`,
  };
}

/**
 * Answers one /api/ai/gemini request with OpenAI when the setting is on and the request is
 * plain text. Returns {status, contentType, body} or null to let the caller send it to Gemini.
 */
export function createChatBridge({store, keyedFetch, env = process.env, log = () => {}}) {
  return async function bridge(pathname, search, raw) {
    const settings = store.settings();
    if (settings.chat !== 'openai') return null;
    const own = env.OPENAI_API_KEY?.trim();
    if (!store.has('openai') && !own) return null;
    const stream = /:streamGenerateContent$/.test(pathname);
    if (!stream && !/:generateContent$/.test(pathname)) return null;
    let body;
    try { body = JSON.parse(Buffer.from(raw).toString('utf8')); } catch { return null; }
    const model = settings.chatModel || DEFAULT_CHAT_MODEL;
    const request = geminiToOpenAI(body, model);
    if (!request) return null;
    try {
      const response = await keyedFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${own || POOL_PLACEHOLDER}`},
        body: JSON.stringify(request), signal: AbortSignal.timeout(240_000),
      });
      if (!response.ok) { log(`OpenAI ${response.status}, dùng Gemini`); return null; }
      const answer = openAIToGemini(await response.json(), model);
      if (!answer.candidates[0].content.parts[0].text) { log('OpenAI trả lời rỗng, dùng Gemini'); return null; }
      // Streaming callers get the whole answer as one event (SSE) or a one-item array.
      if (stream) return new URLSearchParams(search).get('alt') === 'sse'
        ? {status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify(answer)}\r\n\r\n`}
        : {status: 200, contentType: 'application/json', body: JSON.stringify([answer])};
      return {status: 200, contentType: 'application/json', body: JSON.stringify(answer)};
    } catch (error) {
      log(`OpenAI lỗi (${error.message}), dùng Gemini`);
      return null;
    }
  };
}
