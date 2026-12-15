import { TransformService } from "../services/transform.service";
import type { RouteDeps } from "../config/deps";
import { InvalidStoragePathError, pathBelowMount, remoteSourceUrl, respond } from "./delivery";
import { splitTransformPath } from "../url/grammar";
import logger, { serializeError } from "../utils/logger";

/**
 * `urlPrefix`: where the app mounts this bucket's routes, see TransformService.
 * `routePath` is the matched pattern, for example "/t/*" or "/b/:id/t/*".
 * `pathname`, when passed, is the server path (Hono's `c.req.path`). The
 * Request URL is only the fallback: a WHATWG parser drops `%2E%2E` segments
 * before this runs, so the caller has to hand the original path across.
 */
export function createTransformHandler(deps: RouteDeps, urlPrefix = "") {
  const transformService = new TransformService(deps.storage, deps.queue, deps.paths, urlPrefix);

  return async function transform(
    request: Request,
    routePath: string,
    pathname = new URL(request.url).pathname,
  ): Promise<Response> {
    let path: string;
    try {
      path = pathBelowMount(pathname, routePath);
    } catch (error) {
      if (error instanceof InvalidStoragePathError) {
        return new Response("Invalid path", {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        });
      }
      throw error;
    }

    try {
      const result = await transformService.transform({
        ...splitTransformPath(path),
        userAgent: request.headers.get("User-Agent") ?? "",
        acceptHeader: request.headers.get("Accept") ?? undefined,
        sourceUrl: remoteSourceUrl(request, deps.allowRemoteSource ?? false),
        range: request.headers.get("Range") ?? undefined,
      });
      return respond(request, result, path);
    } catch (error) {
      logger.error({ error: serializeError(error), path }, "Transform route error");
      return new Response("Internal server error", { status: 500 });
    }
  };
}
