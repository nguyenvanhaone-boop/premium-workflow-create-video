import React, {useEffect, useMemo, useState} from 'react';
import {Check, ChevronDown, CircleAlert, CloudCog, LoaderCircle, Play, Send, Terminal, Workflow} from 'lucide-react';

type Template = {id: string; name: string; description: string; category: string; behavior: string; aspectRatio: string; defaultBgMusic: string | null};
type Stage = {id: string; label: string; hint: string};
export type GenerationJob = {id: string; type: 'generation'; provider: 'local' | 'n8n'; slug: string; templateId: string; audioMode: string; status: 'running' | 'passed' | 'failed' | 'interrupted'; stage: string; progress: number; log: string[]; startedAt: string; finishedAt?: string; exitCode?: number; executionUrl?: string; completedStages?: string[]; stageSource?: string; failure?: {code: string; message: string; action: string} | null};
const ACTIVE_GENERATION_KEY = 'motion-desk.active-generation-job';

const FALLBACK_STAGES: Stage[] = [
  {id: 'setup', label: 'Setup', hint: 'context · template · audio'},
  {id: 'planner', label: 'Planner', hint: 'hook · segments · duration'},
  {id: 'teller', label: 'Teller', hint: 'Vietnamese narration'},
  {id: 'audio', label: 'Audio', hint: 'TTS voice.mp3'},
  {id: 'transcribe', label: 'Transcribe', hint: 'words · segments'},
  {id: 'spec', label: 'Spec', hint: 'timing · motion'},
  {id: 'coder', label: 'Coder', hint: 'Remotion scenes'},
  {id: 'render', label: 'Render', hint: 'MP4 · H.264 · AAC'},
];

type Props = {onFinished: (slug?: string) => void; onSelectJob: (id: string) => void; jobs: GenerationJob[]; selectedJobId: string; mode: 'overview' | 'generate' | 'projects' | 'activity'};
const api = async <T,>(url: string, init?: RequestInit) => {const response = await fetch(url, init); const data = await response.json(); if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`); return data as T;};

export function GenerationPanel({onFinished, onSelectJob, jobs, selectedJobId, mode}: Props) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [stages, setStages] = useState<Stage[]>(FALLBACK_STAGES);
  const [content, setContent] = useState('');
  const [templateId, setTemplateId] = useState('creative/free-style');
  const [audioMode, setAudioMode] = useState('template');
  const [provider, setProvider] = useState<'local' | 'n8n'>('n8n');
  const [n8nWebhook, setN8nWebhook] = useState('http://127.0.0.1:5689/webhook/motion-desk-generate');
  const [n8nConfigured, setN8nConfigured] = useState(false);
  const [n8nRunning, setN8nRunning] = useState(false);
  const [n8nEditor, setN8nEditor] = useState('http://127.0.0.1:5689');
  const [job, setJob] = useState<GenerationJob | null>(null);
  const [error, setError] = useState('');
  const [showLog, setShowLog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<GenerationJob[]>([]);

  useEffect(() => {void api<{templates: Template[]; audioModes: string[]; stages: string[]; n8nConfigured: boolean}>('/api/templates').then((data) => {setTemplates(data.templates);setN8nConfigured(data.n8nConfigured);setStages(data.stages.map((id) => FALLBACK_STAGES.find((stage) => stage.id === id) || {id, label: id, hint: ''}));}).catch((reason) => setError(reason instanceof Error ? reason.message : String(reason))); void api<{running: boolean; webhookUrl: string}>('/api/n8n/status').then((data) => {setN8nRunning(data.running);setN8nWebhook(current => current === 'http://127.0.0.1:5689/webhook/motion-desk-generate' ? data.webhookUrl : current);}).catch(() => undefined);}, []);
  useEffect(() => {
    setHistory(jobs);
    setJob(current => {
      const chosen = selectedJobId || current?.id || window.localStorage.getItem(ACTIVE_GENERATION_KEY);
      return jobs.find(item => item.id === chosen) || jobs.find(item => item.status === 'running') || jobs[0] || null;
    });
  }, [jobs, selectedJobId]);
  useEffect(() => { if (job) window.localStorage.setItem(ACTIVE_GENERATION_KEY, job.id); }, [job?.id]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {try {
      const data = await api<{running: boolean; editorUrl: string}>('/api/n8n/status', {signal: controller.signal});
      if (!controller.signal.aborted) {setN8nRunning(data.running);setN8nEditor(data.editorUrl);}
    } catch {if (!controller.signal.aborted) setN8nRunning(false);}};
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {controller.abort();window.clearInterval(timer);};
  }, []);
  useEffect(() => {
    if (!job || job.status !== 'running') return;
    const controller = new AbortController();
    const poll = async () => {try {const data = await api<{job: GenerationJob}>(`/api/generation/${job.id}`, {signal: controller.signal}); if (!controller.signal.aborted) {setJob(data.job); if (data.job.status === 'passed') onFinished(data.job.slug);}} catch (reason) {if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));}};
    void poll(); const timer = window.setInterval(() => void poll(), 1200); return () => {controller.abort();window.clearInterval(timer);};
  }, [job?.id, job?.status, onFinished]);

  const selectedTemplate = useMemo(() => templates.find((item) => item.id === templateId), [templateId, templates]);
  const stageIndex = Math.max(0, stages.findIndex((stage) => stage.id === (job?.stage || 'setup')));
  const progress = job?.status === 'passed' ? 100 : Math.min(99, job?.progress ?? 0);
  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);setError('');
    try {const data = await api<{job: GenerationJob}>('/api/generation', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({content, templateId, audioMode, provider, n8nWebhook: provider === 'n8n' ? n8nWebhook : undefined})});setJob(data.job);onSelectJob(data.job.id);setHistory(current => [data.job, ...current.filter(item => item.id !== data.job.id)]);window.localStorage.setItem(ACTIVE_GENERATION_KEY, data.job.id);setShowLog(true);} catch (reason) {setError(reason instanceof Error ? reason.message : String(reason));} finally {setSubmitting(false);}
  };
  return <div className="generate-panel">
    <div className="generate-head"><div><span className="eyebrow">GENERATION DESK</span><h2>{mode === 'generate' ? 'Viết content → Gent video' : mode === 'activity' ? 'Lịch sử tạo video' : 'Job đang chạy / gần nhất'}</h2><p>Chọn template, audio và theo dõi pipeline ngay trong dashboard.</p></div></div>
    {mode === 'generate' && <div className="generate-form">
      <label className="content-field">Nội dung / brief<textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Ví dụ: Giải thích thuật toán Bresenham cho sinh viên mới học đồ họa máy tính…" maxLength={40000}/><span>{content.length.toLocaleString('vi-VN')} / 40.000</span></label>
      <div className="generate-fields"><label>Template<select value={templateId} onChange={(event) => setTemplateId(event.target.value)}>{templates.map((template) => <option value={template.id} key={template.id}>{template.name} · {template.id}</option>)}</select></label><label>Audio<select value={audioMode} onChange={(event) => setAudioMode(event.target.value)}><option value="template">Template mặc định</option><option value="full">Full: music + SFX</option><option value="music">Music</option><option value="sfx">SFX</option><option value="voice-only">Voice only</option></select></label></div>
      {selectedTemplate && <div className="template-note"><strong>{selectedTemplate.name}</strong><span>{selectedTemplate.description}</span><small>{selectedTemplate.behavior} · {selectedTemplate.aspectRatio}{selectedTemplate.defaultBgMusic ? ` · nhạc mặc định: ${selectedTemplate.defaultBgMusic.split('/').pop()}` : ''}</small></div>}
      <div className="provider-tabs"><button className={provider === 'local' ? 'active' : ''} onClick={() => setProvider('local')}><Terminal size={15}/> Local Codex</button><button className={provider === 'n8n' ? 'active' : ''} onClick={() => setProvider('n8n')}><Workflow size={15}/> n8n webhook {n8nRunning ? <i>online</i> : n8nConfigured ? <i>configured</i> : null}</button></div>
      {provider === 'n8n' && <><label>Webhook URL<input value={n8nWebhook} onChange={(event) => setN8nWebhook(event.target.value)} placeholder="http://127.0.0.1:5689/webhook/motion-desk-generate"/><small className="field-hint">n8n {n8nRunning ? 'đang online.' : 'chưa trả lời ở localhost:5689; import workflow rồi bật webhook trước khi chạy.'} Workflow gọi runner local và theo dõi trạng thái.</small></label><a className="button ghost" href={`${n8nEditor}/workflow/motionDeskVideoGen`} target="_blank" rel="noreferrer">Mở workflow n8n</a></>}
      <div className="generate-actions"><button className="button primary" disabled={submitting || jobs.some(item => item.status === 'running') || content.trim().length < 20 || (provider === 'n8n' && !n8nWebhook)} onClick={() => void submit()}><Send size={16}/> Bắt đầu generate</button><span><CloudCog size={14}/> {provider === 'n8n' ? 'Đi qua n8n local' : 'Chạy pipeline bằng Codex local'}</span></div>
    </div>}
    {mode === 'activity' && history.length > 0 && <div className="generation-history"><span className="eyebrow">JOB HISTORY</span>{history.map(item => <button className="history-row" aria-pressed={item.id === job?.id} key={item.id} onClick={() => {onSelectJob(item.id);setJob(item);window.localStorage.setItem(ACTIVE_GENERATION_KEY, item.id);}}><span className={`history-dot ${item.status}`}/><span><strong>{item.slug}</strong><small>{item.status} · {item.stage} · {new Date(item.startedAt).toLocaleString('vi-VN')}</small></span></button>)}</div>}
    {!job && mode !== 'generate' && <p className="helper">Chưa có job. Chọn Generate để viết nội dung và tạo video.</p>}
    {job && <div className="workflow-live">{job.executionUrl && <a className="button ghost" href={job.executionUrl} target="_blank" rel="noreferrer">Xem execution trong n8n</a>}<div className="job-banner"><div className={`job-orb ${job.status}`}>{job.status === 'running' ? <LoaderCircle size={18}/> : job.status === 'passed' ? <Check size={18}/> : <CircleAlert size={18}/>}</div><div><strong>{job.status === 'running' ? 'Đang gent video' : job.status === 'passed' ? 'Đã gent xong' : job.status === 'interrupted' ? 'Job bị gián đoạn' : 'Generate bị lỗi'}</strong><small>{job.slug} · {job.provider === 'n8n' ? 'n8n' : 'local Codex'} · {job.templateId}</small></div><button className="button ghost" onClick={() => setShowLog(current => !current)}>{showLog ? 'Ẩn log' : 'Xem log'}</button></div><p className="helper">{job.provider === 'n8n' ? 'n8n nhận yêu cầu → gọi runner → theo dõi kết quả.' : 'Job này chạy trực tiếp bằng Codex local.'} Các bước bên dưới chạy trong runner; dấu tick dựa trên file đã tạo.</p><div className="workflow-track">{stages.map((stage, index) => <div className={`workflow-step ${job.completedStages?.includes(stage.id) || job.status === 'passed' ? 'done' : ''} ${index === stageIndex && job.status === 'running' ? 'active' : ''} ${index === stageIndex && ['failed', 'interrupted'].includes(job.status) ? 'failed' : ''}`} key={stage.id}><span className="workflow-index">{job.completedStages?.includes(stage.id) || job.status === 'passed' ? <Check size={13}/> : index + 1}</span><strong>{stage.label}</strong><small>{stage.hint}</small></div>)}</div><div className="progress-line"><span style={{width: `${progress}%`}}/></div><div className="workflow-meta"><span>{job.stageSource === 'artifacts' ? 'Bước kế tiếp chưa có đầu ra:' : 'Stage hiện tại:'} <strong>{stages[stageIndex]?.label || job.stage}</strong></span><span>{progress}% · ước tính</span></div><button className="log-toggle" onClick={() => setShowLog(!showLog)}>{showLog ? <ChevronDown size={15}/> : <Play size={15}/>} {showLog ? 'Ẩn log' : 'Xem log trực tiếp'} <span>{job.log.length} dòng</span></button>{showLog && <pre className="generation-log">{job.log.join('\n') || 'Đang chờ output từ runner…'}</pre>}</div>}
    {error && <div className="generation-error"><CircleAlert size={16}/>{error}</div>}
    {job?.failure && <div className="generation-error auth-error"><CircleAlert size={16}/><span><strong>{job.failure.message}</strong><br/>{job.failure.action}</span></div>}
  </div>;
}
