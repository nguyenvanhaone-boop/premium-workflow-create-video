import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Check, CircleAlert, Film, Gauge, Play, RefreshCw, Save, Search, SlidersHorizontal, Sparkles, Workflow, WandSparkles} from 'lucide-react';
import './styles.css';
import {GenerationPanel, type GenerationJob} from './generation';

type Scene = {id?: number | string; title?: string; startFrame: number; durationFrames: number};
type Beat = {id: string; sceneId?: number | string; target: string; kind: string; startFrame: number; durationInFrames: number; easing?: string; anchor?: {source: 'words' | 'segments'; phrase: string; occurrence?: number; edge?: 'start' | 'end'; offsetFrames?: number}; from?: Record<string, number>; to?: Record<string, number>};
type Spec = {slug: string; fps: number; width: number; height: number; totalFrames: number; video?: {title?: string}; scenes: Scene[]; motion?: {version: number; beats: Beat[]}; uiRevision?: string};
type Project = {slug: string; title: string; templateId: string; fps: number; width: number; height: number; totalFrames: number; sceneCount: number; hasMotion: boolean; motionBeats: number; hasTimeline: boolean; hasPreview: boolean; renderEnabled: boolean};
type Detail = Project & {spec: Spec; revision: string; previewRevision: string | null; previewUrl: string | null; editable: Record<string, string[]>; files: {name: string; url: string; type: string; revision: string | null}[]; timeline: {words?: unknown[]; segments?: unknown[]; captions?: unknown[]} | null};
type Job = {id: string; type: string; status: string; log: string[]; outputUrl?: string; exitCode?: number};
type ServiceState = {running: boolean; installed?: boolean; port?: number; editorUrl?: string; webhookUrl?: string};

const TASKS = [
  ['01', 'Chọn project & preview', 'Mở đúng video, xem file xuất và nhảy tới từng cảnh.'],
  ['02', 'Chỉnh cue / beat', 'Điều chỉnh thời điểm, độ dài và easing của motion.'],
  ['03', 'Lưu có backup', 'Ghi spec an toàn, tạo bản sao trước khi sửa.'],
  ['04', 'Resolve cue', 'Tính lại frame từ lời thoại sau khi đổi anchor.'],
  ['05', 'Verify motion', 'Kiểm tra target, timeline, safe-area và media.'],
  ['06', 'Render preview', 'Xuất bản xem thử từ source Bresenham hiện tại.'],
  ['07', 'Viết content & gent', 'Nhập brief, chọn template/audio và tạo project mới.'],
  ['08', 'Theo dõi n8n workflow', 'Xem stage, progress và log trực tiếp trong dashboard.'],
  ['09', 'n8n riêng cho project', 'Instance local :5689, database riêng và workflow đã publish.'],
];

const request = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, init);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload as T;
};

function formatTime(frames: number, fps: number) {
  const seconds = Math.max(0, frames / fps);
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selectedBeatId, setSelectedBeatId] = useState('');
  const [sceneFilter, setSceneFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [generationJobs, setGenerationJobs] = useState<GenerationJob[]>([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{kind: 'ok' | 'error'; text: string} | null>(null);
  const [dirty, setDirty] = useState(false);
  const [frame, setFrame] = useState(0);
  const [stillUrl, setStillUrl] = useState('');
  const [selectedGeneration, setSelectedGeneration] = useState('');
  const [activity, setActivity] = useState<(Job & {slug: string; startedAt: string})[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [dashboardTab, setDashboardTab] = useState<'overview' | 'generate' | 'projects' | 'activity'>('overview');
  const [motionDeskOnline, setMotionDeskOnline] = useState(false);
  const [n8n, setN8n] = useState<ServiceState>({running: false});
  const completedJobs = useRef(new Set<string>());
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const blocked = Boolean(busy) || activity.some(job => job.status === 'running');
  const jobDisabled = blocked || dirty || !detail?.renderEnabled;
  const report = useCallback((error: unknown) => setMessage({kind: 'error', text: error instanceof Error ? error.message : String(error)}), []);
  const videoRef = useRef<HTMLVideoElement>(null);

  const refreshProjects = useCallback(async () => {
    const result = await request<{projects: Project[]}>('/api/projects');
    setProjects(result.projects);
    setSelectedSlug((current) => current || result.projects[0]?.slug || '');
  }, []);
  const onGenerationFinished = useCallback((slug?: string) => {void refreshProjects().catch(report); if (slug) setSelectedSlug(slug);}, [refreshProjects, report]);

  const loadDetail = useCallback(async (slug: string) => {
    if (!slug) return;
    setBusy('load');
    try {
      const data = await request<Detail>(`/api/projects/${encodeURIComponent(slug)}`);
      setDetail(data);
      setSelectedBeatId(current => data.spec.motion?.beats.some(b => b.id === current) ? current : data.spec.motion?.beats[0]?.id || '');
      setDirty(false);
    } catch (error) { setMessage({kind: 'error', text: error instanceof Error ? error.message : String(error)}); }
    finally { setBusy(''); }
  }, []);

  useEffect(() => { void refreshProjects().catch(report); }, [refreshProjects, report]);
  useEffect(() => {
    const refreshServices = async () => {
      try {
        const [desk, workflow] = await Promise.all([
          request<{status: string}>('/api/health'),
          request<ServiceState>('/api/n8n/status'),
        ]);
        setMotionDeskOnline(desk.status === 'ok');
        setN8n(workflow);
      } catch { setMotionDeskOnline(false); setN8n({running: false}); }
    };
    void refreshServices();
    const timer = window.setInterval(() => void refreshServices(), 5000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let polling = false;
    const refreshGenerationJobs = async () => {
      if (polling) return;
      polling = true;
      try {
        const result = await request<{jobs: (Job & {slug: string; startedAt: string})[]}>('/api/activity', {signal: controller.signal});
        if (!controller.signal.aborted) {
          setActivity(result.jobs);
          setGenerationJobs(result.jobs.filter(job => job.type === 'generation') as GenerationJob[]);
          setHistoryError('');
        }
      } catch { if (!controller.signal.aborted) setHistoryError('Không tải được lịch sử. Đang kết nối lại…'); }
      finally {polling = false;}
    };
    void refreshGenerationJobs();
    const timer = window.setInterval(() => void refreshGenerationJobs(), 1500);
    return () => {controller.abort();window.clearInterval(timer);};
  }, []);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirtyRef.current) {event.preventDefault(); event.returnValue = '';}};
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => {
    setDetail(null); setJobs([]); setStillUrl(''); setSearch(''); setSceneFilter('all'); setFrame(0);
    void loadDetail(selectedSlug);
  }, [loadDetail, selectedSlug]);

  const beats = detail?.spec.motion?.beats || [];
  const selectedBeat = beats.find((beat) => beat.id === selectedBeatId) || beats[0];
  const visibleBeats = useMemo(() => beats.filter((beat) => {
    const sceneOk = sceneFilter === 'all' || String(beat.sceneId) === sceneFilter;
    const searchOk = !search || `${beat.id} ${beat.target} ${beat.anchor?.phrase || ''}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'));
    return sceneOk && searchOk;
  }), [beats, sceneFilter, search]);

  const updateBeat = (patch: Partial<Beat>) => {
    if (!detail || !selectedBeat || blocked || !detail.renderEnabled) return;
    const nextBeats = beats.map((beat) => beat.id === selectedBeat.id ? {...beat, ...patch} : beat);
    setDetail({...detail, spec: {...detail.spec, motion: detail.spec.motion ? {...detail.spec.motion, beats: nextBeats} : undefined}});
    setDirty(true);
    setMessage(null);
  };

  const save = async () => {
    if (!detail || blocked) return;
    setBusy('save');
    try {
      const saved = await request<Detail>(`/api/projects/${detail.slug}`, {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({revision: detail.revision, motion: detail.spec.motion})});
      setDetail(saved); setDirty(false); setMessage({kind: 'ok', text: 'Đã kiểm tra và lưu cue. Frame đã được tính lại theo lời thoại; thay đổi có bản sao lưu.'});
      await refreshProjects();
    } catch (error) { setMessage({kind: 'error', text: error instanceof Error ? error.message : String(error)}); }
    finally { setBusy(''); }
  };

  const runJob = async (type: 'resolve' | 'verify' | 'render' | 'still') => {
    if (!detail || blocked) return;
    if (dirty) { setMessage({kind: 'error', text: 'Hãy lưu thay đổi trước khi chạy tác vụ.'}); return; }
    setBusy(type);
    try {
      const result = await request<{job: Job}>(`/api/projects/${detail.slug}/${type}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({revision: detail.revision, ...(type === 'still' ? {frame} : {})})});
      setJobs((current) => [result.job, ...current]);
      setMessage({kind: 'ok', text: type === 'render' ? 'Đang xuất toàn bộ MP4. Có thể mất vài phút.' : `Đang chạy ${type}.`});
    } catch (error) { setMessage({kind: 'error', text: error instanceof Error ? error.message : String(error)}); }
    finally { setBusy(''); }
  };

  useEffect(() => {
    if (!selectedSlug) return;
    const controller = new AbortController();
    let polling = false;
    const poll = async () => {
      if (polling) return;
      polling = true;
      try {
        const result = await request<{jobs: Job[]}>(`/api/projects/${selectedSlug}/jobs`, {signal: controller.signal});
        if (controller.signal.aborted) return;
        setJobs(result.jobs);
        for (const job of result.jobs) {
          if (job.status === 'running' || completedJobs.current.has(job.id)) continue;
          completedJobs.current.add(job.id);
          if (job.status === 'failed' || job.status === 'interrupted') {report(job.log[job.log.length - 1] || 'Tác vụ thất bại. Xem log bên dưới.'); continue;}
          if (job.type === 'still' && job.outputUrl) setStillUrl(job.outputUrl);
          if (['render', 'still', 'resolve'].includes(job.type)) {
            const updated = await request<Detail>(`/api/projects/${selectedSlug}`, {signal: controller.signal});
            if (!controller.signal.aborted) setDetail(current => {
              if (!current || current.slug !== selectedSlug) return current;
              return dirtyRef.current ? {...current, files: updated.files, previewUrl: updated.previewUrl, previewRevision: updated.previewRevision} : updated;
            });
          }
        }
      } catch (error) {if (!controller.signal.aborted) report(error);}
      finally {polling = false;}
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1500);
    return () => {controller.abort();window.clearInterval(timer);};
  }, [selectedSlug, report]);

  const seekFrame = (value: number) => {
    if (!detail) return;
    if (!Number.isFinite(value)) return;
    const next = Math.max(0, Math.min(detail.totalFrames - 1, value));
    setFrame(next);
    if (videoRef.current?.readyState) videoRef.current.currentTime = next / detail.fps;
  };
  const seekScene = (scene: Scene) => seekFrame(scene.startFrame || 0);
  const selectBeat = (beat: Beat) => {
    setSelectedBeatId(beat.id);
    const scene = detail?.spec.scenes.find(s => s.id === beat.sceneId);
    seekFrame((scene?.startFrame || 0) + beat.startFrame);
  };
  const allowed = (field: string) => Boolean(selectedBeat && detail?.editable[selectedBeat.id]?.includes(field));
  const previewStale = dirty || Boolean(detail?.previewRevision && detail.previewRevision !== detail.revision);
  const previewLabel = dirty ? 'CHƯA LƯU' : previewStale ? 'CẦN RENDER LẠI' : detail?.previewRevision ? 'KHỚP SPEC ĐÃ LƯU' : 'BẢN XUẤT CÓ SẴN';
  const runningJobs = activity.filter(job => job.status === 'running').length;
  const latestJob = activity[0];

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><Sparkles size={17}/></span><div><strong>Motion Desk</strong><small>video workflow / local studio</small></div></div>
      <div className="top-actions"><span className="live-dot"/> local only <button className="icon-button" title="Tải lại project" disabled={blocked || dirty} onClick={() => {void refreshProjects().catch(report); void loadDetail(selectedSlug);}}><RefreshCw size={16}/></button></div>
    </header>
    <main className="workspace">
      <aside className="rail">
        <div className="eyebrow">PROJECTS / {projects.length}</div>
        <div className="project-list">{projects.map((project) => <button key={project.slug} className={`project-card ${selectedSlug === project.slug ? 'active' : ''}`} disabled={blocked || dirty} onClick={() => {setSelectedSlug(project.slug);setDashboardTab('projects');}}><span className="project-number">{project.slug === '2026-10-01-bresenham-explained' ? '01' : '·'}</span><span className="project-copy"><strong>{project.title}</strong><small>{project.templateId} · {project.sceneCount} cảnh</small></span><span className={`status-dot ${project.hasPreview ? 'ready' : ''}`}/></button>)}</div>
        <div className="task-panel"><div className="eyebrow">UPGRADE TRACKER</div>{TASKS.map(([id, title, note]) => <div className="task-row done" key={id}><span className="task-id">{id}</span><span><strong>{title}</strong><small>{note}</small></span><Check size={14}/></div>)}</div>
      </aside>
      <section className="content">
        <section className="control-center card">
          <div className="control-center-head"><div><span className="eyebrow">CONTROL CENTER / LOCAL PIPELINE</span><h2>Một dashboard cho toàn bộ video workflow</h2><p>Viết content, chạy n8n và theo dõi job ở cùng một màn hình.</p></div><div className="control-center-actions"><button className="button accent" onClick={() => {setDashboardTab('generate');window.scrollTo({top: 0, behavior: 'smooth'});}}><Sparkles size={15}/> Tạo video</button>{n8n.editorUrl && <a className="button ghost" href={n8n.editorUrl} target="_blank" rel="noreferrer"><Workflow size={15}/> Mở n8n</a>}</div></div>
          <nav className="dashboard-tabs" aria-label="Khu vực dashboard"><button className={dashboardTab === 'overview' ? 'active' : ''} onClick={() => setDashboardTab('overview')}>Overview</button><button className={dashboardTab === 'generate' ? 'active' : ''} onClick={() => {setDashboardTab('generate');}}>Generate</button><button className={dashboardTab === 'projects' ? 'active' : ''} onClick={() => {setDashboardTab('projects');}}>Projects</button><button className={dashboardTab === 'activity' ? 'active' : ''} onClick={() => {setDashboardTab('activity');}}>Activity</button></nav>
          <div className="health-grid"><div className="health-card"><span className={`health-dot ${motionDeskOnline ? 'online' : ''}`}/><div><strong>Motion Desk</strong><small>{motionDeskOnline ? 'online · API sẵn sàng' : 'offline · đang kết nối'}</small></div></div><div className="health-card"><span className={`health-dot ${n8n.running ? 'online' : ''}`}/><div><strong>n8n local</strong><small>{n8n.running ? `online · :${n8n.port || 5689}` : n8n.installed ? 'đã cài · chưa chạy' : 'chưa cài / chưa chạy'}</small></div></div><div className="metric-card"><span>PROJECTS</span><strong>{projects.length}</strong><small>project trong workspace</small></div><div className="metric-card"><span>RUNNING JOBS</span><strong>{runningJobs}</strong><small>{latestJob ? `mới nhất: ${latestJob.status}` : 'chưa có job'}</small></div></div>
        </section>
        {historyError && <div role="alert" className="generation-error">{historyError}</div>}
        <div hidden={dashboardTab === 'projects'}><GenerationPanel jobs={generationJobs} selectedJobId={selectedGeneration} onSelectJob={setSelectedGeneration} mode={dashboardTab} onFinished={onGenerationFinished} /></div>
        <div hidden={dashboardTab !== 'projects'}>
        <div className="page-heading"><div><div className="eyebrow">EDITOR / {detail?.slug || 'loading'}</div><h1>{detail?.title || 'Motion Desk'}</h1><p>Chạm vào beat để chỉnh nhịp chuyển động theo lời thoại, rồi verify và xuất preview.</p></div><div className="heading-actions"><button className="button accent" onClick={() => setDashboardTab('generate')} disabled={blocked || dirty}><Sparkles size={16}/> Viết content & gent</button><button className="button ghost" onClick={() => void runJob('resolve')} disabled={jobDisabled || !detail?.hasMotion}><WandSparkles size={16}/> Resolve cue</button><button className="button ghost" onClick={() => void runJob('verify')} disabled={jobDisabled || !detail?.hasMotion}><Gauge size={16}/> Verify</button><button className="button primary" onClick={() => void save()} disabled={!dirty || blocked || !detail?.renderEnabled}><Save size={16}/> {busy === 'save' ? 'Đang lưu…' : 'Lưu thay đổi'}</button>{dirty && <button className="button ghost" disabled={blocked} onClick={() => void loadDetail(selectedSlug)}>Bỏ thay đổi</button>}</div></div>

        <div className="notice-bar"><span className="notice-icon"><WandSparkles size={15}/></span><span><strong>Phạm vi an toàn:</strong> UI đang chỉnh motion của project Bresenham hiện tại. Project khác chỉ xem preview và metadata.</span><span className="notice-tag">{detail?.renderEnabled ? 'RENDER ENABLED' : 'VIEW ONLY'}</span></div>
        <div className="studio-grid">
          <section className="preview-card card"><div className="card-head"><div><span className="eyebrow">PREVIEW MONITOR</span><h2>{detail?.hasPreview ? 'Bản xuất hiện tại' : 'Chưa có bản xuất'}</h2></div><div className={`preview-state ${previewStale ? 'stale' : ''}`}>{previewLabel}</div></div>{detail?.previewUrl ? <div className="video-wrap"><video ref={videoRef} controls preload="metadata" onTimeUpdate={(e) => setFrame(Math.min(detail.totalFrames - 1, Math.floor(e.currentTarget.currentTime * detail.fps)))} src={`${detail.previewUrl}?v=${detail.previewRevision || 'current'}`} /><div className="video-caption"><Film size={14}/> {detail.width}×{detail.height} · {detail.fps} fps <span>·</span> {formatTime(detail.totalFrames, detail.fps)} <span className="video-spacer"/><button className="mini-button" onClick={() => void runJob('still')} disabled={jobDisabled}><Play size={13}/> Dựng 1 frame</button><button className="mini-button" onClick={() => void runJob('render')} disabled={jobDisabled}><Play size={13}/> Xuất MP4 đầy đủ</button></div></div> : <div className="empty-preview"><Film size={28}/><p>Project này chưa có file MP4 trong output.</p></div>}<div className="scene-strip">{detail?.spec.scenes.map((scene, index) => <button key={String(scene.id ?? scene.startFrame ?? index)} onClick={() => seekScene(scene)}><span>{String(index + 1).padStart(2, '0')}</span><strong>{scene.title || `Cảnh ${index + 1}`}</strong><small>{formatTime(scene.startFrame, detail.fps)}</small></button>)}</div></section>
          <section className="editor-card card"><div className="card-head"><div><span className="eyebrow">BEAT INSPECTOR</span><h2>{selectedBeat ? selectedBeat.id : 'Chọn một beat'}</h2></div><SlidersHorizontal size={18}/></div>{selectedBeat ? <fieldset disabled={blocked || !detail?.renderEnabled} className="form-stack"><label>Target<input readOnly value={selectedBeat.target}/></label><div className="form-row"><label>Kind<select disabled value={selectedBeat.kind}><option>{selectedBeat.kind}</option></select></label><label>Easing<select disabled={!allowed('easing')} value={selectedBeat.easing || 'linear'} onChange={(e) => updateBeat({easing: e.target.value})}><option>linear</option><option>easeOut</option><option>easeInOut</option><option>spring</option></select></label></div><div className="form-row"><label>Start frame<input disabled={Boolean(selectedBeat.anchor)} type="number" min="0" step="1" value={selectedBeat.startFrame} onChange={(e) => updateBeat({startFrame: Number(e.target.value)})}/></label><label>Duration<input disabled={!allowed('durationInFrames')} title={String(selectedBeat.sceneId) === '6' ? 'Scene 6 dùng duration cố định trong state machine' : undefined} type="number" min="1" step="1" value={selectedBeat.durationInFrames} onChange={(e) => updateBeat({durationInFrames: Number(e.target.value)})}/></label></div><div className="anchor-box"><div className="anchor-title"><span>VOICE ANCHOR</span>{selectedBeat.anchor ? <span className="pill">{selectedBeat.anchor.source}</span> : <span className="muted">manual frame</span>}</div>{selectedBeat.anchor ? <><div className="form-row"><label>Nguồn cue<select value={selectedBeat.anchor.source} onChange={(e) => updateBeat({anchor: {...selectedBeat.anchor!, source: e.target.value as 'words' | 'segments'}})}><option value="words">Từng từ</option><option value="segments">Đoạn thoại</option></select></label><label>Mốc<select value={selectedBeat.anchor.edge || 'start'} onChange={(e) => updateBeat({anchor: {...selectedBeat.anchor!, edge: e.target.value as 'start' | 'end'}})}><option value="start">Bắt đầu</option><option value="end">Kết thúc</option></select></label></div><label>Phrase<input value={selectedBeat.anchor.phrase} onChange={(e) => updateBeat({anchor: {...selectedBeat.anchor!, phrase: e.target.value}})}/></label><div className="form-row"><label>Occurrence<input type="number" min="1" step="1" value={selectedBeat.anchor.occurrence || 1} onChange={(e) => updateBeat({anchor: {...selectedBeat.anchor!, occurrence: Number(e.target.value)}})}/></label><label>Offset<input type="number" step="1" value={selectedBeat.anchor.offsetFrames || 0} onChange={(e) => updateBeat({anchor: {...selectedBeat.anchor!, offsetFrames: Number(e.target.value)}})}/></label></div></> : <p className="helper">Beat này dùng frame cố định. Cảnh vẫn chạy theo motion source hiện có.</p>}</div><p className="helper">Lưu sẽ tạo backup trước khi ghi. Frame của cue được tính lại khi lưu; dùng Offset để dịch nhịp. Cảnh 6 chỉ hỗ trợ chỉnh cue, chưa chỉnh duration/easing từ UI.</p></fieldset> : <div className="empty-editor">Chọn beat ở timeline bên dưới để bắt đầu.</div>}</section>
        </div>
        {detail?.renderEnabled && <section className="frame-controls card"><label>Frame toàn video<input aria-label="Frame toàn video" type="number" min="0" max={detail.totalFrames - 1} value={frame} onChange={e => seekFrame(Number(e.target.value))}/></label><span>{formatTime(frame, detail.fps)} · Chọn beat để tới thời điểm bắt đầu.</span><button className="button" disabled={jobDisabled} onClick={() => void runJob('still')}>Dựng frame đã chọn</button></section>}
        {stillUrl && <section className="still-card card"><div className="card-head"><h2>Khung hình từ source tại lần dựng gần nhất</h2><button className="button" onClick={() => setStillUrl('')}>Ẩn ảnh</button></div><img src={stillUrl} alt="Khung hình được Remotion dựng từ source đã lưu"/></section>}
        <section className="timeline-card card"><div className="card-head"><div><span className="eyebrow">MOTION TIMELINE</span><h2>{beats.length} beats · {detail?.spec.scenes.length || 0} scenes</h2></div><div className="timeline-tools"><label className="search"><Search size={15}/><input placeholder="Tìm beat, target…" value={search} onChange={(e) => setSearch(e.target.value)}/></label><select aria-label="Lọc cảnh" value={sceneFilter} onChange={(e) => setSceneFilter(e.target.value)}><option value="all">Tất cả cảnh</option>{detail?.spec.scenes.filter(scene => scene.id !== undefined).map((scene) => <option value={String(scene.id)} key={String(scene.id)}>Cảnh {scene.id}</option>)}</select></div></div><div className="beat-table"><div className="table-row table-header"><span>ID / CUE</span><span>SCENE</span><span>KIND</span><span>FRAME</span><span>DURATION</span><span/></div>{visibleBeats.map((beat) => <button className={`table-row beat-row ${selectedBeat?.id === beat.id ? 'selected' : ''}`} key={beat.id} onClick={() => selectBeat(beat)}><span><strong>{beat.id}</strong><small>{beat.anchor?.phrase || 'manual timing'}</small></span><span>#{beat.sceneId}</span><span><i className={`kind-chip kind-${beat.kind}`}>{beat.kind}</i></span><span>{beat.startFrame}</span><span>{beat.durationInFrames}f</span><span>›</span></button>)}</div>{visibleBeats.length === 0 && <div className="empty-table">Không có beat phù hợp.</div>}</section>
        {detail && detail.files.length > 0 && <section className="exports card"><div className="card-head"><h2>File xuất</h2></div><div>{detail.files.map(file => <a key={file.url} href={file.url} target="_blank" rel="noreferrer">{file.type.toUpperCase()} · {file.name}</a>)}</div></section>}
        </div>
        {message && <div role="status" aria-live="polite" className={`toast ${message.kind}`}><span>{message.kind === 'ok' ? <Check size={16}/> : <CircleAlert size={16}/>}</span>{message.text}<button aria-label="Đóng thông báo" onClick={() => setMessage(null)}>×</button></div>}
        {dashboardTab === 'activity' && activity.some(job => job.type !== 'generation') && <section className="jobs-card card"><div className="card-head"><div><span className="eyebrow">ACTIVITY</span><h2>Render, verify & chỉnh motion</h2></div></div>{activity.filter(job => job.type !== 'generation').map((job) => <div className="job-row" key={job.id}><span className={`job-status ${job.status}`}/><strong>{job.type}</strong><span>{job.status}</span><code>{job.outputUrl && <a href={job.outputUrl} target="_blank" rel="noreferrer">Mở output</a>}<details><summary>Log đầy đủ</summary><pre>{job.log.join('') || 'Đang chờ…'}</pre></details></code></div>)}</section>}
      </section>
    </main>
  </div>;
}

class ErrorBoundary extends React.Component<React.PropsWithChildren, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() {return {failed: true};}
  render() {return this.state.failed ? <main className="content"><h1>Không thể mở editor</h1><p>Tải lại trang để kết nối lại với project.</p><button className="button" onClick={() => location.reload()}>Tải lại</button></main> : this.props.children;}
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>);
