import { createRouter } from "remix/router";
import {
  MaxFileSizeExceededError,
  parseFormData,
} from "remix/form-data-parser";
import { InvalidStoragePathError, logger, serializeError } from "@openinary/core";
import type { Role } from "shared";
import { maxUploadBytes } from "./limits";
import { setPeer } from "./peer";

/**
 * What a handler stores on the request. `user` is null for a presigned upload
 * (the signature authorized it) and unset until auth runs.
 */
export type RequestVars = {
  user: {
    id: string;
    email: string;
    name: string;
    role: Role | null;
  } | null;
  apiKey: {
    id: string;
    name: string | null;
    userId: string;
    bucketId: string | null;
  } | null;
};

export type RequestEnv = { preAuth?: { user: RequestVars["user"]; apiKey: RequestVars["apiKey"] } };

/** A status the runner turns into a response when a handler throws it. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export type Next = () => Promise<Response>;

type Vars = Partial<RequestVars>;

/**
 * The bit of Hono's context the routes already use, backed by one web Request.
 * `path` is decodeURI'd, matching `c.req.path`, so storage keys stay the same.
 */
export class Ctx {
  readonly vars: Vars = {};
  /** Headers set with `header()` before the response is built. */
  readonly #headers = new Headers();
  #json?: Promise<unknown>;
  #form?: Promise<FormData>;
  /** Filled by the runner before a middleware reads it. */
  res: Response = new Response(null, { status: 404 });

  readonly req: {
    raw: Request;
    method: string;
    url: string;
    routePath: string;
    path: string;
    header: (name: string) => string | undefined;
    query: (name: string) => string | undefined;
    param: (name: string) => string;
    json: <T = any>() => Promise<T>;
    formData: () => Promise<FormData>;
  };

  constructor(
    readonly raw: Request,
    private readonly params: Record<string, string | undefined>,
    readonly routePath: string,
    readonly env: unknown,
  ) {
    this.req = {
      raw,
      method: raw.method,
      url: raw.url,
      routePath,
      path: requestPath(raw),
      header: (name) => raw.headers.get(name) ?? undefined,
      query: (name) => {
        const value = new URL(raw.url).searchParams.get(name);
        return value === null ? undefined : value;
      },
      param: (name) => this.params[name] ?? "",
      json: <T = any>() => this.readJson() as Promise<T>,
      formData: () => this.readForm(),
    };
  }

  header(name: string, value: string): void {
    this.#headers.set(name, value);
  }

  set<K extends keyof RequestVars>(key: K, value: RequestVars[K]): void {
    this.vars[key] = value;
  }

  get<K extends keyof RequestVars>(key: K): RequestVars[K] | undefined {
    return this.vars[key];
  }

  json(data: unknown, status = 200): Response {
    const headers = this.#copyHeaders();
    headers.set("content-type", "application/json");
    return new Response(JSON.stringify(data), { status, headers });
  }

  text(body: string, status = 200): Response {
    const headers = this.#copyHeaders();
    if (!headers.has("content-type")) headers.set("content-type", "text/plain; charset=UTF-8");
    return new Response(body, { status, headers });
  }

  body(data: BodyInit | null, status = 200): Response {
    return new Response(data, { status, headers: this.#copyHeaders() });
  }

  notFound(): Response {
    return this.text("404 Not Found", 404);
  }

  /** Headers set before the response existed, so a raw Response can still carry them. */
  pendingHeaders(): Headers {
    return this.#headers;
  }

  #copyHeaders(): Headers {
    return new Headers(this.#headers);
  }

  readJson(): Promise<unknown> {
    this.#json ??= this.raw.json();
    return this.#json;
  }

  /**
   * One parse per request: presigned auth and the upload handler both read it.
   * maxFileSize is MAX_FILE_SIZE_MB, not the parser's 2 MiB default.
   */
  readForm(): Promise<FormData> {
    this.#form ??= parseFormData(this.raw, {
      maxFileSize: maxUploadBytes(),
      maxFiles: 100,
      maxTotalSize: maxUploadBytes() * 100,
    }).catch((error: unknown) => {
      if (error instanceof MaxFileSizeExceededError) {
        const mb = maxUploadBytes() / 1024 / 1024;
        throw new HttpError(400, `File size exceeds limit of ${mb}MB`);
      }
      throw error;
    });
    return this.#form;
  }
}

export type Handler = (c: Ctx, next: Next) => Promise<Response | void> | Response | void;

type Use = { pattern: string; methods?: string[]; handlers: Handler[] };
type Endpoint = {
  method: string;
  pattern: string;
  handlers: Handler[];
  uses: Use[];
};

type Item =
  | { kind: "use"; pattern: string; methods?: string[]; handlers: Handler[] }
  | { kind: "endpoint"; method: string; pattern: string; handlers: Handler[] }
  | { kind: "mount"; prefix: string; app: App };

const envByRequest = new WeakMap<Request, unknown>();
/** Path the caller passed, before WHATWG URL parsing removes dot segments. */
const rawPathByRequest = new WeakMap<Request, string>();

function tryDecode(value: string, decode: (value: string) => string): string {
  try {
    return decode(value);
  } catch {
    return value.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match) => {
      try {
        return decode(match);
      } catch {
        return match;
      }
    });
  }
}

/**
 * Hono's `getPath`: decodeURI, but a `%25` is doubled first so a literal "%"
 * survives and `pathBelowMount` decodes it once (`50%20off.png` stays that).
 */
function honoPath(pathname: string): string {
  if (!pathname.includes("%")) return pathname;
  const protectedPath = pathname.includes("%25") ? pathname.replaceAll("%25", "%2525") : pathname;
  return tryDecode(protectedPath, decodeURI);
}

function requestPath(request: Request): string {
  return honoPath(rawPathByRequest.get(request) ?? new URL(request.url).pathname);
}

/**
 * `new URL` drops `.`, `..`, and `%2e` segments before the router sees them,
 * so `/t/%2E%2E/secret.txt` becomes `/secret.txt` and never reaches the
 * delivery route that would reject it. Re-encode those segments so the route
 * still matches; `requestPath` keeps the original string for pathBelowMount.
 */
function shieldDotSegments(pathname: string): string {
  return pathname
    .split("/")
    .map((segment) => {
      if (segment === "." || segment === "..") return segment.replaceAll(".", "%252E");
      if (/^%2e$/i.test(segment) || /^%2e%2e$/i.test(segment)) return segment.replaceAll("%", "%25");
      return segment;
    })
    .join("/");
}

function joinPattern(prefix: string, pattern: string): string {
  const base = !prefix || prefix === "/" ? "" : prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  if (pattern === "*" || pattern === "/*") return base ? `${base}/*` : "/*";
  if (pattern === "/" || pattern === "") return base || "/";
  const rest = pattern.startsWith("/") ? pattern : `/${pattern}`;
  return `${base}${rest}`;
}

/** Hono's `/storage/*` middleware also matches `/storage` itself. */
function pathMatches(pattern: string, pathname: string): boolean {
  if (pattern === "*" || pattern === "/*") return true;
  if (pattern.endsWith("/*")) {
    const base = pattern.slice(0, -2);
    return pathname === base || pathname.startsWith(`${base}/`);
  }
  return pathname === pattern;
}

/** A trailing `/*` must match the mount itself (`/download` and `/download/a`). */
function toRemix(pattern: string): string {
  if (pattern === "/*" || pattern === "*") return "/*path";
  if (pattern.endsWith("/*")) return `${pattern.slice(0, -2)}(/*path)`;
  return pattern;
}

function isRequestInit(value: unknown): value is RequestInit {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    "method" in record ||
    "headers" in record ||
    "body" in record ||
    "signal" in record ||
    "duplex" in record
  );
}

function peerFromEnv(env: unknown): string | undefined {
  const address = (env as { incoming?: { socket?: { remoteAddress?: unknown } } } | undefined)?.incoming
    ?.socket?.remoteAddress;
  return typeof address === "string" ? address : undefined;
}

/**
 * The request the child app should see once `prefix` is removed. The new
 * Request keeps the original target, so a `%2E%2E` segment still reaches
 * pathBelowMount after the `/b/{id}` handoff.
 */
export function requestBelowPrefix(request: Request, prefix: string): Request {
  const url = new URL(request.url);
  url.pathname = url.pathname.slice(prefix.length) || "/";
  const forwarded = new Request(url, request);
  const raw = rawPathByRequest.get(request) ?? new URL(request.url).pathname;
  if (raw.startsWith(prefix)) {
    const rest = raw.slice(prefix.length);
    rawPathByRequest.set(forwarded, rest.startsWith("/") ? rest || "/" : `/${rest}`);
  }
  return forwarded;
}

function toRequest(input: RequestInfo | URL, init?: RequestInit): Request {
  if (typeof input === "string" && input.startsWith("/")) {
    const hash = input.indexOf("#");
    const withoutHash = hash === -1 ? input : input.slice(0, hash);
    const query = withoutHash.indexOf("?");
    const pathname = query === -1 ? withoutHash : withoutHash.slice(0, query);
    const search = query === -1 ? "" : withoutHash.slice(query);
    const request = new Request(new URL(`${shieldDotSegments(pathname)}${search}`, "http://localhost"), init);
    rawPathByRequest.set(request, pathname);
    return request;
  }
  if (input instanceof Request && init === undefined) return input;
  return new Request(input, init);
}

function merge(c: Ctx, response: Response): Response {
  const extra = c.pendingHeaders();
  if ([...extra].length === 0) return response;
  const headers = new Headers(response.headers);
  let changed = false;
  for (const [name, value] of extra) {
    if (!headers.has(name)) {
      headers.set(name, value);
      changed = true;
    }
  }
  if (!changed) return response;
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function isHttp(error: unknown): error is { status: number; message: string } {
  return error instanceof HttpError || error instanceof InvalidStoragePathError;
}

function httpResponse(error: { status: number; message: string }): Response {
  return new Response(error.message, {
    status: error.status,
    headers: { "content-type": "text/plain; charset=UTF-8" },
  });
}

async function run(c: Ctx, handlers: Handler[]): Promise<Response> {
  let index = 0;
  const next: Next = async () => {
    if (index >= handlers.length) {
      c.res = merge(c, new Response("404 Not Found", { status: 404 }));
      return c.res;
    }
    const handler = handlers[index++];
    let result: Response | void;
    try {
      result = await handler(c, next);
    } catch (error) {
      if (isHttp(error)) {
        c.res = httpResponse(error);
        return c.res;
      }
      logger.error({ error: serializeError(error), path: c.req.path }, "Request failed");
      c.res = new Response("Internal Server Error", { status: 500 });
      return c.res;
    }
    const response = result instanceof Response ? result : c.res;
    c.res = merge(c, response);
    return c.res;
  };
  return next();
}

type LooseRouter = {
  fetch(input: Request): Promise<Response>;
  route(
    method: string,
    pattern: string,
    action: (context: { request: Request; params: Record<string, string | undefined> }) => Promise<Response>,
  ): void;
};

function flatten(app: App, prefix: string, inherited: Use[], out: Endpoint[]): void {
  let uses = inherited;
  for (const item of app.recorded()) {
    if (item.kind === "use") {
      uses = uses.concat({
        pattern: joinPattern(prefix, item.pattern),
        methods: item.methods,
        handlers: item.handlers,
      });
    } else if (item.kind === "endpoint") {
      out.push({
        method: item.method,
        pattern: joinPattern(prefix, item.pattern),
        handlers: item.handlers,
        uses,
      });
    } else {
      flatten(item.app, joinPattern(prefix, item.prefix), uses, out);
    }
  }
}

function compile(app: App): LooseRouter {
  const endpoints: Endpoint[] = [];
  flatten(app, "", [], endpoints);
  const groups = new Map<string, Endpoint>();
  for (const endpoint of endpoints) {
    const key = `${endpoint.method} ${endpoint.pattern}`;
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { ...endpoint, handlers: [...endpoint.handlers] });
    } else {
      existing.handlers.push(...endpoint.handlers);
      existing.uses = endpoint.uses;
    }
  }
  const router = createRouter() as unknown as LooseRouter;
  for (const endpoint of groups.values()) {
    const pattern = toRemix(endpoint.pattern);
    router.route(endpoint.method, pattern, async (context) => {
      const params = context.params ?? {};
      const c = new Ctx(context.request, params, endpoint.pattern, envByRequest.get(context.request));
      const chain = [
        ...endpoint.uses
          .filter(
            (use) =>
              (!use.methods || use.methods.includes(context.request.method)) &&
              pathMatches(use.pattern, c.req.path),
          )
          .flatMap((use) => use.handlers),
        ...endpoint.handlers,
      ];
      return run(c, chain);
    });
  }
  return router;
}

/**
 * A small Hono-shaped app compiled onto `remix/router`.
 *
 * Sub-apps stay fetchable on their own (the suites call them that way). A
 * parent `route()` copies the child's routes under the prefix; it does not
 * install a catch-all. Middleware applies only to routes registered after it,
 * and a `*` middleware is not a route, so `/queue/events` stays public.
 */
export class App {
  #items: Item[] = [];
  #router?: LooseRouter;

  /** Routes and middleware, in registration order. */
  recorded(): readonly Item[] {
    return this.#items;
  }

  get(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("GET", pattern, handlers);
  }
  post(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("POST", pattern, handlers);
  }
  put(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("PUT", pattern, handlers);
  }
  patch(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("PATCH", pattern, handlers);
  }
  delete(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("DELETE", pattern, handlers);
  }
  all(pattern: string, ...handlers: Handler[]): this {
    return this.#endpoint("ANY", pattern, handlers);
  }

  /**
   * `on(methods, "*", middleware)` filters by method and still runs on the
   * app's real routes. Any other pattern is a route for each method.
   */
  on(methods: string[], pattern: string, ...handlers: Handler[]): this {
    this.#touch();
    if (pattern === "*" || pattern === "/*") {
      this.#items.push({ kind: "use", pattern, methods: methods.map((method) => method.toUpperCase()), handlers });
      return this;
    }
    for (const method of methods) this.#endpoint(method.toUpperCase(), pattern, handlers);
    return this;
  }

  use(pattern: string, ...handlers: Handler[]): this {
    this.#touch();
    this.#items.push({ kind: "use", pattern, handlers });
    return this;
  }

  route(prefix: string, app: App): this {
    this.#touch();
    this.#items.push({ kind: "mount", prefix, app });
    return this;
  }

  /**
   * `fetch(path, init)` for tests. `fetch(request, env)` for the bucket handoff
   * (Hono's second argument is the env, not RequestInit). A relative path is
   * based at http://localhost because `router.fetch` needs an absolute URL.
   */
  fetch(input: RequestInfo | URL, second?: RequestInit | unknown, third?: unknown): Promise<Response> {
    let init: RequestInit | undefined;
    let env: unknown;
    if (isRequestInit(second)) {
      init = second;
      env = third;
    } else if (second !== undefined) {
      env = second;
    }
    const request = toRequest(input, init);
    const peer = peerFromEnv(env);
    if (peer) setPeer(request, peer);
    if (env !== undefined) envByRequest.set(request, env);
    return this.#ensure().fetch(request);
  }

  /** Same function as `fetch`, so existing `app.request` calls keep working. */
  request(input: RequestInfo | URL, second?: RequestInit | unknown, third?: unknown): Promise<Response> {
    return this.fetch(input, second, third);
  }

  #endpoint(method: string, pattern: string, handlers: Handler[]): this {
    this.#touch();
    this.#items.push({ kind: "endpoint", method, pattern, handlers });
    return this;
  }

  #touch(): void {
    this.#router = undefined;
  }

  #ensure(): LooseRouter {
    this.#router ??= compile(this);
    return this.#router;
  }
}

export function createApp(): App {
  return new App();
}
