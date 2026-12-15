import { createApp } from "../http/app";
import { test } from "remix/test";
import assert from "node:assert/strict";
import http from "node:http";
import { serve } from "remix/node-fetch-server";
import { respond } from "@openinary/core";

function lengthsOf(rawHeaders: string[]): string[] {
  const lengths: string[] = [];
  for (let i = 0; i < rawHeaders.length; i += 2) {
    if (rawHeaders[i].toLowerCase() === "content-length") lengths.push(rawHeaders[i + 1]);
  }
  return lengths;
}

// A buffered delivery reports one Content-Length, the bytes actually sent,
// even when the transform result named a different length. One length on the
// wire is the contract a proxy can rely on.
test("a buffered delivery has one Content-Length on the wire", async () => {
  const app = createApp();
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
  const server = await serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => app.fetch(request),
  });
  try {
    const raw = await new Promise<string[]>((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${server.port}/t/photo.png`, (res) => {
        res.resume();
        res.on("end", () => resolve(res.rawHeaders));
      });
      req.on("error", reject);
    });
    assert.deepEqual(lengthsOf(raw), ["11"]);
  } finally {
    await server.stop(true);
  }
});
