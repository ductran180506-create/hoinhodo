'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { orderPendingSeconds, orderReconciliationWindowMs } from '@/shared/admin-order-status';
import type { PendingOrder } from '@/shared/types';

export type PaymentNotice = Pick<PendingOrder, 'orderCode' | 'packageType' | 'amountVnd'>;

type Payment = PaymentNotice & {
  readerId: string;
  createdAt: number;
};

const storageKey = (readerId: string) => `hdn_tracked_payments_${readerId}`;

function readPayments(readerId: string): Payment[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(readerId)) || '[]');
    return Array.isArray(saved) ? saved.filter((item: Payment) => item?.readerId === readerId
      && typeof item.orderCode === 'string' && Number.isFinite(item.amountVnd) && Number.isFinite(item.createdAt)) : [];
  } catch {
    return [];
  }
}

function savePayments(readerId: string, payments: Payment[]) {
  try {
    if (payments.length) localStorage.setItem(storageKey(readerId), JSON.stringify(payments));
    else localStorage.removeItem(storageKey(readerId));
  } catch {}
}

function isRecent(payment: Payment) {
  return Date.now() <= payment.createdAt + orderReconciliationWindowMs + 60_000;
}

export function usePaymentReconciliation(
  readerId: string | undefined,
  onConfirmed: (orderCode: string) => void,
  onRequiresGmail: () => void,
) {
  const [tracked, setTracked] = useState<Payment[]>([]);
  const [confirmed, setConfirmed] = useState<Payment[]>([]);
  const [notice, setNotice] = useState<Payment | null>(null);
  const notified = useRef(new Set<string>());

  const trackPayment = useCallback((order: PendingOrder) => {
    if (!readerId) return;
    const createdAt = order.createdAt ? Date.parse(order.createdAt) : Date.now();
    if (!Number.isFinite(createdAt) || !Number.isFinite(order.amountVnd) || !order.orderCode) return;
    const { orderCode, packageType, amountVnd } = order;
    const payment = { readerId, orderCode, packageType, amountVnd, createdAt };
    if (notified.current.has(`${readerId}:${orderCode}`)) return 'completed';
    if (!isRecent(payment)) return;
    savePayments(readerId, [...readPayments(readerId).filter(item => item.orderCode !== orderCode && isRecent(item)), payment]);
    setTracked(current => current.some(item => item.readerId === readerId && item.orderCode === orderCode)
      ? current : [...current, payment]);
    return 'waiting';
  }, [readerId]);

  const forgetPayment = useCallback((payment: Payment) => {
    const otherOrders = (item: Payment) => item.orderCode !== payment.orderCode || item.readerId !== payment.readerId;
    savePayments(payment.readerId, readPayments(payment.readerId).filter(otherOrders));
    setTracked(current => current.filter(otherOrders));
  }, []);

  const confirmPayment = useCallback((order: PaymentNotice) => {
    if (!readerId) return;
    const { orderCode, packageType, amountVnd } = order;
    const key = `${readerId}:${orderCode}`;
    if (notified.current.has(key)) return;
    notified.current.add(key);
    const payment = { readerId, orderCode, packageType, amountVnd, createdAt: Date.now() };
    forgetPayment(payment);
    setConfirmed(current => [...current, payment]);
    setNotice(payment);
    onConfirmed(orderCode);
  }, [readerId, forgetPayment, onConfirmed]);

  useEffect(() => {
    if (!readerId) return;
    const frame = requestAnimationFrame(() => {
      const saved = readPayments(readerId).filter(isRecent);
      if (saved.length) {
        setTracked(current => [...current, ...saved.filter(item =>
          !current.some(active => active.readerId === readerId && active.orderCode === item.orderCode))]);
      }
      try {
        const legacy: PendingOrder | null = JSON.parse(localStorage.getItem('hdn_pending_order') || 'null');
        if (legacy?.orderCode && (!legacy.userId || legacy.userId === readerId)) trackPayment(legacy);
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, [readerId, trackPayment]);

  useEffect(() => {
    const orders = tracked.filter(item => item.readerId === readerId);
    if (!orders.length) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let running = false;

    async function check() {
      if (running || controller.signal.aborted || document.visibilityState === 'hidden') return;
      running = true;
      clearTimeout(timer);
      for (const order of orders) {
        if (controller.signal.aborted) break;
        if (!isRecent(order)) {
          forgetPayment(order);
          continue;
        }
        try {
          const res = await fetch(`/api/payment/check-order?orderCode=${encodeURIComponent(order.orderCode)}`, {
            signal: controller.signal, cache: 'no-store',
          });
          const result = await res.json();
          if (controller.signal.aborted) break;
          if (result.requiresGmail) {
            running = false;
            onRequiresGmail();
            return;
          }
          if (res.status === 401) {
            running = false;
            return;
          }
          if (res.status === 404 || result.status === 'cancelled') forgetPayment(order);
          else if (res.ok && result.success && result.completed) confirmPayment(order);
        } catch {
          // A temporary server or network error can be retried on the next check.
        }
      }
      running = false;
      if (!controller.signal.aborted) {
        const newOrder = orders.some(order => Date.now() - order.createdAt < orderPendingSeconds * 1000);
        timer = setTimeout(check, newOrder ? 5000 : 30_000);
      }
    }

    timer = setTimeout(check, 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [readerId, tracked, forgetPayment, confirmPayment, onRequiresGmail]);

  const paymentNotice = notice?.readerId === readerId ? notice : null;
  const dismissPaymentNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    if (!paymentNotice) return;
    const timer = setTimeout(dismissPaymentNotice, 8000);
    return () => clearTimeout(timer);
  }, [paymentNotice, dismissPaymentNotice]);

  const isPaymentConfirmed = useCallback((orderCode: string) => confirmed.some(item =>
    item.readerId === readerId && item.orderCode === orderCode), [confirmed, readerId]);

  return { trackPayment, confirmPayment, isPaymentConfirmed, paymentNotice, dismissPaymentNotice };
}
