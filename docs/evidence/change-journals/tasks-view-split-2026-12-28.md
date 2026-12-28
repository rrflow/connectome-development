# The Tasks view is cut along what each section uses

**Status:** first part built; the view is not yet whole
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

## Not done

- `TaskDetail` is still about 1,240 lines. The rest of the assessment panel and the proposal
  share state with the 12 actions; the next cut gathers that state into hooks by duty
  (the budget, the assessment, the worker), and only then can their sections leave.
- `Tasks.tsx` is still over the 400-line limit and stays on that list, smaller.
- No `.section` suffix yet: these four take what they show as inputs, so they are components.
