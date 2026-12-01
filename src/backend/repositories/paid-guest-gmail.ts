import { runSqlJson, sqlText } from '@/backend/lib/mssql';
import { emptyReaderProfile } from './empty-reader';

export interface ClaimDetails {
  orderCode: string;
  bankReference: string;
  amountVnd: number;
  transferDate: string;
}

interface Challenge {
  id: string;
  email: string;
  codeHash: string;
  claim?: ClaimDetails;
}

export interface ClaimReview extends ClaimDetails {
  id: string;
  email: string;
  createdAt: string;
  matchedStatus?: string;
  matchedAmountVnd?: number;
  matchedCreatedAt?: string;
}

export async function saveGmailChallenge(challenge: Challenge): Promise<boolean> {
  const { id, email, codeHash, claim } = challenge;
  const [result] = await runSqlJson<{ issued: boolean }>(`
DECLARE @now datetime2 = SYSUTCDATETIME(), @issued bit = 0, @lock int;
DECLARE @email nvarchar(80) = ${sqlText(email)};
BEGIN TRAN;
EXEC @lock = sys.sp_getapplock @Resource = N'PaidGuestGmailIssue', @LockMode = 'Exclusive', @LockTimeout = 3000;
IF @lock >= 0 AND NOT EXISTS (
    SELECT 1 FROM dbo.PaidGuestGmail WHERE Email = @email AND CreatedAt > DATEADD(second, -60, @now)
) AND (
    SELECT COUNT(*) FROM dbo.PaidGuestGmail WHERE Email = @email AND CreatedAt > DATEADD(hour, -1, @now)
) < 6 AND (
    SELECT COUNT(*) FROM dbo.PaidGuestGmail WHERE CreatedAt > DATEADD(hour, -1, @now)
) < 120
BEGIN
    DELETE FROM dbo.PaidGuestGmail
    WHERE State IN ('code', 'used', 'send_failed') AND CreatedAt < DATEADD(day, -1, @now);
    INSERT dbo.PaidGuestGmail(Id, Email, Kind, State, CodeHash, ExpiresAt, OrderCode, BankReference, AmountVnd, TransferDate)
    VALUES (${sqlText(id)}, @email, '${claim ? 'claim' : 'login'}', 'code', ${sqlText(codeHash)}, DATEADD(minute, 10, @now),
        ${sqlText(claim?.orderCode || '')}, ${sqlText(claim?.bankReference || '')}, ${claim?.amountVnd ?? 'NULL'}, ${sqlText(claim?.transferDate || '')});
    SET @issued = 1;
END;
COMMIT;
SELECT @issued AS issued FOR JSON PATH;
`);
  return result?.issued === true;
}

export async function invalidateGmailChallenge(id: string): Promise<void> {
  await runSqlJson(`
UPDATE dbo.PaidGuestGmail SET State = 'send_failed', CodeHash = NULL
WHERE Id = ${sqlText(id)} AND State = 'code';
`);
}

export async function consumeGmailChallenge(id: string, codeHash: string) {
  const [result] = await runSqlJson<{ status: 'invalid' | 'review' | 'rejected' | 'approved' | 'unlinked'; userId?: string; email?: string }>(`
DECLARE @id uniqueidentifier = ${sqlText(id)}, @email nvarchar(80), @kind varchar(5), @storedHash char(64);
DECLARE @status varchar(12) = 'invalid', @userId nvarchar(100), @lock int;
BEGIN TRAN;
EXEC @lock = sys.sp_getapplock @Resource = N'PaidGuestGmailReview', @LockMode = 'Exclusive', @LockTimeout = 3000;
IF @lock >= 0
BEGIN
    SELECT @email = Email, @kind = Kind, @storedHash = CodeHash
    FROM dbo.PaidGuestGmail WITH (UPDLOCK)
    WHERE Id = @id AND State = 'code' AND Attempts < 5 AND ExpiresAt > SYSUTCDATETIME();

    IF @storedHash IS NOT NULL
    BEGIN
        IF @storedHash <> ${sqlText(codeHash)}
            UPDATE dbo.PaidGuestGmail SET Attempts = Attempts + 1 WHERE Id = @id;
        ELSE
        BEGIN
            SELECT @userId = UserId FROM dbo.PaidGuestGmail WHERE Email = @email AND State = 'approved';
            IF @userId IS NOT NULL SET @status = 'approved';
            ELSE IF EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE Email = @email AND State = 'review') SET @status = 'review';
            ELSE IF @kind = 'claim'
            BEGIN
                SET @status = 'review';
                UPDATE dbo.PaidGuestGmail SET State = 'review', CodeHash = NULL WHERE Id = @id;
            END
            ELSE IF EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE Email = @email AND State = 'rejected') SET @status = 'rejected';
            ELSE SET @status = 'unlinked';

            UPDATE dbo.PaidGuestGmail SET State = 'used', CodeHash = NULL,
                OrderCode = NULL, BankReference = NULL, AmountVnd = NULL, TransferDate = NULL
            WHERE Id = @id AND State = 'code';
        END;
    END;
END;
COMMIT;
SELECT @status AS status, @userId AS userId, CASE WHEN @userId IS NOT NULL THEN @email END AS email FOR JSON PATH;
`);
  return result;
}

export function listGmailClaims(): Promise<ClaimReview[]> {
  return runSqlJson<ClaimReview>(`
SELECT TOP (100) c.Id AS id, c.Email AS email, c.OrderCode AS orderCode,
    c.BankReference AS bankReference, c.AmountVnd AS amountVnd, c.TransferDate AS transferDate,
    c.CreatedAt AS createdAt, o.Status AS matchedStatus, o.AmountVnd AS matchedAmountVnd, o.CreatedAt AS matchedCreatedAt
FROM dbo.PaidGuestGmail c
LEFT JOIN dbo.Orders o ON o.OrderCode = c.OrderCode
WHERE c.State = 'review'
ORDER BY c.CreatedAt
FOR JSON PATH;
`);
}

export async function reviewGmailClaim(id: string, matchedOrder?: { code: string; userId: string }): Promise<boolean> {
  const [result] = await runSqlJson<{ saved: boolean }>(`
DECLARE @id uniqueidentifier = ${sqlText(id)}, @email nvarchar(80), @amount int, @saved bit = 0, @lock int;
DECLARE @order nvarchar(100) = ${sqlText(matchedOrder?.code || '')}, @user nvarchar(100) = ${sqlText(matchedOrder?.userId || '')};
DECLARE @existing nvarchar(100), @googleSubject varchar(255);
BEGIN TRAN;
EXEC @lock = sys.sp_getapplock @Resource = N'PaidGuestGmailReview', @LockMode = 'Exclusive', @LockTimeout = 3000;
IF @lock >= 0
BEGIN
    SELECT @email = Email, @amount = AmountVnd FROM dbo.PaidGuestGmail WITH (UPDLOCK) WHERE Id = @id AND State = 'review';
    IF @email IS NOT NULL AND @order IS NOT NULL
    BEGIN
        EXEC @lock = sys.sp_getapplock @Resource = N'CarrotStoryState', @LockMode = 'Exclusive', @LockTimeout = 5000;
        IF @lock < 0 THROW 50001, 'Reader state lock unavailable', 1;
        SELECT @existing = UserId, @googleSubject = GoogleSubject FROM dbo.ReaderIdentities WHERE Email = @email;
    END;
    IF @email IS NOT NULL AND (@order IS NULL OR (
        EXISTS (SELECT 1 FROM dbo.Users WHERE Id = @user AND Role = 'user' AND (Pin IS NULL OR Pin IN ('', '0000', '1234')))
        AND EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderCode = @order AND UserId = @user AND Status = 'completed' AND AmountVnd = @amount AND AmountVnd > 0)
        AND NOT EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE State = 'approved' AND (UserId = @user OR Email = @email))
        AND NOT EXISTS (SELECT 1 FROM dbo.ReaderIdentities WHERE UserId = @user)
        AND NOT EXISTS (SELECT 1 FROM dbo.ReaderIdentityAliases WHERE PreviousUserId = @user)
        AND (@existing IS NULL OR (@googleSubject IS NULL AND ${emptyReaderProfile}))
    ))
    BEGIN
        UPDATE dbo.PaidGuestGmail
        SET State = CASE WHEN @order IS NULL THEN 'rejected' ELSE 'approved' END,
            ReviewedAt = SYSUTCDATETIME(), UserId = @user, MatchedOrderCode = @order
        WHERE Id = @id;
        IF @order IS NOT NULL AND @existing IS NOT NULL
            INSERT dbo.ReaderIdentityAliases(PreviousUserId, UserId) VALUES (@existing, @user);
        SET @saved = 1;
    END;
END;
COMMIT;
SELECT @saved AS saved FOR JSON PATH;
`);
  return result?.saved === true;
}

export function listApprovedGmailLinks() {
  return runSqlJson<{ userId: string; email: string }>(`
SELECT UserId AS userId, Email AS email FROM dbo.PaidGuestGmail WHERE State = 'approved' FOR JSON PATH;
`);
}

export async function getApprovedGmailLink(userId: string): Promise<string | undefined> {
  const [row] = await runSqlJson<{ email: string }>(`
SELECT Email AS email FROM dbo.PaidGuestGmail WHERE UserId = ${sqlText(userId)} AND State = 'approved' FOR JSON PATH;
`);
  return row?.email;
}
