import { EntitySchema } from './base.entity';

/**
 * Bảng 4: dbo.Chapters - Thực thể Tập Truyện (Quan hệ N-1 với Stories)
 * Bảng 5: dbo.ChapterImages - Thực thể từng trang ảnh WebP của Tập Truyện (Quan hệ N-1 với Chapters)
 */
export interface ChapterEntity {
  id: string;
  storyId: string;
  chapterIndex: number;
  title: string;
  content: string;
  images?: string[];
  priceCoins: number;
  createdAt: string;
}

export interface ChapterImageEntity {
  id: string;
  chapterId: string;
  storyId: string;
  slideOrder: number;
  imageUrl: string;
}

export const ChapterEntitySchema: EntitySchema<ChapterEntity> = {
  tableName: 'Chapters',
  domain: 'content',
  description: 'Danh sách các tập của từng bộ truyện và cấu hình giá mở khóa (0 xu / 10 xu)',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    storyId: {
      name: 'StoryId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Stories', column: 'Id', onDelete: 'CASCADE' },
      description: 'Khóa ngoại trỏ về bộ truyện (Stories.Id)',
    },
    chapterIndex: { name: 'ChapterIndex', sqlType: 'INT', description: 'Số thứ tự tập (1, 2, 3...)' },
    title: { name: 'Title', sqlType: 'NVARCHAR(255)', nullable: true },
    content: { name: 'Content', sqlType: 'NVARCHAR(MAX)', nullable: true },
    images: { name: 'ImagesJson', sqlType: 'NVARCHAR(MAX)', nullable: true, description: 'Mảng JSON URL ảnh CDN' },
    priceCoins: { name: 'PriceCoins', sqlType: 'INT', defaultValue: 0, description: 'Giá điểm mở tập (0 = Miễn phí)' },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};

export const ChapterImageEntitySchema: EntitySchema<ChapterImageEntity> = {
  tableName: 'ChapterImages',
  domain: 'content',
  description: 'Bảng chuẩn hóa từng trang ảnh truyện (4.599 trang WebP) theo thứ tự slide của mỗi tập',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(150)', primaryKey: true },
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
    slideOrder: { name: 'SlideOrder', sqlType: 'INT', description: 'Thứ tự trang ảnh trong tập (1, 2, 3...)' },
    imageUrl: { name: 'ImageUrl', sqlType: 'NVARCHAR(MAX)', description: 'Đường dẫn ảnh WebP trên Cloudflare CDN' },
  },
};
