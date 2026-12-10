---
title: "Merge device-tested work only after the owner passes it"
module: process
date: 2026-12-10
problem_type: workflow_issue
component: process
severity: medium
tags: [merge, preview, device-test, owner, pull-request]
applies_when:
  - "A session has permission to merge and a PR changes something the owner sees or touches on a device"
  - "A PR is ready on green checks but the owner has not tested it on V&V Preview"
---

# Merge device-tested work only after the owner passes it

## Context

On 2026-12-10 the owner gave a session permission to merge PRs that would otherwise block progress. The session merged PRs #122 to #125 (Settings, the song chat, the helper tools, and UI fixes) on green checks, before the owner tested them on a device.

The owner then tested the Settings screen on an iPhone and found four problems: a cut-off placeholder, a wrong AI icon, a strange settings icon, and an off switch that was almost invisible. The fixes went into PR #125, which was also merged before the owner tested it.

The owner asked: "It should be working in a branch for these fixes, right?" The owner expected the flow of PR #74: the PR stays on its branch, the branch goes to V&V Preview, the owner tests it, the session fixes it on the same branch, and the merge comes after the owner's pass.

## Guidance

1. **Sort the PR first.** If the owner must see or touch the change on a device (a screen, a control, an icon, motion, copy on a screen), it is device-tested work.
2. **Keep device-tested work on its branch.** Do not merge it on green checks, also when you have permission to merge.
3. **Publish the branch to V&V Preview.** Give the owner the commit hash and the test steps in ASD-STE100. If the session cannot reach Expo, give the owner a prompt that publishes the branch from the Mac.
4. **Fix on the same branch.** Each fix gets a new hash and a new publish.
5. **Merge after the owner says that it passes.**
6. **Do not stack device-tested PRs on unmerged ones without a reason.** If the next issue needs the code, branch from the open PR's branch and say so in the PR body.

Work with no device test (docs, process, CI, `domain/` logic with full tests) can merge on green checks.

## Why This Matters

- A merge before the test puts unchecked UI on `main` and on the "Verses & Vinyl" app.
- A fix after the merge needs a new PR, so the history of one change is in two places.
- The owner loses the moment to say "not like this" before the change becomes the base for more work.

## When to Apply

- Every PR that changes what the owner sees or touches on a device.
- Also when the owner has given a session permission to merge: that permission is for work that would otherwise block progress, not for work that waits on the owner's test.
