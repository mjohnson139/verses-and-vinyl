# Songwriting Workspace

**Software Concept & Architecture**  
Version 0.1 · November 27, 2026 · Draft for implementation planning

## 1. Executive summary

Build a modern, mobile-first songwriting workspace for musicians who want to write their own lyrics and place guitar chords precisely above them. The product should feel like a creative studio rather than a conventional text editor. It should remove the friction of manually aligning chords with spaces, organizing repeated choruses, and preparing printable chord sheets.

The application will use Expo, React Native, and TypeScript, targeting iOS, iPadOS, Android, and web. Web is a first-class development and automated testing target. The MVP is touch-first and local-first. A subsequent phase introduces natural-language voice control, without AI-generated lyrics or music.

## 2. Product principles

- Preserve the songwriter's creative ownership.
- Optimize for lyrics-first composition while allowing frequent switching between lyrics and chords.
- Maintain one continuous song document, independent of print pagination.
- Represent musical structure explicitly rather than relying on formatted text.
- Make common actions easy on a phone and comfortable on a tablet.
- Separate visual identity from functionality through a theme system established on day one.
- Prepare for voice interaction through a shared command architecture, not premature AI integration.

## 3. Scope

| Capability | MVP | Later |
|---|---|---|
| Song library and local autosave | Yes | Cloud synchronization, accounts |
| Lyrics and chord editing | Yes | Advanced shortcuts and gestures |
| Structured and reusable sections | Yes | Advanced arrangement tools |
| ChordPro export | Yes | Broader interoperability |
| ChordPro import | Proposed | Full directive fidelity |
| Print-friendly chord sheet | Yes | Intelligent section pagination, fit-to-page controls |
| Two theme profiles | Yes | Additional profiles |
| Undo/redo | Proposed foundational capability | Extended history |
| Voice dictation and commands | No | Phase 2 |
| AI-generated lyrics or music | No | Explicit non-goal |

## 4. User experience

### 4.1 Song library

Provide a simple entry point to create, open, rename, and delete songs. Changes save automatically. No account is required for the MVP.

### 4.2 Continuous editor

Render the song as one vertically scrolling document with visible section headings and chords above lyrics. Sections are structured internally but should feel like parts of a single song, not separate documents.

A segmented control switches between **Lyrics** and **Chords** modes without navigating away or losing the current scroll position.

**Lyrics mode:** Tapping text positions the cursor; the platform keyboard supports normal editing and selection. Existing chords remain visible. Chord anchors follow lyric edits wherever possible.

**Chords mode:** Dismiss the keyboard. Tapping a lyric position opens a contextual chord picker. Selecting a chord inserts it and dismisses the picker. Tapping an existing chord exposes change, delete, and left/right nudge actions. Nudging moves the anchor by one user-perceived character, allowing placement within a word. A persistent chord toolbar is not required.

### 4.3 Song arrangement

Support verse, chorus, bridge, intro, outro, and custom sections. Users can add, rename, reorder, and reuse sections. Display every occurrence in the continuous document.

For example:

`Verse 1 → Chorus → Verse 2 → Chorus → Bridge → Chorus`

All three chorus occurrences initially reference the same content. Editing any one updates all linked occurrences. Provide a visible indication of shared content and a **Make Unique** action that clones the selected occurrence's content and disconnects it from the original. Subsequent edits affect only that copy.

## 5. Domain architecture

The domain is independent of React Native, storage, rendering, and AI providers. Use stable identifiers and a versioned document schema.

```ts
type ID = string;
type SectionKind = 'verse' | 'chorus' | 'bridge' | 'intro' | 'outro' | 'custom';

interface Song {
  id: ID;
  title: string;
  songwriter?: string;
  sections: Record<ID, Section>;
  arrangement: SectionOccurrence[];
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
}

interface Section {
  id: ID;
  kind: SectionKind;
  name: string;
  lines: LyricLine[];
}

interface SectionOccurrence {
  id: ID;
  sectionId: ID;
}

interface LyricLine {
  id: ID;
  text: string;
  chords: ChordAnchor[];
}

interface ChordAnchor {
  id: ID;
  symbol: string;
  offset: number;
}
```

This schema is illustrative. Define offset units explicitly during the editor spike; a proposed approach is UTF-16 offsets constrained to grapheme boundaries, with adapters for platform selection APIs. Do not confuse visual columns with logical text offsets.

### 5.1 Invariants

- Every occurrence references an existing section.
- Chord anchors remain within valid text boundaries, including the end of a line.
- Make Unique creates new section, line, and chord identifiers while retaining the occurrence's identity.
- Theme and editor-mode changes never mutate song content.
- Print and export resolve the arrangement in order without mutating it.

### 5.2 Chord anchoring

Store chords as annotations, not whitespace-aligned text. Transform anchors when lyrics change. Insertion before an anchor should move it with its associated lyric. Character-level nudging remains available independently.

The exact policies for deletion of anchored text, insertion at an anchor boundary, line splitting/joining, multiple chords at the same position, and chord-label collisions are unresolved. Prototype these behaviors and document them before finalizing the editor. Never silently lose chords during ordinary editing.

## 6. Command architecture

Route all document mutations through typed, validated commands. UI components dispatch intent rather than directly mutating document state.

```text
Touch / keyboard / future voice
              |
       Command dispatcher
              |
      Validation + reducer
              |
       Document state
         /    |    \\
     Editor  Storage  Export / Print
```

Representative commands: `CreateSong`, `UpdateSongMetadata`, `CreateSection`, `UpdateLyrics`, `InsertChord`, `UpdateChord`, `MoveChord`, `RemoveChord`, `InsertSectionOccurrence`, `ReorderSectionOccurrence`, `RemoveSectionOccurrence`, `MakeSectionUnique`, `Undo`, and `Redo`.

Commands should be deterministic, testable, and atomic. Group typing edits into sensible undo transactions. Commands targeting an occurrence should resolve its section explicitly, especially for shared sections. Keep transient selection, scroll position, and mode outside persisted song content.

## 7. Persistence and platform strategy

Use a local persistence adapter with automatic saving and schema migrations. Preserve songs across app restarts and browser reloads. Surface save failures rather than implying that unsaved changes are durable. Storage and state-management libraries remain implementation decisions; evaluate native and browser support before choosing.

Use shared domain logic across all targets, with platform-specific adapters where text input, measurement, printing, or persistence requires them. Playwright is a proposed web automation tool; native editor and print behavior must also be tested on devices or simulators.

## 8. ChordPro interoperability

Use ChordPro as the portable interchange format, not the internal source of truth.

```chordpro
{title: Example Song}
{start_of_verse: Verse 1}
[G]Walking down this [D]road
{end_of_verse}
{start_of_chorus}
[C]Take me [G]home
{end_of_chorus}
```

Export metadata, lyrics, inline chord positions, section labels, and arrangement. Expand repeated sections by default for compatibility and unambiguous playback order. Evaluate native chorus-reference directives as an optional optimization. Verify supported section directives against the official ChordPro specification before implementation; bridge and custom-section mappings must not assume universal renderer support.

Import is a proposed MVP enhancement. If included, define the supported subset, malformed-input handling, and unsupported-directive policy. Expanded export/import may not reconstruct shared-section identity; do not promise lossless round trips without a documented extension.

## 9. Printing

Provide a primary **Print** action that opens the appropriate native or browser printing workflow. Default to US Letter (8.5 × 11 inches), with readable margins, title, optional songwriter credit, section labels, and chords above lyrics. Expand all repeated sections. Exclude editing controls and use an independent print theme.

Evaluate Expo Print for native targets and browser print styles for web. PDF saving or sharing should use platform-appropriate workflows; the exact native PDF interaction must be validated.

Keep chord/lyric pairs together. Advanced section-aware pagination, font-size adjustment, and fit-to-page behavior are deferred. The editor itself has no page boundaries.

## 10. Design system and theming

Establish semantic design tokens and a theme provider from the first implementation milestone. Components consume tokens rather than hardcoded visual values.

Token categories include surfaces, text, accents, chords, selection, typography, spacing, borders, radii, shadows, and motion. Preserve accessible contrast, scalable text, and usable touch targets.

Ship two initial profiles (working names):

- **Studio:** restrained, professional, neutral palette, refined typography.
- **Creative:** expressive, contemporary, playful accents, softer visual treatments suitable for a younger songwriter without sacrificing readability.

Themes primarily change styling, not layout, navigation, or functionality. The song structure stays consistent. Store theme preferences independently of songs. Printing uses a separate neutral style. Exact palettes and visual treatments are open design decisions.

## 11. Phase 2 — Voice interaction

Voice is an optional interaction layer, not a creative collaborator. Support dictation of the user's own lyrics and natural-language application commands.

Examples: “Start a new verse,” “Put G above walking,” “Move that chord right,” “Repeat the chorus after verse two,” “Make the last chorus unique,” and “Print my song.”

```text
Explicit microphone activation
  → Speech transcription
  → Dictation or command classification
  → Intent and target resolution
  → Validated typed command
  → Execution and visible feedback
```

Reuse the existing command layer. Never permit direct model mutation of state. Clarify ambiguous references, provide undo for voice edits, distinguish dictated lyrics from commands, and request confirmation for destructive or ambiguous operations. Do not generate lyrics or musical content. Evaluate speech providers, privacy, permissions, and handling of minors' data before enabling external services. No provider is selected for the MVP.

## 12. Proposed project organization

```text
src/
  domain/
    models/
    commands/
    reducers/
    validation/
  features/
    songs/
    editor/
    chords/
    sections/
    printing/
    settings/
  adapters/
    persistence/
    chordpro/
    print/
  design-system/
    tokens/
    themes/
    components/
  platform/
  tests/
```

## 13. Implementation roadmap

1. **Technical spike:** Prove chord-aligned editable text, tap hit-testing, anchor transformations, and wrapping on native and web before committing to an editor strategy.
2. **Foundation:** Expo setup, typed domain, command dispatcher, persistence, theme provider, two theme profiles.
3. **Core editor:** Continuous document, Lyrics/Chords modes, contextual picker, chord editing and nudging, undo/redo.
4. **Arrangement:** Structured sections, reorder, reuse, Make Unique.
5. **Interoperability:** ChordPro export, proposed import subset, print workflow.
6. **Polish:** Cross-platform validation, accessibility, responsive layouts, persistence recovery, theme refinement.
7. **Phase 2:** Voice dictation and command execution after the touch editor is stable.

## 14. Acceptance criteria

- A songwriter can create a song, enter lyrics, switch modes, and place a chord within a word without typing markup.
- Inserting text before an existing chord preserves its intended association; nudging changes its placement predictably.
- Switching modes preserves the user's place in the song.
- Reusing a chorus updates every linked occurrence when edited; Make Unique isolates subsequent changes.
- Songs survive app restart or browser reload.
- ChordPro export preserves lyric content, chord positions, and arrangement order for the supported subset.
- Printing produces a readable chord sheet without editor controls.
- Both themes support the same functionality without changing song content.
- Domain tests cover command validation, anchor transformations, section identity, and undo/redo if included.
- Web and native tests cover the core editing workflow, including wrapping and Unicode text.

## 15. Technical risks and open decisions

| Risk / decision | Mitigation |
|---|---|
| Native editable text and precise chord alignment | Prototype early; compare platform text measurement and alternative editor implementations. |
| Narrow screens and overlapping chord labels | Define collision and wrapping rules; test long chord symbols and small viewports. |
| Anchor transformations during text editing | Specify deterministic boundary and deletion policies; use property-based tests where useful. |
| Shared section edits | Clearly indicate linked content and support atomic Make Unique. |
| Print behavior varies by platform | Validate native and browser workflows independently. |
| ChordPro compatibility | Verify official specification and test with external renderers. |
| Storage and state libraries | Select after the technical spike; avoid premature infrastructure. |
| Voice ambiguity and privacy | Defer to Phase 2; require explicit activation, validation, and provider review. |

## 16. Handoff guidance

Start with the editor spike, not the full application. Demonstrate editable lyrics with visible chord annotations, accurate placement, anchor updates, and responsive wrapping on iPhone, iPad, and web. Record findings and recommend an implementation strategy before expanding scope.

The product direction, two editing modes, reusable sections, Make Unique, print workflow, theme architecture, and Phase 2 voice boundary reflect the design discussion. The illustrative schema, command names, library management details, import scope, undo/redo scope, theme names, folder structure, and milestone sequence are proposed engineering decisions subject to validation. No implementation or platform compatibility testing has been performed as part of this concept document.
