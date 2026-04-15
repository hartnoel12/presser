import { describe, it, expect, vi, afterEach } from "vitest";
import { getCachedNFLPlayers } from "@/lib/sleeper";

afterEach(() => vi.unstubAllGlobals());

function fakeAdmin(opts: {
  cached?: { data: unknown; updated_at: string } | null;
  onUpsert?: (row: { id: string; data: unknown; updated_at: string }) => void;
}) {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: opts.cached ?? null }),
        }),
      }),
      upsert: async (row: { id: string; data: unknown; updated_at: string }) => {
        opts.onUpsert?.(row);
        return { error: null };
      },
    }),
  };
}

describe("getCachedNFLPlayers", () => {
  it("returns cached data when fresh", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const out = await getCachedNFLPlayers(
      fakeAdmin({
        cached: { data: { p1: { full_name: "Cached" } }, updated_at: recent },
      }),
    );
    expect(out.p1).toBeDefined();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("re-fetches when cache is older than the stale threshold", async () => {
    const stale = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    let upserted: unknown = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ p2: { full_name: "Fresh" } }), {
          status: 200,
        }),
      ),
    );
    const out = await getCachedNFLPlayers(
      fakeAdmin({
        cached: { data: { p1: { full_name: "Stale" } }, updated_at: stale },
        onUpsert: (row) => (upserted = row),
      }),
    );
    expect(out.p2).toBeDefined();
    expect(upserted).toMatchObject({ id: "nfl" });
  });

  it("forceRefresh skips cache read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ p3: { full_name: "Forced" } }), {
          status: 200,
        }),
      ),
    );
    const out = await getCachedNFLPlayers(fakeAdmin({}), {
      forceRefresh: true,
    });
    expect(out.p3).toBeDefined();
  });

  it("falls back to fetch when no cached row exists", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ p4: { full_name: "First" } }), {
          status: 200,
        }),
      ),
    );
    const out = await getCachedNFLPlayers(fakeAdmin({ cached: null }));
    expect(out.p4).toBeDefined();
  });
});
