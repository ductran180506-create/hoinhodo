'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#30303D] dark:bg-[#0B0B10] dark:text-white';

export default function VerifyGmailPage() {
  const [kind, setKind] = useState<'claim' | 'login'>('claim');
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const payload = challengeId
      ? { action: 'verify', challengeId, code: String(fields.get('code') ?? '').trim() }
      : {
          action: 'send', kind, email, orderCode: fields.get('orderCode'), bankReference: fields.get('bankReference'),
          amountVnd: Number(fields.get('amountVnd')), transferDate: fields.get('transferDate'),
        };
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/auth/paid-guest-gmail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message || 'Chưa xử lý được yêu cầu. Vui lòng thử lại.');
        return;
      }
      if (result.challengeId) {
        setChallengeId(result.challengeId);
        setNotice('Đã gửi mã 6 chữ số. Mã có hiệu lực 10 phút.');
      } else if (result.status === 'approved') {
        try { localStorage.setItem('carrot_user', JSON.stringify(result.user)); } catch {}
        window.location.assign(new URL('/', window.location.origin).href);
      } else {
        setChallengeId('');
        setKind('login');
        if (result.status === 'review') {
          setNotice('Gmail đã xác minh. Quản trị viên đang đối soát chuyển khoản. Bạn có thể kiểm tra lại bằng mục Đăng nhập Gmail.');
        } else if (result.status === 'rejected') {
          setError('Quản trị viên chưa xác nhận được giao dịch. Kiểm tra thông tin chuyển khoản rồi gửi lại yêu cầu.');
        } else {
          setError('Gmail này chưa liên kết với hồ sơ thanh toán. Hãy chọn Gửi đối soát.');
        }
      }
    } catch {
      setError('Lỗi kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  function switchMode(mode: 'claim' | 'login') {
    setKind(mode);
    setChallengeId('');
    setNotice('');
    setError('');
  }

  return (
    <section className="mx-auto my-8 max-w-lg space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-[#262631] dark:bg-[#111116] sm:p-7">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Xác minh Gmail cho khách đã thanh toán</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">Liên kết Gmail với giao dịch cũ để tiếp tục dùng điểm, VIP và truyện đã mở.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([{ value: 'claim', label: 'Gửi đối soát' }, { value: 'login', label: 'Đăng nhập Gmail' }] as const).map(({ value, label }) => (
          <button key={value} type="button" disabled={busy} aria-pressed={kind === value} onClick={() => switchMode(value)}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${kind === value ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-800 dark:bg-[#232330] dark:text-white'}`}>
            {label}
          </button>
        ))}
      </div>
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/60 dark:text-red-200">{error}</p>}
      <form onSubmit={submit} className="space-y-4 text-sm font-medium text-slate-700 dark:text-slate-200">
        <label className="block">Địa chỉ Gmail
          <input className={fieldClass} type="email" name="email" autoComplete="email" maxLength={254} required
            value={email} onChange={event => setEmail(event.target.value)} disabled={busy || Boolean(challengeId)} />
        </label>
        {challengeId ? (
          <label className="block">Mã xác minh Gmail
            <input className={fieldClass} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus required />
          </label>
        ) : kind === 'claim' && (
          <>
            <label className="block">Mã đơn hoặc nội dung chuyển khoản
              <input name="orderCode" className={fieldClass} maxLength={100} required />
            </label>
            <label className="block">Mã giao dịch trên biên lai ngân hàng
              <input name="bankReference" className={fieldClass} maxLength={100} required />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">Số tiền (đồng)
                <input name="amountVnd" className={fieldClass} type="number" inputMode="numeric" min={1} max={2147483647} required />
              </label>
              <label className="block">Ngày chuyển khoản
                <input name="transferDate" className={fieldClass} type="date" min="2000-01-01" required />
              </label>
            </div>
          </>
        )}
        <button type="submit" disabled={busy} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {busy ? 'Đang xử lý…' : challengeId ? 'Xác minh mã' : 'Gửi mã qua Gmail'}
        </button>
        {challengeId && <button type="button" disabled={busy} onClick={() => switchMode(kind)} className="text-indigo-600 dark:text-indigo-300">Nhập lại thông tin hoặc xin mã mới</button>}
      </form>
      <Link href="/" className="inline-block text-sm font-medium text-indigo-600 dark:text-indigo-300">Về tủ truyện</Link>
    </section>
  );
}
