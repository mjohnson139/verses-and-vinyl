---
title: "A preview branch must have every commit on main"
module: process
date: 2026-12-18
problem_type: workflow_issue
component: ci
severity: high
tags: [preview, eas-update, preview-lock, merge, regression]
applies_when:
  - "A PR waits for the preview channel while another PR is merged"
  - "The owner reports that a feature that was on V&V Preview is gone"
---

# A preview branch must have every commit on main

## Context

On 2026-12-17 the owner passed PR #187 (the Demos library). It was merged. The preview lock then gave the channel to PR #188 (the OpenRouter key field in Song demos). The workflow published the head of #188. That branch was cut from `main` before #187 was merged, so the update had no Demos library. On 2026-12-18 the owner asked: "Where did demos section go??"

The workflow publishes a PR's own head, not GitHub's merge commit, so that the footer names a commit the owner can find. That choice is correct, but it lets a branch that is behind `main` take merged work off the app.

## Guidance

1. The `verify` job of `.github/workflows/eas-update.yml` now stops a preview when the PR head does not have every commit on the base branch. The update that is on the channel stays.
2. When that check fails, merge `main` into the PR branch and push. Do not rebase a branch that the owner tests. The push publishes.
3. Expect this check to fail for the next waiting PR each time the holder is merged. That is the check doing its job.
4. When the owner reports that a feature is gone from V&V Preview, compare the footer hash with `main`: `git merge-base --is-ancestor origin/main <hash>`. If it fails, the preview branch is behind `main`.
