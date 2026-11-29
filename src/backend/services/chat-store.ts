import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserId, generateChatGuestToken, verifyChatGuestToken } from '@/backend/auth/user-auth';

const cookie = 'chat_guest_session';

export function chatUserId(req: NextRequest) {
  return getAuthenticatedUserId(req) || verifyChatGuestToken(req.cookies.get(cookie)?.value ?? '');
}

export function chatResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function startChatGuest(req: NextRequest, response: NextResponse) {
  response.cookies.set(cookie, generateChatGuestToken(`chat-guest-${randomUUID()}`), {
    httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:',
    path: '/api/chat', maxAge: 30 * 24 * 60 * 60,
  });
  return response;
}
