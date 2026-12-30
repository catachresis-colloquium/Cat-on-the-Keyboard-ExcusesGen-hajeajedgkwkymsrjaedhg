// Run: bun test tests/core.test.mjs
import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  rng, KEYS, dist, neighbours, typeAs, render, levenshtein,
  closestPlausible, sanitiseName, pickAddress, gullibility,
  buildExcuse, ANIMALS,
} from "../src/core.js";

test("rng is deterministic for a seed and in [0,1)", () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 1000; i++) {
    const x = a(), y = b();
    assert.equal(x, y);
    assert.ok(x >= 0 && x < 1);
  }
});

test("geometry: adjacent keys are close, far keys are far", () => {
  assert.ok(dist("f", "g") < 1.2);
  assert.ok(dist("q", "p") > 5);
  assert.ok(neighbours("f").includes("d"));
  assert.ok(!neighbours("q").includes("p"));
});

test("all 26 letters are on the layout", () => {
  assert.equal(KEYS.length, 26);
});

test("every animal produces events for the requested length and only layout keys", () => {
  for (const animal of Object.keys(ANIMALS)) {
    const ev = typeAs(animal, 7, 12);
    // elephant is a single stamp, so its length is its block size
    if (animal !== "elephant") assert.ok(ev.length >= 12, `${animal} too short`);
    for (const e of ev) {
      assert.ok(KEYS.includes(e.key) || e.key === "\b" || e.key === "\n", `${animal} bad key ${e.key}`);
    }
  }
});

test("timestamps never go backwards", () => {
  for (const animal of Object.keys(ANIMALS)) {
    const ev = typeAs(animal, 99, 30);
    for (let i = 1; i < ev.length; i++) assert.ok(ev[i].t >= ev[i - 1].t, animal);
  }
});

test("elephant: one stamp, all keys struck at t=0, centre included", () => {
  const ev = typeAs("elephant", 5, 1);
  assert.ok(ev.stamp);
  assert.ok(ev.every((e) => e.t === 0));
  assert.ok(ev.stamp.keys.includes(ev.stamp.centre));
  assert.ok(ev.stamp.keys.length > 1);
});

test("hamster bursts are short (never more than two identical keys in a row)", () => {
  const ev = typeAs("hamster", 3, 60);
  let run = 1;
  for (let i = 1; i < ev.length; i++) {
    run = ev[i].key === ev[i - 1].key ? run + 1 : 1;
    assert.ok(run <= 2, `run of ${run}`);
  }
});

test("backspace removes exactly one prior key", () => {
  assert.equal(render([{ key: "a" }, { key: "b" }, { key: "\b" }]), "a");
  assert.equal(render([{ key: "\b" }]), "");
  assert.equal(render([{ key: "a" }, { key: "\n" }]), "a");
});

test("levenshtein basics", () => {
  assert.equal(levenshtein("", ""), 0);
  assert.equal(levenshtein("fuck", "fuck"), 0);
  assert.equal(levenshtein("fuck", "fish"), 3);
  assert.equal(levenshtein("kitten", "sitting"), 3);
});

test("closestPlausible returns a lexicon entry with its intent", () => {
  const m = closestPlausible("fuvk");
  assert.ok(m.text && m.intent);
  assert.equal(typeof m.d, "number");
});

test("closestPlausible prefers an exact lexicon hit", () => {
  const m = closestPlausible("truck");
  assert.equal(m.d, 0);
  assert.equal(m.text, "truck");
});

test("sanitiseName strips markup and caps length", () => {
  assert.equal(sanitiseName("<b>Dan</b>"), "bDanb");
  assert.equal(sanitiseName("  Mrs O'Neil-Smith  "), "Mrs O'Neil-Smith");
  assert.equal(sanitiseName("x".repeat(100)).length, 40);
  assert.equal(sanitiseName(null), "");
});

test("pickAddress falls back to an honorific or pet name when empty", () => {
  const addr = pickAddress("", rng(1));
  assert.ok(addr.length > 0);
});

test("gullibility is length-normalised: same edits over a longer string score higher", () => {
  const short = gullibility({ d: 2, intent: "fuck", len: 4 }, {});
  const long = gullibility({ d: 2, intent: "fuck", len: 12 }, {});
  assert.ok(long > short);
  // a stamp of 4 keys that differs in 3 places is not a good match
  assert.ok(gullibility({ d: 3, intent: "fuck", len: 4 }, {}) < 30);
});

test("gullibility is bounded and drops when context reduces it", () => {
  const base = gullibility({ d: 1, intent: "fuck" }, {});
  const kgb = gullibility({ d: 1, intent: "fuck" }, { interrogator: true });
  assert.ok(base >= 0 && base <= 100);
  assert.ok(kgb < base);
  assert.equal(gullibility({ d: 99, intent: "fuck" }, {}), 0);
});

test("buildExcuse respects the requested intent (regression: codex P2)", () => {
  const x = buildExcuse({ animal: "cat", seed: 11, intent: "bastard" });
  assert.equal(x.intent, "bastard");
  assert.ok(["basted", "bastion", "bassoon"].includes(x.plausible));
});

test("closestPlausible rejects an unknown intent", () => {
  assert.throws(() => closestPlausible("abc", "no-such-intent"), /unknown intent/);
});

test("buildExcuse is deterministic and carries the elephant popup only for elephants", () => {
  const a = buildExcuse({ animal: "cat", seed: 11, name: "Boss" });
  const b = buildExcuse({ animal: "cat", seed: 11, name: "Boss" });
  assert.deepEqual(a, b);
  assert.equal(a.popup, null);
  assert.equal(a.addressee, "Boss");
  const e = buildExcuse({ animal: "elephant", seed: 11 });
  assert.ok(e.popup && /pointing device/.test(e.popup.body));
  assert.equal(e.aside, "(my son)");
});
