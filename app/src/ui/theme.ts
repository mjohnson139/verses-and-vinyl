/** Colors and type from the prototype (prototype/index.html, the CSS at the top). System fonts: no fonts from a CDN. */
export const color = {
  ink: '#2A1438',
  muted: '#6E5279',
  faint: '#B08FA2',
  page: '#FFF6F9',
  dot: '#F3D3E1',
  card: '#FFFFFF',
  border: '#F6E0EA',
  shadow: '#F6D6E3',
  pink: '#D6246A',
  pinkDeep: '#9A0E46',
  pinkSoft: '#FFE6EF',
  undo: '#FFB8D2',
  // An icon button while pressed (prototype .ib:hover).
  pressed: '#FBE3EC',
  // The song helper switch's off track: grey-pink, 3:1 against the white card.
  switchOff: '#A08697',
  danger: '#B0124F',
  // The small line under a song's first line in My Songs (prototype `.t3`).
  meta: '#7A5A88',
  // The tilted spark next to "My Songs" (prototype `libHTML`, #E8337A).
  sparkTitle: '#E8337A',
  emptyBorder: '#EFB6CC',
  verseBg: '#ECE5FF',
  verseInk: '#4A2DBF',
  chorusBg: '#FFDDE9',
  chorusInk: '#A3104A',
  bridgeBg: '#FFEFC0',
  bridgeInk: '#6E4500',
  otherBg: '#EDE6F2',
  // Chords mode (prototype .seg .ch.tgt .chip .mini .sheet.dark .sb .hl).
  segTrack: '#F6E3EC',
  segInk: '#5E3B6E',
  lyricsThumb: '#6A4BF0',
  target: '#FFE0EC',
  highlight: '#FFD1E2',
  chip: '#FFF0F5',
  mini: '#F7EBF1',
  grab: '#EAD3DE',
  disabled: '#F2E6EC',
  darkButton: '#43285A',
  darkText: '#EADAF0',
  remove: '#FF9CC0',
  sparkle: '#FF8DB7',
  bigShadow: '#8E0C40',
  // The small grey-pink pill (prototype .tag): key and tempo, "linked" in Arrange.
  tagInk: '#5E3B6E',
  tagBg: '#F7E4ED',
  // The highlighted row in Arrange (prototype .arow.hi).
  rowHighlight: '#FFF5F9',
  // Linked sections (prototype .card.linked border, .linkbtn ring).
  linked: '#F0A3C1',
  linkedRing: '#F2B3CB',
  // Text and icons on a pink button.
  onAccent: '#FFFFFF',
  // The small record in History (and the app icon): an ink disc, a faint groove, a light arc and a page-coloured hole.
  record: '#2A1438',
  recordGroove: 'rgba(255, 255, 255, 0.16)',
  recordShine: 'rgba(255, 255, 255, 0.35)',
};

/**
 * The visual identity's shapes and lines (docs/visual-identity.md). Use these, not new numbers.
 * - `card`: every white card (songs, sections, Sound cards, the toast, sheets' cards).
 * - `hero`: the one big call to action (New song) and sheet tops.
 * - `control`: fields, covers, buttons and icon buttons.
 * - `tag`: section tags and small labels; `pill`: chips and the tab switch.
 */
export const radius = { hero: 24, card: 20, control: 14, tag: 10, pill: 999 } as const;

/** One line weight everywhere: card edges, dividers, header and footer rules. */
export const line = { width: 2, color: color.border } as const;

/** The hard drop under a card (prototype `box-shadow: 0 5px 0 #F6D6E3`): no blur, offset straight down. */
export const cardShadow = {
  shadowColor: color.shadow,
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: 5 },
  elevation: 2,
} as const;

/** The centred column: phone width, and the same column on a tablet for now. */
export const COLUMN = 560;
