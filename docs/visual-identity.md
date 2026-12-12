# Visual identity

The look of Verses & Vinyl, as rules. Use these rules for every new screen and control. The values are in `app/src/ui/theme.ts` (`color`, `radius`, `line`, `cardShadow`). Do not add a new number when a token exists.

Owner, 2026-12-12: "stick with the way it looks right now", "refine it", "Create a visual identity". The source is the prototype (`prototype/index.html`).

## The idea

A songwriter's notebook with stickers. Soft pink paper with a dot grid. White cards that sit on the paper with a hard drop under them. Labels that look stuck on, a little tilted. One strong colour for the main action. Nothing is glossy, blurred or glassy.

## Paper

- The page is `color.page` (#FFF6F9).
- A dot grid sits behind the song and behind My Songs (`ui/DotGrid.tsx`): a 1.2 pt dot every 18 pt, `color.dot`. Headers and footers are plain paper, with no dots.

## Lines

- One line weight: 2 pt (`line.width`), in `color.border` (#F6E0EA).
- Use it for card edges, dividers inside a card, and the rule under a header or above a footer.
- Do not use hairlines. Do not use a darker line for emphasis. Use a dashed line only for a linked section (`color.linked`).

## Shapes

| Token | Radius | Use for |
|---|---|---|
| `radius.hero` | 24 | The one big action on a screen (New song), sheet tops |
| `radius.card` | 20 | Every white card: song rows, section cards, Sound cards |
| `radius.control` | 14 | Fields, covers, buttons, icon buttons, the toast |
| `radius.tag` | 10 | Section tags, the Undo button in the toast |
| `radius.pill` | 999 | Chips, the key and tempo pills, the tab switch |

Corners are "square-ish": rounded, but never a circle around an icon. A circle is only for a switch thumb and a chord dot.

## Cards

- White (`color.card`), a 2 pt edge, `radius.card`, and the hard drop `cardShadow` (0, 5 pt, no blur, `color.shadow`).
- An action that belongs to a card sits in its own column on the right, behind a 2 pt divider, the full height of the card. Example: the bin on a song row.
- The selected card (the song open in two panes) fills with `color.chip`, the whole card.

## Labels

- Section tags tilt -2°. Covers tilt ±3°. The spark next to "My Songs" tilts 12°. Nothing else tilts.
- Tags: `radius.tag`, 14 pt, weight 800, a pastel fill with its dark ink (verse violet, chorus pink, bridge yellow, other grey-violet).

## Colour

- Ink `#2A1438` for text and icons. Muted `#6E5279` for second lines and hints.
- Pink `#D6246A` is the one action colour: New song, Chords tab, a done button.
- Violet `#6A4BF0` is Lyrics and the Instrumental switch. Ink is the Sound tab.
- Danger `#B0124F` is only for delete icons.
- Do not add a colour in a screen file. Add a token to `theme.ts`, with a comment that says where it is used.

## Icons

- Line icons on a 24-unit grid, drawn in `ui/icons.tsx`. Stroke about 2 units, rounded ends.
- 18–22 pt in headers and rows, 16 pt in the tab switch.
- An icon is decoration: hide it from screen readers. The button that holds it has the label.

## Toast

- A white card across the column (`radius.control`, 2 pt edge, `cardShadow`), at the bottom.
- Text on the left, in ink. Undo on the right: chorus pink fill, chorus ink text, `radius.tag`.
- It goes away after 4.5 s. Undo and Redo in the title row stay after it goes.

## Type

- System fonts. Titles weight 800. Body 15–17 pt. Small lines 12–14 pt.
- Upper-case labels (RECENT, MY SONGS): 11–12 pt, weight 700, letter spacing 0.8.

## Motion

- Springs from `ui/motion.ts`. Reduce Motion turns them off.
- Nothing moves when nobody touches it.

## How it is checked

- The visual baselines in `app/e2e/__screenshots__/` (390 × 844 and 1024 × 1366) change only on purpose.
- The reviewer reads a UI diff against this file and flags a number that has a token, a new colour outside `theme.ts`, a hairline, or a circle around an icon.
