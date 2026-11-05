import React, {useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight, ExternalLink} from 'lucide-react';
import './styles.css';
import {KinoraWordmark} from './brand';
import {SIGNED_OUT, api, usePoll, type Job, type Project, type Services, type Template, type User} from './api';
import {AccountMenu, Login, Team} from './auth';
import {Keys} from './keys';
import {Landing} from './landing';
import {Studio} from './studio';
import {Library} from './library';
import {Runs} from './runs';

type Route = 'home' | 'studio' | 'library' | 'runs' | 'team' | 'keys';
type Me = {user: User; local: boolean};
const APP: {id: Exclude<Route, 'home'>; label: string; title: string; lead: string}[] = [
  {id: 'studio', label: 'Studio', title: 'Studio', lead: 'Kể chủ đề, chọn cách video trông và nghe. Agent viết và tự chấm kịch bản, bạn duyệt, Kinora dựng phim.'},
  {id: 'library', label: 'Thư viện', title: 'Thư viện', lead: 'Mọi thước phim đã dựng xong. Rê chuột để xem nhanh, bấm để mở và tải về.'},
  {id: 'runs', label: 'Lượt chạy', title: 'Lượt chạy', lead: 'Từng lần pipeline chạy: bước đã qua, thời gian, lỗi và đường dẫn tới execution trong n8n.'},
  {id: 'team', label: 'Thành viên', title: 'Thành viên', lead: 'Ai được vào Kinora và được làm gì. Biên tập tạo và duyệt video; Xem chỉ xem và tải; Admin quản lý cả nhóm.'},
  {id: 'keys', label: 'Khoá API', title: 'Khoá API', lead: 'Khoá của các dịch vụ AI mà Kinora dùng. Khi một khoá hết lượt, thêm khoá khác ở đây là video tiếp tục chạy.'},
];
/** Pages hidden from roles that cannot use them; the API enforces the same rules. */
const canOpen = (id: Route, user: User) => id === 'team' || id === 'keys' ? user.role === 'admin' : id === 'studio' ? user.role !== 'viewer' : true;
const LANDING_LINKS = [['san-pham', 'Sản phẩm'], ['cach-hoat-dong', 'Cách hoạt động'], ['phim-mau', 'Phim mẫu']];
const N8N_EDITOR = 'http://127.0.0.1:5689';

const readRoute = (): Route => {
  const id = window.location.hash.replace(/^#\/?/, '');
  return (APP.some((r) => r.id === id) ? id : 'home') as Route;
};

/** Checks the session first so pages only start polling once the member is signed in. */
function Shell() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  useEffect(() => {
    void api<Me>('/api/auth/me').then((d) => setMe({user: d.user, local: Boolean(d.local)})).catch(() => setMe(null));
    const onSignedOut = () => setMe(null);
    window.addEventListener(SIGNED_OUT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT, onSignedOut);
  }, []);
  if (me === undefined) return null;
  if (!me) return <Login onSignedIn={(user) => setMe({user, local: false})}/>;
  return <App me={me} onSignedOut={() => setMe(null)}/>;
}

function App({me, onSignedOut}: {me: Me; onSignedOut: () => void}) {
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
      api<{running: boolean; editorUrl: string}>('/api/n8n/status').catch(() => ({running: false, editorUrl: N8N_EDITOR})),
    ]);
    return {desk, n8n: n8n.running, n8nEditor: n8n.editorUrl};
  }, false, 5000);
  const services = servicesPoll.data || {desk: true, n8n: false};
  const projectsPoll = usePoll(() => api<{projects: Project[]}>('/api/projects').then((d) => d.projects), false, 15000);
  const [templates, setTemplates] = useState<Template[]>([]);
  useEffect(() => { void api<{templates: Template[]}>('/api/templates').then((d) => setTemplates(d.templates)).catch(() => undefined); }, []);
  const lastPassed = jobs.find((j) => j.status === 'passed')?.id;
  useEffect(() => { if (lastPassed) void projectsPoll.refresh(); }, [lastPassed]);

  const page = APP.find((r) => r.id === route);
  const nav = APP.filter((r) => canOpen(r.id, me.user));
  const allowed = !page || canOpen(page.id, me.user);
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
            : nav.map((r) => <a key={r.id} href={`#/${r.id}`} aria-current={route === r.id ? 'page' : undefined}>{r.label}{r.id === 'runs' && running && <i className="live-dot" aria-label="đang chạy"/>}</a>)}
        </nav>
        <div className="topbar-end">
          {route === 'home'
            ? <a className="btn-gold" href={canOpen('studio', me.user) ? '#/studio' : '#/library'}>{canOpen('studio', me.user) ? 'Mở Studio' : 'Mở Thư viện'} <ArrowRight size={16}/></a>
            : <>
              <span className={`service ${services.n8n ? 'up' : 'down'}`} title={services.n8n ? 'n8n đang chạy' : 'n8n offline: chạy npm run n8n:start'}><i/>{services.n8n ? 'n8n sẵn sàng' : 'n8n offline'}</span>
              {me.user.role !== 'viewer' && <a className="btn-line sm" href={`${services.n8nEditor || N8N_EDITOR}/workflow/motionAgentPipeline`} target="_blank" rel="noreferrer">Workflow <ExternalLink size={14}/></a>}
            </>}
          <AccountMenu user={me.user} local={me.local} onSignedOut={onSignedOut}/>
        </div>
      </div>
    </header>
    <main id="main">
      {route === 'home' && <Landing projects={projectsPoll.data || []} jobs={jobs} onBrief={canOpen('studio', me.user) ? onBrief : undefined}/>}
      {page && <div className="app-page">
        {route !== 'studio' && <header className="page-head"><h1>{page.title}</h1><p>{page.lead}</p></header>}
        {jobsPoll.error && !jobsPoll.data && <p className="alert" role="alert">Không kết nối được Kinora API: {jobsPoll.error}</p>}
        {!allowed && <p className="alert" role="alert">Tài khoản của bạn không có quyền mở trang này. Hỏi admin của nhóm nếu cần.</p>}
        {allowed && route === 'team' && <Team me={me.user}/>}
        {allowed && route === 'keys' && <Keys/>}
        {allowed && route === 'studio' && <Studio jobs={jobs} templates={templates} services={services} onChanged={onChanged} go={go}/>}
        {route === 'library' && (projectsPoll.data ? <Library projects={projectsPoll.data} go={go} canEdit={me.user.role !== 'viewer'} canDelete={me.user.role === 'admin'} onChanged={() => void projectsPoll.refresh()}/> : <div className="skeleton-grid" aria-busy="true">{Array.from({length: 6}, (_, i) => <span key={i}/>)}</div>)}
        {route === 'runs' && (jobsPoll.data ? <Runs jobs={jobs} go={go} canEdit={me.user.role !== 'viewer'}/> : <div className="skeleton-rows" aria-busy="true">{Array.from({length: 5}, (_, i) => <span key={i}/>)}</div>)}
      </div>}
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<Shell/>);
