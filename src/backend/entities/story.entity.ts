import { EntitySchema } from './base.entity';

/**
 * Bảng 3: dbo.Stories - Thực thể Bộ Truyện Tranh
 */
export type StoryStatus = 'ongoing' | 'completed' | 'upcoming';

export interface StoryEntity {
  id: string;
  code: string;
  title: string;
  slug: string;
  coverImage: string;
  genre: string;
  summary: string;
  views: number;
  status: StoryStatus;
  chaptersCount: number;
  createdAt: string;
}

export const StoryEntitySchema: EntitySchema<StoryEntity> = {
  tableName: 'Stories',
  domain: 'content',
  description: 'Danh mục 20 bộ truyện tranh AI, mã tìm kiếm TikTok và thống kê lượt xem',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true, description: 'Khóa chính bộ truyện' },
    code: { name: 'Code', sqlType: 'NVARCHAR(50)', nullable: true, description: 'Mã số tìm nhanh TikTok (#44, #101...)' },
    title: { name: 'Title', sqlType: 'NVARCHAR(255)', description: 'Tên bộ truyện' },
    slug: { name: 'Slug', sqlType: 'NVARCHAR(255)', unique: true, description: 'Đường dẫn URL thân thiện SEO' },
    coverImage: { name: 'CoverImage', sqlType: 'NVARCHAR(MAX)', nullable: true, description: 'Ảnh bìa truyện (Cloudflare CDN WebP)' },
    genre: { name: 'Genre', sqlType: 'NVARCHAR(100)', nullable: true, description: 'Thể loại truyện' },
    summary: { name: 'Summary', sqlType: 'NVARCHAR(MAX)', nullable: true, description: 'Tóm tắt cốt truyện' },
    views: { name: 'Views', sqlType: 'INT', defaultValue: 0, description: 'Tổng lượt đọc' },
    status: { name: 'Status', sqlType: 'NVARCHAR(50)', defaultValue: 'ongoing', description: 'Trạng thái: ongoing | completed | upcoming' },
    chaptersCount: { name: 'ChaptersCount', sqlType: 'INT', defaultValue: 0, description: 'Tổng số tập hiện có' },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
