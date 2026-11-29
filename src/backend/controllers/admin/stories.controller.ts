// Controller cho /api/admin/stories
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/backend/repositories/db';
import { Story, Chapter, Order } from '@/shared/types';
import { supabaseAdmin } from '@/backend/lib/supabase';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { isCompletedPayment } from '@/backend/services/completed-payment';
import { getAdminOrderStatus, isOrderWaiting } from '@/shared/admin-order-status';
import { paidGuestGmailEnabled } from '@/backend/auth/paid-guest-access';
import { listApprovedGmailLinks } from '@/backend/repositories/paid-guest-gmail';

interface ChapterInput { title?: string; content?: string; images?: string[]; imageLinks?: string; priceCoins?: number }

function getCustomerPaymentTotals(orders: Pick<Order, 'userId' | 'status' | 'orderCode' | 'amountVnd'>[]) {
  const totals = new Map<string, number>();
  for (const order of orders) {
    if (!order.userId || !isCompletedPayment(order)) continue;

    totals.set(order.userId, (totals.get(order.userId) ?? 0) + Number(order.amountVnd));
  }
  return totals;
}

export async function GET(req: NextRequest) {
  // KHÓA BẢO MẬT: Bắt buộc phải có phiên đăng nhập Admin hoặc Token bí mật
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, message: 'Truy cập bị từ chối: Yêu cầu xác thực quyền Quản trị viên' },
      { status: 401 }
    );
  }

  const links = paidGuestGmailEnabled() ? await listApprovedGmailLinks().catch(() => []) : [];
  const gmailByUser = new Map(links.map(link => [link.userId, link.email]));

  const stories = db.getStories();
  const rawOrders = db.getAllOrders();
  const now = Date.now();
  const orders = rawOrders.map(o => ({ ...o, status: getAdminOrderStatus(o, now) }))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const paymentTotals = getCustomerPaymentTotals(rawOrders);
  const users = db.getAllUsersWithWallets().map(user => ({
    ...user,
    email: gmailByUser.get(user.id) || user.email,
    hasAuthAccount: user.hasAuthAccount || gmailByUser.has(user.id),
    hasVerifiedGmail: gmailByUser.has(user.id),
    totalRechargedVnd: paymentTotals.get(user.id) ?? 0,
  }));
  
  const totalRevenue = orders
    .filter(o => o.status === 'completed')
    .reduce((acc, o) => acc + o.amountVnd, 0);

  return NextResponse.json({
    success: true,
    source: 'local',
    stories,
    users,
    stats: {
      totalStories: stories.length,
      totalOrders: orders.length,
      completedOrders: orders.filter(o => o.status === 'completed').length,
      pendingOrders: orders.filter(o => isOrderWaiting(o.status)).length,
      expiredOrders: orders.filter(o => o.status === 'expired').length,
      totalRevenue,
      totalUsers: users.length,
    },
    orders,
    luckySpins: db.getLuckyWheelHistory(),
    chapterTips: db.getChapterTips(),
  });
}

export async function POST(req: NextRequest) {
  // KHÓA BẢO MẬT: Bắt buộc phải có quyền Admin mới được thêm/xóa truyện hoặc điều chỉnh tiền
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, message: 'Truy cập bị từ chối: Yêu cầu xác thực quyền Quản trị viên' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'create_story') {
      const { code, title, coverImage, genre, summary, chapters, status } = body;
      const storyStatus: 'ongoing' | 'completed' | 'upcoming' =
        status === 'ongoing' || status === 'upcoming' ? status : 'completed';
      const cleanSummary = (summary || '').replace(/<!--status:(ongoing|completed|upcoming)-->/g, '').trim();
      const packedSummary = `<!--status:${storyStatus}-->${cleanSummary}`;

      if (!code || !title) {
        return NextResponse.json({ success: false, message: 'Thiếu mã hoặc tiêu đề truyện' }, { status: 400 });
      }

      const slug = title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[đĐ]/g, "d")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-");

      const storyId = `story-${Date.now()}`;

      // Lọc và lưu các tập: Nếu tập sắp ra mắt chưa có ảnh riêng nhưng truyện có ảnh bìa, tự động dùng ảnh bìa làm preview
      const validChapters = Array.isArray(chapters)
        ? chapters.map((chap: ChapterInput) => {
            let imgs: string[] = [];
            if (Array.isArray(chap.images) && chap.images.length > 0) {
              imgs = chap.images;
            } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim().length > 0) {
              imgs = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
            }
            if (imgs.length === 0 && coverImage) {
              imgs = [coverImage];
            }
            return {
              ...chap,
              images: imgs,
            };
          }).filter((chap: ChapterInput) => {
            const hasImages = Array.isArray(chap.images) && chap.images.length > 0;
            const hasContent = typeof chap.content === 'string' && chap.content.trim().length > 0;
            return hasImages || hasContent;
          })
        : [];

      const newStory: Story = {
        id: storyId,
        code: code.replace('#', '').trim(),
        title,
        slug,
        coverImage: coverImage || "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=600&auto=format&fit=crop",
        genre: genre || "Kinh Dị",
        summary: cleanSummary,
        views: 1,
        status: storyStatus,
        chaptersCount: validChapters.length,
        createdAt: new Date().toISOString(),
      };

      try {
        await supabaseAdmin.from('stories').upsert({
          id: newStory.id,
          title: newStory.title,
          slug: newStory.slug,
          tiktok_code: newStory.code,
          description: packedSummary,
          cover_image: newStory.coverImage,
          category: newStory.genre,
          is_hot: false,
          views: 1,
          created_at: newStory.createdAt
        });

        for (let idx = 0; idx < validChapters.length; idx++) {
          const chap = validChapters[idx];
          let images: string[] = [];
          if (Array.isArray(chap.images)) {
            images = chap.images;
          } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim()) {
            images = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
          }

          await supabaseAdmin.from('chapters').upsert({
            id: `chap-${storyId}-${idx + 1}`,
            story_id: storyId,
            chapter_number: idx + 1,
            title: chap.title || `Tập ${idx + 1}`,
            price: typeof chap.priceCoins === 'number' ? chap.priceCoins : (idx === 0 ? 0 : 5),
            images,
            created_at: new Date().toISOString()
          });
        }
      } catch (sbErr) {
        console.warn('Lỗi lưu Supabase:', sbErr);
      }

      db.addStory(newStory);
      validChapters.forEach((chap: ChapterInput, idx: number) => {
        let images: string[] = [];
        if (Array.isArray(chap.images)) {
          images = chap.images;
        } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim()) {
          images = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
        }

        db.addChapter({
          id: `chap-${newStory.id}-${idx + 1}`,
          storyId: newStory.id,
          chapterIndex: idx + 1,
          title: chap.title || `Tập ${idx + 1}`,
          content: chap.content || "",
          images,
          priceCoins: typeof chap.priceCoins === 'number' ? chap.priceCoins : (idx === 0 ? 0 : 5),
          createdAt: new Date().toISOString(),
        });
      });

      return NextResponse.json({ success: true, story: newStory });
    }

    if (action === 'update_story') {
      const { storyId, code, title, coverImage, genre, summary, chapters, status } = body;
      const storyStatus: 'ongoing' | 'completed' | 'upcoming' =
        status === 'ongoing' || status === 'upcoming' ? status : 'completed';
      const cleanSummary = (summary || '').replace(/<!--status:(ongoing|completed|upcoming)-->/g, '').trim();
      const packedSummary = `<!--status:${storyStatus}-->${cleanSummary}`;

      if (!storyId || !code || !title) {
        return NextResponse.json({ success: false, message: 'Thiếu mã hoặc tiêu đề bộ truyện' }, { status: 400 });
      }

      const slug = title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[đĐ]/g, "d")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-");

      const cleanCode = code.replace('#', '').trim();

      // Lọc và lưu các tập: Nếu tập sắp ra mắt chưa có ảnh riêng nhưng truyện có ảnh bìa, tự động dùng ảnh bìa làm preview
      const validChapters = Array.isArray(chapters)
        ? chapters.map((chap: ChapterInput) => {
            let imgs: string[] = [];
            if (Array.isArray(chap.images) && chap.images.length > 0) {
              imgs = chap.images;
            } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim().length > 0) {
              imgs = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
            }
            if (imgs.length === 0 && coverImage) {
              imgs = [coverImage];
            }
            return {
              ...chap,
              images: imgs,
            };
          }).filter((chap: ChapterInput) => {
            const hasImages = Array.isArray(chap.images) && chap.images.length > 0;
            const hasContent = typeof chap.content === 'string' && chap.content.trim().length > 0;
            return hasImages || hasContent;
          })
        : [];

      // 1. Cập nhật Supabase
      try {
        await supabaseAdmin.from('stories').update({
          title,
          slug,
          tiktok_code: cleanCode,
          description: packedSummary,
          cover_image: coverImage || '',
          category: genre || 'Tình cảm',
          updated_at: new Date().toISOString()
        }).eq('id', storyId);

        // Xóa các tập cũ và ghi lại danh sách tập mới đã lọc
        await supabaseAdmin.from('chapters').delete().eq('story_id', storyId);

        for (let idx = 0; idx < validChapters.length; idx++) {
          const chap = validChapters[idx];
          let images: string[] = [];
          if (Array.isArray(chap.images)) {
            images = chap.images;
          } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim()) {
            images = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
          }

          await supabaseAdmin.from('chapters').upsert({
            id: `chap-${storyId}-${idx + 1}`,
            story_id: storyId,
            chapter_number: idx + 1,
            title: chap.title || `Tập ${idx + 1}`,
            price: typeof chap.priceCoins === 'number' ? chap.priceCoins : (idx === 0 ? 0 : 5),
            images,
            created_at: new Date().toISOString()
          });
        }
      } catch (err) {
        console.warn('Lỗi update story Supabase:', err);
      }

      // 2. Cập nhật Local DB
      const validChaptersLocal = validChapters;

      db.updateStory(storyId, {
        code: cleanCode,
        title,
        slug,
        coverImage,
        genre,
        summary: cleanSummary,
        status: storyStatus,
        chaptersCount: validChaptersLocal.length,
      });

      const newLocalChapters: Chapter[] = validChaptersLocal.map((chap: ChapterInput, idx: number) => {
        let images: string[] = [];
        if (Array.isArray(chap.images)) {
          images = chap.images;
        } else if (typeof chap.imageLinks === 'string' && chap.imageLinks.trim()) {
          images = chap.imageLinks.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
        }
        return {
          id: `chap-${storyId}-${idx + 1}`,
          storyId,
          chapterIndex: idx + 1,
          title: chap.title || `Tập ${idx + 1}`,
          content: chap.content || "",
          images,
          priceCoins: typeof chap.priceCoins === 'number' ? chap.priceCoins : (idx === 0 ? 0 : 5),
          createdAt: new Date().toISOString(),
        };
      });
      db.replaceChaptersForStory(storyId, newLocalChapters);

      return NextResponse.json({ success: true, message: 'Đã cập nhật bộ truyện thành công' });
    }

    if (action === 'quick_update_status') {
      const { storyId, status } = body;
      if (!storyId || !status) {
        return NextResponse.json({ success: false, message: 'Thiếu thông tin cập nhật' }, { status: 400 });
      }
      const validStatus: 'ongoing' | 'completed' | 'upcoming' =
        status === 'ongoing' || status === 'upcoming' ? status : 'completed';

      try {
        const { data: currentStory } = await supabaseAdmin.from('stories').select('description').eq('id', storyId).single();
        const cleanDesc = (currentStory?.description || '').replace(/<!--status:(ongoing|completed|upcoming)-->/g, '').trim();
        const packedDesc = `<!--status:${validStatus}-->${cleanDesc}`;
        await supabaseAdmin.from('stories').update({
          description: packedDesc,
          updated_at: new Date().toISOString(),
        }).eq('id', storyId);
      } catch (sbErr) {
        console.warn('Lỗi update status Supabase:', sbErr);
      }

      db.updateStory(storyId, { status: validStatus });
      return NextResponse.json({ success: true, status: validStatus });
    }

    if (action === 'delete_story') {
      const { storyId } = body;
      try {
        await supabaseAdmin.from('stories').delete().eq('id', storyId);
      } catch (err) {
        console.warn('Lỗi xóa Supabase:', err);
      }
      db.deleteStory(storyId);
      return NextResponse.json({ success: true });
    }

    if (action === 'adjust_coins') {
      const { userId, amount } = body;
      try {
        const { data: user } = await supabaseAdmin.from('users').select('balance').eq('id', userId).maybeSingle();
        if (user) {
          const newBal = Math.max(0, (user?.balance || 0) + Number(amount));
          await supabaseAdmin.from('users').update({ balance: newBal }).eq('id', userId);
        } else {
          // Người dùng Google chưa có hàng trong public.users
          const localBal = db.getWallet(userId).balance;
          const newBal = Math.max(0, localBal + Number(amount));
          await supabaseAdmin.from('users').insert({
            id: userId,
            phone: userId,
            balance: newBal,
            created_at: new Date().toISOString()
          });
        }
      } catch (err) {
        console.warn('Lỗi điều chỉnh coin Supabase:', err);
      }
      const updated = db.adjustCoins(userId, Number(amount));
      return NextResponse.json({ success: true, wallet: updated });
    }

    if (action === 'toggle_vip') {
      const { userId, days = 30 } = body;
      const { getUserBalanceAndVip, addUserVipDaysOnSupabase } = await import('@/backend/services/vip-server');
      const currentStatus = await getUserBalanceAndVip(userId);
      const isCurrentlyVip = currentStatus.isVip;
      let newVipUntil: string | null = null;

      if (!isCurrentlyVip) {
        newVipUntil = await addUserVipDaysOnSupabase(userId, Number(days));
        try {
          await supabaseAdmin.from('transactions').insert({
            id: `adm-vip-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            user_id: userId,
            amount_vnd: 0,
            coins: 0,
            payment_code: `ADMIN_VIP_${Number(days)}D_${Date.now()}`,
            status: 'completed',
            created_at: new Date().toISOString(),
          });
        } catch {}
      } else {
        // Hủy VIP trên cả Local DB, Supabase users, Auth Metadata và Transactions
        db.setVip(userId, null);
        try {
          await supabaseAdmin.from('users').update({ vip_until: null }).eq('id', userId);
        } catch {}
        try {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
          if (authUser?.user) {
            await supabaseAdmin.auth.admin.updateUserById(userId, {
              user_metadata: {
                ...(authUser.user.user_metadata || {}),
                is_vip: false,
                vip_until: null,
              },
            });
          }
        } catch {}
        try {
          await supabaseAdmin.from('transactions').insert({
            id: `adm-rev-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            user_id: userId,
            amount_vnd: 0,
            coins: 0,
            payment_code: `ADMIN_VIP_REVOKE_${Date.now()}`,
            status: 'completed',
            created_at: new Date().toISOString(),
          });
        } catch {}
      }

      return NextResponse.json({ success: true, isVip: Boolean(newVipUntil), vipUntil: newVipUntil });
    }

    if (action === 'compensate_all_users') {
      const { amount = 5, target = 'all' } = body;
      const bonusCoins = Math.max(1, Math.min(500, Number(amount) || 5));

      try {
        const [{ data: sbUsers }, { data: authList }, { data: sbTxs }] = await Promise.all([
          supabaseAdmin.from('users').select('id, phone, balance').limit(5000),
          supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
          supabaseAdmin.from('transactions').select('user_id, amount_vnd, status').eq('status', 'completed').gt('amount_vnd', 0),
        ]);

        const rechargedSet = new Set((sbTxs || []).map((t) => t.user_id));
        const userRowsMap = new Map<string, { id: string; phone: string; balance: number; existsInTable: boolean }>();

        (sbUsers || []).forEach((u) => {
          if (String(u.id).startsWith('guest-') && (u.balance || 0) <= 0 && !rechargedSet.has(u.id)) {
            return;
          }
          userRowsMap.set(u.id, {
            id: u.id,
            phone: u.phone || u.id,
            balance: Number(u.balance) || 0,
            existsInTable: true,
          });
        });

        (authList?.users || []).forEach((au) => {
          if (!userRowsMap.has(au.id)) {
            userRowsMap.set(au.id, {
              id: au.id,
              phone: au.email || au.id,
              balance: 0,
              existsInTable: false,
            });
          }
        });

        const targets = Array.from(userRowsMap.values()).filter((u) => {
          if (target === 'recharged') return rechargedSet.has(u.id);
          return true;
        });

        // Cập nhật theo batch 30 người/lần để cực nhanh và không nghẽn kết nối
        const BATCH_SIZE = 30;
        let updatedCount = 0;
        for (let i = 0; i < targets.length; i += BATCH_SIZE) {
          const chunk = targets.slice(i, i + BATCH_SIZE);
          await Promise.all(
            chunk.map(async (u) => {
              const newBal = u.balance + bonusCoins;
              if (u.existsInTable) {
                await supabaseAdmin.from('users').update({ balance: newBal }).eq('id', u.id);
              } else {
                await supabaseAdmin.from('users').insert({
                  id: u.id,
                  phone: u.phone,
                  balance: newBal,
                  created_at: new Date().toISOString(),
                });
              }
              db.adjustCoins(u.id, bonusCoins);
              updatedCount++;
            })
          );
        }

        return NextResponse.json({
          success: true,
          count: updatedCount,
          amount: bonusCoins,
          message: `🎁 Đã phát quà đền bù +${bonusCoins} Điểm cho ${updatedCount} độc giả thành công!`,
        });
      } catch (err) {
        return NextResponse.json(
          { success: false, message: 'Lỗi phát quà đền bù: ' + (err instanceof Error ? err.message : '') },
          { status: 500 }
        );
      }
    }

    if (action === 'cleanup_test_data') {
      const removed = db.cleanupTestData();
      return NextResponse.json({ success: true, message: `Đã dọn ${removed} đơn test chưa thanh toán.` });
    }

    if (action === 'approve_order') {
      const { orderCode } = body;
      if (typeof orderCode !== 'string' || !orderCode.trim()) {
        return NextResponse.json({ success: false, message: 'Thiếu mã đơn cần duyệt.' }, { status: 400 });
      }
      const order = db.getOrderByCode(orderCode.trim());
      if (!order || !order.userId || order.amountVnd <= 0) {
        return NextResponse.json({ success: false, message: 'Không tìm thấy đơn chuyển khoản hợp lệ.' }, { status: 404 });
      }
      if (order.status === 'completed') {
        return NextResponse.json({ success: true, message: 'Đơn đã hoàn tất.' });
      }
      db.completeOrder(order.orderCode);
      return NextResponse.json({ success: true, message: `Đã lưu đơn ${order.orderCode} và cộng quyền lợi vào tài khoản.` });
    }

    if (action === 'get_lucky_wheel_settings') {
      const settings = db.getLuckyWheelSettings();
      return NextResponse.json({ success: true, settings });
    }

    if (action === 'update_lucky_wheel_settings') {
      const { settings } = body;
      if (!settings || !Array.isArray(settings.prizes) || settings.prizes.length < 2 || settings.prizes.length > 24) {
        return NextResponse.json({ success: false, message: 'Cấu hình giải thưởng không hợp lệ (cần từ 2 đến 24 giải thưởng)' }, { status: 400 });
      }

      const updated = db.saveLuckyWheelSettings(settings);
      return NextResponse.json({
        success: true,
        message: 'Đã lưu cấu hình giải thưởng & tỉ lệ vòng quay thành công!',
        settings: updated,
      });
    }

    return NextResponse.json({ success: false, message: 'Action không hợp lệ' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ success: false, message: (error instanceof Error ? error.message : '') }, { status: 500 });
  }
}
