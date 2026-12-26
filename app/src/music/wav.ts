/** Samples to a 16-bit mono WAV file, with the loudest sample at `peak` (0 to 1). */
export function wavBytes(mix: Float32Array, rate: number, peak: number): Uint8Array {
  const length = mix.length;
  let top = 0;
  for (let i = 0; i < length; i++) top = Math.max(top, Math.abs(mix[i]!));
  const scale = top > 0 ? peak / top : 0;

  const out = new Uint8Array(44 + length * 2);
  const v = new DataView(out.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) v.setInt16(44 + i * 2, Math.round(mix[i]! * scale * 32767), true);
  return out;
}
