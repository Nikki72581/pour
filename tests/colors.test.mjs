// Liquid colors must stay easy to tell apart, and clear against the glass.
// Distances are CIEDE2000: about 1 is the smallest difference you can see, 10 is plain at a glance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import T from '../themes.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const mul = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
function lab(linear) {
  const f = mul([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.072175], [0.0193339, 0.119192, 0.9503041]], linear)
    .map((v, i) => v / [0.95047, 1, 1.08883][i]).map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
const rad = (d) => d * Math.PI / 180;
function distance([L1, a1, b1], [L2, a2, b2]) {
  const C = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)));
  a1 *= 1 + G; a2 *= 1 + G;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), hue = (a, b) => (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  const h1 = hue(a1, b1), h2 = hue(a2, b2);
  let dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; if (!C1 || !C2) dh = 0;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin(rad(dh / 2)), Lm = (L1 + L2) / 2, Cm = (C1 + C2) / 2;
  const hm = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  const t = 1 - 0.17 * Math.cos(rad(hm - 30)) + 0.24 * Math.cos(rad(2 * hm)) + 0.32 * Math.cos(rad(3 * hm + 6)) - 0.2 * Math.cos(rad(4 * hm - 63));
  const x = (L2 - L1) / (1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2)), y = (C2 - C1) / (1 + 0.045 * Cm), z = dH / (1 + 0.015 * Cm * t);
  const R = -Math.sin(rad(60 * Math.exp(-(((hm - 275) / 25) ** 2)))) * 2 * Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7));
  return Math.sqrt(x * x + y * y + z * z + R * y * z);
}
// Machado et al. (2009), full strength.
const BLINDNESS = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const seen = (h, kind) => lab(mul(BLINDNESS[kind], hex(h).map(lin)).map((v) => Math.min(1, Math.max(0, v))));
const plain = (h) => lab(hex(h).map(lin));
function closest(list) {
  let min = Infinity;
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => { min = Math.min(min, distance(a, b)); }));
  return min;
}

test('twelve colors in every palette, all well apart', () => {
  for (const p of T.PALETTES) {
    assert.equal(p.colors.length, 12); assert.equal(p.names.length, 12);
    const least = closest(p.colors.map(plain));
    assert.ok(least >= (p.id === 'contrast' ? 15 : 19), `${p.id}: ${least.toFixed(1)}`);
  }
});

test('High Contrast stays apart with each kind of color blindness', () => {
  const { colors } = T.PALETTES.find((p) => p.id === 'contrast');
  for (const kind of Object.keys(BLINDNESS)) {
    const least = closest(colors.map((h) => seen(h, kind)));
    assert.ok(least >= 13, `${kind}: ${least.toFixed(1)}`);
  }
});

test("every color shows against its theme's empty glass, light and dark", () => {
  const css = readFileSync(new URL('../shared.css', import.meta.url), 'utf8');
  for (const look of T.LOOKS) for (const mode of ['light', 'dark']) {
    const block = css.split(`:root${mode === 'dark' ? "[data-theme='dark']" : ''}[data-look='${look.id}'] {\n`).find((b, i) => i && b.includes('--scene-top')) || '';
    const scene = (/--scene-bottom: (#\w+)/.exec(block.split('\n}')[0]) || [])[1] || (mode === 'dark' ? '#1b1916' : '#f1e7da');
    const glass = look[mode].glass.map((g) => { const [r, gr, b, a] = g.match(/[\d.]+/g).map(Number); return hex(scene).map((v, i) => v * (1 - a) + [r, gr, b][i] / 255 * a); });
    for (const p of [T.paletteFor(T.MATCH, look), T.PALETTES.find((x) => x.id === 'contrast')]) p.colors.forEach((c, i) => glass.forEach((g) => {
      const d = distance(plain(c), lab(g.map(lin)));
      assert.ok(d >= 9, `${look.id} ${mode}: ${p.id} ${p.names[i]} is ${d.toFixed(1)} from the glass`);
    }));
  }
});

test('Garden Glass combines Twilight glass with the original Garden environment and palette', () => {
  const original = T.lookById('garden'), twilight = T.lookById('twilight'), variant = T.lookById('garden-glass');
  assert.deepEqual(variant.shape, twilight.shape);
  assert.equal(variant.opticalGlass, true);
  assert.equal(variant.bottleDecoration, 'vine');
  assert.equal(twilight.bottleDecoration, undefined);
  assert.equal(original.bottleDecoration, undefined);
  assert.equal(variant.shelfKind, original.shelfKind);
  assert.equal(variant.stopper, original.stopper);
  assert.equal(variant.piece, original.piece);
  assert.equal(T.paletteFor(T.MATCH, variant), T.paletteFor(T.MATCH, original));
  for (const mode of ['light', 'dark']) {
    assert.deepEqual(variant[mode].glass, twilight[mode].glass);
    assert.deepEqual(variant[mode].shelf, original[mode].shelf);
  }
});
