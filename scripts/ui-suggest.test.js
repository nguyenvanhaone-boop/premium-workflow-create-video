import {describe, expect, it} from 'vitest';
import {createRateLimit, readSuggestions, suggestBriefs} from './ui-suggest.mjs';

const ok = (data) => ({ok: true, status: 200, json: async () => data});
const fail = (status) => ({ok: false, status, json: async () => ({})});
const groq = (content) => ok({choices: [{message: {content: JSON.stringify(content)}}]});
const written = {suggestions: Array.from({length: 5}, (_, i) => ({angle: `Hướng ${i}`, brief: `Bản mô tả số ${i} đủ dài để dựng phim [1].`, sources: [1, 2, 99]}))};
const wiki = (lang) => ok({query: {pages: {1: {index: 1, title: `Bài ${lang}`, fullurl: `https://${lang}.wikipedia.org/wiki/A`, extract: `Nội dung ${lang}.`}}}});
const paper = ok({results: [{title: 'Sleep study', doi: 'https://doi.org/10.1/x', publication_year: 2024, abstract_inverted_index: {Teens: [0], sleep: [1], less: [2]}, primary_location: {source: {display_name: 'Pediatrics'}}}]});

/** Fake network: answers each host like the real API and records what was asked. */
function network({groqFails = false, geminiFails = false, writeReply = written} = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({url, body: init?.body && JSON.parse(init.body)});
    if (url.includes('api.groq.com')) {
      if (groqFails) return fail(429);
      return groq(JSON.parse(init.body).messages[0].content.startsWith('Trích từ khoá') ? {vi: 'giấc ngủ', en: 'teen sleep'} : writeReply);
    }
    if (url.includes('generativelanguage')) return geminiFails ? fail(429) : ok({candidates: [{content: {parts: [{text: JSON.stringify(written)}]}}]});
    if (url.includes('api.cloudflare.com')) return groq(written);
    if (url.includes('vi.wikipedia')) return wiki('vi');
    if (url.includes('en.wikipedia')) return wiki('en');
    if (url.includes('openalex')) return paper;
    return fail(404);
  };
  return {calls, fetchImpl};
}

describe('AI brief suggestions', () => {
  it('needs the user to write an idea first', async () => {
    await expect(suggestBriefs({idea: '  ab '}, {env: {GROQ_API_KEY: 'k'}, ...network()})).rejects.toMatchObject({status: 400});
  });

  it('researches Wikipedia and OpenAlex, then writes at most four cited briefs', async () => {
    const {calls, fetchImpl} = network();
    const result = await suggestBriefs({idea: 'Mạng xã hội và giấc ngủ học sinh', duration: 60}, {env: {GROQ_API_KEY: 'k'}, fetchImpl});
    expect(calls.find((c) => c.url.includes('vi.wikipedia')).url).toContain(encodeURIComponent('giấc ngủ').replace(/%20/g, '+'));
    expect(calls.find((c) => c.url.includes('openalex')).url).toContain('teen+sleep');
    const prompt = calls.filter((c) => c.url.includes('groq')).at(-1).body.messages[0].content;
    expect(prompt).toContain('Mạng xã hội và giấc ngủ học sinh');
    expect(prompt).toContain('1 phút');
    expect(prompt).toContain('Teens sleep less');
    expect(result.sources.map((s) => s.publisher)).toEqual(['Wikipedia (vi)', 'Wikipedia (en)', 'Pediatrics']);
    expect(result.suggestions).toHaveLength(4);
    expect(result.suggestions[0]).toEqual({angle: 'Hướng 0', brief: 'Bản mô tả số 0 đủ dài để dựng phim.', sources: [result.sources[0], result.sources[1]]});
  });

  it('still answers when a source is down, and falls back to Gemini when Groq fails', async () => {
    const {calls, fetchImpl} = network({groqFails: true});
    const flaky = async (url, init) => url.includes('openalex') ? Promise.reject(new Error('down')) : fetchImpl(url, init);
    const result = await suggestBriefs({idea: 'Ba mẹo học tiếng Anh'}, {env: {GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g'}, fetchImpl: flaky});
    expect(result.suggestions).toHaveLength(4);
    expect(result.sources).toHaveLength(2);
    expect(calls.some((c) => c.url.includes('generativelanguage'))).toBe(true);
  });

  it('uses Cloudflare Workers AI when Groq and Gemini are both out of quota', async () => {
    const {calls, fetchImpl} = network({groqFails: true, geminiFails: true});
    const result = await suggestBriefs({idea: 'Ba mẹo học tiếng Anh'}, {env: {GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 't'}, fetchImpl});
    expect(result.suggestions).toHaveLength(4);
    const cf = calls.filter((c) => c.url.includes('api.cloudflare.com'));
    expect(cf.at(-1).url).toBe('https://api.cloudflare.com/client/v4/accounts/acc/ai/v1/chat/completions');
    expect(cf.at(-1).body.model).toBe('@cf/openai/gpt-oss-120b');
  });

  it('reports a clear error when no model is configured or every model fails', async () => {
    await expect(suggestBriefs({idea: 'Ba mẹo học tiếng Anh'}, {env: {}, ...network()})).rejects.toMatchObject({status: 503});
    await expect(suggestBriefs({idea: 'Ba mẹo học tiếng Anh'}, {env: {GROQ_API_KEY: 'k'}, ...network({writeReply: {nothing: true}})})).rejects.toMatchObject({status: 502});
  });

  it('drops short briefs, unknown sources and citation markers', () => {
    const sources = [{title: 'A', url: 'https://a', publisher: 'Wikipedia (en)'}];
    expect(readSuggestions({suggestions: [{angle: 'A', brief: 'ngắn'}, {brief: 'Thiếu ngủ làm giảm trí nhớ (nguồn [1]) ở tuổi teen [1, 2].', sources: [1, 5]}]}, sources))
      .toEqual([{angle: '', brief: 'Thiếu ngủ làm giảm trí nhớ ở tuổi teen.', sources}]);
  });

  it('limits how often one caller can ask', () => {
    let t = 0;
    const allowed = createRateLimit({limit: 2, windowMs: 1000, now: () => t});
    expect([allowed('a'), allowed('a'), allowed('a'), allowed('b')]).toEqual([true, true, false, true]);
    t = 1500;
    expect(allowed('a')).toBe(true);
  });
});
