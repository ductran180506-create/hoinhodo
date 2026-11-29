SET XACT_ABORT ON;
BEGIN TRAN;

IF OBJECT_ID(N'dbo.ReaderIdentities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReaderIdentities (
        Email nvarchar(254) NOT NULL PRIMARY KEY,
        UserId nvarchar(100) NOT NULL UNIQUE,
        GoogleSubject varchar(255) NULL,
        CONSTRAINT FK_ReaderIdentities_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id)
    );
    CREATE UNIQUE INDEX UX_ReaderIdentities_GoogleSubject ON dbo.ReaderIdentities(GoogleSubject) WHERE GoogleSubject IS NOT NULL;
END;

IF OBJECT_ID(N'dbo.ReaderEmailCodes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReaderEmailCodes (
        Id uniqueidentifier NOT NULL PRIMARY KEY,
        Email nvarchar(254) NOT NULL,
        Intent varchar(8) NOT NULL CHECK (Intent IN ('login', 'register')),
        CodeHash char(64) NOT NULL,
        Attempts tinyint NOT NULL DEFAULT 0,
        CreatedAt datetime2 NOT NULL,
        ExpiresAt datetime2 NOT NULL,
        UsedAt datetime2 NULL
    );
    CREATE INDEX IX_ReaderEmailCodes_Email_CreatedAt ON dbo.ReaderEmailCodes(Email, CreatedAt);
    CREATE INDEX IX_ReaderEmailCodes_CreatedAt ON dbo.ReaderEmailCodes(CreatedAt);
END;

IF OBJECT_ID(N'dbo.ReaderIdentityAliases', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReaderIdentityAliases (
        PreviousUserId nvarchar(100) NOT NULL PRIMARY KEY REFERENCES dbo.Users(Id),
        UserId nvarchar(100) NOT NULL REFERENCES dbo.Users(Id),
        CHECK (PreviousUserId <> UserId)
    );
END;

COMMIT;
