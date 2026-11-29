import { EntitySchema } from './base.entity';

/**
 * Bảng 6: dbo.UnlockedChapters - Thực thể Quyền Mở Khóa Tập Truyện (Bảng trung gian N-N giữa Users và Chapters)
 * Đảm bảo quy tắc: Độc giả đã mở khóa tập nào thì vĩnh viễn không bao giờ bị khóa lại.
 */
export interface UnlockedChapterEntity {
  id: string;
  userId: string;
  chapterId: string;
  storyId: string;
  unlockedAt: string;
}

export const UnlockedChapterEntitySchema: EntitySchema<UnlockedChapterEntity> = {
  tableName: 'UnlockedChapters',
  domain: 'content',
  description: 'Lịch sử các tập truyện độc giả đã mua/mở khóa vĩnh viễn',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(150)', primaryKey: true },
    userId: {
      name: 'UserId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Users', column: 'Id', onDelete: 'CASCADE' },
    },
    chapterId: {
      name: 'ChapterId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Chapters', column: 'Id', onDelete: 'CASCADE' },
    },
    storyId: {
      name: 'StoryId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Stories', column: 'Id', onDelete: 'NO ACTION' },
    },
    unlockedAt: { name: 'UnlockedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
