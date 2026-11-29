'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Navbar from '@/frontend/components/Navbar';
import Footer from '@/frontend/components/Footer';
import { useAuth } from '@/frontend/contexts/auth-context';

export default function AppLayoutShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = pathname === '/admin';
  const { isRecoveryOpen, closePaidGuestRecovery } = useAuth();

  if (isAdmin) {
    return (
      <div className="flex-1 w-full min-h-screen bg-[#0B0B10] flex flex-col overflow-x-hidden">
        {children}
      </div>
    );
  }

  return (
    <>
      <Navbar />
      {isRecoveryOpen && pathname !== '/xac-minh-gmail' && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="paid-guest-title"
            className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#30303D] dark:bg-[#15151D]">
            <h2 id="paid-guest-title" className="text-lg font-semibold text-slate-900 dark:text-white">Xác minh để tiếp tục</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">Trình duyệt này có giao dịch đã thanh toán. Xác minh Gmail để tiếp tục dùng xu, VIP, truyện đã mở và các tính năng của tài khoản.</p>
            <Link href="/xac-minh-gmail" onClick={closePaidGuestRecovery} autoFocus className="block rounded-lg bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700">
              Xác minh Gmail
            </Link>
            <button type="button" onClick={closePaidGuestRecovery}
              className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 dark:border-[#373747] dark:text-slate-200">
              Để sau
            </button>
          </section>
        </div>
      )}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 overflow-x-hidden">
        {children}
      </main>
      <Footer />
    </>
  );
}
