import { EntitySchema } from './base.entity';

/**
 * Bảng 14: dbo.AnalyticsEvents - Thực thể Thống Kê Truy Cập & Nguồn Traffic (TikTok, Facebook, Google...)
 */
export interface AnalyticsEventEntity {
  id: string;
  path: string;
  storyId?: string;
  storyTitle?: string;
  referrer: string;
  device: string;
  userId?: string;
  createdAt: string;
}

export const AnalyticsEventEntitySchema: EntitySchema<AnalyticsEventEntity> = {
  tableName: 'AnalyticsEvents',
  domain: 'engagement_crm',
  description: 'Nhật ký lượt truy cập, thiết bị và nguồn giới thiệu (TikTok/Facebook/Direct)',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    path: { name: 'Path', sqlType: 'NVARCHAR(255)' },
    storyId: { name: 'StoryId', sqlType: 'NVARCHAR(100)', nullable: true },
    storyTitle: { name: 'StoryTitle', sqlType: 'NVARCHAR(255)', nullable: true },
    referrer: { name: 'Referrer', sqlType: 'NVARCHAR(255)' },
    device: { name: 'Device', sqlType: 'NVARCHAR(100)' },
    userId: { name: 'UserId', sqlType: 'NVARCHAR(100)', nullable: true },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
