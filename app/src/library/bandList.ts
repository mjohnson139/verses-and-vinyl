/** The words of the Bands view (#215). */
import type { Band } from '@verses-and-vinyl/domain';

const songCount = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`;

export const bandCountLabel = (n: number): string => (n === 0 ? 'No bands yet' : `${n} ${n === 1 ? 'band' : 'bands'}`);

export const usedLabel = (n: number): string => `Used in ${songCount(n)}`;

/** The players as one short line: their instruments, in order. Never their names. */
export function playersLine(band: Pick<Band, 'players'>): string {
  const instruments = band.players.map((p) => p.instrument.trim()).filter(Boolean);
  return instruments.join(', ') || 'No players yet';
}

export function deleteQuestion(name: string, used: number): string {
  const kept = used === 0 ? 'No song uses it.' : used === 1 ? '1 song keeps its players as its own.' : `${used} songs keep its players as their own.`;
  return `Delete ${name}? ${kept}`;
}
