// SPDX-License-Identifier: MPL-2.0
// The page's security policy allows only these exact inline blocks. If this
// fails after an edit, copy the hash from the failure into index.html.
import { test } from "bun:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const policy = html.match(/Content-Security-Policy" content="([^"]*)"/)[1];

test("page policy lists the hash of every inline script and style, nothing unsafe", () => {
  assert.ok(!policy.includes("unsafe-"), "policy must not allow unsafe sources");
  for (const tag of ["script", "style"]) {
    const blocks = [...html.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "g"))];
    assert.ok(blocks.length > 0, `no ${tag} block found`);
    for (const [, body] of blocks) {
      const hash = `'sha256-${createHash("sha256").update(body).digest("base64")}'`;
      const directive = policy.split(";").find((d) => d.trim().startsWith(`${tag}-src `));
      assert.ok(directive?.includes(hash), `${tag}-src is missing ${hash}`);
    }
  }
});

// Browsers will not load a second file from a saved page, so index.html carries
// its own copy of src/core.js. Edit core.js, then paste it between the markers
// with each leading "export " removed.
test("the page's copy of the game logic matches src/core.js", () => {
  const core = readFileSync(new URL("../src/core.js", import.meta.url), "utf8");
  const copy = html.match(/\/\/ BEGIN core\.js\n([\s\S]*?)\/\/ END core\.js\n/);
  assert.ok(copy, "core.js markers not found in index.html");
  assert.equal(copy[1], core.replace(/^export /gm, ""));
});

test("the page loads no other file, so it runs when opened directly", () => {
  assert.ok(!/\bimport[\s({]+[^\n]*["']\.|<script[^>]+src=/.test(html));
});
