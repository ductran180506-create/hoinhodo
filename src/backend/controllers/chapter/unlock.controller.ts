import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { getAuthenticatedUserId } from '@/backend/auth/user-auth';
import { toCdnUrls } from '@/shared/cdn';
import { paidGuestGmailRequired, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';
import { isSqlWriteConflict } from '@/backend/lib/mssql';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { userId, chapterId, storyId, action = 'unlock' } = body ?? {};
  if (typeof chapterId !== 'string' || typeof storyId !== 'string' || !['check', 'unlock'].includes(action)) {
    return NextResponse.json({ success: false, message: 'Thông tin tập truyện không hợp lệ.' }, { status: 400 });
  }

  try {
    const chapter = db.getChaptersByStoryId(storyId).find(item => item.id === chapterId);
    if (!chapter) return NextResponse.json({ success: false, message: 'Không tìm thấy tập truyện.' }, { status: 404 });
    const content = { content: chapter.content, images: toCdnUrls(chapter.images) };
    if (!chapter.priceCoins) return NextResponse.json({ success: true, unlocked: true, ...content });

    const verifiedUserId = getAuthenticatedUserId(req);
    if (verifiedUserId && userId && verifiedUserId !== userId) {
      return NextResponse.json({ success: false, message: 'Phiên đăng nhập không khớp tài khoản.' }, { status: 403 });
    }
    const requestedId = verifiedUserId || userId;
    if (typeof requestedId === 'string' && requiresPaidGuestGmail(req, requestedId)) return paidGuestGmailRequired();
    if (!verifiedUserId) {
      return NextResponse.json({ success: false, requireAuth: true, priceCoins: chapter.priceCoins,
        message: 'Vui lòng đăng nhập để mở truyện.' }, { status: 401 });
    }

    if (action === 'check') {
      const unlocked = db.isVip(verifiedUserId) || db.hasUnlockedStory(verifiedUserId, chapter.storyId)
        || db.hasUnlockedChapter(verifiedUserId, chapter.id);
      return NextResponse.json(unlocked
        ? { success: true, unlocked: true, ...content }
        : { success: true, unlocked: false, priceCoins: chapter.priceCoins });
    }

    let purchase;
    try {
      purchase = db.purchaseStory(verifiedUserId, chapter);
    } catch (error) {
      if (!isSqlWriteConflict(error)) throw error;
      db.refreshState();
      const current = db.getChaptersByStoryId(storyId).find(item => item.id === chapterId);
      if (!current) return NextResponse.json({ success: false, message: 'Tập truyện vừa được cập nhật.' }, { status: 409 });
      purchase = db.purchaseStory(verifiedUserId, current);
    }
    if (!purchase.unlocked) {
      return NextResponse.json({ success: false, requireCoins: true, currentBalance: purchase.balance,
        priceCoins: chapter.priceCoins, message: 'Số dư không đủ để mở truyện.' }, { status: 402 });
    }
    return NextResponse.json({ success: true, unlocked: true, newBalance: purchase.balance, ...content });
  } catch (error) {
    console.error('[Unlock] Không lưu được quyền đọc', error);
    return NextResponse.json({ success: false, message: 'Chưa lưu được quyền đọc. Vui lòng thử lại.' }, { status: 503 });
  }
}
