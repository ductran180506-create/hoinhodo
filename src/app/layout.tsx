import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/frontend/contexts/auth-context';
import { ThemeProvider } from '@/frontend/contexts/theme-context';
import AppLayoutShell from '@/frontend/components/AppLayoutShell';
import AuthModal from '@/frontend/components/AuthModal';
import RechargeModal from '@/frontend/components/RechargeModal';
import PaymentNotice from '@/frontend/components/PaymentNotice';
import CheckInModal from '@/frontend/components/CheckInModal';
import PaymentHistoryModal from '@/frontend/components/PaymentHistoryModal';
import LuckyWheelModal from '@/frontend/components/LuckyWheelModal';
import LiveChatWidget from '@/frontend/components/LiveChatWidget';

export const metadata: Metadata = {
  title: 'Hồi Đó Nhỏ - Truyện Tranh AI (@carrot.tia)',
  description: 'Kho truyện tranh kỷ niệm, hồi ức và đời thực từ kênh TikTok @carrot.tia.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Script khởi tạo theme ngay lập tức để chống chớp giật màn hình (No Flash of Unstyled Theme)
  const themeInitScript = `
    try {
      var saved = localStorage.getItem('hoidonho_theme');
      if (saved === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      }
    } catch (e) {}
  `;

  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="bg-slate-950 text-slate-100 min-h-screen flex flex-col selection:bg-carrot-500 selection:text-white font-sans antialiased">
        <ThemeProvider>
          <AuthProvider>
            <AppLayoutShell>
              {children}
            </AppLayoutShell>
            <AuthModal />
            <RechargeModal />
            <PaymentNotice />
            <CheckInModal />
            <PaymentHistoryModal />
            <LuckyWheelModal />
            <LiveChatWidget />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
