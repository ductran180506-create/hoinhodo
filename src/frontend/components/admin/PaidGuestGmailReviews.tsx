'use client';

import { useState } from 'react';

interface Claim {
  id: string;
  email: string;
  orderCode: string;
  bankReference: string;
  amountVnd: number;
  transferDate: string;
  matchedStatus?: string;
  matchedAmountVnd?: number;
}

export default function PaidGuestGmailReviews({ headers, onReviewed }: { headers: HeadersInit; onReviewed: () => void }) {
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [matchedCodes, setMatchedCodes] = useState<Record<string, string>>({});

  async function loadClaims() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/paid-guest-gmail', { headers, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      if (!result.enabled) {
        setMessage('Xác minh Gmail chưa được bật.');
        return;
      }
      setClaims(result.claims);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Chưa tải được yêu cầu.');
    } finally {
      setBusy(false);
    }
  }

  async function review(claim: Claim, action: 'approve' | 'reject') {
    if (busy) return;
    const orderCode = (matchedCodes[claim.id] ?? claim.orderCode).trim();
    if (action === 'approve' && (!orderCode || !window.confirm('Bạn đã đối chiếu mã giao dịch, số tiền và ngày chuyển khoản với sao kê ngân hàng?'))) return;
    setBusy(true);
    setMessage('');
    try {
      const requestHeaders = new Headers(headers);
      requestHeaders.set('Content-Type', 'application/json');
      const response = await fetch('/api/admin/paid-guest-gmail', {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify({ id: claim.id, action, orderCode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setClaims(current => current?.filter(item => item.id !== claim.id) ?? []);
      setMessage(action === 'approve' ? 'Đã liên kết Gmail với hồ sơ cũ.' : 'Đã từ chối yêu cầu.');
      onReviewed();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Chưa cập nhật được yêu cầu.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-[#262631] bg-[#15151D] p-3 text-xs text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-white">Đối soát Gmail của khách đã thanh toán</h3>
        <button type="button" onClick={loadClaims} disabled={busy} className="rounded-md border border-slate-600 px-2.5 py-1.5 disabled:opacity-50">
          {claims ? 'Làm mới' : 'Xem yêu cầu'}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {claims?.length === 0 && <p>Chưa có yêu cầu chờ đối soát.</p>}
      {claims?.map(claim => (
        <div key={claim.id} className="space-y-2 rounded-lg border border-[#30303D] p-3">
          <p className="font-semibold text-white">{claim.email}</p>
          <p>Mã khách nhập {claim.orderCode} · Mã giao dịch ngân hàng {claim.bankReference}</p>
          <p>{claim.amountVnd.toLocaleString('vi-VN')} đ · {claim.transferDate}</p>
          {claim.matchedStatus && <p>Đơn khớp trong hệ thống {claim.matchedAmountVnd?.toLocaleString('vi-VN')} đ · {claim.matchedStatus === 'completed' ? 'Đã thanh toán' : claim.matchedStatus}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">Mã đơn đã đối soát
              <input maxLength={100} value={matchedCodes[claim.id] ?? claim.orderCode}
                onChange={event => setMatchedCodes(current => ({ ...current, [claim.id]: event.target.value }))}
                className="rounded-md border border-[#353545] bg-[#0B0B10] px-2 py-1.5 text-white" />
            </label>
            <button type="button" disabled={busy} onClick={() => review(claim, 'approve')} className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-white disabled:opacity-50">Duyệt liên kết</button>
            <button type="button" disabled={busy} onClick={() => review(claim, 'reject')} className="rounded-md border border-red-500/70 px-2.5 py-1.5 text-red-200 disabled:opacity-50">Từ chối</button>
          </div>
        </div>
      ))}
    </section>
  );
}
