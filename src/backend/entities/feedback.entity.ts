import { EntitySchema } from './base.entity';

/**
 * Bảng 11: dbo.Feedbacks - Thực thể Góp Ý / Báo Lỗi từ Độc Giả
 */
export type FeedbackType = 'content' | 'bug' | 'payment' | 'other';
export type FeedbackStatus = 'new' | 'reviewed';

export interface FeedbackEntity {
  id: string;
  type: FeedbackType;
  content: string;
  contact?: string;
  imageUrl?: string;
  userId?: string;
  userName?: string;
  status: FeedbackStatus;
  createdAt: string;
}

export const FeedbackEntitySchema: EntitySchema<FeedbackEntity> = {
  tableName: 'Feedbacks',
  domain: 'engagement_crm',
  description: 'Phiếu báo lỗi, khiếu nại thanh toán hoặc góp ý nội dung từ độc giả',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    type: { name: 'Type', sqlType: 'NVARCHAR(50)', defaultValue: 'other' },
    content: { name: 'Content', sqlType: 'NVARCHAR(MAX)' },
    contact: { name: 'Contact', sqlType: 'NVARCHAR(255)', nullable: true },
    imageUrl: { name: 'ImageUrl', sqlType: 'NVARCHAR(MAX)', nullable: true },
    userId: { name: 'UserId', sqlType: 'NVARCHAR(100)', nullable: true },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)', nullable: true },
    status: { name: 'Status', sqlType: 'NVARCHAR(50)', defaultValue: 'new' },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
