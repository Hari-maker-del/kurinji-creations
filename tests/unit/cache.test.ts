import { describe, expect, it, vi } from "vitest";

// Minimal stand-in for Next's data cache: memoises successful calls by key.
vi.mock("next/cache", () => ({
  unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => {
    const store = new Map<string, R>();
    return async (...args: A) => {
      const key = JSON.stringify(args);
      if (store.has(key)) return store.get(key)!;
      const value = await fn(...args);
      store.set(key, value);
      return value;
    };
  },
}));

const { cacheOrDefault, cacheSuccess } = await import("@/lib/cache");
const opts = { revalidate: 60, tags: ["t"] };

describe("cacheSuccess", () => {
  it("does not cache failed results", async () => {
    let calls = 0;
    const read = cacheSuccess(async () => (++calls === 1 ? { ok: false } : { ok: true, n: calls }), ["k"], opts, (r) => !r.ok);
    expect(await read()).toEqual({ ok: false });
    expect(await read()).toEqual({ ok: true, n: 2 });
    expect(await read()).toEqual({ ok: true, n: 2 }); // now cached
    expect(calls).toBe(2);
  });
});

describe("cacheOrDefault", () => {
  it("returns the fallback on error without caching it", async () => {
    let calls = 0;
    const read = cacheOrDefault(async () => { if (++calls === 1) throw new Error("down"); return "live"; }, ["k2"], opts, "fallback");
    expect(await read()).toBe("fallback");
    expect(await read()).toBe("live");
  });
});
