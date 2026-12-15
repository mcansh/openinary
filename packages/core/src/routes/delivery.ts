import type { TransformOutcome, TransformResult } from "../services/transform.service";
import { contentTypeForExt } from "../url/media-types";
import { decodeRequestPath } from "../url/grammar";
import { cleanStorageKey } from "../url/storage-layout";

/**
 * The path would leave its root: a "." or ".." segment, a NUL, or a route
 * pattern with no wildcard. Callers at the HTTP boundary turn this into 400.
 */
export class InvalidStoragePathError extends Error {
  readonly status = 400 as const;
  constructor() {
    super("Invalid path");
    this.name = "InvalidStoragePathError";
  }
}

/**
 * The decoded request path below the route pattern's wildcard, as a clean
 * storage key. "w_100/a.jpg" for pathname "/t/w_100/a.jpg" and routePath
 * "/t/*", and for "/b/x/t/w_100/a.jpg" on "/b/:id/t/*".
 *
 * `pathname` is the path the server exposes. Hono's `c.req.path` is only
 * decodeURI'd, and `URL.pathname` re-encodes spaces. `decodeRequestPath`
 * finishes either form, so "..%2F" becomes "../" here and is refused.
 */
export function pathBelowMount(pathname: string, routePath: string): string {
  const depth = routePath.split("/").indexOf("*");
  if (depth < 0) throw new InvalidStoragePathError();
  const key = cleanStorageKey(decodeRequestPath(pathname).split("/").slice(depth).join("/"));
  if (key === null) throw new InvalidStoragePathError();
  return key;
}

const outcomes = new WeakMap<Request, TransformOutcome>();

/**
 * How the transform route served this request, for middleware that runs after
 * it. Undefined when the route failed before a result, or for any route that
 * does not go through respond(). Keyed by the Request the handler received.
 */
export function transformOutcome(request: Request): TransformOutcome | undefined {
  return outcomes.get(request);
}

/**
 * The HTTP response of a transform result, shared by /t and /authenticated.
 *
 * A buffered body gets one Content-Length, the byte length of that body.
 * @hono/node-server adds its own length only when the response has none, and
 * a second length (the old `c.header` plus `c.body` pair, different casings)
 * is a framing error. A stream keeps the length the service measured, because
 * the body cannot be measured here without consuming it.
 */
export function respond(request: Request, result: TransformResult, filePath: string): Response {
  const headers = new Headers();
  // A stored original is served back untouched, so a file whose bytes are
  // markup must not be allowed to become HTML in the browser: without this
  // it would run as a page on our own origin. The header costs nothing on
  // the re-encoded responses, so no delivery path is left uncovered.
  headers.set("X-Content-Type-Options", "nosniff");

  if (result.kind === "error") {
    if (result.status === 400) {
      headers.set("Cache-Control", "no-store");
      return new Response(result.message, { status: 400, headers });
    }
    headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    headers.set("Pragma", "no-cache");
    headers.set("Expires", "0");
    return new Response(`Processing failed: ${result.message}`, {
      status: result.status,
      headers,
    });
  }

  for (const [key, value] of Object.entries(result.headers)) {
    if (key.toLowerCase() === "content-length" && !result.stream) continue;
    headers.set(key, value);
  }
  headers.set("Content-Type", result.contentType || contentTypeForExt(filePath.split(".").pop()));
  outcomes.set(request, result.outcome);

  if (result.stream) {
    return new Response(result.stream, { status: result.status ?? 200, headers });
  }
  const bytes = new Uint8Array(result.buffer!);
  headers.set("Content-Length", String(bytes.byteLength));
  return new Response(bytes, { status: result.status ?? 200, headers });
}

/**
 * A URL to read the original from instead of this instance's own storage, for
 * deployments where a hosted control plane hands this instance a short-lived
 * signed URL for one object rather than the user's storage credentials.
 *
 * Ignored unless allowed, and that gate is a security boundary: /t/* is
 * public, so honouring an arbitrary URL out of a request header would make any
 * reachable instance a fetch proxy for whatever it can address.
 */
export function remoteSourceUrl(request: Request, allowRemoteSource: boolean): string | undefined {
  if (!allowRemoteSource) return undefined;
  const url = request.headers.get("x-openinary-source-url");
  if (!url) return undefined;
  try {
    // https only - the URL carries its own authorization in the query string.
    if (new URL(url).protocol !== "https:") return undefined;
  } catch {
    return undefined;
  }
  return url;
}
