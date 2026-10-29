import React, {useMemo, useState} from 'react';
import {ChevronRight, CircleAlert, ExternalLink, LoaderCircle, PlayCircle, RotateCcw, Sparkles} from 'lucide-react';
import {STAGES, TEMPLATE_LOOKS, elapsed, explainFailure, jobTitle, postJson, when, type Job} from './api';

const STATUS: Record<string, string> = {running: 'Đang chạy', passed: 'Hoàn tất', failed: 'Lỗi', interrupted: 'Gián đoạn'};

export function Runs({jobs, go, canEdit}: {jobs: Job[]; go: (route: string) => void; canEdit: boolean}) {
  const [openId, setOpenId] = useState('');
  const [filter, setFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const [resuming, setResuming] = useState('');
  const [resumeError, setResumeError] = useState('');
  const resume = async (job: Job) => {
    setResuming(job.id); setResumeError('');
    try { await postJson(`/api/generation/${job.id}/resume`, {}); go('studio'); }
    catch (error) { setResumeError(error instanceof Error ? error.message : String(error)); }
    finally { setResuming(''); }
  };
  const stats = useMemo(() => {
    const finished = jobs.filter((j) => j.status !== 'running');
    const passed = jobs.filter((j) => j.status === 'passed' && j.finishedAt);
    const avg = passed.length ? passed.reduce((n, j) => n + (Date.parse(j.finishedAt!) - Date.parse(j.startedAt)), 0) / passed.length / 1000 : 0;
    return {total: jobs.length, passed: passed.length, rate: finished.length ? Math.round((passed.length / finished.length) * 100) : 0, avg: Math.round(avg)};
  }, [jobs]);
  const shown = jobs.filter((j) => filter === 'all' || (filter === 'passed' ? j.status === 'passed' : j.status === 'failed' || j.status === 'interrupted'));

  if (!jobs.length) return <div className="empty"><PlayCircle size={32}/><h2>Chưa có lượt chạy nào</h2><p>Mỗi lần bấm Tạo video, n8n ghi lại một lượt chạy với từng bước, thời gian và lỗi nếu có.</p><button className="btn-gold" onClick={() => go('studio')}><Sparkles size={18}/> Mở Studio</button></div>;

  return <div className="runs">
    <p className="run-summary">
      <span><b className="mono">{stats.total}</b> lượt chạy</span>
      <span><b className="mono">{stats.rate}%</b> thành công</span>
      <span><b className="mono">{stats.avg ? `${Math.floor(stats.avg / 60)}m ${String(stats.avg % 60).padStart(2, '0')}s` : '—'}</b> trung bình mỗi video (gồm thời gian duyệt)</span>
    </p>
    <div className="toolbar">
      <div className="segmented" role="group" aria-label="Lọc trạng thái">
        <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tất cả</button>
        <button aria-pressed={filter === 'passed'} onClick={() => setFilter('passed')}>Hoàn tất</button>
        <button aria-pressed={filter === 'failed'} onClick={() => setFilter('failed')}>Lỗi</button>
      </div>
    </div>
    <div className="run-table" role="table" aria-label="Lịch sử lượt chạy">
      <div className="run-row head" role="row"><span role="columnheader">Trạng thái</span><span role="columnheader">Video</span><span role="columnheader">Tiến trình</span><span role="columnheader">Bắt đầu</span><span role="columnheader">Thời gian</span><span/></div>
      {shown.map((job) => {
        const open = openId === job.id;
        const failure = explainFailure(job);
        const reached = job.status === 'passed' ? STAGES.length : Math.max(0, STAGES.findIndex((s) => s.id === job.stage));
        return <div key={job.id} className={`run ${open ? 'open' : ''}`} role="rowgroup">
          <button className="run-row" role="row" onClick={() => setOpenId(open ? '' : job.id)} aria-expanded={open}>
            <span role="cell"><span className={`status ${job.status}`}><i/>{STATUS[job.status] || job.status}</span></span>
            <span role="cell" className="run-title"><strong>{jobTitle(job)}</strong><small>{TEMPLATE_LOOKS[job.templateId]?.label || job.templateId}{!job.title && !job.brief && <span className="mono"> · {job.slug}</span>}{job.createdBy && <> · {job.createdBy}</>}</small></span>
            <span role="cell" className="ticks" aria-label={`${reached}/${STAGES.length} bước`}>{STAGES.map((s, i) => <i key={s.id} className={i < reached ? 'on' : i === reached && job.status !== 'passed' ? job.status === 'running' ? 'now' : 'bad' : ''} title={s.label}/>)}</span>
            <span role="cell" className="mono muted">{when(job.startedAt)}</span>
            <span role="cell" className="mono">{elapsed(job.startedAt, job.finishedAt)}</span>
            <span role="cell" className="chev"><ChevronRight size={16}/></span>
          </button>
          {open && <div className="run-detail">
            {failure && <p className="alert"><CircleAlert size={16}/><span><strong>{failure.title}</strong><br/>{job.resumable ? (canEdit ? 'Kịch bản đã được duyệt và các phần giọng đọc đã thu vẫn được giữ. Bấm Chạy tiếp để làm nốt phần còn lại.' : 'Kịch bản đã được duyệt và các phần giọng đọc đã thu vẫn được giữ. Nhờ Biên tập viên chạy tiếp để làm nốt phần còn lại.') : failure.action}</span></p>}
            {open && resumeError && <p className="alert"><CircleAlert size={16}/><span>{resumeError}</span></p>}
            {job.brief && <p className="brief"><span>Câu lệnh</span>{job.brief}</p>}
            <div className="detail-actions">
              {job.resumable && canEdit && <button className="btn-gold" disabled={Boolean(resuming)} onClick={() => void resume(job)}>{resuming === job.id ? <LoaderCircle className="spin" size={15}/> : <RotateCcw size={15}/>} Chạy tiếp</button>}
              {job.status === 'passed' && <a className="btn-line" href={`/api/projects/${job.slug}/media/output/video.mp4`} target="_blank" rel="noreferrer"><PlayCircle size={15}/> Xem video</a>}
              {job.executionUrl && <a className="btn-line" href={job.executionUrl} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Execution trong n8n</a>}
            </div>
            <pre className="log mono">{job.log.join('\n')}</pre>
          </div>}
        </div>;
      })}
    </div>
  </div>;
}
