import { User, Wallet, Story, Chapter, UnlockedChapter, Order, AnalyticsEvent, Comment, FeedbackItem, SupportMessage, SupportConversation } from '@/shared/types';
import { createHash, randomUUID } from 'node:crypto';
import { loadDatabaseFromSqlServer } from '@/backend/lib/mssql';
import { commitSqlState, queueAnalyticsWrite, snapshotSqlState } from '@/backend/lib/sql-state-writes';
import { hasReaderLoginCredential, isKnownLegacyGoogleId } from '@/backend/auth/legacy-reader';
import { isCompletedPayment } from '@/backend/services/completed-payment';
import { DAY_MS, vietnamDay } from '@/backend/services/vietnam-calendar';
import { isOrderWaiting, orderQrSeconds } from '@/shared/admin-order-status';
import { ChapterTipEntity, LuckyWheelPrizeEntity, LuckyWheelSpinEntity, LuckyWheelSettingsEntity, DATABASE_ENTITY_REGISTRY } from '@/backend/entities';

export { DATABASE_ENTITY_REGISTRY };
export type LuckyWheelPrize = LuckyWheelPrizeEntity;
export type LuckyWheelSpinRecord = LuckyWheelSpinEntity;
export type ChapterTipRecord = ChapterTipEntity;
export type LuckyWheelSettings = LuckyWheelSettingsEntity;

export const DEFAULT_LUCKY_WHEEL_SETTINGS: LuckyWheelSettings = {
  spinCostCoins: 3,
  freeSpinDaily: true,
  prizes: [
    { id: 0, label: '+2 Điểm', sublabel: 'Thưởng xu', icon: '🎁', color: '#4F46E5', textColor: '#FFFFFF', type: 'coins', value: 2, weight: 28 },
    { id: 1, label: '+5 Điểm', sublabel: 'Mở 1 tập', icon: '💎', color: '#2563EB', textColor: '#FFFFFF', type: 'coins', value: 5, weight: 20 },
    { id: 2, label: '+4 Điểm', sublabel: 'Thưởng lớn', icon: '⭐', color: '#D97706', textColor: '#FFFFFF', type: 'coins', value: 4, weight: 8 },
    { id: 3, label: '+10 Điểm', sublabel: 'Gấp đôi vui', icon: '🔥', color: '#059669', textColor: '#FFFFFF', type: 'coins', value: 10, weight: 10 },
    { id: 4, label: 'May Mắn Lần Sau', sublabel: 'Cố lên nhé', icon: '🍀', color: '#374151', textColor: '#D1D5DB', type: 'none', value: 0, weight: 18 },
    { id: 5, label: '+3 Điểm', sublabel: 'Thưởng xu', icon: '⭐', color: '#DB2777', textColor: '#FFFFFF', type: 'coins', value: 3, weight: 11 },
    { id: 6, label: '+8 Điểm', sublabel: 'Siêu giải', icon: '🏆', color: '#EA580C', textColor: '#FFFFFF', type: 'coins', value: 8, weight: 3 },
    { id: 7, label: '+1 Điểm', sublabel: 'Thưởng nhẹ', icon: '🪙', color: '#7C3AED', textColor: '#FFFFFF', type: 'coins', value: 1, weight: 2 },
  ],
};

export interface DatabaseSchema {
  users: User[];
  wallets: Wallet[];
  stories: Story[];
  chapters: Chapter[];
  unlockedChapters: UnlockedChapter[];
  orders: Order[];
  analytics?: AnalyticsEvent[];
  checkins?: { id: string; userId: string; day: string; streak: number; reward: number }[];
  readerIdentityAliases?: { previousUserId: string; userId: string }[];
  comments?: Comment[];
  feedback?: FeedbackItem[];
  luckyWheelSettings?: LuckyWheelSettings;
  luckyWheelHistory?: LuckyWheelSpinRecord[];
  chapterTips?: ChapterTipRecord[];
  supportConversations?: SupportConversation[];
  supportMessages?: SupportMessage[];
}

const runtime = globalThis as typeof globalThis & {
  carrotReaderState?: { data: DatabaseSchema; snapshot: ReturnType<typeof snapshotSqlState>; loadedAt: number };
};

/**
 * Tải trực tiếp toàn bộ 14 bảng từ Microsoft SQL Server (CarrotStoryDB)
 */
function ensureDataFile(): DatabaseSchema {
  if (runtime.carrotReaderState && Date.now() - runtime.carrotReaderState.loadedAt < 15_000) {
    return runtime.carrotReaderState.data;
  }
  const loaded: DatabaseSchema = loadDatabaseFromSqlServer();
  runtime.carrotReaderState = { data: loaded, snapshot: snapshotSqlState(loaded), loadedAt: Date.now() };
  return loaded;
}

function saveData(data: DatabaseSchema): void {
  const current = runtime.carrotReaderState;
  if (!current || current.data !== data) throw new Error('SQL state changed before saving');
  const next = snapshotSqlState(data);
  try {
    commitSqlState(current.snapshot, next);
    current.snapshot = next;
  } catch (error) {
    delete runtime.carrotReaderState;
    throw error;
  }
}

function ensureWalletOwner(data: DatabaseSchema, userId: string): void {
  if (!data.users.some(u => u.id === userId)) {
    data.users.push({ id: userId, phone: '', pin: '', vipUntil: null, createdAt: new Date().toISOString() });
  }
}

function changeWallet(data: DatabaseSchema, userId: string, amount: number): Wallet {
  ensureWalletOwner(data, userId);
  let wallet = data.wallets.find(item => item.userId === userId);
  if (!wallet) {
    wallet = { userId, balance: 0, updatedAt: '' };
    data.wallets.push(wallet);
  }
  wallet.balance = Math.max(0, wallet.balance + amount);
  wallet.updatedAt = new Date().toISOString();
  return wallet;
}

export const db = {
  refreshState: (): void => {
    delete runtime.carrotReaderState;
    ensureDataFile();
  },
  getStories: (): Story[] => {
    const data = ensureDataFile();
    return data.stories;
  },

  getStoryById: (id: string): Story | undefined => {
    const data = ensureDataFile();
    return data.stories.find(s => s.id === id);
  },

  getStoryBySlug: (slug: string): Story | undefined => {
    const data = ensureDataFile();
    return data.stories.find(s => s.slug === slug);
  },

  getStoryByCode: (code: string): Story | undefined => {
    const data = ensureDataFile();
    const clean = code.replace('#', '').trim();
    return data.stories.find(s => s.code === clean);
  },

  getChaptersByStoryId: (storyId: string): Chapter[] => {
    const data = ensureDataFile();
    return data.chapters
      .filter(c => c.storyId === storyId)
      .sort((a, b) => a.chapterIndex - b.chapterIndex);
  },

  getChapters: (): readonly Chapter[] => ensureDataFile().chapters,

  getChapterByIndex: (storyId: string, index: number): Chapter | undefined => {
    const data = ensureDataFile();
    return data.chapters.find(c => c.storyId === storyId && c.chapterIndex === index);
  },

  getUserByPhone: (phone: string): User | undefined => {
    const data = ensureDataFile();
    return data.users.find(u => u.id === phone) || data.users.find(u => u.phone === phone);
  },

  getUserById: (id: string): User | undefined => ensureDataFile().users.find(user => user.id === id),

  getCanonicalReaderId: (id: string): string => ensureDataFile().readerIdentityAliases?.find(alias => alias.previousUserId === id)?.userId ?? id,

  getUserByIdOrPhone: (idOrPhone: string): User | undefined => {
    const data = ensureDataFile();
    return data.users.find(u => u.id === idOrPhone) || data.users.find(u => u.phone === idOrPhone);
  },

  createUser: (phone: string, pin: string, customId?: string): User => {
    const data = ensureDataFile();
    const user: User = {
      id: customId || phone || `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      phone,
      pin,
      vipUntil: null,
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    // Khởi tạo ví 0 xu
    data.wallets.push({
      userId: user.id,
      balance: 0,
      updatedAt: new Date().toISOString(),
    });
    saveData(data);
    return user;
  },

  getWallet: (userId: string): Wallet => {
    const data = ensureDataFile();
    return data.wallets.find(w => w.userId === userId) ?? { userId, balance: 0, updatedAt: new Date().toISOString() };
  },

  addCoins: (userId: string, coins: number): Wallet => {
    const data = ensureDataFile();
    const wallet = changeWallet(data, userId, coins);
    saveData(data);
    return wallet;
  },

  addVipDays: (userId: string, days: number): User | undefined => {
    const data = ensureDataFile();
    let user = data.users.find(u => u.id === userId || u.phone === userId);
    if (!user) {
      user = {
        id: userId,
        phone: userId,
        pin: '1234',
        vipUntil: null,
        createdAt: new Date().toISOString(),
      };
      data.users.push(user);
    }

    const now = new Date();
    let expireDate = now;
    if (user.vipUntil && new Date(user.vipUntil) > now) {
      expireDate = new Date(user.vipUntil);
    }
    expireDate.setDate(expireDate.getDate() + days);
    user.vipUntil = expireDate.toISOString();
    saveData(data);
    return user;
  },

  isVip: (userId: string): boolean => {
    const data = ensureDataFile();
    const user = data.users.find(u => u.id === userId || u.phone === userId);
    if (!user || !user.vipUntil) return false;
    return new Date(user.vipUntil) > new Date();
  },

  hasUnlockedChapter: (userId: string, chapterId: string): boolean => {
    const data = ensureDataFile();
    return (data.unlockedChapters || []).some(u => u.userId === userId && u.chapterId === chapterId);
  },

  hasUnlockedStory: (userId: string, storyId: string): boolean => {
    const data = ensureDataFile();
    const story = (data.stories || []).find(s => s.id === storyId || s.slug === storyId || s.code === storyId || `story-${s.slug}` === storyId);
    const validStoryIds = new Set([storyId]);
    if (story) {
      if (story.id) validStoryIds.add(story.id);
      if (story.slug) {
        validStoryIds.add(story.slug);
        validStoryIds.add(`story-${story.slug}`);
      }
      if (story.code) validStoryIds.add(story.code);
    }
    return (data.unlockedChapters || []).some(u => {
      if (u.userId !== userId) return false;
      if (validStoryIds.has(u.storyId)) return true;
      if (story && (u.chapterId?.includes(story.id) || (story.slug && u.chapterId?.includes(story.slug)))) return true;
      return false;
    });
  },

  purchaseStory: (userId: string, chapter: Chapter): { unlocked: boolean; balance: number; charged: number } => {
    const data = ensureDataFile();
    const wallet = data.wallets.find(w => w.userId === userId);
    const balance = wallet?.balance ?? 0;
    if (db.hasUnlockedStory(userId, chapter.storyId) || db.hasUnlockedChapter(userId, chapter.id) || db.isVip(userId)) {
      return { unlocked: true, balance, charged: 0 };
    }
    const price = chapter.priceCoins;
    if (!wallet || balance < price) return { unlocked: false, balance, charged: 0 };
    wallet.balance -= price;
    wallet.updatedAt = new Date().toISOString();
      data.unlockedChapters.push({
        id: `unlock-${randomUUID()}`,
        userId,
        chapterId: chapter.id,
        storyId: chapter.storyId,
        unlockedAt: new Date().toISOString(),
      });
    saveData(data);
    return { unlocked: true, balance: wallet.balance, charged: price };
  },

  createOrder: (order: Order): Order => {
    const data = ensureDataFile();
    if (order.packageType !== 'TIP_COFFEE') {
      const qrStart = Date.parse(order.createdAt) - orderQrSeconds * 1000;
      const existing = data.orders.find(candidate => candidate.userId === order.userId
        && candidate.packageType !== 'TIP_COFFEE' && candidate.amountVnd > 0
        && isOrderWaiting(candidate.status) && Date.parse(candidate.createdAt) > qrStart);
      if (existing) return existing;
    }
    ensureWalletOwner(data, order.userId);
    data.orders.push(order);
    saveData(data);
    return order;
  },

  getOrderByCode: (orderCode: string): Order | undefined => {
    const data = ensureDataFile();
    return data.orders.find(o => o.orderCode === orderCode);
  },

  markOrderProcessing: (orderCode: string): Order | undefined => {
    const data = ensureDataFile();
    const order = data.orders.find(o => o.orderCode === orderCode);
    if (order?.status === 'pending') {
      order.status = 'processing';
      saveData(data);
    }
    return order;
  },

  completeOrder: (orderCode: string, paymentEmailId?: string): Order | undefined => {
    const data = ensureDataFile();
    const order = data.orders.find(o => o.orderCode === orderCode);
    if (!order?.userId || order.status === 'completed') return order;
    const userId = order.userId;
    if (paymentEmailId && (data.orders.some(o => o.paymentEmailId === paymentEmailId)
      || !['pending', 'processing'].includes(order.status))) return undefined;
    ensureWalletOwner(data, order.userId);

    order.status = 'completed';
    order.paymentEmailId = paymentEmailId;
    order.completedAt = new Date().toISOString();

    // Thực hiện logic cộng Xu hoặc VIP
    if (order.packageType === 'VIP_39K') {
      const user = data.users.find(u => u.id === order.userId);
      if (user) {
        const now = new Date();
        let exp = now;
        if (user.vipUntil && new Date(user.vipUntil) > now) {
          exp = new Date(user.vipUntil);
        }
        exp.setDate(exp.getDate() + (order.vipDaysReceived || 30));
        user.vipUntil = exp.toISOString();
      }

      if (order.coinsReceived && order.coinsReceived > 0) {
        let wallet = data.wallets.find(w => w.userId === order.userId);
        if (!wallet) {
          wallet = { userId: order.userId, balance: order.coinsReceived, updatedAt: new Date().toISOString() };
          data.wallets.push(wallet);
        } else {
          wallet.balance += order.coinsReceived;
          wallet.updatedAt = new Date().toISOString();
        }
      }
    } else {
      let wallet = data.wallets.find(w => w.userId === order.userId);
      if (!wallet) {
        wallet = { userId: order.userId, balance: order.coinsReceived, updatedAt: new Date().toISOString() };
        data.wallets.push(wallet);
      } else {
        wallet.balance += order.coinsReceived;
        wallet.updatedAt = new Date().toISOString();
      }
    }

    // Nếu đơn hàng có tipDetails (Mời Cà Phê bằng tiền thật)
    const tip = order.tipDetails;
    const tipStoryId = tip?.storyId;
    if (tip && tipStoryId && data.stories.some(story => story.id === tipStoryId)) {
      if (!data.chapterTips) data.chapterTips = [];
      const user = data.users.find(u => u.id === order.userId);
      const uName = user?.name || user?.phone || 'Độc giả';
      const uAvatar = user?.avatar || '';

      const tipRecord: ChapterTipRecord = {
        id: `tip-vnd-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        storyId: tipStoryId,
        chapterIndex: tip.chapterIndex || 1,
        userId,
        userName: uName,
        userAvatar: uAvatar,
        amountVnd: order.amountVnd,
        amountCoins: order.coinsReceived || 0,
        message: tip.message,
        isPrivate: tip.isPrivate,
        orderCode: order.orderCode,
        createdAt: new Date().toISOString(),
      };
      data.chapterTips.unshift(tipRecord);

      // Đăng bình luận vinh danh vào tập truyện
      try {
        const commentContent = tip.isPrivate
          ? `☕ [Mời Cà Phê] Đã ủng hộ ${order.amountVnd.toLocaleString('vi-VN')}đ tiền cà phê và gửi lời nhắn riêng tư! 🔒❤️`
          : tip.message
          ? `☕ Đã mời tác giả ${order.amountVnd.toLocaleString('vi-VN')}đ ly cà phê: "${tip.message}" ❤️`
          : `☕ Đã mời tác giả ${order.amountVnd.toLocaleString('vi-VN')}đ ly cà phê ấm áp! ❤️`;

        if (!data.comments) data.comments = [];
        data.comments.unshift({
          id: `cmt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          storyId: tipStoryId,
          chapterIndex: tip.chapterIndex || 1,
          userId,
          userName: uName,
          userAvatar: uAvatar,
          content: commentContent,
          likes: 0,
          createdAt: new Date().toISOString(),
        });
      } catch {}
    }

    saveData(data);
    return order;
  },

  getAllOrders: (): Order[] => {
    const data = ensureDataFile();
    return [...data.orders].reverse();
  },

  getPaidGuestId: (idOrPhone: string): string | null => {
    const data = ensureDataFile();
    const user = data.users.find(u => u.id === idOrPhone) || data.users.find(u => u.phone === idOrPhone);
    const id = user?.id ?? idOrPhone;
    if (user?.role === 'admin' || user?.hasVerifiedContact || hasReaderLoginCredential(user?.pin) || isKnownLegacyGoogleId(id)) {
      return null;
    }
    const paid = data.orders.some(order => order.userId === id && isCompletedPayment(order));
    return paid ? id : null;
  },

  getPaidGuestFromDevice: (deviceId?: string, orderCode?: string, savedUserId?: string): string | null => {
    const data = ensureDataFile();
    const order = orderCode ? data.orders.find(item => item.orderCode === orderCode && isCompletedPayment(item)) : undefined;
    const device = deviceId ? data.analytics?.find(event => event.id === deviceId) : undefined;
    for (const hint of [order?.userId, device?.userId, savedUserId, deviceId]) {
      if (hint) {
        const guestId = db.getPaidGuestId(hint);
        if (guestId) return guestId;
      }
    }
    return null;
  },

  getAllUsersWithWallets: () => {
    const data = ensureDataFile();
    return (data.users || []).map(u => {
      const wallet = (data.wallets || []).find(w => w.userId === u.id);
      const unlockedCount = (data.unlockedChapters || []).filter(uc => uc.userId === u.id).length;
      const isVip = Boolean(u.vipUntil && new Date(u.vipUntil) > new Date());
      return {
        id: u.id,
        phone: u.phone,
        name: u.name || u.phone || u.id,
        email: u.email || '',
        role: u.role,
        hasLoginCredential: hasReaderLoginCredential(u.pin),
        hasAuthAccount: Boolean(u.hasVerifiedContact),
        isGoogle: Boolean(u.hasGoogleIdentity),
        balance: wallet?.balance || 0,
        coins: wallet?.balance || 0,
        isVip,
        vipUntil: u.vipUntil,
        unlockedCount,
        createdAt: u.createdAt,
      };
    }).reverse();
  },

  adjustCoins: (userId: string, amount: number) => {
    const data = ensureDataFile();
    const wallet = changeWallet(data, userId, amount);
    saveData(data);
    return wallet;
  },

  addStory: (story: Story): Story => {
    const data = ensureDataFile();
    data.stories.unshift(story);
    saveData(data);
    return story;
  },

  addChapter: (chapter: Chapter): Chapter => {
    const data = ensureDataFile();
    data.chapters.push(chapter);
    const story = data.stories.find(s => s.id === chapter.storyId);
    if (story) {
      story.chaptersCount += 1;
    }
    saveData(data);
    return chapter;
  },

  deleteStory: (storyId: string): void => {
    const data = ensureDataFile();
    data.stories = (data.stories || []).filter((s: Story) => s.id !== storyId);
    data.chapters = (data.chapters || []).filter((c: Chapter) => c.storyId !== storyId);
    saveData(data);
  },

  updateStory: (storyId: string, updates: Partial<Story>): Story | undefined => {
    const data = ensureDataFile();
    const story = data.stories.find(s => s.id === storyId);
    if (!story) return undefined;
    Object.assign(story, updates);
    saveData(data);
    return story;
  },

  replaceChaptersForStory: (storyId: string, newChapters: Chapter[]): void => {
    const data = ensureDataFile();
    data.chapters = (data.chapters || []).filter(c => c.storyId !== storyId);
    data.chapters.push(...newChapters);
    const story = data.stories.find(s => s.id === storyId);
    if (story) {
      story.chaptersCount = newChapters.length;
    }
    saveData(data);
  },

  setVip: (userId: string, vipUntil: string | null) => {
    const data = ensureDataFile();
    let user = data.users.find(u => u.id === userId);
    if (!user) {
      user = {
        id: userId,
        phone: userId,
        pin: '0000',
        vipUntil: vipUntil || null,
        createdAt: new Date().toISOString()
      };
      data.users.push(user);
    } else {
      user.vipUntil = vipUntil || null;
    }
    saveData(data);
    return user;
  },

  cleanupTestData: () => {
    const data = ensureDataFile();
    const testIds = new Set(data.users.filter(user => /^(audit_user_|test_truth_)/.test(user.id)
      && !data.orders.some(order => order.userId === user.id && isCompletedPayment(order))
      && !data.unlockedChapters.some(grant => grant.userId === user.id)
      && !data.wallets.some(wallet => wallet.userId === user.id && wallet.balance > 0))
      .map(user => user.id));
    const previousCount = data.orders.length;
    data.orders = data.orders.filter(order => !testIds.has(order.userId) || order.status === 'completed');
    saveData(data);
    return previousCount - data.orders.length;
  },

  recordAnalytics: (event: Omit<AnalyticsEvent, 'id' | 'createdAt'> & { id?: string }): AnalyticsEvent => {
    const data = ensureDataFile();
    if (!data.analytics) data.analytics = [];

    const deviceId = event.id || `dev-${Date.now()}`;
    const existingIndex = data.analytics.findIndex(e => e.id === deviceId);

    if (existingIndex >= 0) {
      // 1 Máy cũ: Chỉ cập nhật trang đang xem và thời gian hoạt động mới nhất, KHÔNG TĂNG SỐ LƯỢNG MÁY
      data.analytics[existingIndex] = {
        ...data.analytics[existingIndex],
        path: event.path,
        storyId: event.storyId,
        storyTitle: event.storyTitle,
        createdAt: new Date().toISOString(),
      };
      queueAnalyticsWrite(data.analytics[existingIndex]);
      return data.analytics[existingIndex];
    }

    // Máy mới lần đầu truy cập
    const newEvent: AnalyticsEvent = {
      ...event,
      id: deviceId,
      createdAt: new Date().toISOString(),
    };
    data.analytics.unshift(newEvent);
    if (data.analytics.length > 5000) {
      data.analytics = data.analytics.slice(0, 5000);
    }
    queueAnalyticsWrite(newEvent);
    return newEvent;
  },

  getAnalyticsSummary: () => {
    const data = ensureDataFile();
    const events = data.analytics || [];
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const todayEvents = events.filter(e => e.createdAt && e.createdAt.startsWith(todayStr));
    const totalViews = events.length;
    const todayViews = todayEvents.length;

    const sources: Record<string, number> = {};
    events.forEach(e => {
      const src = e.referrer || 'direct';
      sources[src] = (sources[src] || 0) + 1;
    });

    const devices: Record<string, number> = {};
    events.forEach(e => {
      const dev = e.device || 'Khác';
      devices[dev] = (devices[dev] || 0) + 1;
    });

    const storyViews: Record<string, { title: string; count: number }> = {};
    events.filter(e => e.storyId).forEach(e => {
      const sId = e.storyId!;
      const title = e.storyTitle || sId;
      if (!storyViews[sId]) {
        storyViews[sId] = { title, count: 0 };
      }
      storyViews[sId].count += 1;
    });

    return {
      totalViews,
      todayViews,
      sources,
      devices,
      topStories: Object.values(storyViews).sort((a, b) => b.count - a.count).slice(0, 5),
      recentEvents: events.slice(0, 30),
    };
  },

  incrementStoryViews: (storyId: string) => {
    const data = ensureDataFile();
    const story = data.stories.find(s => s.id === storyId);
    if (story) {
      story.views = (story.views || 0) + 1;
      saveData(data);
      return story.views;
    }
    return 0;
  },

  getComments: (storyId: string, chapterIndex?: number): Comment[] => {
    const data = ensureDataFile();
    let comments = data.comments || [];
    comments = comments.filter(c => c.storyId === storyId);
    if (chapterIndex !== undefined) {
      comments = comments.filter(c => c.chapterIndex === chapterIndex);
    }
    return comments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  addComment: (comment: Omit<Comment, 'id' | 'createdAt' | 'likes' | 'likedBy'>): Comment => {
    const data = ensureDataFile();
    if (!data.comments) data.comments = [];
    const newComment: Comment = {
      ...comment,
      id: `cmt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      likes: 0,
      likedBy: [],
      createdAt: new Date().toISOString(),
    };
    data.comments.unshift(newComment);
    saveData(data);
    return newComment;
  },

  likeComment: (commentId: string, userId: string): { likes: number; liked: boolean } => {
    const data = ensureDataFile();
    const comment = (data.comments || []).find(c => c.id === commentId);
    if (!comment) return { likes: 0, liked: false };
    if (!comment.likedBy) comment.likedBy = [];

    const idx = comment.likedBy.indexOf(userId);
    let liked = false;
    if (idx >= 0) {
      comment.likedBy.splice(idx, 1);
      comment.likes = Math.max(0, (comment.likes || 1) - 1);
      liked = false;
    } else {
      comment.likedBy.push(userId);
      comment.likes = (comment.likes || 0) + 1;
      liked = true;
    }
    saveData(data);
    return { likes: comment.likes, liked };
  },

  deleteComment: (commentId: string): boolean => {
    const data = ensureDataFile();
    const prevLen = (data.comments || []).length;
    data.comments = (data.comments || []).filter(c => c.id !== commentId);
    saveData(data);
    return data.comments.length < prevLen;
  },

  getAllFeedback: (): FeedbackItem[] => {
    const data = ensureDataFile();
    return [...(data.feedback || [])].reverse();
  },

  addFeedback: (item: Omit<FeedbackItem, 'id' | 'createdAt' | 'status'>): FeedbackItem => {
    const data = ensureDataFile();
    if (!data.feedback) data.feedback = [];
    const newFeedback: FeedbackItem = {
      ...item,
      id: `fb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    data.feedback.unshift(newFeedback);
    if (data.feedback.length > 1000) {
      data.feedback = data.feedback.slice(0, 1000);
    }
    saveData(data);
    return newFeedback;
  },

  updateFeedbackStatus: (id: string, status: 'new' | 'reviewed'): boolean => {
    const data = ensureDataFile();
    const item = (data.feedback || []).find(f => f.id === id);
    if (!item) return false;
    item.status = status;
    saveData(data);
    return true;
  },

  deleteFeedback: (id: string): boolean => {
    const data = ensureDataFile();
    const prevLen = (data.feedback || []).length;
    data.feedback = (data.feedback || []).filter(f => f.id !== id);
    saveData(data);
    return data.feedback.length < prevLen;
  },

  getLuckyWheelSettings: (): LuckyWheelSettings => {
    const data = ensureDataFile();
    if (!data.luckyWheelSettings || !data.luckyWheelSettings.prizes?.length) {
      return DEFAULT_LUCKY_WHEEL_SETTINGS;
    }
    return data.luckyWheelSettings;
  },

  saveLuckyWheelSettings: (settings: Partial<LuckyWheelSettings>): LuckyWheelSettings => {
    const data = ensureDataFile();
    const current = data.luckyWheelSettings || DEFAULT_LUCKY_WHEEL_SETTINGS;
    data.luckyWheelSettings = {
      spinCostCoins: typeof settings.spinCostCoins === 'number' ? settings.spinCostCoins : current.spinCostCoins,
      freeSpinDaily: typeof settings.freeSpinDaily === 'boolean' ? settings.freeSpinDaily : current.freeSpinDaily,
      prizes: Array.isArray(settings.prizes) && settings.prizes.length >= 2 ? settings.prizes : current.prizes,
    };
    saveData(data);
    return data.luckyWheelSettings;
  },

  getLuckyWheelHistory: (): LuckyWheelSpinRecord[] => {
    const data = ensureDataFile();
    return data.luckyWheelHistory || [];
  },

  getCheckin: (userId: string, day: string) => ensureDataFile().checkins?.find(item => item.userId === userId && item.day === day),

  recordCheckin: (userId: string, day: string, streak: number, reward: number): number | undefined => {
    const data = ensureDataFile();
    const checkins = data.checkins ??= [];
    if (checkins.some(item => item.userId === userId && item.day === day)) return undefined;
    const wallet = changeWallet(data, userId, reward);
    checkins.push({ id: randomUUID(), userId, day, streak, reward });
    saveData(data);
    return wallet.balance;
  },

  recordLuckyWheelSpin: (record: LuckyWheelSpinRecord) => {
    const data = ensureDataFile();
    const spins = data.luckyWheelHistory ??= [];
    const balance = data.wallets.find(item => item.userId === record.userId)?.balance ?? 0;
    if (balance < record.costCoins) return { status: 'insufficient' as const, balance };
    const today = vietnamDay(Date.parse(record.createdAt));
    if (record.spinType === 'free' && spins.some(item => item.userId === record.userId && item.spinType === 'free'
      && vietnamDay(Date.parse(item.createdAt)) === today)) {
      return { status: 'used' as const, balance };
    }
    const delta = (record.prizeType === 'coins' ? record.prizeValue : 0) - record.costCoins;
    const wallet = changeWallet(data, record.userId, delta);
    const user = data.users.find(item => item.id === record.userId)!;
    if (record.prizeType === 'vip') {
      const base = Math.max(Date.now(), Date.parse(user.vipUntil || '') || 0);
      user.vipUntil = new Date(base + record.prizeValue * DAY_MS).toISOString();
    }
    spins.unshift(record);
    saveData(data);
    return { status: 'ok' as const, balance: wallet.balance, vipUntil: user.vipUntil };
  },

  getChapterTips: (storyId?: string, chapterIndex?: number): ChapterTipRecord[] => {
    const data = ensureDataFile();
    let tips = data.chapterTips || [];
    if (storyId) {
      tips = tips.filter(t => t.storyId === storyId);
    }
    if (chapterIndex !== undefined) {
      tips = tips.filter(t => t.chapterIndex === chapterIndex);
    }
    return tips;
  },

  recordChapterTip: (record: ChapterTipRecord, cost = 0): { record: ChapterTipRecord; balance: number } | undefined => {
    const data = ensureDataFile();
    const current = data.wallets.find(wallet => wallet.userId === record.userId)?.balance ?? 0;
    if (current < cost) return undefined;
    const balance = changeWallet(data, record.userId, -cost).balance;
    if (!data.chapterTips) {
      data.chapterTips = [];
    }
    data.chapterTips.unshift(record);
    saveData(data);
    return { record, balance };
  },

  // === LIVE CHAT 1-1 HỖ TRỢ ĐỘC GIẢ ===
  getAllConversations: (): SupportConversation[] => {
    const data = ensureDataFile();
    return (data.supportConversations || []).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  },

  getConversationById: (convId: string): SupportConversation | undefined => {
    const data = ensureDataFile();
    return (data.supportConversations || []).find(c => c.id === convId);
  },

  getConversationByUserId: (userId: string): SupportConversation | undefined => {
    const data = ensureDataFile();
    return (data.supportConversations || []).find(c => c.userId === userId);
  },

  getMessagesByConversationId: (convId: string): SupportMessage[] => {
    const data = ensureDataFile();
    return (data.supportMessages || [])
      .filter(m => m.conversationId === convId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  },

  addSupportMessage: (
    actor: { sender: 'admin'; conversationId: string } | { sender: 'user'; userId: string; userName: string },
    content: string,
    imageUrl?: string
  ) => {
    const data = ensureDataFile();
    if (!data.supportMessages) data.supportMessages = [];
    if (!data.supportConversations) data.supportConversations = [];
    const { sender } = actor;
    const now = new Date().toISOString();
    let conv = actor.sender === 'admin'
      ? data.supportConversations.find(c => c.id === actor.conversationId)
      : data.supportConversations.find(c => c.userId === actor.userId);
    if (!conv) {
      if (actor.sender === 'admin') return undefined;
      conv = {
        id: `conv-${createHash('sha256').update(actor.userId).digest('hex')}`,
        userId: actor.userId, userName: actor.userName, userContact: '',
        lastMessage: '', lastSender: sender, unreadAdmin: 0, unreadUser: 0, updatedAt: now,
      };
      data.supportConversations.push(conv);
    }

    const msg: SupportMessage = {
      id: `msg-${randomUUID()}`,
      conversationId: conv.id,
      sender,
      content,
      imageUrl: imageUrl || '',
      createdAt: now,
    };
    data.supportMessages.push(msg);

    conv.lastMessage = content || '[Đã gửi một hình ảnh]';
    conv.lastSender = sender;
    conv.updatedAt = now;
    if (sender === 'user') conv.unreadAdmin += 1;
    else conv.unreadUser += 1;

    saveData(data);
    return { message: msg, conversation: conv };
  },

  deleteConversation: (convId: string): boolean => {
    const data = ensureDataFile();
    if (!data.supportConversations?.some(c => c.id === convId)) return false;
    data.supportConversations = data.supportConversations.filter(c => c.id !== convId);
    data.supportMessages = (data.supportMessages || []).filter(message => message.conversationId !== convId);
    saveData(data);
    return true;
  },

  markConversationRead: (convId: string, reader: 'admin' | 'user') => {
    const data = ensureDataFile();
    if (!data.supportConversations) return;
    const conv = data.supportConversations.find(c => c.id === convId);
    if (conv) {
      if (reader === 'admin') {
        conv.unreadAdmin = 0;
      } else {
        conv.unreadUser = 0;
      }
      saveData(data);
    }
  }
};
