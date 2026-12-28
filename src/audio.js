// 聲音層：全部用 WebAudio 即時合成，沒有任何音檔。旋律為本作原創。
// 音色：氣音笛、撥弦、薄的弦樂鋪底；140Hz 以下切掉，保持清亮。

import { createScore, renderTrack } from './score.js';

const N = { C: 0, 'C#': 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11 };
const hz = (s) => { const m = /^([A-G][#b]?)(\d)$/.exec(s); return 440 * 2 ** ((N[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };

// 官方節奏：15 秒長鳴、兩聲 5 秒短鳴、每聲間隔 5 秒、共 3 次。遊戲依同比例縮成 0.4 倍。
const S = 0.4;
const ALARM = [];
for (let r = 0; r < 3; r++) ALARM.push([r * 35 * S, 15 * S], [(r * 35 + 20) * S, 5 * S], [(r * 35 + 30) * S, 5 * S]);
// 上面每輪長度 = 15+5+5+5+5 = 35 秒，輪與輪之間再補一個間隔
ALARM.forEach((a, i) => { a[0] += Math.floor(i / 3) * 5 * S; });
export const SIREN_SECONDS = { alarm: ALARM.at(-1)[0] + ALARM.at(-1)[1], clear: 12 };

const SCORE_LEVEL = 0.42;

// 一組樂器，接在任何 BaseAudioContext 上（離線算圖檢查時共用）
function makeRig(ctx) {
  const out = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2;
  out.connect(limit); limit.connect(ctx.destination);
  const music = ctx.createGain(), fx = ctx.createGain(), siren = ctx.createGain(), score = ctx.createGain();
  // 配樂自帶殘響與高通。先固定降一點再進總輸出：後面的限幅器會自動補增益，不降會搶對白
  const scoreTrim = ctx.createGain(); scoreTrim.gain.value = SCORE_LEVEL;
  score.connect(scoreTrim); scoreTrim.connect(out);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 140;
  music.connect(hp); hp.connect(out); fx.connect(out); siren.connect(out);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // 空間殘響：亮、短，不糊
  const n = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
  }
  const verb = ctx.createConvolver(), wet = ctx.createGain(), vhp = ctx.createBiquadFilter();
  verb.buffer = ir; wet.gain.value = 0.34; vhp.type = 'highpass'; vhp.frequency.value = 380;
  verb.connect(vhp); vhp.connect(wet); wet.connect(out);
  const send = ctx.createGain();
  send.gain.value = 0.8;
  hp.connect(send); send.connect(verb);
  const fxSend = ctx.createGain();
  fxSend.gain.value = 0.25;
  fx.connect(fxSend); fxSend.connect(verb);

  function env(t, a, d, v, to) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(to);
    return g;
  }
  function osc(type, f, t, end, to) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    o.connect(to); o.start(t); o.stop(end);
    return o;
  }
  function hiss(t, dur, freq, q, v, to = fx, a = 0.005) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
    s.buffer = noise; s.loop = true;
    b.type = 'bandpass'; b.frequency.setValueAtTime(freq, t); b.Q.value = q;
    s.connect(b); b.connect(env(t, a, dur, v, to));
    s.start(t, (t * 0.37) % 0.9); s.stop(t + a + dur + 0.02);
    return b;
  }
  const play = {
    lead({ f, d, v }, t, to) {
      const g = ctx.createGain(), hold = Math.max(0.12, d * 0.86);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.07);
      g.gain.linearRampToValueAtTime(v * 0.78, t + Math.max(0.1, hold * 0.6));
      g.gain.linearRampToValueAtTime(0, t + hold + 0.22);
      g.connect(to);
      const end = t + hold + 0.24;
      const o = osc('sine', f, t, end, g);
      const h = ctx.createGain(); h.gain.value = 0.16; h.connect(g);
      const o2 = osc('triangle', f * 2, t, end, h);
      // 抖音直接寫進音高曲線。不把震盪器接到 AudioParam：WebKit 回收那種接線時整個分頁會當掉
      const vd = end - t - 0.06, n = Math.max(8, Math.ceil(vd * 60)), sway = (base) => Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * vd; return base * (1 + 0.005 * Math.min(1, x / 0.45) * Math.sin(2 * Math.PI * 4.8 * x)); });
      o.frequency.setValueCurveAtTime(sway(f), t + 0.03, vd); o2.frequency.setValueCurveAtTime(sway(f * 2), t + 0.03, vd);
      hiss(t, Math.min(0.25, hold), f * 2, 5, v * 0.22, to, 0.03);
    },
    pluck({ f, v }, t, to) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.6;
      lp.frequency.setValueAtTime(Math.min(6000, f * 7), t);
      lp.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.28);
      lp.connect(env(t, 0.004, 0.55, v, to));
      osc('sawtooth', f, t, t + 0.6, lp);
    },
    pad({ fs, d, v }, t, to) {
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 2600;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.8);
      g.gain.setValueAtTime(v, t + Math.max(0.8, d - 0.1));
      g.gain.linearRampToValueAtTime(0, t + d + 0.9);
      lp.connect(g); g.connect(to);
      for (const f of fs.slice(1)) for (const k of [0.9975, 1.0025]) osc('triangle', f * k * (f < 260 ? 2 : 1), t, t + d + 0.95, lp);
    },
  };
  const tone = (t, f, d, v, type = 'sine', a = 0.008) => osc(type, f, t, t + a + d + 0.02, env(t, a, d, v, fx));

  const SFX = {
    tap(t) { hiss(t, 0.05, 2600, 1.2, 0.4); tone(t, 620, 0.06, 0.13, 'triangle'); },
    talk(t) { tone(t, 540, 0.07, 0.13, 'triangle'); hiss(t, 0.03, 3200, 1, 0.09); },
    door(t) {
      hiss(t, 0.2, 700, 0.9, 0.3, fx, 0.05).frequency.linearRampToValueAtTime(1700, t + 0.24);
      tone(t + 0.27, 210, 0.13, 0.26, 'triangle', 0.004); hiss(t + 0.27, 0.06, 900, 1, 0.24);
    },
    pick(t) { hiss(t, 0.07, 3400, 0.9, 0.14); tone(t + 0.03, hz('D5'), 0.14, 0.13, 'triangle'); tone(t + 0.12, hz('A5'), 0.26, 0.14, 'triangle'); },
    note(t) { [0, 0.07, 0.17].forEach((d, i) => hiss(t + d, 0.09, 2400 + i * 900, 0.8, 0.17, fx, 0.02)); tone(t + 0.24, hz('E5'), 0.3, 0.09); },
    radio(t) {
      const b = hiss(t, 1.15, 1400, 1.6, 0.26, fx, 0.06);
      b.frequency.linearRampToValueAtTime(3000, t + 0.35); b.frequency.linearRampToValueAtTime(1100, t + 0.75);
      const o = tone(t + 0.12, 900, 0.5, 0.045, 'sine', 0.08);
      o.frequency.linearRampToValueAtTime(1700, t + 0.32); o.frequency.linearRampToValueAtTime(760, t + 0.62);
    },
    good(t) { ['G4', 'B4', 'D5', 'G5'].forEach((n, i) => { tone(t + i * 0.095, hz(n), i === 3 ? 0.7 : 0.3, 0.13, 'triangle', 0.012); }); },
    low(t) { tone(t, hz('E4'), 0.3, 0.16, 'triangle', 0.02); tone(t + 0.2, hz('C4'), 0.5, 0.15, 'triangle', 0.02); },
    beep(t, { pitch = 0 } = {}) { const k = 2 ** (pitch / 12); tone(t, 1175 * k, 0.07, 0.17, 'sine', 0.004); tone(t, 2350 * k, 0.04, 0.025, 'sine', 0.003); },
    click(t) { hiss(t, 0.025, 3800, 0.8, 0.5, fx, 0.002); tone(t, 240, 0.04, 0.16, 'triangle', 0.002); hiss(t + 0.085, 0.04, 2300, 0.9, 0.38, fx, 0.002); tone(t + 0.085, 180, 0.05, 0.14, 'triangle', 0.002); },
    knock(t) { [0, 0.2, 0.4].forEach((d, i) => { const v = [1, .85, 1.1][i]; tone(t + d, 262, 0.09, 0.34 * v, 'triangle', 0.002).frequency.exponentialRampToValueAtTime(190, t + d + 0.09); hiss(t + d, 0.035, 900, 1.2, 0.5 * v, fx, 0.002); }); },
    // 遠處的車隊：三秒內靠近又走遠，沒有引擎怒吼
    engine(t) {
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.075, t + 1.3); g.gain.linearRampToValueAtTime(0, t + 3);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, t); lp.frequency.linearRampToValueAtTime(620, t + 1.3); lp.frequency.linearRampToValueAtTime(260, t + 3); lp.connect(g); g.connect(fx);
      for (const f of [92, 123.500, 185]) { const o = osc('sawtooth', f, t, t + 3.05, lp); o.frequency.linearRampToValueAtTime(f * 1.06, t + 1.3); o.frequency.linearRampToValueAtTime(f * .92, t + 3); }
      for (let i = 0; i < 26; i++) hiss(t + .15 + i * .1, 0.05, 420 + (i % 3) * 90, 1.4, 0.055 * Math.sin(Math.PI * (i + 1) / 27), fx, 0.02);
    },
    horn(t) { for (const [f, v] of [[392, .13], [494, .10], [784, .03]]) { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.setValueAtTime(v, t + .26); g.gain.linearRampToValueAtTime(0, t + .38); g.connect(fx); osc('triangle', f, t, t + .4, g); } },
    // 一隻比一隻高：pitch 是半音數
    frog(t, { pitch = 0 } = {}) {
      const f = hz('G4') * 2 ** (pitch / 12); tone(t, f * .72, 0.07, 0.10, 'sine', 0.005).frequency.exponentialRampToValueAtTime(f, t + 0.07);
      tone(t + 0.07, f, 0.42, 0.17, 'triangle', 0.006); tone(t + 0.07, f * 2, 0.22, 0.05, 'sine', 0.006); hiss(t + 0.02, 0.05, 1900, 1, 0.12);
    },
    // 呼——嚕，尾巴一個小小的哨音
    snore(t) {
      for (let i = 0; i < 9; i++) { hiss(t + i * .085, 0.05, 330 + i * 34, 2.2, 0.16 + i * .025, fx, 0.018); tone(t + i * .085, 150 + i * 7, 0.05, 0.07, 'triangle', 0.015); }
      const o = tone(t + 1.02, 880, 0.55, 0.045, 'sine', 0.12); o.frequency.linearRampToValueAtTime(1320, t + 1.2); o.frequency.exponentialRampToValueAtTime(620, t + 1.68); hiss(t + 1.0, 0.55, 1500, .8, 0.07, fx, 0.15);
    },
    bump(t) { tone(t, 200, 0.12, 0.34, 'triangle', 0.003).frequency.exponentialRampToValueAtTime(130, t + 0.12); hiss(t, 0.04, 700, 1, 0.42, fx, 0.002); tone(t + 0.1, 620, 0.06, 0.05, 'triangle', 0.003); },
    coo(t) { for (const [d, l, f] of [[0, .14, 470], [.2, .34, 560], [.62, .2, 480]]) for (let i = 0; i * .034 < l; i++) { const o = tone(t + d + i * .034, f + 30 * Math.sin(i / 3), 0.034, 0.13, 'sine', 0.010); if (!i) o.frequency.linearRampToValueAtTime(f * 1.05, t + d + .04); } },
  };

  // 一聲長鳴：緩緩升起、平穩、緩緩落下；柔化高頻
  function wail(t, d, to) {
    const lp = ctx.createBiquadFilter(), g = ctx.createGain(), up = Math.min(0.9, d * 0.3);
    lp.type = 'lowpass'; lp.frequency.value = 1300;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13, t + up);
    g.gain.setValueAtTime(0.13, t + d - 0.35);
    g.gain.linearRampToValueAtTime(0, t + d);
    lp.connect(g); g.connect(to);
    for (const [type, k, v] of [['sine', 1, 0.8], ['triangle', 1.004, 0.5], ['sine', 1.5, 0.16]]) {
      const m = ctx.createGain(); m.gain.value = v; m.connect(lp);
      const o = osc(type, 290 * k, t, t + d + 0.02, m);
      o.frequency.exponentialRampToValueAtTime(430 * k, t + up);
      o.frequency.setValueAtTime(430 * k, t + d - 0.35);
      o.frequency.exponentialRampToValueAtTime(350 * k, t + d);
    }
  }
  return {
    ctx, out, music, siren, score, play, SFX, wail,
    wails(kind, t, to) { (kind === 'alarm' ? ALARM : [[0, SIREN_SECONDS.clear]]).forEach(([a, d]) => wail(t + a, d, to)); },
  };
}

const AC = () => globalThis.AudioContext || globalThis.webkitAudioContext;

export function createAudio() {
  let rig = null, score = null, muted = false, song = null, sirenOn = null, loop = 0, dead = false;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const now = () => rig.ctx.currentTime;

  function boot() {
    if (rig || dead) return rig;
    try { const C = AC(); if (!C) throw 0; rig = makeRig(new C()); score = createScore(rig.ctx, rig.score); score.preload(['title', 'town', 'home', 'quiet']); rig.out.gain.value = muted ? 0 : 1; } catch { dead = true; rig = null; }
    return rig;
  }
  function ramp(p, v, s) { const t = now(); p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + s); }

  const startSong = () => score && score.play(song);
  // Safari 偶爾會說「正在播」時鐘卻停著，整場沒有聲音，再點也沒用。過一下看時鐘有沒有走，沒走就暫停再接
  let nurse = 0;
  function checkClock(left = 4) {
    if (nurse) return;
    const c = rig.ctx, t = c.currentTime;
    nurse = setTimeout(() => {
      nurse = 0;
      if (document.hidden || !left || c.state === 'running' && c.currentTime > t) return;
      const again = () => checkClock(left - 1);   // 接不回來（裝置正忙）也再試幾次；都不行就等下一次觸碰
      quiet(() => (c.state === 'running' ? c.suspend() : Promise.resolve()).then(() => (document.hidden ? null : c.resume())).then(again, again));
    }, 700);
  }

  const api = {
    get muted() { return muted; },
    // 目前放到哪一首、總音量剩幾成（警報時會壓低）：給自動測試看
    get tune() { return score ? { ...score.state, level: rig.score.gain.value, ctx: rig.ctx.state } : null; },
    // 在使用者手勢裡呼叫；可重複呼叫（iOS 被電話打斷後要再喚醒）
    unlock() {
      return quiet(() => {
        if (!boot()) return;
        if (rig.ctx.state === 'running') { checkClock(); return startSong(); }
        const p = rig.ctx.resume();
        if (p && p.then) p.then(() => quiet(() => { startSong(); checkClock(); }), () => {});
      });
    },
    sfx(name, opt) { quiet(() => { if (!muted && rig && rig.ctx.state === 'running' && Object.hasOwn(rig.SFX, name)) rig.SFX[name](now() + 0.005, opt || {}); }); },
    music(name, opt) { song = name || null; quiet(() => score && score.play(song, opt)); },
    duck(d, s) { quiet(() => score && score.duck(d, s)); },
    preload(ids) { quiet(() => score && score.preload(ids)); },
    layer(n, v) { quiet(() => score && score.layer(n, v)); },
    siren(kind) {
      quiet(() => {
        clearInterval(loop); loop = 0;
        if (sirenOn) { const g = sirenOn; sirenOn = null; ramp(g.gain, 0, 0.5); setTimeout(() => quiet(() => g.disconnect()), 700); }
        if (!rig) return;
        if (kind !== 'alarm' && kind !== 'clear' && kind !== 'night') return ramp(rig.score.gain, 1, 1.5);
        sirenOn = rig.ctx.createGain();
        sirenOn.gain.value = kind === 'night' ? .45 : 1;   // 半夜：同樣的節奏，隔著牆聽
        sirenOn.connect(rig.siren);
        ramp(rig.score.gain, 0.3, 0.6);
        const bus = sirenOn, t0 = now() + 0.1;
        if (kind === 'clear') { // 用音訊時鐘收尾：切到背景暫停時，剩下的部分回來才響完
          rig.wails(kind, t0, bus);
          const o = rig.ctx.createOscillator(), z = rig.ctx.createGain(); z.gain.value = 0; o.connect(z); z.connect(bus); o.start(t0); o.stop(t0 + SIREN_SECONDS.clear + .3); o.onended = () => { if (sirenOn === bus) api.siren(null); };
          return;
        }
        // 警報照節奏一輪一輪接下去，直到有人喊停
        let i = 0; const len = SIREN_SECONDS.alarm + 5 * S;
        const feed = () => { if (sirenOn !== bus) return; for (;;) { const [a, d] = ALARM[i % ALARM.length], t = t0 + Math.floor(i / ALARM.length) * len + a; if (t > now() + 1.5) break; if (t > now() - .05) rig.wail(Math.max(t, now()), d, bus); i++; } };
        feed(); loop = setInterval(() => quiet(feed), 250);
      });
    },
    mute(b) { muted = !!b; quiet(() => { if (rig) ramp(rig.out.gain, muted ? 0 : 1, 0.12); }); },
  };
  // 切到背景就停，回來再接
  quiet(() => document.addEventListener('visibilitychange', () => quiet(() => {
    if (!rig) return;
    if (document.hidden) rig.ctx.suspend(); else rig.ctx.resume().then(() => checkClock()).catch(() => {});
  })));
  return api;
}

// 開發檢查用：離線算出一段聲音。kind: 'music' | 'sfx' | 'siren'
export function renderOffline(kind, name, seconds, rate = 44100) {
  if (kind === 'music') return renderTrack(name, seconds);
  const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const ctx = new C(2, Math.ceil(seconds * rate), rate), rig = makeRig(ctx);
  if (kind === 'sfx') rig.SFX[name](0.02, {});
  else rig.wails(name, 0.02, rig.siren);
  return ctx.startRendering();
}
