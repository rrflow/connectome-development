# A run GitHub gave no machine is run again once

**Status:** built
**Date:** 2026-12-19

## Why

Owner, 2026-12-19: "macos is constantly fucking failing why are you not getting these source issues
properly resolved", then "so if no mac we need to properly fix this and either I provide one and
worry about it later even confirm if github even offers a mac".

Read on 2026-12-19: of the last 30 runs of Connectome CI, the macOS job ran 11 times and passed 11
times. The two macOS alarms (pull requests #175 and #191) were jobs cancelled after 15 minutes with
no runner attached and no step run. GitHub's note on both: "The job was not acquired by Runner of
type hosted even after multiple attempts" and "Due to capacity constraints, jobs targeting macOS
arm64 runners may experience longer queue times." GitHub does offer hosted Macs, free for a public
repository; it did not have one at those two moments. Each time the gate failed, an alarm opened and
the pull request waited for a person to run the job again.

## What it does

`scripts/ci/merge_alarm.py` asks, before any alarm, whether a first attempt failed for that reason
alone. It is so when every job that did not pass was cancelled with no runner and carries GitHub's
"was not acquired by Runner" note, the gate job aside. Then the failed jobs are run again and no
alarm is raised. A second attempt that fails raises the alarm whatever the reason.

It is never so when any job ran and did not pass, when a cancelled job had a runner, or when GitHub
gave no such note. No check is removed or made optional.

The alarm workflow gains `actions: write`, which running a job again needs.

## Evidence

`python3 scripts/ci/test_merge_alarm.py`: 16 pass. Three are new: the retry on a pull request and on
`main`; the alarm on a second attempt; four cases that must never be run again.

## Not done

- Not seen on GitHub yet: it acts only the next time GitHub has no machine.
- GitHub's Intel Macs (`macos-15-intel`) are a separate pool and are not used. A Mac of the owner's
  as a runner is the owner's to decide later.
- The engine repository's alarm is unchanged; its pull-request gate has no macOS job.
