import React, {useEffect, useMemo, useRef, useState} from 'react';
import {CircleAlert, Download, Film, LoaderCircle, Pencil, RotateCcw, Search, Sparkles, Trash2, X} from 'lucide-react';
import {api, postJson, TEMPLATE_LOOKS, timecode, when, type Project} from './api';

// Rename, rebuild and delete need the server routes from SCRUM-19. Flip to true once they are on main.
const PROJECT_ACTIONS_READY = false;

export function Library({projects, go, canEdit, canDelete, onChanged}: {projects: Project[]; go: (route: string) => void; canEdit: boolean; canDelete: boolean; onChanged: () => void}) {
  const [query, setQuery] = useState('');
  const [look, setLook] = useState('all');
  const [open, setOpen] = useState<Project | null>(null);
  const videos = useMemo(() => projects.filter((p) => p.hasPreview && p.previewUrl).sort((a, b) => (b.modifiedAt || 0) - (a.modifiedAt || 0)), [projects]);
  const shown = videos.filter((p) => (look === 'all' || p.templateId === look) && (p.title + ' ' + p.slug).toLowerCase().includes(query.trim().toLowerCase()));
  const looks = Array.from(new Set(videos.map((p) => p.templateId)));

  if (!videos.length) return <div className="empty">
    <Film size={32}/><h2>Thư viện đang trống</h2><p>Mỗi video Kinora dựng xong sẽ nằm ở đây, sẵn sàng xem lại và tải về.</p>
    {canEdit && <button className="btn-gold" onClick={() => go('studio')}><Sparkles size={18}/> Tạo video đầu tiên</button>}
  </div>;

  return <div className="library">
    <div className="toolbar">
      <label className="search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm theo tiêu đề…" aria-label="Tìm video"/></label>
      <div className="segmented" role="group" aria-label="Lọc theo phong cách">
        <button aria-pressed={look === 'all'} onClick={() => setLook('all')}>Tất cả <span className="mono">{videos.length}</span></button>
        {looks.map((id) => <button key={id} aria-pressed={look === id} onClick={() => setLook(id)}>{TEMPLATE_LOOKS[id]?.label || id.split('/').pop()}</button>)}
      </div>
    </div>
    {shown.length === 0 ? <p className="empty-inline">Không có video khớp “{query}”. <button className="btn-text" onClick={() => {setQuery(''); setLook('all');}}>Xoá bộ lọc</button></p> :
    <div className="video-grid">
      {shown.map((project) => <VideoCard key={project.slug} project={project} onOpen={() => setOpen(project)}/>)}
    </div>}
    {open && <Viewer project={open} onClose={() => setOpen(null)} go={go} canEdit={canEdit && PROJECT_ACTIONS_READY} canDelete={canDelete && PROJECT_ACTIONS_READY} onChanged={onChanged}/>}
  </div>;
}

function VideoCard({project, onOpen}: {project: Project; onOpen: () => void}) {
  const ref = useRef<HTMLVideoElement>(null);
  const portrait = project.height > project.width;
  return <button className={`video-card ${portrait ? 'portrait' : 'landscape'}`} onClick={onOpen}
    onMouseEnter={() => void ref.current?.play().catch(() => undefined)} onMouseLeave={() => { if (ref.current) { ref.current.pause(); ref.current.currentTime = 1; } }}
    onFocus={() => void ref.current?.play().catch(() => undefined)} onBlur={() => ref.current?.pause()}>
    <span className="poster" style={{aspectRatio: `${project.width} / ${project.height}`}}><video ref={ref} src={`${project.previewUrl}#t=1`} muted playsInline preload="metadata" loop/><span className="duration mono">{timecode(project.totalFrames, project.fps)}</span></span>
    <span className="card-body">
      <strong>{project.title}</strong>
      <small><i style={{background: TEMPLATE_LOOKS[project.templateId]?.accent || '#8E7BFF'}}/><span>{TEMPLATE_LOOKS[project.templateId]?.label || project.templateId} · {project.sceneCount} cảnh</span>{project.modifiedAt && <span className="mono">{when(project.modifiedAt)}</span>}</small>
    </span>
  </button>;
}

const TITLE_MAX = 120;

function Viewer({project, onClose, go, canEdit, canDelete, onChanged}: {project: Project; onClose: () => void; go: (route: string) => void; canEdit: boolean; canDelete: boolean; onChanged: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(project.title);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState<'' | 'rename' | 'rerender' | 'delete'>('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Enter saves and then blur fires too; the ref stops the second save and the save after Esc.
  const editing = useRef(false);
  const url = `/api/projects/${encodeURIComponent(project.slug)}`;
  const fail = (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason));
  useEffect(() => { ref.current?.showModal(); }, []);
  // Delete confirm resets after 4s or on blur, not on mouse leave: the wider label wraps on phones
  // and would slip out from under the pointer.
  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const startRename = () => { editing.current = true; setDraft(title); setError(''); };
  const cancelRename = () => { editing.current = false; setDraft(null); setError(''); };
  const rename = async (value: string) => {
    if (!editing.current) return;
    const next = value.trim();
    if (!next) { setError('Tên không được để trống'); return; }
    if (next === title) { cancelRename(); return; }
    editing.current = false;
    setBusy('rename'); setError('');
    try { await postJson(url, {title: next}, 'PATCH'); setTitle(next); setDraft(null); onChanged(); }
    catch (reason) { editing.current = true; fail(reason); }
    finally { setBusy(''); }
  };
  const rerender = async () => {
    setBusy('rerender'); setError('');
    try { await postJson(`${url}/rerender`, {}); onChanged(); go('runs'); }
    catch (reason) { setError(reason instanceof Error && reason.message === 'HTTP 409' ? 'Đang có tác vụ khác chạy, thử lại sau.' : reason instanceof Error ? reason.message : String(reason)); setBusy(''); }
  };
  const remove = async () => {
    setBusy('delete'); setError('');
    try { await api(url, {method: 'DELETE'}); onChanged(); ref.current?.close(); }
    catch (reason) { fail(reason); setConfirmDelete(false); setBusy(''); }
  };

  return <dialog ref={ref} className="viewer" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label={title}>
    <div className="viewer-body">
      <video src={project.previewUrl!} controls autoPlay playsInline className={project.height > project.width ? 'portrait' : 'landscape'}/>
      <div className="viewer-side">
        <button className="btn-line icon close" onClick={() => ref.current?.close()} aria-label="Đóng"><X size={18}/></button>
        {draft === null
          ? <div className="viewer-title">
            <h2>{title}</h2>
            {canEdit && <button className="btn-line sm icon" onClick={startRename} aria-label="Đổi tên video"><Pencil size={14}/></button>}
          </div>
          : <form className="viewer-title" onSubmit={(event) => { event.preventDefault(); void rename(draft); }}>
            <input autoFocus aria-label="Tên video" maxLength={TITLE_MAX} value={draft} disabled={busy === 'rename'}
              onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={() => void rename(draft)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelRename(); } }}/>
            {busy === 'rename' && <LoaderCircle className="spin" size={18}/>}
          </form>}
        {error && <p className="alert" role="alert"><CircleAlert size={16}/><span>{error}</span></p>}
        <dl>
          <div><dt>Phong cách</dt><dd>{TEMPLATE_LOOKS[project.templateId]?.label || project.templateId}</dd></div>
          <div><dt>Thời lượng</dt><dd className="mono">{timecode(project.totalFrames, project.fps)}</dd></div>
          <div><dt>Khung hình</dt><dd className="mono">{project.width}×{project.height}</dd></div>
          <div><dt>Số cảnh</dt><dd className="mono">{project.sceneCount}</dd></div>
          <div><dt>Mã dự án</dt><dd className="mono slug">{project.slug}</dd></div>
        </dl>
        <div className="viewer-actions">
          <a className="btn-gold" href={project.previewUrl!} download={`${project.slug}.mp4`}><Download size={18}/> Tải MP4</a>
          {canEdit && <button className="btn-line" disabled={Boolean(busy)} onClick={() => void rerender()}>{busy === 'rerender' ? <><LoaderCircle className="spin" size={16}/> Đang dựng…</> : <><RotateCcw size={16}/> Dựng lại</>}</button>}
          {canDelete && (confirmDelete
            ? <button className="btn-line danger" disabled={Boolean(busy)} onClick={() => void remove()} onBlur={() => { if (!busy) setConfirmDelete(false); }}>{busy === 'delete' ? <LoaderCircle className="spin" size={16}/> : <Trash2 size={16}/>} Chắc chắn xoá?</button>
            : <button className="btn-line danger" disabled={Boolean(busy)} onClick={() => setConfirmDelete(true)}><Trash2 size={16}/> Xoá</button>)}
        </div>
      </div>
    </div>
  </dialog>;
}
