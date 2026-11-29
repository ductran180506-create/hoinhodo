// Controller cho /api/tip
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { randomUUID } from 'node:crypto';
import { getAuthenticatedUserId } from '@/backend/auth/user-auth';
import { paidGuestGmailRequired, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const storyId = searchParams.get('storyId') || undefined;
    const chapterIndexStr = searchParams.get('chapterIndex');
    const chapterIndex = chapterIndexStr ? parseInt(chapterIndexStr, 10) : undefined;

    const rawTips = db.getChapterTips(storyId, chapterIndex);
    // Ẩn nội dung lời nhắn riêng tư khi trả về danh sách công khai
    const tips = rawTips.map(t => {
      if (t.isPrivate) {
        return {
          ...t,
          message: t.message ? '🔒 Lời nhắn gửi riêng cho tác giả' : undefined,
        };
      }
      return t;
    });
    return NextResponse.json({ success: true, tips });
  } catch (err) {
    return NextResponse.json({ success: false, message: (err instanceof Error ? err.message : '') }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const { userId, storyId, chapterIndex = 1, amountCoins = 5, message = '', isPrivate = false } = body ?? {};
    if (typeof userId === 'string' && requiresPaidGuestGmail(req, userId)) return paidGuestGmailRequired();
    if (typeof userId !== 'string' || !userId || getAuthenticatedUserId(req) !== userId) {
      return NextResponse.json({ success: false, message: 'Vui lòng đăng nhập để tặng cà phê.' }, { status: 401 });
    }
    const cost = Number(amountCoins);
    if (!Number.isSafeInteger(cost) || cost < 1 || cost > 1_073_741 || typeof storyId !== 'string' || !db.getStoryById(storyId)
      || !Number.isSafeInteger(chapterIndex) || chapterIndex < 1 || typeof message !== 'string') {
      return NextResponse.json({ success: false, message: 'Thông tin tặng cà phê không hợp lệ.' }, { status: 400 });
    }
    const account = db.getUserById(userId);
    const userName = account?.name || 'Độc giả';
    const privateTip = isPrivate === true;
    const note = message.trim();
    const result = db.recordChapterTip({
      id: randomUUID(), storyId, chapterIndex, userId, userName, amountCoins: cost, amountVnd: cost * 2000,
      message: note || undefined, isPrivate: privateTip, createdAt: new Date().toISOString(),
    }, cost);
    if (!result) return NextResponse.json({ success: false, needCoins: true, balance: db.getWallet(userId).balance,
      message: 'Số dư không đủ để mời cà phê.' }, { status: 400 });

    const thanks = privateTip ? ' và gửi lời nhắn riêng tư.' : note ? ': ' + note : '.';
    try {
      db.addComment({ storyId, chapterIndex, userId, userName,
        content: `☕ Đã mời tác giả ${cost} Điểm${thanks}` });
    } catch {
      console.warn('[Tip] Đã lưu lượt tặng, bình luận thông báo chưa được lưu');
    }
    return NextResponse.json({ success: true, message: 'Cảm ơn bạn đã mời cà phê!',
      newBalance: result.balance, tip: result.record });
  } catch {
    return NextResponse.json({ success: false, message: 'Chưa lưu được lượt tặng. Vui lòng thử lại.' }, { status: 503 });
  }
}
