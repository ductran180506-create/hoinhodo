/**
 * Tập hợp toàn bộ 14 Database Entities chuẩn hóa của hệ thống Hồi Đó Nhớ.
 * Chia theo 4 phân hệ nghiệp vụ (Domain-Driven Design):
 *  1. Identity & Wallet   : UserEntity, WalletEntity
 *  2. Content & Catalog   : StoryEntity, ChapterEntity, ChapterImageEntity, UnlockedChapterEntity
 *  3. Payment & Rewards   : OrderEntity, ChapterTipEntity, LuckyWheelSpinEntity
 *  4. Engagement & CRM    : CommentEntity, FeedbackEntity, SupportConversationEntity, SupportMessageEntity, AnalyticsEventEntity
 */

export * from './base.entity';
export * from './user.entity';
export * from './wallet.entity';
export * from './story.entity';
export * from './chapter.entity';
export * from './unlocked-chapter.entity';
export * from './order.entity';
export * from './chapter-tip.entity';
export * from './lucky-wheel.entity';
export * from './comment.entity';
export * from './feedback.entity';
export * from './support-chat.entity';
export * from './analytics-event.entity';

import { UserEntitySchema } from './user.entity';
import { WalletEntitySchema } from './wallet.entity';
import { StoryEntitySchema } from './story.entity';
import { ChapterEntitySchema, ChapterImageEntitySchema } from './chapter.entity';
import { UnlockedChapterEntitySchema } from './unlocked-chapter.entity';
import { OrderEntitySchema } from './order.entity';
import { ChapterTipEntitySchema } from './chapter-tip.entity';
import { LuckyWheelSpinEntitySchema } from './lucky-wheel.entity';
import { CommentEntitySchema } from './comment.entity';
import { FeedbackEntitySchema } from './feedback.entity';
import { SupportConversationEntitySchema, SupportMessageEntitySchema } from './support-chat.entity';
import { AnalyticsEventEntitySchema } from './analytics-event.entity';

export const DATABASE_ENTITY_REGISTRY = {
  Users: UserEntitySchema,
  Wallets: WalletEntitySchema,
  Stories: StoryEntitySchema,
  Chapters: ChapterEntitySchema,
  ChapterImages: ChapterImageEntitySchema,
  UnlockedChapters: UnlockedChapterEntitySchema,
  Orders: OrderEntitySchema,
  ChapterTips: ChapterTipEntitySchema,
  LuckyWheelSpins: LuckyWheelSpinEntitySchema,
  Comments: CommentEntitySchema,
  Feedbacks: FeedbackEntitySchema,
  SupportConversations: SupportConversationEntitySchema,
  SupportMessages: SupportMessageEntitySchema,
  AnalyticsEvents: AnalyticsEventEntitySchema,
} as const;
