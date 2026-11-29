import { EntitySchema } from './base.entity';

/**
 * Bảng 7: dbo.Orders - Đơn nạp tiền và chuyển khoản Sacombank
 */
export type OrderPackageType = 'COIN_10K' | 'COIN_20K' | 'COIN_50K' | 'VIP_39K' | 'TIP_COFFEE';
export type OrderStatus = 'pending' | 'processing' | 'completed' | 'cancelled' | 'expired';

export interface OrderTipDetails {
  storyId?: string;
  chapterIndex?: number;
  message?: string;
  isPrivate?: boolean;
}

export interface OrderEntity {
  id: string;
  orderCode: string;
  userId: string;
  packageType: OrderPackageType;
  amountVnd: number;
  coinsReceived: number;
  vipDaysReceived: number;
  status: OrderStatus;
  paymentEmailId?: string;
  tipDetails?: OrderTipDetails;
  createdAt: string;
  completedAt?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  bankDescription?: string;
}

export const OrderEntitySchema: EntitySchema<OrderEntity> = {
  tableName: 'Orders',
  domain: 'payment',
  description: 'Sổ nhật ký giao dịch chuyển khoản ngân hàng, mua gói Điểm và kích hoạt VIP 39k',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    orderCode: { name: 'OrderCode', sqlType: 'NVARCHAR(100)', unique: true, description: 'Mã nội dung chuyển khoản (CR..., VIP...)' },
    userId: {
      name: 'UserId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Users', column: 'Id', onDelete: 'SET NULL' },
      description: 'Khóa ngoại trỏ tới độc giả nạp tiền',
    },
    packageType: { name: 'PackageType', sqlType: 'NVARCHAR(50)', description: 'COIN_10K | COIN_20K | COIN_50K | VIP_39K | TIP_COFFEE' },
    amountVnd: { name: 'AmountVnd', sqlType: 'INT', defaultValue: 0, description: 'Số tiền VND thực nhận' },
    coinsReceived: { name: 'CoinsReceived', sqlType: 'INT', defaultValue: 0, description: 'Số điểm cộng vào ví' },
    vipDaysReceived: { name: 'VipDaysReceived', sqlType: 'INT', defaultValue: 0, description: 'Số ngày VIP được cấp (30 ngày cho gói 39k)' },
    status: { name: 'Status', sqlType: 'NVARCHAR(50)', defaultValue: 'completed' },
    paymentEmailId: { name: 'PaymentEmailId', sqlType: 'VARCHAR(64)', nullable: true, description: 'Mã email đã dùng để đối soát đơn' },
    tipDetails: { name: 'TipDetailsJson', sqlType: 'NVARCHAR(MAX)', nullable: true },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
    completedAt: { name: 'CompletedAt', sqlType: 'DATETIME2', nullable: true },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)', nullable: true },
    userEmail: { name: 'UserEmail', sqlType: 'NVARCHAR(255)', nullable: true },
    userPhone: { name: 'UserPhone', sqlType: 'NVARCHAR(50)', nullable: true },
    bankDescription: { name: 'BankDescription', sqlType: 'NVARCHAR(MAX)', nullable: true, description: 'Nội dung sao kê gốc từ ngân hàng' },
  },
};
