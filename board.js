/* The board: where each bottle stands, how it moves, and drawing it all.
 *
 * Three canvases lie on top of each other: the shelves (drawn once), the bottles
 * (drawn only while something moves) and the effects in the air. The frame loop
 * sleeps whenever there is nothing to do, to spare the battery.
 *
 * game.js owns the rules. It changes the bottles first, then calls board.pour()
 * to show it; the callbacks in `on` say when the pour lands and when it's over.
 */
window.PourBoard = (() => {
  'use strict';
  const { CAP } = PourPuzzle;

  // ---------- Tuning ----------
  const WIDEST = 124;            // widest a bottle gets
  const SLIM = 3.6, STOUT = 2.3; // tallest and shortest a bottle gets, in widths
  const REACH = 0.28, BACK = 0.32; // seconds to move over, and to return
  const BELOW = 46;              // how far the canvases reach below the board, so the last shelf's shadow can fade out
  const pourTime = (k) => 0.24 + 0.13 * k;

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  return function board({ stage, canvases, keys, state, colorOf, isHidden, isDone, on }) {
    const [shelves, bottles, air] = canvases;
    const c = bottles.getContext('2d');
    const fx = PourEffects(air);
    const B = { slots: [], bw: 60, bh: 160, anims: [], fx, frames: 0 };
    const L = { W: 0, H: 0, over: 0, dpr: 1 }; // over: how far the canvases reach up, to the top of the card
    let sharpest = 3, slow = 0;  // pixels per point, lowered if a phone can't keep up
    const vis = [];              // per bottle: where it is and how it's moving
    const style = { look: null, dark: false, colors: [], symbols: false, effects: true, calm: false };
    let kit = null, running = false, last = 0, dirty = true, half = 0, clock = 0, marker = null;

    // ---------- Layout ----------
    // Tries each number of rows and keeps the one that gives the biggest bottles.
    // The number of rows is settled once per level: it only changes when a bottle is
    // added, the window changes size or the theme does. The walkthrough's card takes
    // room from the board too, and the bottles shouldn't move when it closes.
    let settled = { key: '', rows: 0 };
    function arrange(n, W, H) {
      const key = [state.mode, state.tier, state.level, state.day, n, window.innerWidth, window.innerHeight, style.look.id].join();
      const head = style.look.tall ? 1.55 : 1.2; // room for the shelf and a stopper, in bottle widths
      let best = null;
      for (let rows = 1; rows <= 4 && rows <= n; rows++) {
        if (key === settled.key && rows !== settled.rows) continue;
        const per = Math.ceil(n / rows), col = (W - 18) / Math.max(per, 2.9), each = H / rows;
        let bw = Math.min(col * 0.76, WIDEST), bh = Math.min(bw * SLIM, each - bw * head);
        if (bh < bw * STOUT) { bw = each / (STOUT + head); bh = bw * STOUT; }
        const size = bw ** 1.6 * bh;           // a wide bottle is easier to read and to tap than a tall one
        if (!best || size > best.size * 1.02) best = { size, rows, per, col, bw, bh, each };
      }
      settled = { key, rows: best.rows };
      return best;
    }

    B.layout = () => {
      const r = { width: stage.offsetWidth, height: stage.offsetHeight }, side = stage.offsetLeft, over = stage.offsetTop;
      if (!r.width || !r.height || !kitReady()) return;
      const dpr = Math.min(window.devicePixelRatio || 1, sharpest), n = Math.max(1, state.bottles.length);
      const moved = L.W !== r.width + side * 2 || L.H !== r.height || L.over !== over || L.dpr !== dpr;
      L.W = r.width + side * 2; L.H = r.height; L.over = over; L.dpr = dpr;
      const W = L.W, H = L.H;
      for (const el of canvases) Object.assign(el.style, { left: -side + 'px', top: -over + 'px', width: W + 'px', height: H + L.over + BELOW + 'px' });
      if (moved) {
        bottles.width = Math.round(W * dpr); bottles.height = Math.round((H + L.over + BELOW) * dpr);
        fx.resize(W, H + L.over + BELOW, dpr);
      }
      const A = arrange(n, W, H), d = clamp(A.bw * 0.46, 12, 44);
      const need = A.bh + A.bw * (style.look.tall ? 0.97 : 0.62) + d * 1.3, pitch = Math.min(A.each, need * 1.22);
      const top = L.over + (H - pitch * A.rows) * 0.5;
      const resized = A.bw !== B.bw || A.bh !== B.bh;
      B.bw = A.bw; B.bh = A.bh; B.depth = d;
      B.rows = []; B.slots = [];
      for (let row = 0, i = 0; row < A.rows; row++) {
        // earlier rows take the odd ones out, so an added bottle slips into the last row
        const count = Math.floor(n / A.rows) + (row < n % A.rows ? 1 : 0), y = top + (row + 1) * pitch - d * 1.25;
        const gap = Math.min((W - 18) / count, A.col * 1.16), spots = [];
        for (let k = 0; k < count; k++, i++) { const x = W / 2 + (k - (count - 1) / 2) * gap; spots.push(x); B.slots.push({ x, y, row }); }
        B.rows.push({ y, spots });
      }
      // What the menu shows above its title: just the shelves.
      const xs = B.slots.map((s) => s.x), x0 = Math.min(...xs) - A.bw * 1.05, y0 = B.rows[0].y - A.bh - A.bw * (style.look.tall ? 0.5 : 0.15);
      stage.dataset.focus = [x0 - side, y0 - over, Math.max(...xs) + A.bw * 1.05 - x0, B.rows[A.rows - 1].y + d * 1.5 - y0].map(Math.round).join(' ');
      while (vis.length < state.bottles.length) { const s = B.slots[vis.length]; vis.push({ x: s.x, y: s.y, lift: 0, lv: 0, shake: 0, cork: 0, veil: 0, drop: 0, slosh: 0, sv: 0, glint: 0, hop: 0, squash: 0 }); }
      vis.length = state.bottles.length;
      if (moved || resized) vis.forEach((v, i) => { v.x = B.slots[i].x; v.y = B.slots[i].y; });
      if (moved || resized || !kit) buildKit();
      drawShelves();
      placeKeys();
      if (moved) draw();   // resizing emptied the canvas: draw now, or the bottles would vanish for a frame
      B.wake(true);
    };
    const kitReady = () => !!style.look;

    function buildKit() {
      const { look, dark, colors, symbols } = style;
      kit = PourArt.kit({ look, dark, colors, bw: B.bw, bh: B.bh, dpr: L.dpr, symbols });
      B.kit = kit;
    }

    function drawShelves() {
      const dpr = Math.min(L.dpr, 2);
      shelves.width = Math.round(L.W * dpr); shelves.height = Math.round((L.H + L.over + BELOW) * dpr);
      const g = shelves.getContext('2d');
      g.scale(dpr, dpr);
      B.rows.forEach((r, i) => PourArt.shelf(g, style.look, style.dark, L.W, r.y, B.depth, r.spots, B.bw, i + 1, dpr));
    }

    // Invisible buttons over the bottles, for keyboards and screen readers.
    function placeKeys() {
      const side = stage.offsetLeft;
      while (keys.children.length > B.slots.length) keys.lastChild.remove();
      while (keys.children.length < B.slots.length) { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = keys.children.length; keys.append(b); }
      B.slots.forEach((s, i) => Object.assign(keys.children[i].style, {
        left: s.x - side - B.bw * 0.62 + 'px', top: s.y - L.over - B.bh * 1.08 + 'px', width: B.bw * 1.24 + 'px', height: B.bh * 1.12 + 'px',
      }));
    }

    B.setStyle = (next) => {
      Object.assign(style, next);
      fx.on = style.effects && !style.calm;
      fx.theme(style.look, style.dark, next.ring || '#c0674f');
      if (!L.W) { B.layout(); return; }
      B.layout();                          // some themes' stoppers need more room
      buildKit(); drawShelves(); fx.resize(L.W, L.H + L.over + BELOW, L.dpr);
      B.wake(true);
    };

    // A fresh set of bottles: nothing is moving.
    B.reset = () => {
      vis.length = 0; B.anims = []; marker = null; fx.clear();
      B.layout();
      state.bottles.forEach((b, i) => { vis[i].cork = isDone(b) ? 1.2 : 0; });
      B.wake(true);
    };
    // After an undo: stoppers follow the bottles, and the liquid stirs a little.
    B.sync = () => {
      vis.forEach((v, i) => { v.cork = isDone(state.bottles[i]) ? 1.2 : 0; v.sv += i % 2 ? 0.5 : -0.5; v.veil = 0; });
      B.wake(true);
    };
    B.added = () => { B.layout(); const v = vis[vis.length - 1]; if (!style.calm) v.drop = 1; B.wake(true); };
    B.mark = (m) => { marker = m; B.wake(true); };
    B.bump = (i) => { vis[i].shake = 1; vis[i].sv += 0.8; B.wake(); };
    B.stir = (i, v) => { if (vis[i]) vis[i].sv += v; B.wake(); };

    B.hit = (clientX, clientY) => {
      const r = bottles.getBoundingClientRect(), px = clientX - r.left, py = clientY - r.top;
      let best = -1, bestD = Infinity;
      B.slots.forEach((s, i) => {
        if (Math.abs(px - s.x) > Math.max(B.bw * 0.72, 24) || py > s.y + B.depth || py < s.y - B.bh * 1.2) return;
        const d = Math.abs(px - s.x);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    };
    // The middle of a bottle on the page (for tests).
    B.point = (i) => { const r = bottles.getBoundingClientRect(), s = B.slots[i]; return { x: r.left + s.x, y: r.top + s.y - B.bh / 2 }; };

    // ---------- Pouring ----------
    // { from, to, k, color, held: layers that stay in `from`, dstBase, uncovered: layer ids first seen when it lands }
    B.pour = (a) => {
      const s = B.slots[a.from], t = B.slots[a.to], W = L.W;
      let side = s.x === t.x ? (t.x < W / 2 ? 1 : -1) : Math.sign(s.x - t.x);
      const room = (m) => (m > 0 ? W - t.x : t.x);   // tip it towards the side it fits
      if (room(side) < B.bh * 0.9 && room(-side) > room(side)) side = -side;
      Object.assign(a, { side, t: 0, dur: pourTime(a.k), landed: false, lift0: vis[a.from].lift });
      vis[a.from].lift = vis[a.from].lv = 0;
      B.anims.push(a);
      B.wake(true);
      return a;
    };
    const touches = (a, i) => a.from === i || a.to === i;
    // Finishes pours at once: all of them, or only those using these bottles.
    B.finish = (...only) => {
      for (const a of B.anims.slice()) if (!only.length || only.some((i) => touches(a, i))) end(a);
    };
    B.pouring = (i) => B.anims.some((a) => touches(a, i));
    function land(a) {
      if (a.landed) return;
      a.landed = true;
      if (a.uncovered.length) vis[a.from].veil = 1;
      on.land(a);
    }
    function end(a) {
      land(a);
      B.anims.splice(B.anims.indexOf(a), 1);
      const v = vis[a.from];
      v.squash = style.calm ? 0 : 1; v.sv += a.side * 1.6;
      on.end(a);
    }
    B.cork = (i) => { if (style.calm) { vis[i].cork = 1.2; on.corked(i); } else vis[i].cork = 0.001; B.wake(); };

    const progress = (a) => clamp((a.t - REACH - 0.06) / (a.dur - 0.06), 0, 1);
    // Where a pouring bottle's mouth is, and its angle. The lip stays above the target while it tips.
    function tipped(a) {
      const s = B.slots[a.from], t = B.slots[a.to], { neck, bw, bh } = kit;
      const units = a.held + a.k;
      const at = (tip) => ({ x: t.x + a.side * (bw * 0.1 + neck * Math.cos(tip)), y: t.y - bh - bw * 0.42 - neck * Math.sin(tip), tip });
      const home = { x: s.x, y: s.y - bh - a.lift0 * bh * 0.12 };
      if (a.t < REACH) {
        const p = ease(a.t / REACH), to = at(kit.tiltFor(units));
        return { x: lerp(home.x, to.x, p), y: lerp(home.y, to.y, p) - Math.sin(Math.PI * p) * bw * 0.22, ang: -a.side * to.tip * p * p };
      }
      const p = ease(progress(a)), to = at(kit.tiltFor(units - a.k * p));
      if (a.t < REACH + a.dur) return { x: to.x, y: to.y, ang: -a.side * to.tip };
      const b = ease(clamp((a.t - REACH - a.dur) / BACK, 0, 1));
      return { x: lerp(to.x, s.x, b), y: lerp(to.y, s.y - bh, b) - Math.sin(Math.PI * b) * bw * 0.12, ang: -a.side * to.tip * (1 - b) ** 1.4 };
    }

    // The layers to draw in a bottle, bottom to top. Mid-pour, part of it is still on its way.
    function layersFor(i) {
      const layers = state.bottles[i].map((id) => ({ c: colorOf(id), amt: 1, hidden: isHidden(id), id }));
      const a = B.anims.find((x) => touches(x, i));
      if (!a || a.landed) return layers;
      for (const Ly of layers) if (a.uncovered.includes(Ly.id)) Ly.hidden = true;
      const p = ease(progress(a));
      if (a.from === i) layers.push({ c: a.color, amt: a.k * (1 - p), hidden: false, id: 3 });
      else { layers.length = a.dstBase; layers.push({ c: a.color, amt: a.k * p, hidden: false, id: 3 }); }
      return layers;
    }

    // ---------- Celebration ----------
    B.celebrate = (tier) => {
      if (style.calm) return;
      const full = vis.map((v, i) => i).filter((i) => state.bottles[i].length);
      const spots = full.map((i) => { const s = B.slots[i]; return { x: s.x, y: s.y - B.bh * 1.05, delay: 0.1 + s.row * 0.12 + (s.x / L.W) * 0.35 }; });
      full.forEach((i, k) => { vis[i].hop = -spots[k].delay; });
      fx.celebrate(tier, spots);
      B.wake(true);
    };

    // ---------- Frames ----------
    function step(dt) {
      clock += dt;
      let busy = B.anims.length > 0 || !!marker;
      for (let i = 0; i < vis.length; i++) {
        const v = vis[i], s = B.slots[i];
        // a spring lifts the picked-up bottle and sets it down again
        const goal = state.sel === i ? 1 : 0;
        if (style.calm) { if (v.lift !== goal) busy = true; v.lift = goal; v.lv = 0; } // no movement, but it still has to be drawn
        else { v.lv += ((goal - v.lift) * 420 - v.lv * 27) * dt; v.lift += v.lv * dt; }
        const move = Math.min(1, dt * 11);
        v.x += (s.x - v.x) * move; v.y += (s.y - v.y) * move;
        if (Math.abs(s.x - v.x) < 0.2) v.x = s.x;
        if (Math.abs(s.y - v.y) < 0.2) v.y = s.y;
        v.shake = Math.max(0, v.shake - dt * 2.6);
        v.veil = Math.max(0, v.veil - dt * 2.4);
        v.drop = Math.max(0, v.drop - dt * 2.8);
        v.glint = Math.max(0, v.glint - dt * 1.5);
        v.squash = Math.max(0, v.squash - dt * 3.4);
        if (v.hop !== 0) { v.hop += dt; if (v.hop > 0.62) v.hop = 0; }
        if (v.cork > 0 && v.cork < 1.2) {
          const before = v.cork;
          v.cork = Math.min(1.2, v.cork + dt * 2.1);
          if (before < 0.5 && v.cork >= 0.5) { v.glint = 1; v.squash = 1; v.sv += 0.6; fx.puff(s.x, s.y - B.bh * 1.08, B.bw); on.corked(i); }
        }
        // liquid swings like a pendulum and settles
        if (style.calm) v.slosh = v.sv = 0;
        else {
          v.sv = clamp(v.sv + (-v.slosh * 260 - v.sv * 5.2) * dt, -2.6, 2.6); v.slosh += v.sv * dt;
          if (Math.abs(v.slosh) < 0.002 && Math.abs(v.sv) < 0.03) v.slosh = v.sv = 0;
        }
        if (Math.abs(goal - v.lift) < 0.002 && Math.abs(v.lv) < 0.02) { v.lift = goal; v.lv = 0; }
        if (v.shake || v.veil || v.drop || v.glint || v.squash || v.hop || v.slosh || v.sv || (v.cork > 0 && v.cork < 1.2) || v.lift !== goal || v.x !== s.x || v.y !== s.y) busy = true;
      }
      for (const a of B.anims.slice()) {
        const was = a.t;
        a.t += dt;
        const p = progress(a), drops = Math.floor(a.t * 34) - Math.floor(was * 34);
        if (p > 0.04 && p < 0.96) {
          vis[a.to].sv += Math.sin(clock * 21) * 9 * dt;
          const t = B.slots[a.to], y = t.y - kit.base - (a.dstBase + a.k * ease(p)) * kit.unit;
          for (let k = 0; k < drops; k++) fx.splash(t.x, y, PourArt.lighter(style.colors[a.color], 0.25), B.bw);
        }
        if (a.t >= REACH + a.dur) land(a);
        if (a.t >= REACH + a.dur + BACK) end(a);
      }
      return busy;
    }

    function drawOne(i) {
      const v = vis[i], layers = layersFor(i), { bw, bh } = B;
      const a = B.anims.find((x) => touches(x, i));
      const pour = a && a.to === i && !a.landed ? a : null;
      if (a && a.from === i) {
        const P = tipped(a);
        kit.bottle(c, P.x, P.y, P.ang, layers, { slosh: v.slosh, veil: v.veil });
        return;
      }
      const x = v.x + (v.shake > 0 ? Math.sin(v.shake * 24) * v.shake * bw * 0.09 : 0);
      const hop = v.hop > 0 ? Math.sin(Math.PI * Math.min(1, v.hop / 0.42)) : 0, land = v.hop > 0.42 ? Math.sin(Math.PI * (v.hop - 0.42) / 0.2) : 0;
      const up = v.lift * bh * 0.12 + hop * bw * 0.26 + v.drop ** 2 * bh * 0.5;
      const squash = Math.sin(v.squash * Math.PI * 2) * v.squash * 0.02 + land * 0.022;
      const y = v.y - bh - up, stopped = v.cork >= 1.2;
      const active = pour || v.veil > 0 || v.glint > 0 || (v.cork > 0 && !stopped) || Math.abs(v.slosh) > 0.003 || squash || v.drop;
      if (!active) { kit.still(c, x, y, layers, stopped); return; }
      if (v.drop) c.globalAlpha = 1 - v.drop;
      let inside;
      if (pour) {
        const tt = a.t - REACH, t = B.slots[i], fill = a.dstBase + a.k * ease(progress(a)), P = tipped(a);
        const surf = -kit.base - fill * kit.unit, to = clamp(tt / 0.1, 0, 1), from = clamp((tt - a.dur + 0.07) / 0.1, 0, 1);
        const lipX = P.x - a.side * kit.neck * Math.cos(P.ang) - t.x, lipY = P.y + kit.neck * Math.abs(Math.sin(P.ang)) - t.y;
        if (tt > 0) inside = (g) => { if (to >= 1) kit.ripples(g, a.color, 0, surf, clock, 1 - from); kit.stream(g, a.color, lipX, lipY, 0, surf, from, to, clock); };
      }
      kit.bottle(c, x, y, 0, layers, { slosh: v.slosh, stopper: v.cork, veil: v.veil, glint: v.glint, inside, sx: 1 + squash, sy: 1 - squash });
      c.globalAlpha = 1;
    }

    function drawMarker(i, label) {
      const s = B.slots[i], v = vis[i], bob = style.calm ? 0 : Math.sin(clock * 4.4) * 3;
      const size = clamp(B.bw * 0.2, 12, 15), y = Math.max(size * 2 + 6, s.y - B.bh * 1.02 - v.lift * B.bh * 0.12 - B.bw * 0.16) + bob;
      if (style.look.opticalGlass) label = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
      c.font = style.look.opticalGlass ? `600 ${size}px "Cozy Manrope", system-ui, sans-serif` : `700 ${size}px "Cormorant Garamond", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = c.measureText(label).width + size * 1.5, h = size * 1.75, r = h / 2, x = s.x;
      c.save();
      c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8 * L.dpr; c.shadowOffsetY = 2 * L.dpr;
      c.fillStyle = style.ink; c.beginPath();
      c.arc(x - w / 2 + r, y - h / 2 - 7, r, Math.PI / 2, Math.PI * 1.5); c.arc(x + w / 2 - r, y - h / 2 - 7, r, -Math.PI / 2, Math.PI / 2);
      c.lineTo(x + 7, y - 7); c.lineTo(x, y + 1); c.lineTo(x - 7, y - 7); c.closePath(); c.fill();
      c.restore();
      c.fillStyle = style.paper; c.fillText(label, x, y - h / 2 - 6);
    }
    // A soft ring of light on the shelf, around a marked bottle.
    function drawRing(i) {
      const s = B.slots[i], k = style.calm ? 0.7 : 0.55 + 0.35 * Math.sin(clock * 4.4);
      c.strokeStyle = PourArt.alpha(style.look.glow ? '#ffd257' : '#eba65d', k); c.lineWidth = Math.max(2, B.bw * 0.05);
      c.beginPath(); c.ellipse(s.x, s.y, B.bw * 0.62, B.depth * 0.42, 0, 0, Math.PI * 2); c.stroke();
    }

    // Soft light behind the picked-up bottle, so it stands out by more than its height.
    function drawHeld(i) {
      const v = vis[i], k = clamp(v.lift, 0, 1), { bw, bh } = B;
      if (k < 0.02) return;
      const tint = style.dark ? style.look.dark.lip[1] : '#fffae2', most = style.dark ? 0.5 : 0.98;
      c.save(); c.translate(v.x, v.y - bh * 0.5 - v.lift * bh * 0.12); c.scale(bw * 0.98, bh * 0.72);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, a] of [[0, 0.45], [0.5, 0.75], [0.68, 0.7], [0.86, 0.2], [1, 0]]) g.addColorStop(at, PourArt.alpha(tint, +(a * most * k).toFixed(3)));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    function draw() {
      B.frames++;
      c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
      c.clearRect(0, 0, L.W, L.H + L.over + BELOW);
      state.bottles.forEach((b, i) => {
        const v = vis[i], a = B.anims.find((x) => x.from === i);
        if (a && a.t > REACH * 0.4 && a.t < REACH + a.dur + BACK * 0.6) return;  // it's in the air
        const low = layersFor(i)[0], lit = low && !low.hidden && low.amt > 0.2 ? low : null;
        kit.shadow(c, v.x, v.y, clamp(v.lift + (v.hop > 0 ? 0.6 : 0) + (a ? 0.8 : 0), 0, 1.4), lit ? lit.c : undefined, L.W);
      });
      if (marker) [marker.from, marker.to].forEach((i) => { if (i >= 0) drawRing(i); });
      const moving = new Set(B.anims.map((a) => a.from)), getting = new Set(B.anims.map((a) => a.to));
      state.bottles.forEach((_, i) => { if (!moving.has(i) && !getting.has(i) && state.sel !== i) drawOne(i); });
      if (state.sel >= 0 && !moving.has(state.sel) && !getting.has(state.sel)) { drawHeld(state.sel); drawOne(state.sel); }
      getting.forEach(drawOne);
      moving.forEach(drawOne);             // pouring bottles go on top
      if (marker) { if (marker.from >= 0) drawMarker(marker.from, marker.labels[0]); if (marker.to >= 0) drawMarker(marker.to, marker.labels[1]); }
    }

    function frame(now) {
      const gap = now - last, dt = Math.min(0.04, Math.max(0, gap / 1000)); last = now;
      // Pours that keep stuttering: draw a little less sharply instead.
      if (B.anims.length) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 2);
      else if (slow > 24 && L.dpr > 1.5) { slow = 0; sharpest = Math.max(1.5, L.dpr - 0.75); B.layout(); }
      const busy = step(dt);
      if (busy || dirty) { draw(); dirty = busy; }
      const ambient = fx.on && !state.paused, lively = fx.busy();
      half += dt;
      if (!lively && !ambient) half = 0;
      else if (lively || half > 0.03) { fx.draw(Math.min(half, 0.05), ambient); half = 0; } // motes alone only need 30 frames a second
      if (busy || dirty || lively || (ambient && !document.hidden)) requestAnimationFrame(frame);
      else { running = false; if (!ambient) fx.draw(0, false); }
    }
    // Something changed: draw at least one more frame.
    B.wake = (redraw) => {
      if (redraw) dirty = true;
      if (running || !kit) return;
      running = true; last = performance.now();
      requestAnimationFrame(frame);
    };
    B.running = () => running;
    return B;
  };
})();
