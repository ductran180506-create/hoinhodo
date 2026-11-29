IF OBJECT_ID(N'dbo.PaidGuestGmail', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaidGuestGmail (
        Id uniqueidentifier NOT NULL CONSTRAINT PK_PaidGuestGmail PRIMARY KEY,
        Email nvarchar(80) NOT NULL,
        Kind varchar(5) NOT NULL CHECK (Kind IN ('claim', 'login')),
        State varchar(12) NOT NULL CHECK (State IN ('code', 'review', 'approved', 'rejected', 'used', 'send_failed')),
        CodeHash char(64) NULL,
        Attempts int NOT NULL DEFAULT 0,
        ExpiresAt datetime2 NOT NULL,
        CreatedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
        ReviewedAt datetime2 NULL,
        OrderCode nvarchar(100) NULL,
        BankReference nvarchar(100) NULL,
        AmountVnd int NULL,
        TransferDate date NULL,
        UserId nvarchar(100) NULL,
        MatchedOrderCode nvarchar(100) NULL
    );

    CREATE INDEX IX_PaidGuestGmail_Email_CreatedAt ON dbo.PaidGuestGmail(Email, CreatedAt);
    CREATE INDEX IX_PaidGuestGmail_CreatedAt ON dbo.PaidGuestGmail(CreatedAt);
    CREATE UNIQUE INDEX UX_PaidGuestGmail_ApprovedEmail ON dbo.PaidGuestGmail(Email) WHERE State = 'approved';
    CREATE UNIQUE INDEX UX_PaidGuestGmail_ApprovedUser ON dbo.PaidGuestGmail(UserId) WHERE State = 'approved';
END;
