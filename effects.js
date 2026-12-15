/* Decoration in the air: drifting motes, splashes, and the celebration when a
 * level is sorted. Ambient effects off, or Reduce Motion, turns all of it off.
 *
 * TIERS sets how big each celebration is: calm for every level, perfect for one
 * with no help, streak for three or more perfect levels in a row.
 */
window.PourEffects = (() => {
  'use strict';
  const { PIECES, picture } = PourArt;
  const TAU = Math.PI * 2;
  const MAX = 190;               // most pieces in the air at once
  const MOTES = 14;
  const TIERS = {
    calm: { pieces: 34, waves: 1, glints: 0, rings: 1 },
    perfect: { pieces: 64, waves: 1, glints: 12, rings: 1 },
    streak: { pieces: 62, waves: 2, glints: 20, rings: 2 },
  };
  // How each theme's pieces move: gravity, speed, sideways flutter, seconds in the air, size.
  const MOTION = {
    flower: [150, 250, 26, 2.8, 9], leaf: [110, 240, 40, 3.1, 10], sprinkle: [230, 270, 10, 2.5, 8], maple: [105, 235, 44, 3.2, 11],
    snow: [48, 170, 26, 3.6, 8], petal: [62, 180, 40, 3.5, 9], star: [120, 270, 10, 2.4, 10],
  };

  return function effects(canvas) {
    const c = canvas.getContext('2d');
    const fx = { on: true, W: 0, H: 0 };
    let look = null, dark = false, dpr = 1, pieces = [], rings = [], motes = [], pics = new Map(), time = 0, ringColor = '#c0674f';

    const pic = (kind, color) => {
      const id = kind + color;
      if (!pics.has(id)) pics.set(id, picture(26, 26, 13, 13, dpr, (g) => { g.scale(11, 11); PIECES[kind](g, color); }));
      return pics.get(id);
    };
    const rand = (a, b) => a + Math.random() * (b - a);
    const any = (list) => list[Math.floor(Math.random() * list.length)];

    fx.resize = (w, h, ratio) => {
      fx.W = w; fx.H = h; dpr = Math.min(ratio, 2); pics = new Map();
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      motes = Array.from({ length: MOTES }, (_, i) => ({ x: Math.random() * w, y: Math.random() * h, s: rand(0.8, 1.6) * (i % 5 ? 1 : 1.5), v: rand(4, 11), p: Math.random() * TAU }));
    };
    fx.theme = (nextLook, isDark, ring) => { look = nextLook; dark = isDark; ringColor = ring; };
    fx.clear = () => { pieces = []; rings = []; };
    fx.busy = () => pieces.length > 0 || rings.length > 0;

    function add(p) { if (fx.on && pieces.length < MAX) pieces.push({ t: 0, delay: 0, spin: rand(-4, 4), turn: Math.random() * TAU, drag: 1.5, ...p }); }

    // Drops thrown up where a stream lands.
    fx.splash = (x, y, color, bw) => {
      add({ kind: 'dot', color, x: x + rand(-0.1, 0.1) * bw, y, vx: rand(-34, 34), vy: rand(-70, -30), g: 330, flutter: 0, life: 0.34, size: rand(0.02, 0.045) * bw, drag: 0.4 });
    };
    // A few theme pieces as a stopper goes in.
    fx.puff = (x, y, bw) => {
      const [g, speed, flutter] = MOTION[look.piece];
      for (let i = 0; i < 8; i++) {
        const a = rand(-Math.PI * 0.92, -Math.PI * 0.08);
        add({ kind: look.piece, color: look.pieces[i % look.pieces.length], x: x + Math.cos(a) * bw * 0.2, y, vx: Math.cos(a) * speed * rand(0.2, 0.42), vy: Math.sin(a) * speed * rand(0.22, 0.46), g: g * 0.8, flutter, life: rand(0.8, 1.3), size: rand(3.5, 6) });
      }
    };
    // spots: where the pieces rise from, [{ x, y, delay }].
    fx.celebrate = (tier, spots) => {
      const T = TIERS[tier], [g, speed, flutter, life, size] = MOTION[look.piece];
      if (!fx.on || !spots.length) return;
      for (let w = 0; w < T.waves; w++) for (let i = 0; i < T.pieces; i++) {
        const s = spots[i % spots.length], a = rand(-Math.PI * 0.86, -Math.PI * 0.14), v = speed * rand(0.55, 1.25);
        add({ kind: look.piece, color: any(look.pieces), x: s.x, y: s.y, vx: Math.cos(a) * v * 0.75, vy: Math.sin(a) * v * 1.25, g, flutter, delay: s.delay + w * 0.9 + rand(0, 0.18), life: life * rand(0.75, 1.15), size: size * rand(0.65, 1.2) });
      }
      for (let i = 0; i < T.glints; i++) add({ kind: 'glint', color: dark ? '#f3cf77' : '#e0a63a', x: rand(0.06, 0.94) * fx.W, y: rand(0.12, 0.7) * fx.H, vx: 0, vy: 0, g: 0, flutter: 0, delay: rand(0.3, 2), life: rand(0.6, 1), size: rand(7, 13), spin: 0.5, turn: 0, twinkle: true });
      for (let i = 0; i < T.rings; i++) rings.push({ t: -0.25 - i * 0.6 });
    };

    fx.draw = (dt, ambient) => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, fx.W, fx.H);
      if (!fx.on) { fx.clear(); return; }
      time += dt;
      if (ambient) {
        const rise = look.id === 'zen' || look.id === 'neon' ? -1 : 1, p = pic(look.mote, dark ? look.dark.motes : look.light.motes);
        for (const m of motes) {
          m.y += rise * m.v * dt; m.x += Math.sin(time * 0.6 + m.p) * 5 * dt;
          if (m.y > fx.H + 8) m.y = -8; else if (m.y < -8) m.y = fx.H + 8;
          c.globalAlpha = (0.3 + 0.3 * Math.sin(time * 0.9 + m.p) ** 2) * Math.min(1, m.y / 60, (fx.H - m.y) / 40) * (look.mote === 'spark' ? 1.5 : 1);
          if (c.globalAlpha < 0.01 || c.globalAlpha === 1) continue;
          const s = m.s * (look.mote === 'dot' ? 2.2 : look.mote === 'spark' ? 5.5 : look.mote === 'snow' ? 5 : 3.6);
          c.save(); c.translate(m.x, m.y); c.rotate(m.p + time * 0.2); c.drawImage(p.el, -s, -s, s * 2, s * 2); c.restore();
        }
      }
      c.globalAlpha = 1;
      rings = rings.filter((r) => {
        r.t += dt;
        const k = r.t / 1.7;
        if (k >= 1) return false;
        if (k > 0) {
          const e = 1 - (1 - k) ** 3;
          // a soft pool of light spreading over the shelves
          const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, PourArt.alpha(ringColor, 0)); g.addColorStop(0.6, PourArt.alpha(ringColor, 0.28)); g.addColorStop(1, PourArt.alpha(ringColor, 0));
          c.save(); c.globalAlpha = Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
          c.translate(fx.W / 2, fx.H * 0.55); c.scale(fx.W * (0.3 + 0.7 * e), fx.H * (0.14 + 0.42 * e));
          c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
        }
        return true;
      });
      pieces = pieces.filter((p) => {
        if (p.delay > 0) { p.delay -= dt; return true; }
        p.t += dt;
        if (p.t >= p.life || p.y > fx.H + 20) return false;
        const slow = Math.exp(-dt * p.drag);
        p.vx *= slow; p.vy = p.vy * slow + p.g * dt;
        p.x += (p.vx + Math.cos(p.turn + p.t * 2.6) * p.flutter) * dt; p.y += p.vy * dt;
        const k = p.t / p.life, s = p.twinkle ? p.size * Math.sin(Math.PI * k) ** 2 : p.size * Math.min(1, p.t / 0.14) * Math.min(1, (1 - k) * 3);
        c.globalAlpha = Math.min(1, (1 - k) * 2.5);
        c.save(); c.translate(p.x, p.y); c.rotate(p.turn + p.t * p.spin);
        // a piece tumbles: it narrows and widens as it turns in the air
        if (!p.twinkle && p.kind !== 'dot' && p.kind !== 'star' && p.kind !== 'snow') c.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p.turn + p.t * 3)));
        const r = s * 13 / 11;
        c.drawImage(pic(p.kind, p.color).el, -r, -r, r * 2, r * 2); c.restore();
        return true;
      });
      c.globalAlpha = 1;
    };
    return fx;
  };
})();
