import { EntitySchema } from './base.entity';

/**
 * Bảng 12: dbo.SupportConversations - Thực thể Hội Thoại Hỗ Trợ Trực Tuyến (Live Chat CRM)
 * Bảng 13: dbo.SupportMessages - Thực thể Tin Nhắn trong Hội Thoại Hỗ Trợ (Quan hệ N-1 với SupportConversations)
 */
export interface SupportConversationEntity {
  id: string;
  userId: string;
  userName: string;
  userContact?: string;
  lastMessage: string;
  lastSender: 'user' | 'admin';
  unreadAdmin: number;
  unreadUser: number;
  updatedAt: string;
}

export interface SupportMessageEntity {
  id: string;
  conversationId: string;
  sender: 'user' | 'admin';
  content: string;
  imageUrl?: string;
  createdAt: string;
}

export const SupportConversationEntitySchema: EntitySchema<SupportConversationEntity> = {
  tableName: 'SupportConversations',
  domain: 'engagement_crm',
  description: 'Phiên chat hỗ trợ trực tuyến giữa độc giả và Admin',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    userId: { name: 'UserId', sqlType: 'NVARCHAR(100)' },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)' },
    userContact: { name: 'UserContact', sqlType: 'NVARCHAR(255)', nullable: true },
    lastMessage: { name: 'LastMessage', sqlType: 'NVARCHAR(MAX)' },
    lastSender: { name: 'LastSender', sqlType: 'NVARCHAR(50)' },
    unreadAdmin: { name: 'UnreadAdmin', sqlType: 'INT', defaultValue: 0 },
    unreadUser: { name: 'UnreadUser', sqlType: 'INT', defaultValue: 0 },
    updatedAt: { name: 'UpdatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};

export const SupportMessageEntitySchema: EntitySchema<SupportMessageEntity> = {
  tableName: 'SupportMessages',
  domain: 'engagement_crm',
  description: 'Chi tiết từng tin nhắn trong phiên chat hỗ trợ (Khóa ngoại trỏ về SupportConversations)',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    conversationId: {
      name: 'ConversationId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'SupportConversations', column: 'Id', onDelete: 'CASCADE' },
    },
    sender: { name: 'Sender', sqlType: 'NVARCHAR(50)' },
    content: { name: 'Content', sqlType: 'NVARCHAR(MAX)' },
    imageUrl: { name: 'ImageUrl', sqlType: 'NVARCHAR(MAX)', nullable: true },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
