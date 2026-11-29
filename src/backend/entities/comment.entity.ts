import { EntitySchema } from './base.entity';

/**
 * Bảng 10: dbo.Comments - Thực thể Bình Luận của Độc Giả theo Tập Truyện
 */
export interface CommentEntity {
  id: string;
  storyId: string;
  chapterIndex: number;
  userId: string;
  userName: string;
  userAvatar?: string;
  content: string;
  likes: number;
  likedBy?: string[];
  createdAt: string;
}

export const CommentEntitySchema: EntitySchema<CommentEntity> = {
  tableName: 'Comments',
  domain: 'engagement_crm',
  description: 'Bình luận và lượt thả tim của độc giả dưới từng tập truyện',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    storyId: {
      name: 'StoryId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Stories', column: 'Id', onDelete: 'CASCADE' },
    },
    chapterIndex: { name: 'ChapterIndex', sqlType: 'INT', defaultValue: 1 },
    userId: { name: 'UserId', sqlType: 'NVARCHAR(100)' },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)' },
    userAvatar: { name: 'UserAvatar', sqlType: 'NVARCHAR(MAX)', nullable: true },
    content: { name: 'Content', sqlType: 'NVARCHAR(MAX)' },
    likes: { name: 'Likes', sqlType: 'INT', defaultValue: 0 },
    likedBy: { name: 'LikedByJson', sqlType: 'NVARCHAR(MAX)', nullable: true },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
