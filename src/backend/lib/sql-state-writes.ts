import type { AnalyticsEvent } from '@/shared/types';
import { orderQrSeconds } from '@/shared/admin-order-status';
import { runSqlJson, runSqlSync, sqlText } from './mssql';

import type { DatabaseSchema } from '@/backend/repositories/db';

type SourceRow = Record<string, unknown>;
type SqlRow = Record<string, string>;
type Snapshot = Map<string, Map<string, SqlRow>>;

const str = (value: unknown) => typeof value === 'string' ? sqlText(value) : 'NULL';
const nullable = (value: unknown) => value === '' ? "N''" : str(value);
const int = (value: unknown) => Number.isFinite(Number(value)) ? String(Math.trunc(Number(value))) : '0';
const bit = (value: unknown) => value ? '1' : '0';
const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z?$/.test(value)
  ? `CONVERT(datetime2, '${value.replace(/Z$/, '')}', 126)` : 'NULL';
const json = (value: unknown) => value === undefined ? 'NULL' : str(JSON.stringify(value));

const tables: { table: string; source: Exclude<keyof DatabaseSchema, 'luckyWheelSettings'>; key?: string; fields: (row: SourceRow) => SqlRow }[] = [
  { table: 'Users', source: 'users', fields: u => ({
    Id: str(u.id), Phone: str(u.phone), Pin: str(u.pin), Name: str(u.name), Email: str(u.email), Role: str(u.role || 'user'),
    IsVip: bit(typeof u.vipUntil === 'string' && Date.parse(u.vipUntil) > Date.now()), VipUntil: date(u.vipUntil), CreatedAt: date(u.createdAt),
  }) },
  { table: 'Stories', source: 'stories', fields: s => ({
    Id: str(s.id), Code: str(s.code), Title: str(s.title), Slug: str(s.slug), Genre: str(s.genre), Summary: nullable(s.summary),
    CoverImage: str(s.coverImage), Views: int(s.views), Status: str(s.status || 'ongoing'), ChaptersCount: int(s.chaptersCount), CreatedAt: date(s.createdAt),
  }) },
  { table: 'Chapters', source: 'chapters', fields: c => ({
    Id: str(c.id), StoryId: str(c.storyId), ChapterIndex: int(c.chapterIndex), Title: str(c.title),
    PriceCoins: int(c.priceCoins), SlidesCount: int(Array.isArray(c.images) ? c.images.length : 0), Content: nullable(c.content), CreatedAt: date(c.createdAt),
  }) },
  { table: 'Wallets', source: 'wallets', key: 'UserId', fields: w => ({
    UserId: str(w.userId), Balance: int(w.balance), UpdatedAt: date(w.updatedAt),
  }) },
  { table: 'ReaderCheckins', source: 'checkins', fields: c => ({
    Id: str(c.id), UserId: str(c.userId), Day: str(c.day), Streak: int(c.streak), Reward: int(c.reward),
  }) },
  { table: 'UnlockedChapters', source: 'unlockedChapters', fields: g => ({
    Id: str(g.id), UserId: str(g.userId), ChapterId: str(g.chapterId), StoryId: str(g.storyId), UnlockedAt: date(g.unlockedAt),
  }) },
  { table: 'Orders', source: 'orders', fields: o => ({
    Id: str(o.id), OrderCode: str(o.orderCode), UserId: str(o.userId), PackageType: str(o.packageType), AmountVnd: int(o.amountVnd),
    CoinsReceived: int(o.coinsReceived), VipDaysReceived: int(o.vipDaysReceived), Status: str(o.status), UserName: str(o.userName),
    UserEmail: str(o.userEmail), UserPhone: str(o.userPhone), BankDescription: str(o.bankDescription), CreatedAt: date(o.createdAt),
    CompletedAt: date(o.completedAt), PaymentEmailId: str(o.paymentEmailId), TipDetailsJson: json(o.tipDetails),
  }) },
  { table: 'ChapterTips', source: 'chapterTips', fields: t => ({
    Id: str(t.id), StoryId: str(t.storyId), ChapterIndex: int(t.chapterIndex), UserId: str(t.userId), UserName: str(t.userName || 'Độc giả'),
    AmountCoins: int(t.amountCoins), AmountVnd: int(t.amountVnd), Message: str(t.message), IsPrivate: bit(t.isPrivate), OrderCode: str(t.orderCode), CreatedAt: date(t.createdAt),
  }) },
  { table: 'LuckyWheelSpins', source: 'luckyWheelHistory', fields: s => ({
    Id: str(s.id), UserId: str(s.userId), UserName: str(s.userName), SpinType: str(s.spinType || 'free'), CostCoins: int(s.costCoins),
    PrizeId: int(s.prizeId), PrizeLabel: str(s.prizeLabel), PrizeType: str(s.prizeType || 'none'), PrizeValue: int(s.prizeValue), CreatedAt: date(s.createdAt),
  }) },
  { table: 'Comments', source: 'comments', fields: c => ({
    Id: str(c.id), StoryId: str(c.storyId), ChapterIndex: int(c.chapterIndex || 1), UserId: str(c.userId), UserName: str(c.userName || 'Độc giả'),
    Content: nullable(c.content), Likes: int(c.likes), LikedByJson: json(c.likedBy), CreatedAt: date(c.createdAt),
  }) },
  { table: 'Feedbacks', source: 'feedback', fields: f => ({
    Id: str(f.id), Type: str(f.type || 'other'), Content: nullable(f.content), Contact: str(f.contact), ImageUrl: str(f.imageUrl),
    UserId: str(f.userId), UserName: str(f.userName), Status: str(f.status || 'new'), CreatedAt: date(f.createdAt),
  }) },
  { table: 'SupportConversations', source: 'supportConversations', fields: c => ({
    Id: str(c.id), UserId: str(c.userId), UserName: str(c.userName), UserContact: str(c.userContact), LastMessage: nullable(c.lastMessage),
    LastSender: str(c.lastSender || 'user'), UnreadAdmin: int(c.unreadAdmin), UnreadUser: int(c.unreadUser), UpdatedAt: date(c.updatedAt),
  }) },
  { table: 'SupportMessages', source: 'supportMessages', fields: m => ({
    Id: str(m.id), ConversationId: str(m.conversationId), Sender: str(m.sender), Content: nullable(m.content), ImageUrl: str(m.imageUrl), CreatedAt: date(m.createdAt),
  }) },
];

const lock = `DECLARE @lock int;
EXEC @lock = sys.sp_getapplock @Resource = N'CarrotStoryState', @LockMode = 'Exclusive', @LockTimeout = 5000;
IF @lock < 0 THROW 50001, 'State lock unavailable', 1;`;

export function snapshotSqlState(data: DatabaseSchema): Snapshot {
  const snapshot: Snapshot = new Map();
  for (const spec of tables) {
    const rows = new Map<string, SqlRow>();
    for (const record of data[spec.source] || []) {
      const values = spec.fields({ ...record });
      rows.set(values[spec.key || 'Id'], values);
    }
    snapshot.set(spec.table, rows);
  }
  snapshot.set('ChapterImages', new Map((data.chapters || []).map(c => [
    str(c.id), { StoryId: str(c.storyId), Images: JSON.stringify(c.images || []) },
  ])));
  snapshot.set('ReaderSettings', new Map([[ "N'lucky-wheel'", { Id: "N'lucky-wheel'", Value: json(data.luckyWheelSettings) } ]]));
  return snapshot;
}

function insert(table: string, values: SqlRow): string {
  return `INSERT dbo.${table} (${Object.keys(values).map(c => `[${c}]`).join(',')}) VALUES (${Object.values(values).join(',')});`;
}

function changes(old: SqlRow, next: SqlRow): string[] {
  return Object.keys(next).filter(column => old[column] !== next[column]);
}

export function commitSqlState(previous: Snapshot, next: Snapshot): void {
  const statements: string[] = [];
  for (const spec of [...tables].reverse()) {
    const key = spec.key || 'Id';
    for (const [id, old] of Array.from(previous.get(spec.table)!)) {
      if (next.get(spec.table)!.has(id)) continue;
      // Business records can only be removed by an operation that explicitly removed this row.
      const guards = spec.table === 'Orders' ? ` AND Status = ${old.Status} AND Status <> 'completed'` : '';
      statements.push(`DELETE dbo.${spec.table} WHERE [${key}]=${id}${guards}; IF @@ROWCOUNT <> 1 THROW 50001, 'Stale delete', 1;`);
    }
  }
  for (const spec of tables) {
    const key = spec.key || 'Id';
    for (const [id, row] of Array.from(next.get(spec.table)!)) {
      const old = previous.get(spec.table)!.get(id);
      if (!old) {
        if (spec.table === 'Orders') {
          statements.push(`IF EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderCode=${row.OrderCode}) THROW 50001, 'Duplicate order code', 1;`);
          if (row.Status === "N'pending'" && row.PackageType !== "N'TIP_COFFEE'" && Number(row.AmountVnd) > 0) {
            statements.push(`IF EXISTS (SELECT 1 FROM dbo.Orders WHERE UserId=${row.UserId} AND PackageType <> 'TIP_COFFEE'
              AND AmountVnd > 0 AND Status IN ('pending','processing')
              AND CreatedAt > DATEADD(second, -${orderQrSeconds}, ${row.CreatedAt})) THROW 50001, 'Active recharge code already exists', 1;`);
          }
        }
        if (spec.table === 'UnlockedChapters') {
          statements.push(`IF EXISTS (SELECT 1 FROM dbo.UnlockedChapters WHERE UserId=${row.UserId} AND (StoryId=${row.StoryId} OR ChapterId=${row.ChapterId})) THROW 50001, 'Story already unlocked', 1;`);
        }
        if (spec.table === 'LuckyWheelSpins' && row.SpinType === "N'free'") {
          statements.push(`IF EXISTS (SELECT 1 FROM dbo.LuckyWheelSpins WHERE UserId=${row.UserId} AND SpinType='free' AND CONVERT(date, DATEADD(hour, 7, CreatedAt))=CONVERT(date, DATEADD(hour, 7, ${row.CreatedAt}))) THROW 50001, 'Free spin already used', 1;`);
        }
        statements.push(insert(spec.table, row));
        continue;
      }
      const columns = changes(old, row).filter(column => column !== 'IsVip' || old.VipUntil !== row.VipUntil);
      if (!columns.length) continue;
      const compared = columns.filter(column => column !== 'IsVip');
      const guard = compared.map(c => old[c] === 'NULL' ? `[${c}] IS NULL` : `[${c}]=${old[c]}`).join(' AND ');
      statements.push(`UPDATE dbo.${spec.table} SET ${columns.map(c => `[${c}]=${row[c]}`).join(',')} WHERE [${key}]=${id} AND ${guard}; IF @@ROWCOUNT <> 1 THROW 50001, 'Stale update', 1;`);
    }
  }
  for (const [chapterId, imageSet] of Array.from(next.get('ChapterImages')!)) {
    const old = previous.get('ChapterImages')!.get(chapterId);
    if (old && old.Images === imageSet.Images && old.StoryId === imageSet.StoryId) continue;
    if (old) statements.push(`DELETE dbo.ChapterImages WHERE ChapterId=${chapterId};`);
    const images: string[] = JSON.parse(imageSet.Images);
    for (const [index, url] of Array.from(images.entries())) {
      statements.push(insert('ChapterImages', {
        Id: 'CONVERT(nvarchar(150), NEWID())', ChapterId: chapterId, StoryId: imageSet.StoryId,
        SlideOrder: String(index + 1), ImageUrl: str(url),
      }));
    }
  }
  const settingsKey = "N'lucky-wheel'";
  const settings = next.get('ReaderSettings')!.get(settingsKey)!;
  if (settings.Value !== previous.get('ReaderSettings')!.get(settingsKey)!.Value) {
    statements.push(`UPDATE dbo.ReaderSettings SET [Value]=${settings.Value} WHERE Id=${settingsKey}; IF @@ROWCOUNT=0 ${insert('ReaderSettings', settings)}`);
  }
  if (statements.length) runSqlSync(['BEGIN TRAN;', lock, ...statements, 'COMMIT;'].join('\n'));
}

const pendingAnalytics = new Map<string, AnalyticsEvent>();
let analyticsTimer: ReturnType<typeof setTimeout> | undefined;

export function queueAnalyticsWrite(event: AnalyticsEvent): void {
  pendingAnalytics.set(event.id, event);
  if (pendingAnalytics.size > 1000) pendingAnalytics.delete(pendingAnalytics.keys().next().value!);
  if (analyticsTimer) return;

  analyticsTimer = setTimeout(() => {
    analyticsTimer = undefined;
    const events = Array.from(pendingAnalytics.values());
    pendingAnalytics.clear();
    const statements = events.map(e => {
      const fields = { Id: str(e.id), Path: str(e.path || '/'), StoryId: str(e.storyId), StoryTitle: str(e.storyTitle),
        Referrer: str(e.referrer), Device: str(e.device), UserId: str(e.userId), CreatedAt: date(e.createdAt) };
      return `UPDATE dbo.AnalyticsEvents WITH (UPDLOCK, SERIALIZABLE) SET ${Object.entries(fields).filter(([name]) => name !== 'Id').map(([name, value]) => `[${name}]=${value}`).join(',')} WHERE Id=${fields.Id}; IF @@ROWCOUNT=0 ${insert('AnalyticsEvents', fields)}`;
    });
    void runSqlJson(['BEGIN TRAN;', ...statements, 'COMMIT;'].join('\n')).catch(() => {
      console.error('[MSSQL] Không lưu được lượt truy cập');
    });
  }, 1000);
  analyticsTimer.unref?.();
}
