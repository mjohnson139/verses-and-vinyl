import type { SectionKind } from '@verses-and-vinyl/domain';
import { color } from '../ui/theme';

/** A section name's pill colours, [background, ink]: shared by the song and the Arrange sheet. */
export const SECTION_TAG: Record<SectionKind, [bg: string, ink: string]> = {
  verse: [color.verseBg, color.verseInk],
  chorus: [color.chorusBg, color.chorusInk],
  bridge: [color.bridgeBg, color.bridgeInk],
  intro: [color.otherBg, color.ink],
  outro: [color.otherBg, color.ink],
  custom: [color.otherBg, color.ink],
};
