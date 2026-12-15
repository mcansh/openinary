import { test } from "node:test";
import assert from "node:assert/strict";
import { InvalidStoragePathError, pathBelowMount, respond, transformOutcome } from "./delivery";
import type { TransformResult } from "../services/transform.service";

const stream = () =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new Uint8Array([0, 1, 2]));
      c.close();
    },
  });

function responseFor(result: TransformResult, filePath: string): Response {
  return respond(new Request(`http://localhost/t/${filePath}`), result, filePath);
}

// A buffered body used to go out with two Content-Length headers when Hono
// stored the one we set and @hono/node-server added another under a different
// casing. One header, the byte length, is what a caller can read.
test("Content-Length is the byte length for a buffer and the measured length for a stream", () => {
  const buffered = responseFor(
    {
      kind: "media",
      outcome: "transformed",
      buffer: Buffer.from("image-bytes"),
      contentType: "image/webp",
      headers: { "Content-Length": "999", ETag: '"x"' },
    },
    "w_100/photo.png",
  );
  assert.equal(buffered.headers.get("content-length"), "11");
  assert.equal([...buffered.headers.keys()].filter((key) => key === "content-length").length, 1);
  assert.equal(buffered.headers.get("etag"), '"x"');

  const streamed = responseFor(
    {
      kind: "media",
      outcome: "transformed",
      stream: stream(),
      contentType: "video/mp4",
      headers: { "Content-Length": "3" },
    },
    "clip.mp4",
  );
  assert.equal(streamed.headers.get("content-length"), "3");
});

// Stored originals come back untouched; without nosniff a file whose bytes are
// markup would run as a page on our origin.
test("every response is nosniff", () => {
  for (const result of [
    { kind: "media" as const, outcome: "transformed" as const, stream: stream(), contentType: "model/gltf-binary", headers: {} },
    { kind: "media" as const, outcome: "transformed" as const, buffer: Buffer.from("x"), contentType: "image/webp", headers: {} },
  ]) {
    const response = responseFor(result, "models/duck.glb");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  }
});

test("the content-type fallback uses the shared media table", () => {
  for (const [file, type] of [
    ["models/duck.glb", "model/gltf-binary"],
    ["audio/sfx.wav", "audio/wav"],
    ["notes.xyz", "application/octet-stream"],
  ] as const) {
    const response = responseFor(
      { kind: "media", outcome: "transformed", buffer: Buffer.from("?"), contentType: "", headers: {} },
      file,
    );
    assert.equal(response.headers.get("content-type"), type);
  }
});

test("an error result keeps its status instead of passing as a 200 body", async () => {
  const response = responseFor(
    { kind: "error", status: 404, message: "File not found: a.png" },
    "w_100/a.png",
  );
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "Processing failed: File not found: a.png");
});

test("respond() leaves the outcome where middleware after the route can read it", () => {
  const request = new Request("http://localhost/t/w_1/a.png");
  respond(
    request,
    { kind: "media", buffer: Buffer.from("x"), contentType: "image/webp", headers: {}, outcome: "cache" },
    "a.png",
  );
  assert.equal(transformOutcome(request), "cache");
  assert.equal(transformOutcome(new Request("http://localhost/t/other.png")), undefined);
});

test("pathBelowMount reads the key below the wildcard and refuses a path that leaves it", () => {
  assert.equal(pathBelowMount("/t/w_100/a.jpg", "/t/*"), "w_100/a.jpg");
  assert.equal(
    pathBelowMount("/b/acme/t/w_300/t/photo.png", "/b/:bucket/t/*"),
    "w_300/t/photo.png",
  );
  // URL.pathname re-encodes spaces. The same key as Hono's decodeURI path.
  const pathname = new URL(
    `http://localhost/t/w_300/${"a, b.png".split("/").map(encodeURIComponent).join("/")}`,
  ).pathname;
  assert.equal(pathBelowMount(pathname, "/t/*"), "w_300/a, b.png");

  for (const path of ["/t/..%2Fsecret.txt", "/t/%2E%2E/secret.txt", "/t/..%5Csecret.txt", "/t/a%00.txt"]) {
    assert.throws(() => pathBelowMount(path, "/t/*"), InvalidStoragePathError, path);
  }
  assert.throws(() => pathBelowMount("/t/a.jpg", "/t/:file"), InvalidStoragePathError);
});
