import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, Check, CircleAlert, Clapperboard, Download, ExternalLink, LoaderCircle, Pause, Play, RotateCcw, ScrollText, Sparkles, Volume2, X, VolumeX} from 'lucide-react';
import {ASPECTS, DEFAULT_OPTIONS, DURATIONS, MAX_BRIEF, durationLabel, STAGES, TEMPLATE_LOOKS, VOICES, elapsed, explainFailure, jobTitle, lookSlug, postJson, type Aspect, type Job, type Services, type Template, type VideoOptions} from './api';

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
  const running = jobs.find((job) => job.status === 'running');
  const latest = jobs[0] || null;
  const pending = running?.approval?.status === 'pending' ? running : null;
  const [tab, setTab] = useState<Tab>('preview');
  // A run that finishes while you watch flips the stage to its result.
  const lastStatus = useRef(latest?.status);
  useEffect(() => { if (lastStatus.current === 'running' && latest?.status && latest.status !== 'running') setTab('result'); lastStatus.current = latest?.status; }, [latest?.status]);
  const length = brief.trim().length;
  // AI rewrites of the user's own idea; picking one replaces the brief.
  const [suggestions, setSuggestions] = useState<SuggestResult | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const suggest = async () => {
    if (length < 5 || suggesting) return;
    setSuggesting(true); setError('');
    try { setSuggestions(await postJson<SuggestResult>('/api/suggest', {idea: brief, duration: options.duration, aspect: options.aspect, look: TEMPLATE_LOOKS[templateId]?.label})); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSuggesting(false); }
  };
  const tooLong = length > MAX_BRIEF;
  const blocker = tooLong ? `Chủ đề vượt quá ${MAX_BRIEF.toLocaleString('vi-VN')} ký tự (đã nhập ${length}).` : !services.n8n ? 'n8n đang offline. Chạy npm run n8n:start rồi thử lại.' : running ? 'Đang có một lượt chạy. Đợi xong để dựng phim tiếp.' : length < 20 ? 'Viết chủ đề hoặc chọn một gợi ý để bắt đầu.' : '';
  const submit = async () => {
    if (blocker || submitting) return;
    setSubmitting(true); setError('');
    try { await postJson('/api/generation', {content: brief, templateId, provider: 'n8n', options}); setBrief(''); onChanged(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSubmitting(false); }
  };

  return <div className="studio">
    <form className="promptbar" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label htmlFor="brief" className="sr-only">Chủ đề video</label>
      <div className="promptbar-field">
        <textarea id="brief" value={brief} maxLength={MAX_BRIEF} rows={2} onChange={(event) => setBrief(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit(); }}
          placeholder="Bạn muốn kể câu chuyện gì? Mô tả chủ đề, người xem và điều bạn muốn họ nhớ…"/>
        <button className="btn-line suggest-btn" type="button" onClick={() => void suggest()} disabled={length < 5 || suggesting}
          title={length < 5 ? 'Gõ ý tưởng của bạn trước, AI sẽ viết lại thành vài phương án' : 'AI viết lại ý tưởng thành vài mô tả hay hơn để bạn chọn'}>
          {suggesting ? <><LoaderCircle className="spin" size={16}/> Đang tra cứu…</> : <><Sparkles size={16}/> Gợi ý bằng AI</>}
        </button>
        <button className="btn-gold lg" type="submit" disabled={Boolean(blocker) || submitting}>
          {submitting ? <LoaderCircle className="spin" size={18}/> : null} Dựng phim <ArrowRight size={18}/>
        </button>
      </div>
      {suggestions && <div className="suggestions" aria-label="Gợi ý mô tả từ AI">
        <div className="suggestions-head"><span>{suggestions.sources.length ? `Đã tra ${suggestions.sources.length} nguồn (${[...new Set(suggestions.sources.map((s) => s.publisher.startsWith('Wikipedia') ? 'Wikipedia' : 'bài báo khoa học'))].join(', ')}).` : 'Không tìm thấy nguồn phù hợp; gợi ý chỉ dựa trên ý tưởng của bạn.'} Chọn một phương án để thay vào ô mô tả, rồi sửa thêm nếu muốn.</span>
          <button type="button" className="btn-line sm icon" aria-label="Đóng gợi ý" onClick={() => setSuggestions(null)}><X size={14}/></button></div>
        {suggestions.suggestions.map((item) => <div key={item.brief} className="suggestion">
          <button type="button" onClick={() => { setBrief(item.brief); setSuggestions(null); }}>
            {item.angle && <strong>{item.angle}</strong>}<span>{item.brief}</span>
          </button>
          {item.sources.length > 0 && <ul className="suggestion-sources" aria-label="Nguồn">{item.sources.map((source) => <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer" title={source.title}>{source.publisher}: {source.title}</a></li>)}</ul>}
        </div>)}
      </div>}
      <div className="promptbar-foot">
        <div className="examples" aria-label="Gợi ý">{EXAMPLES.map((example) => <button key={example} type="button" className="chip" onClick={() => setBrief(example)}>{example}</button>)}</div>
        <span className={`mono count ${length > 0 && length < 20 ? 'short' : ''} ${tooLong ? 'over' : ''}`}>{length < 20 ? `${length} / 20` : `${length.toLocaleString('vi-VN')} / ${MAX_BRIEF.toLocaleString('vi-VN')}`}</span>
      </div>
      {(blocker && length > 0) || error ? <p className={error || tooLong ? 'alert' : 'hint'} role={error || tooLong ? 'alert' : undefined}>{error ? <><CircleAlert size={16}/>{error}</> : blocker}</p> : null}
    </form>

    <aside className="inspector" aria-label="Thiết lập video">
      {running && !pending ? <LiveCard job={running}/> : null}
      <fieldset className="setting" disabled={Boolean(running)}>
        <legend>Phong cách</legend>
        <div className="look-grid">
          {templates.filter((t) => TEMPLATE_LOOKS[t.id]).map((t) => <label key={t.id} className={`look ${templateId === t.id ? 'selected' : ''}`}>
            <input type="radio" name="template" checked={templateId === t.id} onChange={() => { setSettings((s) => ({...s, templateId: t.id})); setTab('preview'); }}/>
            <span className="look-thumb" style={{background: TEMPLATE_LOOKS[t.id].bg}}><img src={`/looks/${lookSlug(t.id)}.webp`} alt="" width={540} height={960}/></span>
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

    <Reel job={running || latest}/>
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

function Reel({job}: {job: Job | null}) {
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
      <button className="btn-text" onClick={() => setShowLog((v) => !v)} aria-expanded={showLog}><ScrollText size={15}/> {showLog ? 'Ẩn nhật ký' : 'Xem nhật ký'} <span className="mono">{job.log.length}</span></button>
    </div>}
    {job && showLog && <pre className="log mono">{job.log.join('\n') || '…'}</pre>}
  </section>;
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
    </div>
    {error && <p className="alert" role="alert"><CircleAlert size={16}/>{error}</p>}
  </div>;
}
