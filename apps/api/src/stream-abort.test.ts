import { createApp, type App } from "./http/app";
import { test } from "remix/test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { serve } from "remix/node-fetch-server";

/**
 * A client that drops a streamed response must cancel the stream, or the S3
 * body under it keeps its socket checked out of the pool for good (#284).
 * Both cases leaked on @hono/node-server 1.x.
 */
function streamThatTracksCancel() {
  let cancelled!: () => void;
  const wasCancelled = new Promise<void>((resolve) => (cancelled = resolve));
  const chunk = new Uint8Array(64 * 1024);
  const stream = new ReadableStream<Uint8Array>({
    pull: (controller) => controller.enqueue(chunk), // endless, like a big original
    cancel: () => cancelled(),
  });
  return { stream, wasCancelled };
}

const within = (p: Promise<void>, ms = 2000) =>
  Promise.race([
    p.then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
  ]);

async function withServer(app: App, run: (port: number) => Promise<void>) {
  const server = await serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => app.fetch(request),
  });
  try {
    await run(server.port);
  } finally {
    await server.stop(true);
  }
}

test("a client that disconnects mid-download cancels the stream", async () => {
  const { stream, wasCancelled } = streamThatTracksCancel();
  const app = createApp().get("/", (c) => c.body(stream));
  await withServer(app, async (port) => {
    // Read nothing, so the server blocks on backpressure, then drop the socket.
    const req = request({ port, path: "/" }, (res) => {
      res.pause();
      setTimeout(() => req.destroy(), 200);
    });
    req.on("error", () => {});
    req.end();
    assert.ok(await within(wasCancelled), "stream was never cancelled");
  });
});

test("a client that disconnects before the response starts cancels the stream", async () => {
  const { stream, wasCancelled } = streamThatTracksCancel();
  let dropped!: () => void;
  const clientGone = new Promise<void>((r) => (dropped = r));
  const app = createApp().get("/", async (c) => {
    await clientGone; // still waiting on S3 GetObject when the client leaves
    await new Promise((r) => setTimeout(r, 100));
    return c.body(stream);
  });
  await withServer(app, async (port) => {
    const req = request({ port, path: "/" });
    req.on("error", () => {});
    req.end();
    setTimeout(() => {
      req.destroy();
      dropped();
    }, 100);
    assert.ok(await within(wasCancelled), "stream was never cancelled");
  });
});
