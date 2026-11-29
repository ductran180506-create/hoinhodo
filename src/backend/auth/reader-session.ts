import type { NextResponse } from 'next/server';
import { generateGmailSessionToken, generateUserToken } from '@/backend/auth/user-auth';
import type { User } from '@/shared/types';

export function readerView(user: User, verifiedEmail?: string) {
  const email = verifiedEmail || user.email || '';
  return {
    id: user.id, email, phone: user.phone || '', name: user.name || email.split('@')[0] || 'Độc giả',
    isVip: Boolean(user.vipUntil && Date.parse(user.vipUntil) > Date.now()), vipUntil: user.vipUntil ?? null,
  };
}

export function setReaderSession(response: NextResponse, userId: string, restored: boolean, secure: boolean) {
  response.cookies.set('user_session', restored ? generateGmailSessionToken(userId) : generateUserToken(userId), {
    httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 30 * 24 * 60 * 60,
  });
}
