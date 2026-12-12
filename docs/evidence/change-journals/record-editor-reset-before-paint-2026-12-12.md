# The record editor no longer wipes what is typed as it opens

**Status:** active landing evidence
**Owner:** the native RRFlow client work; alarm 167 (Main is red: Connectome CI)

## Change brief

**Baseline:** `main` at `11957869`.

**Why:** Connectome CI failed on `main` at `cf1e9204` (run 49015398790) and opened alarm 167. The same tree had passed on its pull request. An open alarm is repaired before new work.

**What failed:** `tests/smoke/explorer.spec.ts:117`, "a record is created and another retired, each through the engine's preview". The test types the id `grace` into the record creator and creates the record. The write the engine was sent carried a generated id, `0mxksy2t9-u219yn6m`, not `grace`.

**Cause, from reading the code, not reproduced:** `src/providers/Inspector/RecordEditor.tsx` fills its form in an effect that runs each time the editor opens on a new target, and that effect sets the id to empty. It was a passive effect, which React runs after the browser has painted the form. Anything typed between the paint and the effect is wiped, and `preview` then generates an id because the field is empty. Nothing else in the file clears the id. On a slow machine the gap is long enough for the test's first keystrokes; a person typing immediately could lose them the same way.

**Target:** the reset runs before the form can be typed into.

**Change:** the effect is a layout effect, which React runs before the browser paints.

## Verified for the record

*Changed:* `src/providers/Inspector/RecordEditor.tsx` (one hook, and a comment saying why).

*Checks:* `pnpm exec playwright test tests/smoke/explorer.spec.ts --repeat-each 15` passed 45 of 45. `tsc --noEmit` and `biome check` on the file passed. `pnpm build` passed.

## Not proven

- The failure was not reproduced locally before the change, so the 45 passes show the test is stable here, not that this was the cause. The cause rests on the code: one place clears the id, and it ran after paint.
- The other fields the same reset fills (table, contents) were exposed to the same gap; no failure of theirs has been seen.
