import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { requestBelowPrefix } from "./app";
import { peerOf, setPeer } from "./peer";

/**
 * The full image's front door. nginx used to listen on 3000, serve the
 * dashboard, and proxy the API. This does that in the same Node process when
 * DASHBOARD_ROOT is set. The API-only image leaves it unset and every path
 * goes straight to the API, including /upload.
 */
export function frontDoor(
  app: { fetch(request: Request): Promise<Response> | Response },
  root: string | undefined,
  request: Request,
): Promise<Response> | Response {
  if (!root) return app.fetch(request);
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return app.fetch(request);
  }
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return app.fetch(carryPeer(request, requestBelowPrefix(request, "/api")));
  }
  if (isRootApi(pathname)) return app.fetch(request);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Not Found", { status: 404, headers: robots() });
  }
  return serveDashboard(root, request);
}

function carryPeer(from: Request, to: Request): Request {
  const peer = peerOf(from);
  if (peer) setPeer(to, peer);
  return to;
}

/** Paths nginx published at the root, beside the dashboard. */
function isRootApi(pathname: string): boolean {
  return (
    pathname === "/t" ||
    pathname.startsWith("/t/") ||
    pathname === "/authenticated" ||
    pathname.startsWith("/authenticated/") ||
    pathname === "/health" ||
    pathname.startsWith("/health/") ||
    pathname === "/b" ||
    pathname.startsWith("/b/")
  );
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
  woff2: "font/woff2",
  map: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};

function robots(): Headers {
  return new Headers({
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
  });
}

async function serveDashboard(root: string, request: Request): Promise<Response> {
  const base = path.resolve(root);
  let decoded: string;
  try {
    decoded = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return new Response("Bad Request", { status: 400, headers: robots() });
  }
  if (decoded.includes("\0")) return new Response("Bad Request", { status: 400, headers: robots() });
  const candidate = path.resolve(base, `.${decoded}`);
  if (candidate !== base && !candidate.startsWith(base + path.sep)) {
    return new Response("Bad Request", { status: 400, headers: robots() });
  }
  const asset = decoded === "/assets" || decoded.startsWith("/assets/");
  const file = await existingFile(candidate);
  const target = file ?? (asset ? null : path.join(base, "index.html"));
  if (!target || !(await existingFile(target))) {
    return new Response("Not Found", { status: 404, headers: robots() });
  }
  const info = await stat(target);
  const headers = robots();
  headers.set("Content-Type", TYPES[path.extname(target).slice(1)] ?? "application/octet-stream");
  headers.set("Content-Length", String(info.size));
  headers.set(
    "Cache-Control",
    asset && file ? "public, max-age=31536000, immutable" : "no-cache",
  );
  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
  return new Response(Readable.toWeb(createReadStream(target)) as ReadableStream, { status: 200, headers });
}

async function existingFile(file: string): Promise<string | null> {
  try {
    const info = await stat(file);
    return info.isFile() ? file : null;
  } catch {
    return null;
  }
}
