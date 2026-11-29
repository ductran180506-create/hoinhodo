import { EntitySchema } from './base.entity';

/**
 * Bảng 2: dbo.Wallets - Thực thể Ví Điểm (Quan hệ 1-1 với Users)
 * Tách riêng khỏi bảng Users để cô lập giao dịch cộng/trừ điểm, tránh race-condition.
 */
export interface WalletEntity {
  userId: string;
  balance: number;
  updatedAt: string;
}

export const WalletEntitySchema: EntitySchema<WalletEntity> = {
  tableName: 'Wallets',
  domain: 'identity_wallet',
  description: 'Ví lưu trữ số dư Điểm (Xu) hiện có của từng độc giả (1-1 với Users)',
  primaryKey: 'userId',
  columns: {
    userId: {
      name: 'UserId',
      sqlType: 'NVARCHAR(100)',
      primaryKey: true,
      references: { table: 'Users', column: 'Id', onDelete: 'CASCADE' },
      description: 'Mã độc giả sở hữu ví',
    },
    balance: { name: 'Balance', sqlType: 'INT', defaultValue: 0, description: 'Số dư Điểm hiện tại' },
    updatedAt: { name: 'UpdatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()', description: 'Lần biến động số dư gần nhất' },
  },
};
