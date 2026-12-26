// Khoá API (admin): the AI keys Kinora uses, in the order it tries them.
// Keys are only ever typed in here; the server never sends one back, only its ends.
import React, {useCallback, useEffect, useState, type FormEvent} from 'react';
import {ArrowDown, ArrowUp, CircleAlert, CircleCheck, ExternalLink, KeyRound, LoaderCircle, Plus, Trash2} from 'lucide-react';
import {api, postJson} from './api';

type KeyRow = {
  id: string; label: string; hint: string; account?: string; disabled: boolean; unreadable?: boolean; env?: boolean; addedAt?: string; addedBy?: string;
  lastOkAt?: string; lastError?: {at: string; status?: number; kind?: string; scope?: string; message?: string}; uses: number; resting: {scope: string; until: string}[];
  meters?: Meter[];
};
/** What is left of one limit: from the provider's headers, or Gemini usage counted by Kinora (kind "model"). */
type Meter = {kind: string; feature?: string; model?: string; limit?: number; remaining?: number; used?: number; tokens?: number; period?: string; resetAt?: string; at?: string};
type Provider = {id: string; label: string; use: string; get: string; needsAccount: boolean; keys: KeyRow[]};
type Test = {ok: boolean; kind?: string; message?: string};
type Settings = {chat: 'gemini' | 'openai'; chatModel?: string};
const DEFAULT_CHAT_MODEL = 'gpt-5-mini';

const message = (reason: unknown) => reason instanceof Error ? reason.message : String(reason);
const clock = (iso: string) => new Date(iso).toLocaleString('vi-VN', {hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'});
const model = (scope: string) => scope === '*' ? 'mọi model' : scope;

function status(key: KeyRow, first: boolean) {
  if (key.unreadable) return {tone: 'bad', text: 'Không giải mã được · xoá rồi thêm lại'};
  if (key.disabled) return {tone: 'off', text: 'Đang tắt'};
  const refused = key.lastError?.kind === 'invalid' && key.resting.some((r) => r.scope === '*');
  if (refused) return {tone: 'bad', text: 'Bị từ chối'};
  if (key.resting.length) return {tone: 'rest', text: `Hết lượt ${key.resting.map((r) => model(r.scope)).join(', ')} · đến ${clock(key.resting[0].until)}`};
  return first ? {tone: 'ok', text: 'Đang dùng'} : {tone: 'idle', text: 'Dự phòng'};
}

const number = (n: number) => n.toLocaleString('vi-VN');
const FEATURES: Record<string, string> = {whisper: 'Whisper (nghe giọng đọc)', chat: 'Chat (gợi ý, viết)', tts: 'Đọc lời', image: 'Tạo ảnh'};
/** Why a key has no bar yet, and what fills it. */
const NO_METER: Record<string, string> = {
  gemini: 'Chưa có lượt gọi nào hôm nay (từ 15:00). Thanh hiện khi Kinora dùng khoá này: tạo video, gợi ý, tìm ảnh người thật.',
  groq: 'Chưa có số liệu: Groq chỉ báo hạn mức khi khoá thật sự được dùng (nghe giọng đọc của video, nhập giọng nói, gợi ý).',
  cloudflare: 'Cloudflare không báo số lượt còn lại qua API; xem trên trang Workers AI của Cloudflare.',
};
const UNITS: Record<string, string> = {requests: 'lượt gọi', tokens: 'token', 'audio-seconds': 'giây audio'};
const until = (iso?: string) => {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return '';
  if (ms < 90_000) return ` · đầy lại sau ${Math.max(1, Math.round(ms / 1000))} giây`;
  if (ms < 90 * 60_000) return ` · đầy lại sau ${Math.round(ms / 60_000)} phút`;
  return ` · reset ${clock(iso)}`;
};

/** One limit as a bar: green while more than half is left, gold under half, red under a fifth. */
function QuotaBar({meter}: {meter: Meter}) {
  const unit = meter.kind === 'model' ? 'lượt gọi' : UNITS[meter.kind] || meter.kind.replace(/-/g, ' ');
  const per = meter.period ? ` mỗi ${meter.period}` : '';
  const known = meter.limit !== undefined && meter.remaining !== undefined;
  const share = known ? Math.max(0, Math.min(1, meter.remaining! / meter.limit!)) : meter.remaining === 0 ? 0 : null;
  const tone = share === null ? 'unknown' : share > .5 ? 'ok' : share > .2 ? 'low' : 'bad';
  const name = meter.model ? <span className="mono">{meter.model}</span> : meter.feature ? <span>{FEATURES[meter.feature] || meter.feature}</span> : null;
  const text = known
    ? <>Còn <strong>{number(meter.remaining!)}</strong> / {number(meter.limit!)} {unit}{per}</>
    : meter.remaining === 0 ? <>Hết lượt hôm nay</>
    : <>Đã dùng <strong>{number(meter.used || 0)}</strong> {unit} hôm nay · chưa biết giới hạn</>;
  return <div className={`quota ${tone}`} title={meter.at ? `Cập nhật ${clock(meter.at)} từ phản hồi gần nhất của nhà cung cấp` : undefined}>
    <div className="quota-text">{name}{name && ' · '}{text}{meter.tokens ? ` · ${number(meter.tokens)} token` : ''}<span className="muted">{until(meter.resetAt)}</span></div>
    <div className="quota-track" role="meter" aria-valuemin={0} aria-valuemax={meter.limit || 0} aria-valuenow={meter.remaining ?? 0} aria-label={`${meter.model || unit} còn lại`}>
      <span style={{width: share === null ? '100%' : `${Math.round(share * 100)}%`}}/>
    </div>
  </div>;
}

export function Keys() {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [settings, setSettings] = useState<Settings>({chat: 'gemini'});
  const [model, setModel] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [drafts, setDrafts] = useState<Record<string, {label: string; key: string; account: string}>>({});
  const [confirm, setConfirm] = useState('');
  const load = useCallback(() => api<{providers: Provider[]; settings: Settings}>('/api/keys').then((d) => { setProviders(d.providers); setSettings(d.settings); setModel(d.settings.chatModel || ''); }).catch((reason) => setError(message(reason))), []);
  useEffect(() => { void load(); }, [load]);

  async function run(tag: string, action: () => Promise<{providers?: Provider[]; settings?: Settings; test?: Test}>, done?: (result: {test?: Test}) => void) {
    setBusy(tag); setError(''); setNotice('');
    try { const result = await action(); if (result.providers) setProviders(result.providers); if (result.settings) setSettings(result.settings); done?.(result); }
    catch (reason) { setError(message(reason)); }
    finally { setBusy(''); }
  }
  const draft = (id: string) => drafts[id] || {label: '', key: '', account: ''};
  const base = (p: Provider, k?: KeyRow) => `/api/keys/${p.id}${k ? `/${encodeURIComponent(k.id)}` : ''}`;
  function add(event: FormEvent, p: Provider) {
    event.preventDefault();
    void run(`add-${p.id}`, () => postJson(base(p), draft(p.id)), (result) => {
      setDrafts((d) => ({...d, [p.id]: {label: '', key: '', account: ''}}));
      setNotice(result.test?.ok ? `Đã thêm khoá ${p.label}, khoá dùng được.` : `Đã thêm khoá ${p.label}. ${result.test?.message || ''}`);
    });
  }

  return <div className="keys">
    <p className="keys-lead">Thanh dưới mỗi khoá cho biết còn bao nhiêu lượt: Groq, OpenAI, Pexels và Unsplash tự báo con số này trong mỗi phản hồi; Gemini không báo, nên Kinora tự đếm lượt gọi và token từ 15:00 mỗi ngày (giờ reset) và biết giới hạn của từng model khi khoá hết lượt lần đầu. Kinora dùng khoá trên cùng trước. Khoá nào hết lượt sẽ tự nghỉ đến giờ reset (Gemini: 15:00 giờ Việt Nam) và video đang làm chuyển ngay sang khoá kế tiếp, không cần khởi động lại. Khoá trong file <span className="mono">.env</span> luôn được thử sau cùng. Khoá được mã hoá trên máy chủ và không bao giờ hiện lại đầy đủ.</p>
    {error && <p className="alert" role="alert"><CircleAlert size={16}/><span>{error}</span></p>}
    {providers && (() => {
      const hasOpenAI = providers.find((p) => p.id === 'openai')?.keys.some((k) => !k.disabled && !k.unreadable);
      const choose = (chat: Settings['chat']) => void run('settings', () => postJson('/api/keys/settings', {chat, chatModel: model}, 'PATCH'),
        () => setNotice(chat === 'openai' ? `Từ video tiếp theo, agent viết kịch bản dùng OpenAI ${model || DEFAULT_CHAT_MODEL}; lỗi thì tự quay về Gemini.` : 'Agent viết kịch bản dùng Gemini.'));
      return <section className="key-provider key-settings" aria-label="Model viết kịch bản">
        <header><h2>Model viết kịch bản</h2><small className="muted">Research, Writer, Critic và Director. Đọc lời (TTS) và tìm ảnh người thật luôn dùng Gemini.</small></header>
        <div className="key-choice" role="radiogroup" aria-label="Nhà cung cấp">
          <label><input type="radio" name="chat" checked={settings.chat !== 'openai'} disabled={Boolean(busy)} onChange={() => choose('gemini')}/> Gemini (miễn phí)</label>
          <label title={hasOpenAI ? '' : 'Thêm khoá OpenAI ở mục bên dưới trước'}><input type="radio" name="chat" checked={settings.chat === 'openai'} disabled={Boolean(busy) || !hasOpenAI} onChange={() => choose('openai')}/> OpenAI (trả phí, lỗi thì dùng Gemini)</label>
          <input aria-label="Model OpenAI" className="mono" placeholder={DEFAULT_CHAT_MODEL} spellCheck={false} autoComplete="off" value={model} onChange={(e) => setModel(e.target.value.trim())}
            onBlur={() => { if (settings.chat === 'openai' && model !== (settings.chatModel || '')) choose('openai'); }}/>
        </div>
        {!hasOpenAI && <small className="muted">Cần một khoá OpenAI đang bật ở mục "OpenAI (tạo ảnh, trả phí)" bên dưới; cùng khoá dùng cho cả ảnh và viết kịch bản.</small>}
      </section>;
    })()}
    {notice && <p className="hint" role="status"><CircleCheck size={16}/><span>{notice}</span></p>}
    {!providers ? <div className="skeleton-rows" aria-busy="true">{Array.from({length: 4}, (_, i) => <span key={i}/>)}</div>
      : providers.map((p) => {
        const usable = p.keys.filter((k) => !k.disabled && !k.resting.length);
        const own = p.keys.filter((k) => !k.env);
        return <section key={p.id} className="key-provider" aria-label={p.label}>
          <header>
            <h2><KeyRound size={18}/> {p.label}</h2>
            <small className="muted">{p.use}</small>
            <a className="btn-line sm" href={p.get} target="_blank" rel="noreferrer noopener">Lấy khoá <ExternalLink size={13}/></a>
          </header>
          {!p.keys.length && <p className="muted key-empty">Chưa có khoá nào. Các bước dùng {p.label} sẽ báo lỗi cho tới khi bạn thêm khoá.</p>}
          <div className="key-list">
            {p.keys.map((k, i) => {
              const s = status(k, usable[0]?.id === k.id);
              const at = own.indexOf(k);
              const tag = `${p.id}-${k.id}`;
              return <div key={k.id} className={`key-row ${k.disabled ? 'off' : ''}`}>
                <span className="key-order mono">{i + 1}</span>
                <span className="key-name">
                  <strong>{k.label}</strong>
                  <small className="mono">{k.hint}{k.account && ` · tài khoản ${k.account}`}</small>
                  <small className="muted">{k.env ? 'Đặt trong .env trên máy chủ' : `Thêm bởi @${k.addedBy || '?'}${k.addedAt ? ` · ${clock(k.addedAt)}` : ''}`}{k.uses ? ` · ${k.uses} lượt gọi thành công` : ''}{k.lastOkAt ? ` · gần nhất ${clock(k.lastOkAt)}` : ''}</small>
                  {Boolean(k.meters?.length) && <div className="quota-list">{k.meters!.map((m) => <QuotaBar key={`${m.feature || ''}-${m.kind}-${m.model || ''}`} meter={m}/>)}</div>}
                  {!k.meters?.length && !k.disabled && !k.unreadable && <small className="muted quota-empty">{NO_METER[p.id] || 'Chưa có số liệu hạn mức: thanh hiện sau lượt gọi đầu tiên.'}</small>}
                  {k.lastError && <small className="key-error">Lỗi gần nhất {clock(k.lastError.at)}{k.lastError.scope && k.lastError.scope !== '*' ? ` (${k.lastError.scope})` : ''}: {k.lastError.message || k.lastError.status}</small>}
                </span>
                <span className={`key-status ${s.tone}`}>{s.text}</span>
                <span className="member-actions">
                  <button className="btn-line sm" disabled={Boolean(busy)} onClick={() => void run(`test-${tag}`, () => postJson(`${base(p, k)}/test`, {}), (r) => setNotice(`${k.label}: ${r.test?.ok ? 'dùng được.' : r.test?.message}`))}>
                    {busy === `test-${tag}` ? <LoaderCircle className="spin" size={14}/> : null} Kiểm tra
                  </button>
                  {!k.env && <>
                    <button className="btn-line sm icon" aria-label={`Đưa ${k.label} lên`} disabled={Boolean(busy) || at <= 0} onClick={() => void run(tag, () => postJson(base(p, k), {move: 'up'}, 'PATCH'))}><ArrowUp size={14}/></button>
                    <button className="btn-line sm icon" aria-label={`Đưa ${k.label} xuống`} disabled={Boolean(busy) || at >= own.length - 1} onClick={() => void run(tag, () => postJson(base(p, k), {move: 'down'}, 'PATCH'))}><ArrowDown size={14}/></button>
                    <button className="btn-line sm" disabled={Boolean(busy)} onClick={() => void run(tag, () => postJson(base(p, k), {disabled: !k.disabled}, 'PATCH'))}>{k.disabled ? 'Bật' : 'Tắt'}</button>
                    {confirm === tag
                      ? <button className="btn-line sm danger" disabled={Boolean(busy)} onClick={() => void run(tag, () => api(base(p, k), {method: 'DELETE'}), () => setConfirm(''))}>Chắc chắn xoá?</button>
                      : <button className="btn-line sm icon" aria-label={`Xoá ${k.label}`} onClick={() => setConfirm(tag)}><Trash2 size={14}/></button>}
                  </>}
                </span>
              </div>;
            })}
          </div>
          <form className="key-add" autoComplete="off" onSubmit={(event) => add(event, p)}>
            <input aria-label={`Tên khoá ${p.label}`} name={`kinora-key-label-${p.id}`} autoComplete="off" data-1p-ignore data-lpignore="true" placeholder="Tên (vd: khoá của Thái)" maxLength={40} value={draft(p.id).label} onChange={(e) => setDrafts((d) => ({...d, [p.id]: {...draft(p.id), label: e.target.value}}))}/>
            {p.needsAccount && <input aria-label="Cloudflare Account ID" name="kinora-cloudflare-account" data-1p-ignore data-lpignore="true" placeholder="Account ID (32 ký tự)" className="mono" required pattern="[a-fA-F0-9]{32}" spellCheck={false} autoComplete="off" value={draft(p.id).account} onChange={(e) => setDrafts((d) => ({...d, [p.id]: {...draft(p.id), account: e.target.value.trim()}}))}/>}
            {/* A text field masked with CSS, not type="password": a password field makes the browser treat this as a
                sign-in form and fill in the Kinora login, which would then be sent to the provider as a "key". */}
            <input aria-label={`Khoá ${p.label}`} name={`kinora-key-${p.id}`} data-1p-ignore data-lpignore="true" placeholder={p.needsAccount ? 'API token' : 'Dán khoá API'} className="mono key-secret" required minLength={10} autoComplete="off" spellCheck={false} value={draft(p.id).key} onChange={(e) => setDrafts((d) => ({...d, [p.id]: {...draft(p.id), key: e.target.value.trim()}}))}/>
            <button className="btn-gold" disabled={Boolean(busy)}>{busy === `add-${p.id}` ? <LoaderCircle className="spin" size={16}/> : <Plus size={16}/>} Thêm và kiểm tra</button>
          </form>
        </section>;
      })}
  </div>;
}
