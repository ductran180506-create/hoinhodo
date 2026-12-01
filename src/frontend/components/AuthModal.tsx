'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { useAuth } from '@/frontend/contexts/auth-context';

const field = 'mt-1 w-full rounded-lg border border-[#2B2B37] bg-[#0A0A0D] px-3 py-2 text-sm text-white outline-none focus:border-[#7C5CFC]';
const primary = 'w-full rounded-lg bg-[#7C5CFC] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#6C4DEA] disabled:opacity-50';

export default function AuthModal() {
  const router = useRouter();
  const {
    user, isAuthModalOpen, setIsAuthModalOpen,
    emailLoginEnabled, googleLoginEnabled, loginWithGoogle, login, acceptReaderSession, promptPaidGuestRecovery,
  } = useAuth();
  const [intent, setIntent] = useState<'login' | 'register'>('login');
  const [legacy, setLegacy] = useState(true);
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canRequestRecovery, setCanRequestRecovery] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const url = new URL(window.location.href);
      const result = url.searchParams.get('reader_auth');
      if (result !== 'google-error' && result !== 'email-required') return;
      url.searchParams.delete('reader_auth');
      window.history.replaceState(window.history.state, '', url);
      setError(result === 'email-required' ? 'Hãy dùng mã email để xác minh địa chỉ này.' : 'Chưa đăng nhập được với Google. Vui lòng thử lại.');
      if (result === 'email-required') setLegacy(false);
      setIsAuthModalOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [setIsAuthModalOpen]);

  useEffect(() => {
    if (user && isAuthModalOpen) setIsAuthModalOpen(false);
  }, [user, isAuthModalOpen, setIsAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  function resetForm(next: typeof intent) {
    setIntent(next);
    setLegacy(next === 'login');
    setChallengeId('');
    setError('');
    setCanRequestRecovery(false);
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const body = challengeId
      ? { action: 'verify', challengeId, code: String(values.get('code') ?? '').trim() }
      : { action: 'send', email, intent };
    setBusy(true);
    setError('');
    setCanRequestRecovery(false);
    try {
      const response = await fetch('/api/auth/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (result.requiresGmail) {
        promptPaidGuestRecovery();
        return;
      }
      if (!response.ok) {
        setError(result.message || 'Chưa xác minh được email.');
        setCanRequestRecovery(result.canRequestRecovery === true);
      } else if (result.challengeId) {
        setChallengeId(result.challengeId);
      } else if (result.user) {
        acceptReaderSession(result.user, result.balance);
        setChallengeId('');
        setIsAuthModalOpen(false);
      }
    } catch {
      setError('Lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function submitLegacy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const username = String(values.get('username') ?? '').trim();
    const password = String(values.get('password') ?? '');
    setBusy(true);
    setError('');
    try {
      if (['admin', 'quantri'].includes(username.toLowerCase())) {
        const response = await fetch('/api/admin/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Chưa đăng nhập được.');
        if (result.token) sessionStorage.setItem('hoidonho_admin_token', result.token);
        window.dispatchEvent(new Event('admin_auth_changed'));
        router.push('/admin');
        setIsAuthModalOpen(false);
      } else {
        const result = await login(username, password);
        if (!result.success) throw new Error(result.message || 'Chưa đăng nhập được.');
        setIsAuthModalOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/70 px-3 py-6">
      <section role="dialog" aria-modal="true" aria-labelledby="reader-auth-title"
        className="relative w-full max-w-sm space-y-4 rounded-2xl border border-[#252531] bg-[#121218] p-5 text-white shadow-2xl sm:p-6">
        <button type="button" aria-label="Đóng" onClick={() => setIsAuthModalOpen(false)} className="absolute right-3 top-3 p-1 text-zinc-400 hover:text-white">
          <X className="h-4 w-4" />
        </button>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0C0C10] p-1 mr-5">
          {(['login', 'register'] as const).map(option => (
            <button key={option} type="button" disabled={busy} aria-pressed={intent === option} onClick={() => resetForm(option)}
              className={`rounded-md px-2 py-2 text-xs font-semibold ${intent === option ? 'bg-[#7C5CFC] text-white' : 'text-zinc-300 hover:bg-[#252531]'}`}>
              {option === 'login' ? 'Đăng nhập' : 'Đăng ký'}
            </button>
          ))}
        </div>

        <div>
          <h2 id="reader-auth-title" className="text-base font-semibold">{intent === 'login' ? 'Đăng nhập độc giả' : 'Đăng ký độc giả'}</h2>
          <p className="mt-1 text-xs text-zinc-400">{legacy ? 'Đăng nhập để xem số dư và truyện đã mở.' : 'Nhận mã xác minh qua email để tiếp tục.'}</p>
        </div>

        <div className="space-y-1.5">
          <button type="button" disabled={busy || !googleLoginEnabled} onClick={() => void loginWithGoogle()}
            className="w-full rounded-lg bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60">
            Tiếp tục với Google
          </button>
          {!googleLoginEnabled && <p className="text-[11px] text-zinc-400">Google đang chờ cấu hình. Bạn có thể dùng mã email.</p>}
        </div>

        {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-2.5 text-xs text-red-200">{error}</p>}
        {canRequestRecovery && (
          <button type="button" onClick={promptPaidGuestRecovery} className="text-xs text-violet-300 underline">
            Gửi đối soát giao dịch cũ
          </button>
        )}
        {legacy ? (
          <form className="space-y-3" onSubmit={submitLegacy}>
            <label className="block text-xs font-medium text-zinc-300">Tài khoản
              <input name="username" autoComplete="username" className={field} required />
            </label>
            <label className="block text-xs font-medium text-zinc-300">Mật khẩu
              <input name="password" type="password" autoComplete="current-password" className={field} required />
            </label>
            <button type="submit" className={primary} disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập tài khoản'}</button>
            <button type="button" disabled={busy} onClick={() => { resetForm('login'); setLegacy(false); }} className="text-xs text-violet-300 underline">Dùng mã email</button>
          </form>
        ) : (
          <form className="space-y-3" onSubmit={submitEmail}>
            <label className="block text-xs font-medium text-zinc-300">Địa chỉ email
              <input name="email" value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email"
                className={field} required maxLength={254} disabled={busy || Boolean(challengeId)} />
            </label>
            {challengeId && (
              <label className="block text-xs font-medium text-zinc-300">Mã 6 chữ số trong email
                <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className={field} autoFocus required />
              </label>
            )}
            <button type="submit" className={primary} disabled={busy || !emailLoginEnabled}>
              {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : challengeId ? 'Xác minh mã' : 'Gửi mã qua email'}
            </button>
            {challengeId && (
              <button type="button" disabled={busy} onClick={() => resetForm(intent)} className="text-xs text-violet-300 underline">Đổi email hoặc gửi lại mã</button>
            )}
          </form>
        )}

        {intent === 'login' && !legacy && (
          <button type="button" disabled={busy} onClick={() => resetForm('login')} className="text-xs text-zinc-400 hover:text-zinc-100">
            Đăng nhập bằng tài khoản và mật khẩu
          </button>
        )}
      </section>
    </div>
  );
}
