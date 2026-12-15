import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "remix/test";
import { frontDoor } from "./dashboard";
import { setPeer, peerOf } from "./peer";

function echoApp() {
  return {
    fetch(request: Request) {
      return new Response(new URL(request.url).pathname, {
        headers: { "x-peer": peerOf(request) ?? "" },
      });
    },
  };
}

test("without a dashboard root every path reaches the API unchanged", async () => {
  const response = await frontDoor(echoApp(), undefined, new Request("http://localhost/upload"));
  assert.equal(await response.text(), "/upload");
});

test("the full image strips /api, keeps /api/auth, and serves the dashboard", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "openinary-dash-"));
  await writeFile(path.join(root, "index.html"), "<!doctype html>dash");
  await mkdir(path.join(root, "assets"));
  await writeFile(path.join(root, "assets", "app.js"), "console.log(1)");
  const app = echoApp();

  const storage = new Request("http://localhost/api/storage?path=");
  setPeer(storage, "10.0.0.8");
  const storageResponse = await frontDoor(app, root, storage);
  assert.equal(await storageResponse.text(), "/storage");
  assert.equal(storageResponse.headers.get("x-peer"), "10.0.0.8");

  const auth = await frontDoor(app, root, new Request("http://localhost/api/auth/get-session"));
  assert.equal(await auth.text(), "/api/auth/get-session");

  const transform = await frontDoor(app, root, new Request("http://localhost/t/w_640/photo.jpg"));
  assert.equal(await transform.text(), "/t/w_640/photo.jpg");

  const page = await frontDoor(app, root, new Request("http://localhost/settings/profile"));
  assert.equal(page.status, 200);
  assert.match(await page.text(), /dash/);
  assert.equal(page.headers.get("cache-control"), "no-cache");
  assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");

  const asset = await frontDoor(app, root, new Request("http://localhost/assets/app.js"));
  assert.equal(await asset.text(), "console.log(1)");
  assert.match(asset.headers.get("cache-control") ?? "", /immutable/);

  const missing = await frontDoor(app, root, new Request("http://localhost/assets/missing.js"));
  assert.equal(missing.status, 404);

  const post = await frontDoor(app, root, new Request("http://localhost/settings/profile", { method: "POST" }));
  assert.equal(post.status, 404);
});
