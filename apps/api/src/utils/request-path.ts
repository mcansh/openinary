import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { InvalidStoragePathError, pathBelowMount } from "@openinary/core";

/** The storage key below this Hono route's wildcard. 400 when it would leave the root. */
export function requestStorageKey(c: Context): string {
  try {
    return pathBelowMount(c.req.path, c.req.routePath);
  } catch (error) {
    if (error instanceof InvalidStoragePathError) {
      throw new HTTPException(400, { message: "Invalid path" });
    }
    throw error;
  }
}
