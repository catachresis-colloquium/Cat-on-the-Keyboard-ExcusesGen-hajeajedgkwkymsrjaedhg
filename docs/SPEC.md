# Cat-on-keyboard excuse generator: spec

Status: core logic written and tested. UI, storage, AffineScript, Zig and Idris2 layers are **designed, not built**, as requested.

Layers, in the order you asked for: 1 clean code, 2 requirements, 3 marketing, 4 LLM prompt.

---

## 1. Clean code (what exists now)

| File | Purpose |
|---|---|
| `src/core.js` | Pure, DOM-free logic: seeded PRNG, QWERTY geometry, four animal models, render, near-miss lexicon, Levenshtein, closest match, name sanitising, gullibility heuristic, elephant popup |
| `test/core.test.mjs` | 16 `node:test` tests. Run: `node --test test/core.test.mjs` (passes 16/16 on Node 22.24) |

Design choices:
- **Deterministic by seed.** The same seed gives the same excuse, so a bug report can replay it.
- **Animal = entropy source, not a string.** Each model emits timed keystrokes. Timing is part of the output, which is what lets "how long before it sends" mean something.
- **Elephant is a stamp.** One event with every key in a radius struck at `t = 0`. It carries the second "tap dancing elephant" popup, separate from the excuse.
- **Scores are normalised by length.** Raw edit distance rewards short strings, which made elephant stamps look artificially convincing. Found by sampling, fixed, and pinned by a test.
- **Gullibility is labelled a heuristic.** The output is a fun number, not a measured probability. The UI must say so.

Known limits (honest):
- Twelve random keys almost never land near a real word. So most cat and hamster output reads as "obviously a cat", which is the joke, but it also means the "closest plausible" is often weak. A better version would mangle the *intended* phrase with the animal's own slips (neighbour-key swap, drop, double) and pick the nearest. That is a later step, not in this slice.
- The lexicon is hand-written and tiny. It is not a corpus, as you asked.

---

## 2. Requirements (testable statements)

Each one is a single check, so it can be turned into a test.

**Input**
- R1. The name box accepts free text, up to 40 characters after sanitising.
- R2. Sanitising strips markup and control characters. `<b>Dan</b>` becomes `bDanb`.
- R3. An empty name falls back to an honorific or pet name, chosen by seed.

**Animals**
- R4. Four animals: cat, hamster, elephant, toddler.
- R5. Every keystroke is on the layout or is backspace or Enter.
- R6. Timestamps never go backwards.
- R7. Elephant emits one stamp in which all keys strike at `t = 0`, and the centre key is included.
- R8. Hamster never repeats a key more than twice in a row.
- R9. Backspace removes exactly one prior key.

**Excuse**
- R10. The same seed gives the same output.
- R11. The output has the raw garbage, the closest plausible string, the intent, the edit distance and a score.
- R12. The aside "(my son)" and the apology are always present.
- R13. The elephant popup appears only for elephant.
- R14. The score is in [0, 100], falls under an interrogator or already-angry context, and is length-normalised.

**Accessibility (WCAG 2.2 AA target)**
- R15. Every control is reachable by keyboard alone, with a visible focus ring (2.4.7).
- R16. Target size at least 24×24 CSS px (2.5.8).
- R17. Colour is never the only signal, which covers colour-blind users (1.4.1).
- R18. Live output goes to an `aria-live="polite"` region. The elephant popup is `role="alertdialog"` with focus moved into it.
- R19. Contrast at least 4.5:1 for text (1.4.3).
- R20. Optional braille and Morse output as alternative text, not as styling.
- R21. Eye-pointer / gaze input works through the standard pointer path, with no hover-only actions.

**Safety (the most important section for a tool that writes to a boss)**
- R22. Nothing is sent. The tool only *shows* text. Copying is an explicit user action.
- R23. A "are you sure this goes to your boss?" confirmation is shown before copy, with a default of cancel.
- R24. Names are stored only where the user chose (see storage below). No network calls in the default mode.
- R27. The front page is a static `index.html` plus `core.js`, with no build step, server or network calls. It runs by opening the file or from any static host.
- R28. Visible copy never names the implementation language. The language appears only in a developer note in the footer.

**Storage (decided: stateless, see section 5)**
- R25. Nothing is persisted. No save button, no database, no local storage. Each excuse is regenerated from its seed on demand.
- R26. The page holds the name and excuse in memory only, and clears them on reload or when the user presses "clear".

---

## 3. Marketing copy

**Front door: a static page.** The first thing a visitor sees is a working page, not a description of how it was built. It is one `index.html` plus `core.js`, with no build step, no server and no network calls. Anyone can open the page, read the source and see plain JavaScript. The implementation language (AffineScript, later) is never named in the page or its headline copy. It appears only in a developer note, linked from the footer, for people who ask "what is this written in?".

**Headline:** *The cat did it. Officially. Probably.*

**Subhead:** Accidental messages happen. This one has a witness with paws, a tail-sweep and a fifteen-second pause before it hits send.

**Body:** Type the name. Pick the animal. Watch the keyboard get stomped. Get a plausible-looking near miss, a score for how gullible the recipient is, and a note that says *"my son drew a great cat god."* Everything stays on your device.

**Feature list**
- Four animals, each with its own keystroke personality
- An elephant that stamps the whole keyboard at once, plus a pop-up to fix your whiteboard app
- Scores that are openly fun, not fake science
- Built for screen readers, braille, Morse and colour-blind users
- Nothing is sent. Ever. You copy it yourself, after a confirmation

**Disclaimer:** A joke tool. Not a real excuse, not a real probability, and not a substitute for an apology in person.

---

## 4. LLM prompt (for generating a formatted page from this spec)

```
You are building a single-file HTML page. Use only the attached src/core.js
as logic. Do not change its exports. Do not add network calls.

Requirements: the list R1–R26 in SPEC.md, verbatim.

Output: one index.html with CSS in a <style> block and JS in a <script type="module">
that imports core.js. Use semantic HTML, aria-live for output, role="alertdialog"
for the elephant popup, visible focus rings, targets ≥ 24px, contrast ≥ 4.5:1.

Constraints:
- No text that imitates a real person or organisation.
- The confirmation before copy defaults to cancel.
- Do not state that scores are probabilities. Label them as fun heuristics.

Before finishing, list which of R1–R26 you verified and how.
```

---

## 5. Choices, with recommendation and alternatives

Ranked by elegance and correctness first, then dependability, security and privacy, as you asked.

**A. Where names and excuses are stored**

**Chosen: stateless.** Nothing is stored, so there is no personal data at rest. The name box still takes free text, but it lives only in memory for the session (R24–R26).

Trade-off accepted: the "learning" part is dropped. Nothing is remembered between visits, so the tool cannot adapt to a user's history. If that comes back later, verisim (local-only, with forget-all) and LMDB via Zig are the options to revisit.

**B. Elephant popup**

1. **Separate `alertdialog` after the excuse (recommended).** Clear, accessible, keeps the joke split as you asked.
2. Inline banner. Quieter, but a screen reader may miss it.

**C. Animal models**

1. **Hand-tuned timing models (current).** Deterministic and testable.
2. Sampled from recorded real cat-on-keyboard traces. More authentic, needs data collection and raises a consent question, so it is a later step.

**D. Language layers (AffineScript, Idris2, Zig)**

Not built. The current logic is plain JS so it can be checked now. Porting to AffineScript with an Idris2 ABI and Zig FFI is a separate project and should start only after the JS behaviour is locked by these tests.

---

## 6. Beyond this repo (maintainable list)

- **verisim**: not needed for the stateless version. Revisit only if learning/persistence is wanted later.
- **AffineScript port**: needs its own repo and spec. Depends on the AffineScript toolchain's maturity, which I have not checked.
- **Idris2 ABI and Zig FFI**: only if the port goes ahead. The "all APIs in Zig, all ABIs in Idris2" rule applies there.
- **Hermeneut / MAA-framework review**: an ethics and safety review of "tool that writes to a boss". This is a candidate for the hermeneut tool, since the interesting question is about the design of the confirmation step, not the code.
- **Accessibility audit**: run axe and a real screen-reader pass on the built page. Not yet done.
- **Lexicon growth**: hand-written only. Growing it is a content task, not code.
