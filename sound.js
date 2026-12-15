/* Pour's sounds, all made in the browser (no audio files needed). game.js calls
 * PourSound.select(), .pour(...) and so on; SAMPLES below swaps in recordings. */
window.PourSound = (() => {
  'use strict';
  // Built in the browser to sound like the real thing rather than a beep:
  // - liquid is a soft rushing stream plus many tiny random bubbles, each a
  //   quick rising "plip" (the way real bubbles sound), with the pitch of the
  //   filling bottle rising as it fills;
  // - glass is a few out-of-tune overtones that ring and fade like a tapped bottle;
  // - everything plays in a small room (a soft reverb).
  // To use recordings instead, add files to sounds/ and list them in SAMPLES,
  // e.g. { pour: 'sounds/pour.mp3', clink: 'sounds/clink.mp3', cork: 'sounds/cork.mp3' }.
  const SAMPLES = {};
  const audio = { ctx: null, muted: false, out: null, verb: null, white: null, brown: null, samples: {} };
  const lerp = (a, b, t) => a + (b - a) * t;

  function initAudio() {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const sr = ac.sampleRate;
      const noise = (brown) => {
        const buf = ac.createBuffer(1, sr * 2, sr);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < d.length; i++) {
          const w = Math.random() * 2 - 1;
          if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
        }
        return buf;
      };
      audio.white = noise(false);
      audio.brown = noise(true);
      // Master: a gentle compressor keeps overlapping sounds smooth.
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
      const master = ac.createGain(); master.gain.value = 0.9;
      master.connect(comp).connect(ac.destination);
      // Room: a short stereo reverb tail made from decaying noise.
      const len = Math.round(sr * 1.4);
      const ir = ac.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      const conv = ac.createConvolver(); conv.buffer = ir;
      const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4500;
      const wet = ac.createGain(); wet.gain.value = 0.28;
      conv.connect(tone).connect(wet).connect(master);
      audio.ctx = ac; audio.out = master; audio.verb = conv;
      for (const [name, url] of Object.entries(SAMPLES)) {
        fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((b) => b && ac.decodeAudioData(b)).then((buf) => { if (buf) audio.samples[name] = buf; })
          .catch(() => { /* fall back to the built-in sound */ });
      }
    } catch { /* no audio */ }
  }
  const live = () => audio.ctx && !audio.muted;
  // Send a node to the speakers, with some of it into the room.
  function send(node, wet = 0.5) {
    node.connect(audio.out);
    if (wet > 0) { const g = audio.ctx.createGain(); g.gain.value = wet; node.connect(g).connect(audio.verb); }
  }
  function playSample(name, vol = 1, rate = 1, when = 0) {
    const buf = audio.samples[name];
    if (!buf) return false;
    const s = audio.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = audio.ctx.createGain(); g.gain.value = vol;
    s.connect(g); send(g, 0.3);
    s.start(audio.ctx.currentTime + when);
    return true;
  }
  function noiseSource(brown, t, dur) {
    const s = audio.ctx.createBufferSource();
    s.buffer = brown ? audio.brown : audio.white;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
    return s;
  }

  // One small bubble: a sine that rises in pitch as it fades (how real bubbles ring).
  function bubble(t, freq, vol, decay) {
    const ac = audio.ctx;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * (1.4 + Math.random() * 0.5), t + decay * 2.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 3);
    o.connect(g); send(g, 0.45);
    o.start(t); o.stop(t + decay * 3 + 0.02);
  }

  function pourSound(dur, fromFill, toFill, delay) {
    if (!live()) return;
    if (playSample('pour', 0.8, 1, delay)) return;
    const ac = audio.ctx, t0 = ac.currentTime + delay, end = t0 + dur;
    const env = (g, peak) => {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.07);
      g.gain.setValueAtTime(peak, end - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.18);
    };
    // The stream: a low, soft rush.
    const rush = noiseSource(true, t0, dur + 0.25);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
    const rg = ac.createGain(); env(rg, 0.22);
    rush.connect(hp).connect(lp).connect(rg); send(rg, 0.25);
    // The bottle filling: a hollow tone that rises as the air inside gets shorter.
    const fizz = noiseSource(false, t0, dur + 0.25);
    const res = ac.createBiquadFilter(); res.type = 'bandpass'; res.Q.value = 9;
    const f0 = 320 + fromFill * 620, f1 = 320 + toFill * 620;
    res.frequency.setValueAtTime(f0, t0);
    res.frequency.exponentialRampToValueAtTime(f1, end);
    const fg = ac.createGain(); env(fg, 0.05);
    fizz.connect(res).connect(fg); send(fg, 0.35);
    // Splash: a little airy hiss on top.
    const hiss = noiseSource(false, t0, dur + 0.25);
    const hh = ac.createBiquadFilter(); hh.type = 'bandpass'; hh.frequency.value = 3200; hh.Q.value = 0.8;
    const hg = ac.createGain(); env(hg, 0.012);
    hiss.connect(hh).connect(hg); send(hg, 0.3);
    // Bubbles, scattered at random.
    const n = Math.round(dur * 46);
    for (let k = 0; k < n; k++) {
      const t = t0 + 0.04 + Math.random() * dur;
      const fill = lerp(fromFill, toFill, (t - t0) / dur);
      const f = (500 + Math.random() * 900) * (1 + fill * 0.6);
      bubble(t, f, 0.008 + Math.random() * 0.022, 0.012 + Math.random() * 0.025);
    }
  }

  // A tap on glass: a few overtones that don't line up, each fading at its own pace.
  function clink(freq, vol, when = 0) {
    if (!live()) return;
    if (playSample('clink', vol * 12, freq / 1800, when)) return;
    const ac = audio.ctx, t = ac.currentTime + when;
    [[1, 1, 0.9], [2.76, 0.45, 0.5], [5.4, 0.22, 0.28], [8.93, 0.1, 0.16]].forEach(([ratio, amp, decay]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = freq * ratio * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g); send(g, 0.55);
      o.start(t); o.stop(t + decay + 0.02);
    });
    // the tiny click of contact
    const c = noiseSource(false, t, 0.02);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000;
    const cg = ac.createGain();
    cg.gain.setValueAtTime(vol * 0.6, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    c.connect(hp).connect(cg); send(cg, 0.2);
  }
  // A soft knock of a bottle on the table: low and muffled.
  function knock(vol) {
    if (!live()) return;
    const ac = audio.ctx, t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); send(g, 0.15);
    o.start(t); o.stop(t + 0.14);
    const n = noiseSource(true, t, 0.06);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(vol * 1.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(lp).connect(ng); send(ng, 0.1);
  }
  // The cork going in: a short, hollow "thup".
  function corkPop(when = 0) {
    if (!live()) return;
    if (playSample('cork', 0.8, 1, when)) return;
    const ac = audio.ctx, t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g); send(g, 0.3);
    o.start(t); o.stop(t + 0.12);
    const n = noiseSource(false, t, 0.05);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.05, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    n.connect(bp).connect(ng); send(ng, 0.2);
  }
  // Gentle glass notes (a pentatonic scale, so any of them sound good together).
  const NOTES = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
  const SFX = {
    select: () => clink(1900 + Math.random() * 80, 0.03),
    deselect: () => clink(1500 + Math.random() * 60, 0.018),
    bump: () => knock(0.07),
    undo: () => { clink(1250, 0.02); clink(1050, 0.016, 0.07); },
    place: () => { knock(0.06); clink(1350, 0.022, 0.03); },
    done: (i) => { corkPop(); clink(NOTES[i % NOTES.length], 0.05, 0.12); },
    win: () => [0, 2, 3, 5].forEach((n, k) => clink(NOTES[n], 0.045, k * 0.16)),
  };

  return {
    ...SFX, pour: pourSound, start: initAudio,
    get muted() { return audio.muted; },
    set muted(m) { audio.muted = m; },
  };
})();
