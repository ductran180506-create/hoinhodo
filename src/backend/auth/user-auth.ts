import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { db } from '@/backend/repositories/db';

import { requireRuntimeSecret } from '@/backend/auth/runtime-secrets';

/**
 * Sinh User Session Token mã hóa chữ ký HMAC SHA-256
 * Ngăn chặn tuyệt đối việc kẻ gian mạo danh SĐT người khác để tiêu Xu
 */
export function generateUserToken(userId: string): string {
  return signedEncodedSession('reader', userId, requireRuntimeSecret('ADMIN_SECRET_KEY'));
}

export function generateChatGuestToken(id: string) {
  return signedEncodedSession('chat-guest', id, requireRuntimeSecret('ADMIN_SECRET_KEY'));
}

export function verifyChatGuestToken(token: string) {
  return verifyEncodedSession(token, 'chat-guest', process.env.ADMIN_SECRET_KEY);
}

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function generateGmailSessionToken(userId: string): string {
  const secret = process.env.ADMIN_SECRET_KEY;
  if (!secret) throw new Error('Missing Gmail session secret');
  return signedEncodedSession('gmail', userId, secret);
}

function signedEncodedSession(prefix: string, userId: string, secret: string) {
  const payload = `${prefix}.${Buffer.from(userId, 'utf8').toString('base64url')}.${Date.now()}`;
  return `${payload}.${crypto.createHmac('sha256', secret).update(payload).digest('hex')}`;
}

function verifyEncodedSession(token: string, expectedPrefix: string, secret?: string): string | null {
  const [prefix, id, timestamp, signature, extra] = token.split('.');
  if (!secret || prefix !== expectedPrefix || extra !== undefined || !id || !/^\d{13}$/.test(timestamp ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '')) {
    return null;
  }
  const elapsed = Date.now() - Number(timestamp);
  if (elapsed < 0 || elapsed > SESSION_DURATION_MS) return null;
  const expected = crypto.createHmac('sha256', secret).update(`${prefix}.${id}.${timestamp}`).digest();
  return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), expected) ? Buffer.from(id, 'base64url').toString('utf8') : null;
}

export function getGmailAuthenticatedUserId(req: NextRequest): string | null {
  return verifyEncodedSession(req.cookies.get('user_session')?.value ?? '', 'gmail', process.env.ADMIN_SECRET_KEY);
}

/**
 * Xác minh tính hợp lệ của User Token
 * Trả về userId nếu chữ ký đúng và chưa hết hạn, ngược lại trả về null
 */
export function verifyUserToken(token: string): string | null {
  if (token.split('.').length === 4) {
    return token.startsWith('gmail.')
      ? verifyEncodedSession(token, 'gmail', process.env.ADMIN_SECRET_KEY)
      : verifyEncodedSession(token, 'reader', process.env.ADMIN_SECRET_KEY);
  }
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [userId, timestamp, signature] = parts;

    // Hạn dùng 30 ngày
    const tokenTime = parseInt(timestamp, 10);
    const now = Date.now();
    if (isNaN(tokenTime) || now - tokenTime > 30 * 24 * 60 * 60 * 1000) {
      return null;
    }

    const expectedSignature = crypto
      .createHmac('sha256', requireRuntimeSecret('ADMIN_SECRET_KEY'))
      .update(`${userId}:${timestamp}`)
      .digest('hex');

    if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
      return userId;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Trích xuất và xác thực danh tính người dùng từ Request
 */
export function getAuthenticatedUserId(req: NextRequest): string | null {
  const cookieToken = req.cookies.get('user_session')?.value;
  if (cookieToken) {
    const verified = verifyUserToken(cookieToken);
    if (verified) return canonicalSessionReaderId(verified);
  }

  const headerToken = req.headers.get('x-user-token');
  if (headerToken) {
    const verified = verifyUserToken(headerToken);
    return verified ? canonicalSessionReaderId(verified) : null;
  }

  return null;
}

function canonicalSessionReaderId(id: string): string | null {
  const canonical = db.getCanonicalReaderId(id);
  // Require a new Gmail session when a recovered payment belongs to a different profile.
  return canonical === id || db.getUserById(canonical)?.hasVerifiedContact ? canonical : null;
}
