import { vi } from "vitest";

type TableState = {
  profile?: { plan_tier: "free" | "starter" | "pro" | "commish" };
  leagueCount?: number;
  insertError?: string | null;
  updateError?: string | null;
};

export type FakeCalls = {
  inserts: Array<{ table: string; rows: unknown }>;
  upserts: Array<{ table: string; rows: unknown; onConflict?: string }>;
  updates: Array<{ table: string; patch: unknown; where: Record<string, unknown> }>;
  deletes: Array<{ table: string; where: Record<string, unknown> }>;
};

/**
 * Build a chainable Supabase mock. Tests configure per-table responses via
 * `state`, and can inspect mutations via the returned `calls` object.
 */
export function makeFakeSupabase(opts: {
  user: { id: string; email?: string } | null;
  tables?: Record<string, TableState>;
} = { user: null }) {
  const calls: FakeCalls = {
    inserts: [],
    upserts: [],
    updates: [],
    deletes: [],
  };

  function tableBuilder(table: string) {
    const state = opts.tables?.[table] ?? {};
    const where: Record<string, unknown> = {};
    let headMode = false;
    const chain = {
      select: (_: string = "*", opts2?: { count?: string; head?: boolean }) => {
        headMode = !!opts2?.head;
        return chain;
      },
      insert: (rows: unknown) => {
        calls.inserts.push({ table, rows });
        return Promise.resolve({ error: state.insertError ? { message: state.insertError } : null });
      },
      upsert: (rows: unknown, opts2?: { onConflict?: string }) => {
        calls.upserts.push({ table, rows, onConflict: opts2?.onConflict });
        return Promise.resolve({ error: null });
      },
      update: (patch: unknown) => {
        const updateChain = {
          eq: (col: string, value: unknown) => {
            where[col] = value;
            return {
              eq: (col2: string, v2: unknown) => {
                where[col2] = v2;
                calls.updates.push({ table, patch, where: { ...where } });
                return Promise.resolve({ error: state.updateError ? { message: state.updateError } : null });
              },
              then: (res: (v: unknown) => unknown) => {
                calls.updates.push({ table, patch, where: { ...where } });
                return res({ error: state.updateError ? { message: state.updateError } : null });
              },
            };
          },
        };
        return updateChain;
      },
      delete: () => {
        const deleteChain = {
          eq: (col: string, value: unknown) => {
            where[col] = value;
            const result = { error: null as unknown };
            const step = {
              eq: (col2: string, v2: unknown) => {
                where[col2] = v2;
                calls.deletes.push({ table, where: { ...where } });
                return Promise.resolve(result);
              },
              then: (
                resolve: (v: unknown) => unknown,
                reject?: (e: unknown) => unknown,
              ) => {
                calls.deletes.push({ table, where: { ...where } });
                return Promise.resolve(result).then(resolve, reject);
              },
            };
            return step;
          },
        };
        return deleteChain;
      },
      eq: (col: string, value: unknown) => {
        where[col] = value;
        return chain;
      },
      neq: (col: string, value: unknown) => {
        where[`neq:${col}`] = value;
        return chain;
      },
      single: () =>
        Promise.resolve({ data: (state.profile ?? null) as unknown, error: null }),
      maybeSingle: () =>
        Promise.resolve({ data: (state.profile ?? null) as unknown, error: null }),
      returns: () => chain,
      order: () => chain,
      limit: () => chain,
      in: () => chain,
      gte: () => chain,
      not: () => chain,
      // When the query was started with { head: true, count: ... }, awaiting
      // the chain should resolve to the count shape. Otherwise we leave it as
      // a thenable that yields { data: null } (not typically awaited in prod).
      then: (
        resolve: (v: unknown) => unknown,
        reject?: (e: unknown) => unknown,
      ) => {
        const value = headMode
          ? { count: state.leagueCount ?? 0, error: null }
          : { data: null, error: null };
        return Promise.resolve(value).then(resolve, reject);
      },
    };
    return chain;
  }

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: opts.user } }),
    },
    from: (table: string) => tableBuilder(table),
  };

  return { client, calls };
}
