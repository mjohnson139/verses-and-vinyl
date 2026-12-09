/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// The app icon is a vinyl record with a V cut out of its label, point down (owner, 2026-12-09: the old icon read as
// an upside-down V). scripts/make-icons.mjs draws it; these checks read the PNGs it wrote.
const assets = path.resolve(__dirname, '../../../assets');

/** A small PNG reader: 8-bit RGB or RGBA, not interlaced. Returns the colour at x, y as [r, g, b, a]. */
function readPng(file: string) {
  const buf = fs.readFileSync(path.join(assets, file));
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const depth = buf[24];
  const type = buf[25];
  const channels = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (depth !== 8 || !channels || buf[28] !== 0) throw new Error(`${file}: not an 8-bit RGB(A) PNG`);
  const idat: Buffer[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    if (buf.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= channels ? out[y * stride + x - channels]! : 0;
      const b = y > 0 ? out[(y - 1) * stride + x]! : 0;
      const c = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][filter]!;
      out[y * stride + x] = (v + pred) & 0xff;
    }
  }
  return {
    width,
    height,
    channels,
    at(x: number, y: number) {
      const i = Math.round(y) * stride + Math.round(x) * channels;
      return [out[i]!, out[i + 1]!, out[i + 2]!, channels === 4 ? out[i + 3]! : 255];
    },
  };
}

const hex = (rgb: number[]) => `#${rgb.slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`.toUpperCase();

describe.each([
  { file: 'icon.png', bg: '#FFF6F9', label: '#D6246A' },
  { file: 'icon-preview.png', bg: '#FFE6D2', label: '#F08A24' },
])('$file', ({ file, bg, label }) => {
  const png = readPng(file);
  // In the 1024 box: the record has radius 400, its label 200, and the V runs from y 438 (its arms) to 604 (its point).
  it('is 1024 px square with no alpha (the App Store refuses an icon with alpha)', () => {
    expect([png.width, png.height, png.channels]).toEqual([1024, 1024, 3]);
  });
  it('is a record on the page colour, with a coloured label', () => {
    expect(hex(png.at(20, 20))).toBe(bg);
    expect(hex(png.at(512, 512 + 300))).toBe('#2A1438');
    expect(hex(png.at(512 - 170, 512))).toBe(label);
  });
  it('has the V right side up: point at the bottom, open at the top', () => {
    // The point of the V is cut out; above the point, between the arms, is label.
    expect(hex(png.at(512, 600))).toBe(bg);
    expect(hex(png.at(512, 470))).toBe(label);
    // The tops of the arms are cut out, wide apart.
    expect(hex(png.at(512 - 104, 445))).toBe(bg);
    expect(hex(png.at(512 + 104, 445))).toBe(bg);
    // An upside-down V would have its arms at the bottom.
    expect(hex(png.at(512 - 104, 580))).toBe(label);
  });
});

describe('Android adaptive icon', () => {
  it('keeps the record inside the safe circle (66 of 108 units)', () => {
    const fg = readPng('android-icon-foreground.png');
    const safe = (fg.width * 33) / 108;
    for (const [x, y] of [
      [fg.width / 2 - safe - 2, fg.height / 2],
      [fg.width / 2, fg.height / 2 + safe + 2],
    ]) {
      expect(fg.at(x!, y!)[3]).toBe(0);
    }
    expect(fg.at(fg.width / 2, fg.height / 2 + safe * 0.9)[3]).toBe(255);
  });
});
