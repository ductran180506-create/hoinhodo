-- =========================================================================================
-- KIẾN TRÚC CƠ SỞ DỮ LIỆU QUAN HỆ CHUẨN 3NF - HỒI ĐÓ NHỚ (CarrotStoryDB)
-- Hệ quản trị: Microsoft SQL Server 2022
-- Tổ chức gồm 13 Bảng chuẩn hóa theo 4 Phân hệ (Domain) + Khóa ngoại (Foreign Keys) + 2 Views
-- =========================================================================================

IF DB_ID(N'CarrotStoryDB') IS NULL CREATE DATABASE [CarrotStoryDB];
GO
USE [CarrotStoryDB];
GO

-- Xóa các View và Bảng theo thứ tự ngược khóa ngoại để khởi tạo sạch chuẩn 3NF
IF OBJECT_ID(N'dbo.vw_StorySummary', N'V') IS NOT NULL DROP VIEW dbo.vw_StorySummary;
IF OBJECT_ID(N'dbo.vw_UserFullProfile', N'V') IS NOT NULL DROP VIEW dbo.vw_UserFullProfile;

IF OBJECT_ID(N'dbo.AnalyticsEvents', N'U') IS NOT NULL DROP TABLE dbo.AnalyticsEvents;
IF OBJECT_ID(N'dbo.SupportMessages', N'U') IS NOT NULL DROP TABLE dbo.SupportMessages;
IF OBJECT_ID(N'dbo.SupportConversations', N'U') IS NOT NULL DROP TABLE dbo.SupportConversations;
IF OBJECT_ID(N'dbo.Feedbacks', N'U') IS NOT NULL DROP TABLE dbo.Feedbacks;
IF OBJECT_ID(N'dbo.Comments', N'U') IS NOT NULL DROP TABLE dbo.Comments;
IF OBJECT_ID(N'dbo.LuckyWheelSpins', N'U') IS NOT NULL DROP TABLE dbo.LuckyWheelSpins;
IF OBJECT_ID(N'dbo.ChapterTips', N'U') IS NOT NULL DROP TABLE dbo.ChapterTips;
IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID(N'dbo.UnlockedChapters', N'U') IS NOT NULL DROP TABLE dbo.UnlockedChapters;
IF OBJECT_ID(N'dbo.ChapterImages', N'U') IS NOT NULL DROP TABLE dbo.ChapterImages;
IF OBJECT_ID(N'dbo.Chapters', N'U') IS NOT NULL DROP TABLE dbo.Chapters;
IF OBJECT_ID(N'dbo.Stories', N'U') IS NOT NULL DROP TABLE dbo.Stories;
IF OBJECT_ID(N'dbo.Wallets', N'U') IS NOT NULL DROP TABLE dbo.Wallets;
IF OBJECT_ID(N'dbo.Users', N'U') IS NOT NULL DROP TABLE dbo.Users;
GO

-- =========================================================================================
-- PHÂN HỆ 1: ĐỊNH DANH & VÍ ĐIỂM (IDENTITY & WALLET DOMAIN)
-- =========================================================================================

-- Bảng 1: dbo.Users (Độc giả, Quản trị viên & Hạn VIP)
CREATE TABLE dbo.Users (
    Id         NVARCHAR(100) NOT NULL PRIMARY KEY,
    Phone      NVARCHAR(50)  NULL,
    Pin        NVARCHAR(50)  NULL,
    Name       NVARCHAR(255) NULL,
    Email      NVARCHAR(255) NULL,
    Role       NVARCHAR(50)  NOT NULL DEFAULT N'user',
    IsVip      BIT           NOT NULL DEFAULT 0,
    VipUntil   DATETIME2     NULL,
    CreatedAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_Users_Phone ON dbo.Users(Phone);
CREATE INDEX IX_Users_Role ON dbo.Users(Role);
CREATE INDEX IX_Users_IsVip ON dbo.Users(IsVip);
GO

-- Bảng 2: dbo.Wallets (Ví Điểm / Xu của Độc giả - Tách bảng 1-1 với Users)
CREATE TABLE dbo.Wallets (
    UserId     NVARCHAR(100) NOT NULL PRIMARY KEY,
    Balance    INT           NOT NULL DEFAULT 0 CHECK (Balance >= 0),
    UpdatedAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Wallets_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
GO

-- =========================================================================================
-- PHÂN HỆ 2: NỘI DUNG TRUYỆN TRANH (CONTENT & CATALOG DOMAIN)
-- =========================================================================================

-- Bảng 3: dbo.Stories (Danh mục Bộ Truyện)
CREATE TABLE dbo.Stories (
    Id             NVARCHAR(100) NOT NULL PRIMARY KEY,
    Code           NVARCHAR(50)  NULL,
    Title          NVARCHAR(255) NOT NULL,
    Slug           NVARCHAR(255) NOT NULL UNIQUE,
    Genre          NVARCHAR(100) NULL,
    Summary        NVARCHAR(MAX) NULL,
    CoverImage     NVARCHAR(MAX) NULL,
    Views          INT           NOT NULL DEFAULT 0,
    Status         NVARCHAR(50)  NOT NULL DEFAULT N'ongoing',
    ChaptersCount  INT           NOT NULL DEFAULT 0,
    CreatedAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_Stories_Code ON dbo.Stories(Code);
GO

-- Bảng 4: dbo.Chapters (Tập Truyện & Giá Mở Khóa)
CREATE TABLE dbo.Chapters (
    Id            NVARCHAR(100) NOT NULL PRIMARY KEY,
    StoryId       NVARCHAR(100) NOT NULL,
    ChapterIndex  INT           NOT NULL,
    Title         NVARCHAR(255) NULL,
    PriceCoins    INT           NOT NULL DEFAULT 0 CHECK (PriceCoins >= 0),
    IsFree        AS (CASE WHEN PriceCoins = 0 THEN CONVERT(BIT, 1) ELSE CONVERT(BIT, 0) END) PERSISTED,
    SlidesCount   INT           NOT NULL DEFAULT 0,
    CreatedAt     DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Chapters_Stories FOREIGN KEY (StoryId) REFERENCES dbo.Stories(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_Chapters_Story_Index UNIQUE (StoryId, ChapterIndex)
);
CREATE INDEX IX_Chapters_StoryId ON dbo.Chapters(StoryId);
GO

-- Bảng 5: dbo.ChapterImages (Từng Trang Ảnh Truyện WebP - Tách chuẩn 1NF/3NF từ mảng JSON)
CREATE TABLE dbo.ChapterImages (
    Id          NVARCHAR(150) NOT NULL PRIMARY KEY,
    ChapterId   NVARCHAR(100) NOT NULL,
    StoryId     NVARCHAR(100) NOT NULL,
    SlideOrder  INT           NOT NULL,
    ImageUrl    NVARCHAR(MAX) NOT NULL,
    CONSTRAINT FK_ChapterImages_Chapters FOREIGN KEY (ChapterId) REFERENCES dbo.Chapters(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_ChapterImages_Order UNIQUE (ChapterId, SlideOrder)
);
CREATE INDEX IX_ChapterImages_ChapterId ON dbo.ChapterImages(ChapterId);
GO

-- Bảng 6: dbo.UnlockedChapters (Quyền Mở Khóa Tập Truyện Vĩnh Viễn của Độc giả)
CREATE TABLE dbo.UnlockedChapters (
    Id          NVARCHAR(150) NOT NULL PRIMARY KEY,
    UserId      NVARCHAR(100) NOT NULL,
    ChapterId   NVARCHAR(100) NOT NULL,
    StoryId     NVARCHAR(100) NOT NULL,
    UnlockedAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_UnlockedChapters_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
CREATE INDEX IX_UnlockedChapters_UserId ON dbo.UnlockedChapters(UserId);
GO

-- =========================================================================================
-- PHÂN HỆ 3: THANH TOÁN & PHẦN THƯỞNG (PAYMENT & REWARDS DOMAIN)
-- =========================================================================================

-- Bảng 7: dbo.Orders (Đơn Nạp Tiền & Sao Kê Chuyển Khoản Ngân Hàng)
CREATE TABLE dbo.Orders (
    Id               NVARCHAR(100) NOT NULL PRIMARY KEY,
    OrderCode        NVARCHAR(100) NOT NULL,
    UserId           NVARCHAR(100) NULL,
    PackageType      NVARCHAR(50)  NOT NULL,
    AmountVnd        INT           NOT NULL DEFAULT 0,
    CoinsReceived    INT           NOT NULL DEFAULT 0,
    VipDaysReceived  INT           NOT NULL DEFAULT 0,
    Status           NVARCHAR(50)  NOT NULL DEFAULT N'completed',
    UserName         NVARCHAR(255) NULL,
    UserEmail        NVARCHAR(255) NULL,
    UserPhone        NVARCHAR(50)  NULL,
    BankDescription  NVARCHAR(MAX) NULL,
    CreatedAt        DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CompletedAt      DATETIME2     NULL,
    CONSTRAINT FK_Orders_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE SET NULL
);
CREATE INDEX IX_Orders_UserId    ON dbo.Orders(UserId);
CREATE INDEX IX_Orders_OrderCode ON dbo.Orders(OrderCode);
GO

-- Bảng 8: dbo.ChapterTips (Độc Giả Donate / Ủng Hộ Cà Phê tại Tập Truyện)
CREATE TABLE dbo.ChapterTips (
    Id            NVARCHAR(100) NOT NULL PRIMARY KEY,
    StoryId       NVARCHAR(100) NOT NULL,
    ChapterIndex  INT           NOT NULL,
    UserId        NVARCHAR(100) NULL,
    UserName      NVARCHAR(255) NOT NULL,
    AmountCoins   INT           NOT NULL DEFAULT 0,
    AmountVnd     INT           NOT NULL DEFAULT 0,
    Message       NVARCHAR(MAX) NULL,
    IsPrivate     BIT           NOT NULL DEFAULT 0,
    OrderCode     NVARCHAR(100) NULL,
    CreatedAt     DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_ChapterTips_Stories FOREIGN KEY (StoryId) REFERENCES dbo.Stories(Id) ON DELETE CASCADE,
    CONSTRAINT FK_ChapterTips_Users   FOREIGN KEY (UserId)  REFERENCES dbo.Users(Id)   ON DELETE SET NULL
);
GO

-- Bảng 9: dbo.LuckyWheelSpins (Lịch Sử Vòng Quay May Mắn)
CREATE TABLE dbo.LuckyWheelSpins (
    Id             NVARCHAR(100) NOT NULL PRIMARY KEY,
    UserId         NVARCHAR(100) NULL,
    UserName       NVARCHAR(255) NULL,
    SpinType       NVARCHAR(50)  NOT NULL DEFAULT N'free',
    CostCoins      INT           NOT NULL DEFAULT 0,
    PrizeId        INT           NOT NULL DEFAULT 0,
    PrizeLabel     NVARCHAR(100) NOT NULL,
    PrizeType      NVARCHAR(50)  NOT NULL,
    PrizeValue     INT           NOT NULL DEFAULT 0,
    CreatedAt      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_LuckyWheelSpins_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE SET NULL
);
GO

-- =========================================================================================
-- PHÂN HỆ 4: TƯƠNG TÁC, HỖ TRỢ & THỐNG KÊ (ENGAGEMENT & CRM DOMAIN)
-- =========================================================================================

-- Bảng 10: dbo.Comments (Bình Luận Dưới Tập Truyện)
CREATE TABLE dbo.Comments (
    Id            NVARCHAR(100) NOT NULL PRIMARY KEY,
    StoryId       NVARCHAR(100) NULL,
    ChapterIndex  INT           NOT NULL DEFAULT 1,
    UserId        NVARCHAR(100) NULL,
    UserName      NVARCHAR(255) NOT NULL,
    Content       NVARCHAR(MAX) NOT NULL,
    Likes         INT           NOT NULL DEFAULT 0,
    CreatedAt     DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Comments_Stories FOREIGN KEY (StoryId) REFERENCES dbo.Stories(Id) ON DELETE SET NULL
);
GO

-- Bảng 11: dbo.Feedbacks (Báo Lỗi & Góp Ý)
CREATE TABLE dbo.Feedbacks (
    Id         NVARCHAR(100) NOT NULL PRIMARY KEY,
    Type       NVARCHAR(50)  NOT NULL DEFAULT N'other',
    Content    NVARCHAR(MAX) NOT NULL,
    Contact    NVARCHAR(255) NULL,
    ImageUrl   NVARCHAR(MAX) NULL,
    UserId     NVARCHAR(100) NULL,
    UserName   NVARCHAR(255) NULL,
    Status     NVARCHAR(50)  NOT NULL DEFAULT N'new',
    CreatedAt  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- Bảng 12: dbo.SupportConversations (Hội Thoại Hỗ Trợ Live Chat CRM)
CREATE TABLE dbo.SupportConversations (
    Id           NVARCHAR(100) NOT NULL PRIMARY KEY,
    UserId       NVARCHAR(100) NOT NULL,
    UserName     NVARCHAR(255) NOT NULL,
    UserContact  NVARCHAR(255) NULL,
    LastMessage  NVARCHAR(MAX) NULL,
    LastSender   NVARCHAR(50)  NOT NULL DEFAULT N'user',
    UnreadAdmin  INT           NOT NULL DEFAULT 0,
    UnreadUser   INT           NOT NULL DEFAULT 0,
    UpdatedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- Bảng 13: dbo.SupportMessages (Tin Nhắn Chi Tiết trong Hội Thoại Live Chat)
CREATE TABLE dbo.SupportMessages (
    Id              NVARCHAR(100) NOT NULL PRIMARY KEY,
    ConversationId  NVARCHAR(100) NOT NULL,
    Sender          NVARCHAR(50)  NOT NULL,
    Content         NVARCHAR(MAX) NOT NULL,
    ImageUrl        NVARCHAR(MAX) NULL,
    CreatedAt       DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_SupportMessages_Conversations FOREIGN KEY (ConversationId) REFERENCES dbo.SupportConversations(Id) ON DELETE CASCADE
);
GO

-- Bảng 14: dbo.AnalyticsEvents (Thống Kê Lượt Truy Cập & Nguồn TikTok/Facebook)
CREATE TABLE dbo.AnalyticsEvents (
    Id          NVARCHAR(100) NOT NULL PRIMARY KEY,
    Path        NVARCHAR(255) NOT NULL,
    StoryId     NVARCHAR(100) NULL,
    StoryTitle  NVARCHAR(255) NULL,
    Referrer    NVARCHAR(255) NULL,
    Device      NVARCHAR(100) NULL,
    UserId      NVARCHAR(100) NULL,
    CreatedAt   DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- =========================================================================================
-- CÁC BẢNG VIEW TỔNG HỢP (DỄ DÀNG TRUY VẤN BÁO CÁO TRÊN SSMS)
-- =========================================================================================

-- View 1: Hồ sơ độc giả đầy đủ (Kết hợp Users + Wallets + Tổng tiền đã nạp + Số tập đã mở)
CREATE VIEW dbo.vw_UserFullProfile AS
SELECT
    u.Id,
    u.Name,
    u.Phone,
    u.Email,
    u.IsVip,
    u.VipUntil,
    ISNULL(w.Balance, 0) AS CoinsBalance,
    ISNULL(ord.TotalOrders, 0) AS TotalOrders,
    ISNULL(ord.TotalRechargedVnd, 0) AS TotalRechargedVnd,
    ISNULL(unl.UnlockedChaptersCount, 0) AS UnlockedChaptersCount,
    u.CreatedAt
FROM dbo.Users u
LEFT JOIN dbo.Wallets w ON w.UserId = u.Id
LEFT JOIN (
    SELECT UserId, COUNT(*) AS TotalOrders, SUM(AmountVnd) AS TotalRechargedVnd
    FROM dbo.Orders
    WHERE Status = N'completed'
    GROUP BY UserId
) ord ON ord.UserId = u.Id
LEFT JOIN (
    SELECT UserId, COUNT(*) AS UnlockedChaptersCount
    FROM dbo.UnlockedChapters
    GROUP BY UserId
) unl ON unl.UserId = u.Id;
GO

-- View 2: Tổng hợp Bộ Truyện (Số tập miễn phí, số tập trả phí, tổng số trang ảnh WebP)
CREATE VIEW dbo.vw_StorySummary AS
SELECT
    s.Id,
    s.Code,
    s.Title,
    s.Slug,
    s.Genre,
    s.Status,
    COUNT(DISTINCT c.Id) AS TotalChapters,
    SUM(CASE WHEN c.PriceCoins = 0 THEN 1 ELSE 0 END) AS FreeChapters,
    SUM(CASE WHEN c.PriceCoins > 0 THEN 1 ELSE 0 END) AS PaidChapters,
    ISNULL(SUM(c.SlidesCount), 0) AS TotalSlideImages
FROM dbo.Stories s
LEFT JOIN dbo.Chapters c ON c.StoryId = s.Id
GROUP BY s.Id, s.Code, s.Title, s.Slug, s.Genre, s.Status;
GO
