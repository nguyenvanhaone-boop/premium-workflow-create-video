// Sign-in screen, account menu and the admin-only member list (backed by scripts/ui-auth.mjs).
import React, {useCallback, useEffect, useState, type FormEvent} from 'react';
import {CircleAlert, KeyRound, LoaderCircle, LogOut, Trash2, UserPlus} from 'lucide-react';
import {KinoraWordmark} from './brand';
import {ROLE_LABELS, api, postJson, type Role, type User} from './api';

const ROLES = Object.keys(ROLE_LABELS) as Role[];
const message = (reason: unknown) => reason instanceof Error ? reason.message : String(reason);

export function Login({onSignedIn}: {onSignedIn: (user: User) => void}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { onSignedIn((await postJson<{user: User}>('/api/auth/login', {username, password})).user); }
    catch (reason) { setError(message(reason)); setBusy(false); }
  }
  return <main className="login">
    <form className="login-card" onSubmit={(event) => void submit(event)}>
      <KinoraWordmark/>
      <h1>Đăng nhập</h1>
      <p>Tài khoản do admin của nhóm cấp.</p>
      <label>Tên đăng nhập<input autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)}/></label>
      <label>Mật khẩu<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}/></label>
      {error && <p className="alert" role="alert"><CircleAlert size={16}/><span>{error}</span></p>}
      <button className="btn-gold lg" disabled={busy}>{busy && <LoaderCircle className="spin" size={16}/>} Đăng nhập</button>
    </form>
  </main>;
}

export function AccountMenu({user, local, onSignedOut}: {user: User; local: boolean; onSignedOut: () => void}) {
  const [changing, setChanging] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [note, setNote] = useState('');
  async function changePassword(event: FormEvent) {
    event.preventDefault();
    try { await postJson('/api/auth/password', {current, next}); setNote('Đã đổi mật khẩu.'); setChanging(false); setCurrent(''); setNext(''); }
    catch (reason) { setNote(message(reason)); }
  }
  async function signOut() { await postJson('/api/auth/logout', {}).catch(() => undefined); onSignedOut(); }
  return <details className="account">
    <summary><span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><span className="account-name">{user.name}</span></summary>
    <div className="account-pop">
      <p><strong>{user.name}</strong><small>{local ? 'Truy cập nội bộ từ máy chủ' : `@${user.username} · ${ROLE_LABELS[user.role].label}`}</small></p>
      {!local && (changing
        ? <form onSubmit={(event) => void changePassword(event)}>
          <label>Mật khẩu hiện tại<input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)}/></label>
          <label>Mật khẩu mới<input type="password" autoComplete="new-password" minLength={8} required value={next} onChange={(e) => setNext(e.target.value)}/></label>
          <button className="btn-gold">Lưu</button>
        </form>
        : <button className="btn-line sm" onClick={() => { setChanging(true); setNote(''); }}><KeyRound size={14}/> Đổi mật khẩu</button>)}
      {note && <small className="muted">{note}</small>}
      {!local && <button className="btn-line sm" onClick={() => void signOut()}><LogOut size={14}/> Đăng xuất</button>}
    </div>
  </details>;
}

export function Team({me}: {me: User}) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState({username: '', name: '', role: 'editor' as Role, password: ''});
  const [resetFor, setResetFor] = useState('');
  const [resetTo, setResetTo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const load = useCallback(() => api<{users: User[]}>('/api/auth/users').then((d) => setUsers(d.users)).catch((reason) => setError(message(reason))), []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError('');
    try { await action(); await load(); return true; } catch (reason) { setError(message(reason)); return false; }
  }
  const update = (user: User, patch: Partial<User> & {password?: string}) => run(() => postJson(`/api/auth/users/${encodeURIComponent(user.username)}`, patch, 'PATCH'));
  async function add(event: FormEvent) {
    event.preventDefault();
    if (await run(() => postJson('/api/auth/users', draft))) setDraft({username: '', name: '', role: 'editor', password: ''});
  }

  return <div className="team">
    {error && <p className="alert" role="alert"><CircleAlert size={16}/><span>{error}</span></p>}
    <section className="team-list" aria-label="Thành viên">
      {!users ? <div className="skeleton-rows" aria-busy="true">{Array.from({length: 3}, (_, i) => <span key={i}/>)}</div>
        : users.map((user) => {
          const self = user.username === me.username;
          return <div key={user.username} className={`member ${user.disabled ? 'off' : ''}`}>
            <span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="member-name"><strong>{user.name}{self && <small> (bạn)</small>}</strong><small className="mono">@{user.username}{user.disabled && ' · đã khoá'}</small></span>
            <select aria-label={`Vai trò của ${user.name}`} value={user.role} disabled={self} onChange={(e) => void update(user, {role: e.target.value as Role})}>
              {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role].label}</option>)}
            </select>
            <span className="member-actions">
              {resetFor === user.username
                ? <form onSubmit={(event) => { event.preventDefault(); void update(user, {password: resetTo}).then((ok) => { if (ok) { setResetFor(''); setResetTo(''); } }); }}>
                  <input type="password" aria-label="Mật khẩu mới" placeholder="Mật khẩu mới" autoComplete="new-password" minLength={8} required value={resetTo} onChange={(e) => setResetTo(e.target.value)}/>
                  <button className="btn-gold">Lưu</button>
                  <button type="button" className="btn-line sm" onClick={() => setResetFor('')}>Huỷ</button>
                </form>
                : <button className="btn-line sm" onClick={() => { setResetFor(user.username); setResetTo(''); }}><KeyRound size={14}/> Đặt lại mật khẩu</button>}
              {!self && <button className="btn-line sm" onClick={() => void update(user, {disabled: !user.disabled})}>{user.disabled ? 'Mở khoá' : 'Khoá'}</button>}
              {!self && (confirmDelete === user.username
                ? <button className="btn-line sm danger" onClick={() => void run(() => api(`/api/auth/users/${encodeURIComponent(user.username)}`, {method: 'DELETE'})).then(() => setConfirmDelete(''))}>Chắc chắn xoá?</button>
                : <button className="btn-line sm icon" aria-label={`Xoá ${user.name}`} onClick={() => setConfirmDelete(user.username)}><Trash2 size={14}/></button>)}
            </span>
          </div>;
        })}
    </section>
    <form className="team-add" onSubmit={(event) => void add(event)}>
      <h2><UserPlus size={18}/> Thêm thành viên</h2>
      <label>Tên đăng nhập<input autoCapitalize="none" spellCheck={false} pattern="[a-z0-9._\-]{3,32}" title="3–32 ký tự: chữ thường, số, . _ -" required value={draft.username} onChange={(e) => setDraft({...draft, username: e.target.value.toLowerCase()})}/></label>
      <label>Tên hiển thị<input value={draft.name} onChange={(e) => setDraft({...draft, name: e.target.value})}/></label>
      <label>Vai trò<select value={draft.role} onChange={(e) => setDraft({...draft, role: e.target.value as Role})}>{ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role].label}: {ROLE_LABELS[role].can}</option>)}</select></label>
      <label>Mật khẩu ban đầu<input type="password" autoComplete="new-password" minLength={8} required value={draft.password} onChange={(e) => setDraft({...draft, password: e.target.value})}/></label>
      <button className="btn-gold">Thêm</button>
      <small className="muted">Gửi mật khẩu ban đầu cho thành viên qua kênh riêng; họ tự đổi lại trong menu tài khoản.</small>
    </form>
  </div>;
}
