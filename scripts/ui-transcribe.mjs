export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_AUDIO_BYTES + 64 * 1024;
export const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const AUDIO_TYPES = new Set([
  'audio/aac', 'audio/flac', 'audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/mpga',
  'audio/ogg', 'audio/opus', 'audio/wav', 'audio/webm', 'audio/x-m4a', 'audio/x-wav',
]);

const failure = (message, status = 400) => Object.assign(new Error(message), {status});

// Whisper invents these YouTube outros when a recording holds only silence,
// noise or music; treat them as "nothing heard" rather than as a brief.
const HALLUCINATIONS = /ghiền mì gõ|subscribe cho kênh|đăng ký kênh|la la school|vietsub/i;

async function readAudioBuffer(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > MAX_MULTIPART_BYTES) throw failure('File âm thanh quá lớn (tối đa 10 MB).', 413);
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}

/** Reads one bounded multipart upload without writing the recording to disk. */
export async function readAudioUpload(req) {
  const contentType = String(req.headers?.['content-type'] || '');
  if (!/^multipart\/form-data\s*;/i.test(contentType)) {
    throw failure('Audio upload phải dùng multipart/form-data.');
  }
  if (Number(req.headers?.['content-length'] || 0) > MAX_MULTIPART_BYTES) {
    throw failure('File âm thanh quá lớn (tối đa 10 MB).', 413);
  }
  const body = await readAudioBuffer(req);
  if (!body.length) throw failure('File âm thanh rỗng.');

  let form;
  try {
    const request = new Request('http://kinora.local/api/transcribe', {method: 'POST', headers: {'content-type': contentType}, body});
    form = await request.formData();
  } catch {
    throw failure('Multipart request không hợp lệ.');
  }
  const files = [...form.getAll('audio'), ...form.getAll('file')];
  if (files.length > 1) throw failure('Chỉ được gửi một file âm thanh.');
  const file = files[0];
  if (!file || typeof file.arrayBuffer !== 'function') throw failure('Thiếu file âm thanh.');
  const mime = String(file.type || '').toLowerCase().split(';', 1)[0];
  if (!AUDIO_TYPES.has(mime)) throw failure('Định dạng âm thanh chưa được hỗ trợ.', 415);
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.length) throw failure('File âm thanh rỗng.');
  if (buffer.length > MAX_AUDIO_BYTES) throw failure('File âm thanh quá lớn (tối đa 10 MB).', 413);
  return {buffer, mime, filename: String(file.name || 'kinora-brief.webm').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'kinora-brief.webm'};
}

function providerFailure(response) {
  if (response.status === 401 || response.status === 403) return failure('Groq chưa chấp nhận yêu cầu. Kiểm tra GROQ_API_KEY.', 502);
  if (response.status === 429) return failure('Groq đang giới hạn lượt gọi. Thử lại sau.', 429);
  if (response.status === 408 || response.status === 504) return failure('Groq phản hồi quá lâu. Thử ghi lại sau.', 504);
  return failure('Groq không thể chuyển giọng nói thành văn bản lúc này.', 502);
}

/** Sends an already validated in-memory recording to Groq Whisper. */
export async function transcribeAudio({buffer, mime, filename}, {env = process.env, fetchImpl = fetch} = {}) {
  const key = String(env.GROQ_API_KEY || '').trim();
  if (!key) throw failure('Chưa cấu hình GROQ_API_KEY trên máy chủ.', 503);
  const form = new FormData();
  form.append('file', new Blob([buffer], {type: mime}), filename || 'kinora-brief.webm');
  form.append('model', String(env.GROQ_STT_MODEL || 'whisper-large-v3-turbo'));
  form.append('language', 'vi');
  form.append('response_format', 'json');
  let response;
  try {
    response = await fetchImpl(GROQ_TRANSCRIBE_URL, {
      method: 'POST',
      headers: {authorization: `Bearer ${key}`},
      body: form,
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw failure('Groq phản hồi quá lâu. Thử ghi lại sau.', 504);
    throw failure('Không kết nối được tới Groq. Thử lại sau.', 502);
  }
  if (!response.ok) throw providerFailure(response);
  let data;
  try { data = await response.json(); } catch { throw failure('Groq trả về dữ liệu không hợp lệ.', 502); }
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text || HALLUCINATIONS.test(text)) throw failure('Không nghe rõ nội dung. Thử nói gần microphone hơn rồi ghi lại.', 422);
  return {text};
}

export async function transcribeRequest(req, options) {
  return transcribeAudio(await readAudioUpload(req), options);
}
