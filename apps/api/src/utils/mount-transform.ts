import { createTransformHandler, type RouteDeps } from "@openinary/core";
import type { App } from "../http/app";

/** GET `{mount}/*` answered by the framework-neutral transform handler. */
export function mountTransform(app: App, mount: string, deps: RouteDeps, urlPrefix = "") {
  const handle = createTransformHandler(deps, urlPrefix);
  // c.req.path is the undecoded request target. The Request URL cannot carry
  // a `%2E%2E` segment: WHATWG parsing removes it before the handler runs.
  app.get(`${mount}/*`, (c) => handle(c.req.raw, c.req.routePath, c.req.path));
  return app;
}
