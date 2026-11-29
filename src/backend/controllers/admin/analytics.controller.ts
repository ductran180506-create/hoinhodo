// Controller cho /api/admin/analytics
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';

function calculateTimeAgo(dateStr: string): string {
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffSec = Math.max(0, Math.floor(diffMs / 1000));
    if (diffSec < 60) return 'Vừa truy cập xong';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} giờ trước`;
    const diffDay = Math.floor(diffHour / 24);
    return `${diffDay} ngày trước`;
  } catch {
    return 'Vừa xong';
  }
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ success: false, message: 'Yêu cầu quyền quản trị viên' }, { status: 401 });
  }

  try {
    // 2. Fallback Local DB
    const summary = db.getAnalyticsSummary();
    const localEvents = summary.recentEvents || [];
    const localMachines = localEvents.map((e) => ({
      id: e.id,
      device: e.device || 'Không xác định',
      referrer: e.referrer || 'Truy cập trực tiếp',
      path: e.path || '/',
      storyTitle: e.storyTitle || (e.path === '/' ? 'Trang chủ kho truyện' : e.path),
      lastActive: e.createdAt,
      timeAgo: calculateTimeAgo(e.createdAt),
    }));

    return NextResponse.json({
      success: true,
      analytics: {
        totalMachines: summary.totalViews,
        todayActiveMachines: summary.todayViews,
        totalViews: summary.totalViews,
        todayViews: summary.todayViews,
        sources: summary.sources,
        devices: summary.devices,
        topStories: summary.topStories,
        machineList: localMachines,
        recentEvents: localMachines,
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: (error instanceof Error ? error.message : '') }, { status: 500 });
  }
}
