# Plan: verify every epic against a success rubric

Epic #67. Owner approved, 2026-12-05. The rule itself lives in `.github/dev-process.md`, "Verification and success rubrics"; this file keeps the reasons and the sources. The rubrics for #38, #4, #18 and #59 live in those epics; Part 3 is the first draft.

Sources:
- Matt's artifact "Loops & Graphs" (chapters 2, 3, 8, 9, 10, 11, 12).
- Addy Osmani, "Your Ambition is your Agent's Bottleneck" (X, 2026-12-02). First from a summary; then checked against the copy Matt sent. The summary was correct. The original adds four points that the rule now uses: "start with the hardest version you can check; you can skip rungs, but not checks"; finished work that nobody verifies or ships is inventory, not progress; track the time from evidence to decision, not only the revert rate; keep an IMPOSSIBLE.md of failed tasks and try them again with each new model.
- Related posts by the same author: "Own the outer loop" (evidence, then a verdict) and "How the Claude Code team thinks about verification" (a separate grader with a rubric, checks that a change cannot edit, a diff-triggered checklist, turn misses into rules).

---

## Part 1: the rule

The current text is in `.github/dev-process.md`, section "Verification and success rubrics". Summary:

1. Every epic has a success rubric before its first sub-issue: criterion, how it is checked, tier (A: a program can fail it; B: a separate reviewer or a screenshot baseline; C: the owner on a device, for feel only), pass bar. The gate passes when every row passes. Only the owner can lower a pass bar or remove a row.
2. Every work issue names its rows (`Rubric: R2, R4`). Write the tier A check first when possible.
3. The PR has one evidence line for each row it touches. The handoff updates a scorecard in the epic body.
4. Evidence is ranked: strong (tests, e2e assertions), medium (screenshot baseline, reviewer with rubric), weak (reviewer with no rubric), none (model confidence, empty log).
5. The worker never grades its own work. The reviewer gets the rows and the diff, not the worker's reasoning. A PR that deletes, skips or loosens a test says why. No retries or skips for flaky tests.
6. Every loop has a stop condition: two failures go back to the orchestrator; two review rounds with no new problem end the review; an issue that doubles in size gets split.
7. Return only the unit that failed, with the check, the evidence and the files in scope.
8. Sort changes by how hard they are to undo. Hard-to-undo PRs (data loss risk, native change, store release, new host) say so in the first line, and only the owner merges them.
9. Each bug that the checks miss gets a test that fails before the fix, a `ce-compound` run that writes the cause to `docs/solutions/` (owner, 2026-12-05), and a line in `docs/verification/checklist.md` that links to it.
10. The scorecard counts escaped bugs, reverts and days from evidence to decision. Failed tasks go in `docs/verification/impossible.md`.

Also changed: `AGENTS.md` (one line), the epic, feature and bug issue forms, the PR template, the `reviewer` agent (a verdict for each row), and the `delegate` and `write-handoff` skills.

---

## Part 2: ten 10X ideas for verification in this project

Each idea is a sub-issue of epic #67 (#69 to #78).

1. **Rubric rows become failing tests on day one.** When an epic starts, each tier A row becomes a `test.todo` (domain) or a skipped e2e scenario with the row id in its name (`R3: chords stay on their syllable`). Epic progress is then "rows green", counted by a small script, not a feeling.
2. **Property tests for "never lose words".** Use `fast-check` (dev only, no native code) in `domain/`. Generate thousands of edit sequences: save → load gives the same song; undo all → the original; ChordPro export → import gives the same song; Make Unique and the merge rules are idempotent. This turns our most important hard line into a tier A check.
3. **The prototype is the oracle.** Extract the prototype's pure functions (chord offsets, split, join, paste, arrange) into a test fixture, and run them against the `domain/` ports on generated inputs. Any difference is a bug or a recorded decision. "Behaviour like the prototype" becomes a test, not a review opinion.
4. **Shrink the owner's device checklist.** Playwright runs each rubric row at phone (390 px) and tablet (1024 px) widths, saves screenshots and compares them with baselines in `docs/screenshots/`. The owner then checks only feel (keyboard, haptics, motion) on the device, not layout.
5. **A network audit in e2e.** Every e2e run records each outbound request. The pass bar is zero requests, except to the allowed hosts. This checks the privacy hard line on every PR, and for the helper epic it proves "off means invisible".
6. **An independent rubric grader.** The `reviewer` agent gets a rubric mode: input is the rubric, the issue and the diff; output is pass / fail / no evidence for each row, with the file and line. It reads its rules from `main`, so a PR cannot change its own judge.
7. **A diff-triggered checklist** (`docs/verification/checklist.md`). Each line: trigger (for example "touches `domain/src/song*`" or "touches `app.json`"), the check ("run the save round-trip property test"; "make a preview build"), and the bug or PR it came from. The reviewer runs only the lines whose trigger matches.
8. **Escaped-bug loop, a "slop meter" and an impossible list.** Every bug the owner finds on a device gets a regression test and a checklist line. The epic scorecard counts escapes, reverts and days from evidence to decision. If escapes go up, the next issue adds checks, not features. Tasks that failed go in `docs/verification/impossible.md` and get tried again with each new model.
9. **Docs-only PRs do not publish a preview.** Add a `paths` filter to `eas-update.yml`, so a PR that changes only docs or templates does not replace the build under test. This removes a queue: rule and docs PRs (like this one) can open while the owner tests an app preview.
10. **The preview message comes from the rubric.** When a preview is ready, the session sends the owner the commit, then a test list made from the tier C rows of that PR, with a pass bar for each. The owner's answer goes straight into the epic scorecard.

---

## Part 3: draft rubrics for the open epics

### Epic #38: editor

| # | Criterion | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | No edit loses words: typing, paste, split, join, sections, linked repeats, Make Unique, arrange, undo and redo all survive save and reload | `domain/` property tests on generated edit sequences | A | 0 failures in 1,000 generated runs for each operation, in `npm run verify` |
| R2 | Each Phase 2 behaviour in `docs/concept-v0.3.md` "Feature scope" works in the app | One e2e scenario for each behaviour, named with its row | A | Every behaviour has a passing scenario |
| R3 | Chords stay over their syllable on wrapped lines, on phone and tablet widths | e2e at 390 px and 1024 px measures the chord position over its letter; screenshots | A + B | Offset 2 px or less on every fixture |
| R4 | The editor works with no network and no account | e2e with the network blocked; the network audit | A | All scenarios pass; 0 outbound requests |
| R5 | Lyrics and ChordPro exports keep the song | Export → import round trip, property test | A | Same song in 1,000 generated runs |
| R6 | Restoring a saved version gives the exact text and chords | Domain test for restore and compare | A | Byte-equal song |
| R7 | Writing and placing chords feels smooth: keyboard, sheets, motion, haptics (owner, 2026-12-05) | Owner device checklist in #37 | C | Owner ticks every row; no "clunky" item open |
| R8 | Gate: Nava writes a full song on iPhone and iPad | #37 | C | Owner records "yes" in #37 |

### Epic #4: foundation and backup

| # | Criterion | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | A save is crash-safe: a crash gives the old song or the new song, never a half song | Property test with a fake file system that stops each write at a random byte | A | 0 partial songs in 1,000 runs |
| R2 | Each change backs up within seconds, with nothing to press | Queue test with a fake cloud and a fake clock; device timing | A + C | Fake: upload 5 s or less after the last edit. Device: median under 10 s over 10 edits |
| R3 | Backup recovers from offline, errors, quota and app kill, with no duplicates | Fault-injection scripts against the fake cloud | A | Every script ends with a remote library equal to the local one |
| R4 | A new phone restores the whole library | Fake: restore equals the source library. Device: #17 | A + C | Byte-equal library; owner records "yes" in #17 |
| R5 | Backup status is always true | Status text tests for each queue state | A | Never "Backed up" while the queue has items |
| R6 | The app talks only to the songwriter's own cloud, with the smallest scope | Network audit; a static check for Google scope strings | A | 0 other hosts; only `drive.appdata` and `drive.file` |
| R7 | Gate: back up and restore on real devices | #17 | C | Owner records "yes" in #17 |

### Epic #18: print and Google Docs

| # | Criterion | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | Every export writes repeated sections out in play order | Domain tests on arranged fixtures | A | Order equals the arrangement for every fixture |
| R2 | A song reaches print or Google Docs in two taps | e2e counts the actions from the editor | A | 2 actions or fewer |
| R3 | Chords line up over lyrics in print and PDF | Print HTML rendered in Chromium, compared with a baseline; iPad print | A + C | Visual diff under threshold; owner ticks the iPad print row |
| R4 | The Google Doc keeps chords over lyrics, in the songwriter's own Drive, with `drive.file` only | Request-shape test with a fake Docs API; open on a device | A + C | Request matches the fixture; owner opens the doc |
| R5 | Plain lyrics and ChordPro go out through the share sheet unchanged | Round-trip tests | A | Same song |
| R6 | Gate: Nava prints and exports her own songs | Gate issue | C | Owner records "yes" |

### Epic #59: song helper chat (opt-in AI)

| # | Criterion | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | Off means invisible: no AI button or screen, and no AI request | e2e with the helper off: no helper elements; network audit | A | 0 helper elements; 0 requests to `api.anthropic.com` |
| R2 | On: the app sends only to Anthropic, and only when the songwriter sends | e2e with a mocked endpoint counts requests | A | Requests equal sends; 0 other hosts |
| R3 | The API key never leaves the keychain | Scan exports, backup payloads and logs for the key | A | 0 matches |
| R4 | Each change shows in a review; keep or skip each one; Apply is one undo step; Skip leaves the song unchanged | Domain tests for propose, review and apply | A | Skip all → byte-equal song; one undo reverses Apply |
| R5 | Bad model output never breaks a song | Fuzz `parseProposal` with malformed replies | A | 0 crashes; song unchanged in 1,000 runs |
| R6 | From a one-line idea, the helper gives verses, a chorus, chords and a structure | Independent grader on 5 recorded replies, with this rubric | B | 5 of 5 have all four parts |
| R7 | Gate: the owner writes a song from a one-line idea on an iPhone; Nava turns the helper off and sees no AI | Gate issue | C | Owner records "yes" for both |
