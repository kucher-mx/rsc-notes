// utils
import { unknownToError } from './errors';
import { DataCacheLogger } from './data-cache.logger';

// types
import type { DataRequest } from './use-request';

/**
 * `process-cache` is shared by Node requests and stays in browser memory.
 * `request-cache` is request-local on Node and owner-retained in the browser.
 */
export type DataCachePolicy = 'process-cache' | 'request-cache';

/**
 * Only successful SSR results carry a cache policy. Failures preserve the initial UI during hydration.
 */
export type DataCacheSnapshot = Array<
  | Readonly<{
      key: string;
      status: 'resolved';
      value: unknown;
      policy: DataCachePolicy;
    }>
  | Readonly<{
      key: string;
      status: 'rejected';
      error: unknown;
    }>
>;

/**
 * One cache item holds mutable cache metadata and its immutable request state.
 */
export type CacheItem<TValue = unknown> = {
  owners: Set<symbol>;
  lastUsedAt: number;
  listeners: Set<() => void>;
  keepAliveGroup?: string;
  methodKey?: string;
  isInvalidated?: boolean;
  state?: Readonly<
    { cachePolicy?: DataCachePolicy } & (
      | {
          status: 'pending';
          promise: Promise<{ value: TValue } | { error: unknown }>;
        }
      | {
          status: 'resolved';
          data: TValue;
          promise?: Promise<{ value: TValue } | { error: unknown }>;
        }
      | {
          status: 'rejected';
          error: unknown;
          promise?: Promise<{ value: TValue } | { error: unknown }>;
        }
    )
  >;
};

type Options = Readonly<{
  executeRequest: <TValue>(
    key: string,
    request: DataRequest<TValue, DataCachePolicy>,
  ) => Promise<Readonly<{ value: TValue; cachePolicy: DataCachePolicy }>>;
  unusedDataRetentionMs?: number;
}>;

/**
 * Keeps one request state per cache key and notifies subscribed readers when it changes.
 * Feature code accesses cached data through hooks such as `usePreloadData`, `useData`,
 * `useRefreshData` and `useInvalidateData`. Keep instance calls inside cache and runtime
 * infrastructure so features stay independent of entry lifetimes and subscription rules.
 *
 * On an initial load, `load` publishes a pending promise before running the request.
 * Preloads share active work and reuse settled results. Each explicit refresh waits
 * for the same key to settle, then starts its own request. Successful data stays
 * readable during a refresh. Retrying an error keeps that error readable until the retry
 * finishes. If a refresh fails, its caller receives the error and any previous
 * successful data remains cached.
 *
 * Readers access state through `getCacheData` and `subscribeToChanges`; reading does
 * not retain an entry. A preload calls `registerOwner` after it commits and releases
 * ownership when its key changes or it unmounts. In the browser, active requests and
 * owned entries are protected from cleanup. `process-cache` entries remain available
 * for the lifetime of the instance. Unowned `request-cache` entries can expire after
 * the retention period; cleanup runs when a later request starts work, without a timer.
 * `keepRecentRequests` can also protect recently used entries from cleanup.
 *
 * On the server, each render uses its own instance. `waitForPendingRequests` includes
 * preloads that no reader has accessed. Once they settle, `getCacheSnapshot` captures
 * successful results with known policies and all failures. The browser can restore that snapshot
 * into its own instance without replacing entries that already have a state.
 */
export class DataCache {
  private readonly records = new Map<string, CacheItem>();
  private readonly executeRequest: Options['executeRequest'];
  private readonly unusedDataRetentionMs: Options['unusedDataRetentionMs'];
  private readonly DEV_LOGGER = new DataCacheLogger();

  /**
   * Creates an empty cache with a request runner and optional cleanup delay.
   * Without the delay, SSR keeps entries for the whole render.
   */
  constructor({ executeRequest, unusedDataRetentionMs }: Options) {
    this.executeRequest = executeRequest;
    this.unusedDataRetentionMs = unusedDataRetentionMs;
  }

  /**
   * Creates metadata for a key before it has request state.
   */
  private createCacheItem<TValue>(): CacheItem<TValue> {
    return {
      listeners: new Set(),
      owners: new Set(),
      lastUsedAt: Date.now(),
    };
  }

  /**
   * Defers notification past the current load call and skips listeners that unsubscribe.
   */
  private notifyListeners(key: string): void {
    queueMicrotask(() => this.records.get(key)?.listeners.forEach(listener => listener()));
  }

  /**
   * Unmarks old requests in a method group so normal cleanup can remove them.
   */
  private removeKeepAliveFromExcessRequests(
    keepAliveGroup: string,
    keepRecentRequests: number,
  ): void {
    // `load` moves a used key to the end, so the first matching items are oldest.
    const excessKeepAliveGroupCacheItems = [...this.records.values()]
      .filter(cacheItem => cacheItem.keepAliveGroup === keepAliveGroup)
      .slice(0, -keepRecentRequests);

    for (const cacheItem of excessKeepAliveGroupCacheItems) {
      cacheItem.keepAliveGroup = undefined;
    }
  }

  /**
   * Returns the current state for a key, or undefined when it is missing.
   * Only reads the map: it does not load data or change how long it stays cached.
   */
  getCacheData<TValue = unknown>(key: string): CacheItem<TValue>['state'] {
    return this.records.get(key)?.state as CacheItem<TValue>['state'];
  }

  /**
   * Watches one loaded key without owning its data; throws if it was not preloaded.
   */
  subscribeToChanges(key: string, listener: () => void): () => void {
    const cacheItem = this.records.get(key);
    if (!cacheItem?.state) throw new Error(`Request is not preloaded: ${key}`);

    cacheItem.listeners.add(listener);

    return () => {
      if (!cacheItem.listeners.delete(listener)) return;
      // A key with no state, owners, or listeners has nothing left to keep.
      if (!cacheItem.state && cacheItem.owners.size === 0 && cacheItem.listeners.size === 0) {
        this.records.delete(key);
      }
    };
  }

  /**
   * Holds a loaded key for a mounted preload; throws if it was not preloaded.
   * Returns a function that releases it.
   * The last release starts a new cleanup grace period.
   */
  registerOwner(key: string): () => void {
    const cacheItem = this.records.get(key);
    if (!cacheItem?.state) throw new Error(`Request is not preloaded: ${key}`);

    // A unique token lets each preload release only its own claim.
    const owner = Symbol();
    cacheItem.owners.add(owner);

    return () => {
      if (!cacheItem.owners.delete(owner)) return;
      // Start the grace period only after the last mounted preload leaves.
      if (cacheItem.owners.size === 0) cacheItem.lastUsedAt = Date.now();
      // Drop an empty key when no reader or owner still needs it.
      if (!cacheItem.state && cacheItem.owners.size === 0 && cacheItem.listeners.size === 0) {
        this.records.delete(key);
      }
    };
  }

  /**
   * Marks all variants of these methods stale without interrupting mounted readers.
   */
  invalidateMethods(...methodKeys: string[]): void {
    for (const item of this.records.values()) {
      if (!item.methodKey || !methodKeys.includes(item.methodKey)) continue;
      item.isInvalidated = true;
    }
  }

  /**
   * Returns cached data, shares running work, or starts a request.
   * Its promise resolves with `{ value }` or `{ error }` so SSR can await every request.
   * Failed refresh keeps old data while returning its error to the caller.
   * Only the call starting an attempt supplies its error callback; cache hits and
   * callers sharing active work do not register another handler.
   */
  // oxlint-disable-next-line complexity
  load<TValue>(
    request: DataRequest<TValue, DataCachePolicy>,
    options: Readonly<{
      bypassCache?: boolean;
      keepRecentRequests?: 2 | 3 | 4 | 5;
      onError?: (error: Error) => void;
    }> = {},
  ): Promise<{ value: TValue } | { error: unknown }> {
    const { bypassCache = false, keepRecentRequests, onError } = options;

    // A new request creates its item; Map.set keeps the position of an existing key.
    const cacheItem =
      (this.records.get(request.cacheKey) as CacheItem<TValue> | undefined) ??
      this.createCacheItem<TValue>();
    this.records.set(request.cacheKey, cacheItem);
    cacheItem.methodKey = request.methodKey;

    // Each use renews the grace period, even when it uses cached data.
    cacheItem.lastUsedAt = Date.now();

    // Map.set keeps an existing position, so delete first to mark this request as most recent.
    if (keepRecentRequests) {
      cacheItem.keepAliveGroup = request.methodKey;
      this.records.delete(request.cacheKey);
      this.records.set(request.cacheKey, cacheItem);
    }

    if (cacheItem.state?.promise) {
      // A refresh must run its own request after the active one finishes.
      if (bypassCache) {
        return cacheItem.state.promise.then(async () => this.load(request, options));
      }

      // Preloads share the active request unless a write invalidated it.
      if (!cacheItem.isInvalidated) return cacheItem.state.promise;
    }

    // The next preload starts fresh while preserving subscriptions and ownership.
    if (cacheItem.isInvalidated) {
      cacheItem.state = undefined;
      cacheItem.isInvalidated = false;
    }

    // Only an explicit refresh bypasses a completed cached result.
    if (cacheItem.state && !bypassCache) {
      // Cached success needs no new execution.
      if (cacheItem.state.status === 'resolved') {
        return Promise.resolve({ value: cacheItem.state.data });
      }

      // Cached failures require explicit refresh to retry.
      if (cacheItem.state.status === 'rejected') {
        return Promise.resolve({ error: cacheItem.state.error });
      }
    }

    // A new request releases older excess requests to normal grace-period cleanup.
    if (keepRecentRequests) {
      this.removeKeepAliveFromExcessRequests(request.methodKey, keepRecentRequests);
    }

    // Sweep unrelated expired records only before actual work, never on a cache-hit rerender.
    if (this.unusedDataRetentionMs) {
      const now = Date.now();

      for (const [key, otherCacheItem] of this.records) {
        // The request being loaded must stay available while its work starts.
        if (key === request.cacheKey) continue;
        // Process-cache data has an explicit process/client lifetime, so cleanup must not remove it.
        if (otherCacheItem.state?.cachePolicy === 'process-cache') continue;
        // Recent requests remain available until they leave their method's recent set.
        if (otherCacheItem.keepAliveGroup !== undefined) continue;
        // A released request-cache record remains available through its grace period.
        if (now - otherCacheItem.lastUsedAt < this.unusedDataRetentionMs) continue;
        // A mounted preload still needs this record, even if no component reads it yet.
        if (otherCacheItem.owners.size > 0) continue;
        // Never replace data while its request is running.
        if (otherCacheItem.state?.promise) continue;

        otherCacheItem.state = undefined;
        if (otherCacheItem.listeners.size === 0) this.records.delete(key);
        this.notifyListeners(key);
      }
    }

    // Defer execution until pending state holds this promise, so concurrent loads can share it.
    // This also avoids running executeRequest synchronously during a preload render.
    const promise = Promise.resolve().then(async () => {
      try {
        const { value, cachePolicy } = await this.executeRequest(request.cacheKey, request);

        // A newer request owns this item now, so this result must not overwrite its state.
        if (cacheItem.state?.promise !== promise) return { value };

        // This request is current: replace its pending state with the fetched data.
        cacheItem.state = { status: 'resolved', data: value, cachePolicy };

        cacheItem.lastUsedAt = Date.now();
        this.notifyListeners(request.cacheKey);
        this.DEV_LOGGER.logRequestSettled(request.cacheKey, cacheItem.state);

        return { value };
      } catch (error) {
        // A newer request owns this item now, so this error must not change its state.
        if (cacheItem.state?.promise !== promise) return { error };

        // A failed refetch keeps the last successful data available to the UI.
        if (cacheItem.state.status === 'resolved') {
          cacheItem.state = {
            status: 'resolved',
            data: cacheItem.state.data,
            cachePolicy: cacheItem.state.cachePolicy,
          };
        }
        // An initial load or failed retry has no successful data to preserve.
        else {
          cacheItem.state = {
            status: 'rejected',
            error,
            cachePolicy: cacheItem.state.cachePolicy,
          };
        }

        cacheItem.lastUsedAt = Date.now();
        this.notifyListeners(request.cacheKey);
        this.DEV_LOGGER.logRequestSettled(request.cacheKey, cacheItem.state);

        onError?.(unknownToError(error));

        return { error };
      }
    });

    // Keep settled data or errors readable; only a first load should publish pending.
    if (cacheItem.state?.status === 'resolved' || cacheItem.state?.status === 'rejected') {
      cacheItem.state = { ...cacheItem.state, promise };
    }
    // Initial loads have no data yet, so readers suspend on this promise.
    else {
      cacheItem.state = {
        status: 'pending',
        cachePolicy: cacheItem.state?.cachePolicy,
        promise,
      };
    }

    this.notifyListeners(request.cacheKey);
    this.DEV_LOGGER.logRequestStarted(request.cacheKey);

    return promise;
  }

  /**
   * Waits for all active requests, including unread preloads and new work they start.
   */
  async waitForPendingRequests(): Promise<void> {
    const promises: Array<Promise<unknown>> = [];
    // Read every entry because a preload may run without any subscribed reader.
    for (const { state } of this.records.values()) {
      if (state?.promise) promises.push(state.promise);
    }
    if (promises.length === 0) return;

    await Promise.all(promises);
    // Settled requests may start more work, so check the cache again.
    await this.waitForPendingRequests();
  }

  /**
   * Returns settled data and errors for browser hydration.
   * Throws if any entry still has a running request.
   */
  getCacheSnapshot(): DataCacheSnapshot {
    const entries: DataCacheSnapshot = [];

    for (const [key, { state }] of this.records) {
      if (!state) continue;

      // SSR snapshots cannot contain initial loads or refreshes still in flight.
      if (state.promise) {
        throw new Error(`Request was not settled before getting a snapshot: ${key}`);
      }

      // Without the SSR failure, the browser would retry before hydrating the fallback UI.
      if (state.status === 'rejected') {
        entries.push({ key, status: 'rejected', error: 'Unable to load data' });
        continue;
      }

      if (state.status === 'resolved' && state.cachePolicy) {
        entries.push({ key, status: 'resolved', value: state.data, policy: state.cachePolicy });
      }
    }

    return entries;
  }

  /**
   * Adds SSR results that are not already in the cache and notifies their readers.
   */
  restoreCacheSnapshot(snapshot: DataCacheSnapshot | null): void {
    // SPA startup may have no SSR snapshot to restore.
    if (!snapshot) return;

    for (const entry of snapshot) {
      // Client-owned data and active work take precedence over SSR data.
      if (this.getCacheData(entry.key)) continue;

      // Preserve the transferred result kind while restoring runtime error objects.
      const state: NonNullable<CacheItem['state']> =
        entry.status === 'resolved'
          ? { status: 'resolved', data: entry.value, cachePolicy: entry.policy }
          : { status: 'rejected', error: unknownToError(entry.error) };

      const cacheItem = this.records.get(entry.key) ?? this.createCacheItem();

      cacheItem.state = state;
      cacheItem.lastUsedAt = Date.now();
      this.records.set(entry.key, cacheItem);
      this.notifyListeners(entry.key);
    }
  }
}
