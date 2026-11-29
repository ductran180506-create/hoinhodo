/**
 * Tầng kết nối Microsoft SQL Server (CarrotStoryDB) chuẩn 3NF (14 Bảng).
 * Thay thế hoàn toàn file data.json — đọc toàn bộ 14 bảng trực tiếp từ SQL Server khi khởi động
 * và tự động đồng bộ các thay đổi (INSERT / UPDATE / DELETE) xuống SQL Server.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, spawnSync } from 'child_process';
import { promisify } from 'util';
import type { DatabaseSchema } from '@/backend/repositories/db';
import type { Chapter, Order, Comment } from '@/shared/types';

const SERVER = process.env.MSSQL_SERVER || 'LAPTOP-UQP3LHR7\\SQLEXPRESS';
const DB = process.env.MSSQL_DATABASE || 'CarrotStoryDB';
const SQLCMD = process.env.SQLCMD_PATH || [
  'C:\\Program Files\\Microsoft SQL Server\\Client SDK\\ODBC\\170\\Tools\\Binn\\SQLCMD.EXE',
  'C:\\Program Files\\Microsoft SQL Server\\Client SDK\\ODBC\\180\\Tools\\Binn\\SQLCMD.EXE',
].find(p => fs.existsSync(p)) || 'sqlcmd';

const s = (v: unknown) => (v === null || v === undefined || v === '') ? 'NULL' : `N'${String(v).replace(/'/g, "''")}'`;
export const sqlText = (value: string) => s(value);
export const isSqlWriteConflict = (error: unknown) => error instanceof Error && /\((50001|2601|2627|1205)\)$/.test(error.message);
const execSqlcmd = promisify(execFile);
const sqlArgs = ['-S', SERVER, '-E', '-d', DB, '-I', '-b', '-X1', '-x', '-f', '65001', '-y', '0', '-l', '5', '-t', '10', '-i'];

export function runSqlSync(query: string, outputFile?: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdn-sql-'));
  const input = path.join(dir, 'query.sql');
  try {
    fs.writeFileSync(input, '\uFEFFSET NOCOUNT ON; SET XACT_ABORT ON;\n' + query, { encoding: 'utf8', mode: 0o600 });
    const args = [...sqlArgs, input];
    if (outputFile) args.push('-o', outputFile);
    const result = spawnSync(SQLCMD, args, { encoding: 'utf8', timeout: 20000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
    if (result.error || result.status !== 0) {
      const diagnostic = outputFile && fs.existsSync(outputFile) ? fs.readFileSync(outputFile, 'utf8') : result.stdout ?? '';
      // SQL error text can contain customer data. Expose only an error number.
      const number = diagnostic.match(/\bMsg (\d+)/)?.[1] || (result.error as NodeJS.ErrnoException | undefined)?.code || 'unavailable';
      throw new Error(`SQL Server operation failed (${number})`);
    }
    return result.stdout;
  } finally {
    try { fs.unlinkSync(input); } catch {}
    try { fs.rmdirSync(dir); } catch {}
  }
}

export async function runSqlJson<T>(query: string): Promise<T[]> {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'hdn-sql-'));
  const input = path.join(dir, 'query.sql');
  try {
    await fs.promises.writeFile(input, '\uFEFFSET NOCOUNT ON; SET XACT_ABORT ON;\n' + query, { encoding: 'utf8', mode: 0o600 });
    const { stdout } = await execSqlcmd(SQLCMD, [...sqlArgs, input], { encoding: 'utf8', timeout: 20000, windowsHide: true });
    return JSON.parse(stdout.replace(/\r?\n/g, '').trim() || '[]') as T[];
  } finally {
    await fs.promises.unlink(input).catch(() => {});
    await fs.promises.rmdir(dir).catch(() => {});
  }
}

/**
 * Đọc toàn bộ 14 bảng từ SQL Server CarrotStoryDB bằng một truy vấn JSON duy nhất (< 50ms)
 */
export function loadDatabaseFromSqlServer(): DatabaseSchema {
  const query = `
SET NOCOUNT ON;
BEGIN TRAN;
DECLARE @lock int;
EXEC @lock = sys.sp_getapplock @Resource = N'CarrotStoryState', @LockMode = 'Shared', @LockTimeout = 5000;
IF @lock < 0 THROW 50001, 'State lock unavailable', 1;
SELECT
  ISNULL((SELECT u.Id AS id, u.Phone AS phone, ISNULL(u.Pin, '0000') AS pin, u.Name AS name, u.Email AS email, ISNULL(u.Role, 'user') AS role, u.VipUntil AS vipUntil, u.CreatedAt AS createdAt, CAST(CASE WHEN ri.UserId IS NULL THEN 0 ELSE 1 END AS bit) AS hasVerifiedContact, CAST(CASE WHEN ri.GoogleSubject IS NULL THEN 0 ELSE 1 END AS bit) AS hasGoogleIdentity FROM dbo.Users u LEFT JOIN dbo.ReaderIdentities ri ON ri.UserId = u.Id FOR JSON PATH), '[]') AS users,
  ISNULL((SELECT UserId AS userId, Balance AS balance, UpdatedAt AS updatedAt FROM dbo.Wallets FOR JSON PATH), '[]') AS wallets,
  ISNULL((SELECT Id AS id, Code AS code, Title AS title, Slug AS slug, Genre AS genre, ISNULL(Summary, '') AS summary, CoverImage AS coverImage, Views AS views, Status AS status, ChaptersCount AS chaptersCount, CreatedAt AS createdAt FROM dbo.Stories ORDER BY Code FOR JSON PATH), '[]') AS stories,
  ISNULL((
    SELECT
      c.Id AS id,
      c.StoryId AS storyId,
      c.ChapterIndex AS chapterIndex,
      c.Title AS title,
      c.Content AS content,
      c.PriceCoins AS priceCoins,
      c.CreatedAt AS createdAt,
      ISNULL((SELECT ci.ImageUrl FROM dbo.ChapterImages ci WHERE ci.ChapterId = c.Id ORDER BY ci.SlideOrder FOR JSON PATH), '[]') AS rawImages
    FROM dbo.Chapters c
    ORDER BY c.StoryId, c.ChapterIndex
    FOR JSON PATH
  ), '[]') AS chapters,
  ISNULL((SELECT Id AS id, UserId AS userId, ChapterId AS chapterId, StoryId AS storyId, UnlockedAt AS unlockedAt FROM dbo.UnlockedChapters FOR JSON PATH), '[]') AS unlockedChapters,
  ISNULL((SELECT Id AS id, OrderCode AS orderCode, UserId AS userId, PackageType AS packageType, AmountVnd AS amountVnd, CoinsReceived AS coinsReceived, VipDaysReceived AS vipDaysReceived, Status AS status, UserName AS userName, UserEmail AS userEmail, UserPhone AS userPhone, BankDescription AS bankDescription, CreatedAt AS createdAt, CompletedAt AS completedAt, PaymentEmailId AS paymentEmailId, TipDetailsJson AS tipDetailsJson FROM dbo.Orders ORDER BY CreatedAt DESC FOR JSON PATH), '[]') AS orders,
  ISNULL((SELECT Id AS id, StoryId AS storyId, ChapterIndex AS chapterIndex, UserId AS userId, UserName AS userName, AmountCoins AS amountCoins, AmountVnd AS amountVnd, Message AS message, IsPrivate AS isPrivate, OrderCode AS orderCode, CreatedAt AS createdAt FROM dbo.ChapterTips FOR JSON PATH), '[]') AS chapterTips,
  ISNULL((SELECT Id AS id, UserId AS userId, UserName AS userName, SpinType AS spinType, CostCoins AS costCoins, PrizeId AS prizeId, PrizeLabel AS prizeLabel, '🎁' AS prizeIcon, PrizeType AS prizeType, PrizeValue AS prizeValue, CreatedAt AS createdAt FROM dbo.LuckyWheelSpins FOR JSON PATH), '[]') AS luckyWheelHistory,
  ISNULL((SELECT Id AS id, StoryId AS storyId, ChapterIndex AS chapterIndex, UserId AS userId, UserName AS userName, Content AS content, Likes AS likes, LikedByJson AS likedByJson, CreatedAt AS createdAt FROM dbo.Comments FOR JSON PATH), '[]') AS comments,
  ISNULL((SELECT Id AS id, Type AS type, Content AS content, Contact AS contact, ImageUrl AS imageUrl, UserId AS userId, UserName AS userName, Status AS status, CreatedAt AS createdAt FROM dbo.Feedbacks FOR JSON PATH), '[]') AS feedback,
  ISNULL((SELECT Id AS id, UserId AS userId, UserName AS userName, UserContact AS userContact, LastMessage AS lastMessage, LastSender AS lastSender, UnreadAdmin AS unreadAdmin, UnreadUser AS unreadUser, UpdatedAt AS updatedAt FROM dbo.SupportConversations FOR JSON PATH), '[]') AS supportConversations,
  ISNULL((SELECT Id AS id, ConversationId AS conversationId, Sender AS sender, Content AS content, ImageUrl AS imageUrl, CreatedAt AS createdAt FROM dbo.SupportMessages FOR JSON PATH), '[]') AS supportMessages,
  ISNULL((SELECT TOP (5000) Id AS id, Path AS path, StoryId AS storyId, StoryTitle AS storyTitle, Referrer AS referrer, Device AS device, UserId AS userId, CreatedAt AS createdAt FROM dbo.AnalyticsEvents ORDER BY CreatedAt DESC FOR JSON PATH), '[]') AS analytics,
  (SELECT [Value] FROM dbo.ReaderSettings WHERE Id = N'lucky-wheel') AS luckyWheelSettings,
  ISNULL((SELECT PreviousUserId AS previousUserId, UserId AS userId FROM dbo.ReaderIdentityAliases FOR JSON PATH), '[]') AS readerIdentityAliases,
  ISNULL((SELECT Id AS id, UserId AS userId, CONVERT(varchar(10), [Day], 23) AS [day], Streak AS streak, Reward AS reward FROM dbo.ReaderCheckins FOR JSON PATH), '[]') AS checkins
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;
COMMIT;
`;

  const tmpOut = path.join(os.tmpdir(), `hdn_o_${process.pid}.json`);
  try {
    runSqlSync(query, tmpOut);
    const raw = fs.readFileSync(tmpOut, 'utf8').replace(/\r?\n/g, '').trim();
    const outer = JSON.parse(raw);
    const asArr = <T>(val: unknown): T[] => {
      const rows: unknown = typeof val === 'string' ? JSON.parse(val) : val;
      if (!Array.isArray(rows)) return [];
      for (const row of rows as Record<string, unknown>[]) {
        for (const field of ['createdAt', 'updatedAt', 'completedAt', 'unlockedAt', 'vipUntil']) {
          const value = row[field];
          if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value)) row[field] = value + 'Z';
        }
      }
      return rows as T[];
    };

    const rawChapters = asArr<Chapter & { rawImages: unknown }>(outer.chapters);
    const chapters = rawChapters.map((c) => {
      let imgs: string[] = [];
      try {
        const parsedImgs = asArr<{ ImageUrl: string }>(c.rawImages);
        imgs = parsedImgs.map(x => x.ImageUrl).filter(Boolean);
      } catch {}
      return {
        id: c.id,
        storyId: c.storyId,
        chapterIndex: c.chapterIndex,
        title: c.title,
        content: c.content || '',
        images: imgs,
        priceCoins: c.priceCoins,
        createdAt: c.createdAt,
      };
    });

    return {
      users: asArr(outer.users),
      wallets: asArr(outer.wallets),
      stories: asArr(outer.stories),
      chapters,
      unlockedChapters: asArr(outer.unlockedChapters),
      orders: asArr<Order & { tipDetailsJson?: string }>(outer.orders).map(({ tipDetailsJson, ...order }) => ({
        ...order,
        tipDetails: tipDetailsJson ? JSON.parse(tipDetailsJson) : undefined,
      })),
      chapterTips: asArr(outer.chapterTips),
      luckyWheelHistory: asArr(outer.luckyWheelHistory),
      luckyWheelSettings: outer.luckyWheelSettings ? JSON.parse(outer.luckyWheelSettings) : undefined,
      comments: asArr<Comment & { likedByJson?: string }>(outer.comments).map(({ likedByJson, ...comment }) => ({
        ...comment,
        likedBy: likedByJson ? JSON.parse(likedByJson) : undefined,
      })),
      feedback: asArr(outer.feedback),
      supportConversations: asArr(outer.supportConversations),
      supportMessages: asArr(outer.supportMessages),
      analytics: asArr(outer.analytics),
      checkins: asArr(outer.checkins),
      readerIdentityAliases: asArr(outer.readerIdentityAliases),
    };
  } finally {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
  }
}
