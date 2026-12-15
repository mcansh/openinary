import assert from "node:assert/strict";
import { test } from "node:test";

import { hasApiKey } from "../app/has-api-key.ts";
import { renamedTab } from "../app/routes.ts";

test("the checklist sees a key as soon as the API keys page lists one", () => {
  assert.equal(hasApiKey(0), false);
  assert.equal(hasApiKey(1), true);
});

test("old settings bookmarks still resolve", () => {
  assert.equal(renamedTab("account"), "profile");
  assert.equal(renamedTab("workspace"), "general");
  assert.equal(renamedTab("users"), "members");
  assert.equal(renamedTab("team"), "members");
  assert.equal(renamedTab("logs"), "activity");
  assert.equal(renamedTab("storage"), "buckets");
  assert.equal(renamedTab("profile"), null);
});
