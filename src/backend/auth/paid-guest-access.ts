import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { getAuthenticatedUserId, getGmailAuthenticatedUserId } from '@/backend/auth/user-auth';

export const paidGuestGmailEnabled = () => process.env.PAID_GUEST_GMAIL_ENABLED === 'true';

export const gmailRequiredMessage = 'Xác minh Gmail và gửi yêu cầu đối soát để tiếp tục dùng điểm, VIP và truyện đã mở.';

export function requiresPaidGuestGmail(req: NextRequest, userId: string): boolean {
  if (!paidGuestGmailEnabled()) return false;
  const guestId = db.getPaidGuestId(userId);
  return guestId !== null && getGmailAuthenticatedUserId(req) !== guestId;
}

export function paidGuestGmailRequired() {
  return NextResponse.json({ success: false, requiresGmail: true, message: gmailRequiredMessage }, {
    status: 403, headers: { 'Cache-Control': 'private, no-store' },
  });
}

export function canReadPaidStory(req: NextRequest, storyId: string): boolean {
  const userId = getAuthenticatedUserId(req);
  return Boolean(userId && !requiresPaidGuestGmail(req, userId)
    && (db.isVip(userId) || db.hasUnlockedStory(userId, storyId)));
}
