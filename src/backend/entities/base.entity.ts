/**
 * Metadata cấu trúc Bảng & Cột (Entity Schema Definition) cho tầng Backend.
 * Giúp chuẩn hóa kiểu dữ liệu giữa TypeScript, JSON Store và Microsoft SQL Server (T-SQL).
 */

export type SqlColumnType =
  | 'VARCHAR(64)'
  | 'NVARCHAR(50)'
  | 'NVARCHAR(100)'
  | 'NVARCHAR(150)'
  | 'NVARCHAR(255)'
  | 'NVARCHAR(MAX)'
  | 'INT'
  | 'BIT'
  | 'DATETIME2';

export interface ColumnDefinition {
  name: string;
  sqlType: SqlColumnType;
  primaryKey?: boolean;
  nullable?: boolean;
  unique?: boolean;
  defaultValue?: string | number | boolean;
  references?: {
    table: string;
    column: string;
    onDelete?: 'CASCADE' | 'SET NULL' | 'NO ACTION';
  };
  description?: string;
}

export interface EntitySchema<T = unknown> {
  tableName: string;
  domain: 'identity_wallet' | 'content' | 'payment' | 'engagement_crm';
  description: string;
  primaryKey: keyof T & string;
  columns: Record<keyof T & string, ColumnDefinition>;
}
