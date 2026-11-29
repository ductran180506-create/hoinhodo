SET XACT_ABORT ON;
BEGIN TRAN;
IF COL_LENGTH('dbo.Orders', 'PaymentEmailId') IS NULL
    ALTER TABLE dbo.Orders ADD PaymentEmailId varchar(64) NULL;
IF COL_LENGTH('dbo.Orders', 'TipDetailsJson') IS NULL
    ALTER TABLE dbo.Orders ADD TipDetailsJson nvarchar(max) NULL;
IF COL_LENGTH('dbo.Chapters', 'Content') IS NULL
    ALTER TABLE dbo.Chapters ADD Content nvarchar(max) NULL;
IF COL_LENGTH('dbo.Comments', 'LikedByJson') IS NULL
    ALTER TABLE dbo.Comments ADD LikedByJson nvarchar(max) NULL;
IF OBJECT_ID('dbo.ReaderSettings', 'U') IS NULL
    CREATE TABLE dbo.ReaderSettings (Id nvarchar(100) PRIMARY KEY, [Value] nvarchar(max) NULL);
IF OBJECT_ID('dbo.ReaderCheckins', 'U') IS NULL
    CREATE TABLE dbo.ReaderCheckins (
        Id nvarchar(100) PRIMARY KEY,
        UserId nvarchar(100) NOT NULL,
        [Day] date NOT NULL,
        Streak int NOT NULL,
        Reward int NOT NULL,
        UNIQUE (UserId, [Day])
    );
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Orders') AND name = 'UX_Orders_PaymentEmailId')
    EXEC(N'CREATE UNIQUE INDEX UX_Orders_PaymentEmailId ON dbo.Orders(PaymentEmailId) WHERE PaymentEmailId IS NOT NULL');

-- Đối chiếu ID theo bản data.json trước khi chuyển máy, giữ lại ID bản ghi và thời điểm mở.
UPDATE g
SET StoryId = s.Id
FROM dbo.UnlockedChapters g
JOIN dbo.Stories s ON s.Slug = N'ky-sinh-trung'
WHERE g.StoryId = N'story-1794920609580';
COMMIT;
