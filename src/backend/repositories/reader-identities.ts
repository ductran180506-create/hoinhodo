import { randomUUID } from 'node:crypto';
import { runSqlJson, sqlText } from '@/backend/lib/mssql';
import { findKnownLegacyGoogleId } from '@/backend/auth/legacy-reader';

export type EmailIntent = 'login' | 'register';

export async function issueReaderEmailCode(id: string, email: string, intent: EmailIntent, hash: string): Promise<boolean> {
  const [result] = await runSqlJson<{ issued: boolean }>(`
DECLARE @now datetime2 = SYSUTCDATETIME(), @issued bit = 0, @lock int, @email nvarchar(254) = ${sqlText(email)};
BEGIN TRAN;
EXEC @lock = sys.sp_getapplock @Resource = N'ReaderEmailIssue', @LockMode = 'Exclusive', @LockTimeout = 3000;
IF @lock >= 0
    AND NOT EXISTS (SELECT 1 FROM dbo.ReaderEmailCodes WHERE Email = @email AND CreatedAt > DATEADD(second, -60, @now))
    AND (SELECT COUNT(*) FROM dbo.ReaderEmailCodes WHERE Email = @email AND CreatedAt > DATEADD(hour, -1, @now)) < 6
    AND (SELECT COUNT(*) FROM dbo.ReaderEmailCodes WHERE CreatedAt > DATEADD(hour, -1, @now)) < 120
BEGIN
    DELETE dbo.ReaderEmailCodes WHERE ExpiresAt < DATEADD(day, -1, @now);
    INSERT dbo.ReaderEmailCodes(Id, Email, Intent, CodeHash, CreatedAt, ExpiresAt)
    VALUES (${sqlText(id)}, @email, ${sqlText(intent)}, ${sqlText(hash)}, @now, DATEADD(minute, 10, @now));
    SET @issued = 1;
END;
COMMIT;
SELECT @issued AS issued FOR JSON PATH;
`);
  return result.issued;
}

export async function consumeReaderEmailCode(id: string, hash: string) {
  const [record] = await runSqlJson<{ email?: string; intent?: EmailIntent }>(`
DECLARE @id uniqueidentifier = ${sqlText(id)}, @hash char(64) = ${sqlText(hash)};
DECLARE @valid TABLE (email nvarchar(254), intent varchar(8));
UPDATE dbo.ReaderEmailCodes
SET Attempts = Attempts + 1, UsedAt = CASE WHEN CodeHash = @hash THEN SYSUTCDATETIME() ELSE NULL END
OUTPUT CASE WHEN inserted.UsedAt IS NOT NULL THEN inserted.Email END,
    CASE WHEN inserted.UsedAt IS NOT NULL THEN inserted.Intent END INTO @valid
WHERE Id = @id AND UsedAt IS NULL AND Attempts < 5 AND ExpiresAt > SYSUTCDATETIME();
SELECT email, intent FROM @valid WHERE email IS NOT NULL FOR JSON PATH;
`);
  return record;
}

export async function invalidateReaderEmailCode(id: string) {
  await runSqlJson(`UPDATE dbo.ReaderEmailCodes SET UsedAt = SYSUTCDATETIME() WHERE Id = ${sqlText(id)} AND UsedAt IS NULL;`);
}

type AccountResult = { status: 'signed-in' | 'review' | 'unlinked' | 'conflict'; userId?: string; email?: string; restored?: boolean };

export async function signInVerifiedReader(email: string, intent: EmailIntent, googleSubject?: string): Promise<AccountResult> {
  const newId = `reader-${randomUUID()}`;
  const legacyId = findKnownLegacyGoogleId(email);
  const [account] = await runSqlJson<AccountResult>(`
DECLARE @email nvarchar(254) = ${sqlText(email)}, @subject varchar(255) = ${sqlText(googleSubject ?? '')};
DECLARE @legacy nvarchar(100) = ${sqlText(legacyId ?? '')}, @existing nvarchar(100);
DECLARE @userId nvarchar(100), @storedSubject varchar(255), @status varchar(12) = 'unlinked', @restored bit = 0, @lock int;
BEGIN TRAN;
EXEC @lock = sys.sp_getapplock @Resource = N'PaidGuestGmailReview', @LockMode = 'Exclusive', @LockTimeout = 5000;
IF @lock < 0 THROW 50001, 'Reader identity lock unavailable', 1;

IF @legacy IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Users WHERE Id = @legacy AND Role = 'user')
BEGIN
    EXEC @lock = sys.sp_getapplock @Resource = N'CarrotStoryState', @LockMode = 'Exclusive', @LockTimeout = 5000;
    IF @lock < 0 THROW 50001, 'Reader state lock unavailable', 1;
    SELECT @existing = UserId, @storedSubject = GoogleSubject FROM dbo.ReaderIdentities WHERE Email = @email;
    IF EXISTS (SELECT 1 FROM dbo.ReaderIdentities WHERE UserId = @legacy AND Email <> @email)
       OR (@subject IS NOT NULL AND @storedSubject IS NOT NULL AND @storedSubject <> @subject)
       OR EXISTS (SELECT 1 FROM dbo.ReaderIdentities WHERE GoogleSubject = @subject AND Email <> @email)
       OR EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE State = 'approved' AND Email = @email AND UserId <> @legacy)
        SET @status = 'conflict';
    ELSE IF @existing IS NULL
    BEGIN
        INSERT dbo.ReaderIdentities(Email, UserId, GoogleSubject) VALUES (@email, @legacy, @subject);
        SET @userId = @legacy;
    END
    ELSE IF @existing = @legacy
    BEGIN
        UPDATE dbo.ReaderIdentities SET GoogleSubject = COALESCE(GoogleSubject, @subject) WHERE Email = @email;
        SET @userId = @legacy;
    END
    ELSE IF @existing LIKE 'reader-%'
         AND NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Id = @existing AND VipUntil IS NOT NULL)
         AND NOT EXISTS (SELECT 1 FROM dbo.Wallets WHERE UserId = @existing AND Balance <> 0)
         AND NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.UnlockedChapters WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.ReaderCheckins WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.LuckyWheelSpins WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.ChapterTips WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.SupportConversations WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.Comments WHERE UserId = @existing)
         AND NOT EXISTS (SELECT 1 FROM dbo.Feedbacks WHERE UserId = @existing)
    BEGIN
        UPDATE dbo.ReaderIdentities SET UserId = @legacy, GoogleSubject = COALESCE(GoogleSubject, @subject) WHERE Email = @email;
        INSERT dbo.ReaderIdentityAliases(PreviousUserId, UserId) VALUES (@existing, @legacy);
        SET @userId = @legacy;
    END
    ELSE SET @status = 'conflict';
    IF @userId IS NOT NULL SET @status = 'signed-in';
    COMMIT;
    SELECT @status AS status, @userId AS userId, @email AS email, @restored AS restored FOR JSON PATH;
    RETURN;
END;

IF @subject IS NOT NULL
    SELECT @userId = UserId, @email = Email FROM dbo.ReaderIdentities WHERE GoogleSubject = @subject;
IF @userId IS NULL
BEGIN
    SELECT @userId = UserId FROM dbo.PaidGuestGmail WHERE Email = @email AND State = 'approved';
    IF @userId IS NOT NULL SET @restored = 1;
    ELSE
    BEGIN
        SELECT @userId = UserId, @storedSubject = GoogleSubject FROM dbo.ReaderIdentities WHERE Email = @email;
        IF @userId IS NOT NULL AND @subject IS NOT NULL
        BEGIN
            IF @storedSubject IS NULL UPDATE dbo.ReaderIdentities SET GoogleSubject = @subject WHERE Email = @email;
            ELSE IF @storedSubject <> @subject
            BEGIN
                SET @userId = NULL;
                SET @status = 'conflict';
            END;
        END;
    END;
END;

IF @userId IS NULL AND @status <> 'conflict'
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE Email = @email AND State = 'review') SET @status = 'review';
    ELSE IF ${sqlText(intent)} = 'register'
    BEGIN
        SET @userId = ${sqlText(newId)};
        INSERT dbo.Users(Id, Email) VALUES (@userId, @email);
        INSERT dbo.Wallets(UserId, Balance) VALUES (@userId, 0);
        INSERT dbo.ReaderIdentities(Email, UserId, GoogleSubject) VALUES (@email, @userId, @subject);
    END;
END;
IF @userId IS NOT NULL SET @status = 'signed-in';
COMMIT;
SELECT @status AS status, @userId AS userId, @email AS email, @restored AS restored FOR JSON PATH;
`);
  return account;
}
