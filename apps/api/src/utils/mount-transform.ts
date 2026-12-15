import type { Hono } from "hono";
import { createTransformHandler, type RouteDeps } from "@openinary/core";

/** GET `{mount}/*` answered by the framework-neutral transform handler. */
export function mountTransform(app: Hono, mount: string, deps: RouteDeps, urlPrefix = "") {
  const handle = createTransformHandler(deps, urlPrefix);
  app.get(`${mount}/*`, (c) => handle(c.req.raw, c.req.routePath));
  return app;
}
