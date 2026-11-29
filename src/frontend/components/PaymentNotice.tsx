'use client';

import { CheckCircle2, X } from 'lucide-react';
import { useAuth } from '@/frontend/contexts/auth-context';

export default function PaymentNotice() {
  const { paymentNotice, dismissPaymentNotice } = useAuth();
  if (!paymentNotice) return null;

  const amount = paymentNotice.amountVnd.toLocaleString('vi-VN');
  return (
    <div className="fixed inset-x-3 top-16 z-[130] mx-auto flex max-w-sm items-start gap-3 rounded-xl border border-emerald-500/40 bg-white p-3.5 text-slate-900 shadow-xl dark:bg-[#12221D] dark:text-white sm:left-auto sm:right-4 sm:mx-0">
      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <div role="status" className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{paymentNotice.packageType === 'TIP_COFFEE' ? 'Đã nhận tiền mời cà phê' : 'Thanh toán thành công'}</p>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Đơn {paymentNotice.orderCode} · {amount} đ</p>
      </div>
      <button type="button" aria-label="Đóng thông báo" onClick={dismissPaymentNotice} className="rounded p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
