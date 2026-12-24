// Draws the sky as a paper theatre: cut layers, ink outlines, flat shadows, light from the top left.
import { RULES, predict, previewSeconds, momentum, moonValue, dropPath } from './solo.js';
import { DUEL } from './duel.js';

export const INK = '#2b1b33';
const CREAM = '#fff6e0', RED = '#c8324f', BLUE = '#1f6f96', YELLOW = '#f6b92d';
const FONT = 'Rockwell, "Rockwell Nova", "Roboto Slab", "Noto Serif", Cambria, Georgia, serif'; // --gs-display
const TEXT = '"Gill Sans", "Gill Sans MT", "Gill Sans Nova", "Trebuchet MS", "Noto Sans", system-ui, sans-serif'; // --gs-text
const TAU = Math.PI * 2;

/** Every sky is printed on its own paper: ground, three layers from rim to centre, star, clouds. */
const LOOKS = {
  calm: { ground: '#a9c6cc', layers: ['#bcd6d6', '#cbe1dc', '#dbeae2'], sun: '#dd4a2f', cloud: '#c3dadd' },
  rain: { ground: '#aaa5cd', layers: ['#bdb8da', '#cfcbe6', '#e0ddf0'], sun: '#e0603a', cloud: '#c4c0de' },
  giants: { ground: '#d8ae78', layers: ['#e5c190', '#eed3a8', '#f6e3c3'], sun: '#c8432f', cloud: '#e8c99d' },
  ice: { ground: '#86bace', layers: ['#a8d2e0', '#c6e4ec', '#e2f3f5'], sun: '#ee7a3c', cloud: '#b3d8e4' },
  bounce: { ground: '#98bc8c', layers: ['#b1cfa3', '#c7deb8', '#dcebcf'], sun: '#e2574c', cloud: '#b9d3ad' },
  feast: { ground: '#d99c9b', layers: ['#e7b6b0', '#f1cbc4', '#f8dfd9'], sun: '#e58a2a', cloud: '#eabfba' },
};
/** Figures that light up star by star as comets are caught. Points on a disc of radius 1. */
const FIGURES = [
  [[-0.72, -0.2], [-0.6, -0.31], [-0.49, -0.34], [-0.37, -0.42], [-0.33, -0.56], [-0.17, -0.63], [-0.13, -0.49], [-0.37, -0.42]],
  [[0.28, -0.6], [0.42, -0.5], [0.54, -0.38], [0.66, -0.28], [0.54, -0.38], [0.66, -0.52], [0.54, -0.38], [0.4, -0.24]],
  [[0.2, 0.68], [0.24, 0.5], [0.36, 0.6], [0.46, 0.42], [0.54, 0.54], [0.68, 0.38], [0.62, 0.58], [0.2, 0.68]],
];

export function createRenderer(canvas) {
  let ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, paper = null;
  let still = false; // prefers-reduced-motion
  let clock = 0;
  const lids = [0, 0]; // eased 0 = asleep, 1 = awake
  const gulp = [0, 0];
  let shake = 0, banner = null, drops = [], dropsAt = 0;
  let look = LOOKS.calm, queue = [], wipe = null, dives = [], dizzy = 0, joy = 0;
  let trail = [], moonTrails = new Map(), flecks = [], notes = [];

  function resize() {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    paper = null;
  }

  function reset() { trail = []; moonTrails = new Map(); flecks = []; notes = []; lids.fill(0); gulp.fill(0); shake = 0; banner = null; queue = []; drops = []; wipe = null; dives = []; dizzy = 0; joy = 0; }

  // ---- paper ----
  function makePaper(key, paint) {
    if (paper?.key === key) return paper.image;
    const image = document.createElement('canvas');
    image.width = canvas.width; image.height = canvas.height;
    const p = image.getContext('2d');
    p.scale(dpr, dpr);
    p.fillStyle = look.ground;
    p.fillRect(0, 0, w, h);
    paint(p);
    // Print grain
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = Math.min(5000, (w * h) / 130);
    for (let i = 0; i < count; i++) {
      p.fillStyle = i % 3 ? 'rgba(255,246,226,.28)' : 'rgba(43,27,51,.08)';
      const q = 0.5 + rnd() * 1.1;
      p.fillRect(rnd() * w, rnd() * h, q, q);
    }
    paper = { key, image };
    return image;
  }

  function background(key, paint, dt = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = look.ground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const push = still ? 0 : shake * 9;
    ctx.setTransform(dpr, 0, 0, dpr, Math.sin(clock * 71) * push * dpr, Math.cos(clock * 83) * push * dpr);
    const old = paper?.image;
    const fresh = makePaper(key, paint);
    if (wipe && !wipe.old) wipe.old = old && old !== fresh && !still ? old : null;
    ctx.drawImage(fresh, 0, 0, w, h);
    if (!wipe) return;
    wipe.t += dt / 0.8;
    if (wipe.t >= 1 || !wipe.old) { wipe = null; return; }
    // The new sky opens like a hole cut into the old sheet.
    const q = Math.hypot(w, h) * wipe.t * wipe.t;
    ctx.save();
    ctx.beginPath(); ctx.rect(-20, -20, w + 40, h + 40); ctx.arc(wipe.x, wipe.y, q, 0, TAU, true); ctx.clip('evenodd');
    ctx.drawImage(wipe.old, 0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(wipe.x, wipe.y, q, 0, TAU); ctx.stroke();
  }

  const shadow = (x, y, r) => { ctx.fillStyle = 'rgba(43,27,51,.17)'; ctx.beginPath(); ctx.arc(x + Math.min(8, r * 0.2 + 1), y + Math.min(10, r * 0.26 + 1), r, 0, TAU); ctx.fill(); };

  function cloud(p, x, y, q, color) {
    const puffs = [[-1.25, 0.1, 0.5], [-0.6, -0.25, 0.68], [0.2, -0.42, 0.82], [0.95, -0.08, 0.6], [1.45, 0.16, 0.42]];
    const shape = (grow) => {
      p.beginPath(); p.rect(x - q * 1.75 - grow, y - q * 0.05, q * 3.6 + grow * 2, q * 0.6 + grow);
      for (const [a, b, c] of puffs) { p.moveTo(x + a * q, y + b * q); p.arc(x + a * q, y + b * q, c * q + grow, 0, TAU); }
      p.rect(x, y, 0, 0); p.fill();
    };
    p.save(); p.beginPath(); p.rect(x - q * 3, y - q * 3, q * 6, q * 3.55 + 2); p.clip();
    // Outline first, then the paper on top: the puffs melt into one shape
    p.fillStyle = INK; p.globalAlpha = 1; shape(2);
    p.fillStyle = color; shape(0);
    p.restore();
  }

  function tinyStar(p, x, y, r) {
    p.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, q = i % 2 ? r * 0.35 : r;
      p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    p.fill();
  }

  function printSkyDisc(p, cx, cy, s) {
    const R = RULES.arena * s;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Clouds around the stage, partly hidden behind it
    const big = Math.max(34, Math.min(w, h) * 0.11);
    for (const [x, y, q] of w > h
      ? [[cx + R * 1.12, h * 0.36, 0.75], [cx - R * 1.16, h * 0.55, 0.8], [cx + R * 0.98, h * 0.9, 1.25], [cx - R * 0.98, h * 0.95, 1.3], [w - big, h * 0.66, 0.6]]
      : [[w * 0.1, cy + R * 1.02, 1.1], [w * 0.92, cy + R * 0.98, 1.2], ...(cy - R > 130 ? [[w * 0.82, cy - R * 0.93, 0.9]] : []), [w * 0.5, h - big * 0.2, 1.25]]) cloud(p, x, y, big * q, look.cloud);
    // The sky itself: four sheets, each with a smaller hole than the one above
    p.fillStyle = 'rgba(43,27,51,.18)'; p.beginPath(); p.arc(cx + R * 0.012 + 2, cy + R * 0.02 + 3, R, 0, TAU); p.fill();
    p.fillStyle = look.layers[0]; p.beginPath(); p.arc(cx, cy, R, 0, TAU); p.fill();
    [0.79, 0.53].forEach((q, i) => {
      const edge = (dx, dy) => {
        p.beginPath();
        for (let a = 0; a <= 96; a++) { const b = (a / 96) * TAU, u = R * (q + 0.012 * Math.sin(b * 7 + i * 2) + 0.007 * Math.sin(b * 11 + i)); p.lineTo(cx + dx + Math.cos(b) * u, cy + dy + Math.sin(b) * u); }
        p.closePath();
      };
      edge(0, 0); p.fillStyle = 'rgba(43,27,51,.13)'; p.fill();
      p.save(); edge(0, 0); p.clip(); edge(R * 0.01, R * 0.014); p.fillStyle = look.layers[i + 1]; p.fill(); p.restore();
    });
    p.fillStyle = INK; p.globalAlpha = 0.26;
    for (let i = 0; i < 40; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * 0.9 * R; tinyStar(p, cx + Math.cos(a) * q, cy + Math.sin(a) * q, 1.3 + rnd() * 2.2); }
    p.globalAlpha = 0.34;
    for (const f of FIGURES) for (const [x, y] of f) tinyStar(p, cx + x * R, cy + y * R, Math.max(2.5, R * 0.012));
    p.globalAlpha = 1;
    // The rim: this is where the sky ends.
    const band = Math.max(6, R * 0.028);
    p.strokeStyle = INK; p.fillStyle = INK;
    for (let i = 0; i < 120; i += 2) {
      p.beginPath(); p.arc(cx, cy, R, (i / 120) * TAU, ((i + 1) / 120) * TAU);
      p.arc(cx, cy, R - band, ((i + 1) / 120) * TAU, (i / 120) * TAU, true); p.fill();
    }
    p.lineWidth = 3; p.beginPath(); p.arc(cx, cy, R, 0, TAU); p.stroke();
    p.lineWidth = 1.5; p.beginPath(); p.arc(cx, cy, R - band, 0, TAU); p.stroke();
  }

  /** Paper stars on strings, swaying in the margins. */
  function hangers(view) {
    const spots = w > h ? [[0.9, 0.3], [0.955, 0.47], [0.845, 0.2]] : [[0.42, 0.07], [0.58, 0.085], [0.5, 0.045]];
    spots.forEach(([a, b], i) => {
      const x = a * w, y = b * h, q = Math.max(8, Math.min(w, h) * (0.017 + (i % 2) * 0.006));
      if (Math.hypot(x - view.x, y - view.y) < view.r + q * 3) return;
      const sway = still ? 0 : Math.sin(clock * 0.9 + i * 1.7) * 0.05;
      ctx.save(); ctx.translate(x, 0); ctx.rotate(sway);
      const l = y;
      if (l > q * 2) {
        ctx.strokeStyle = 'rgba(43,27,51,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, l); ctx.stroke();
        ctx.translate(0, l); ctx.rotate(sway * 3);
        ctx.fillStyle = i % 2 ? CREAM : look.layers[2]; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        ctx.beginPath(); for (let n = 0; n < 10; n++) { const c = (n / 10) * TAU - Math.PI / 2, u = n % 2 ? q * 0.5 : q; ctx.lineTo(Math.cos(c) * u, Math.sin(c) * u); } ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    });
  }

  /** While the star is awake its light fans out over the whole sky. */
  function sunburst(view, inner) {
    const open = lids[0];
    if (open < 0.03) return;
    const R = view.r * 0.968, reach = inner + (R - inner) * open, turn = still ? 0 : clock * 0.05;
    ctx.fillStyle = 'rgba(255,250,232,.3)';
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + turn;
      ctx.moveTo(view.x, view.y); ctx.arc(view.x, view.y, reach, a, a + TAU / 24); ctx.closePath();
    }
    ctx.fill();
  }

  /** The figures: one more star shines for every comet caught. */
  function figures(view, caught) {
    const total = FIGURES.reduce((n, f) => n + f.length, 0);
    let left = caught === 0 ? 0 : ((caught - 1) % total) + 1;
    for (const f of FIGURES) {
      const lit = f.slice(0, left), full = left >= f.length;
      left = Math.max(0, left - f.length);
      if (!lit.length) break;
      ctx.strokeStyle = INK; ctx.globalAlpha = full ? 0.5 : 0.32; ctx.lineWidth = full ? 2 : 1.5;
      ctx.beginPath(); for (const [x, y] of lit) ctx.lineTo(view.x + x * view.r, view.y + y * view.r); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = CREAM; ctx.lineWidth = 1.4;
      lit.forEach(([x, y], i) => {
        const q = Math.max(3.5, view.r * 0.017) * (still ? 1 : 1 + 0.14 * Math.sin(clock * 3 + i));
        ctx.beginPath(); for (let n = 0; n < 8; n++) { const a = (n / 8) * TAU, u = n % 2 ? q * 0.45 : q; ctx.lineTo(view.x + x * view.r + Math.cos(a) * u, view.y + y * view.r + Math.sin(a) * u); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    }
  }

  // ---- characters ----
  function drawStar(x, y, R, i, { awake, tired = false, look: gaze = 0, up = 0, energy = null, shock = 0, ray = 1, hungry = 0, glad = 0, color = i ? '#3f8fb8' : '#dd4a5c' }, dt) {
    lids[i] += ((awake ? 1 : 0) - lids[i]) * Math.min(1, dt * 16);
    gulp[i] = Math.max(0, gulp[i] - dt * 2.5);
    const open = lids[i];
    const size = R * (1 + (still ? 0 : gulp[i] * 0.13 + Math.sin(clock * 2) * 0.012 * (1 - open)));
    ctx.save();
    ctx.translate(x, y);

    shadow(0, 0, size * 1.12);
    // Ink strokes that run inwards while the star pulls
    if (open > 0.05) {
      ctx.strokeStyle = INK;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, R * 0.035);
      for (let k = 0; k < 3; k++) {
        const f = still ? (k + 0.5) / 3 : 1 - ((clock * 0.9 + k / 3) % 1);
        const q = R * (1.75 + f * 1.7);
        ctx.globalAlpha = open * 0.5 * Math.sin(Math.PI * Math.min(1, f + 0.08));
        for (let n = 0; n < 14; n++) {
          const a = ((n + k * 0.5) / 14) * TAU;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q);
          ctx.lineTo(Math.cos(a) * (q + R * 0.22), Math.sin(a) * (q + R * 0.22)); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // Rays: long when awake, tucked in when asleep. Red has points, blue has petals.
    const rays = i ? 12 : 16;
    ctx.fillStyle = color; ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, Math.min(3.5, R * 0.055)); ctx.lineJoin = 'round';
    const turn = still ? 0 : clock * 0.12;
    for (let n = 0; n < rays; n++) {
      const a = (n / rays) * TAU + turn;
      const len = size * (1 + (0.1 + open * (n % 2 ? 0.32 : 0.52)) * ray);
      const half = (Math.PI / rays) * 0.85;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - half) * size * 0.95, Math.sin(a - half) * size * 0.95);
      if (i) {
        ctx.quadraticCurveTo(Math.cos(a - half) * len * 1.12, Math.sin(a - half) * len * 1.12, Math.cos(a) * len, Math.sin(a) * len);
        ctx.quadraticCurveTo(Math.cos(a + half) * len * 1.12, Math.sin(a + half) * len * 1.12, Math.cos(a + half) * size * 0.95, Math.sin(a + half) * size * 0.95);
      } else {
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + half) * size * 0.95, Math.sin(a + half) * size * 0.95);
      }
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.fill();
    // One flat shade, away from the light
    ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(43,27,51,.14)';
    ctx.beginPath(); ctx.arc(0, 0, size * 1.1, 0, TAU); ctx.arc(-size * 0.16, -size * 0.2, size * 0.98, 0, TAU, true); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.stroke();

    // Face
    ctx.rotate(up);
    const u = size;
    ctx.lineWidth = Math.max(1, u * 0.05); ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      // cheeks, cut like a wood print
      for (let n = 0; n < 3; n++) {
        ctx.beginPath(); ctx.moveTo(side * u * (0.52 + n * 0.1), u * 0.18); ctx.lineTo(side * u * (0.46 + n * 0.1), u * 0.34); ctx.stroke();
      }
      const ex = side * u * 0.33, ey = -u * 0.14;
      if (shock > 0) {
        ctx.beginPath(); ctx.moveTo(ex - u * 0.12, ey - u * 0.12); ctx.lineTo(ex + u * 0.12, ey + u * 0.12);
        ctx.moveTo(ex + u * 0.12, ey - u * 0.12); ctx.lineTo(ex - u * 0.12, ey + u * 0.12); ctx.stroke();
      } else if (open < 0.25) {
        ctx.beginPath(); ctx.arc(ex, ey - u * 0.03, u * 0.17, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      } else {
        ctx.save();
        ctx.fillStyle = CREAM;
        ctx.beginPath(); ctx.ellipse(ex, ey, u * 0.19, u * 0.22 * open, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.clip();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(ex + Math.cos(gaze - up) * u * 0.08, ey + Math.sin(gaze - up) * u * 0.09, u * 0.1, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(ex, ey - u * (0.05 + 0.16 * open), u * 0.25, 1.25 * Math.PI, 1.75 * Math.PI); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, -u * 0.05); ctx.quadraticCurveTo(u * 0.14, u * 0.16, -u * 0.02, u * 0.17); ctx.stroke();
    if (gulp[i] > 0.15 && shock <= 0) { // chewing
      const chew = still ? 0 : Math.sin(clock * 34) * 0.05;
      ctx.beginPath(); ctx.moveTo(-u * 0.2, u * 0.42); ctx.quadraticCurveTo(0, u * (0.55 + chew), u * 0.2, u * 0.42); ctx.stroke();
    } else if (glad > 0 && shock <= 0) { // a broad grin
      ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(0, u * 0.32, u * 0.3, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (open > 0.4 || hungry > 0.3) { // breathing in, wider the closer the food
      const q = 1 + hungry * 0.9;
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, u * 0.47, u * 0.13 * q, u * 0.16 * q * Math.max(0.5, open), 0, 0, TAU); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(0, u * 0.32, u * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }

    if (open < 0.6) { // nightcap
      ctx.globalAlpha = 1 - open / 0.6;
      ctx.fillStyle = CREAM;
      ctx.beginPath(); ctx.moveTo(-u * 0.75, -u * 0.62); ctx.quadraticCurveTo(-u * 0.1, -u * 1.75, u * 1.02, -u * 1.02);
      ctx.quadraticCurveTo(u * 0.6, -u * 1.05, u * 0.7, -u * 0.66); ctx.quadraticCurveTo(0, -u * 0.95, -u * 0.75, -u * 0.62);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(u * 1.05, -u * 0.98, u * 0.14, 0, TAU); ctx.fill(); ctx.stroke();
      if (tired || energy === null) {
        ctx.fillStyle = INK;
        for (let k = 0; k < 3; k++) {
          const f = still ? k / 3 : (clock * 0.35 + k / 3) % 1;
          ctx.globalAlpha = (1 - open / 0.6) * (1 - f);
          ctx.font = `700 ${Math.max(14, u * (0.25 + f * 0.25))}px ${FONT}`;
          ctx.fillText('z', u * (1.15 + f * 0.5), -u * (1 + f * 0.8));
        }
      }
      ctx.globalAlpha = 1;
    }
    if (energy !== null) { // how rested the star is
      ctx.rotate(-up);
      const q = R * 1.9;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(43,27,51,.2)'; ctx.lineWidth = Math.max(4, R * 0.15);
      ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.stroke();
      ctx.strokeStyle = tired ? INK : i ? BLUE : RED;
      if (tired) ctx.setLineDash([R * 0.08, R * 0.12]);
      ctx.beginPath(); ctx.arc(0, 0, q, up - Math.PI / 2, up - Math.PI / 2 + TAU * energy); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawComet(x, y, r, vx, vy, kind = 'plain', left = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.6, r * 0.15);
    if (kind === 'thorn') {
      ctx.rotate(still ? 0 : clock * 0.8);
      ctx.fillStyle = INK;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, q = i % 2 ? r * 0.72 : r * 1.45; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = CREAM; ctx.rotate(still ? 0 : -clock * 0.8);
      ctx.lineWidth = r * 0.28;
      ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(r * 0.4, 0); ctx.stroke();
      ctx.restore();
      return;
    }
    shadow(0, 0, r * 1.05);
    ctx.strokeStyle = INK;
    const a = Math.atan2(-vy, -vx || -0.001);
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = CREAM;
    const tail = r * (1.2 + 2.2 * left);
    ctx.beginPath(); ctx.moveTo(0, -r * 0.75);
    ctx.quadraticCurveTo(tail * 0.6, -r * 0.75, tail, -r * 0.35); ctx.lineTo(tail * 0.8, 0); ctx.lineTo(tail, r * 0.35);
    ctx.quadraticCurveTo(tail * 0.6, r * 0.75, 0, r * 0.75); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const b = (i / 10) * TAU - Math.PI / 2, q = i % 2 ? r * 0.62 : r * 1.25; ctx.lineTo(Math.cos(b) * q, Math.sin(b) * q); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (kind === 'plain' && r > 11) { // sleepy little face
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-r * 0.24, -r * 0.05, r * 0.1, 0, TAU); ctx.arc(r * 0.24, -r * 0.05, r * 0.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    if (kind === 'gold') {
      ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.lineWidth = r * 0.25; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = `800 ${r * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3', 0, r * 0.08);
    }
    ctx.restore();
  }

  function drawIce(x, y, r) {
    ctx.save();
    shadow(x, y, r * 1.1);
    ctx.translate(x, y); ctx.rotate(still ? 0.2 : clock * 0.5);
    ctx.fillStyle = '#f4fbff'; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, r * 0.13);
    ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i / 6) * TAU) * r * 1.25, Math.sin((i / 6) * TAU) * r * 1.25);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); ctx.lineTo(-Math.cos(a) * r * 0.75, -Math.sin(a) * r * 0.75); }
    ctx.stroke();
    ctx.restore();
  }

  /** A paper moon that watches the star, and gets nervous when it is about to fall in. */
  function drawMoon(x, y, r, value, s, falls, toStar = 0, fresh = false) {
    shadow(x, y, r);
    ctx.fillStyle = CREAM; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.8, r * 0.15);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = INK; ctx.globalAlpha = 0.2;
    ctx.beginPath(); ctx.arc(x, y, r, -0.35, 1.95); ctx.arc(x - r * 0.32, y - r * 0.36, r * 0.98, 1.6, 0, true); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    const dx = Math.cos(toStar) * r * 0.2, dy = Math.sin(toStar) * r * 0.2, q = Math.max(1, r * (falls ? 0.17 : 0.12));
    ctx.beginPath(); ctx.arc(x - r * 0.32 + dx, y - r * 0.08 + dy, q, 0, TAU); ctx.arc(x + r * 0.32 + dx, y - r * 0.08 + dy, q, 0, TAU); ctx.fill();
    if (r > 8) {
      ctx.lineWidth = Math.max(1.2, r * 0.1);
      ctx.beginPath();
      if (falls) ctx.arc(x + dx, y + r * 0.38 + dy, r * 0.13, 0, TAU);
      else ctx.arc(x + dx, y + r * (fresh ? 0.16 : 0.2) + dy, r * (fresh ? 0.28 : 0.2), 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    if (value < 10) return;
    const size = Math.max(14, 25 * s), text = String(Math.round(value));
    if (!falls) { label(text, x, y - r - 8, size); return; }
    // Hold now and this one drops into the star
    ctx.font = `700 ${size * 1.1}px ${FONT}`;
    const wide = ctx.measureText(text).width + 12, high = size * 1.5;
    ctx.fillStyle = YELLOW; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(x - wide / 2, y - r - 6 - high, wide, high); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - r - 5 - high / 2);
  }

  function label(text, x, y, size, color = INK, weight = 700, font = FONT) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = look.layers[2]; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  function drawPlayer(x, y, r, swing, kind = 'wanderer', face = {}) {
    // Momentum left, as a ring that empties
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(2.5, r * 0.3);
    ctx.strokeStyle = 'rgba(43,27,51,.2)';
    ctx.beginPath(); ctx.arc(x, y, r * 1.95, 0, TAU); ctx.stroke();
    ctx.strokeStyle = RED;
    if (swing < 0.5) { ctx.setLineDash([r * 0.3, r * 0.2]); ctx.lineWidth *= 1.5; }
    ctx.beginPath(); ctx.arc(x, y, r * 1.95, -Math.PI / 2, -Math.PI / 2 + TAU * swing); ctx.stroke();
    ctx.setLineDash([]);
    shadow(x, y, r);
    drawPlanet(ctx, x, y, r, kind, face);
  }

  function drawPlanet(ctx, x, y, r, kind, { gaze = 0.6, scared = false, plaster = false } = {}) {
    // A cream planet with its own ring: nothing else in the sky looks like it
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.45);
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.8, r * 0.2);
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.5, 0, Math.PI, TAU); ctx.stroke();
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath();
    if (kind === 'wanderer') ctx.arc(0, 0, r * 0.88, 1.15 * Math.PI, 1.85 * Math.PI);
    else if (kind === 'magnet') { ctx.rect(-r * 0.62, -r * 0.75, r * 0.36, r * 0.6); ctx.rect(r * 0.26, -r * 0.75, r * 0.36, r * 0.6); ctx.rect(-r * 0.62, -r * 0.3, r * 1.24, r * 0.3); }
    else if (kind === 'racer') { ctx.moveTo(-r * 0.25, -r * 0.8); ctx.lineTo(r * 0.75, -r * 0.15); ctx.lineTo(-r * 0.25, r * 0.1); }
    else if (kind === 'gourmet') { ctx.arc(0, -r * 0.35, r * 0.48, 0, Math.PI); }
    else if (kind === 'duo') { ctx.arc(-r * 0.4, -r * 0.4, r * 0.26, 0, TAU); ctx.moveTo(r * 0.66, -r * 0.4); ctx.arc(r * 0.4, -r * 0.4, r * 0.26, 0, TAU); }
    else if (kind === 'pilgrim') { ctx.arc(0, -r * 0.42, r * 0.36, Math.PI, 0); ctx.lineTo(r * 0.36, 0); ctx.lineTo(-r * 0.36, 0); }
    else if (kind === 'daredevil') { ctx.moveTo(-r * 0.86, -r * 0.42); ctx.lineTo(r * 0.86, -r * 0.42); ctx.lineTo(r * 0.98, -r * 0.05); ctx.lineTo(-r * 0.98, -r * 0.05); }
    else { ctx.moveTo(-r * 0.7, -r * 0.35); ctx.lineTo(0, -r * 0.8); ctx.lineTo(0, r * 0.05); ctx.moveTo(r * 0.7, -r * 0.35); ctx.lineTo(r * 0.12, -r * 0.8); ctx.lineTo(r * 0.12, r * 0.05); }
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.5, 0, 0, Math.PI); ctx.stroke();
    // Face, level with the page, below the emblem's sheet
    ctx.rotate(0.45);
    const q = r * (scared ? 0.32 : 0.26);
    ctx.lineWidth = Math.max(1.2, r * 0.1);
    for (const side of [-1, 1]) {
      const ex = side * r * 0.34, ey = -r * 0.02;
      ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(ex, ey, q, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + Math.cos(gaze) * q * 0.42, ey + Math.sin(gaze) * q * 0.42, q * (scared ? 0.36 : 0.52), 0, TAU); ctx.fill();
    }
    if (plaster) {
      ctx.translate(r * 0.42, -r * 0.62); ctx.rotate(0.6);
      ctx.fillStyle = '#f3b8ae'; ctx.beginPath(); ctx.rect(-r * 0.42, -r * 0.17, r * 0.84, r * 0.34); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  /** A gate: a round window with a view of the sky behind it. */
  function drawGate(x, y, r, sky, left, name, { above = false, min = 0, max = w } = {}) {
    const there = LOOKS[sky], beat = still ? 0 : Math.sin(clock * 4) * 0.04;
    ctx.save(); ctx.translate(x, y); ctx.scale(1 + beat, 1 + beat);
    shadow(0, 0, r * 1.22);
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, r * 0.13); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(0, 0, r * 1.1, -Math.PI / 2, -Math.PI / 2 + TAU * left); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.fillStyle = there.ground; ctx.beginPath(); ctx.arc(0, 0, r * 0.94, 0, TAU); ctx.fill(); ctx.stroke();
    gateSign(sky, r * 0.94, there);
    ctx.restore();
    if (!name) return;
    const size = Math.max(14, Math.min(20, r * 0.6));
    ctx.font = `700 ${size}px ${TEXT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const wide = ctx.measureText(name).width + 14, high = size * 1.45, down = y + (above ? -1 : 1) * (r * 1.4 + high / 2);
    x = Math.max(min + wide / 2 + 3, Math.min(max - wide / 2 - 3, x));
    ctx.fillStyle = CREAM; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(x - wide / 2, down - high / 2, wide, high); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(name, x, down + 1);
  }

  function gateSign(sky, r, there) {
    ctx.lineWidth = Math.max(1.5, r * 0.09); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK;
    const star = (x, y, q) => { ctx.fillStyle = YELLOW; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, u = i % 2 ? q * 0.5 : q; ctx.lineTo(x + Math.cos(a) * u, y + Math.sin(a) * u); } ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (sky === 'rain') for (const [x, y] of [[-0.35, 0.05], [0.12, 0.42], [0.4, -0.12]]) {
      ctx.beginPath(); ctx.moveTo(x * r, y * r); ctx.lineTo((x + 0.2) * r, (y - 0.5) * r); ctx.stroke(); star(x * r, y * r, r * 0.24);
    } else if (sky === 'giants') star(0, r * 0.05, r * 0.72);
    else if (sky === 'ice') {
      ctx.fillStyle = '#f4fbff'; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i / 6) * TAU) * r * 0.6, Math.sin((i / 6) * TAU) * r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34); ctx.lineTo(-Math.cos(a) * r * 0.34, -Math.sin(a) * r * 0.34); } ctx.stroke();
    } else if (sky === 'bounce') {
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.1); ctx.quadraticCurveTo(-r * 0.4, -r * 0.6, -r * 0.18, r * 0.42); ctx.quadraticCurveTo(r * 0.05, -r * 0.5, r * 0.32, -r * 0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.62, r * 0.58); ctx.lineTo(r * 0.62, r * 0.58); ctx.stroke();
      ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(r * 0.38, -r * 0.18, r * 0.25, 0, TAU); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = there.sun; ctx.beginPath(); ctx.arc(-r * 0.12, 0, r * 0.55, 0.55, TAU - 0.55); ctx.lineTo(-r * 0.12, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(r * 0.5, 0, r * 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-r * 0.1, -r * 0.3, r * 0.08, 0, TAU); ctx.fill();
    }
  }

  // ---- effects ----
  function burst(x, y, n, color) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 40 + Math.random() * 130;
      flecks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, color });
    }
  }
  function note(text, x, y, { size = 26, turn = 0 } = {}) { notes.push({ text, x, y, life: 1.3, size, turn }); }

  function drawEffects(at, s, dt) {
    for (const f of flecks) {
      f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
      const p = at(f.x, f.y);
      ctx.globalAlpha = Math.max(0, f.life / 0.7);
      ctx.fillStyle = f.color;
      const q = Math.max(2, 7 * s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(f.life * 9 + f.vx);
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.rect(-q / 2, -q / 2, q, q * 0.8); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    for (const n of notes) {
      n.life -= dt;
      const p = at(n.x, n.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, n.life * 2));
      ctx.translate(Math.max(34, Math.min(w - 34, p.x)), p.y); ctx.rotate(n.turn);
      label(n.text, 0, still ? -20 : -14 - (1.3 - n.life) * 26, Math.max(15, n.size * s * 1.6));
      ctx.restore();
    }
    // Moons on their way into the old star when a gate has been taken
    for (const d of dives) {
      d.t += dt * 1.9;
      const f = Math.max(0, d.t), p = at(d.x * (1 - f * f), d.y * (1 - f * f));
      if (f < 1) { ctx.globalAlpha = 1; drawMoon(p.x, p.y, Math.max(5, RULES.moonRadius * s) * (1 - f * 0.5), 0, s, true); }
    }
    dives = dives.filter((d) => d.t < 1);
    ctx.globalAlpha = 1;
    flecks = flecks.filter((f) => f.life > 0);
    notes = notes.filter((n) => n.life > 0);
  }

  function drawBanner(y, turn, dt) {
    if (!banner) return;
    banner.life -= dt;
    if (banner.life <= 0) { banner = queue.shift() ?? null; return; }
    const size = Math.max(19, Math.min(38, Math.min(w, h) * 0.05));
    ctx.save();
    ctx.globalAlpha = Math.min(1, banner.life * 3);
    ctx.translate(w / 2, y); ctx.rotate(turn);
    let q = size;
    ctx.font = `900 ${q}px ${FONT}`;
    const room = Math.min(w * 0.86, 560), wide = ctx.measureText(banner.text).width;
    if (wide > room) q *= room / wide;
    label(banner.text, 0, 0, q, INK, 900);
    if (banner.more) {
      const small = Math.max(15, size * 0.62), lines = [''];
      ctx.font = `700 ${small}px ${TEXT}`;
      for (const word of banner.more.split(' ')) {
        const longer = `${lines.at(-1)} ${word}`.trim();
        if (ctx.measureText(longer).width > Math.min(room, 330) && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = longer;
      }
      lines.forEach((line, i) => label(line, 0, size * 0.95 + i * small * 1.25, small, INK, 700, TEXT));
    }
    ctx.restore();
  }

  // ---- one player ----
  function solo(s, view, dt, { rest = 0, frozen = false, demo = false, you = '', names = {} } = {}) {
    clock += dt;
    look = LOOKS[s.sky];
    dizzy = Math.max(0, dizzy - dt); joy = Math.max(0, joy - dt);
    const k = view.r / RULES.arena;
    const at = (x, y) => ({ x: view.x + x * k, y: view.y + y * k });
    if (wipe && wipe.x === undefined) Object.assign(wipe, at(wipe.ax, wipe.ay));
    background(`solo ${s.sky} ${w} ${h} ${view.x} ${view.y} ${view.r}`, (p) => printSkyDisc(p, view.x, view.y, k), dt);
    hangers(view);
    sunburst(view, s.star.radius * k);
    figures(view, demo ? 11 : s.collected);
    const ahead = s.over || frozen ? 0 : rest;
    const pos = (b) => at(b.x + b.vx * ahead, b.y + b.vy * ahead);
    shake = Math.max(0, shake - dt * 3);

    if (!frozen && !s.over) {
      trail.push({ x: s.body.x, y: s.body.y, t: clock });
      for (const m of s.moons) {
        if (!moonTrails.has(m.id)) moonTrails.set(m.id, []);
        moonTrails.get(m.id).push({ x: m.x, y: m.y, t: clock });
      }
    }
    trail = trail.filter((q) => clock - q.t < 1.6 || s.over);
    for (const [id, list] of moonTrails) {
      if (!s.moons.some((m) => m.id === id)) { moonTrails.delete(id); continue; }
      while (list.length && clock - list[0].t > 1) list.shift();
      ctx.strokeStyle = INK; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.4; ctx.setLineDash([2, 5]);
      ctx.beginPath(); for (const q of list) { const p = at(q.x, q.y); ctx.lineTo(p.x, p.y); } ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1; ctx.strokeStyle = CREAM; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, 12 * k);
    ctx.beginPath(); for (const q of trail) { const p = at(q.x, q.y); ctx.lineTo(p.x, p.y); } ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); for (const q of trail) { const p = at(q.x, q.y); ctx.lineTo(p.x, p.y); } ctx.stroke();

    // Where you are heading: dots for the button as it is, thin dashes for the other choice
    if (!s.over && !demo) {
      const span = previewSeconds(s.score);
      const other = predict(s, !s.awake, span);
      ctx.strokeStyle = INK; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.4; ctx.setLineDash([5, 6]);
      ctx.beginPath(); for (const q of other) { const p = at(q.x, q.y); ctx.lineTo(p.x, p.y); } ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = INK;
      const path = predict(s, s.awake, span);
      for (let i = 3; i < path.length; i += 4) {
        const p = at(path[i].x, path[i].y);
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 - (1.7 * i) / path.length, 0, TAU); ctx.fill();
      }
    }

    // Moons that would drop if you held from now on
    if (!demo && !s.over && !frozen && clock - dropsAt > 0.07) {
      dropsAt = clock;
      drops = s.moons.filter((m) => moonValue(m) >= 25).map((m) => ({ id: m.id, path: dropPath(s, m) })).filter((d) => d.path);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3.5, 9 * k); ctx.lineCap = 'round';
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? YELLOW : INK; ctx.lineWidth = Math.max(4, 9 * k) - pass * 2; ctx.setLineDash([1, Math.max(8, 17 * k)]);
      for (const d of drops) { ctx.beginPath(); for (const q of d.path) { const p = at(q.x, q.y); ctx.lineTo(p.x, p.y); } ctx.stroke(); }
    }
    ctx.setLineDash([]);

    const eye = pos(s.body), bodyR = Math.hypot(s.body.x, s.body.y);
    const nearest = [s.body, ...s.moons].reduce((a, b) => Math.min(a, Math.hypot(b.x, b.y)), Infinity) - s.star.radius;
    drawStar(view.x, view.y, s.star.radius * k, 0, {
      awake: s.awake, color: look.sun, ray: Math.min(1, 55 / s.star.radius), look: Math.atan2(eye.y - view.y, eye.x - view.x),
      hungry: Math.max(0, 1 - nearest / 90), glad: joy, shock: dizzy,
    }, dt);
    s.gates.forEach((g, i) => {
      const p = at(g.x, g.y), clear = s.star.radius * k * 1.5, level = Math.abs(p.y - view.y) < clear + 60; // name tags stay off the star
      drawGate(p.x, p.y, Math.max(15, RULES.gateRadius * k) * Math.min(1, 0.3 + g.age * 4), g.sky, 1 - g.age / g.life, names[g.sky],
        { above: g.y < s.gates[1 - i]?.y, min: level && g.x > 0 ? view.x + clear : 0, max: level && g.x < 0 ? view.x - clear : w });
    });
    for (const c of s.comets) {
      const p = pos(c), left = 1 - c.age / c.life;
      const grow = Math.min(1, c.age * 3 + (frozen ? 1 : 0));
      const q = Math.max(6, RULES.cometRadius * k) * grow * (left < 0.2 ? 0.6 + left * 2 : 1);
      if (c.kind === 'twin') drawComet(p.x + q * 1.1, p.y - q * 0.9, q * 0.85, c.vx || 1, c.vy, 'plain', left);
      drawComet(p.x, p.y, c.kind === 'giant' ? q * 1.6 : q, c.vx || 1, c.vy, 'plain', left);
    }
    for (const c of s.ice) { const p = pos(c); drawIce(p.x, p.y, Math.max(8, c.r * k)); }
    for (const m of s.moons) { const p = pos(m); drawMoon(p.x, p.y, Math.max(5, m.r * k * 1.1), demo ? 0 : moonValue(m), k, !s.over && drops.some((d) => d.id === m.id), Math.atan2(-m.y, -m.x), m.grace > 0); }
    const p = pos(s.body);
    drawPlayer(p.x, p.y, Math.max(8, s.body.r * k), momentum(s), s.planet, {
      gaze: gazeOf(s), plaster: s.stats.rescues > 0,
      scared: Boolean(s.over) || bodyR - s.star.radius < 60 || (bodyR > RULES.arena - 60 && !s.awake),
    });
    if (you) label(you, p.x, p.y - Math.max(8, s.body.r * k) * 2 - 12, 16);
    if (s.over && !demo) {
      ctx.strokeStyle = RED; ctx.lineWidth = 4;
      for (const q of [1, 1.45]) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(24, 60 * k) * q, 0, TAU); ctx.stroke(); }
    }
    drawEffects(at, k, dt);
    const spare = view.y - view.r;
    drawBanner(spare > 165 ? spare - 62 : view.y - view.r * 0.6, 0, dt); // above the sky if there is room
  }

  /** The planet looks at the nearest thing worth flying to, otherwise ahead. */
  function gazeOf(s) {
    let near = 230, to = Math.atan2(s.body.vy, s.body.vx);
    for (const c of [...s.gates, ...s.comets]) { const d = Math.hypot(c.x - s.body.x, c.y - s.body.y); if (d < near) { near = d; to = Math.atan2(c.y - s.body.y, c.x - s.body.x); } }
    return to;
  }

  // ---- two players ----
  function duelView() {
    const upright = h > w;
    const k = Math.min((upright ? h : w) / (DUEL.halfW * 2), ((upright ? w : h) - 8) / (DUEL.halfH * 2));
    return { upright, k, cx: w / 2, cy: h / 2 };
  }

  function write(lines, x, y, width, turn, size) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(turn);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
    let top = 0;
    lines.forEach((text, i) => {
      let q = i ? size * 0.82 : size;
      ctx.font = `700 ${q}px ${i ? TEXT : FONT}`;
      const wide = ctx.measureText(text).width;
      if (wide > width) { q *= width / wide; ctx.font = `700 ${q}px ${i ? TEXT : FONT}`; }
      ctx.fillText(text, 0, top);
      top += size * 1.4;
    });
    ctx.restore();
  }

  function duel(s, dt, { rest = 0, frozen = false, lines = [[], []], linesAt = 118, legend = null } = {}) {
    clock += dt;
    look = LOOKS.calm;
    const { upright, k, cx, cy } = duelView();
    shake = Math.max(0, shake - dt * 3);
    const at = upright ? (x, y) => ({ x: cx + y * k, y: cy - x * k }) : (x, y) => ({ x: cx + x * k, y: cy + y * k });
    const HW = (upright ? DUEL.halfH : DUEL.halfW) * k, HH = (upright ? DUEL.halfW : DUEL.halfH) * k;
    background(`duel ${w} ${h}`, (p) => {
      p.fillStyle = look.layers[1]; p.fillRect(cx - HW, cy - HH, HW * 2, HH * 2);
      for (const [i, color] of [[0, '#e7c0c3'], [1, '#aed0de']]) {
        p.fillStyle = color;
        if (upright) p.fillRect(cx - HW, i ? cy - HH : cy, HW * 2, HH);
        else p.fillRect(i ? cx : cx - HW, cy - HH, HW, HH * 2);
      }
      p.save(); p.beginPath(); p.rect(cx - HW, cy - HH, HW * 2, HH * 2); p.clip();
      // Paper hills of light around each star
      for (const x of [-DUEL.starX, DUEL.starX]) for (const q of [250, 185, 120]) { const c = at(x, 0); p.beginPath(); p.arc(c.x, c.y, q * k, 0, TAU); p.fillStyle = 'rgba(255,250,232,.2)'; p.fill(); p.strokeStyle = 'rgba(43,27,51,.14)'; p.lineWidth = 1.5; p.stroke(); }
      let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      p.fillStyle = INK; p.globalAlpha = 0.24;
      for (let i = 0; i < 44; i++) tinyStar(p, cx + (rnd() * 2 - 1) * HW, cy + (rnd() * 2 - 1) * HH, 1.4 + rnd() * 2.6);
      p.restore();
      p.strokeStyle = INK; p.setLineDash([3, 7]); p.lineWidth = 2;
      p.beginPath(); if (upright) { p.moveTo(cx - HW, cy); p.lineTo(cx + HW, cy); } else { p.moveTo(cx, cy - HH); p.lineTo(cx, cy + HH); } p.stroke();
      p.setLineDash([]);
      p.lineWidth = 3; p.strokeRect(cx - HW, cy - HH, HW * 2, HH * 2);
      p.lineWidth = 1; p.strokeRect(cx - HW + 5, cy - HH + 5, HW * 2 - 10, HH * 2 - 10);
    });

    s.stars.forEach((star, i) => {
      const turn = upright && i ? Math.PI : 0;
      const p = at(star.x, star.y);
      // Score where no button covers it, readable from that player's side
      const side = i ? 1 : -1;
      const c = upright ? at(side * (DUEL.halfW - 56), -side * (DUEL.halfH - 76)) : at(side * 68, 62 - DUEL.halfH);
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(turn);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
      ctx.font = `900 ${88 * k}px ${FONT}`; ctx.fillText(String(star.score), 0, 0);
      // Marks of the series: round for player 1, diamond for player 2
      const q = Math.max(6, 13 * k), my = upright ? -60 * k : 58 * k + q * 0.4;
      ctx.fillStyle = i ? BLUE : RED; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); if (i) { ctx.moveTo(0, my - q * 1.25); ctx.lineTo(q * 1.25, my); ctx.lineTo(0, my + q * 1.25); ctx.lineTo(-q * 1.25, my); ctx.closePath(); } else ctx.arc(0, my, q, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.restore();
      let near = null, gap = Infinity;
      for (const q of s.comets) { const d = Math.hypot(q.x - star.x, q.y - star.y); if (d < gap) { gap = d; near = at(q.x, q.y); } }
      drawStar(p.x, p.y, star.radius * k, i, { ...star, up: turn, hungry: Math.max(0, 1 - (gap - star.radius) / 90), glad: s.winner === i ? 1 : 0, look: near ? Math.atan2(near.y - p.y, near.x - p.x) : 0 }, dt);
    });
    const ahead = frozen || s.winner !== null ? 0 : rest;
    for (const c of s.comets) {
      const p = at(c.x + c.vx * ahead, c.y + c.vy * ahead);
      const v = upright ? [c.vy, -c.vx] : [c.vx, c.vy];
      drawComet(p.x, p.y, DUEL.cometRadius * k * Math.min(1, c.age * 4), v[0], v[1], c.kind, 0.6);
    }
    drawEffects(at, k, dt);
    if (upright) { drawBanner(cy + HH * 0.24, 0, dt / 2); drawBanner(cy - HH * 0.24, Math.PI, dt / 2); } else drawBanner(cy + HH * 0.72, 0, dt);

    const size = Math.max(14, Math.min(24, 26 * k));
    s.stars.forEach((star, i) => {
      const turn = upright && i ? Math.PI : 0;
      const width = (upright ? DUEL.halfH : DUEL.halfW - DUEL.starX) * 2 * k - 28;
      if (lines[i].length) {
        const p = upright ? at((i ? 1 : -1) * linesAt, 0) : at(star.x, 128);
        write(lines[i], p.x, p.y, width, turn, size);
      }
      if (legend) {
        const p = upright ? at((i ? 1 : -1) * 42, 0) : at(star.x, -172);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(turn);
        legend.forEach(([kind, name, value], n) => {
          const x = (n - 1) * width * 0.31;
          drawComet(x, 0, Math.max(8, DUEL.cometRadius * k), 0, 1, kind, 0.1);
          ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `700 ${Math.max(14, size * 0.8)}px ${TEXT}`; ctx.fillText(`${name} ${value}`, x, size * 1.6);
        });
        ctx.restore();
      }
    });
  }

  return {
    resize, reset, solo, duel, burst, note,
    gulp: (i) => { gulp[i] = 1; },
    hasDrop: () => drops.length > 0,
    shake: (v) => { shake = Math.max(shake, v); },
    /** Big words in the sky. `more` is a smaller second line; `wait` lets the one before finish. */
    announce: (text, seconds = 1.8, { more = '', wait = false } = {}) => {
      const next = { text, more, life: seconds };
      if (wait && banner) queue.push(next); else { banner = next; if (!text) queue.length = 0; }
    },
    planet: (context, x, y, r, kind) => drawPlanet(context, x, y, r, kind),
    /** Small pictures for the help card, drawn with the same brushes. */
    sample(context, key) {
      const own = ctx, was = [...lids], calm = still;
      ctx = context; still = true; look = LOOKS.calm; lids.fill(1);
      if (key === 'help1') drawStar(26, 22, 10, 0, { awake: true, color: look.sun, energy: 1, ray: 0.7 }, 0);
      else if (key === 'help2') { drawComet(13, 27, 9, -1, 0.5); drawMoon(41, 15, 7.5, 0, 1, false, 2.4, true); }
      else if (key === 'help3') drawMoon(26, 33, 8, 120, 0.5, true, 1.6);
      else if (key === 'help4') drawPlayer(26, 22, 9, 0.68);
      else if (key === 'help5') drawGate(26, 22, 14, 'rain', 0.8);
      else if (key === 'help6') { ctx.translate(8, 6); ctx.scale(1.5, 1.5); ctx.fillStyle = RED; ctx.strokeStyle = INK; ctx.lineWidth = 2; const heart = new Path2D('M12 20C-3 10 3 1 8 2q3 .4 4 3.500Q13 2.400 16 2c5-1 11 8-4 18z'); ctx.fill(heart); ctx.stroke(heart); }
      else for (const i of [0, 1]) drawStar(12.5 + i * 27, 22, 6.2, i, { awake: true, ray: 0.7, look: i ? Math.PI : 0, energy: 1 }, 0);
      ctx = own; still = calm; lids[0] = was[0]; lids[1] = was[1];
    },
    dizzy: (star) => { if (star) dizzy = 0.9; },
    /** The big moment: old moons dive in, the new sky opens from the gate. */
    nova(e) {
      wipe = { t: 0, ax: e.x, ay: e.y };
      dives = e.moons.map((m, i) => ({ ...m, t: -i * 0.12 }));
      drops = []; joy = 2; gulp[0] = 1;
      burst(0, 0, 34, LOOKS[e.from].sun); burst(e.x, e.y, 14, CREAM);
    },
    glad: () => { joy = 1.6; },
    setStill: (v) => { still = v; },
    isUpright: () => h > w,
    colors: { INK, RED, BLUE, YELLOW, CREAM },
  };
}
