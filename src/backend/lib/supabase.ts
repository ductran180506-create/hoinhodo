// Stub tương thích nội bộ sau khi gỡ bỏ hoàn toàn Supabase khỏi dự án.
// Mọi lời gọi .from(...), .storage, .auth.admin đều trả về kết quả rỗng an toàn (0 network calls),
// để toàn bộ Controllers và Services sử dụng 100% dữ liệu từ Local Repository (data.json / SQL Server).

type LegacyTables = {
  users: { id: string; phone?: string; balance?: number; vip_until?: string };
  transactions: { user_id: string; payment_code?: string; amount_vnd: number; coins?: number; created_at: string };
  stories: { description?: string };
  chapters: Record<string, unknown>;
  analytics: { id: string; user_id?: string };
  comments: { id: string; story_id: string; chapter_index: number; user_id: string; user_name: string;
    user_avatar?: string; content: string; likes: number; liked_by?: string[]; created_at: string };
  feedback: { id: string; type: string; content: string; contact?: string; image_url?: string;
    user_id?: string; user_name?: string; status: string; created_at: string };
};

type LegacyAuthUser = { id: string; email?: string; user_metadata?: { vip_until?: string } };

export interface QueryResult<T> {
  data: T | null;
  error: { message: string; code?: string } | null;
  count: number | null;
}

export interface QueryBuilder<T> extends PromiseLike<QueryResult<T[]>> {
  select: (...args: unknown[]) => QueryBuilder<T>;
  insert: (...args: unknown[]) => Promise<QueryResult<T[]>>;
  upsert: (...args: unknown[]) => Promise<QueryResult<T[]>>;
  update: (...args: unknown[]) => QueryBuilder<T>;
  delete: (...args: unknown[]) => QueryBuilder<T>;
  eq: (...args: unknown[]) => QueryBuilder<T>;
  neq: (...args: unknown[]) => QueryBuilder<T>;
  gt: (...args: unknown[]) => QueryBuilder<T>;
  gte: (...args: unknown[]) => QueryBuilder<T>;
  lt: (...args: unknown[]) => QueryBuilder<T>;
  lte: (...args: unknown[]) => QueryBuilder<T>;
  like: (...args: unknown[]) => QueryBuilder<T>;
  ilike: (...args: unknown[]) => QueryBuilder<T>;
  in: (...args: unknown[]) => QueryBuilder<T>;
  order: (...args: unknown[]) => QueryBuilder<T>;
  limit: (...args: unknown[]) => QueryBuilder<T>;
  range: (...args: unknown[]) => QueryBuilder<T>;
  single: () => Promise<QueryResult<T>>;
  maybeSingle: () => Promise<QueryResult<T>>;
}

function createNoopQueryBuilder<T>(): QueryBuilder<T> {
  const emptySingle: Promise<QueryResult<T>> = Promise.resolve({ data: null, error: null, count: 0 });
  const emptyList: Promise<QueryResult<T[]>> = Promise.resolve({ data: [], error: null, count: 0 });

  const builder: QueryBuilder<T> = {
    select: () => builder,
    insert: () => emptyList,
    upsert: () => emptyList,
    update: () => builder,
    delete: () => builder,
    eq: () => builder,
    neq: () => builder,
    gt: () => builder,
    gte: () => builder,
    lt: () => builder,
    lte: () => builder,
    like: () => builder,
    ilike: () => builder,
    in: () => builder,
    order: () => builder,
    limit: () => builder,
    range: () => builder,
    single: () => emptySingle,
    maybeSingle: () => emptySingle,
    then: (onFulfilled, onRejected) => emptyList.then(onFulfilled, onRejected),
  };
  return builder;
}

const noopClient = {
  from: <K extends keyof LegacyTables>(_table: K): QueryBuilder<LegacyTables[K]> => createNoopQueryBuilder(),
  rpc: async (_fn: string, _params?: Record<string, unknown>) => ({ data: null, error: null }),
  storage: {
    from: (_bucket: string) => ({
      upload: async (..._args: unknown[]) => ({ data: null, error: { message: 'Local disk storage enabled' } }),
      download: async (_path: string) => ({ data: null as Blob | null, error: { message: 'Local disk storage enabled' } }),
      getPublicUrl: (_path: string) => ({ data: { publicUrl: '' } }),
      list: async (..._args: unknown[]) => ({ data: [] as { name: string }[], error: null }),
    }),
  },
  auth: {
    admin: {
      listUsers: async (..._args: unknown[]) => ({ data: { users: [] as LegacyAuthUser[], total: 0 }, error: null }),
      getUserById: async (_id: string) => ({ data: { user: null as LegacyAuthUser | null }, error: null }),
      updateUserById: async (..._args: unknown[]) => ({ data: { user: null as LegacyAuthUser | null }, error: null }),
    },
  },
};

export const supabase = noopClient;
export const supabaseAdmin = noopClient;
export { toCdnUrl, toCdnUrls } from '@/shared/cdn';
