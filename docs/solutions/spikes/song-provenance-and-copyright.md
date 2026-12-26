---
title: What a song record must hold when a songwriter uses AI (US copyright)
module: domain, app
date: 2026-12-26
problem_type: research
component: song record
severity: medium
tags: [copyright, provenance, ai, melody, lyrics, registration, ascap, bmi, socan, timestamp]
---

# What a song record must hold when a songwriter uses AI

This is research for a product decision, not legal advice. A copyright lawyer must check the report text before version 1 makes any claim about it. It covers the United States only.

**How it was checked:** on 2026-12-26, with web searches limited to copyright.gov, law and performing rights sites. The cloud session could not open these sites, so the text comes from the search results, not from the full pages. Read the full pages before you write the draft form words (#254).

## Findings

| Finding | Source | What it means for the app |
|---|---|---|
| A person must be the author. The Supreme Court did not take the *Thaler* case on 2 March 2026, so this rule stands | [Holland & Knight](https://www.hklaw.com/en/insights/publications/2026/03/the-final-word-supreme-court-refuses-to-hear-case-on-ai-authorship) | Separate human parts from AI parts |
| With the tools of today, prompts alone do not make a person the author of the output | [Copyright Office, Part 2 report, January 2025](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf); [testimony, 12 May 2026](https://copyright.gov/laws/hearings/Testimony-Register-Shira-Perlmutter-May-12-2026-Hearing-Senate-Judiciary-IP-Subcommittee.pdf) | Keep each ask, but never show an ask as authorship of the words that came back |
| A person's own work can stay protected when it can be seen in the AI output. A person can also protect their changes to AI output and their arrangement of it | Part 2 report | Keep the melody and the words from before the AI step. Keep the edits after it |
| The applicant must disclose AI material that is more than minimal. "Author Created" describes the human part. "Material Excluded" describes the AI part. Do not list the AI as an author | [Registration guidance, 88 FR 16190, March 2023](https://www.federalregister.gov/documents/2023/03/16/2023-05321/copyright-registration-guidance-works-containing-material-generated-by-artificial-intelligence) | The report gives draft words for these two fields |
| The Office planned more guidance on this for later in 2026. We did not find it | Testimony, 12 May 2026 | Read copyright.gov again before #254 |
| Copyright starts when the work is fixed, for example written or recorded. A melody that is only sung is not fixed | [17 U.S.C. § 102(a)](https://www.copyright.gov/title17/); [Circular 50](https://www.copyright.gov/circs/circ50.pdf) | A melody recording has value by itself |
| The song (words and music) and a recording of it are two different works | Circular 50 | Keep the melody separate from the demo |
| To mail a copy to yourself does not replace registration | [Copyright Office FAQ](https://www.copyright.gov/help/faq/faq-general.html) | The app must not sell the record as protection |
| A US work usually needs registration before a lawsuit. A registration made before, or within 5 years after, first publication is evidence that the copyright is valid. Late registration can lose statutory damages and attorney's fees | [17 U.S.C. §§ 410 to 412](https://www.copyright.gov/title17/92chap4.html) | The report points to registration as the next step |
| ASCAP, BMI and SOCAN accept songs that are partly made with AI, and refuse songs that are fully made with AI | [ASCAP, October 2025](https://www.ascap.com/press/2025/10/10-28-ai-registration-policies); [BMI](https://www.bmi.com/specials/bmi-and-ai) | The same record helps there too |

*Allen v. Perlmutter* (an image made with more than 600 prompts) had no decision that we found. It can change the rule about prompts.

## Options for a stronger date

| Option | Good | Bad | Decision |
|---|---|---|---|
| Fingerprints (SHA-256) that link the events | Finds a damaged, changed or missing event. No host | A person who controls the device can make the full record again | Use |
| The songwriter's own iCloud Drive or Google Drive | Already planned. The cloud keeps its own file dates | Weak. The app does not control or show these dates | Comes with epic #4 |
| A time-stamp service (RFC 3161) or OpenTimestamps | A date that does not come from the device | A new host. A hard line forbids it | Not now |
| Copyright registration | A date and a certificate from the government | Costs money. The songwriter does it | The report points to it |

## What the code does today

- `domain/src/versions.ts`: `checkpoint` marks each version `by: 'you'`. A version saved after the helper wrote words has the same mark.
- `MAX_VERSIONS` is 60. `MAX_TURNS` in `songChatRequest.ts` is 6, and the chat file goes away with the song.
- `DemoInfo` keeps the model and the sound settings, but not the words that were sent.
- `applyReview` and `runApplyFlow` know what was kept and skipped, then drop it.
- `audioPlugin` in `app/app.config.ts` turns the microphone off.

## Decision

Build the record first, then melodies, then the screen and the report: epic #246 and [the plan](../../plans/2026-12-26-melody-and-song-record.md).
