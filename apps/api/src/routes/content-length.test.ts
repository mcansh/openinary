import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { respond } from "@openinary/core";

function lengthsOf(rawHeaders: string[]): string[] {
  const lengths: string[] = [];
  for (let i = 0; i < rawHeaders.length; i += 2) {
    if (rawHeaders[i].toLowerCase() === "content-length") lengths.push(rawHeaders[i + 1]);
  }
  return lengths;
}

// @hono/node-server adds a Content-Length when the response has none, and a
// header we set under a different casing used to survive beside it. One
// length on the wire is the contract a proxy can rely on.
test("a buffered delivery has one Content-Length on the wire", async () => {
  const app = new Hono();
  app.get("/t/*", (c) =>
    respond(
      c.req.raw,
      {
        kind: "media",
        outcome: "transformed",
        buffer: Buffer.from("image-bytes"),
        contentType: "image/webp",
        headers: { "Content-Length": "999", ETag: '"x"' },
      },
      "photo.png",
    ),
  );
  const server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  try {
    const address = server.address() as AddressInfo;
    const raw = await new Promise<string[]>((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${address.port}/t/photo.png`, (res) => {
        res.resume();
        res.on("end", () => resolve(res.rawHeaders));
      });
      req.on("error", reject);
    });
    assert.deepEqual(lengthsOf(raw), ["11"]);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
