// cat-excuse core: pure functions, no DOM, deterministic given a seed.
// Joke tool. Scores are heuristics for fun, not measured probabilities.

// ---- seeded PRNG (mulberry32) -------------------------------------------
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- QWERTY geometry -----------------------------------------------------
// Staggered rows: each row is offset by a fraction of a key width.
const ROW_SPEC = [
  { y: 0, x0: 0.0, keys: "qwertyuiop" },
  { y: 1, x0: 0.25, keys: "asdfghjkl" },
  { y: 2, x0: 0.75, keys: "zxcvbnm" },
];
const POS = new Map();
for (const row of ROW_SPEC) {
  [...row.keys].forEach((k, i) => POS.set(k, { x: row.x0 + i, y: row.y }));
}
export const KEYS = [...POS.keys()];

export function dist(a, b) {
  const pa = POS.get(a), pb = POS.get(b);
  if (!pa || !pb) return Infinity;
  return Math.hypot(pa.x - pb.x, pa.y - pb.y);
}

// Keys within radius r of key k (excluding k).
export function neighbours(k, r = 1.2) {
  return KEYS.filter((o) => o !== k && dist(k, o) <= r);
}

// ---- animal models ---------------------------------------------------------
// Each model returns a list of { key, t } keystrokes (t = ms since send press).
// Backspace is "\b". Enter is "\n". A "stamp" is a set of keys struck at once.

function pick(r, arr) {
  return arr[Math.floor(r() * arr.length)];
}

export const ANIMALS = {
  cat(r, len) {
    // Bursty clusters near a random start key, occasional tail-sweep drags,
    // long pauses while it looks at the screen.
    const out = [];
    let t = 0;
    let cur = pick(r, KEYS);
    while (out.length < len) {
      const burst = 2 + Math.floor(r() * 5);
      for (let i = 0; i < burst && out.length < len; i++) {
        if (r() < 0.55) {
          // sweep: walk to a neighbour
          const n = neighbours(cur, 1.6);
          if (n.length) cur = pick(r, n);
        } else {
          cur = pick(r, KEYS);
        }
        out.push({ key: cur, t });
        t += 40 + r() * 90;
      }
      t += 600 + r() * 2200; // pause
    }
    return out;
  },

  hamster(r, len) {
    // Tiny rapid bursts of one or two keys, then a stop to stare.
    const out = [];
    let t = 0;
    let prev = null;
    while (out.length < len) {
      let k = pick(r, KEYS);
      while (k === prev) k = pick(r, KEYS); // a new burst never repeats the last key
      prev = k;
      const n = 1 + Math.floor(r() * 2);
      for (let i = 0; i < n && out.length < len; i++) {
        out.push({ key: k, t });
        t += 25 + r() * 35;
      }
      t += 900 + r() * 1800;
    }
    return out;
  },

  elephant(r, len) {
    // One stamp: every key in a radius of a random centre strikes together.
    const centre = pick(r, KEYS);
    const block = [centre, ...neighbours(centre, 1.8)];
    const out = block.map((k) => ({ key: k, t: 0 }));
    out.stamp = { centre, keys: block, kind: "elephant" };
    return out; // a stamp: its length is the block size, not `len`
  },

  toddler(r, len) {
    // Mash, backspace, Enter, mash again.
    const out = [];
    let t = 0;
    while (out.length < len) {
      const mash = 3 + Math.floor(r() * 6);
      for (let i = 0; i < mash && out.length < len; i++) {
        out.push({ key: pick(r, KEYS), t });
        t += 60 + r() * 120;
      }
      if (r() < 0.6) { out.push({ key: "\b", t }); t += 200; }
      if (r() < 0.3) { out.push({ key: "\n", t }); t += 500; }
    }
    return out;
  },
};

export function typeAs(animal, seed, len = 12) {
  const model = ANIMALS[animal];
  if (!model) throw new Error(`unknown animal: ${animal}`);
  return model(rng(seed), len);
}

// The garbage string a human would read (backspaces applied, Enter ignored).
export function render(events) {
  const buf = [];
  for (const e of events) {
    if (e.key === "\b") buf.pop();
    else if (e.key === "\n") continue;
    else buf.push(e.key);
  }
  return buf.join("");
}

// ---- near-miss lexicon (symbolic, hand-written) ------------------------
// Keys are the intended phrase; values are plausible-looking substitutions.
export const NEAR_MISS = {
  "fuck": ["fish", "fishing", "truck", "mothertrucker", "fudge", "duck", "frick"],
  "fucking": ["fishing", "trucking", "ducking", "flipping", "fudging"],
  "shut the fuck up": ["shush the fish up", "shut the truck up", "hush now, sweetheart"],
  "bloody": ["bleeding", "bloomin", "blooming"],
  "bastard": ["basted", "bastion", "bassoon"],
  "god damn": ["god dam", "good lamb", "cod jam"],
  "piss off": ["piss off", "pass off", "miss off"],
};

// ---- distance -------------------------------------------------------------
export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev.splice(0, prev.length, ...cur);
  }
  return prev[n];
}

// ---- closest plausible match ----------------------------------------------
// Pick the lexicon substitution nearest to the animal's raw text. If `intent`
// is given, only that intent's substitutions are candidates, so the result
// matches the phrase the caller asked for. An unknown intent fails loudly.
export function closestPlausible(raw, intent = null) {
  if (intent !== null && !Object.hasOwn(NEAR_MISS, intent)) {
    throw new Error(`unknown intent: ${intent}`);
  }
  const cands = [];
  for (const [key, subs] of Object.entries(NEAR_MISS)) {
    if (intent !== null && key !== intent) continue;
    for (const s of subs) cands.push({ intent: key, text: s });
  }
  let best = null;
  for (const c of cands) {
    const d = levenshtein(raw.toLowerCase(), c.text.toLowerCase());
    const len = Math.max(raw.length, c.text.length);
    if (!best || d < best.d) best = { ...c, d, len };
  }
  return best;
}

// ---- name box: free text, sanitised -----------------------------------------
const HONORIFICS = [
  "Your Highness", "Your Excellency", "Your Grace", "Sir", "Madam",
  "Boss", "Captain", "Professor",
];
const PET_NAMES = ["honey muffin", "darling", "sweetheart"];

export function sanitiseName(s) {
  const t = String(s ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} .'-]/gu, "").trim();
  return t.slice(0, 40);
}

export function pickAddress(name, r) {
  const n = sanitiseName(name);
  if (!n) return pick(r, [...HONORIFICS, ...PET_NAMES]);
  return n;
}

// ---- gullibility heuristic (fun number, NOT a probability) -----------------
// Inputs: closeness of the near-miss (Levenshtein), how plausible the
// substitution is for the intent, and a context setting.
// `len` is max(length of raw animal text, length of candidate). Distance is
// normalised by it so short stamps are not rewarded for being short.
export function gullibility({ d, intent, len = 8 }, context = {}) {
  const closeness = Math.max(0, 1 - d / Math.max(1, len));
  const spice = intent === "fuck" || intent === "fucking" ? 1.0 : 0.7;
  const angry = context.alreadyAngry ? 0.6 : 1.0;
  const kgb = context.interrogator ? 0.4 : 1.0;
  const lastWarning = context.lastWarning ? 0.8 : 1.0;
  const raw = closeness * spice * angry * kgb * lastWarning;
  return Math.round(raw * 100000) / 1000; // one decimal percent-ish, e.g. 73.2
}

// ---- the stamp message for elephants ---------------------------------------
export const ELEPHANT_POPUP = {
  title: "Tap dancing elephant",
  body:
    "Before you send: confirm a pointing device (mouse or trackpad) is connected. " +
    "Then finish setting up the whiteboard app.",
};

// ---- one-shot excuse builder ----------------------------------------------
export function buildExcuse({ animal, seed, intent = "fuck", name = "", context = {} }, r = rng(seed ^ 0x9e3779b9)) {
  const events = typeAs(animal, seed, 12);
  const raw = render(events);
  const near = closestPlausible(raw, intent);
  const addressee = pickAddress(name, r);
  return {
    animal,
    raw,
    plausible: near.text,
    intent: near.intent,
    distance: near.d,
    score: gullibility(near, context),
    addressee,
    stamp: events.stamp ?? null,
    popup: animal === "elephant" ? ELEPHANT_POPUP : null,
    aside: "(my son)",
    apology: "Sorry, my apologies again.",
  };
}
