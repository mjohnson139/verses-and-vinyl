// Draws the app icons from one SVG: a vinyl record whose label has a V cut out, point down (owner, 2026-12-09).
// Run from app/: `node scripts/make-icons.mjs`. It writes the PNGs in assets/ with Playwright's Chromium.
// The colours are the app's own (src/ui/theme.ts): page, ink, pink; the preview app is orange.
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets');

const MAIN = { bg: '#FFF6F9', label: '#D6246A' };
const PREVIEW = { bg: '#FFE6D2', label: '#F08A24' };
const INK = '#2A1438';

/** The record, centred on 512,512 in a 1024 box, `r` its radius. `mono` draws one white shape for Android's themed icon. */
function record({ label, cut, r = 400, mono = false }) {
  const s = r / 400;
  const at = (x, y) => `${512 + x * s},${512 + y * s}`;
  // The V: two strokes that meet at the bottom, inside the label.
  const v = `M${at(-108, -74)} L${at(0, 92)} L${at(108, -74)}`;
  const vStroke = `stroke-width="${60 * s}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  if (mono) {
    return `
      <mask id="m"><rect width="1024" height="1024" fill="white"/><path d="${v}" stroke="black" ${vStroke}/></mask>
      <circle cx="512" cy="512" r="${r}" fill="white" mask="url(#m)"/>`;
  }
  const grooves = [0.9, 0.8, 0.7, 0.6].map((k) => `<circle cx="512" cy="512" r="${r * k}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="${4 * s}"/>`).join('');
  // A light arc at the top right, like light on the vinyl.
  const a = (deg, rr) => {
    const t = ((deg - 90) * Math.PI) / 180;
    return `${512 + Math.cos(t) * rr},${512 + Math.sin(t) * rr}`;
  };
  const shine = `<path d="M${a(12, r * 0.85)} A${r * 0.85},${r * 0.85} 0 0 1 ${a(62, r * 0.85)}" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="${16 * s}" stroke-linecap="round"/>`;
  return `
    <circle cx="512" cy="512" r="${r}" fill="${INK}"/>
    ${grooves}${shine}
    <circle cx="512" cy="512" r="${r * 0.5}" fill="${label}"/>
    <path d="${v}" stroke="${cut}" ${vStroke}/>`;
}

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>`;

// Android's adaptive icon shows the middle 66 of 108 units: the record stays inside that circle.
const ADAPTIVE_R = 1024 * 0.3;

const outputs = [
  ['icon.png', 1024, svg(record({ label: MAIN.label, cut: MAIN.bg }), MAIN.bg)],
  ['icon-preview.png', 1024, svg(record({ label: PREVIEW.label, cut: PREVIEW.bg }), PREVIEW.bg)],
  ['android-icon-foreground.png', 512, svg(record({ label: MAIN.label, cut: MAIN.bg, r: ADAPTIVE_R }))],
  ['android-icon-foreground-preview.png', 512, svg(record({ label: PREVIEW.label, cut: PREVIEW.bg, r: ADAPTIVE_R }))],
  ['android-icon-background.png', 512, svg('', MAIN.bg)],
  ['android-icon-background-preview.png', 512, svg('', PREVIEW.bg)],
  ['android-icon-monochrome.png', 432, svg(record({ r: ADAPTIVE_R, mono: true }))],
  ['favicon.png', 48, svg(record({ label: MAIN.label, cut: MAIN.bg, r: 500 }))],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, markup] of outputs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}</body></html>`);
  // The iOS icons and the Android backgrounds are opaque: no alpha, which the App Store refuses in an icon.
  const opaque = !file.includes('foreground') && !file.includes('monochrome') && file !== 'favicon.png';
  await page.locator('svg').screenshot({ path: path.join(assets, file), omitBackground: !opaque });
  console.log(`wrote assets/${file} (${size} px)`);
}
await browser.close();
