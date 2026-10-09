import React, {useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight, ExternalLink} from 'lucide-react';
import './styles.css';
import {KinoraWordmark} from './brand';
import {api, usePoll, type Job, type Project, type Services, type Template} from './api';
import {Landing} from './landing';
import {Studio} from './studio';
import {Library} from './library';
import {Runs} from './runs';

type Route = 'home' | 'studio' | 'library' | 'runs';
const APP: {id: Exclude<Route, 'home'>; label: string; title: string; lead: string}[] = [
  {id: 'studio', label: 'Studio', title: 'Studio', lead: 'Kể chủ đề, chọn cách video trông và nghe. Agent viết và tự chấm kịch bản, bạn duyệt, Kinora dựng phim.'},
  {id: 'library', label: 'Thư viện', title: 'Thư viện', lead: 'Mọi thước phim đã dựng xong. Rê chuột để xem nhanh, bấm để mở và tải về.'},
  {id: 'runs', label: 'Lượt chạy', title: 'Lượt chạy', lead: 'Từng lần pipeline chạy: bước đã qua, thời gian, lỗi và đường dẫn tới execution trong n8n.'},
];
const LANDING_LINKS = [['san-pham', 'Sản phẩm'], ['cach-hoat-dong', 'Cách hoạt động'], ['phim-mau', 'Phim mẫu']];
const N8N_EDITOR = 'http://127.0.0.1:5689/workflow/motionAgentPipeline';

const readRoute = (): Route => {
  const id = window.location.hash.replace(/^#\/?/, '');
  return (APP.some((r) => r.id === id) ? id : 'home') as Route;
};

function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => { const onHash = () => { setRoute(readRoute()); window.scrollTo({top: 0}); }; window.addEventListener('hashchange', onHash); return () => window.removeEventListener('hashchange', onHash); }, []);
  const go = useCallback((next: string) => { window.location.hash = `#/${next}`; }, []);

  const [running, setRunning] = useState(false);
  const jobsPoll = usePoll(() => api<{jobs: Job[]}>('/api/generation').then((d) => d.jobs), running);
  const jobs = jobsPoll.data || [];
  useEffect(() => setRunning(jobs.some((j) => j.status === 'running')), [jobs]);
  const servicesPoll = usePoll<Services>(async () => {
    const [desk, n8n] = await Promise.all([
      api<{status: string}>('/api/health').then((d) => d.status === 'ok').catch(() => false),
      api<{running: boolean}>('/api/n8n/status').then((d) => d.running).catch(() => false),
    ]);
    return {desk, n8n};
  }, false, 5000);
  const services = servicesPoll.data || {desk: true, n8n: false};
  const projectsPoll = usePoll(() => api<{projects: Project[]}>('/api/projects').then((d) => d.projects), false, 15000);
  const [templates, setTemplates] = useState<Template[]>([]);
  useEffect(() => { void api<{templates: Template[]}>('/api/templates').then((d) => setTemplates(d.templates)).catch(() => undefined); }, []);
  const lastPassed = jobs.find((j) => j.status === 'passed')?.id;
  useEffect(() => { if (lastPassed) void projectsPoll.refresh(); }, [lastPassed]);

  const page = APP.find((r) => r.id === route);
  useEffect(() => { document.title = page ? `${page.label} · Kinora` : 'Kinora · Một câu lệnh. Một thước phim.'; }, [page]);
  const onChanged = useCallback(() => { void jobsPoll.refresh(); setRunning(true); }, [jobsPoll.refresh]);
  const onBrief = useCallback((brief: string) => { try { window.sessionStorage.setItem('kinora.brief', brief); } catch { /* ignore */ } go('studio'); }, [go]);

  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 12); onScroll(); window.addEventListener('scroll', onScroll, {passive: true}); return () => window.removeEventListener('scroll', onScroll); }, []);

  return <div className={`site ${route === 'home' ? 'is-home' : 'is-app'}`}>
    <a className="skip" href="#main">Bỏ qua tới nội dung</a>
    <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="topbar-inner">
        <a href="#/" className="brand" aria-label="Kinora — trang giới thiệu"><KinoraWordmark/></a>
        <nav aria-label="Điều hướng chính">
          {route === 'home'
            ? LANDING_LINKS.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({behavior: 'smooth'}); }}>{label}</a>)
            : APP.map((r) => <a key={r.id} href={`#/${r.id}`} aria-current={route === r.id ? 'page' : undefined}>{r.label}{r.id === 'runs' && running && <i className="live-dot" aria-label="đang chạy"/>}</a>)}
        </nav>
        <div className="topbar-end">
          {route === 'home'
            ? <a className="btn-gold" href="#/studio">Mở Studio <ArrowRight size={16}/></a>
            : <>
              <span className={`service ${services.n8n ? 'up' : 'down'}`} title={services.n8n ? 'n8n đang chạy' : 'n8n offline: chạy npm run n8n:start'}><i/>{services.n8n ? 'n8n sẵn sàng' : 'n8n offline'}</span>
              <a className="btn-line sm" href={N8N_EDITOR} target="_blank" rel="noreferrer">Workflow <ExternalLink size={14}/></a>
            </>}
        </div>
      </div>
    </header>
    <main id="main">
      {route === 'home' && <Landing projects={projectsPoll.data || []} jobs={jobs} onBrief={onBrief}/>}
      {page && <div className="app-page">
        {route !== 'studio' && <header className="page-head"><h1>{page.title}</h1><p>{page.lead}</p></header>}
        {jobsPoll.error && !jobsPoll.data && <p className="alert" role="alert">Không kết nối được Kinora API: {jobsPoll.error}</p>}
        {route === 'studio' && <Studio jobs={jobs} templates={templates} services={services} onChanged={onChanged} go={go}/>}
        {route === 'library' && (projectsPoll.data ? <Library projects={projectsPoll.data} go={go}/> : <div className="skeleton-grid" aria-busy="true">{Array.from({length: 6}, (_, i) => <span key={i}/>)}</div>)}
        {route === 'runs' && (jobsPoll.data ? <Runs jobs={jobs} go={go}/> : <div className="skeleton-rows" aria-busy="true">{Array.from({length: 5}, (_, i) => <span key={i}/>)}</div>)}
      </div>}
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App/>);
