import "server-only";
import { unstable_cache } from "next/cache";

class UncacheableResult<T> extends Error {
  constructor(readonly result: T) {
    super("uncacheable result");
  }
}

/**
 * unstable_cache that never stores failed reads: a brief database outage
 * must not keep serving "unavailable" pages after the database recovers.
 */
export function cacheSuccess<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  keyParts: string[],
  options: { revalidate: number; tags: string[] },
  isFailure: (result: R) => boolean,
): (...args: A) => Promise<R> {
  const cached = unstable_cache(
    async (...args: A) => {
      const result = await fn(...args);
      if (isFailure(result)) throw new UncacheableResult(result);
      return result;
    },
    keyParts,
    options,
  );
  return async (...args: A) => {
    try {
      return await cached(...args);
    } catch (error) {
      if (error instanceof UncacheableResult) return error.result as R;
      throw error;
    }
  };
}

/**
 * For reads that throw on failure: the error is not cached and the caller
 * gets `fallback` (e.g. default settings) for this request only.
 */
export function cacheOrDefault<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  keyParts: string[],
  options: { revalidate: number; tags: string[] },
  fallback: R,
): (...args: A) => Promise<R> {
  const cached = unstable_cache(fn, keyParts, options);
  return async (...args: A) => {
    try {
      return await cached(...args);
    } catch {
      return fallback;
    }
  };
}
