// Controller cho /api/chapter/list
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { toCdnUrls } from '@/shared/cdn';
import { canReadPaidStory } from '@/backend/auth/paid-guest-access';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storyId = searchParams.get('storyId');
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!storyId) {
    return NextResponse.json({ success: false, message: 'Thiếu storyId' }, { status: 400, headers });
  }

  const canReadPaid = canReadPaidStory(req, storyId);
  const chapters = db.getChaptersByStoryId(storyId);
  const publishedLocalChapters = chapters.filter(c =>
    (Array.isArray(c.images) && c.images.length > 0) ||
    (typeof c.content === 'string' && c.content.trim().length > 0)
  );

  return NextResponse.json({
    success: true,
    source: 'sqlserver',
    protectedContent: true,
    chapters: publishedLocalChapters.map(c => ({
      id: c.id,
      storyId: c.storyId,
      chapterIndex: c.chapterIndex,
      title: c.title,
      priceCoins: c.priceCoins,
      content: canReadPaid || !c.priceCoins ? c.content : undefined,
      images: canReadPaid || !c.priceCoins ? toCdnUrls(c.images) : [],
      readable: canReadPaid || !c.priceCoins,
      createdAt: c.createdAt,
    })),
  }, { headers });
}
