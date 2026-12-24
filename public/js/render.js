// Draws the sky like a printed almanac page: blue stock, navy ink, a red sun.
import { RULES, predict, previewSeconds, momentum, moonValue, dropPath } from './solo.js';
import { DUEL } from './duel.js';

export const INK = '#17233f';
const STOCK = '#a9c8ce', SKY = '#d3e4df', CREAM = '#fff6e2', RED = '#dd4a2f', BLUE = '#4a69bd', YELLOW = '#f6b92d';
const FONT = 'Rockwell, "Rockwell Nova", "Roboto Slab", "Noto Serif", Cambria, serif';
const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, paper = null;
  let still = false; // prefers-reduced-motion
  let clock = 0;
  const lids = [0, 0]; // eased 0 = asleep, 1 = awake
  const gulp = [0, 0];
  let shake = 0, banner = null, drops = [], dropsAt = 0;
  let trail = [], moonTrails = new Map(), flecks = [], notes = [];

  function resize() {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    paper = null;
  }

  function reset() { trail = []; moonTrails = new Map(); flecks = []; notes = []; lids.fill(0); gulp.fill(0); shake = 0; banner = null; drops = []; }

  // ---- paper ----
  function makePaper(key, paint) {
    if (paper?.key === key) return paper.image;
    const image = document.createElement('canvas');
    image.width = canvas.width; image.height = canvas.height;
    const p = image.getContext('2d');
    p.scale(dpr, dpr);
    p.fillStyle = STOCK;
    p.fillRect(0, 0, w, h);
    paint(p);
    // Print grain
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = Math.min(5000, (w * h) / 130);
    for (let i = 0; i < count; i++) {
      p.fillStyle = i % 3 ? 'rgba(255,246,226,.28)' : 'rgba(23,35,63,.09)';
      const q = 0.5 + rnd() * 1.1;
      p.fillRect(rnd() * w, rnd() * h, q, q);
    }
    paper = { key, image };
    return image;
  }

  function background(key, paint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = STOCK;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const push = still ? 0 : shake * 9;
    ctx.setTransform(dpr, 0, 0, dpr, Math.sin(clock * 71) * push * dpr, Math.cos(clock * 83) * push * dpr);
    ctx.drawImage(makePaper(key, paint), 0, 0, w, h);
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
    p.fillStyle = SKY;
    p.beginPath(); p.arc(cx, cy, R, 0, TAU); p.fill();
    p.strokeStyle = INK;
    p.globalAlpha = 0.16;
    p.lineWidth = 1;
    for (const q of [0.27, 0.45, 0.63, 0.81]) { p.beginPath(); p.arc(cx, cy, R * q, 0, TAU); p.stroke(); }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      p.beginPath(); p.moveTo(cx + Math.cos(a) * R * 0.27, cy + Math.sin(a) * R * 0.27);
      p.lineTo(cx + Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93); p.stroke();
    }
    p.globalAlpha = 0.3; p.fillStyle = INK;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, q = Math.sqrt(rnd()) * 0.9 * R;
      tinyStar(p, cx + Math.cos(a) * q, cy + Math.sin(a) * q, 1.4 + rnd() * 2.6);
    }
    p.globalAlpha = 1;
    // The rim: this is where the sky ends.
    const band = Math.max(5, R * 0.024);
    p.strokeStyle = INK;
    p.lineWidth = 2.5; p.beginPath(); p.arc(cx, cy, R, 0, TAU); p.stroke();
    p.lineWidth = 1; p.beginPath(); p.arc(cx, cy, R - band, 0, TAU); p.stroke();
    for (let i = 0; i < 120; i++) {
      if (i % 2) continue;
      p.fillStyle = INK;
      p.beginPath(); p.arc(cx, cy, R, (i / 120) * TAU, ((i + 1) / 120) * TAU);
      p.arc(cx, cy, R - band, ((i + 1) / 120) * TAU, (i / 120) * TAU, true); p.fill();
    }
  }

  // ---- characters ----
  function drawStar(x, y, R, i, { awake, tired = false, look = 0, up = 0, energy = null, shock = 0, ray = 1 }, dt) {
    lids[i] += ((awake ? 1 : 0) - lids[i]) * Math.min(1, dt * 16);
    gulp[i] = Math.max(0, gulp[i] - dt * 2.5);
    const open = lids[i];
    const color = i ? BLUE : RED;
    const size = R * (1 + (still ? 0 : gulp[i] * 0.13 + Math.sin(clock * 2) * 0.012 * (1 - open)));
    ctx.save();
    ctx.translate(x, y);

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
    ctx.lineWidth = Math.max(1.2, R * 0.05); ctx.lineJoin = 'round';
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
    ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.fill(); ctx.stroke();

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
        ctx.beginPath(); ctx.arc(ex + Math.cos(look - up) * u * 0.08, ey + Math.sin(look - up) * u * 0.09, u * 0.1, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(ex, ey - u * (0.05 + 0.16 * open), u * 0.25, 1.25 * Math.PI, 1.75 * Math.PI); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, -u * 0.05); ctx.quadraticCurveTo(u * 0.14, u * 0.16, -u * 0.02, u * 0.17); ctx.stroke();
    if (open > 0.4) { // breathing in
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, u * 0.47, u * 0.13, u * 0.17 * open, 0, 0, TAU); ctx.fill();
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
          ctx.font = `700 ${Math.max(8, u * (0.25 + f * 0.25))}px ${FONT}`;
          ctx.fillText('z', u * (1.15 + f * 0.5), -u * (1 + f * 0.8));
        }
      }
      ctx.globalAlpha = 1;
    }
    if (energy !== null) { // how rested the star is
      ctx.rotate(-up);
      const q = R * 1.9;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(23,35,63,.2)'; ctx.lineWidth = Math.max(4, R * 0.15);
      ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.stroke();
      ctx.strokeStyle = tired ? INK : color;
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
    ctx.lineWidth = Math.max(1.3, r * 0.13);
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
    if (kind === 'gold') {
      ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.lineWidth = r * 0.25; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = `800 ${r * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3', 0, r * 0.08);
    }
    ctx.restore();
  }

  function drawIce(x, y, r) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(still ? 0.2 : clock * 0.5);
    ctx.fillStyle = '#f4fbff'; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, r * 0.13);
    ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i / 6) * TAU) * r * 1.25, Math.sin((i / 6) * TAU) * r * 1.25);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); ctx.lineTo(-Math.cos(a) * r * 0.75, -Math.sin(a) * r * 0.75); }
    ctx.stroke();
    ctx.restore();
  }

  function drawMoon(x, y, r, value, s, falls) {
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0.7, 0.7 + Math.PI); ctx.arc(x + r * 0.22, y - r * 0.26, r * 0.62, 0.7 + Math.PI, 0.7, true); ctx.fill();
    if (value < 10) return;
    const size = Math.max(11, 25 * s), text = String(Math.round(value));
    if (!falls) { label(text, x, y - r - 8, size); return; }
    // Hold now and this one drops into the star
    ctx.font = `700 ${size * 1.1}px ${FONT}`;
    const wide = ctx.measureText(text).width + 12, high = size * 1.5;
    ctx.fillStyle = YELLOW; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.rect(x - wide / 2, y - r - 6 - high, wide, high); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - r - 5 - high / 2);
  }

  function label(text, x, y, size, color = INK) {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = SKY; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  function drawPlayer(x, y, r, swing, kind = 'wanderer') {
    // Momentum left, as a ring that empties
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(2.5, r * 0.3);
    ctx.strokeStyle = 'rgba(23,35,63,.2)';
    ctx.beginPath(); ctx.arc(x, y, r * 1.95, 0, TAU); ctx.stroke();
    ctx.strokeStyle = RED;
    if (swing < 0.5) { ctx.setLineDash([r * 0.3, r * 0.2]); ctx.lineWidth *= 1.5; }
    ctx.beginPath(); ctx.arc(x, y, r * 1.95, -Math.PI / 2, -Math.PI / 2 + TAU * swing); ctx.stroke();
    ctx.setLineDash([]);
    drawPlanet(ctx, x, y, r, kind);
  }

  function drawPlanet(ctx, x, y, r, kind) {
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
    else { ctx.moveTo(-r * 0.7, -r * 0.35); ctx.lineTo(0, -r * 0.8); ctx.lineTo(0, r * 0.05); ctx.moveTo(r * 0.7, -r * 0.35); ctx.lineTo(r * 0.12, -r * 0.8); ctx.lineTo(r * 0.12, r * 0.05); }
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.5, 0, 0, Math.PI); ctx.stroke();
    ctx.restore();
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
      ctx.fillRect(p.x - q / 2, p.y - q / 2, q, q);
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
    ctx.globalAlpha = 1;
    flecks = flecks.filter((f) => f.life > 0);
    notes = notes.filter((n) => n.life > 0);
  }

  function drawBanner(y, turn, dt) {
    if (!banner) return;
    banner.life -= dt;
    if (banner.life <= 0) { banner = null; return; }
    const size = Math.max(19, Math.min(38, Math.min(w, h) * 0.05));
    ctx.save();
    ctx.globalAlpha = Math.min(1, banner.life * 3);
    ctx.translate(w / 2, y); ctx.rotate(turn);
    let q = size;
    ctx.font = `800 ${q}px ${FONT}`;
    const wide = ctx.measureText(banner.text).width;
    if (wide > w * 0.8) q *= (w * 0.8) / wide;
    label(banner.text, 0, 0, q);
    ctx.restore();
  }

  // ---- one player ----
  function solo(s, view, dt, { rest = 0, frozen = false, demo = false, you = '', showPaths = true } = {}) {
    clock += dt;
    const k = view.r / RULES.arena;
    const at = (x, y) => ({ x: view.x + x * k, y: view.y + y * k });
    background(`solo ${w} ${h} ${view.x} ${view.y} ${view.r}`, (p) => printSkyDisc(p, view.x, view.y, k));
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
    if (!s.over && !demo && showPaths) {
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

    const eye = pos(s.body);
    drawStar(view.x, view.y, s.star.radius * k, 0, { awake: s.awake, ray: Math.min(1, 55 / s.star.radius), look: Math.atan2(eye.y - view.y, eye.x - view.x) }, dt);
    for (const c of s.comets) {
      const p = pos(c), left = 1 - c.age / c.life;
      const grow = Math.min(1, c.age * 3 + (frozen ? 1 : 0));
      const q = Math.max(6, RULES.cometRadius * k) * grow * (left < 0.2 ? 0.6 + left * 2 : 1);
      if (c.kind === 'twin') drawComet(p.x + q * 1.1, p.y - q * 0.9, q * 0.85, c.vx || 1, c.vy, 'plain', left);
      drawComet(p.x, p.y, c.kind === 'giant' ? q * 1.6 : q, c.vx || 1, c.vy, 'plain', left);
    }
    for (const c of s.ice) { const p = pos(c); drawIce(p.x, p.y, Math.max(8, c.r * k)); }
    for (const m of s.moons) { const p = pos(m); drawMoon(p.x, p.y, Math.max(5, m.r * k * 1.1), demo ? 0 : moonValue(m), k, !s.over && drops.some((d) => d.id === m.id)); }
    const p = pos(s.body);
    drawPlayer(p.x, p.y, Math.max(8, s.body.r * k), momentum(s), s.planet);
    if (you) label(you, p.x, p.y - Math.max(8, s.body.r * k) * 2 - 12, 15);
    if (s.over && !demo) {
      ctx.strokeStyle = RED; ctx.lineWidth = 4;
      for (const q of [1, 1.45]) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(24, 60 * k) * q, 0, TAU); ctx.stroke(); }
    }
    drawEffects(at, k, dt);
    drawBanner(view.y - view.r * 0.6, 0, dt);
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
      ctx.font = `${i ? 500 : 700} ${q}px ${FONT}`;
      const wide = ctx.measureText(text).width;
      if (wide > width) { q *= width / wide; ctx.font = `${i ? 500 : 700} ${q}px ${FONT}`; }
      ctx.fillText(text, 0, top);
      top += size * 1.4;
    });
    ctx.restore();
  }

  function duel(s, dt, { rest = 0, frozen = false, lines = [[], []], linesAt = 118, legend = null } = {}) {
    clock += dt;
    const { upright, k, cx, cy } = duelView();
    shake = Math.max(0, shake - dt * 3);
    const at = upright ? (x, y) => ({ x: cx + y * k, y: cy - x * k }) : (x, y) => ({ x: cx + x * k, y: cy + y * k });
    const HW = (upright ? DUEL.halfH : DUEL.halfW) * k, HH = (upright ? DUEL.halfW : DUEL.halfH) * k;
    background(`duel ${w} ${h}`, (p) => {
      p.fillStyle = SKY; p.fillRect(cx - HW, cy - HH, HW * 2, HH * 2);
      for (const [i, color] of [[0, 'rgba(221,74,47,.13)'], [1, 'rgba(74,105,189,.17)']]) {
        p.fillStyle = color;
        if (upright) p.fillRect(cx - HW, i ? cy - HH : cy, HW * 2, HH);
        else p.fillRect(i ? cx : cx - HW, cy - HH, HW, HH * 2);
      }
      p.save(); p.beginPath(); p.rect(cx - HW, cy - HH, HW * 2, HH * 2); p.clip();
      p.strokeStyle = INK; p.globalAlpha = 0.15; p.lineWidth = 1;
      for (const x of [-DUEL.starX, DUEL.starX]) for (const q of [130, 190, 250]) { const c = at(x, 0); p.beginPath(); p.arc(c.x, c.y, q * k, 0, TAU); p.stroke(); }
      p.restore();
      p.strokeStyle = INK; p.setLineDash([3, 7]); p.lineWidth = 2;
      p.beginPath(); if (upright) { p.moveTo(cx - HW, cy); p.lineTo(cx + HW, cy); } else { p.moveTo(cx, cy - HH); p.lineTo(cx, cy + HH); } p.stroke();
      p.setLineDash([]);
      p.lineWidth = 2.5; p.strokeRect(cx - HW, cy - HH, HW * 2, HH * 2);
      p.lineWidth = 1; p.strokeRect(cx - HW + 5, cy - HH + 5, HW * 2 - 10, HH * 2 - 10);
    });

    s.stars.forEach((star, i) => {
      const turn = upright && i ? Math.PI : 0;
      const p = at(star.x, star.y);
      // Score where no button covers it, readable from that player's side
      const side = i ? 1 : -1;
      const c = upright ? at(side * (DUEL.halfW - 62), -side * (DUEL.halfH - 62)) : at(side * 68, 62 - DUEL.halfH);
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(turn);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
      ctx.font = `800 ${88 * k}px ${FONT}`; ctx.fillText(String(star.score), 0, 0);
      ctx.restore();
      let near = null, gap = Infinity;
      for (const q of s.comets) { const d = Math.hypot(q.x - star.x, q.y - star.y); if (d < gap) { gap = d; near = at(q.x, q.y); } }
      drawStar(p.x, p.y, star.radius * k, i, { ...star, up: turn, look: near ? Math.atan2(near.y - p.y, near.x - p.x) : 0 }, dt);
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
          ctx.font = `600 ${size * 0.8}px ${FONT}`; ctx.fillText(`${name} ${value}`, x, size * 1.6);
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
    announce: (text, seconds = 1.8) => { banner = { text, life: seconds }; },
    planet: (context, size, kind) => drawPlanet(context, size / 2, size / 2, size * 0.29, kind),
    setStill: (v) => { still = v; },
    isUpright: () => h > w,
    colors: { INK, RED, BLUE, YELLOW, CREAM },
  };
}
