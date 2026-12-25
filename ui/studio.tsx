import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, Check, ChevronLeft, ChevronRight, CircleAlert, Clapperboard, Download, ExternalLink, FileText, LoaderCircle, Mic, MicOff, Paperclip, Pause, Play, RotateCcw, ScrollText, Square, Sparkles, Volume2, VolumeX, X} from 'lucide-react';
import {api, ASPECTS, DEFAULT_OPTIONS, DURATIONS, MAX_BRIEF, durationLabel, STAGES, TEMPLATE_LOOKS, LOOK_GROUPS, VOICES, elapsed, explainFailure, jobTitle, lookSlug, postJson, type Aspect, type Job, type Services, type Template, type VideoOptions} from './api';

const EXAMPLES = [
  'Vì sao bầu trời có màu xanh? Giải thích tán xạ Rayleigh cho học sinh cấp 3.',
  'Ba mẹo học lập trình hiệu quả cho sinh viên năm nhất.',
  'n8n là gì và vì sao các team dùng nó để tự động hoá công việc với AI agent?',
];
const SETTINGS_KEY = 'kinora.settings';
const readSettings = (): {templateId: string; options: VideoOptions} => {
  try { const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null'); if (saved?.options) return {templateId: saved.templateId || 'news/tech-dark', options: {...DEFAULT_OPTIONS, ...saved.options}}; } catch { /* storage unavailable */ }
  return {templateId: 'news/tech-dark', options: DEFAULT_OPTIONS};
};
/** Sample clip rendered by Kinora for a look and frame (ui/looks, see README there). */
export const sampleClip = (templateId: string, aspect: Aspect) => `/looks/${lookSlug(templateId)}${aspect === '9:16' ? '' : `-${aspect.replace(':', 'x')}`}.mp4`;

/** `held` is the server's id for the pictures found inside a deck or PDF (`pictures` of them). */
type Attachment = {id: string; name: string; kind: 'document' | 'image'; status: 'reading' | 'ready' | 'error'; text: string; error?: string; preview?: string; held?: string; pictures?: number};
const MAX_FILES = 5;
const MAX_FILE_MB = 10;
const ACCEPT = '.pdf,.docx,.pptx,.txt,.md,.csv,.tsv,.json,.srt,.vtt,.html,.png,.jpg,.jpeg,.webp,.gif';
type Source = {title: string; url: string; publisher: string};
type SuggestResult = {suggestions: {angle: string; brief: string; sources: Source[]}[]; sources: Source[]};
type Props = {jobs: Job[]; templates: Template[]; services: Services; onChanged: () => void; go: (route: string) => void};
type Tab = 'preview' | 'result';

export function Studio({jobs, templates, services, onChanged, go}: Props) {
  const [brief, setBrief] = useState(() => { try { const b = window.sessionStorage.getItem('kinora.brief') || ''; window.sessionStorage.removeItem('kinora.brief'); return b; } catch { return ''; } });
  const [{templateId, options}, setSettings] = useState(readSettings);
  const setOption = <K extends keyof VideoOptions>(key: K, value: VideoOptions[K]) => { setSettings((s) => ({...s, options: {...s.options, [key]: value}})); setTab('preview'); };
  useEffect(() => { try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({templateId, options})); } catch { /* ignore */ } }, [templateId, options]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const voiceRequestRef = useRef(0);
  const briefRevisionRef = useRef(0);
  const startingRecordingRef = useRef(false);
  const mountedRef = useRef(true);
  const updateBrief = (value: string) => { briefRevisionRef.current += 1; setBrief(value); };
  const running = jobs.find((job) => job.status === 'running');
  const latest = jobs[0] || null;
  const pending = running?.approval?.status === 'pending' ? running : null;
  const [tab, setTab] = useState<Tab>('preview');
  const [group, setGroup] = useState('');
  const lookStrip = useRef<HTMLDivElement>(null);
  const slideLooks = (direction: number) => lookStrip.current?.scrollBy({left: direction * lookStrip.current.clientWidth * 0.9, behavior: 'smooth'});
  // Bring the chosen look into view when the page opens or the field filter changes.
  useEffect(() => {
    const chosen = lookStrip.current?.querySelector<HTMLElement>('.look.selected');
    if (chosen && lookStrip.current) lookStrip.current.scrollLeft = chosen.offsetLeft - lookStrip.current.offsetLeft - 8;
  // `templates` arrive after the first render, so scroll again once they are there.
  }, [group, templates.length]);
  // A run that finishes while you watch flips the stage to its result.
  const lastStatus = useRef(latest?.status);
  useEffect(() => { if (lastStatus.current === 'running' && latest?.status && latest.status !== 'running') setTab('result'); lastStatus.current = latest?.status; }, [latest?.status]);
  const length = brief.trim().length;
  // Files attached in the composer; the server turns each into text (scripts/ui-attachments.mjs).
  const [files, setFiles] = useState<Attachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = files.filter((file) => file.status === 'ready');
  const reading = files.some((file) => file.status === 'reading');
  const attachedChars = ready.reduce((sum, file) => sum + file.text.length, 0);
  const minLength = ready.length ? 5 : 20;
  const updateFile = (id: string, patch: Partial<Attachment>) => setFiles((list) => list.map((file) => file.id === id ? {...file, ...patch} : file));
  const removeFile = (id: string) => setFiles((list) => list.filter((file) => { if (file.id === id && file.preview) URL.revokeObjectURL(file.preview); return file.id !== id; }));
  const attach = (picked: FileList | null) => {
    const incoming = [...(picked || [])];
    const room = MAX_FILES - files.length;
    if (incoming.length > room) setError(`Tối đa ${MAX_FILES} file đính kèm.`);
    for (const file of incoming.slice(0, Math.max(0, room))) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const kind = file.type.startsWith('image/') ? 'image' : 'document';
      setFiles((list) => [...list, {id, name: file.name, kind, status: 'reading', text: '', preview: kind === 'image' ? URL.createObjectURL(file) : undefined}]);
      if (file.size > MAX_FILE_MB * 1024 * 1024) { updateFile(id, {status: 'error', error: `Quá ${MAX_FILE_MB} MB`}); continue; }
      api<{text: string; id?: string; pictures?: number}>(`/api/attachments?name=${encodeURIComponent(file.name)}`, {method: 'POST', headers: {'content-type': file.type || 'application/octet-stream'}, body: file})
        .then(({text, id: held, pictures}) => updateFile(id, {status: 'ready', text, held, pictures}))
        .catch((reason) => updateFile(id, {status: 'error', error: reason instanceof Error ? reason.message : String(reason)}));
    }
  };
  const attachments = () => ready.map(({name, text, held}) => ({name, text, id: held}));
  // AI rewrites of the user's own idea; picking one replaces the brief.
  const [suggestions, setSuggestions] = useState<SuggestResult | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const suggest = async () => {
    if (length < 5 || suggesting) return;
    setSuggesting(true); setError('');
    try { setSuggestions(await postJson<SuggestResult>('/api/suggest', {idea: brief, attachments: attachments(), duration: options.duration, aspect: options.aspect, look: TEMPLATE_LOOKS[templateId]?.label})); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSuggesting(false); }
  };
  const tooLong = length > MAX_BRIEF;
  const stopTracks = () => { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; };
  const stopRecording = () => {
    if (recordingTimerRef.current !== null) { window.clearTimeout(recordingTimerRef.current); recordingTimerRef.current = null; }
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };
  const recordingFilename = (mime: string, id: number) => mime.includes('mp4') ? `kinora-brief-${id}.m4a` : mime.includes('ogg') ? `kinora-brief-${id}.ogg` : mime.includes('mpeg') ? `kinora-brief-${id}.mp3` : `kinora-brief-${id}.webm`;
  const startRecording = async () => {
    if (recording || transcribing || startingRecordingRef.current) return;
    startingRecordingRef.current = true;
    setVoiceError('');
    const localHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!window.isSecureContext && !localHost) { startingRecordingRef.current = false; setVoiceError('Ghi âm chỉ hoạt động trên HTTPS hoặc localhost.'); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { startingRecordingRef.current = false; setVoiceError('Trình duyệt này không hỗ trợ ghi âm.'); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
    catch (reason) { startingRecordingRef.current = false; if (mountedRef.current) setVoiceError(reason instanceof DOMException && reason.name === 'NotAllowedError' ? 'Bạn chưa cho phép truy cập microphone.' : 'Không thể truy cập microphone. Kiểm tra thiết bị rồi thử lại.'); return; }
    if (!mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); startingRecordingRef.current = false; return; }
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/mpeg'];
    const mimeType = types.find((type) => { try { return MediaRecorder.isTypeSupported(type); } catch { return false; } });
    let recorder: MediaRecorder;
    try { recorder = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream); }
    catch { stream.getTracks().forEach((track) => track.stop()); startingRecordingRef.current = false; setVoiceError('Trình duyệt không có định dạng ghi âm tương thích.'); return; }
    startingRecordingRef.current = false;
    const requestId = ++voiceRequestRef.current;
    const editRevision = briefRevisionRef.current;
    const chunks: Blob[] = [];
    streamRef.current = stream; recorderRef.current = recorder;
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { ++voiceRequestRef.current; stopTracks(); if (mountedRef.current) { setRecording(false); setVoiceError('Không thể ghi âm. Thử lại sau.'); } };
    recorder.onstop = async () => {
      stopTracks(); recorderRef.current = null; setRecording(false);
      if (requestId !== voiceRequestRef.current) return;
      const blob = new Blob(chunks, {type: recorder.mimeType || mimeType || 'audio/webm'});
      if (!blob.size) { setVoiceError('Bản ghi không có âm thanh.'); return; }
      setTranscribing(true);
      try {
        const form = new FormData(); form.append('audio', blob, recordingFilename(blob.type, requestId));
        const response = await fetch('/api/transcribe', {method: 'POST', body: form});
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        const text = typeof data.text === 'string' ? data.text.trim() : '';
        if (!text) throw new Error('Không nhận được nội dung từ bản ghi.');
        if (requestId !== voiceRequestRef.current) return;
        if (briefRevisionRef.current !== editRevision) { setVoiceError('Bản ghi đã sẵn sàng nhưng ô mô tả vừa được sửa; hãy kiểm tra và dán lại nếu cần.'); return; }
        // Add the dictation after what is already typed instead of replacing it.
        setBrief((current) => (current.trim() ? `${current.trimEnd()} ${text}` : text).slice(0, MAX_BRIEF));
        briefRevisionRef.current += 1;
      } catch (reason) { if (requestId === voiceRequestRef.current) setVoiceError(reason instanceof Error ? reason.message : String(reason)); }
      finally { if (requestId === voiceRequestRef.current) setTranscribing(false); }
    };
    recorder.start(); setRecording(true);
    recordingTimerRef.current = window.setTimeout(stopRecording, 60_000);
  };
  useEffect(() => () => { mountedRef.current = false; ++voiceRequestRef.current; if (recordingTimerRef.current !== null) window.clearTimeout(recordingTimerRef.current); if (recorderRef.current?.state !== 'inactive') recorderRef.current?.stop(); stopTracks(); }, []);
  const blocker = tooLong ? `Chủ đề vượt quá ${MAX_BRIEF.toLocaleString('vi-VN')} ký tự (đã nhập ${length}).` : recording ? 'Đang ghi âm. Dừng ghi âm trước khi dựng phim.' : transcribing ? 'Đang chuyển giọng nói thành văn bản. Đợi xong rồi kiểm tra nội dung.' : !services.n8n ? 'n8n đang offline. Chạy npm run n8n:start rồi thử lại.' : running ? 'Đang có một lượt chạy. Đợi xong để dựng phim tiếp.' : reading ? 'Đang đọc file đính kèm…' : length < minLength ? (ready.length ? 'Viết một câu yêu cầu cho tài liệu đính kèm, ví dụ: tóm tắt cho học sinh.' : 'Viết chủ đề, đính kèm tài liệu hoặc chọn một gợi ý để bắt đầu.') : '';
  const submit = async () => {
    if (blocker || submitting) return;
    setSubmitting(true); setError('');
    try { await postJson('/api/generation', {content: brief, attachments: attachments(), templateId, provider: 'n8n', options}); updateBrief(''); files.forEach((file) => file.preview && URL.revokeObjectURL(file.preview)); setFiles([]); onChanged(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSubmitting(false); }
  };

  return <div className="studio">
    <form className={`promptbar ${dragging ? 'dragging' : ''}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}
      onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => { if (!event.dataTransfer.files.length) return; event.preventDefault(); setDragging(false); attach(event.dataTransfer.files); }}>
      <label htmlFor="brief" className="sr-only">Chủ đề video</label>
      <div className="composer">
        {files.length > 0 && <ul className="attachments" aria-label="File đính kèm">{files.map((file) => <li key={file.id} className={`attachment ${file.status}`}>
          {file.preview ? <img src={file.preview} alt=""/> : <span className="attachment-icon">{file.status === 'reading' ? <LoaderCircle className="spin" size={16}/> : <FileText size={16}/>}</span>}
          <span className="attachment-name"><strong title={file.name}>{file.name}</strong>
            <small>{file.status === 'reading' ? (file.kind === 'image' ? 'AI đang đọc ảnh…' : 'Đang đọc…') : file.status === 'error' ? file.error : `${file.text.length.toLocaleString('vi-VN')} ký tự${file.pictures ? ` · ${file.pictures} hình dùng được trong video` : ''}`}</small></span>
          <button type="button" aria-label={`Bỏ ${file.name}`} onClick={() => removeFile(file.id)}><X size={14}/></button>
        </li>)}</ul>}
        <textarea id="brief" value={brief} maxLength={MAX_BRIEF} rows={2} onChange={(event) => { briefRevisionRef.current += 1; setBrief(event.target.value); }}
          onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit(); }}
          onPaste={(event) => { if (event.clipboardData.files.length) { event.preventDefault(); attach(event.clipboardData.files); } }}
          placeholder="Bạn muốn kể câu chuyện gì? Mô tả chủ đề, người xem và điều bạn muốn họ nhớ… (có thể kéo thả tài liệu, ảnh vào đây)"/>
        <div className="composer-bar">
          <input ref={fileInput} type="file" multiple hidden accept={ACCEPT} onChange={(event) => { attach(event.target.files); event.target.value = ''; }}/>
          <button type="button" className="btn-line icon attach-btn" onClick={() => fileInput.current?.click()} disabled={files.length >= MAX_FILES}
            aria-label="Đính kèm tài liệu hoặc ảnh" title={`Đính kèm PDF, Word, PowerPoint, văn bản hoặc ảnh (tối đa ${MAX_FILES} file, 10 MB mỗi file)`}><Paperclip size={18}/></button>
          <button type="button" className={`btn-line icon voice-btn ${recording ? 'recording' : ''}`} onClick={() => recording ? stopRecording() : void startRecording()} disabled={transcribing}
            aria-label={recording ? 'Dừng ghi âm' : 'Ghi âm chủ đề'} title={recording ? 'Dừng ghi âm' : 'Đọc chủ đề bằng tiếng Việt'}>{recording ? <MicOff size={18}/> : <Mic size={18}/>}</button>
          <button className="btn-line" type="button" onClick={() => void suggest()} disabled={length < 5 || suggesting || reading}
            title={length < 5 ? 'Gõ ý tưởng của bạn trước, AI sẽ viết lại thành vài phương án' : 'AI tra cứu rồi viết lại ý tưởng thành vài mô tả hay hơn để bạn chọn'}>
            {suggesting ? <><LoaderCircle className="spin" size={16}/> Đang tra cứu…</> : <><Sparkles size={16}/> Gợi ý bằng AI</>}
          </button>
          <span className={`mono count ${length > 0 && length < minLength ? 'short' : ''} ${tooLong ? 'over' : ''}`}>{length < minLength ? `${length} / ${minLength}` : `${length.toLocaleString('vi-VN')} / ${MAX_BRIEF.toLocaleString('vi-VN')}`}</span>
          <button className="btn-gold lg" type="submit" disabled={Boolean(blocker) || submitting}>
            {submitting ? <LoaderCircle className="spin" size={18}/> : null} Dựng phim <ArrowRight size={18}/>
          </button>
        </div>
      </div>
      {recording ? <p className="voice-status" role="status"><span className="voice-dot"/> Đang ghi âm… bấm microphone để dừng (tối đa 60 giây).</p> : null}
      {transcribing ? <p className="voice-status" role="status"><LoaderCircle className="spin" size={16}/> Đang chuyển giọng nói thành văn bản…</p> : null}
      {voiceError ? <p className="alert voice-status" role="alert"><CircleAlert size={16}/>{voiceError}</p> : null}
      {attachedChars + length > MAX_BRIEF && <p className="hint">Tài liệu dài {attachedChars.toLocaleString('vi-VN')} ký tự; AI sẽ đọc khoảng {MAX_BRIEF.toLocaleString('vi-VN')} ký tự đầu, chia đều cho các file.</p>}
      {suggestions && <div className="suggestions" aria-label="Gợi ý mô tả từ AI">
        <div className="suggestions-head"><span>{suggestions.sources.length ? `Đã dùng ${suggestions.sources.length} nguồn (${[...new Set(suggestions.sources.map((s) => s.url.startsWith('attachment:') ? 'tài liệu của bạn' : s.publisher.startsWith('Wikipedia') ? 'Wikipedia' : 'bài báo khoa học'))].join(', ')}).` : 'Không tìm thấy nguồn phù hợp; gợi ý chỉ dựa trên ý tưởng của bạn.'} Chọn một phương án để thay vào ô mô tả, rồi sửa thêm nếu muốn.</span>
          <button type="button" className="btn-line sm icon" aria-label="Đóng gợi ý" onClick={() => setSuggestions(null)}><X size={14}/></button></div>
        {suggestions.suggestions.map((item) => <div key={item.brief} className="suggestion">
          <button type="button" onClick={() => { updateBrief(item.brief); setSuggestions(null); }}>
            {item.angle && <strong>{item.angle}</strong>}<span>{item.brief}</span>
          </button>
          {item.sources.length > 0 && <ul className="suggestion-sources" aria-label="Nguồn">{item.sources.map((source) => <li key={source.url}>
            {source.url.startsWith('attachment:') ? <span title={source.title}>{source.publisher}: {source.title}</span>
              : <a href={source.url} target="_blank" rel="noreferrer" title={source.title}>{source.publisher}: {source.title}</a>}</li>)}</ul>}
        </div>)}
      </div>}
      <div className="promptbar-foot">
        <div className="examples" aria-label="Gợi ý">{EXAMPLES.map((example) => <button key={example} type="button" className="chip" onClick={() => updateBrief(example)}>{example}</button>)}</div>
      </div>
      {(blocker && length > 0) || error ? <p className={error || tooLong ? 'alert' : 'hint'} role={error || tooLong ? 'alert' : undefined}>{error ? <><CircleAlert size={16}/>{error}</> : blocker}</p> : null}
    </form>

    <aside className="inspector" aria-label="Thiết lập video">
      {running && !pending ? <LiveCard job={running}/> : null}
      <fieldset className="setting" disabled={Boolean(running)}>
        <legend>Phong cách</legend>
        <div className="look-filter">
          <label>Lĩnh vực
            <select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">Tất cả ({templates.filter((t) => TEMPLATE_LOOKS[t.id]).length})</option>
              {LOOK_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <button type="button" className="btn-line sm icon" aria-label="Phong cách trước" onClick={() => slideLooks(-1)}><ChevronLeft size={16}/></button>
          <button type="button" className="btn-line sm icon" aria-label="Phong cách sau" onClick={() => slideLooks(1)}><ChevronRight size={16}/></button>
        </div>
        {/* Two rows that scroll sideways, so 27 looks do not push the other settings off the panel. */}
        <div className="look-grid" ref={lookStrip}>
          {/* The chosen look stays visible whatever field is filtered. */}
          {templates.filter((t) => TEMPLATE_LOOKS[t.id] && (!group || TEMPLATE_LOOKS[t.id].group === group || t.id === templateId)).map((t) => <label key={t.id} className={`look ${templateId === t.id ? 'selected' : ''}`}>
            <input type="radio" name="template" checked={templateId === t.id} onChange={() => { setSettings((s) => ({...s, templateId: t.id})); setTab('preview'); }}/>
            <span className="look-thumb" style={{background: TEMPLATE_LOOKS[t.id].bg}}><img src={`/looks/${lookSlug(t.id)}.webp`} alt="" width={540} height={960} style={t.id.startsWith('motion/') ? {objectPosition: '50% 34%'} : undefined}/></span>
            <span className="look-name">{TEMPLATE_LOOKS[t.id].label}</span>
          </label>)}
        </div>
      </fieldset>
      <Segmented label="Khung hình" disabled={Boolean(running)} value={options.aspect} onChange={(v) => setOption('aspect', v)} items={ASPECTS.map((a) => ({value: a.id, label: <><span className={`shape s-${a.id.replace(':', 'x')}`}/>{a.label}</>, hint: a.use.split(' · ')[0]}))}/>
      <div className="setting-pair">
        <Segmented label="Chất lượng" disabled={Boolean(running)} value={options.quality} onChange={(v) => setOption('quality', v)} items={[{value: '720p' as const, label: '720p', hint: 'Nhẹ'}, {value: '1080p' as const, label: '1080p', hint: 'Nét nhất'}]}/>
        <label className="duration-picker">Độ dài
          <select disabled={Boolean(running)} value={options.duration} onChange={(e) => setOption('duration', Number(e.target.value) as VideoOptions['duration'])}>
            {DURATIONS.map(duration => <option key={duration} value={duration}>{durationLabel(duration)}</option>)}
          </select>
        </label>
      </div>
      <p className="duration-hint">Thời lượng mục tiêu; bản xuất theo giọng đọc thực tế.{options.duration > 60 ? ' Video dài được viết và đọc theo từng phần, cần thêm thời gian xử lý.' : ''}</p>
      <VoicePicker value={options.voice} disabled={Boolean(running)} onChange={(v) => setOption('voice', v)}/>
      <label className="switch">
        <input type="checkbox" checked={options.music} disabled={Boolean(running)} onChange={(e) => setOption('music', e.target.checked)}/>
        <span className="switch-track" aria-hidden="true"><i/></span>
        <span><strong>Nhạc nền</strong><small>{options.music ? 'Nhạc tin tức nhẹ sau giọng đọc' : 'Chỉ giọng đọc'}</small></span>
      </label>
    </aside>

    <section className="stage-area" aria-label="Sân khấu">
      {pending ? <ReviewPanel job={pending} onDecided={onChanged}/> : <>
        <div className="stage-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'preview'} onClick={() => setTab('preview')}>Xem trước</button>
          <button role="tab" aria-selected={tab === 'result'} onClick={() => setTab('result')} disabled={!latest}>{running ? 'Đang dựng' : 'Kết quả gần nhất'}{running && <i className="live-dot"/>}</button>
        </div>
        {tab === 'preview' ? <Preview templateId={templateId} options={options}/> : <Result job={running || latest} go={go}/>}
      </>}
    </section>

    <Reel job={running || latest} onChanged={onChanged}/>
  </div>;
}

const RES: Record<Aspect, [number, number]> = {'9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080]};
const tc = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Editor stage: the frame, a transport line read from the playing video, and a spec sheet beside tall frames. */
function Stage({aspect, quality, video, overlay, caption, specs}: {aspect: Aspect; quality?: string; video?: React.ReactElement<React.VideoHTMLAttributes<HTMLVideoElement>>; overlay?: React.ReactNode; caption: React.ReactNode; specs: [string, string][]}) {
  const [time, setTime] = useState({t: 0, d: 0});
  const k = quality === '720p' ? 2 / 3 : 1;
  const [w, h] = RES[aspect].map((v) => Math.round(v * k));
  const media = video ? React.cloneElement(video, {onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => setTime({t: e.currentTarget.currentTime, d: e.currentTarget.duration || 0}), onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => setTime({t: 0, d: e.currentTarget.duration || 0})}) : null;
  return <figure className={`stage s-${aspect.replace(':', 'x')}`}>
    <div className="stage-well">
      <div className="stage-col">
        <div className={`stage-frame a-${aspect.replace(':', 'x')}`}>{media}{overlay}</div>
        <div className="transport mono" aria-hidden="true">
          <span>{tc(time.t)} / {tc(time.d)}</span>
          <span className="transport-line"><i style={{width: `${time.d ? (time.t / time.d) * 100 : 0}%`}}/></span>
          <span>{w} × {h} · {aspect}</span>
        </div>
      </div>
      <dl className="spec-sheet">{specs.map(([k2, v]) => <div key={k2}><dt>{k2}</dt><dd>{v}</dd></div>)}</dl>
    </div>
    <figcaption>{caption}</figcaption>
  </figure>;
}

function Preview({templateId, options}: {templateId: string; options: VideoOptions}) {
  const [muted, setMuted] = useState(true);
  const src = sampleClip(templateId, options.aspect);
  const voice = VOICES.find((v) => v.id === options.voice);
  return <Stage aspect={options.aspect} quality={options.quality}
    video={<video key={src} src={src} autoPlay loop muted={muted} playsInline/>}
    overlay={<button type="button" className="stage-sound" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}>{muted ? <VolumeX size={16}/> : <Volume2 size={16}/>}</button>}
    specs={[['Phong cách', TEMPLATE_LOOKS[templateId]?.label || templateId], ['Khung hình', options.aspect], ['Chất lượng', options.quality], ['Giọng đọc', `${voice?.name} · ${voice?.tone}`], ['Độ dài', `khoảng ${durationLabel(options.duration)}`], ['Nhạc nền', options.music ? 'Có' : 'Không']]}
    caption={<span><strong>Bản xem trước</strong> · clip mẫu Kinora dựng sẵn cho phong cách và khung hình bạn chọn</span>}/>;
}

function Result({job, go}: {job: Job | null; go: (route: string) => void}) {
  const [, tick] = useState(0);
  useEffect(() => { if (job?.status !== 'running') return; const t = window.setInterval(() => tick((n) => n + 1), 1000); return () => window.clearInterval(t); }, [job?.status]);
  if (!job) return null;
  const aspect = job.options?.aspect || '9:16';
  const failure = explainFailure(job);
  const stage = STAGES.find((s) => s.id === job.stage);
  const video = job.status === 'passed' ? `/api/projects/${job.slug}/media/output/video.mp4` : null;
  return <Stage aspect={aspect} quality={job.options?.quality}
    video={video ? <video key={video} src={`${video}#t=1`} preload="metadata" controls playsInline/> : undefined}
    specs={[['Phong cách', TEMPLATE_LOOKS[job.templateId]?.label || job.templateId], ['Khung hình', aspect], ['Chất lượng', job.options?.quality || '1080p'], ['Giọng đọc', job.options?.voice || 'Achird'], ['Thời gian dựng', elapsed(job.startedAt, job.finishedAt)]]}
    overlay={<>
    {job.status === 'running' && <div className="stage-live">
      <video className="stage-bg" src={sampleClip(job.templateId, aspect)} muted autoPlay loop playsInline aria-hidden="true"/>
      <span className="live-tag"><i/> Đang dựng</span>
      <strong>{stage?.label || 'Đang chuẩn bị'}</strong>
      <small>{stage?.agent}</small>
      <span className="mono timer">{elapsed(job.startedAt)}</span>
    </div>}
    {failure && <div className="stage-fail"><CircleAlert size={26}/><strong>{failure.title}</strong><p>{failure.action}</p></div>}
    </>}
    caption={<>
      <span><strong>{jobTitle(job)}</strong></span>
      <span className="stage-actions">
        {video && <a className="btn-gold" href={video} download={`${job.slug}.mp4`}><Download size={16}/> Tải MP4</a>}
        {video && <button className="btn-line" onClick={() => go('library')}><Clapperboard size={15}/> Thư viện</button>}
        {job.executionUrl && <a className="btn-line" href={job.executionUrl} target="_blank" rel="noreferrer"><ExternalLink size={15}/> n8n</a>}
      </span>
    </>}/>;
}

function LiveCard({job}: {job: Job}) {
  const stage = STAGES.find((s) => s.id === job.stage);
  return <div className="live-card" role="status">
    <span className="live-tag"><i/> Đang dựng · {elapsed(job.startedAt)}</span>
    <strong>{jobTitle(job)}</strong>
    <small>{stage?.label} — {stage?.agent}</small>
  </div>;
}

function Segmented<T extends string | number>({label, value, onChange, items, disabled}: {label: string; value: T; onChange: (v: T) => void; items: {value: T; label: React.ReactNode; hint: string}[]; disabled?: boolean}) {
  return <fieldset className="setting" disabled={disabled}>
    <legend>{label}</legend>
    <div className="seg">
      {items.map((item) => <label key={String(item.value)} className={value === item.value ? 'on' : ''}>
        <input type="radio" name={label} checked={value === item.value} onChange={() => onChange(item.value)}/>
        <span className="seg-label">{item.label}</span>
        {item.hint && <small>{item.hint}</small>}
      </label>)}
    </div>
  </fieldset>;
}

function VoicePicker({value, onChange, disabled}: {value: string; onChange: (v: string) => void; disabled?: boolean}) {
  const [playing, setPlaying] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const preview = (id: string) => {
    if (playing === id) { audio.current?.pause(); setPlaying(''); return; }
    audio.current?.pause();
    const next = new Audio(`/voices/${id.toLowerCase()}.mp3`);
    next.onended = () => setPlaying('');
    audio.current = next; void next.play().then(() => setPlaying(id)).catch(() => setPlaying(''));
  };
  return <fieldset className="setting" disabled={disabled}>
    <legend>Giọng đọc</legend>
    <div className="voice-list">
      {VOICES.map((voice) => <div key={voice.id} className={`voice-pick ${value === voice.id ? 'on' : ''}`}>
        <label>
          <input type="radio" name="voice" checked={value === voice.id} onChange={() => onChange(voice.id)}/>
          <strong>{voice.name}</strong><small>{voice.tone}</small>
        </label>
        <button type="button" className="voice-play" onClick={() => preview(voice.id)} aria-label={`Nghe thử giọng ${voice.name}`} aria-pressed={playing === voice.id}>
          {playing === voice.id ? <Pause size={14}/> : <Play size={14}/>}
        </button>
      </div>)}
    </div>
  </fieldset>;
}

function Reel({job, onChanged}: {job: Job | null; onChanged: () => void}) {
  const [showLog, setShowLog] = useState(false);
  const done = new Set(job?.status === 'passed' ? STAGES.map((s) => s.id) : job?.completedStages || []);
  const activeIndex = STAGES.findIndex((s) => s.id === job?.stage);
  return <section className="reel-section" aria-label="Tiến trình pipeline">
    <ol className="reel">
      {STAGES.map((stage, index) => {
        const state = done.has(stage.id) && !(job?.status === 'running' && index === activeIndex) ? 'done'
          : job && index === activeIndex ? (job.status === 'running' ? (stage.id === 'review' ? 'waiting' : 'active') : job.status === 'passed' ? 'done' : 'failed')
          : 'idle';
        return <li key={stage.id} className={`frame ${state}`}>
          <span className="frame-no mono">{String(index + 1).padStart(2, '0')}</span>
          <span className="frame-icon">{state === 'done' ? <Check size={13}/> : state === 'active' ? <LoaderCircle size={13} className="spin"/> : state === 'failed' ? <CircleAlert size={13}/> : null}</span>
          <strong>{stage.label}</strong>
          <small>{stage.agent}</small>
        </li>;
      })}
    </ol>
    {job && <div className="reel-foot">
      {job.status === 'running' && <CancelJob job={job} onCancelled={onChanged}/>}
      <button className="btn-text" onClick={() => setShowLog((v) => !v)} aria-expanded={showLog}><ScrollText size={15}/> {showLog ? 'Ẩn nhật ký' : 'Xem nhật ký'} <span className="mono">{job.log.length}</span></button>
    </div>}
    {job && showLog && <pre className="log mono">{job.log.join('\n') || '…'}</pre>}
  </section>;
}

/** Ends a running job so a new one can start; asks twice because it cannot be undone. */
function CancelJob({job, onCancelled}: {job: Job; onCancelled: () => void}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A double-click must not skip the confirmation: the second click counts only after a short pause.
  const armedAt = useRef(0);
  useEffect(() => { if (!armed) return; const timer = window.setTimeout(() => setArmed(false), 5000); return () => window.clearTimeout(timer); }, [armed]);
  const cancel = async () => {
    if (!armed) { armedAt.current = Date.now(); setArmed(true); setError(''); return; }
    if (Date.now() - armedAt.current < 500) return;
    setBusy(true);
    try { await postJson(`/api/generation/${job.id}/cancel`, {}); onCancelled(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(false); setArmed(false); }
  };
  return <span className="cancel-job">
    <button className={`btn-text danger${armed ? ' armed' : ''}`} disabled={busy} onClick={() => void cancel()}>
      {busy ? <LoaderCircle className="spin" size={15}/> : <Square size={14}/>} {armed ? 'Bấm lần nữa để huỷ' : 'Huỷ job'}
    </button>
    {error && <span className="cancel-error" role="alert">{error}</span>}
  </span>;
}

function ReviewPanel({job, onDecided}: {job: Job; onDecided: () => void}) {
  const approval = job.approval!;
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<'' | 'approve' | 'reject'>('');
  const [error, setError] = useState('');
  const words = useMemo(() => approval.script?.scenes.reduce((n, s) => n + s.narration.trim().split(/\s+/).length, 0) || 0, [approval.script]);
  const decide = async (decision: 'approve' | 'reject') => {
    if (busy) return;
    if (decision === 'reject' && !feedback.trim()) { setError('Ghi lại điều cần sửa để agent viết lại đúng ý bạn.'); return; }
    setBusy(decision); setError('');
    try { await postJson(`/api/generation/${job.id}/approval`, {decision, feedback}); onDecided(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(''); }
  };
  const score = approval.critic?.score;
  return <div className="review">
    <div className="review-head">
      <div><h2>{approval.script?.title || jobTitle(job)}</h2><p className="review-meta">Chờ bạn duyệt <span className="mono">· {approval.script?.scenes.length || 0} cảnh · {words} từ · ~{durationLabel(words / 2.6 < 60 ? Math.round(words / 2.6) : Math.round(words / 2.6 / 60) * 60)} đọc</span></p></div>
      {score !== undefined && <div className={`score ${score >= 7 ? 'good' : 'low'}`}><b>{score}</b><span>/10<br/>Critic</span></div>}
    </div>
    <ol className="scenes">
      {approval.script?.scenes.map((scene, index) => <li key={index}><span className={`scene-tag ${scene.type}`}>{scene.type === 'hook' ? 'Mở đầu' : scene.type === 'ending' ? 'Kết' : `Ý ${index}`}</span><p>{scene.narration}</p></li>)}
    </ol>
    {approval.critic && approval.critic.issues.length > 0 && <div className="critic-note"><strong>Critic Agent lưu ý</strong><ul>{approval.critic.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></div>}
    <label className="feedback" htmlFor="feedback">Góp ý cho lần viết lại <span>(tuỳ chọn khi duyệt)</span></label>
    <textarea id="feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Ví dụ: ngắn hơn, thêm một ví dụ đời thường, giọng vui hơn…"/>
    <div className="review-actions">
      <button className="btn-gold lg" disabled={Boolean(busy)} onClick={() => void decide('approve')}>{busy === 'approve' ? <LoaderCircle className="spin" size={18}/> : <Check size={18}/>} Duyệt & thu giọng</button>
      <button className="btn-line lg" disabled={Boolean(busy)} onClick={() => void decide('reject')}>{busy === 'reject' ? <LoaderCircle className="spin" size={16}/> : <RotateCcw size={16}/>} Yêu cầu viết lại</button>
      <CancelJob job={job} onCancelled={onDecided}/>
    </div>
    {error && <p className="alert" role="alert"><CircleAlert size={16}/>{error}</p>}
  </div>;
}
