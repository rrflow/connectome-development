#!/usr/bin/env python3
"""How much of Connectome is still the upstream client it was forked from.

Counts, for every tracked source file, the lines whose last change (ignoring whitespace
and moves inside a file) was committed at or before the fork point: the last upstream
commit, e48f53b1 of 2026-03-18. A line counts as Connectome's own only once someone has
rewritten it. It needs the whole history, so it refuses a shallow clone.

    python scripts/ci/inherited_lines.py                 print the totals and the largest areas
    python scripts/ci/inherited_lines.py --write FILE    also save every file's count
    python scripts/ci/inherited_lines.py --check FILE    fail if the total has grown since FILE
"""
import collections
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

FORK_COMMIT = "e48f53b1"
FORK_TIME = 1773830925
SUFFIXES = (".ts", ".tsx", ".rs", ".scss", ".css", ".mjs", ".js", ".html")
ROOTS = ("src", "src-tauri/src", "scripts", "tests")


def git(*arguments):
    return subprocess.run(["git", *arguments], capture_output=True).stdout.decode("utf-8", "replace")


def blame(path):
    total = inherited = 0
    for line in git("blame", "-w", "-M", "--line-porcelain", "HEAD", "--", path).split("\n"):
        if line.startswith("committer-time "):
            total += 1
            inherited += int(line.split()[1]) <= FORK_TIME
    return path, total, inherited


def measure():
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        sys.exit("inherited-lines: this clone is shallow; the count needs the whole history")
    files = [name for name in git("ls-files", *ROOTS).split("\n") if name.endswith(SUFFIXES)]
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = [row for row in pool.map(blame, files) if row[1]]
    return {
        "fork": FORK_COMMIT,
        "measuredAt": git("rev-parse", "--short=8", "HEAD").strip(),
        "files": len(rows),
        "lines": sum(total for _, total, _ in rows),
        "inheritedLines": sum(inherited for _, _, inherited in rows),
        "inheritedFiles": sum(1 for _, _, inherited in rows if inherited),
        "byFile": {path: inherited for path, _, inherited in sorted(rows) if inherited},
        "_totals": {path: total for path, total, _ in rows},
    }


def area(path):
    parts = path.split("/")
    return "/".join(parts[:3]) if parts[0] == "src" and len(parts) > 3 else "/".join(parts[:2])


def main(arguments):
    measured = measure()
    totals = measured.pop("_totals")
    share = 100 * measured["inheritedLines"] / measured["lines"]
    print(
        f"inherited-lines: {measured['inheritedLines']} of {measured['lines']} lines ({share:.1f}%) "
        f"in {measured['inheritedFiles']} of {measured['files']} files, at {measured['measuredAt']}"
    )
    if "--check" in arguments:
        recorded = json.load(open(arguments[arguments.index("--check") + 1], encoding="utf-8"))
        if measured["inheritedLines"] > recorded["inheritedLines"]:
            sys.exit(f"inherited-lines: grew from {recorded['inheritedLines']}; upstream code is not brought back")
        return
    areas = collections.defaultdict(lambda: [0, 0])
    for path, inherited in measured["byFile"].items():
        areas[area(path)][0] += inherited
    for path, total in totals.items():
        areas[area(path)][1] += total
    for name, (inherited, total) in sorted(areas.items(), key=lambda item: -item[1][0])[:20]:
        if inherited:
            print(f"  {inherited:6} of {total:6}  {name}")
    if "--write" in arguments:
        out = arguments[arguments.index("--write") + 1]
        with open(out, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(measured, handle, indent="\t")
            handle.write("\n")


if __name__ == "__main__":
    main(sys.argv[1:])
