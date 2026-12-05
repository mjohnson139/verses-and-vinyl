# Phone and tablet layouts (#36): proposal

Status: proposal. The owner decides. Nothing is built yet.

## Today

Every screen is one centred column, at most 560 pt wide (`COLUMN` in `app/src/ui/theme.ts`). On an iPad the library and the editor use less than half the width in landscape. The prototype is phone-only (480 px), so the tablet layout is new design.

## Proposal

Three layouts, chosen from the window width (not the device type). Split View and Slide Over on iPad, and resizable windows on Android tablets, then get the correct layout.

| Window width | Layout |
|---|---|
| Less than 700 pt (phones, Slide Over, narrow Split View) | One pane, as today. |
| 700 pt to 999 pt (iPad portrait, Android tablet portrait) | One pane. The song column becomes 680 pt wide. Sheets stay at the column width. |
| 1000 pt or more (iPad landscape, large Android tablets) | Two panes: My Songs on the left (320 pt), the open song on the right. |

### Two panes (1000 pt or more)

- My Songs stays on the left. Tap a song to open it on the right. The open song has a highlight in the list.
- "‹ My Songs" is not shown in the editor, because the list is always visible.
- With no song open, the right pane shows a short empty state: "Pick a song, or start a new one."
- "New song" opens the new song on the right.
- Delete from the list: if the open song is deleted, the right pane goes back to the empty state. The Undo toast stays.
- The editor's sheets and the chord popover stay inside the right pane.
- When the window becomes narrower than 1000 pt (rotate, Split View), the layout changes to one pane and keeps the open song.

### Phone

The phone layout stays. The keyboard work in #57 already keeps the bar, the caret line and the sheets reachable with the keyboard up. This issue adds one check: every button in the editor and in each sheet is reachable with the keyboard up, at 375 × 667 (iPhone SE size).

## Why

- Width, not device: Split View can make an iPad window as narrow as a phone.
- Two panes only in landscape: in portrait, a 320 pt list leaves about 500 pt for the song, which is less than a phone in landscape. A wider single column reads better.
- 680 pt column in portrait: long lyric lines wrap less, and chords stay readable. Wider than about 700 pt, a line becomes hard to follow.

## Rules to build (pure, with tests)

- `layoutFor(width): 'one' | 'wide' | 'split'` and the column width for each.
- What the right pane shows after open, new, delete and undo of a delete.

## Questions for the owner

1. Two panes in landscape only (recommended), or in portrait too?
2. In two panes, hide "‹ My Songs" in the editor (recommended), or keep it to give the editor the full width?

## Not this issue

Drag and drop between panes, keyboard shortcuts for a hardware keyboard, and multiple windows on iPad.
