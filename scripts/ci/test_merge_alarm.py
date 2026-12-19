#!/usr/bin/env python3
"""Regressions for the merge alarm, against a recorded fake of the `gh` command."""

import json
import unittest

import merge_alarm


class FakeGitHub:
    """Answers `gh` the way GitHub would and records every write."""

    def __init__(self, pull=None, issues=(), jobs=(), notes=None):
        self.jobs = list(jobs)
        self.notes = notes or {}
        self.pull = {
            "state": "OPEN",
            "isDraft": False,
            "headRefOid": "abc",
            "author": {"login": "owner", "is_bot": False},
            "url": "https://example.test/pull/7",
            **(pull or {}),
        }
        self.issues = list(issues)
        self.writes = []

    def __call__(self, *args):
        if args[:2] == ("issue", "list"):
            return json.dumps(self.issues)
        if args[:2] == ("pr", "view"):
            return json.dumps(self.pull)
        if args[:2] == ("pr", "list"):
            return json.dumps([{"number": 7}])
        if args[0] == "api" and "/jobs" in args[1]:
            return json.dumps({"jobs": self.jobs})
        if args[0] == "api" and "/annotations" in args[1]:
            return json.dumps(self.notes.get(int(args[1].split("/")[-2]), []))
        self.writes.append(args)
        return ""

    def wrote(self, *prefix):
        return [write for write in self.writes if write[: len(prefix)] == prefix]


def dequeued(reason="CI_FAILURE"):
    return {"action": "dequeued", "reason": reason, "pull_request": {"number": 7}}


def run_event(**overrides):
    workflow_run = {
        "event": "merge_group",
        "conclusion": "failure",
        "name": "ci",
        "html_url": "https://example.test/run/1",
        "head_branch": "gh-readonly-queue/main/pr-7-abc123",
        "head_sha": "abc",
        "pull_requests": [],
        "id": 501,
        "run_attempt": 1,
        **overrides,
    }
    return {
        "workflow_run": workflow_run,
        "repository": {"default_branch": "main", "full_name": "example/connectome"},
    }


def job(number, name, conclusion, runner="GitHub Actions 1"):
    return {"id": number, "name": name, "conclusion": conclusion, "runner_name": runner}


NO_MAC = [
    {"message": "The job was not acquired by Runner of type hosted even after multiple attempts"},
    {"message": "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times."},
]
PASSED = [job(1, "Native ubuntu-22.04", "success"), job(2, "Native windows-2025", "success")]
STARVED = job(3, "Native macos-15", "cancelled", runner="")
GATE = job(4, "ci-gate", "failure")


def dispatch(name, event, github):
    naps = []
    merge_alarm.dispatch(name, event, github, naps.append)
    return naps


class MergeAlarmTests(unittest.TestCase):
    def test_a_failed_queue_run_opens_one_issue_and_comments(self):
        github = FakeGitHub()
        dispatch("workflow_run", run_event(), github)
        created = github.wrote("issue", "create")
        self.assertEqual(len(created), 1)
        self.assertIn("Merge blocked: PR #7", created[0])
        body = created[0][created[0].index("--body") + 1]
        self.assertIn("@owner", body)
        self.assertIn("https://example.test/run/1", body)
        self.assertIn("gh pr merge 7 --auto --merge", body)
        self.assertEqual(len(github.wrote("pr", "comment")), 1)

    def test_a_second_failure_adds_to_the_open_issue(self):
        github = FakeGitHub(issues=[{"number": 3, "title": "Merge blocked: PR #7"}])
        dispatch("workflow_run", run_event(), github)
        self.assertEqual(github.wrote("issue", "create"), [])
        self.assertEqual(len(github.wrote("issue", "comment", "3")), 1)
        self.assertEqual(github.wrote("pr", "comment"), [])

    def test_cancelled_and_successful_candidates_stay_quiet(self):
        for conclusion in ("cancelled", "success", "skipped"):
            with self.subTest(conclusion=conclusion):
                github = FakeGitHub()
                dispatch("workflow_run", run_event(conclusion=conclusion), github)
                self.assertEqual(github.writes, [])

    def test_a_failure_on_a_superseded_commit_stays_quiet(self):
        github = FakeGitHub(pull={"headRefOid": "newer"})
        dispatch("workflow_run", run_event(event="pull_request", pull_requests=[{"number": 7}]), github)
        self.assertEqual(github.writes, [])

    def test_a_draft_stays_quiet(self):
        github = FakeGitHub(pull={"isDraft": True})
        dispatch("workflow_run", run_event(), github)
        self.assertEqual(github.writes, [])

    def test_a_pull_request_failure_without_a_link_is_found_by_branch(self):
        github = FakeGitHub()
        dispatch("workflow_run", run_event(event="pull_request", head_branch="agent/x"), github)
        self.assertEqual(len(github.wrote("issue", "create")), 1)

    def test_an_unattributable_queue_branch_stays_quiet(self):
        github = FakeGitHub()
        dispatch("workflow_run", run_event(head_branch="something-else"), github)
        self.assertEqual(github.writes, [])

    def test_a_merge_leaving_the_queue_is_not_an_alarm(self):
        github = FakeGitHub(pull={"state": "MERGED"})
        dispatch("pull_request", dequeued("MERGE"), github)
        self.assertEqual(github.writes, [])

    def test_a_removal_that_settles_open_sounds_after_waiting(self):
        github = FakeGitHub()
        naps = dispatch("pull_request", dequeued(), github)
        self.assertEqual(len(naps), merge_alarm.STATE_CHECKS - 1)
        created = github.wrote("issue", "create")
        self.assertEqual(len(created), 1)
        self.assertIn("CI_FAILURE", created[0][created[0].index("--body") + 1])

    def test_closing_the_pull_request_closes_its_issue(self):
        for merged, word in ((True, "merged"), (False, "closed without merging")):
            with self.subTest(merged=merged):
                github = FakeGitHub(issues=[{"number": 3, "title": "Merge blocked: PR #7"}])
                event = {"action": "closed", "pull_request": {"number": 7, "merged": merged}}
                dispatch("pull_request", event, github)
                closed = github.wrote("issue", "close", "3")
                self.assertEqual(len(closed), 1)
                self.assertIn(word, closed[0][-1])

    def test_red_main_opens_and_green_main_closes(self):
        red = FakeGitHub()
        dispatch("workflow_run", run_event(event="push", head_branch="main"), red)
        self.assertIn("Main is red: ci", red.wrote("issue", "create")[0])
        green = FakeGitHub(issues=[{"number": 9, "title": "Main is red: ci"}])
        dispatch("workflow_run", run_event(event="push", head_branch="main", conclusion="success"), green)
        self.assertEqual(len(green.wrote("issue", "close", "9")), 1)

    def test_a_push_to_another_branch_stays_quiet(self):
        github = FakeGitHub()
        dispatch("workflow_run", run_event(event="push", head_branch="agent/x"), github)
        self.assertEqual(github.writes, [])

    def test_a_bot_author_is_not_mentioned(self):
        github = FakeGitHub(pull={"author": {"login": "app/x", "is_bot": True}})
        dispatch("workflow_run", run_event(), github)
        created = github.wrote("issue", "create")[0]
        self.assertNotIn("@app/x", created[created.index("--body") + 1])

    def test_a_run_github_gave_no_machine_is_run_again_once_without_an_alarm(self):
        github = FakeGitHub(jobs=[*PASSED, STARVED, GATE], notes={3: NO_MAC})
        dispatch("workflow_run", run_event(), github)
        self.assertEqual(github.writes, [("run", "rerun", "501", "--failed")])
        main = FakeGitHub(jobs=[*PASSED, STARVED, GATE], notes={3: NO_MAC})
        dispatch("workflow_run", run_event(event="push", head_branch="main"), main)
        self.assertEqual(main.writes, [("run", "rerun", "501", "--failed")])

    def test_a_second_attempt_without_a_machine_sounds_the_alarm(self):
        github = FakeGitHub(jobs=[*PASSED, STARVED, GATE], notes={3: NO_MAC})
        dispatch("workflow_run", run_event(run_attempt=2), github)
        self.assertEqual(github.wrote("run", "rerun"), [])
        self.assertEqual(len(github.wrote("issue", "create")), 1)

    def test_a_job_that_ran_and_failed_is_never_run_again(self):
        failed = job(5, "Frontend build and render smoke", "failure")
        for jobs, notes in (
            # A real failure beside the missing machine.
            ([*PASSED, STARVED, failed, GATE], {3: NO_MAC}),
            # A job cancelled after it had a machine.
            ([*PASSED, job(3, "Native macos-15", "cancelled"), GATE], {3: NO_MAC}),
            # A job with no machine and no word from GitHub that this is why.
            ([*PASSED, STARVED, GATE], {}),
            # Only the gate failed.
            ([*PASSED, GATE], {}),
        ):
            with self.subTest(jobs=[each["name"] for each in jobs], notes=bool(notes)):
                github = FakeGitHub(jobs=jobs, notes=notes)
                dispatch("workflow_run", run_event(), github)
                self.assertEqual(github.wrote("run", "rerun"), [])
                self.assertEqual(len(github.wrote("issue", "create")), 1)


if __name__ == "__main__":
    unittest.main()
