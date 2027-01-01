---
title: A text round trip passed 400 random songs and still lost words
module: domain
date: 2027-01-01
problem_type: logic_error
component: export
severity: high
tags: [chordpro, songText, export, round-trip, property-test, regex, fast-check]
symptoms:
  - "A lyric such as `{oh yeah}`, `# 1 in my heart` or `Am G` is gone after ChordPro export and import"
  - "A pasted line with 500 spaces freezes the app for seconds"
root_cause: "The random songs in the property test had only letters and spaces, so no lyric looked like ChordPro."
resolution_type: code_fix
---

# A text round trip passed 400 random songs and still lost words

## Problem

`toChordPro` and `readSongText` had a property test with 400 random songs. It passed. The reviewer then found lyrics that did not come back: words in braces, a line that starts with `#`, and a line made only of chord names. The reader took them for directives, comments and chords.

## Fix

- The writer finds a line that would not read back the same. It writes the exact words and chords in an `{x_vv_line: …}` directive before the line. Other apps skip the directive.
- The reader takes `{words}` for a directive only when it has a colon or a known name.
- A pattern must not have two optional parts next to each other that take the same characters (`\s*[:\s]\s*(.*?)\s*`). Take all of it, then use `trim`.

## Rule

When a format has special characters, put them in the random input of its round-trip test. Test slow patterns with a start, a long middle and a wrong end (`{a` + spaces + `x`), not only with one character many times.
