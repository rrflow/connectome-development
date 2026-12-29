# The Tasks view is cut along what each section uses

**Status:** built
**Date:** 2026-12-28

## Why

Owner, 2026-12-28: "and then refractored if mixing massive logic and duties".

`Tasks.tsx` was 1,869 lines. One component in it, `TaskDetail`, was 1,522 lines: about 26 pieces
of state, 33 hooks, 12 actions and a 766-line screen.

## How the cuts were chosen

Not by eye. For each section of the screen, the TypeScript compiler was asked what the section
uses from the component around it. A section that uses few values is a component waiting to be
named; one that uses many shares state that has to be gathered first.

| Section | Lines | Values it used from the component |
|---|---|---|
| Worker draft | 36 | 1 |
| Worker review | 67 | 10 |
| Budget | 69 | 11 |
| Proposal | 128 | 17 |
| Assessment | 333 | 43 |

## What it does

1. **`WorkerDraftView.tsx`**: one draft in, nothing read.
2. **`WorkerReviewPanel.tsx`**: what a draft would send, for approval.
3. **`TaskBudgetPanel.tsx`**: the budget as the engine holds it, or the three limits to give it one.
4. **`AssessmentQuestionForm.tsx`**: the question of one assessment. Its nine separate pieces of
   state are one value, `AssessmentQuestion`; every change is a new question, and the owner of the
   form drops any answer to the old one, as each input did before.

`Tasks.tsx` is 1,590 lines. No behaviour changed.

## Evidence

| What | Result |
|---|---|
| `tsc --noEmit` | no error |
| `pnpm check` | pass; structure gate at 0 |
| `pnpm build`, then the whole browser suite | 107 passed. `tests/smoke/connectome.spec.ts` drives the budget, the worker request and the assessment form |

## Failed once in the gate

One browser test of 107 timed out at its 30-second limit on the gate's Linux runner:
`workbench-guided.spec.ts`, "every guided step, skill lens and routine step opens a view the
project has". It is not about the Tasks view. It walked every step of two route plans and two
routines in one test, and took 13.4 seconds on a developer's machine in each of three runs; the
gate's runner is slower by a factor that was not measured, only bounded: the test had passed
there before, and did not this time.

It is now two tests with the same assertions, 9.2 and 5.3 seconds here. That the timeout was
load and nothing else is the reading of those numbers, not a proof.

## Second part: the logic by duty, and the last two sections

Owner, 2026-12-28: "Finish the Tasks split: gather the remaining shared state into three hooks by
duty (budget, assessment, worker) so the assessment panel and the proposal can leave the main
component."

The compiler's map of what each action uses showed every action touching shared flags (the
error, busy, needs-readback, the budget), so three hooks could not each own their state. The
shape that keeps behaviour exactly:

| File in `tasks/detail/` | Holds | Lines |
|---|---|---|
| `useTaskDetailState.ts` | all the state and its four effects, in their original order | 226 |
| `useTaskBudget.ts` | refresh, configure, prepare, stop, resume | 204 |
| `useTaskWorker.ts` | propose, review, read sources, request a draft | 225 |
| `useTaskAssessment.ts` | prepare, request and read back an assessment | 319 |
| `useTaskDetail.ts` | the four as one value the screen reads | 18 |
| `task-rules.ts` | the pure rules that were beside the component | 104 |

`TaskAssessmentPanel.tsx` and `TaskProposalPanel.tsx` take that one value. `TaskDetailView.tsx`
is the open task; `Tasks.tsx` is the list, 203 lines, and is off the list of oversize files.
Largest file of the view: 319 lines. It was one file of 1,869.

The files were generated from the syntax tree, not retyped. Afterwards every one of the 56
statements that moved, and the screen's markup, was compared with the original ignoring
whitespace: all read the same.

## A regression made and caught on the way

The first run of the browser tests after the hooks failed one: an assessment test counted 7,462
reads where 10 were expected. Cause: the formatter had been run with its unsafe fixes to remove
unused imports, and it also rewrote one effect's dependency list, adding a value that is new on
every render. Nothing was pushed. The dependency list was restored, the effect put in the state
hook where the linter can see its setters are stable (its original position among the effects),
and unsafe fixes are not used again; unused names are removed by a script that removes only those.

## Proof that no screen changed

Owner, 2026-12-28: "stop taking shortcuts and do not fucking dump views just to go green on
builds". Measured against Connectome as it was before the day's reorganization (`b18115c6`):

| What | Before | Now |
|---|---|---|
| Route files | 51 | 54: none removed, the 3 of the Developer area added the day before |
| Menu entries | 40 | 43: none removed |
| Every view of an open project, captured and compared pixel by pixel | 37 images | 37 identical, 0 changed, 0 on one side only |

The capture is now in the repository, `tests/smoke/every-view.capture.spec.ts`, run only when
asked; `tests/visual/README.md` says how. It shows each view as it first opens; an opened task
is covered by the browser tests, which drive the budget, the worker request and the assessment.

One browser test was made deterministic: `code-editor.spec.ts` typed a word key by key and
expected one undo to remove it, which failed once on a loaded machine and passed 18 of 18 alone
on both the old and the new code. The word is now one input.

## Evidence for the second part

| What | Result |
|---|---|
| `tsc --noEmit`, `pnpm check` | no error; pass; structure gate at 0 |
| `pnpm build`, then the whole browser suite | 108 passed, 1 skipped (the capture) |
| Every-view capture against `b18115c6` | 37 identical |

## Not done

- Not opened in the desktop application; the native suite and the live engine tests were not run.
- The panels take the whole task detail. Narrowing each to what it reads is a later cut.
- No `.section` suffix yet.
