// Controller cho /api/stories
import { NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { Story } from '@/shared/types';
import { toCdnUrl } from '@/shared/cdn';

const cacheHeaders = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  'CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  'Vercel-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};

let memoryCache: { stories: Story[]; timestamp: number } | null = null;
const CACHE_TTL = 60 * 1000; // Bộ nhớ đệm 60 giây


/**
 * PUBLIC API: Cung cấp danh sách truyện công khai cho độc giả
 * Tối ưu truy vấn song song (Promise.all) + In-memory Cache 0ms
 */
export async function GET() {
  // 1. Phục vụ ngay lập tức từ bộ nhớ cache (< 1ms)
  if (memoryCache && (Date.now() - memoryCache.timestamp < CACHE_TTL)) {
    return NextResponse.json({
      success: true,
      cached: true,
      stories: memoryCache.stories,
    }, { headers: cacheHeaders });
  }

  const localStories = db.getStories();
  const safeStories = localStories.map(s => ({
    id: s.id,
    code: s.code,
    title: s.title,
    slug: s.slug,
    coverImage: toCdnUrl(s.coverImage),
    genre: s.genre,
    summary: s.summary,
    views: s.views,
    status: s.status,
    chaptersCount: s.chaptersCount,
    createdAt: s.createdAt,
  }));

  memoryCache = { stories: safeStories as Story[], timestamp: Date.now() };

  return NextResponse.json({
    success: true,
    stories: safeStories,
  }, { headers: cacheHeaders });
}
