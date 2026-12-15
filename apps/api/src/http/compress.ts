import { compression } from "remix/middleware/compression";
import type { Ctx, Next } from "./app";

const compress = compression();

/**
 * br/gzip/deflate for storage listings. Mounted only on `/storage/*`: SSE and
 * already-compressed media must not go through it.
 */
export function compressStorage(c: Ctx, next: Next): Promise<Response> {
  return Promise.resolve(
    compress({ request: c.req.raw } as Parameters<typeof compress>[0], async () => {
      const response = await next();
      return response ?? c.res;
    }),
  );
}
