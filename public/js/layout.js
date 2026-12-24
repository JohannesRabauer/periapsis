// Where the round arena goes, so that texts only ever use space beside it. No DOM access.

/**
 * w, h: screen. hudBottom: lower end of the score. edge: left margin including the safe area.
 * column: text width wanted beside the arena (landscape).
 * textHeight: height of goals and hint together (portrait).
 * Returns the circle and the box that is free for texts.
 */
export function soloLayout({ w, h, hudBottom, edge, column, textHeight, bottom = 14 }) {
  const pad = 6, gap = 14;
  if (w > h) {
    const left = edge + column + gap;
    const r = Math.max(60, Math.min(h / 2 - pad, (w - left - pad) / 2));
    const x = Math.max(w / 2, left + r); // centred if the column fits beside it, else moved right
    return {
      view: { x: Math.round(x), y: Math.round(h / 2), r: Math.floor(r) },
      box: { left: edge, top: hudBottom + gap, width: Math.floor(Math.min(x - r - gap - edge, column * 1.4)), height: Math.floor(h - hudBottom - gap - bottom) },
    };
  }
  const free = textHeight + bottom + gap;
  const r = Math.max(60, Math.min(w / 2 - pad, (h - hudBottom - free) / 2));
  const y = Math.min(h - free - r, Math.max(hudBottom + r, h / 2 + 7));
  const width = Math.min(w * 0.92, 460), top = Math.ceil(y + r + gap);
  return {
    view: { x: Math.round(w / 2), y: Math.floor(y), r: Math.floor(r) },
    box: { left: Math.round((w - width) / 2), top, width: Math.floor(width), height: Math.floor(h - top - bottom) },
  };
}
