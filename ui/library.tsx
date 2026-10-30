import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Download, Film, Search, Sparkles, X} from 'lucide-react';
import {TEMPLATE_LOOKS, timecode, when, type Project} from './api';

export function Library({projects, go, canEdit}: {projects: Project[]; go: (route: string) => void; canEdit: boolean}) {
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
    {open && <Viewer project={open} onClose={() => setOpen(null)}/>}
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

function Viewer({project, onClose}: {project: Project; onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="viewer" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label={project.title}>
    <div className="viewer-body">
      <video src={project.previewUrl!} controls autoPlay playsInline className={project.height > project.width ? 'portrait' : 'landscape'}/>
      <div className="viewer-side">
        <button className="btn-line icon close" onClick={() => ref.current?.close()} aria-label="Đóng"><X size={18}/></button>
        <h2>{project.title}</h2>
        <dl>
          <div><dt>Phong cách</dt><dd>{TEMPLATE_LOOKS[project.templateId]?.label || project.templateId}</dd></div>
          <div><dt>Thời lượng</dt><dd className="mono">{timecode(project.totalFrames, project.fps)}</dd></div>
          <div><dt>Khung hình</dt><dd className="mono">{project.width}×{project.height}</dd></div>
          <div><dt>Số cảnh</dt><dd className="mono">{project.sceneCount}</dd></div>
          <div><dt>Mã dự án</dt><dd className="mono slug">{project.slug}</dd></div>
        </dl>
        <a className="btn-gold" href={project.previewUrl!} download={`${project.slug}.mp4`}><Download size={18}/> Tải MP4</a>
      </div>
    </div>
  </dialog>;
}
