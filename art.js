/* Everything Pour draws on its board: bottles, liquid, stoppers and shelves.
 *
 * PourArt.kit({ look, dark, colors, bw, bh, dpr, symbols }) draws the parts that
 * never change (glass, highlights, stopper) once into small offscreen pictures,
 * so a frame only has to move pictures and fill in liquid.
 *
 * Bottle space: 0,0 is the middle of the bottle's bottom and up is negative.
 *
 * To change a theme's colors see themes.js. To change its shapes look here for
 * SHELVES, STOPPERS and trim().
 */
window.PourArt = (() => {
  'use strict';
  const CAP = 4, TAU = Math.PI * 2;

  // Some themes have finished artwork: transparent WebPs in assets/<theme>. A theme's are
  // fetched the first time it's shown. Until then, and if one can't load, everything has a
  // drawn version, so the board is simply laid out again once load() has answered.
  const FILES = {
    classic: { shelf: 'linen-shelf', stopper: 'cork' },
    neon: { shelf: 'light-shelf', stopper: 'orb-stopper' },
    candy: { shelf: 'biscuit-shelf', stopper: 'rainbow-lollipop', neck: 'candy-twist' },
    garden: { shelf: 'moss-shelf', stopper: 'daisy-cork', neck: 'neck-vine' },
    cabin: { shelf: 'walnut-shelf', stopper: 'acorn-stopper', neck: 'twine' },
    winter: { shelf: 'ice-shelf', stopper: 'crystal-stopper', rim: 'snow-rim', shoulder: 'frost-shoulder', foot: 'frost-foot' },
    zen: { shelf: 'sand-shelf', stopper: 'pebble-stopper', neck: 'stone-collar', base: 'stone-foot', rings: 'sand-rings', stones: 'end-pebbles' },
  };
  const art = {}, loading = {};
  /** Resolves to true if this theme has artwork that has loaded. */
  function load(id) {
    return loading[id] || (loading[id] = Promise.all(Object.entries(FILES[id] || {}).map(([part, name]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { (art[id] || (art[id] = {}))[part] = img; resolve(true); };
      img.onerror = () => resolve(false);
      img.src = `./assets/${id}/${name}.webp`;
    }))).then((ok) => ok.some(Boolean)));
  }
  const artOf = (look, part) => (art[look.id] || {})[part];
  const FONT = '"Cormorant Garamond", Georgia, serif';
  const TWILIGHT_FONT = '"Cozy Manrope", system-ui, sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Color helpers ----------
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const alpha = (hex, a) => `rgba(${rgbOf(hex).join(',')},${a})`;
  function mix(hex, to, t) {
    const a = rgbOf(hex), b = rgbOf(to);
    return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  const lighter = (hex, t) => mix(hex, '#ffffff', t), darker = (hex, t) => mix(hex, '#000000', t);
  const luminance = (hex) => { const [r, g, b] = rgbOf(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  function gradient(c, x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  }
  function roundRect(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
  const oval = (c, x, y, rx, ry, turn = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, TAU); };

  // An offscreen picture, w by h, with 0,0 at (ox, oy) inside it.
  function picture(w, h, ox, oy, dpr, draw) {
    const el = document.createElement('canvas');
    el.width = Math.max(1, Math.ceil(w * dpr)); el.height = Math.max(1, Math.ceil(h * dpr));
    const c = el.getContext('2d');
    c.scale(dpr, dpr); c.translate(ox, oy);
    draw(c);
    return { el, w: el.width / dpr, h: el.height / dpr, ox, oy };
  }
  const put = (c, p, x = 0, y = 0) => c.drawImage(p.el, x - p.ox, y - p.oy, p.w, p.h);

  // ---------- Bottle outline ----------
  // `inset` traces the inside of the glass instead of the outside.
  function outline(shape, bw, bh, inset = 0, foot = inset * 1.15) {
    const w = bw / 2 - inset, n = bw * shape.neck - inset * 0.7;
    const bottom = -foot, top = -bh * 0.955 + inset * 0.2;
    const sh = -bh * shape.shoulder, co = -bh * shape.collar, q = shape.square;
    const r = Math.max(2, w * shape.base * 0.9);
    // the two points that bend the shoulder: `flow` runs out of the neck in one line, the way blown glass does
    const [ax, ay, bx, by] = shape.flow
      ? [w, sh + (co - sh) * (0.62 + 0.33 * q), n + (w - n) * q * 0.22, co + (sh - co) * (0.62 - 0.3 * q)]
      : [w, sh + (co - sh) * (0.5 + 0.45 * q), n + (w - n) * q * 0.9, co + bh * 0.012];
    const right = [                                  // right side, bottom to top: curves as [x1,y1,x2,y2,x,y]
      [0, bottom],
      [w - r * 0.4, bottom, w, bottom - r * 0.42, w, bottom - r],
      [w, sh],
      [ax, ay, bx, by, n, co],
      [n, top],
    ];
    if (shape.cut) {                                 // cut glass: flat facets at the shoulder and the foot
      const k = w * shape.cut, hollow = inset > bw * 0.06;
      right.length = 0;
      if (hollow) right.push([0, bottom], [w - r * 0.4, bottom, w, bottom - r * 0.42, w, bottom - r]);   // the hollow stays round
      else right.push([0, bottom], [(w - k) * 0.6, bottom, (w - k) * 0.9, bottom - bw * 0.006, w - k, bottom - bw * 0.022], [w, bottom - k * 1.25]);
      right.push([w, sh], [n, co], [n, top]);
    }
    const pts = [];
    let [px, py] = right[0];
    pts.push([px, py]);
    for (const s of right.slice(1)) {
      if (s.length === 2) pts.push(s);
      else for (let k = 1; k <= 8; k++) {
        const t = k / 8, u = 1 - t;
        pts.push([u * u * u * px + 3 * u * u * t * s[0] + 3 * u * t * t * s[2] + t * t * t * s[4], u * u * u * py + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5]]);
      }
      [px, py] = s.slice(-2);
    }
    const left = pts.slice(1).reverse().map(([x, y]) => [-x, y]);
    const path = new Path2D();
    const half = (m) => right.slice(1).forEach((s) => (s.length === 2 ? path.lineTo(m * s[0], s[1]) : path.bezierCurveTo(m * s[0], s[1], m * s[2], s[3], m * s[4], s[5])));
    path.moveTo(0, bottom); half(1);
    // back down the left side, by way of the sampled points' mirror
    if (shape.cut) { left.forEach(([x, y]) => path.lineTo(x, y)); path.closePath(); return { path, pts: pts.concat(left) }; }
    path.lineTo(-n, top); path.lineTo(-n, co);
    path.bezierCurveTo(-bx, by, -ax, ay, -w, sh);
    path.lineTo(-w, bottom - r);
    path.bezierCurveTo(-w, bottom - r * 0.42, -w + r * 0.4, bottom, 0, bottom);
    path.closePath();
    return { path, pts: pts.concat(left) };
  }

  // ---------- The kit ----------
  function kit({ look, dark, colors, bw, bh, dpr, symbols }) {
    const skin = dark ? look.dark : look.light, shape = look.shape;
    const clear = look.opticalGlass;
    const wall = Math.max(1.6, bw * (clear ? 0.068 : 0.055)), base = wall * (clear ? 1.75 : 1.15);
    const unit = (bh * (shape.shoulder - 0.035) - base) / CAP;   // height of one layer
    const outer = outline(shape, bw, bh), inner = outline(shape, bw, bh, wall, base);
    const neck = bw * shape.neck, half = bw / 2 - wall;
    const ry = Math.max(1.6, bw * 0.085);                        // how far the round surface dips at the front
    const pad = bw * 0.5, up = bw * 1.25;
    const pic = (draw) => picture(bw + pad * 2, bh + up + pad, bw / 2 + pad, bh + up, dpr, draw);

    const K = { look, dark, skin, colors, bw, bh, unit, base, wall, neck, ry, symbols };

    // ----- Glass -----
    // Clear glass is drawn with two inks: `line`, the dark edge where it bends the background away,
    // and `light`, what it reflects. In dark mode the edges catch the light instead.
    const light = (a) => `rgba(${dark ? look.glint || '224,247,250' : '255,255,255'},${a})`;
    const line = (a) => (dark ? `rgba(0,0,0,${a})` : alpha(darker(skin.edge, .42), a));
    const edge = (a) => (dark ? alpha(lighter(skin.edge, .3), a) : line(a));
    const back = pic((c) => {
      c.fillStyle = gradient(c, 0, -bh, 0, 0, [[0, skin.glass[0]], [1, skin.glass[1]]]);
      c.fill(outer.path);
      c.save(); c.clip(outer.path);
      if (clear) {
        // clear in the middle; the glass only shows where it turns away, and in the shade under the shoulder
        c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, [[0, line(.26)], [.1, line(.1)], [.26, line(0)], [.74, line(0)], [.9, line(.1)], [1, line(.28)]]);
        c.fillRect(-bw / 2, -bh, bw, bh);
        c.fillStyle = gradient(c, 0, -bh * shape.collar, 0, -bh * (shape.shoulder - .1), [[0, line(.16)], [.45, line(.07)], [1, line(0)]]);
        c.fillRect(-bw / 2, -bh, bw, bh);
        c.restore();
        if (look.bottleDecoration === 'vine') wrappedVine(c, bw, bh, outer.pts, dark, false);
        return;
      }
      // the far wall, a little light on the right
      c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, [[0, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,255,255,0)'], [0.86, `rgba(255,255,255,${0.2 * skin.spec})`], [1, 'rgba(255,255,255,0)']]);
      c.fillRect(-bw / 2, -bh, bw, bh);
      // the glass turns away at both sides, so an empty bottle still looks round
      c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, [[0, alpha(skin.edge, 0.34)], [0.2, alpha(skin.edge, 0.1)], [0.42, alpha(skin.edge, 0)], [0.66, alpha(skin.edge, 0.03)], [0.86, alpha(skin.edge, 0.14)], [1, alpha(skin.edge, 0.36)]]);
      c.fillRect(-bw / 2, -bh, bw, bh);
      c.fillStyle = gradient(c, 0, -bh * 0.4, 0, 0, [[0, alpha(skin.edge, 0)], [1, alpha(skin.edge, 0.2)]]);
      c.fillRect(-bw / 2, -bh * 0.4, bw, bh * 0.4);
      // the thick glass at the bottom
      c.fillStyle = alpha(skin.edge, 0.34);
      c.beginPath(); c.ellipse(0, -base, half, ry, 0, 0, TAU); c.fill();
      c.strokeStyle = `rgba(255,255,255,${0.75 * skin.spec})`; c.lineWidth = Math.max(0.8, bw * 0.02);
      c.beginPath(); c.ellipse(0, -base - ry * 0.25, half * 0.86, ry * 0.8, 0, 0.15, Math.PI * 0.62); c.stroke();
      c.restore();
      if (look.bottleDecoration === 'vine') wrappedVine(c, bw, bh, outer.pts, dark, false);
    });
    // The far side of the mouth. A clear bottle's is hidden once a stopper is in.
    const backLip = pic((c) => {
      c.fillStyle = skin.lip[0];
      oval(c, 0, -bh * 0.975, neck + wall * 0.7, Math.max(1.4, bw * 0.05)); c.fill();
      c.fillStyle = 'rgba(0,0,0,.28)';
      oval(c, 0, -bh * 0.972, neck - wall * 0.4, Math.max(1, bw * 0.032)); c.fill();
    });

    // Rounds the liquid: darker at the sides, light coming through on the left.
    const shade = pic((c) => {
      c.save(); c.clip(inner.path);
      c.fillStyle = look.glow && !clear
        ? gradient(c, -bw / 2, 0, bw / 2, 0, [[0, 'rgba(10,0,40,.42)'], [0.16, 'rgba(10,0,40,.06)'], [0.32, 'rgba(255,255,255,.34)'], [0.5, 'rgba(255,255,255,.2)'], [0.72, 'rgba(255,255,255,.02)'], [0.9, 'rgba(10,0,40,.16)'], [1, 'rgba(10,0,40,.45)']])
        : clear
          ? gradient(c, -half, 0, half, 0, [[0, 'rgba(0,0,0,.34)'], [.05, 'rgba(0,0,0,.14)'], [.14, 'rgba(255,255,255,.1)'], [.32, 'rgba(255,255,255,.05)'], [.62, 'rgba(0,0,0,0)'], [.88, 'rgba(0,0,0,.13)'], [.96, 'rgba(255,255,255,.12)'], [1, 'rgba(0,0,0,.3)']])
        : gradient(c, -bw / 2, 0, bw / 2, 0, [[0, 'rgba(0,0,0,.3)'], [0.1, 'rgba(0,0,0,.1)'], [0.2, 'rgba(255,255,255,.06)'], [0.29, 'rgba(255,255,255,.26)'], [0.42, 'rgba(255,255,255,.05)'], [0.66, 'rgba(0,0,0,.02)'], [0.82, 'rgba(0,0,0,.14)'], [0.92, 'rgba(255,255,255,.06)'], [1, 'rgba(0,0,0,.28)']]);
      c.fillRect(-bw / 2, -bh, bw, bh);
      c.fillStyle = gradient(c, 0, -bw * 0.5, 0, 0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.2)']]);
      c.fillRect(-bw / 2, -bw * 0.5, bw, bw * 0.5);
      c.restore();
    });

    const front = pic((c) => {
      const bodyTop = -bh * shape.shoulder;
      c.lineJoin = c.lineCap = 'round';
      if (look.opticalGlass) {
        clearGlass(c);
        trim(c); // preserve existing theme-specific neck and foot details
        if (look.bottleDecoration === 'vine') wrappedVine(c, bw, bh, outer.pts, dark, true);
        return;
      }
      // thicker glass seen at the edges
      c.save(); c.clip(outer.path);
      c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, [[0, alpha(skin.edge, 0.34)], [0.11, alpha(skin.edge, 0)], [0.89, alpha(skin.edge, 0)], [1, alpha(skin.edge, 0.34)]]);
      c.fillRect(-bw / 2, -bh, bw, bh);
      if (look.id === 'winter') frost(c);
      c.restore();
      // outline, lighter where the light falls
      c.save();
      if (look.glow) { c.shadowColor = skin.edge; c.shadowBlur = bw * 0.2 * dpr; }
      c.lineWidth = Math.max(1.5, wall * 0.85);
      c.strokeStyle = gradient(c, -bw / 2, -bh, bw / 2, 0, [[0, lighter(skin.edge, 0.22)], [0.45, skin.edge], [1, darker(skin.edge, dark ? 0.16 : 0.12)]]);
      c.stroke(outer.path);
      if (look.glow) c.stroke(outer.path);
      c.restore();
      c.strokeStyle = skin.rim; c.lineWidth = Math.max(0.7, wall * 0.3);
      c.stroke(outline(shape, bw, bh, wall * 0.75).path);

      // Reflections: a tall window on the left, a thin one on the right, the shoulder and the foot.
      const s = skin.spec, x = -bw * 0.365, w = bw * 0.1, y0 = bodyTop + bh * 0.035, h = bh * shape.shoulder * 0.8;
      c.fillStyle = gradient(c, 0, y0, 0, y0 + h, [[0, `rgba(255,255,255,${s})`], [0.5, `rgba(255,255,255,${s * 0.62})`], [1, 'rgba(255,255,255,0)']]);
      roundRect(c, x, y0, w, h, w / 2); c.fill();
      c.fillStyle = `rgba(255,255,255,${s * 0.4})`;
      roundRect(c, x + w * 1.45, y0 + bh * 0.02, w * 0.32, h * 0.46, w); c.fill();
      c.fillStyle = gradient(c, 0, y0, 0, y0 + h, [[0, 'rgba(255,255,255,0)'], [0.5, `rgba(255,255,255,${s * 0.42})`], [1, 'rgba(255,255,255,0)']]);
      roundRect(c, bw * 0.365, y0 + h * 0.12, bw * 0.035, h, bw * 0.02); c.fill();
      c.strokeStyle = `rgba(255,255,255,${s})`; c.lineWidth = Math.max(1, bw * 0.042);
      c.beginPath(); c.moveTo(-bw * 0.36, bodyTop - bh * 0.012); c.quadraticCurveTo(-bw * 0.33, -bh * (shape.collar - 0.03), -neck * 1.02, -bh * (shape.collar - 0.012)); c.stroke();
      c.lineWidth = Math.max(0.8, bw * 0.024); c.globalAlpha = 0.6;
      c.beginPath(); c.moveTo(-bw * 0.24, -bw * 0.105); c.quadraticCurveTo(-bw * 0.1, -bw * 0.05, bw * 0.1, -bw * 0.055); c.stroke();
      c.globalAlpha = 1;

      trim(c);
      // The lip: a rolled ring around the mouth.
      const lw = neck * 2 + wall * 2.5, lh = Math.max(bh * 0.05, bw * 0.12), ly = -bh * 0.985;
      c.save();
      if (look.glow) { c.shadowColor = skin.edge; c.shadowBlur = bw * 0.14 * dpr; }
      c.fillStyle = gradient(c, -lw / 2, 0, lw / 2, 0, [[0, skin.lip[0]], [0.26, skin.lip[1]], [0.5, mix(skin.lip[1], skin.lip[0], 0.25)], [1, skin.lip[0]]]);
      roundRect(c, -lw / 2, ly, lw, lh, lh * 0.5); c.fill();
      c.restore();
      c.strokeStyle = skin.edge; c.lineWidth = Math.max(0.8, wall * 0.42); c.stroke();
      if (look.id === 'winter') {                    // a little snow on the rim
        c.fillStyle = dark ? '#dcebf4' : '#ffffff';
        c.beginPath(); c.moveTo(-lw / 2, ly + lh * 0.5);
        c.quadraticCurveTo(-lw * 0.52, ly - lh * 0.15, -lw * 0.2, ly - lh * 0.02); c.lineTo(lw * 0.12, ly);
        c.quadraticCurveTo(lw * 0.1, ly + lh * 0.45, -lw * 0.06, ly + lh * 0.4);
        c.quadraticCurveTo(-lw * 0.2, ly + lh * 0.85, -lw * 0.3, ly + lh * 0.5); c.closePath(); c.fill();
      }
    });

    // The front of a clear bottle, drawn once into the cached picture.
    function clearGlass(c) {
      const bodyTop = -bh * shape.shoulder, under = -bh * .975 + bw * .1;      // where the neck comes out from below the lip
      const at = (inset, foot) => outline(shape, bw, bh, bw * inset, foot);
      const w = (k) => Math.max(.55, bw * k);
      const below = (y) => { c.beginPath(); c.rect(-bw, y, bw * 2, bh * 1.3); c.clip(); };
      // Light reflected in a strip that follows the outline, from one distance inside it to another.
      const strip = (side, from, to, stops, low = 0) => {
        c.save();
        c.beginPath(); c.rect(side < 0 ? -bw : 0, -bh * (shape.collar - .004), bw, bh * (shape.collar - low)); c.clip();
        const ring = new Path2D(at(from).path); ring.addPath(at(to).path);
        c.fillStyle = gradient(c, 0, -bh * shape.collar, 0, 0, stops.map(([k, a]) => [k, light(a)]));
        c.fill(ring, 'evenodd'); c.restore();
      };

      // the wall, seen edge on: a pale band between the outside of the glass and the hollow
      c.save(); below(under);
      const wallRing = new Path2D(outer.path); wallRing.addPath(inner.path);
      c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, dark
        ? [[0, light(.1)], [.07, light(.2)], [.2, light(.07)], [.8, light(.07)], [.93, light(.2)], [1, light(.1)]]
        : [[0, light(.1)], [.07, light(.24)], [.2, light(.1)], [.8, light(.1)], [.93, light(.22)], [1, light(.1)]]);
      c.fill(wallRing, 'evenodd');
      if (shape.cut && !dark) { c.fillStyle = line(.36); c.fill(wallRing, 'evenodd'); }   // smoky edges

      // the thick base: shade under the hollow, light gathered at the bottom, a glint at each end
      c.save(); c.clip(wallRing, 'evenodd'); below(-bw * .34);
      c.fillStyle = gradient(c, 0, -base * 1.25, 0, 0, [[0, line(.04)], [.3, line(dark ? .3 : .3)], [.52, light(dark ? .22 : .5)], [.74, line(dark ? .28 : .24)], [1, light(dark ? .2 : .4)]]);
      c.fillRect(-bw, -base * 1.25, bw * 2, base * 1.3);
      for (const [x, a, r] of [[-.27, .95, .2], [.3, .7, .15], [.02, .3, .12]]) {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, bw * r);
        g.addColorStop(0, light(a * (dark ? .75 : 1))); g.addColorStop(.5, light(a * .4)); g.addColorStop(1, light(0));
        c.save(); c.translate(bw * x, -base * .5); c.rotate(-x * .5); c.scale(1, .17); c.fillStyle = g; c.fillRect(-bw, -bw, bw * 2, bw * 2); c.restore();
      }
      c.restore();

      // contours, from the outside in: an edge, light just inside it, and the wall of the hollow
      const slant = (a, b, d) => gradient(c, -bw / 2, -bh, bw / 2, 0, [[0, light(a)], [.45, light(b)], [1, light(d)]]);
      c.lineJoin = c.lineCap = 'round';
      const stroke = (path, k, style) => { c.lineWidth = w(k); c.strokeStyle = style; c.stroke(path); };
      stroke(at(.036).path, .020, dark ? slant(.2, .07, .2) : slant(.72, .3, .6));
      stroke(at(.052, base * .55).path, .010, dark ? line(.35) : line(.2));
      stroke(at(.007).path, .015, dark ? edge(.78) : line(.74));
      stroke(at(.021).path, .009, dark ? line(.4) : light(.6));
      stroke(inner.path, .012, dark ? edge(.42) : line(.46));
      stroke(at(.068 + .016, base * 1.12).path, .010, dark ? slant(.3, .1, .26) : slant(.7, .24, .5));
      c.restore();

      // the window on the left, in two panes, and its fainter twin on the right
      const s = dark ? .85 : 1;
      strip(-1, .108, .172, [[0, 0], [.07, .1 * s], [.15, .78 * s], [.34, .5 * s], [.7, .2 * s], [.93, 0]], .06);
      strip(-1, .19, .206, [[0, 0], [.1, .05 * s], [.17, .55 * s], [.45, .3 * s], [.8, 0]], .06);
      strip(1, .118, .146, [[0, 0], [.08, .06 * s], [.16, .5 * s], [.5, .24 * s], [.9, 0]], .06);
      strip(1, .19, .245, [[0, 0], [.1, .02 * s], [.17, .16 * s], [.5, .06 * s], [.75, 0]], .06);

      // the neck: shade right under the lip, and its own pair of glints
      c.save(); c.clip(outer.path);
      const neckLow = -bh * shape.collar + bw * .02;
      c.fillStyle = gradient(c, 0, under - bw * .02, 0, under + bw * .075, [[0, line(dark ? .55 : .42)], [1, line(0)]]);
      c.fillRect(-neck, under - bw * .02, neck * 2, bw * .1);
      const ends = (a) => gradient(c, 0, under, 0, neckLow, [[0, light(0)], [.25, light(a)], [.75, light(a)], [1, light(0)]]);
      c.fillStyle = ends(.72 * s); c.fillRect(-neck * .74, under, neck * .2, neckLow - under);
      c.fillStyle = ends(.42 * s); c.fillRect(-neck * .44, under, neck * .06, neckLow - under);
      c.fillStyle = ends(.5 * s); c.fillRect(neck * .62, under, neck * .1, neckLow - under);
      c.restore();
      if (look.id === 'winter') { c.save(); c.clip(outer.path); frost(c); c.restore(); }
      if (shape.cut) facets(c, line, light, edge, w);
    }

    // Cut glass: a bright plane on each shoulder, and the little faces at the foot.
    function facets(c, line, light, edge, w) {
      const half_ = bw / 2, k = half_ * shape.cut, sh = -bh * shape.shoulder, co = -bh * shape.collar, tint = (a) => `rgba(${dark ? '120,214,255' : '176,226,255'},${a})`;
      const plane = (pts, style) => { c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fillStyle = style; c.fill(); };
      c.lineJoin = c.lineCap = 'round';
      for (const m of [-1, 1]) {
        const a = [m * (half_ - bw * .105), sh + bw * .02], b = [m * (neck - bw * .03), co + bw * .05], d = m < 0 ? .1 : .075;
        plane([a, b, [b[0] - m * bw * d, b[1] + bw * .045], [a[0] - m * bw * d, a[1] + bw * .045]], gradient(c, a[0], a[1], b[0], b[1], [[0, m < 0 ? light(.85) : tint(.8)], [.55, m < 0 ? light(.5) : tint(.42)], [1, light(.04)]]));
        // the foot: where the upright edge meets the slanted one
        const top = [m * half_, -k * 1.25], low = [m * (half_ - k), -bw * .022], mid = [m * (half_ - bw * .10), -base * 1.15 - bw * .06], in_ = [m * (half_ - k - bw * .05), -base * .86];
        plane([top, mid, in_, low], gradient(c, top[0], top[1], low[0], low[1], [[0, line(dark ? .34 : .3)], [.55, light(dark ? .14 : .28)], [1, line(dark ? .3 : .22)]]));
        c.strokeStyle = dark ? edge(.5) : light(.6); c.lineWidth = w(.010);
        c.beginPath(); c.moveTo(...top); c.lineTo(...mid); c.lineTo(...in_); c.lineTo(...low); c.stroke();
        c.strokeStyle = dark ? line(.5) : line(.4); c.lineWidth = w(.008);
        c.beginPath(); c.moveTo(top[0] - m * bw * .012, top[1] - bw * .012); c.lineTo(mid[0], mid[1] - bw * .014); c.stroke();
        c.strokeStyle = light(dark ? .5 : .8); c.lineWidth = w(.010);             // corners catch the light
        c.beginPath(); c.moveTo(m * half_ * .985, sh - bw * .004); c.lineTo(m * (half_ - bw * .085), sh + bw * .022); c.stroke();
      }
    }

    // The mouth of a clear bottle: a thick, rounded ring of glass, in two pictures
    // so a stopper can sit between them. `mouthFar` is the opening and the far half
    // of the ring, `mouthNear` the half that crosses in front. The top edge stays
    // level with the existing pour stream.
    const lw = neck + bw * .044, ly = -bh * .975, lh = Math.max(1, bw * .040), lt = Math.max(2, bw * .082);
    const arc = (c, y, k, from, to, width, style) => {
      c.strokeStyle = style; c.lineWidth = Math.max(.5, width);
      c.beginPath(); c.ellipse(0, y, lw * k, lh * k, 0, Math.PI * from, Math.PI * to); c.stroke();
    };
    const mouthFar = clear && pic((c) => {
      c.lineCap = 'round';
      // the flat top of the ring, all the way round
      c.fillStyle = gradient(c, -lw, 0, lw, 0, [[0, line(.3)], [.1, light(.55)], [.24, light(.8)], [.4, light(.3)], [.66, light(.24)], [.86, light(.66)], [1, line(.3)]]);
      oval(c, 0, ly, lw, lh); c.fill();
      // looking down into the neck: its far wall, lit from the left, with the shade it falls into
      c.save(); oval(c, 0, ly + lh * .04, lw * .86, lh * .74); c.clip();
      c.fillStyle = dark ? 'rgba(0,0,0,.5)' : line(.46); c.fillRect(-lw, ly - lh, lw * 2, lh * 2);
      c.fillStyle = gradient(c, -lw, 0, lw, 0, [[0, line(.4)], [.2, light(.05)], [.34, light(dark ? .3 : .42)], [.5, light(.1)], [.78, light(dark ? .16 : .24)], [1, line(.4)]]);
      c.fillRect(-lw, ly - lh, lw * 2, lh * 2);
      c.restore();
      arc(c, ly, 1, .97, 2.03, bw * .013, edge(.72));
      arc(c, ly + lh * .04, .86, 1.02, 1.98, bw * .011, dark ? line(.7) : line(.62));
      arc(c, ly + lh * .02, .93, 1.12, 1.62, bw * .013, light(.9));
      snowRim(c, false);
    });
    // Snow on the rim: the far half goes behind a stopper and the near half in front of it.
    function snowRim(c, near) {
      const img = artOf(look, 'rim');
      if (!img) return;
      const w = lw * 2 * 1.34, h = w * img.naturalHeight / img.naturalWidth * .76, mid = ly - bw * .016;
      c.save(); c.beginPath(); c.rect(-bw, near ? mid : mid - bw, bw * 2, bw); c.clip();
      c.imageSmoothingQuality = 'high'; c.drawImage(img, -w / 2, mid - h / 2, w, h); c.restore();
    }
    const mouthNear = clear && pic((c) => {
      const low = ly + lt;
      c.lineCap = 'round';
      // the ring's front face, rolled over at the top and tucked in below
      const face = new Path2D();
      const turn = Math.PI * .1, ex = lw * Math.cos(turn), ey = ly + lh * Math.sin(turn);      // where the top edge rolls over
      face.moveTo(-ex, ey);
      face.bezierCurveTo(-lw * 1.01, ly - lt * .02, -lw - lt * .1, ly + lt * .12, -lw - lt * .1, ly + lt * .42);
      face.bezierCurveTo(-lw - lt * .1, low - lt * .22, -lw * 1.0, low - lt * .12, -lw * .965, low - lt * .06);
      face.ellipse(0, low - lt * .06, lw * .965, lh * 1.1, 0, Math.PI, 0, true);
      face.bezierCurveTo(lw * 1.0, low - lt * .12, lw + lt * .1, low - lt * .22, lw + lt * .1, ly + lt * .42);
      face.bezierCurveTo(lw + lt * .1, ly + lt * .12, lw * 1.01, ly - lt * .02, ex, ey);
      face.ellipse(0, ly, lw, lh, 0, turn, Math.PI - turn); face.closePath();
      c.fillStyle = gradient(c, -lw, 0, lw, 0, dark
        ? [[0, light(.1)], [.1, light(.16)], [.5, light(.09)], [.9, light(.16)], [1, light(.1)]]
        : [[0, light(.28)], [.1, light(.4)], [.5, light(.26)], [.9, light(.4)], [1, light(.28)]]);
      c.fill(face);
      c.save(); c.clip(face);
      // around the curve: a bright shoulder, the dark line where the glass turns, light bouncing back below it
      arc(c, ly + lt * .16, 1, 0, 1, lt * .16, light(dark ? .3 : .6));
      arc(c, ly + lt * .5, 1.02, 0, 1, lt * .26, line(dark ? .34 : .3));
      arc(c, ly + lt * .78, 1, .03, .97, lt * .14, light(dark ? .34 : .66));
      // the window's reflections, cut off sharply at both ends
      c.lineCap = 'butt';
      arc(c, ly + lt * .46, 1.0, .70, .87, lt * .46, light(dark ? .8 : .96));
      arc(c, ly + lt * .46, 1.0, .655, .68, lt * .46, light(dark ? .5 : .75));
      arc(c, ly + lt * .46, 1.0, .14, .235, lt * .42, light(dark ? .56 : .8));
      c.restore();
      c.lineCap = 'round';
      c.strokeStyle = edge(.76); c.lineWidth = Math.max(.55, bw * .013); c.stroke(face);
      arc(c, ly + lh * .04, .86, .02, .98, bw * .011, dark ? edge(.6) : line(.55));   // the near edge of the opening
      arc(c, ly + lh * .02, .93, .56, .9, bw * .013, light(.92));
      snowRim(c, true);
    });

    // What each theme adds to the glass around the neck and foot.
    function trim(c) {
      const co = -bh * shape.collar;
      const wrap = artOf(look, 'neck');
      if (wrap) {
        // Rendered 3.6 neck radii wide, with the middle of the ring at its centre (the twine's is a little lower).
        const w = neck * 3.6, h = w * wrap.naturalHeight / wrap.naturalWidth;
        c.imageSmoothingQuality = 'high';
        c.drawImage(wrap, -w / 2, co - bw * .005 - h / 2 + (look.id === 'cabin' ? neck * .03 : 0), w, h);
        const dish = artOf(look, 'base');            // the dish the bottle stands in, 2.6 of its own radii wide
        if (dish) { const dw = bw * .385 * 2.6, dh = dw * dish.naturalHeight / dish.naturalWidth; c.drawImage(dish, -dw / 2, -bw * .075 - dh / 2, dw, dh); }
      } else if (look.id === 'cabin') {              // twine, wound twice, with a small bow
        const y = -bh * 0.905;
        c.lineWidth = Math.max(1.2, bw * 0.045);
        for (const dy of [0, 0.058]) {
          c.strokeStyle = dark ? '#8f6f45' : '#9a7444';
          c.beginPath(); c.moveTo(-neck * 1.04, y + bw * dy); c.quadraticCurveTo(0, y + bw * (dy + 0.06), neck * 1.04, y + bw * dy); c.stroke();
          c.strokeStyle = dark ? '#c9a56c' : '#e0bf8a'; c.lineWidth *= 0.45;
          c.beginPath(); c.moveTo(-neck, y + bw * (dy - 0.008)); c.quadraticCurveTo(0, y + bw * (dy + 0.052), neck, y + bw * (dy - 0.008)); c.stroke();
          c.lineWidth /= 0.45;
        }
        c.strokeStyle = dark ? '#b8935c' : '#b98d52'; c.lineWidth = Math.max(1, bw * 0.032);
        const bx = neck * 0.35, by = y + bw * 0.085;
        for (const m of [-1, 1]) {
          c.beginPath(); c.moveTo(bx, by); c.bezierCurveTo(bx + m * bw * 0.16, by - bw * 0.12, bx + m * bw * 0.2, by + bw * 0.06, bx, by); c.stroke();
          c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + m * bw * 0.06, by + bw * 0.08, bx + m * bw * 0.07, by + bw * 0.17); c.stroke();
        }
      } else if (look.id === 'garden') {
        // A stem hugs the neck, with small glossy leaves outside the liquid.
        c.lineCap = 'round';
        const stemY = co + bh*.012, stemWidth = Math.max(1.1, bw*.043);
        c.strokeStyle = dark ? '#425b1d' : '#40591f'; c.lineWidth = stemWidth;
        c.beginPath(); c.moveTo(-neck*1.05,stemY); c.quadraticCurveTo(0,stemY+bw*.12,neck*1.08,stemY-bw*.025); c.stroke();
        c.strokeStyle = '#a6bf58'; c.lineWidth = stemWidth*.42;
        c.beginPath(); c.moveTo(-neck*1.05,stemY-stemWidth*.24); c.quadraticCurveTo(0,stemY+bw*.105,neck*1.08,stemY-bw*.025); c.stroke();
        botanicalLeaf(c,neck*.97,stemY,bw*.24,.94,dark);
        botanicalLeaf(c,neck*.65,stemY+bw*.035,bw*.22,1.78,dark);
      } else if (look.id === 'zen') {                // a porcelain collar and foot
        const fh = bw * 0.2, porcelain = gradient(c, -neck, 0, neck, 0, [[0, skin.lip[0]], [0.35, skin.lip[1]], [1, skin.lip[0]]]);
        c.fillStyle = porcelain; c.strokeStyle = alpha(skin.edge, 0.7); c.lineWidth = Math.max(0.8, wall * 0.3);
        roundRect(c, -neck * 1.12, -bh * 0.915, neck * 2.24, bw * 0.1, bw * 0.05); c.fill(); c.stroke();
        c.save(); c.clip(outer.path);
        c.fillStyle = gradient(c, -bw / 2, 0, bw / 2, 0, [[0, skin.lip[0]], [0.3, skin.lip[1]], [1, skin.lip[0]]]);
        c.beginPath(); c.moveTo(-bw, 4); c.lineTo(-bw, -fh); c.quadraticCurveTo(0, fh * 0.15, bw, -fh); c.lineTo(bw, 4); c.fill(); c.stroke();
        c.restore();
      } else if (look.id === 'candy') {              // a ribbon under the rim
        const y = -bh * 0.9, h = bw * 0.085;
        c.fillStyle = gradient(c, -neck, 0, neck, 0, [[0, '#c93f68'], [0.35, '#f58aa8'], [1, '#c93f68']]);
        c.beginPath(); c.moveTo(-neck * 1.03, y - h / 2); c.quadraticCurveTo(0, y + h * 0.2, neck * 1.03, y - h / 2);
        c.lineTo(neck * 1.03, y + h / 2); c.quadraticCurveTo(0, y + h * 1.2, -neck * 1.03, y + h / 2); c.fill();
      }
    }

    function frost(c) {
      const high = artOf(look, 'shoulder'), low = artOf(look, 'foot');
      if (high && low) {
        c.imageSmoothingQuality = 'high'; c.globalAlpha = dark ? .85 : 1;
        c.drawImage(high, -bw / 2, -bh * shape.collar + bw * .02, bw, bw * high.naturalHeight / high.naturalWidth);
        c.drawImage(low, -bw / 2, -bw * low.naturalHeight / low.naturalWidth, bw, bw * low.naturalHeight / low.naturalWidth);
        c.globalAlpha = 1;
      } else drawnFrost(c);
    }
    function drawnFrost(c) {                         // ferns of ice creeping up from the foot and down from the shoulder
      const rand = PourPuzzle.rng(7);
      c.fillStyle = gradient(c, 0, -bh * 0.2, 0, 0, [[0, 'rgba(255,255,255,0)'], [1, `rgba(255,255,255,${dark ? 0.26 : 0.5})`]]);
      c.fillRect(-bw / 2, -bh * 0.2, bw, bh * 0.2);
      c.strokeStyle = `rgba(255,255,255,${dark ? 0.5 : 0.8})`; c.lineWidth = Math.max(0.6, bw * 0.014);
      for (let k = 0; k < 9; k++) {
        const low = k < 6, side = k % 2 ? 1 : -1;
        let x = side * bw * (0.49 - rand() * 0.16), y = low ? -bw * 0.04 - rand() * bw * 0.08 : -bh * shape.shoulder, a = low ? -Math.PI / 2 - side * (0.1 + rand() * 0.5) : Math.PI / 2 + side * rand() * 0.5;
        const len = bw * (low ? 0.07 : 0.05) * (0.8 + rand() * 0.5);
        c.beginPath();
        for (let j = 0; j < 4; j++) {
          const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
          c.moveTo(x, y); c.lineTo(nx, ny);
          for (const m of [-1, 1]) { c.moveTo(nx, ny); c.lineTo(nx + Math.cos(a + m * 0.9) * len * 0.6, ny + Math.sin(a + m * 0.9) * len * 0.6); }
          x = nx; y = ny; a += (rand() - 0.5) * 0.3;
        }
        c.stroke();
      }
    }

    // ----- How liquid lies in a turned bottle -----
    // Angles turn around the mouth. `areaBelow` is the inside of the bottle under a level line.
    function areaBelow(ang, level) {
      const cos = Math.cos(ang), sin = Math.sin(ang), P = inner.pts;
      let area = 0, fx = 0, fy = 0, lx = 0, ly = 0, any = false;
      const add = (x, y) => {
        if (any) area += lx * y - x * ly; else { fx = x; fy = y; any = true; }
        lx = x; ly = y;
      };
      let [ax, ay] = [0, 0];
      for (let i = 0; i <= P.length; i++) {
        const [px, py] = P[i % P.length], yy = py + bh;
        const x = px * cos - yy * sin, y = px * sin + yy * cos;
        if (i) {
          if ((ay > level) !== (y > level)) add(ax + (x - ax) * (level - ay) / (y - ay), level);
          if (y > level) add(x, y);
        }
        ax = x; ay = y;
      }
      if (any) area += lx * fy - fx * ly;
      return Math.abs(area) / 2;
    }
    const volumeAt = (units) => (units <= 0 ? 0 : areaBelow(0, bh - base - units * unit));
    function levelFor(ang, volume) {                 // height of the surface, measured down from the mouth
      let lo = -bh * 1.2, hi = bh * 1.2;
      for (let k = 0; k < 15; k++) { const mid = (lo + hi) / 2; if (areaBelow(ang, mid) > volume) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }
    let tilts = null;
    // How far to tip a bottle holding this much so it just reaches the lip.
    K.tiltFor = (units) => {
      if (!tilts) { tilts = []; for (let a = 0.5; a <= 1.96; a += 0.04) tilts.push([a, areaBelow(a, (neck - wall * 0.7) * Math.sin(a))]); }
      const v = volumeAt(units);
      for (let k = 1; k < tilts.length; k++) {
        const [a1, v1] = tilts[k];
        if (v1 <= v + 0.5) { const [a0, v0] = tilts[k - 1]; return v0 === v1 ? a1 : clamp(a0 + (a1 - a0) * (v0 - v) / (v0 - v1), 0.5, a1); }
      }
      return tilts[tilts.length - 1][0];
    };

    // ----- Liquid -----
    const colorOf = (L) => (L.hidden ? skin.hidden : colors[L.c]);

    // Paints the layers into the current clip. 0,0 is the mouth, and up is up whatever the bottle's angle.
    function paintLiquid(c, layers, ang, slosh) {
      const still = Math.abs(ang) < 0.02, flat = Math.cos(ang) ** 2, dip = ry * flat;
      const far = bh * 1.6, px = -Math.sin(ang) * bh * 0.45;
      let sum = 0;
      const tops = layers.map((L) => { sum += L.amt; return still ? bh - base - sum * unit : levelFor(ang, volumeAt(sum)); });
      const bottom = still ? bh - base : bh * 1.3;
      for (let i = layers.length - 1; i >= 0; i--) {
        const L = layers[i], y = tops[i], below = i ? tops[i - 1] : bottom, hex = colorOf(L);
        if (L.amt < 0.002) continue;
        c.save();
        c.translate(px, y); c.rotate(slosh * (0.35 + 0.65 * (i + 1) / layers.length));
        c.beginPath();
        if (still) { c.moveTo(-half - 2, 0); c.ellipse(0, 0, half + 0.5, dip, 0, Math.PI, 0, true); c.lineTo(half + 2, 0); } else { c.moveTo(-far, 0); c.lineTo(far, 0); }
        c.lineTo(still ? half + 2 : far, far); c.lineTo(still ? -half - 2 : -far, far); c.closePath();
        const h = Math.max(6, below - y);
        // layers of one color in a row are shaded as a single body of liquid
        const same = (k) => layers[k] && !layers[k].hidden && !L.hidden && layers[k].c === L.c;
        let hi = i, lo = i;
        while (same(hi + 1)) hi++;
        while (same(lo - 1)) lo--;
        const y0 = tops[hi] - y, y1 = (lo ? tops[lo - 1] : bottom) - y + dip;
        c.fillStyle = L.hidden ? hex : gradient(c, 0, y0, 0, Math.max(y1, y0 + 6), [[0, lighter(hex, 0.1)], [0.3, hex], [1, darker(hex, 0.1)]]);
        c.fill();
        if (L.hidden) {                              // a soft weave, so covered layers never pass for a dark color
          c.save(); c.clip(); c.strokeStyle = alpha(skin.mark, 0.16); c.lineWidth = Math.max(0.8, unit * 0.05);
          c.beginPath();
          for (let x = -half - h; x < half + h; x += Math.max(4, unit * 0.26)) { c.moveTo(x, h + dip); c.lineTo(x + h + dip, 0); }
          c.stroke(); c.restore();
        }
        // a fine bright line where two layers meet
        if (i < layers.length - 1 && still && layers[i + 1].amt > 0.05 && colorOf(layers[i + 1]) !== hex) {
          c.strokeStyle = L.hidden ? alpha(skin.mark, 0.25) : 'rgba(255,255,255,.3)'; c.lineWidth = Math.max(0.7, bw * 0.016);
          c.beginPath(); c.ellipse(0, c.lineWidth * 0.6, half, dip, 0, 0.1, Math.PI - 0.1); c.stroke();
        }
        if (i === layers.length - 1 && flat > 0.05) { // the surface, seen a little from above
          c.fillStyle = L.hidden ? mix(hex, skin.mark, 0.14) : gradient(c, -half, -dip, half, dip, [[0, lighter(hex, 0.24)], [0.4, lighter(hex, 0.42)], [1, lighter(hex, 0.14)]]);
          oval(c, 0, 0, still ? half : far, dip); c.fill();
          if (still) {
            c.strokeStyle = alpha(lighter(hex, 0.7), 0.8); c.lineWidth = Math.max(0.7, bw * 0.018);
            c.beginPath(); c.ellipse(0, 0, half * 0.97, dip * 0.9, 0, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
          }
        }
        if (still && L.amt > 0.6) {
          const cy = (below - y) / 2 + dip * 0.62;
          if (L.hidden) {
            c.fillStyle = skin.mark; c.font = `700 ${Math.round(clamp(unit * 0.66, 11, 30))}px ${look.opticalGlass ? TWILIGHT_FONT : FONT}`;
            c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, cy + unit * 0.03);
          } else if (symbols) drawSymbol(c, L.c, hex, 0, cy, Math.min(unit * 0.27, bw * 0.17));
          else if (unit > 15) {                      // two or three tiny bubbles
            c.fillStyle = `rgba(255,255,255,${look.glow ? 0.5 : 0.28})`;
            const seed = ((L.id ?? i) * 37) % 97;
            for (let k = 0; k < 2 + (seed % 2); k++) { disc(c, half * (0.1 + 0.62 * (((seed * (k + 3)) % 17) / 17)), cy + unit * 0.3 * (((seed * (k + 5)) % 13) / 13 - 0.5), bw * (0.011 + 0.008 * ((seed + k) % 3))); c.fill(); }
          }
        }
        c.restore();
      }
      return tops.length ? tops[tops.length - 1] : bottom;
    }

    // Neon: each layer lights the air around it. Blurring is slow, so each color's glow is drawn once.
    const glows = new Map();
    function glow(c, layers) {
      const m = bw * 0.5;
      let y = -base;
      for (const L of layers) {
        const h = L.amt * unit;
        y -= h;
        if (L.hidden || h < 2) continue;
        const hex = colors[L.c];
        if (!glows.has(hex)) glows.set(hex, picture(bw + m * 2, unit + m * 2, bw / 2 + m, m, Math.min(dpr, 1.5), (p) => {
          p.shadowColor = alpha(hex, dark ? 0.62 : 0.42); p.shadowBlur = bw * 0.3 * Math.min(dpr, 1.5); p.fillStyle = hex;
          roundRect(p, -half * 0.86, 1, half * 1.72, unit - 2, bw * 0.08); p.fill();
        }));
        c.save(); c.translate(0, y); c.scale(1, (h + m * 2) / (unit + m * 2)); put(c, glows.get(hex), 0, 0); c.restore();
      }
    }

    /* Draws one bottle with its mouth at (x, y), turned by `ang`.
     * layers: [{ c, amt, hidden, id }] from the bottom up.
     * more:   slosh, inside(c) to draw behind the front glass, stopper 0..1.2,
     *         veil { amt } over an uncovering layer, glint 1..0, sx and sy to squash. */
    K.bottle = (c, x, y, ang, layers, more = {}) => {
      const { slosh = 0, inside, stopper = 0, veil = 0, glint = 0, sx = 1, sy = 1 } = more;
      layers = layers.filter((L) => L.amt > 0.001);
      c.save();
      c.translate(x, y); c.rotate(ang); c.translate(0, bh);
      if (sx !== 1 || sy !== 1) c.scale(sx, sy);
      if (look.glow && layers.length && Math.abs(ang) < 0.35) glow(c, layers);
      const seated = look.opticalGlass && stopper >= 0.5;
      put(c, back);
      if (!seated) put(c, backLip);
      if (layers.length) {
        c.save(); c.clip(inner.path);
        c.translate(0, -bh); c.rotate(-ang);         // level again, however the bottle is turned
        const top = paintLiquid(c, layers, ang, slosh);
        if (veil > 0) {
          c.globalAlpha = veil; c.fillStyle = skin.hidden;
          c.fillRect(-half - 2, top - ry, bw, unit + ry * 2); c.globalAlpha = 1;
        }
        const still = Math.abs(ang) < 0.02;
        c.beginPath();
        if (still) { c.moveTo(-bw, top); c.ellipse(0, top, half + 0.5, ry, slosh, Math.PI, 0, true); c.lineTo(bw, top); c.lineTo(bw, top + bh * 2); c.lineTo(-bw, top + bh * 2); } else c.rect(-bh * 1.6, top, bh * 3.2, bh * 3);
        c.clip();
        c.rotate(ang); c.translate(0, bh);
        put(c, shade);
        c.restore();
      }
      if (inside) inside(c);
      // The far edge of the mouth goes behind the stopper and the near lip in front of it.
      if (stopper > 0) {
        if (mouthFar) put(c, mouthFar);
        drawStopper(c, stopper);
        put(c, front);
        if (mouthFar) put(c, mouthNear);
      } else {
        put(c, front);
        if (mouthFar) { put(c, mouthFar); put(c, mouthNear); }
      }
      if (glint > 0) {                               // a sheen sweeps across a bottle that's just been closed
        c.save(); c.clip(outer.path);
        const gx = bw * (1.5 - 3 * glint);
        c.transform(1, 0, -0.35, 1, 0, 0);
        c.fillStyle = gradient(c, gx - bw * 0.4, 0, gx + bw * 0.4, 0, [[0, 'rgba(255,255,255,0)'], [0.5, `rgba(255,255,255,${dark ? 0.4 : 0.6})`], [1, 'rgba(255,255,255,0)']]);
        c.fillRect(gx - bw - bh, -bh, bw * 2 + bh * 2, bh);
        c.restore();
      }
      c.restore();
    };

    const stopperPic = () => K._stopper || (K._stopper = pic((c) => { c.translate(0, -bh * 0.975); const n = neck - wall * 0.35, img = artOf(look, 'stopper'); if (img) stopperImage(c, img, n, STOPPER_VIEW[look.id]); else STOPPERS[look.stopper](c, n, skin, dark, dpr); }));
    function drawStopper(c, t) {
      let dy = 0, turn = 0;
      c.save();
      if (t < 0.5) { const f = t / 0.5; dy = -bw * 1.05 * (1 - f * f); turn = (1 - f) * 0.22; c.globalAlpha = Math.min(1, f * 3); }
      else if (t < 1.2) dy = Math.sin((t - 0.5) / 0.7 * Math.PI * 2) * bw * 0.05 * (1.2 - t);
      c.translate(0, -bh + dy); c.rotate(turn); c.translate(0, bh);
      put(c, stopperPic());
      c.restore();
    }

    // A bottle standing still, kept as a picture until something in it changes.
    const kept = new Map();
    K.still = (c, x, y, layers, stopper) => {
      const id = layers.map((L) => (L.hidden ? '?' : L.c) + ':' + ((L.id ?? 0) * 37) % 97).join(',') + (stopper ? '+' : '');
      let p = kept.get(id);
      if (!p) {
        if (kept.size > 40) kept.delete(kept.keys().next().value);
        p = pic((g) => K.bottle(g, 0, -bh, 0, layers, { stopper: stopper ? 1.2 : 0 }));
        kept.set(id, p);
      }
      put(c, p, x, y + bh);
    };

    // The shadow a bottle throws on its shelf, and the colored light through its liquid.
    const shadowPic = picture(bw * 2.4, bw * 0.9, bw, bw * 0.4, dpr, (c) => {
      c.save(); c.scale(1, 0.24);
      const g = c.createRadialGradient(bw * 0.12, 0, bw * 0.1, bw * 0.12, 0, bw * 0.82);
      g.addColorStop(0, skin.shadow); g.addColorStop(0.5, skin.shadow); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(-bw, -bw * 1.2, bw * 2.4, bw * 2.4); c.restore();
      c.fillStyle = skin.shadow; oval(c, 0, artOf(look, 'base') ? bw * 0.035 : -bw * (clear ? 0.035 : 0.01), bw * (artOf(look, 'base') ? 0.36 : 0.4), bw * 0.05); c.fill();
    });
    const lights = new Map();
    K.shadow = (c, x, y, lift, colorIndex, right) => {
      c.globalAlpha = 1 - lift * 0.45;
      put(c, shadowPic, x + lift * bw * 0.06, y);
      if (colorIndex !== undefined) {
        const hex = colors[colorIndex];
        if (!lights.has(hex)) lights.set(hex, picture(bw * 2.2, bw * 0.7, bw * 0.8, bw * 0.35, dpr, (p) => {
          p.scale(1, 0.26);
          const g = p.createRadialGradient(bw * 0.4, 0, 0, bw * 0.4, 0, bw * 0.75), k = look.glow ? 0.6 : look.id === 'winter' || look.id === 'classic' || look.id === 'candy' ? 0.2 : look.id === 'zen' ? 0.15 : dark ? 0.3 : 0.4;
          g.addColorStop(0, alpha(hex, k)); g.addColorStop(1, alpha(hex, 0));
          p.fillStyle = g; p.fillRect(-bw, -bw * 1.4, bw * 2.6, bw * 2.8);
        }));
        c.save();
        if (look.polished && right) { c.beginPath(); c.rect(0, y - bw, right - Math.min(7, right * 0.018), bw * 2); c.clip(); } // colored light stops where the shelf does
        put(c, lights.get(hex), x + (look.glow ? -bw * 0.4 : 0), y);
        c.restore();
      }
      c.globalAlpha = 1;
    };

    /* The stream from the lip at (x0, y0) down to the surface at (x1, y1). `from` and `to`
     * (0..1) are the ends of it: it falls at the start of a pour and breaks off at the end. */
    K.stream = (c, colorIndex, x0, y0, x1, y1, from, to, time) => {
      if (to <= from) return;
      const hex = colors[colorIndex], N = 14, left = [], right = [];
      const w0 = bw * 0.15, w1 = bw * 0.085;
      for (let k = 0; k <= N; k++) {
        const t = from + (to - from) * k / N;
        const x = x0 + (x1 - x0) * (1 - (1 - t) ** 3), yy = y0 + (y1 - y0) * (t * 0.35 + t * t * 0.65);
        const taper = Math.min(1, (k + 1) / 3, to < 1 ? (N - k + 0.6) / 3 : 2);
        const w = (w0 + (w1 - w0) * Math.sqrt(t)) * taper * (1 + 0.08 * Math.sin(time * 30 - t * 16)) / 2;
        left.push([x - w, yy]); right.push([x + w, yy]);
      }
      c.beginPath(); left.forEach((p) => c.lineTo(...p)); right.reverse().forEach((p) => c.lineTo(...p)); c.closePath();
      if (look.glow) { c.lineJoin = 'round'; for (const w of [0.3, 0.16]) { c.strokeStyle = alpha(hex, 0.2); c.lineWidth = bw * w; c.stroke(); } }
      c.fillStyle = gradient(c, Math.min(x0, x1) - w0, 0, Math.max(x0, x1) + w0, 0, [[0, lighter(hex, 0.08)], [0.5, lighter(hex, 0.16)], [1, darker(hex, 0.12)]]);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = Math.max(0.8, bw * 0.022); c.lineCap = 'round';
      c.beginPath(); left.slice(1, -1).forEach(([x, y]) => c.lineTo(x + w1 * 0.3, y)); c.stroke();
    };
    // Rings spreading where the stream lands.
    K.ripples = (c, colorIndex, x, y, time, strength) => {
      const hex = colors[colorIndex];
      for (let k = 0; k < 3; k++) {
        const t = (time * 1.9 + k / 3) % 1;
        c.strokeStyle = alpha(lighter(hex, 0.75), 0.75 * (1 - t) * strength); c.lineWidth = Math.max(0.8, bw * 0.02);
        oval(c, x, y, half * (0.15 + 0.75 * t), ry * (0.15 + 0.75 * t)); c.stroke();
      }
      c.fillStyle = alpha(lighter(hex, 0.6), 0.9 * strength);
      oval(c, x, y, bw * 0.085, ry * 0.5); c.fill();
    };
    return K;
  }

  // ---------- A shape per color, for colorblind play ----------
  function drawSymbol(c, i, hex, x, y, r) {
    c.save(); c.translate(x, y);
    c.fillStyle = c.strokeStyle = luminance(hex) > 0.55 ? 'rgba(34,30,28,.78)' : 'rgba(255,255,255,.92)';
    c.lineWidth = r * 0.38; c.lineCap = 'round';
    const poly = (n, rot, rr = r, inner = 0) => {
      c.beginPath();
      const m = inner ? n * 2 : n;
      for (let k = 0; k < m; k++) { const a = rot + (k / m) * TAU, q = inner && k % 2 ? inner : rr; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      c.closePath(); c.fill();
    };
    const lines = (...list) => { c.beginPath(); for (const [a, b, d, e] of list) { c.moveTo(a * r, b * r); c.lineTo(d * r, e * r); } c.stroke(); };
    switch (i) {
      case 0: disc(c, 0, 0, r * 0.8); c.fill(); break;                                        // circle
      case 1: poly(3, -Math.PI / 2); break;                                                   // triangle
      case 2: c.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); break;                    // square
      case 3: poly(4, 0); break;                                                              // diamond
      case 4: poly(5, -Math.PI / 2, r * 1.05, r * 0.45); break;                               // star
      case 5: lines([-1, 0, 1, 0], [0, -1, 0, 1]); break;                                     // plus
      case 6: poly(6, 0, r * 0.9); break;                                                     // hexagon
      case 7: lines([-0.75, -0.75, 0.75, 0.75], [0.75, -0.75, -0.75, 0.75]); break;           // cross
      case 8: c.lineWidth = r * 0.3; disc(c, 0, 0, r * 0.75); c.stroke(); break;              // ring
      case 9: c.beginPath(); c.arc(r * 0.35, 0, r * 0.85, Math.PI * 0.5, Math.PI * 1.5); c.fill(); break; // half circle
      case 10: lines([-1, -0.4, 1, -0.4], [-1, 0.4, 1, 0.4]); break;                          // equals
      default: [-1, 0, 1].forEach((k) => { disc(c, k * r * 0.8, 0, r * 0.26); c.fill(); });   // three dots
    }
    c.restore();
  }

  // ---------- Optional bottle decorations ----------
  // A single climbing vine projected around the existing bottle profile.
  // Back and front halves are painted into their respective cached glass
  // layers, so the vine really wraps around the glass instead of resembling
  // a flat sticker. No changes to the liquid cavity, hit area or animation.
  function wrappedVine(c, bw, bh, outlinePoints, dark, front) {
    const right = outlinePoints.filter(([x]) => x >= 0);
    function radius(y) {
      for (let i = 1; i < right.length; i++) {
        const [x0,y0] = right[i-1], [x1,y1] = right[i];
        if (y <= y0 && y >= y1 && y0 !== y1) return x0 + (x1-x0)*(y-y0)/(y1-y0);
      }
      return bw*.28;
    }
    const point = t => {
      // Two visible crossings (low on the body and near the shoulder).
      // The long middle run is behind the liquid, keeping labels legible.
      const y = -bh*(.065 + .86*t), angle = -Math.PI*.5 + Math.PI*3*t;
      const r = radius(y) + bw*.015;
      return {x:r*Math.sin(angle), y:y+bw*.036*Math.cos(angle), z:Math.cos(angle)};
    };
    const stem = dark ? '#638657' : '#527344';
    const highlight = dark ? '#a3bf82' : '#a4bb79';
    c.save(); c.lineCap='round'; c.lineJoin='round';
    // Keep stems fine and quiet; leaves sit mainly on the outer thirds.
    const segments=72;
    for (let i=0;i<segments;i++) {
      const a=point(i/segments), b=point((i+1)/segments);
      if (((a.z+b.z)*.5 >= 0) !== front) continue;
      c.strokeStyle = alpha(stem, front ? .98 : .68);
      c.lineWidth = Math.max(.75,bw*.030);
      c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke();
      c.strokeStyle = alpha(highlight,front?.76:.38);
      c.lineWidth = Math.max(.35,bw*.010);
      c.beginPath(); c.moveTo(a.x-bw*.005,a.y-bw*.007); c.lineTo(b.x-bw*.005,b.y-bw*.007); c.stroke();
    }
    const leaves = [.055,.14,.265,.34,.43,.56,.66,.75,.88,.955];
    leaves.forEach((t,i)=>{
      const p=point(t);
      if ((p.z>=0)!==front) return;
      // No broad foliage over the center of the visible colored layers.
      if (front && Math.abs(p.x)<bw*.20) return;
      const len = bw*(i%3===0?.19:.15);
      const side = p.x<0?-1:1;
      const turn = side*(i%2===0?.80:1.45);
      c.save(); c.translate(p.x,p.y); c.rotate(turn);
      c.globalAlpha = front?1:.68;
      const base = dark?'#456744':'#4f743d', tip=dark?'#9ab879':'#93b465';
      c.fillStyle=gradient(c,-len*.3,0,len*.3,-len,[[0,base],[.52,tip],[1,base]]);
      blade(c,len,len*.29);
      c.strokeStyle=alpha(dark?'#c4d39b':'#cfdfad',.65);
      c.lineWidth=Math.max(.35,len*.045);
      c.beginPath(); c.moveTo(0,-len*.08); c.quadraticCurveTo(len*.055,-len*.48,0,-len*.87); c.stroke();
      c.restore();
    });
    c.restore();
  }

  // ---------- Small pieces: leaves, petals and so on (also used by effects.js) ----------
  function blade(c, len, w) {
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w, -len * 0.3, w, -len * 0.75, 0, -len); c.bezierCurveTo(-w, -len * 0.75, -w, -len * 0.3, 0, 0); c.fill();
  }
  function botanicalLeaf(c, x, y, len, turn, dark) {
    c.save(); c.translate(x,y); c.rotate(turn);
    c.fillStyle = gradient(c,-len*.32,0,len*.34,-len,[[0,'#304d16'],[.43,dark?'#718d28':'#89a83d'],[.52,'#bbce68'],[.59,'#5e801f'],[1,'#2c4b15']]);
    blade(c,len,len*.35);
    c.strokeStyle = '#bcd57a'; c.lineWidth = Math.max(.35,len*.036);
    c.beginPath(); c.moveTo(0,-len*.06); c.quadraticCurveTo(len*.025,-len*.53,0,-len*.92); c.stroke();
    c.strokeStyle = 'rgba(207,229,151,.55)'; c.lineWidth = Math.max(.25,len*.025);
    for (const t of [.28,.47,.66]) {
      c.beginPath(); c.moveTo(0,-len*t); c.lineTo(len*.18,-len*(t+.14));
      c.moveTo(0,-len*t); c.lineTo(-len*.18,-len*(t+.13)); c.stroke();
    }
    c.restore();
  }
  function leaf(c, x, y, len, turn, color) {
    c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = color; blade(c, len, len * 0.36);
    c.strokeStyle = 'rgba(255,255,240,.45)'; c.lineWidth = Math.max(0.5, len * 0.05);
    c.beginPath(); c.moveTo(0, -len * 0.08); c.lineTo(0, -len * 0.8); c.stroke(); c.restore();
  }
  const around = (c, n, draw, offset = 0) => { for (let k = 0; k < n; k++) { c.save(); c.rotate((k + offset) * TAU / n); draw(k); c.restore(); } };

  // Each is drawn around 0,0, about one unit in radius.
  const PIECES = {
    flower(c, color) {
      c.fillStyle = darker(color, 0.1); around(c, 5, () => { oval(c, 0, -0.58, 0.36, 0.44); c.fill(); });
      c.fillStyle = lighter(color, 0.2); around(c, 5, () => { oval(c, 0, -0.44, 0.24, 0.32); c.fill(); });
      c.fillStyle = '#f7dd8f'; disc(c, 0, 0, 0.24); c.fill();
    },
    leaf(c, color) { c.save(); c.translate(0, 0.9); leaf(c, 0, 0, 1.8, 0, color); c.restore(); },
    sprinkle(c, color) {
      c.fillStyle = color; roundRect(c, -0.9, -0.28, 1.8, 0.56, 0.28); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; roundRect(c, -0.65, -0.18, 1.1, 0.14, 0.07); c.fill();
    },
    maple(c, color) {
      c.translate(0, 0.45);
      c.strokeStyle = darker(color, 0.25); c.lineWidth = 0.12; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 0.5); c.stroke();
      for (const [turn, len, w] of [[-1.75, 0.75, 0.32], [1.75, 0.75, 0.32], [-0.85, 1.1, 0.4], [0.85, 1.1, 0.4], [0, 1.4, 0.45]]) {
        c.save(); c.rotate(turn); c.fillStyle = turn ? color : lighter(color, 0.16); blade(c, len, w); c.restore();
      }
    },
    snow(c, color) {
      for (const [w, col] of [[0.26, 'rgba(58,98,126,.16)'], [0.15, color]]) {
        c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
        around(c, 6, () => { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.9); c.moveTo(0, -0.48); c.lineTo(0.26, -0.72); c.moveTo(0, -0.48); c.lineTo(-0.26, -0.72); c.stroke(); });
      }
    },
    petal(c, color) {
      c.translate(0, 0.8); c.fillStyle = color; blade(c, 1.6, 0.75);
      c.fillStyle = 'rgba(255,255,255,.4)'; c.scale(0.5, 0.8); blade(c, 1.6, 0.5);
    },
    star(c, color) {
      const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 1); g.addColorStop(0, alpha(color, 0.8)); g.addColorStop(1, alpha(color, 0));
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 0.2 : 0.82, a = k * Math.PI / 4; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } c.closePath();
      c.fillStyle = lighter(color, 0.75); c.fill();
    },
    dot(c, color) { c.fillStyle = color; disc(c, 0, 0, 0.6); c.fill(); },
    spark(c, color) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, alpha(color, 0.9)); g.addColorStop(1, alpha(color, 0));
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
    },
    glint(c, color) { c.fillStyle = color; c.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 0.14 : k % 4 ? 0.5 : 1, a = k * Math.PI / 4; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } c.closePath(); c.fill(); },
  };

  // ---------- Stoppers ----------
  // 0,0 is the middle of the mouth; n is half the width of the neck.
  // A rendered stopper is 3 units wide, a unit being just over the mouth's radius. This is how far
  // above the mouth the middle of each picture is, in the same units (the last number docs/art renders with).
  const STOPPER_VIEW = { classic: 0, candy: 0.97, neon: 0.48, garden: 0.77, cabin: 0.35, winter: 0.95, zen: 0.95 };
  function stopperImage(c, img, n, view) {
    const w = n * 3.1, h = w * img.naturalHeight / img.naturalWidth;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, -w / 2, -h / 2 - w / 3 * view, w, h);
  }
  const STOPPERS = {
    cork(c, n, skin, dark) {
      const h = n * 1.5, a = dark ? '#c39a6c' : '#d8ae7e', b = dark ? '#7a5433' : '#a1754a';
      c.fillStyle = gradient(c, -n, 0, n, 0, [[0, b], [0.3, lighter(a, 0.12)], [0.6, a], [1, b]]);
      c.beginPath(); c.moveTo(-n * 1.06, -h * 0.72); c.lineTo(n * 1.06, -h * 0.72); c.lineTo(n * 0.92, h * 0.42); c.ellipse(0, h * 0.42, n * 0.92, n * 0.13, 0, 0, Math.PI); c.closePath(); c.fill();
      c.fillStyle = lighter(a, 0.22); oval(c, 0, -h * 0.72, n * 1.06, n * 0.26); c.fill();
      c.strokeStyle = alpha(b, 0.7); c.lineWidth = Math.max(0.6, n * 0.05); c.stroke();
      c.fillStyle = alpha(b, 0.6);
      [[-0.5, -0.5], [0.2, -0.42], [-0.15, -0.2], [0.55, -0.15], [-0.65, -0.1], [0.3, 0.05]].forEach(([x, y], k) => { oval(c, x * n, y * h, n * (k % 2 ? 0.1 : 0.07), n * 0.05); c.fill(); });
      [[-0.4, -0.75], [0.35, -0.7], [0, -0.68]].forEach(([x, y]) => { oval(c, x * n, y * h, n * 0.07, n * 0.03); c.fill(); });
    },
    daisy(c, n, skin, dark) {
      STOPPERS.cork(c, n, skin, dark);
      c.translate(0, -n * 1.3);
      leaf(c, -n * 0.2, n * 0.15, n * 1.35, -1.35, '#6f9a52'); leaf(c, n * 0.2, n * 0.15, n * 1.35, 1.35, '#7fae5e');
      c.save(); c.scale(1, 0.78);
      c.fillStyle = dark ? '#d8d2c2' : '#e6ddcb'; around(c, 11, () => { oval(c, 0, -n * 0.78, n * 0.22, n * 0.5); c.fill(); });
      c.fillStyle = dark ? '#f2ecdf' : '#fffdf6'; around(c, 11, () => { oval(c, 0, -n * 0.72, n * 0.19, n * 0.46); c.fill(); }, 0.5);
      c.fillStyle = '#d9962f'; disc(c, 0, n * 0.04, n * 0.42); c.fill();
      c.fillStyle = '#f2bd4b'; disc(c, 0, -n * 0.04, n * 0.36); c.fill();
      c.restore();
    },
    lollipop(c, n, skin, dark) {
      c.fillStyle = gradient(c, -n, 0, n, 0, [[0, '#e8d8c4'], [0.35, '#fffaf2'], [1, '#dcc8b0']]);
      roundRect(c, -n * 0.94, -n * 0.42, n * 1.88, n * 1.1, n * 0.3); c.fill();
      const r = n * 1.28, y = -n * 1.45, col = dark ? '#d9587a' : '#ee5c84';
      c.save(); c.translate(0, y);
      c.fillStyle = darker(col, 0.2); disc(c, 0, 0, r * 1.06); c.fill();
      c.fillStyle = '#fff6f0'; disc(c, 0, 0, r); c.fill();
      c.fillStyle = col;
      around(c, 6, () => { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.5, -r * 0.34, r * 0.3, -r * 0.954); c.arc(0, 0, r, -1.266, -0.75); c.quadraticCurveTo(r * 0.74, -r * 0.16, 0, 0); c.fill(); });
      const g = c.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.05, 0, 0, r * 1.05);
      g.addColorStop(0, 'rgba(255,255,255,.65)'); g.addColorStop(0.35, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(120,10,50,.22)');
      c.fillStyle = g; disc(c, 0, 0, r * 1.06); c.fill(); c.restore();
    },
    acorn(c, n, skin, dark) {
      // upside down, its cap pushed into the neck like a bung
      const a = dark ? '#b06c32' : '#c98142', b = dark ? '#69401f' : '#7d4d26';
      c.translate(0, -n * 0.3);
      const g = c.createRadialGradient(-n * 0.45, -n * 1.3, n * 0.1, 0, -n * 0.8, n * 1.7);
      g.addColorStop(0, lighter(a, 0.45)); g.addColorStop(0.35, a); g.addColorStop(1, b);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(-n * 1.06, -n * 0.2); c.bezierCurveTo(-n * 1.2, -n * 1.4, -n * 0.55, -n * 1.9, 0, -n * 2.25); c.bezierCurveTo(n * 0.55, -n * 1.9, n * 1.2, -n * 1.4, n * 1.06, -n * 0.2); c.closePath(); c.fill();
      c.fillStyle = gradient(c, -n, 0, n, 0, [[0, darker(b, 0.15)], [0.35, lighter(b, 0.22)], [1, darker(b, 0.2)]]);
      c.beginPath(); c.moveTo(-n * 1.24, -n * 0.38); c.quadraticCurveTo(0, -n * 0.02, n * 1.24, -n * 0.38); c.quadraticCurveTo(n * 1.2, n * 0.45, n * 0.85, n * 0.9); c.lineTo(-n * 0.85, n * 0.9); c.quadraticCurveTo(-n * 1.2, n * 0.45, -n * 1.24, -n * 0.38); c.fill();
      c.strokeStyle = alpha(darker(b, 0.45), 0.55); c.lineWidth = Math.max(0.5, n * 0.06);
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * n * 0.32 - n * 0.2, -n * 0.22 + Math.abs(k) * -n * 0.04); c.lineTo(k * n * 0.32 + n * 0.2, n * 0.3); c.moveTo(k * n * 0.32 + n * 0.2, -n * 0.22 + Math.abs(k) * -n * 0.04); c.lineTo(k * n * 0.32 - n * 0.2, n * 0.3); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.4)'; oval(c, -n * 0.48, -n * 1.15, n * 0.14, n * 0.42, 0.25); c.fill();
    },
    crystal(c, n, skin, dark) {
      const shard = (x, w, h, lean, a, b) => {
        c.save(); c.translate(x, n * 0.3); c.rotate(lean);
        c.fillStyle = gradient(c, 0, -h, 0, 0, [[0, '#ffffff'], [0.5, a], [1, b]]);
        c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * 1.1, -h * 0.66); c.lineTo(0, -h); c.lineTo(w * 1.1, -h * 0.6); c.lineTo(w, 0); c.closePath(); c.fill();
        c.fillStyle = alpha(b, 0.45); c.beginPath(); c.moveTo(w * 0.15, 0); c.lineTo(w * 0.2, -h * 0.55); c.lineTo(0, -h); c.lineTo(w * 1.1, -h * 0.6); c.lineTo(w, 0); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(60,110,140,.6)'; c.lineWidth = Math.max(0.6, n * 0.06); c.lineJoin = 'round';
        c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * 1.1, -h * 0.66); c.lineTo(0, -h); c.lineTo(w * 1.1, -h * 0.6); c.lineTo(w, 0); c.stroke();
        c.restore();
      };
      shard(-n * 0.42, n * 0.36, n * 1.8, -0.36, '#cfe8f4', '#8cc0d8');
      shard(n * 0.44, n * 0.34, n * 1.6, 0.4, '#c6e2f0', '#7fb6d0');
      shard(0, n * 0.48, n * 2.5, 0.03, '#e0f1f9', '#97c8de');
    },
    pebble(c, n, skin, dark) {
      const stone = (y, rx, ry, col) => {
        const g = c.createRadialGradient(-rx * 0.4, y - ry * 0.6, 0, 0, y, rx * 1.2);
        g.addColorStop(0, lighter(col, 0.42)); g.addColorStop(0.45, col); g.addColorStop(1, darker(col, 0.32));
        c.fillStyle = 'rgba(30,24,16,.28)'; oval(c, n * 0.05, y + ry * 0.5, rx * 0.8, ry * 0.75); c.fill();
        c.fillStyle = g; oval(c, 0, y, rx, ry); c.fill();
      };
      stone(-n * 0.22, n * 1.2, n * 0.56, dark ? '#77756c' : '#8f8d84');
      stone(-n * 1.06, n * 0.86, n * 0.44, dark ? '#a39a86' : '#c2b79f');
      stone(-n * 1.72, n * 0.54, n * 0.33, dark ? '#5f7a70' : '#7d998d');
    },
    orb(c, n, skin, dark, dpr) {
      c.fillStyle = gradient(c, -n, 0, n, 0, [[0, '#1a1438'], [0.35, '#5a4ab0'], [1, '#1a1438']]);
      roundRect(c, -n * 0.92, -n * 0.55, n * 1.84, n * 1.2, n * 0.25); c.fill();
      c.save(); c.translate(0, -n * 1.45);
      c.shadowColor = '#ff3d9a'; c.shadowBlur = n * 1.1 * dpr;
      const g = c.createRadialGradient(-n * 0.2, -n * 0.25, 0, 0, 0, n * 1.02);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffd0ea'); g.addColorStop(0.8, '#ff4aa6'); g.addColorStop(1, '#d61f86');
      c.fillStyle = g; disc(c, 0, 0, n * 1.0); c.fill(); c.fill();
      c.restore();
    },
  };

  // ---------- Shelves ----------
  // The same picture in a darker color: dyed, then cut back to its own outline.
  const dyed = new Map();
  function tinted(img, color) {
    if (!dyed.has(img)) {
      const el = document.createElement('canvas'), c = el.getContext('2d');
      el.width = el.naturalWidth = img.naturalWidth; el.height = el.naturalHeight = img.naturalHeight;
      c.drawImage(img, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = color; c.fillRect(0, 0, el.width, el.height);
      c.globalCompositeOperation = 'destination-in'; c.drawImage(img, 0, 0);
      dyed.set(img, el);
    }
    return dyed.get(img);
  }

  /* One shelf, right across the board. `y` is where bottles stand and `d` how deep it looks.
   * spots are the bottles' middles (Zen rakes its sand around them). */
  function shelf(c, look, dark, W, y, d, spots, bw, seed, dpr) {
    const skin = dark ? look.dark : look.light, [back, near, edgeTop, edgeLow, line] = skin.shelf;
    const rand = PourPuzzle.rng(seed * 977 + 5);
    const top = y - d * 0.5, lip = y + d * 0.42, face = d * 0.52, low = lip + face;
    const far = W + 40, at = -20;

    let board = artOf(look, 'shelf');
    if (board) {
      if (dark && look.darkShelf) board = tinted(board, look.darkShelf);
      const inset = Math.min(7, W * .018), width = W - 2 * inset, natural = width * board.naturalHeight / board.naturalWidth;
      // How tall to draw it, how much of it is above where the bottles stand, and where the wood ends.
      const [h, above, foot] = look.id === 'garden' ? [Math.min(natural * 1.42, d * 2.45), .34, .65]
        : look.id === 'winter' ? [clamp(natural * 1.25, d * 1.7, d * 2.5), .27, .64]
        : look.id === 'classic' ? [clamp(natural * 1.3, d * 1.1, d * 1.6), .32, 1]
        : look.id === 'neon' ? [clamp(natural * 1.25, d * 2.4, d * 3.6), .33, .56]
        : look.id === 'candy' ? [clamp(natural * 1.35, d * 1.35, d * 2.1), .30, .86]
        : look.id === 'zen' ? [clamp(natural * 1.45, d * 1.45, d * 2.1), .37, 1] : [clamp(natural * 1.3, d * 1.05, d * 1.5), .30, 1];
      const topY = y - h * above, woodBottom = topY + h * foot;
      c.save();
      c.translate(W / 2, woodBottom + d * .10);
      c.scale(width / 2, d * .60);
      const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, alphaOfCss(skin.shadow, .85));
      shadow.addColorStop(.7, alphaOfCss(skin.shadow, .36));
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = shadow; c.fillRect(-1, -1, 2, 2);
      c.restore();
      c.imageSmoothingQuality = 'high';
      const rings = artOf(look, 'rings');
      if (look.id !== 'garden' && look.id !== 'neon' && seed % 2 === 0) { c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(board, inset, topY, width, h); c.restore(); } // turned round, so the knots don't line up
      else c.drawImage(board, inset, topY, width, h);
      if (rings) {                                   // the sand is raked in circles around each bottle
        const back = topY + h * .03, front = topY + h * .50, side = width * .02;
        c.save();
        c.beginPath(); c.moveTo(inset + side * 1.1, back); c.lineTo(W - inset - side * 1.1, back); c.lineTo(W - inset - side * .35, front); c.lineTo(inset + side * .35, front); c.closePath(); c.clip();
        const rw = Math.min(bw * 1.62, spots.length > 1 ? (spots[1] - spots[0]) * 1.12 : 1e9), rh = (front - back) * 1.5;
        for (const x of spots) c.drawImage(rings, x - rw / 2, y - rh * .5, rw, rh);
        c.restore();
        const stones = artOf(look, 'stones');        // a pair of pebbles in each front corner, mirrored
        if (stones) for (const m of [1, -1]) {
          const w = Math.min(bw * .34, (spots[0] - inset - bw * .385) * .95), sh = w * stones.naturalHeight / stones.naturalWidth;
          c.save(); c.translate(m > 0 ? inset + side * .5 : W - inset - side * .5, front + h * .02); c.scale(m, 1);
          c.fillStyle = alphaOfCss(skin.shadow, .8); oval(c, w * .5, -sh * .06, w * .46, sh * .12); c.fill();
          c.drawImage(stones, 0, -sh, w, sh); c.restore();
        }
      }
      return;
    }

    // the shadow under it, on the wall
    if (!look.glow) {
      c.fillStyle = gradient(c, 0, low - 2, 0, low + d * 1.5, [[0, alphaOfCss(skin.shadow, dark ? 0.7 : 0.62)], [0.25, alphaOfCss(skin.shadow, 0.3)], [1, 'rgba(0,0,0,0)']]);
      c.fillRect(at, low - 2, far, d * 1.5 + 2);
    }
    // the top, seen a little from above, and the front edge
    c.fillStyle = gradient(c, 0, top, 0, lip, [[0, back], [1, near]]);
    c.fillRect(at, top, far, lip - top);
    c.fillStyle = gradient(c, 0, lip, 0, low, [[0, edgeTop], [1, edgeLow]]);
    c.fillRect(at, lip, far, face);
    // the light comes from the upper left
    const light = () => {
      c.fillStyle = gradient(c, 0, 0, W, 0, [[0, 'rgba(255,255,255,.12)'], [0.35, 'rgba(255,255,255,.06)'], [1, 'rgba(0,0,0,.1)']]);
      c.fillRect(at, top, far, low - top);
      c.fillStyle = `rgba(255,255,255,${dark ? 0.16 : 0.6})`; c.fillRect(at, lip - Math.max(0.8, d * 0.03), far, Math.max(1, d * 0.05));
    };
    SHELVES[look.shelfKind]({ c, W, y, d, top, lip, face, low, rand, skin, dark, line, spots, bw, at, far, light, dpr });
  }
  const alphaOfCss = (css, k) => { const [r, g, b, a] = css.match(/[\d.]+/g).map(Number); return `rgba(${r},${g},${b},${a * k})`; };

  const SHELVES = {
    satin({ c, W, top, lip, face, low, dark, line, spots, bw, at, far, light }) {
      // Cached with the shelf, not painted each frame. A soft horizon and
      // fine bevel suggest a satin ceramic plinth without adding visual noise.
      light();
      c.fillStyle = gradient(c, at, 0, W + 20, 0, [[0, alpha(line, 0.05)], [0.3, alpha(line, 0.45)], [0.7, alpha(line, 0.22)], [1, alpha(line, 0.05)]]);
      c.fillRect(at, lip, far, Math.max(1, face * 0.12));
      c.fillStyle = alpha(line, 0.30); c.fillRect(at, low - 1, far, 1);
      for (const x of spots) {
        c.save(); c.translate(x, lip - (lip - top) * 0.35); c.scale(1, 0.20);
        const r = bw * 0.58, g = c.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, dark ? 'rgba(166,225,222,.16)' : 'rgba(255,255,255,.42)');
        g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; disc(c, 0, 0, r); c.fill(); c.restore();
      }
    },
    linen({ c, W, lip, face, low, top, line, dark, light, at, far, d }) {
      c.strokeStyle = alpha(line, 0.16); c.lineWidth = 0.8;
      c.beginPath(); for (let x = -2; x < W + 4; x += 3.5) { c.moveTo(x, lip); c.lineTo(x, low); } for (let y = lip + 3; y < low; y += 3.5) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
      light();
      c.fillStyle = dark ? '#6d9488' : '#9cc3b8'; c.fillRect(at, lip + face * 0.4, far, Math.max(1.5, face * 0.17));
      c.fillStyle = dark ? '#b98a50' : '#e8b06e'; c.fillRect(at, lip + face * 0.66, far, Math.max(0.8, face * 0.06));
      c.fillStyle = alpha(line, 0.5); c.fillRect(at, low - 1, far, 1);
      c.fillStyle = gradient(c, 0, top, 0, top + d * 0.2, [[0, alpha(line, 0.3)], [1, alpha(line, 0)]]); c.fillRect(at, top, far, d * 0.2);
    },
    moss({ c, W, top, lip, face, low, d, rand, skin, dark, light }) {
      // planks of weathered wood under a cushion of moss
      c.strokeStyle = 'rgba(40,24,10,.22)'; c.lineWidth = 1;
      for (let k = 0; k < 5; k++) { const y = lip + face * (0.3 + rand() * 0.65); c.beginPath(); c.moveTo(rand() * W * 0.6, y); c.lineTo(W * (0.5 + rand() * 0.5), y + (rand() - 0.5) * 2); c.stroke(); }
      light();
      const greens = dark ? ['#3c5630', '#4a6a3a', '#587c44', '#2f4526'] : ['#7c9e55', '#8fb266', '#a3c57a', '#6b8c48'];
      const clump = (x, y, r, col) => { c.fillStyle = col; disc(c, x, y, r); c.fill(); c.fillStyle = `rgba(255,255,220,${dark ? 0.07 : 0.2})`; disc(c, x - r * 0.25, y - r * 0.35, r * 0.5); c.fill(); };
      for (let x = -4; x < W + 8; x += d * 0.13) clump(x, top + d * 0.05 + rand() * d * 0.08, d * (0.06 + rand() * 0.08), greens[Math.floor(rand() * 3)]);
      for (let x = -4; x < W + 8; x += d * 0.1) clump(x, lip + d * 0.02 + rand() * d * 0.1 + Math.sin(x * 0.045) * d * 0.05, d * (0.09 + rand() * 0.1), greens[Math.floor(rand() * 4)]);
      for (let k = 0; k < W * 0.5; k++) { c.strokeStyle = greens[k % 4]; c.lineWidth = 1; const x = rand() * W, y = top + rand() * (lip - top); c.globalAlpha = 0.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 2); c.stroke(); }
      c.globalAlpha = 1;
      for (let k = 0; k < 3; k++) {                  // trailing stems
        const x = W * (0.08 + 0.36 * k + rand() * 0.16), len = d * (0.5 + rand() * 0.35);
        c.strokeStyle = greens[3]; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, lip + d * 0.1); c.quadraticCurveTo(x + d * 0.14, lip + len * 0.6, x + d * 0.03, lip + len + d * 0.1); c.stroke();
        for (let j = 1; j < 5; j++) leaf(c, x + d * 0.07, lip + d * 0.1 + len * j / 5, d * 0.2, (j % 2 ? 1 : -1) * 1.9, greens[j % 3]);
      }
      for (let k = 0; k < 6; k++) {                  // tiny daisies
        c.save(); c.translate(W * ((k + 0.2 + rand() * 0.6) / 6), lip + d * (0.04 + rand() * 0.16)); const r = d * 0.1;
        c.fillStyle = k % 3 ? (dark ? '#e6e0d0' : '#fffdf4') : '#f2b3c2'; around(c, 7, () => { oval(c, 0, -r * 0.8, r * 0.34, r * 0.6); c.fill(); }); c.fillStyle = '#e9b23c'; disc(c, 0, 0, r * 0.45); c.fill(); c.restore();
      }
    },
    icing({ c, W, top, lip, face, low, d, rand, skin, dark, light, at, far }) {
      const ice = skin.shelf[1], deep = skin.shelf[0];
      // the biscuit underneath
      c.fillStyle = gradient(c, 0, lip, 0, low, dark ? [[0, '#6d4630'], [1, '#3f281b']] : [[0, '#dba468'], [1, '#b97b46']]); c.fillRect(at, lip, far, face);
      c.fillStyle = 'rgba(90,45,15,.25)'; for (let k = 0; k < W / 9; k++) { disc(c, rand() * W, lip + face * (0.5 + rand() * 0.45), 0.8 + rand()); c.fill(); }
      light();
      // icing running over the edge in drips
      c.beginPath(); c.moveTo(at, lip - d * 0.1);
      let x = at; const drips = [];
      while (x < W + 20) { const w = d * (0.42 + rand() * 0.5), h = face * (rand() > 0.45 ? 0.5 + rand() * 0.42 : 0.12 + rand() * 0.2); drips.push([x, w, h]); x += w; }
      const run = (dy) => { c.beginPath(); c.moveTo(at, lip - d * 0.14); for (const [px, w, h] of drips) { c.lineTo(px, lip + face * 0.1 + dy); c.bezierCurveTo(px + w * 0.3, lip + face * 0.1 + dy, px + w * 0.06, lip + h * 1.2 + dy, px + w * 0.5, lip + h * 1.2 + dy); c.bezierCurveTo(px + w * 0.94, lip + h * 1.2 + dy, px + w * 0.7, lip + face * 0.1 + dy, px + w, lip + face * 0.1 + dy); } c.lineTo(W + 40, lip - d * 0.14); c.closePath(); };
      run(d * 0.05); c.fillStyle = 'rgba(90,30,40,.25)'; c.fill();
      run(0); c.fillStyle = gradient(c, 0, lip - d * 0.14, 0, low, [[0, ice], [0.4, mix(ice, deep, 0.3)], [1, deep]]); c.fill();
      c.strokeStyle = `rgba(255,255,255,${dark ? 0.2 : 0.75})`; c.lineWidth = Math.max(1, d * 0.05); c.lineCap = 'round';
      c.beginPath(); for (const [px, w, h] of drips) if (h > face * 0.45) { c.moveTo(px + w * 0.37, lip + h * 0.55); c.lineTo(px + w * 0.39, lip + h * 0.88); } c.stroke();
      const cols = ['#e2496f', '#3aa6d0', '#f5c25e', '#7d5cc6', '#2fa27a'];
      for (let k = 0; k < W / 10; k++) { c.save(); c.translate(rand() * W, top + d * 0.08 + rand() * (lip - top) * 0.95); c.rotate(rand() * 3); c.globalAlpha = dark ? 0.7 : 0.85; c.fillStyle = cols[k % 5]; roundRect(c, -d * 0.075, -d * 0.022, d * 0.15, d * 0.044, d * 0.022); c.fill(); c.restore(); }
    },
    wood({ c, W, top, lip, face, low, d, rand, line, dark, light, at, far }) {
      c.lineCap = 'round';
      for (let k = 0; k < 16; k++) {                 // grain along the top and the edge
        const onEdge = k % 3 === 0, y = onEdge ? lip + face * (0.12 + rand() * 0.76) : top + (lip - top) * rand();
        c.strokeStyle = alpha(rand() > 0.5 ? darker(line, 0.4) : lighter(line, 0.3), dark ? 0.3 : 0.26); c.lineWidth = 0.7 + rand() * 1.2;
        const a = rand() * W * 0.8 - W * 0.1, b = a + W * (0.2 + rand() * 0.6), s = (rand() - 0.5) * 4;
        c.beginPath(); c.moveTo(a, y); c.bezierCurveTo(a + (b - a) / 3, y + s, a + (b - a) * 0.66, y - s, b, y + s * 0.4); c.stroke();
      }
      for (let k = 0; k < 2; k++) {                  // knots
        const x = W * (0.2 + 0.5 * k + rand() * 0.15), y = lip + face * (0.45 + rand() * 0.15);
        for (let r = 3; r > 0; r--) { c.strokeStyle = alpha(darker(line, 0.45), 0.4); c.lineWidth = 1; oval(c, x, y, d * 0.085 * r, d * 0.035 * r); c.stroke(); }
      }
      light();
      c.fillStyle = alpha(darker(line, 0.5), 0.5); c.fillRect(at, low - Math.max(1, face * 0.09), far, Math.max(1, face * 0.09));
      const seam = W * (0.3 + rand() * 0.4);
      c.strokeStyle = alpha(darker(line, 0.55), 0.6); c.lineWidth = 1.2; c.beginPath(); c.moveTo(seam + d * 0.12, top); c.lineTo(seam, lip); c.lineTo(seam, low); c.stroke();
    },
    ice({ c, W, top, lip, face, low, d, rand, dark, light, at, far }) {
      for (let k = 0; k < 14; k++) {                 // cracks and lights in the ice
        const x = rand() * W, w = d * (0.2 + rand() * 0.5); c.fillStyle = `rgba(255,255,255,${dark ? 0.1 : 0.3})`;
        c.beginPath(); c.moveTo(x, lip); c.lineTo(x + w, lip); c.lineTo(x + w * 0.5, low); c.lineTo(x - w * 0.4, low); c.fill();
      }
      light();
      for (let x = rand() * d; x < W; x += d * (0.3 + rand() * 0.9)) { // icicles
        const w = d * (0.06 + rand() * 0.06), h = d * (0.22 + rand() * 0.5);
        c.fillStyle = gradient(c, 0, low - 2, 0, low + h, dark ? [[0, '#5f8598'], [1, 'rgba(190,225,240,.5)']] : [[0, '#a3cadb'], [1, 'rgba(225,243,250,.85)']]);
        c.beginPath(); c.moveTo(x - w, low - 1); c.lineTo(x + w, low - 1); c.quadraticCurveTo(x + w * 0.35, low + h * 0.5, x, low + h); c.quadraticCurveTo(x - w * 0.35, low + h * 0.5, x - w, low - 1); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - w * 0.4, low); c.lineTo(x - w * 0.1, low + h * 0.6); c.stroke();
      }
      const snow = dark ? '#c9deea' : '#ffffff', low2 = dark ? '#8fb0c2' : '#d3e6f0';
      c.beginPath(); c.moveTo(at, lip - d * 0.16);   // snow settled along the edge
      for (let x = at; x < W + 20;) { const w = d * (0.35 + rand() * 0.5); c.quadraticCurveTo(x + w / 2, lip + d * (0.14 + rand() * 0.2), x + w, lip + d * 0.02); x += w; }
      c.lineTo(W + 40, lip - d * 0.16); c.closePath();
      c.fillStyle = gradient(c, 0, lip - d * 0.16, 0, lip + d * 0.22, [[0, snow], [0.5, snow], [1, low2]]); c.fill();
      c.fillStyle = '#ffffff'; for (let k = 0; k < W / 14; k++) { c.globalAlpha = rand() * 0.9; disc(c, rand() * W, top + rand() * (lip - top), 0.6 + rand() * 0.7); c.fill(); } c.globalAlpha = 1;
    },
    sand({ c, W, y, top, lip, face, low, d, rand, line, dark, spots, bw, light, at, far }) {
      c.save(); c.beginPath(); c.rect(at, top, far, lip - top); c.clip();
      c.lineWidth = Math.max(0.8, d * 0.035);
      const rake = (draw) => { for (const [dy, col] of [[0, alpha(darker(line, dark ? 0.5 : 0.22), 0.7)], [c.lineWidth, `rgba(255,255,255,${dark ? 0.12 : 0.55})`]]) { c.strokeStyle = col; draw(dy); } };
      rake((dy) => { c.beginPath(); for (let k = 0; k < 7; k++) { const ly = top + (lip - top) * (k + 0.4) / 7; c.moveTo(at, ly + dy); for (let x = 0; x <= W + 40; x += 40) c.quadraticCurveTo(x - 10, ly + dy + (k % 2 ? 1.2 : -1.2), x + 20, ly + dy); } c.stroke(); });
      for (const x of spots) {                       // smoothed, then raked in rings around each bottle
        c.fillStyle = gradient(c, 0, top, 0, lip, [[0, dark ? '#4f493b' : '#e6dac0'], [1, dark ? '#655d4c' : '#f2e8d2']]); oval(c, x, y, bw * 0.7, d * 0.62); c.fill();
        rake((dy) => { for (const r of [0.56, 0.64, 0.72]) { c.beginPath(); c.ellipse(x, y + dy, bw * r, d * r * 0.82, 0, 0, TAU); c.stroke(); } });
      }
      c.restore();
      light();
      for (let k = 0; k < W / 3; k++) { c.fillStyle = k % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.1)'; disc(c, rand() * W, lip + rand() * face, 0.5 + rand() * 0.9); c.fill(); }
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(at, low - 1.5, far, 1.5);
    },
    tube({ c, W, top, lip, face, low, d, dark, at, far, spots, bw, dpr }) {
      c.fillStyle = gradient(c, 0, top, 0, lip, [[0, 'rgba(120,220,255,.16)'], [1, 'rgba(255,80,190,.14)']]); c.fillRect(at, top, far, lip - top);
      c.fillStyle = 'rgba(190,225,255,.35)'; c.fillRect(at, top, far, 1);
      const color = gradient(c, 0, 0, W, 0, [[0, '#ff3d9a'], [0.5, '#a855f7'], [1, '#1fc8e3']]), y = lip + face * 0.46;
      c.save(); c.lineCap = 'round';
      for (const [glow, w] of [[d * 0.9, 0.2], [d * 0.4, 0.17]]) {
        for (const [x0, x1, col] of [[0, 0.34, '#ff3d9a'], [0.33, 0.67, '#a855f7'], [0.66, 1, '#1fc8e3']]) { // the glow follows the tube's color
          c.shadowColor = col; c.shadowBlur = glow * dpr; c.strokeStyle = color; c.lineWidth = face * w; c.beginPath(); c.moveTo(W * x0 - (x0 ? 0 : 12), y); c.lineTo(W * x1 + (x1 < 1 ? 0 : 12), y); c.stroke();
        }
      }
      c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = Math.max(1, face * 0.07); c.beginPath(); c.moveTo(-12, y); c.lineTo(W + 12, y); c.stroke();
      c.restore();
    },
  };

  // ---------- Theme picker miniature: two bottles on their shelf ----------
  function preview(canvas, look, dark, colors) {
    const c = canvas.getContext('2d'), k = canvas.width / 130, W = 130, H = canvas.height / k;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    const bw = 20, bh = 47, y = H - 11, K = kit({ look, dark, colors, bw, bh, dpr: k, symbols: false });
    const xs = [W * 0.27, W * 0.5, W * 0.73];
    shelf(c, look, dark, W, y, 11, xs, bw, 3, k);
    const L = (...list) => list.map((i, id) => ({ c: i, amt: 1, hidden: false, id }));
    [L(1, 0, 2), L(3, 3, 3, 3), L(5, 4)].forEach((layers, i) => {
      K.shadow(c, xs[i], y, 0, layers[0].c);
      K.still(c, xs[i], y - bh, layers, layers.length === CAP);
    });
  }

  return { kit, shelf, preview, picture, put, PIECES, alpha, lighter, darker, mix, load };
})();
