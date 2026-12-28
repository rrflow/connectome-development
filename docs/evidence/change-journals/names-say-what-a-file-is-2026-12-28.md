# Every file name says what the file is

**Status:** built
**Date:** 2026-12-28

## Why

Owner, 2026-12-28: "we need to get this truly normalized and folders and files truly organized the
breakages are fine and worth it now during pre-release if we are truly getting these files and
folders properly organized and then refractored if mixing massive logic and duties".

After the regroup, 94 files still broke the naming rule: components were named two ways (182 in
`PascalCase`, 148 in kebab-case on 2026-12-27).

## What it does

1. **86 component files are `PascalCase.tsx`.** `calls-view.tsx` is `CallsView.tsx`.
2. **Five files that hold no interface markup are plain modules**: `project/context.ts`,
   `project/types.ts`, `shell/stores/config.ts`, `shell/stores/interface.ts`, and
   `shared/ui/inspector/inspector-context.ts`. Which files hold markup was read with the
   TypeScript parser, not guessed from the name.
3. **A hook that draws keeps a hook's name.** Three hooks are `.tsx` files because they return
   markup; the rule now says `useThing.ts`, or `useThing.tsx` when it draws something.
4. **The list of breakages went from 164 to 70**: 62 upward imports and 8 index files. No name
   breaks the rule.

No code changed except import paths.

## Evidence

| What | Result |
|---|---|
| `tsc --noEmit` | no error |
| Every import against the exact letter case of the file it names (2,386 imports) | all resolve. Windows ignores case and the Linux gate does not, so this was checked apart from the compiler |
| `pnpm check` | pass, with the structure gate at 70 recorded, none new |
| `scripts/test-structure.mjs` | 10 passed |
| `pnpm build`, then the whole browser suite | 107 passed |

## Failed once in the gate

The first run failed "Build frontend" on Linux: `index.html` loads `/src/app/start.tsx`, and the
file had become `Start.tsx`. Windows ignores letter case, so the local build passed. The check of
letter case had covered imports inside `src` only. It was widened to every file outside `src` that
names a source path (503 paths): that one was the only mismatch, and it is corrected.

## Not done

- **Not pushed.** Connectome's `main` is red (alarm 202): GitHub did not give the macOS job a
  machine. Nothing is pushed while an alarm is open.
- 62 upward imports and 8 index files remain.
- No file was split. 39 files are over 300 lines; the largest is `RecordsTab.tsx` at 1,004.
- No `.page` or `.section` file exists yet.
- The native suite was not run; one comment there names a renamed file and was corrected.
