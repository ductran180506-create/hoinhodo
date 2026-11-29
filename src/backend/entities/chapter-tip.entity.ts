import { EntitySchema } from './base.entity';

/**
 * Bảng 8: dbo.ChapterTips - Thực thể Ủng Hộ (Tip Cà Phê) cho Tác Giả tại từng Tập Truyện
 */
export interface ChapterTipEntity {
  id: string;
  storyId: string;
  chapterIndex: number;
  userId: string;
  userName: string;
  userAvatar?: string;
  amountCoins?: number;
  amountVnd?: number;
  message?: string;
  isPrivate?: boolean;
  orderCode?: string;
  createdAt: string;
}

export const ChapterTipEntitySchema: EntitySchema<ChapterTipEntity> = {
  tableName: 'ChapterTips',
  domain: 'payment',
  description: 'Lịch sử độc giả donate / tip cà phê cho từng tập truyện',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    storyId: {
      name: 'StoryId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Stories', column: 'Id', onDelete: 'CASCADE' },
    },
    chapterIndex: { name: 'ChapterIndex', sqlType: 'INT' },
    userId: {
      name: 'UserId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Users', column: 'Id', onDelete: 'SET NULL' },
    },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)' },
    userAvatar: { name: 'UserAvatar', sqlType: 'NVARCHAR(MAX)', nullable: true },
    amountCoins: { name: 'AmountCoins', sqlType: 'INT', nullable: true, defaultValue: 0 },
    amountVnd: { name: 'AmountVnd', sqlType: 'INT', nullable: true, defaultValue: 0 },
    message: { name: 'Message', sqlType: 'NVARCHAR(MAX)', nullable: true },
    isPrivate: { name: 'IsPrivate', sqlType: 'BIT', defaultValue: false },
    orderCode: { name: 'OrderCode', sqlType: 'NVARCHAR(100)', nullable: true },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
