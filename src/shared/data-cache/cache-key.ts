/**
 * Creates cache identity from a method key and its arguments.
 * Arguments must be JSON-safe and preserve the order of object keys and arrays.
 *
 * @param methodKey - Name of the method loader.
 * @param args - Ordered arguments passed to that method.
 * @returns A stable serialized key shared by matching prefetch and read calls.
 */
export function getCacheKey(methodKey: string, args: readonly unknown[]): string {
  return JSON.stringify(
    {
      method: methodKey,
      args,
    },
    (_key, value: unknown) => {
      if (value === undefined) {
        throw new Error('Cache key arguments must use null instead of undefined');
      }

      if (typeof value === 'string') return value.startsWith('/') ? `GET:${value}` : value;

      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Cache key arguments must contain finite numbers');
      }

      return value;
    },
  );
}
