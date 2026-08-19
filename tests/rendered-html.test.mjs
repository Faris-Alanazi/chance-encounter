import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the Chance Encounter experience", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /Chance Encounter/i);
  assert.match(html, /Choose the vibe/i);
  assert.match(html, /Fetch games/i);
  assert.match(html, /Game journal/i);
  assert.doesNotMatch(html, /codex-preview|SkeletonPreview|Starter Project/i);
});

test("ships the complete canonical tag pool and unbiased random selection", async () => {
  const [tagsSource, pageSource, apiSource] = await Promise.all([
    readFile(new URL("../app/steam-tags.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/steam-search/route.ts", import.meta.url), "utf8"),
  ]);

  const tags = Array.from(tagsSource.matchAll(/\{ id: (\d+), name: "([^"]+)" \}/g));
  assert.equal(tags.length, 429);
  assert.equal(new Set(tags.map((tag) => tag[1])).size, 429);
  assert.equal(new Set(tags.map((tag) => tag[2])).size, 429);

  assert.match(pageSource, /crypto\.getRandomValues/);
  assert.match(apiSource, /crypto\.getRandomValues/);
  assert.match(apiSource, /range % maxExclusive/);
  assert.match(apiSource, /category1: "998"/);
  assert.match(apiSource, /sort_by: "Name_ASC"/);
});
