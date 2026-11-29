// Controller cho /api/comic-image
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { db } from '@/backend/repositories/db';
import { canReadPaidStory } from '@/backend/auth/paid-guest-access';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import type { Chapter } from '@/shared/types';

const BASE_DIR = 'D:\\video tiktok';
let indexedChapters: readonly Chapter[] | undefined;
let indexedChapterCount = 0;
const imageAccess = new Map<string, { isPublic: boolean; storyIds: Set<string> }>();

function getImageAccess(file: string) {
  const chapters = db.getChapters();
  if (chapters !== indexedChapters || chapters.length !== indexedChapterCount) {
    imageAccess.clear();
    for (const chapter of chapters) {
      for (const image of chapter.images ?? []) {
        if (!image.includes('/api/comic-image?')) continue;
        const imageFile = URL.canParse(image, 'http://localhost')
          ? new URL(image, 'http://localhost').searchParams.get('file')
          : null;
        if (!imageFile) continue;
        const key = path.resolve(BASE_DIR, imageFile).toLowerCase();
        const access = imageAccess.get(key) ?? { isPublic: false, storyIds: new Set<string>() };
        if (!chapter.priceCoins) access.isPublic = true;
        else access.storyIds.add(chapter.storyId);
        imageAccess.set(key, access);
      }
    }
    indexedChapters = chapters;
    indexedChapterCount = chapters.length;
  }
  return imageAccess.get(file.toLowerCase());
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const relativePath = searchParams.get('file');

  if (!relativePath) {
    return new NextResponse('Missing file parameter', { status: 400 });
  }

  const root = path.resolve(BASE_DIR);
  const fullPath = path.resolve(root, relativePath);
  const relative = path.relative(root, fullPath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return new NextResponse('Invalid file path', { status: 400 });
  }
  const access = getImageAccess(fullPath);
  const isPaidImage = Boolean(access && !access.isPublic);
  const adminPreview = searchParams.get('adminPreview') === '1' && isAuthorizedAdmin(req);
  if (isPaidImage && access && !adminPreview && !Array.from(access.storyIds).some(storyId => canReadPaidStory(req, storyId))) {
    return new NextResponse('Cần quyền đọc tập truyện', { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (!fs.existsSync(fullPath)) {
    return new NextResponse('File not found', { status: 404 });
  }

  try {
    const ext = path.extname(fullPath).toLowerCase();
    let contentType = 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
    else if (ext === '.webp') contentType = 'image/webp';

    const fileBuffer = fs.readFileSync(fullPath);
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': isPaidImage ? 'private, no-store' : 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    return new NextResponse('Error reading file: ' + (err instanceof Error ? err.message : ''), { status: 500 });
  }
}
