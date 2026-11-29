import { EntitySchema } from './base.entity';

/**
 * Bảng 9: dbo.LuckyWheelSpins - Thực thể Lịch Sử Quay Thưởng Vòng Quay May Mắn
 */
export interface LuckyWheelPrizeEntity {
  id: number;
  label: string;
  sublabel: string;
  icon: string;
  color: string;
  textColor: string;
  type: 'coins' | 'vip' | 'none';
  value: number;
  weight: number;
}

export interface LuckyWheelSettingsEntity {
  spinCostCoins: number;
  freeSpinDaily: boolean;
  prizes: LuckyWheelPrizeEntity[];
}

export interface LuckyWheelSpinEntity {
  id: string;
  userId: string;
  userName?: string;
  userPhone?: string;
  userEmail?: string;
  userAvatar?: string;
  spinType: 'free' | 'coins';
  costCoins: number;
  prizeId: number;
  prizeLabel: string;
  prizeSublabel?: string;
  prizeIcon: string;
  prizeType: 'coins' | 'vip' | 'none';
  prizeValue: number;
  createdAt: string;
}

export const LuckyWheelSpinEntitySchema: EntitySchema<LuckyWheelSpinEntity> = {
  tableName: 'LuckyWheelSpins',
  domain: 'payment',
  description: 'Lịch sử các lượt quay vòng quay may mắn và phần thưởng Điểm/VIP đã trao',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true },
    userId: {
      name: 'UserId',
      sqlType: 'NVARCHAR(100)',
      references: { table: 'Users', column: 'Id', onDelete: 'SET NULL' },
    },
    userName: { name: 'UserName', sqlType: 'NVARCHAR(255)', nullable: true },
    userPhone: { name: 'UserPhone', sqlType: 'NVARCHAR(50)', nullable: true },
    userEmail: { name: 'UserEmail', sqlType: 'NVARCHAR(255)', nullable: true },
    userAvatar: { name: 'UserAvatar', sqlType: 'NVARCHAR(MAX)', nullable: true },
    spinType: { name: 'SpinType', sqlType: 'NVARCHAR(50)', defaultValue: 'free' },
    costCoins: { name: 'CostCoins', sqlType: 'INT', defaultValue: 0 },
    prizeId: { name: 'PrizeId', sqlType: 'INT' },
    prizeLabel: { name: 'PrizeLabel', sqlType: 'NVARCHAR(100)' },
    prizeSublabel: { name: 'PrizeSublabel', sqlType: 'NVARCHAR(255)', nullable: true },
    prizeIcon: { name: 'PrizeIcon', sqlType: 'NVARCHAR(50)' },
    prizeType: { name: 'PrizeType', sqlType: 'NVARCHAR(50)' },
    prizeValue: { name: 'PrizeValue', sqlType: 'INT', defaultValue: 0 },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()' },
  },
};
