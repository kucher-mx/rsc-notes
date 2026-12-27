type CacheEntry = {
  value: unknown;
  freshUntil: number;
  staleUntil: number;
  refreshPromise?: Promise<CacheResult<unknown>>;
};

type CacheResult<T> = {
  value: T;
  freshUntil: number | null;
};

// A stale value remains usable for one hour after its fresh deadline.
const STALE_WHILE_REVALIDATE_MS = 60 * 60 * 1000;

/**
 * Shares public SSR resources across requests in one Node process.
 * Fresh data is used until its API deadline.
 * Stale data can be used for one more hour while a background request refreshes it.
 * A miss goes back to the SSR handler, which checks the request policy before storing new data.
 *
 * @example
 * A resource expires at 12:00. A read at 12:01 gets the old value and starts
 * one refresh. Another read during that refresh gets the same old value.
 * After 13:00, the old value is no longer returned.
 */
class NodeProcessDataCache {
  private readonly entries = new Map<string, CacheEntry>();

  /**
   * Returns fresh or stale data, starting one refresh for stale data.
   * Returns `undefined` when no usable entry remains.
   */
  get<T>(key: string, loadData: () => Promise<CacheResult<T>>): CacheResult<T> | undefined {
    const entry = this.entries.get(key);

    // A cold cache miss is fetched by the SSR handler, after it knows the request policy.
    if (!entry) return undefined;

    const now = Date.now();

    // Stale data is no longer a valid fallback after the stale-while-revalidate window ends.
    if (now >= entry.staleUntil) {
      this.entries.delete(key);
      return undefined;
    }

    // Start one refresh for this stale entry; other reads keep using its old value.
    if (now >= entry.freshUntil && !entry.refreshPromise) {
      const refreshPromise = loadData().then(result => {
        // Do not let this old refresh replace a newer entry written by SSR.
        if (this.entries.get(key) === entry) this.set(key, result);
        return result;
      });

      entry.refreshPromise = refreshPromise;

      // Clear only this refresh after either outcome so a later stale read can retry.
      void refreshPromise.then(
        () => {
          if (entry.refreshPromise === refreshPromise) delete entry.refreshPromise;
        },
        () => {
          if (entry.refreshPromise === refreshPromise) delete entry.refreshPromise;
        },
      );
    }

    // Return the saved data and its expiry; if the data is old, SSR will not cache the page.
    return { value: entry.value as T, freshUntil: entry.freshUntil };
  }

  /**
   * Stores only public responses whose `max-age` has not already elapsed.
   * */
  set<T>(key: string, { value, freshUntil }: CacheResult<T>): void {
    // Responses without a future expiry remain valid for this request, but not for the Node process.
    if (freshUntil === null || freshUntil <= Date.now()) {
      this.entries.delete(key);
      return;
    }

    // The stale window begins at the API-provided deadline; it never starts over after a refresh.
    this.entries.set(key, {
      value,
      freshUntil,
      staleUntil: freshUntil + STALE_WHILE_REVALIDATE_MS,
    });
  }
}

export const nodeProcessDataCache = new NodeProcessDataCache();
