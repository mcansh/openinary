import { pathBelowMount } from "@openinary/core";
import type { Ctx } from "../http/app";

/** The storage key below this route's wildcard. 400 when it would leave the root. */
export function requestStorageKey(c: Ctx): string {
  return pathBelowMount(c.req.path, c.req.routePath);
}
