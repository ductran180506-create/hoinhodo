'use client';

import React, { useCallback, createContext, useContext, useState, useEffect } from 'react';
import type { PendingOrder } from '@/shared/types';
import { usePaymentReconciliation, type PaymentNotice } from '@/frontend/lib/use-payment-reconciliation';

export interface AuthUser {
  id: string;
  phone: string;
  email?: string;
  name?: string;
  avatar?: string;
  isVip: boolean;
  vipUntil: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  balance: number;
  loading: boolean;
  emailLoginEnabled: boolean;
  googleLoginEnabled: boolean;
  acceptReaderSession: (user: AuthUser, balance: number) => void;
  promptPaidGuestRecovery: () => void;
  guardPaidAction: () => boolean;
  isRecoveryOpen: boolean;
  closePaidGuestRecovery: () => void;
  login: (phone: string, pin: string) => Promise<{ success: boolean; message?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  refreshBalance: () => Promise<void>;
  isRechargeOpen: boolean;
  setIsRechargeOpen: (open: boolean) => void;
  selectedPackage: string | null;
  setSelectedPackage: (pkg: string | null) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  isCheckInOpen: boolean;
  setIsCheckInOpen: (open: boolean) => void;
  checkInState: {
    canCheckIn: boolean;
    streak: number;
    nextReward: number;
    timeLeftMs: number;
    rewards: number[];
    todayStr?: string;
  } | null;
  refreshCheckIn: () => Promise<void>;
  isLuckyWheelOpen: boolean;
  setIsLuckyWheelOpen: (open: boolean) => void;
  luckyWheelState: {
    canFreeSpin: boolean;
    timeLeftMs: number;
    costCoins: number;
  } | null;
  refreshLuckyWheel: () => Promise<void>;
  isHistoryOpen: boolean;
  setIsHistoryOpen: (open: boolean) => void;
  pendingOrder: PendingOrder | null;
  setPendingOrder: React.Dispatch<React.SetStateAction<PendingOrder | null>>;
  resumePayment: (order: PendingOrder) => void;
  trackPayment: (order: PendingOrder) => 'completed' | 'waiting' | undefined;
  confirmPayment: (order: PaymentNotice) => void;
  isPaymentConfirmed: (orderCode: string) => boolean;
  paymentNotice: PaymentNotice | null;
  dismissPaymentNotice: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [balance, setBalance] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [emailLoginEnabled, setEmailLoginEnabled] = useState(false);
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(false);
  const [requiresGmail, setRequiresGmail] = useState(false);
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [isRechargeOpen, setRechargeOpen] = useState<boolean>(false);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isCheckInOpen, setIsCheckInOpen] = useState<boolean>(false);
  const [checkInState, setCheckInState] = useState<{
    canCheckIn: boolean;
    streak: number;
    nextReward: number;
    timeLeftMs: number;
    rewards: number[];
    todayStr?: string;
  } | null>(null);
  const [isLuckyWheelOpen, setLuckyWheelOpen] = useState<boolean>(false);
  const [luckyWheelState, setLuckyWheelState] = useState<{
    canFreeSpin: boolean;
    timeLeftMs: number;
    costCoins: number;
  } | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);

  // Khôi phục đơn hàng đang chờ từ localStorage khi khởi động
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem('hdn_pending_order');
        if (saved) {
          const parsed = JSON.parse(saved);
          const ageMs = Date.now() - new Date(parsed.createdAt || Date.now()).getTime();
          if (ageMs < 15 * 60 * 1000) {
            setPendingOrder(parsed);
          }
        }
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const resumePayment = (orderToResume: PendingOrder) => {
    if (!guardPaidAction()) return;
    trackPayment(orderToResume);
    setPendingOrder(orderToResume);
    try {
      localStorage.setItem('hdn_pending_order', JSON.stringify(orderToResume));
    } catch {}
    setIsHistoryOpen(false);
    setIsRechargeOpen(true);
  };

  function acceptReaderSession(account: AuthUser, currentBalance: number) {
    setRequiresGmail(false);
    setIsRecoveryOpen(false);
    setUser(account);
    setBalance(currentBalance);
    try { localStorage.setItem('carrot_user', JSON.stringify(account)); } catch {}
  }

  const recognizePaidGuest = useCallback(() => {
    setRequiresGmail(true);
    setBalance(0);
    setUser(null);
  }, []);

  const promptPaidGuestRecovery = useCallback(() => {
    recognizePaidGuest();
    setIsAuthModalOpen(false);
    setRechargeOpen(false);
    setLuckyWheelOpen(false);
    setIsRecoveryOpen(true);
  }, [recognizePaidGuest]);

  function guardPaidAction() {
    if (requiresGmail) {
      promptPaidGuestRecovery();
      return false;
    }
    return !loading;
  }

  function setIsRechargeOpen(open: boolean) {
    if (!open || guardPaidAction()) {
      setPendingOrder(current => current?.status === 'completed' ? null : current);
      setRechargeOpen(open);
    }
  }

  function setIsLuckyWheelOpen(open: boolean) {
    if (!open || guardPaidAction()) setLuckyWheelOpen(open);
  }

  useEffect(() => {
    const controller = new AbortController();
    const saved = (key: string) => {
      try { return localStorage.getItem(key); } catch { return null; }
    };
    const parsed = (key: string) => {
      try { return JSON.parse(saved(key) || 'null'); } catch { return null; }
    };
    const pending = parsed('hdn_pending_order');
    const payload = {
      deviceId: saved('hdn_device_id'),
      orderCode: saved('hdn_last_paid_order') || pending?.orderCode,
      userId: parsed('carrot_user')?.id || pending?.userId,
    };
    fetch('/api/auth/session', {
      method: 'POST', cache: 'no-store', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }).then(response => response.json()).then(data => {
      if (controller.signal.aborted) return;
      setEmailLoginEnabled(data.emailEnabled === true);
      setGoogleLoginEnabled(data.googleEnabled === true);
      if (data.requiresGmail) recognizePaidGuest();
      else if (data.user) acceptReaderSession(data.user, data.balance ?? 0);
    }).catch(() => {}).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [recognizePaidGuest]);

  const fetchBalance = useCallback(async (userId: string) => {
    try {
      const res = await fetch(`/api/wallet/balance?userId=${encodeURIComponent(userId)}`);
      const data = await res.json();
      if (data.requiresGmail) {
        recognizePaidGuest();
        return;
      }
      if (data.success) {
        setBalance(data.balance);
        setUser(prev => {
          if (!prev) return null;
          const updated: AuthUser = {
            ...prev,
            isVip: Boolean(data.isVip),
            vipUntil: data.vipUntil || prev.vipUntil || null,
          };
          try {
            localStorage.setItem('carrot_user', JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }
    } catch (err) {
      console.error(err);
    }
  }, [recognizePaidGuest]);

  const fetchCheckInStatus = async (userId?: string, force = false) => {
    if (!userId) {
      // Khách vãng lai: Cung cấp ngay dữ liệu mặc định tức thì (0ms, 0 tốn request)
      setCheckInState({
        canCheckIn: true,
        streak: 0,
        nextReward: 1,
        timeLeftMs: 0,
        rewards: [1, 1, 2, 2, 2, 2, 5],
      });
      return;
    }

    // Với tài khoản đã đăng nhập: Lưu cache trong sessionStorage 5 phút
    const cacheKey = `hdn_checkin_${userId}`;
    const cacheTimeKey = `hdn_checkin_time_${userId}`;
    if (!force && typeof window !== 'undefined') {
      try {
        const last = parseInt(sessionStorage.getItem(cacheTimeKey) || '0', 10);
        if (Date.now() - last < 5 * 60 * 1000) {
          const cached = sessionStorage.getItem(cacheKey);
          if (cached) {
            setCheckInState(JSON.parse(cached));
            return;
          }
        }
      } catch {}
    }

    try {
      const res = await fetch(`/api/checkin?userId=${encodeURIComponent(userId)}`);
      const data = await res.json();
      if (data.success) {
        const state = {
          canCheckIn: data.canCheckIn,
          streak: data.streak,
          nextReward: data.nextReward,
          timeLeftMs: data.timeLeftMs,
          rewards: data.rewards || [1, 1, 2, 2, 2, 2, 5],
          todayStr: data.todayStr,
        };
        setCheckInState(state);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(state));
          sessionStorage.setItem(cacheTimeKey, Date.now().toString());
        } catch {}
      }
    } catch (err) {
      console.error('Lỗi kiểm tra điểm danh:', err);
    }
  };

  const fetchLuckyWheelStatus = async (userId?: string, force = false) => {
    if (!userId) {
      // Khách vãng lai: Cung cấp ngay dữ liệu mặc định tức thì (0ms, 0 tốn request)
      setLuckyWheelState({
        canFreeSpin: true,
        timeLeftMs: 0,
        costCoins: 3,
      });
      return;
    }

    // Với tài khoản đã đăng nhập: Lưu cache trong sessionStorage 5 phút
    const cacheKey = `hdn_lucky_${userId}`;
    const cacheTimeKey = `hdn_lucky_time_${userId}`;
    if (!force && typeof window !== 'undefined') {
      try {
        const last = parseInt(sessionStorage.getItem(cacheTimeKey) || '0', 10);
        if (Date.now() - last < 5 * 60 * 1000) {
          const cached = sessionStorage.getItem(cacheKey);
          if (cached) {
            setLuckyWheelState(JSON.parse(cached));
            return;
          }
        }
      } catch {}
    }

    try {
      const res = await fetch(`/api/lucky-wheel?userId=${encodeURIComponent(userId)}`);
      const data = await res.json();
      if (data.success) {
        const state = {
          canFreeSpin: data.canFreeSpin,
          timeLeftMs: data.timeLeftMs,
          costCoins: data.costCoins || 3,
        };
        setLuckyWheelState(state);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(state));
          sessionStorage.setItem(cacheTimeKey, Date.now().toString());
        } catch {}
      }
    } catch (err) {
      console.error('Lỗi kiểm tra vòng quay may mắn:', err);
    }
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (user?.id) {
        fetchCheckInStatus(user.id);
        fetchLuckyWheelStatus(user.id);
      } else {
        fetchCheckInStatus();
        fetchLuckyWheelStatus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [user?.id]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (isCheckInOpen && user?.id) {
        fetchCheckInStatus(user.id, true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [isCheckInOpen, user?.id]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (isLuckyWheelOpen && user?.id) {
        fetchLuckyWheelStatus(user.id, true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [isLuckyWheelOpen, user?.id]);

  const loginWithGoogle = async () => {
    if (!googleLoginEnabled) return { success: false, message: 'Đăng nhập Google đang chờ cấu hình.' };
    window.location.assign(new URL('/api/auth/google', window.location.origin).href);
    return { success: true };
  };

  const login = async (phone: string, pin: string) => {
    try {
      const guestUserId = user?.id || pendingOrder?.userId;
      const pendingOrderCode = pendingOrder?.orderCode;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin, mode: 'login', guestUserId, pendingOrderCode }),
      });
      const data = await res.json();
      if (data.success) {
        acceptReaderSession(data.user, data.wallet.balance);
        return { success: true };
      }
      if (data.requiresGmail) promptPaidGuestRecovery();
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: (err instanceof Error ? err.message : '') };
    }
  };

  const logout = async () => {
    setUser(null);
    setBalance(0);
    setRequiresGmail(false);
    setIsRecoveryOpen(false);
    localStorage.removeItem('carrot_user');
    await fetch('/api/auth/paid-guest-gmail', { method: 'DELETE' });
  };

  const readerId = user?.id;
  const refreshBalance = useCallback(async () => {
    if (readerId) {
      await fetchBalance(readerId);
    }
  }, [fetchBalance, readerId]);

  const onPaymentConfirmed = useCallback((orderCode: string) => {
    setPendingOrder(current => current?.orderCode === orderCode ? { ...current, status: 'completed' } : current);
    try {
      localStorage.setItem('hdn_last_paid_order', orderCode);
      const saved: PendingOrder | null = JSON.parse(localStorage.getItem('hdn_pending_order') || 'null');
      if (saved?.orderCode === orderCode) localStorage.removeItem('hdn_pending_order');
    } catch {}
    void refreshBalance();
  }, [refreshBalance]);

  const { trackPayment, confirmPayment, isPaymentConfirmed, paymentNotice, dismissPaymentNotice } =
    usePaymentReconciliation(readerId, onPaymentConfirmed, promptPaidGuestRecovery);

  const refreshCheckIn = async () => {
    await fetchCheckInStatus(user?.id, true);
    if (user?.id) {
      await fetchBalance(user.id);
    }
  };

  const refreshLuckyWheel = async () => {
    await fetchLuckyWheelStatus(user?.id, true);
    if (user?.id) {
      await fetchBalance(user.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        balance,
        loading,
        emailLoginEnabled,
        googleLoginEnabled,
        acceptReaderSession,
        promptPaidGuestRecovery,
        guardPaidAction,
        isRecoveryOpen,
        closePaidGuestRecovery: () => setIsRecoveryOpen(false),
        login,
        loginWithGoogle,
        logout,
        refreshBalance,
        isRechargeOpen,
        setIsRechargeOpen,
        selectedPackage,
        setSelectedPackage,
        isAuthModalOpen,
        setIsAuthModalOpen,
        isCheckInOpen,
        setIsCheckInOpen,
        checkInState,
        refreshCheckIn,
        isLuckyWheelOpen,
        setIsLuckyWheelOpen,
        luckyWheelState,
        refreshLuckyWheel,
        isHistoryOpen,
        setIsHistoryOpen,
        pendingOrder,
        setPendingOrder,
        trackPayment,
        confirmPayment,
        isPaymentConfirmed,
        paymentNotice,
        dismissPaymentNotice,
        resumePayment,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
