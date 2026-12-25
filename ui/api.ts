// Data layer for the Kinora dashboard: types mirror scripts/ui-server.mjs responses.
import {useCallback, useEffect, useRef, useState} from 'react';
import {MAX_CONTENT_CHARS} from '../shared/brief-limit.mjs';

export type StageId = 'setup' | 'planner' | 'teller' | 'review' | 'audio' | 'transcribe' | 'spec' | 'render';
export type JobStatus = 'running' | 'passed' | 'failed' | 'interrupted' | 'cancelled';
export type ScriptScene = {type: string; narration: string};
export type Critique = {score: number; sensitive: boolean; issues: string[]; suggestion: string};
export type Approval = {status: 'pending' | 'approved' | 'rejected'; script?: {title: string; scenes: ScriptScene[]} | null; critic?: Critique | null; feedback?: string};

export type Job = {
  id: string; type: 'generation'; slug: string; templateId: string; status: JobStatus; stage: StageId | string;
  progress: number; log: string[]; startedAt: string; finishedAt?: string; executionUrl?: string;
  completedStages?: string[]; brief?: string; title?: string; approval?: Approval; options?: VideoOptions;
  /** Failed/interrupted after script approval: can continue from the voice step. */
  resumable?: boolean; resumeOf?: string;
  /** Display name of the member who started the run (absent for local runs). */
  createdBy?: string;
};
export type Aspect = '9:16' | '16:9' | '1:1';
export const DURATIONS = [30, 45, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600] as const;
export const MAX_BRIEF = MAX_CONTENT_CHARS;
export const durationLabel = (seconds: number) => seconds < 60 ? `${seconds} giây` : `${seconds / 60} phút`;
export type VideoOptions = {aspect: Aspect; quality: '720p' | '1080p'; voice: string; duration: typeof DURATIONS[number]; music: boolean};
export const DEFAULT_OPTIONS: VideoOptions = {aspect: '9:16', quality: '1080p', voice: 'Achird', duration: 45, music: true};
export type Template = {id: string; name: string; description: string};
export type Project = {slug: string; title: string; templateId: string; output?: {aspect?: Aspect; quality?: string; voice?: string} | null; sceneCount: number; totalFrames: number; fps: number; width: number; height: number; hasPreview: boolean; previewUrl: string | null; modifiedAt: number | null};
export type Services = {desk: boolean; n8n: boolean; n8nEditor?: string};
export type Role = 'admin' | 'editor' | 'viewer';
export type User = {username: string; name: string; role: Role; disabled: boolean; createdAt?: string};
export const ROLE_LABELS: Record<Role, {label: string; can: string}> = {
  admin: {label: 'Admin', can: 'Toàn quyền, quản lý thành viên'},
  editor: {label: 'Biên tập', can: 'Tạo video, duyệt kịch bản, chạy lại'},
  viewer: {label: 'Xem', can: 'Xem thư viện, lượt chạy và tải video'},
};
/** Fired when the session expires so the shell can show the sign-in screen. */
export const SIGNED_OUT = 'kinora:signed-out';

export const STAGES: {id: StageId; label: string; agent: string}[] = [
  {id: 'setup', label: 'Tiếp nhận', agent: 'Webhook'},
  {id: 'planner', label: 'Nghiên cứu', agent: 'Research Agent'},
  {id: 'teller', label: 'Viết & chấm', agent: 'Writer ⇄ Critic'},
  {id: 'review', label: 'Bạn duyệt', agent: 'Human review'},
  {id: 'audio', label: 'Giọng đọc', agent: 'Gemini TTS'},
  {id: 'transcribe', label: 'Căn nhịp', agent: 'Whisper STT'},
  {id: 'spec', label: 'Dàn cảnh', agent: 'Director Agent'},
  {id: 'render', label: 'Xuất phim', agent: 'Remotion'},
];

/** Swatches mirror each template's real tokens (src/templates/news/<id>/tokens.ts, src/spec-video/motion/theme.ts). `group` is the field the look is made for (the Studio filter). */
export const TEMPLATE_LOOKS: Record<string, {bg: string; ink: string; accent: string; accent2: string; label: string; group: string}> = {
  'news/tech-dark': {bg: '#0B0C10', ink: '#EEF0F8', accent: '#00D4FF', accent2: '#4F7FFF', label: 'Tech · tối', group: 'Công nghệ'},
  'news/tech-light': {bg: '#F5F4F2', ink: '#1A1A2E', accent: '#CC1B1B', accent2: '#1A2744', label: 'Tech · sáng', group: 'Công nghệ'},
  'news/current-affairs-dark': {bg: '#08111C', ink: '#F3F0E8', accent: '#F0B429', accent2: '#38BDF8', label: 'Thời sự · tối', group: 'Thời sự'},
  'news/current-affairs-light': {bg: '#F7F2E8', ink: '#171C26', accent: '#B3261E', accent2: '#183A59', label: 'Thời sự · sáng', group: 'Thời sự'},
  'news/health-briefing-light': {bg: '#F8FCFA', ink: '#17302D', accent: '#0E8F83', accent2: '#E85D75', label: 'Sức khoẻ · sáng', group: 'Sức khoẻ · làm đẹp'},
  // Kinora Motion (src/spec-video/motion/theme.ts).
  'motion/paper': {bg: '#F4EFE4', ink: '#1F2430', accent: '#D94F30', accent2: '#2F6F9F', label: 'Hình động · giấy', group: 'Đa năng'},
  'motion/night': {bg: '#0E1117', ink: '#EDEFF5', accent: '#5EEAD4', accent2: '#A78BFA', label: 'Hình động · đêm', group: 'Đa năng'},
  'motion/space': {bg: '#05060F', ink: '#EEF1FF', accent: '#7CF5FF', accent2: '#B57CFF', label: 'Không gian · bay', group: 'Đa năng'},
  'motion/lecture': {bg: '#101F2D', ink: '#EDF0E5', accent: '#FFC66A', accent2: '#8DD4DF', label: 'Bài giảng · slide', group: 'Giáo dục'},
  'motion/lecture-light': {bg: '#F5F3EC', ink: '#1E2A36', accent: '#C2410C', accent2: '#0F7490', label: 'Bài giảng · sáng', group: 'Giáo dục'},
  'motion/whiteboard': {bg: '#FBFBF8', ink: '#1B1F2A', accent: '#D7263D', accent2: '#1F5FBF', label: 'Bảng trắng · vẽ tay', group: 'Giáo dục'},
  'motion/pop': {bg: '#1A0B3D', ink: '#FFFFFF', accent: '#FFE14D', accent2: '#FF4FA3', label: 'Giải trí · pop', group: 'Giải trí'},
  'motion/magazine': {bg: '#FFF6EE', ink: '#17151A', accent: '#FF2E63', accent2: '#1BB5B0', label: 'Giải trí · tạp chí', group: 'Giải trí'},
  'motion/cinema': {bg: '#0F0D0B', ink: '#F2EBDD', accent: '#E0B36A', accent2: '#8FA9B8', label: 'Nhân sinh · tối', group: 'Nhân sinh'},
  'motion/cinema-light': {bg: '#F3ECE0', ink: '#2A2119', accent: '#B5643C', accent2: '#5F7F6A', label: 'Nhân sinh · sáng', group: 'Nhân sinh'},
  'motion/podcast': {bg: '#141414', ink: '#F4F1EA', accent: '#FF7A45', accent2: '#FFD166', label: 'Podcast · kể chuyện', group: 'Nhân sinh'},
  'motion/calm': {bg: '#EEF0E6', ink: '#2F3A2F', accent: '#6F8F5C', accent2: '#C29A5B', label: 'An nhiên · chữa lành', group: 'An nhiên'},
  'motion/beauty': {bg: '#2A1620', ink: '#F7EDE6', accent: '#E2C08D', accent2: '#E8A0B4', label: 'Làm đẹp · luxury', group: 'Sức khoẻ · làm đẹp'},
  'motion/finance': {bg: '#F4F1E8', ink: '#10213F', accent: '#1F4FD8', accent2: '#0E9F6E', label: 'Tài chính · sổ cái', group: 'Tài chính'},
  'motion/finance-dark': {bg: '#07110F', ink: '#E8F3EF', accent: '#19E68C', accent2: '#FF4D6D', label: 'Chứng khoán · tối', group: 'Tài chính'},
  'motion/sports': {bg: '#0A0F0D', ink: '#F5F7F2', accent: '#C6FF3D', accent2: '#FF3B3B', label: 'Thể thao · sân đêm', group: 'Thể thao'},
  'motion/travel': {bg: '#F6EFE2', ink: '#23343B', accent: '#E2674A', accent2: '#2A8C8C', label: 'Du lịch · bưu thiếp', group: 'Du lịch'},
  'motion/auto': {bg: '#0D0E10', ink: '#F1F1EE', accent: '#D9B779', accent2: '#6FA8DC', label: 'Xe cộ · showroom', group: 'Xe cộ'},
  'motion/estate': {bg: '#F2EEE8', ink: '#1E1E1C', accent: '#A2763F', accent2: '#4F6D7A', label: 'Bất động sản · kiến trúc', group: 'Bất động sản'},
  'motion/product': {bg: '#F3E9DC', ink: '#2B1D14', accent: '#D2552B', accent2: '#2E6B5E', label: 'Bán hàng · studio', group: 'Bán hàng'},
  'motion/atlas': {bg: '#0C1A26', ink: '#EDE6D3', accent: '#E3A857', accent2: '#5FB3B3', label: 'Địa lý · chính trị', group: 'Địa lý'},
  'motion/versus': {bg: '#121420', ink: '#F4F4F8', accent: '#3DA5FF', accent2: '#FF7A3D', label: 'So sánh · đối đầu', group: 'So sánh'},
};
/** Fields in the order the Studio filter lists them. */
export const LOOK_GROUPS = [...new Set(Object.values(TEMPLATE_LOOKS).map((look) => look.group))];

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event(SIGNED_OUT));
  // A 5xx without a JSON body comes from the proxy in front of Kinora (Cloudflare), not from Kinora.
  if (!response.ok) throw new Error(data.error || (response.status >= 500 ? `Máy chủ không phản hồi (HTTP ${response.status}). Thử lại sau ít phút.` : `HTTP ${response.status}`));
  return data as T;
}
export const postJson = <T,>(url: string, body: unknown, method = 'POST') => api<T>(url, {method, headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});

/** Poll an endpoint; the interval shortens while `fast` is true (a run is active). */
export function usePoll<T>(load: () => Promise<T>, fast: boolean, slowMs = 6000, fastMs = 1500) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const loader = useRef(load);
  loader.current = load;
  const refresh = useCallback(async () => {
    try { setData(await loader.current()); setError(''); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), fast ? fastMs : slowMs);
    return () => window.clearInterval(timer);
  }, [refresh, fast, fastMs, slowMs]);
  return {data, error, refresh};
}

export const jobTitle = (job: Job) => job.title || job.approval?.script?.title || job.brief?.split('\n')[0] || 'Lượt chạy chưa đặt tên';
export const elapsed = (from: string, to?: string) => {
  const s = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};
export const timecode = (frames: number, fps = 30) => {
  const s = Math.round(frames / fps);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const when = (iso: string | number) => new Date(iso).toLocaleString('vi-VN', {hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'});

/** Map raw pipeline errors to something the operator can act on. */
export function explainFailure(job: Job): {title: string; action: string} | null {
  if (job.status === 'cancelled') return {title: 'Đã huỷ lượt chạy', action: 'Tạo lại video khi bạn sẵn sàng.'};
  if (job.status !== 'failed' && job.status !== 'interrupted') return null;
  const last = [...job.log].reverse().find((line) => /lỗi|error|failed|quota|too many/i.test(line)) || job.log[job.log.length - 1] || '';
  if (/too many requests|quota|429/i.test(last)) return {title: 'Gemini đã hết lượt miễn phí cho model này', action: 'Đợi vài phút hoặc thử lại sau; workflow sẽ tự chuyển sang model dự phòng nếu còn quota.'};
  if (/high demand|503/i.test(last)) return {title: 'Gemini đang quá tải', action: 'Thử lại sau ít phút.'};
  if (/Hết thời gian chờ duyệt/i.test(last)) return {title: 'Hết thời gian chờ duyệt kịch bản', action: 'Thời gian duyệt là 30–120 phút tuỳ độ dài video. Tạo lại lượt chạy khi bạn sẵn sàng duyệt.'};
  if (job.status === 'interrupted') return {title: 'Lượt chạy bị gián đoạn', action: 'Kinora đã khởi động lại trong lúc chạy. Hãy tạo lại video.'};
  return {title: 'Pipeline dừng lại', action: last.replace(/^n8n lỗi tại node /, 'Lỗi ở bước ') || 'Mở execution trong n8n để xem chi tiết.'};
}

/** Gemini prebuilt voices offered in Studio; previews live in ui/voices/<id>.mp3. */
export const VOICES: {id: string; name: string; tone: string}[] = [
  {id: 'Achird', name: 'Achird', tone: 'Thân thiện, gần gũi'},
  {id: 'Charon', name: 'Charon', tone: 'Truyền đạt, mạch lạc'},
  {id: 'Kore', name: 'Kore', tone: 'Chắc chắn, rõ ràng'},
  {id: 'Puck', name: 'Puck', tone: 'Sôi nổi, nhiều năng lượng'},
  {id: 'Aoede', name: 'Aoede', tone: 'Nhẹ nhàng, thoáng'},
  {id: 'Sulafat', name: 'Sulafat', tone: 'Ấm áp, chậm rãi'},
  {id: 'Despina', name: 'Despina', tone: 'Mượt mà, nhẹ nhàng'},
  {id: 'Zephyr', name: 'Zephyr', tone: 'Tươi sáng, trong trẻo'},
  {id: 'Orus', name: 'Orus', tone: 'Dứt khoát, trầm'},
  {id: 'Iapetus', name: 'Iapetus', tone: 'Rành mạch, dễ nghe'},
];
export const ASPECTS: {id: Aspect; label: string; use: string}[] = [
  {id: '9:16', label: '9:16', use: 'TikTok · Reels · Shorts'},
  {id: '16:9', label: '16:9', use: 'YouTube · trình chiếu'},
  {id: '1:1', label: '1:1', use: 'Bài đăng vuông'},
];
export const lookSlug = (templateId: string) => templateId.split('/')[1];
