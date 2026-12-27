// constants
import { IS_DEVELOPMENT } from './env';

// types
import type { CacheItem } from './data-cache';

/**
 * Logs actual cache executions and one development waterfall summary after they settle.
 */
export class DataCacheLogger {
  private readonly entries = new Map<
    string,
    {
      key: string;
      startedAt: number;
      settledAt?: number;
      state?: NonNullable<CacheItem['state']>['status'];
      policy?: NonNullable<CacheItem['state']>['cachePolicy'];
    }
  >();
  private isSummaryScheduled = false;

  logRequestStarted(key: string): void {
    if (!IS_DEVELOPMENT) return;

    const startedAt = Date.now();
    this.entries.set(key, { key, startedAt });

    // oxlint-disable-next-line no-console
    console.log('[DataCache] request started:', key);
  }

  logRequestSettled(key: string, state: NonNullable<CacheItem['state']>): void {
    if (!IS_DEVELOPMENT) return;

    const entry = this.entries.get(key);
    if (!entry) return;

    Object.assign(entry, {
      settledAt: Date.now(),
      state: state.status,
      policy: state.cachePolicy,
    });

    if (this.isSummaryScheduled) return;

    this.isSummaryScheduled = true;

    queueMicrotask(() => {
      this.isSummaryScheduled = false;

      const entries = [...this.entries.values()];
      if (entries.length === 0) return;
      if (entries.some(entry => !entry.settledAt)) return;

      const waterfallStartedAt = Math.min(...entries.map(entry => entry.startedAt));

      // oxlint-disable-next-line no-console
      console.table(
        entries.map(entry => {
          const parsedKey: unknown = JSON.parse(entry.key);
          const { method, args } =
            typeof parsedKey === 'object' &&
            parsedKey !== null &&
            'method' in parsedKey &&
            typeof parsedKey.method === 'string' &&
            'args' in parsedKey &&
            Array.isArray(parsedKey.args)
              ? parsedKey
              : { method: entry.key, args: [] };
          const startedAtMs = entry.startedAt - waterfallStartedAt;
          const settledAtMs = (entry.settledAt ?? Date.now()) - waterfallStartedAt;
          const durationMs = settledAtMs - startedAtMs;

          return {
            method,
            args: JSON.stringify(args),
            state: entry.state,
            policy: entry.policy ?? 'unknown',
            startedAtMs,
            settledAtMs,
            durationMs,
            waterfall: `${'░'.repeat(Math.floor(startedAtMs / 10))}${'█'.repeat(
              Math.max(1, Math.ceil(durationMs / 10)),
            )}`,
          };
        }),
      );

      this.entries.clear();
    });
  }
}
