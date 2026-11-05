import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, ArrowUpRight, Pause, Play} from 'lucide-react';
import {ASPECTS, STAGES, TEMPLATE_LOOKS, VOICES, lookSlug, timecode, type Aspect, type Job, type Project} from './api';
import {KinoraMark} from './brand';

type RollItem = {src: string; aspect: '9x16' | '16x9' | '1x1'};
const reel = (n: number): RollItem => ({src: `/reels/reel-${n}.mp4`, aspect: '9x16'});
const look = (t: string, aspect: '16x9' | '1x1'): RollItem => ({src: `/looks/${t}-${aspect}.mp4`, aspect});
// A contact sheet mixes frames: real 9:16 renders plus native 16:9 and 1:1 samples.
const ROLLS: RollItem[][] = [
  [reel(5), look('current-affairs-dark', '1x1'), reel(6)],
  [look('tech-dark', '16x9'), reel(7), look('current-affairs-light', '16x9'), reel(2)],
  [reel(8), look('tech-light', '1x1'), reel(3)],
];
const STAGE_NOTES: Record<string, string> = {
  setup: 'Webhook nhận câu lệnh, kiểm tra và mở một lượt chạy.',
  planner: 'Research Agent tra Wikipedia, chốt dữ kiện và dàn ý.',
  teller: 'Script Writer viết, Critic Agent chấm điểm và trả lại khi chưa đạt.',
  review: 'Bạn đọc kịch bản, duyệt hoặc ghi góp ý để viết lại.',
  audio: 'Gemini TTS đọc kịch bản bằng giọng bạn chọn.',
  transcribe: 'Groq Whisper lấy mốc thời gian của từng từ.',
  spec: 'Director Agent thiết kế chữ trên từng cảnh, code căn nhịp.',
  render: 'Remotion dựng MP4, xuất thêm bản 16:9 hoặc 1:1 nếu cần.',
};

/** Viewers cannot open Studio, so they get no `onBrief` and no Studio shortcuts. */
type Props = {projects: Project[]; jobs: Job[]; onBrief?: (brief: string) => void};

export function Landing({projects, jobs, onBrief}: Props) {
  const films = useMemo(() => projects.filter((p) => p.hasPreview && p.previewUrl && p.height > p.width).sort((a, b) => (b.modifiedAt || 0) - (a.modifiedAt || 0)), [projects]);
  const reviewed = jobs.find((j) => j.status === 'passed' && j.approval?.script && j.approval.critic);
  const stats = useMemo(() => {
    const finished = jobs.filter((j) => j.status === 'passed' && j.finishedAt);
    const avg = finished.length ? Math.round(finished.reduce((n, j) => n + (Date.parse(j.finishedAt!) - Date.parse(j.startedAt)), 0) / finished.length / 1000) : 0;
    return {films: films.length, avg};
  }, [jobs, films.length]);
  useReveal(films.length);

  return <div className="landing">
    <Hero onBrief={onBrief}/>

    <section className="formats" aria-labelledby="formats-title" data-reveal>
      <h2 id="formats-title">Một câu lệnh, <em>ba định dạng</em></h2>
      <p>Cùng một câu chuyện được dựng riêng cho từng khung hình: dọc cho Reels và TikTok, ngang cho YouTube, vuông cho bài đăng. Không cắt, không đệm viền.</p>
      <div className="formats-row">
        {(['9:16', '16:9', '1:1'] as const).map((a) => <figure key={a} className={`format f-${a.replace(':', 'x')}`}>
          <video src={`/looks/current-affairs-dark${a === '9:16' ? '' : '-' + a.replace(':', 'x')}.mp4#t=0.5`} muted autoPlay loop playsInline/>
          <figcaption><strong>{a}</strong>{ASPECTS.find((x) => x.id === a)?.use}</figcaption>
        </figure>)}
      </div>
    </section>

    <section className="chapter" id="san-pham" aria-labelledby="products-title">
      <header className="chapter-head" data-reveal>
        <h2 id="products-title">Bốn công cụ, <em>một thước phim</em></h2>
        <p>Mỗi phần của Kinora là một nút trong workflow n8n bạn có thể mở ra xem. Không có hộp đen.</p>
      </header>
      <Product name="Kinora Script" title="Ba agent viết, một agent soi lỗi" lead="Research Agent tra cứu và lập dàn ý. Script Writer viết lời dẫn theo độ dài bạn chọn. Critic Agent chấm từng bản nháp trên thang 10 và gửi trả khi chưa đạt 7 điểm.">
        <ScriptPage job={reviewed}/>
      </Product>
      <Product name="Kinora Voice" title="Sáu giọng đọc, nghe trước khi chọn" lead="Giọng Gemini đọc tiếng Việt tự nhiên. Nghe thử ngay tại đây — đây chính là các giọng Studio dùng để thu thoại cho video của bạn." flip>
        <VoiceBoard/>
      </Product>
      <Product name="Kinora Frames" title="Bốn phong cách, ba khung hình" lead="Chọn phong cách tin tức sáng hoặc tối, rồi chọn khung. Bản 16:9 và 1:1 có bố cục riêng: tiêu đề và số liệu được sắp lại cho màn hình ngang hoặc vuông, cùng bảng màu và chữ của phong cách đã chọn.">
        <FrameLab/>
      </Product>
      <Product name="Kinora Review & Runs" title="Bạn duyệt, mọi lượt chạy được ghi lại" lead="Pipeline dừng ở kịch bản để bạn quyết định. Mỗi lượt chạy giữ lại từng bước, thời gian, lỗi và đường dẫn tới execution trong n8n." flip>
        <RunsCard jobs={jobs}/>
      </Product>
    </section>

    <section className="pipeline" id="cach-hoat-dong" aria-labelledby="pipeline-title">
      <header className="chapter-head" data-reveal>
        <h2 id="pipeline-title">Từ câu lệnh tới MP4{stats.avg ? <> trong <em>{Math.floor(stats.avg / 60)} phút {String(stats.avg % 60).padStart(2, '0')} giây</em></> : null}</h2>
        <p>{stats.avg ? 'Thời gian trung bình của các lượt chạy thành công trên máy này, tính cả lúc bạn đọc và duyệt kịch bản.' : 'Tám bước, một workflow n8n.'}</p>
      </header>
      <ol className="strip" data-reveal>
        {STAGES.map((stage, i) => <li key={stage.id} className={stage.id === 'review' ? 'you' : ''}>
          <span className="mono">{String(i + 1).padStart(2, '0')}</span>
          <strong>{stage.label}</strong>
          <small>{stage.agent}</small>
          <p>{STAGE_NOTES[stage.id]}</p>
        </li>)}
      </ol>
    </section>

    {films.length > 0 && <section className="gallery" id="phim-mau" aria-labelledby="gallery-title">
      <header className="chapter-head" data-reveal>
        <h2 id="gallery-title">Phim dựng bằng <em>Kinora</em></h2>
        <p>{stats.films} thước phim dựng từ một câu lệnh trên máy này. Rê chuột để xem.</p>
      </header>
      <div className="gallery-row" data-reveal>
        {films.slice(0, 5).map((film) => <GalleryFilm key={film.slug} film={film}/>)}
      </div>
    </section>}

    <section className="closing" data-reveal>
      <KinoraMark size={40}/>
      <h2>Câu chuyện tiếp theo của bạn bắt đầu bằng <em>một câu lệnh</em>.</h2>
      {onBrief ? <a className="btn-gold lg" href="#/studio">Mở Studio <ArrowRight size={18}/></a> : <a className="btn-gold lg" href="#/library">Mở Thư viện <ArrowRight size={18}/></a>}
      <p className="stack">Xây dựng trên n8n · Google Gemini · Groq Whisper · Remotion</p>
    </section>

    <footer className="credits">
      <span className="wordmark-sm"><KinoraMark size={18}/> Kinora</span>
      <span>Đồ án sinh viên · Trường Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn (VKU), Đại học Đà Nẵng · 2026</span>
    </footer>
  </div>;
}

function Hero({onBrief}: {onBrief?: (brief: string) => void}) {
  const [brief, setBrief] = useState('');
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <h1 id="hero-title"><span>Một câu lệnh.</span><span>Một <em>thước phim</em>.</span></h1>
      <p className="hero-lead">Kinora là studio video chạy bằng các agent AI trên n8n: nghiên cứu, viết, tự chấm điểm kịch bản, thu giọng và dựng thành video dọc có phụ đề. Bạn chỉ cần kể chủ đề và duyệt kịch bản.</p>
      {onBrief && <form className="hero-prompt" onSubmit={(event) => { event.preventDefault(); onBrief(brief); }}>
        <label htmlFor="hero-brief" className="sr-only">Chủ đề video</label>
        <input id="hero-brief" value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Ví dụ: Vì sao bầu trời có màu xanh?" autoComplete="off"/>
        <button className="btn-gold" type="submit">Dựng phim <ArrowRight size={17}/></button>
      </form>}
      <ul className="hero-facts">
        <li><b>6</b> giọng đọc</li><li><b>4</b> phong cách</li><li><b>9:16 · 16:9 · 1:1</b></li><li><b>720p · 1080p</b></li>
      </ul>
    </div>
    <div className="rolls" aria-hidden="true">
      {ROLLS.map((roll, c) => <div className={`roll roll-${c}`} key={c}>
        <div className="roll-track">
          {[...roll, ...roll].map((item, i) => <video key={i} className={`r-${item.aspect}`} src={item.src} muted autoPlay loop playsInline preload="metadata"/>)}
        </div>
      </div>)}
    </div>
  </section>;
}

function Product({name, title, lead, flip, children}: {name: string; title: string; lead: string; flip?: boolean; children: React.ReactNode}) {
  return <article className={`product ${flip ? 'flip' : ''}`} data-reveal>
    <div className="product-copy">
      <h3>{name}</h3>
      <p className="product-tagline">{title}</p>
      <p>{lead}</p>
    </div>
    <div className="product-demo">{children}</div>
  </article>;
}

function ScriptPage({job}: {job?: Job}) {
  const script = job?.approval?.script;
  const critic = job?.approval?.critic;
  if (!script || !critic) return <div className="script-page empty-demo">Kịch bản đầu tiên sẽ hiện ở đây sau lượt chạy đầu tiên.</div>;
  return <div className="script-page">
    <div className="script-sheet">
      <h4>{script.title}</h4>
      {script.scenes.slice(0, 3).map((scene, i) => <p key={i}><span className="mono">{scene.type === 'hook' ? 'MỞ' : `Ý ${i}`}</span>{scene.narration}</p>)}
      <p className="script-more mono">{script.scenes.length} cảnh · còn {Math.max(0, script.scenes.length - 3)} cảnh nữa</p>
    </div>
    <aside className="critic-margin">
      <span className="critic-score"><b>{critic.score}</b>/10</span>
      <strong>Critic Agent</strong>
      <p>{critic.issues[0] || critic.suggestion}</p>
    </aside>
  </div>;
}

function VoiceBoard() {
  const [playing, setPlaying] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = (id: string) => {
    if (playing === id) { audio.current?.pause(); setPlaying(''); return; }
    audio.current?.pause();
    const next = new Audio(`/voices/${id.toLowerCase()}.mp3`);
    next.onended = () => setPlaying('');
    audio.current = next; void next.play().then(() => setPlaying(id)).catch(() => setPlaying(''));
  };
  return <ul className="voices">
    {VOICES.map((voice) => <li key={voice.id}>
      <button className={`voice ${playing === voice.id ? 'on' : ''}`} onClick={() => toggle(voice.id)} aria-pressed={playing === voice.id} aria-label={`Nghe giọng ${voice.name}`}>
        <span className="voice-btn">{playing === voice.id ? <Pause size={16}/> : <Play size={16}/>}</span>
        <span className="voice-text"><strong>{voice.name}</strong><small>{voice.tone}</small></span>
        <span className="eq" aria-hidden="true"><i/><i/><i/><i/></span>
      </button>
    </li>)}
  </ul>;
}

function FrameLab() {
  const looks = Object.keys(TEMPLATE_LOOKS);
  const [look, setLook] = useState(looks[2]);
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const src = `/looks/${lookSlug(look)}${aspect === '9:16' ? '' : '-' + aspect.replace(':', 'x')}.mp4#t=1.5`;
  return <div className="frame-lab">
    <div className={`frame-stage a-${aspect.replace(':', 'x')}`}>
      <video key={src} src={src} muted autoPlay loop playsInline/>
    </div>
    <div className="frame-controls">
      <div className="pick pick-looks" role="group" aria-label="Phong cách">
        {looks.map((id) => <button key={id} aria-pressed={look === id} onClick={() => setLook(id)}>
          <i style={{background: TEMPLATE_LOOKS[id].bg, boxShadow: `inset 0 -5px 0 ${TEMPLATE_LOOKS[id].accent}`}}/>{TEMPLATE_LOOKS[id].label}
        </button>)}
      </div>
      <div className="pick" role="group" aria-label="Khung hình">
        {ASPECTS.map((a) => <button key={a.id} aria-pressed={aspect === a.id} onClick={() => setAspect(a.id)}>
          <span className={`shape s-${a.id.replace(':', 'x')}`}/>{a.label}<small>{a.use}</small>
        </button>)}
      </div>
      <p className="note">Mọi clip ở đây do Kinora dựng thật, mỗi khung một bố cục riêng.</p>
    </div>
  </div>;
}

function RunsCard({jobs}: {jobs: Job[]}) {
  const recent = jobs.slice(0, 5);
  return <div className="runs-card">
    <ul>
      {recent.map((job) => {
        const reached = job.status === 'passed' ? STAGES.length : Math.max(0, STAGES.findIndex((s) => s.id === job.stage));
        return <li key={job.id}>
          <span className={`dot ${job.status}`}/>
          <span className="run-name">{job.title || job.approval?.script?.title || 'Lượt chạy chưa đặt tên'}</span>
          <span className="run-ticks">{STAGES.map((s, i) => <i key={s.id} className={i < reached ? 'on' : i === reached && job.status !== 'passed' ? 'bad' : ''}/>)}</span>
        </li>;
      })}
    </ul>
    <a className="link" href="#/runs">Xem tất cả lượt chạy <ArrowUpRight size={15}/></a>
  </div>;
}

function GalleryFilm({film}: {film: Project}) {
  const ref = useRef<HTMLVideoElement>(null);
  return <a className="film" href="#/library" onMouseEnter={() => void ref.current?.play().catch(() => undefined)} onMouseLeave={() => ref.current?.pause()}>
    <span className="film-frame"><video ref={ref} src={`${film.previewUrl}#t=1`} muted playsInline loop preload="metadata"/><span className="mono">{timecode(film.totalFrames, film.fps)}</span></span>
    <strong>{film.title}</strong>
    <small>{TEMPLATE_LOOKS[film.templateId]?.label || film.templateId}</small>
  </a>;
}

/** Reveal sections once as they enter; content stays visible when JS or IO is unavailable. */
function useReveal(key: unknown) {
  useEffect(() => {
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.remove('pending'); e.target.classList.add('in'); io.unobserve(e.target); }
    }), {rootMargin: '0px 0px -10% 0px'});
    document.querySelectorAll('[data-reveal]:not(.in)').forEach((el) => {
      // Only below-the-fold blocks wait for their entrance; anything already on screen stays put.
      if (el.getBoundingClientRect().top > window.innerHeight * 0.9) { el.classList.add('pending'); io.observe(el); }
    });
    return () => io.disconnect();
  }, [key]);
}
