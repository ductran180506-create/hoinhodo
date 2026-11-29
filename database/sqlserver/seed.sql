-- =========================================================================================
-- SEED DATA - HỒI ĐÓ NHỚ (CarrotStoryDB)
-- Quản trị viên & Dữ liệu mẫu khởi tạo cho Microsoft SQL Server
-- =========================================================================================

USE [CarrotStoryDB];
GO

SET NOCOUNT ON;
GO

-- 1. Đảm bảo cột Role tồn tại trong bảng dbo.Users
IF COL_LENGTH(N'dbo.Users', N'Role') IS NULL
BEGIN
    PRINT N'Thêm cột Role vào bảng dbo.Users...';
    ALTER TABLE dbo.Users ADD [Role] NVARCHAR(50) NOT NULL CONSTRAINT DF_Users_Role DEFAULT N'user';
    CREATE INDEX IX_Users_Role ON dbo.Users([Role]);
END
GO

-- 2. Khởi tạo tài khoản Quản Trị Viên Root (admin)
IF EXISTS (SELECT 1 FROM dbo.Users WHERE Phone = N'admin' OR Id = N'admin-root')
BEGIN
    UPDATE dbo.Users
    SET Id = N'admin-root',
        Phone = N'admin',

        Name = N'Quản Trị Viên Hệ Thống',
        Email = N'admin@hoidonho.vn',
        Role = N'admin',
        IsVip = 1,
        VipUntil = '2099-12-31 23:59:59'
    WHERE Phone = N'admin' OR Id = N'admin-root';
    PRINT N'Đã cập nhật tài khoản Admin Root (admin)';
END
ELSE
BEGIN
    INSERT INTO dbo.Users (Id, Phone, Pin, Name, Email, Role, IsVip, VipUntil, CreatedAt)
    VALUES (N'admin-root', N'admin', NULL, N'Quản Trị Viên Hệ Thống', N'admin@hoidonho.vn', N'admin', 1, '2099-12-31 23:59:59', SYSUTCDATETIME());
    PRINT N'Đã tạo mới tài khoản Admin Root (admin)';
END
GO

-- Ví điểm cho Admin Root (999.999 Xu test tẹt ga)
IF EXISTS (SELECT 1 FROM dbo.Wallets WHERE UserId = N'admin-root')
BEGIN
    UPDATE dbo.Wallets SET Balance = 999999, UpdatedAt = SYSUTCDATETIME() WHERE UserId = N'admin-root';
END
ELSE
BEGIN
    INSERT INTO dbo.Wallets (UserId, Balance, UpdatedAt) VALUES (N'admin-root', 999999, SYSUTCDATETIME());
END
GO

-- 3. Khởi tạo tài khoản Quản Trị Viên Phụ (quantri)
IF EXISTS (SELECT 1 FROM dbo.Users WHERE Phone = N'quantri' OR Id = N'admin-sub')
BEGIN
    UPDATE dbo.Users
    SET Id = N'admin-sub',
        Phone = N'quantri',

        Name = N'Ban Quản Trị Hồi Đó Nhớ',
        Email = N'quantri@hoidonho.vn',
        Role = N'admin',
        IsVip = 1,
        VipUntil = '2099-12-31 23:59:59'
    WHERE Phone = N'quantri' OR Id = N'admin-sub';
    PRINT N'Đã cập nhật tài khoản Admin Phụ (quantri)';
END
ELSE
BEGIN
    INSERT INTO dbo.Users (Id, Phone, Pin, Name, Email, Role, IsVip, VipUntil, CreatedAt)
    VALUES (N'admin-sub', N'quantri', NULL, N'Ban Quản Trị Hồi Đó Nhớ', N'quantri@hoidonho.vn', N'admin', 1, '2099-12-31 23:59:59', SYSUTCDATETIME());
    PRINT N'Đã tạo mới tài khoản Admin Phụ (quantri)';
END
GO

IF EXISTS (SELECT 1 FROM dbo.Wallets WHERE UserId = N'admin-sub')
BEGIN
    UPDATE dbo.Wallets SET Balance = 99999, UpdatedAt = SYSUTCDATETIME() WHERE UserId = N'admin-sub';
END
ELSE
BEGIN
    INSERT INTO dbo.Wallets (UserId, Balance, UpdatedAt) VALUES (N'admin-sub', 99999, SYSUTCDATETIME());
END
GO

PRINT N'Hoàn tất nạp Seed Data tài khoản Quản trị viên!';
GO
