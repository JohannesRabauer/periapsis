import test from 'node:test';
import assert from 'node:assert/strict';
import { soloLayout } from '../public/js/layout.js';

const sizes = [[360, 640], [390, 844], [844, 390], [1440, 900], [1024, 768], [768, 1024], [1180, 820], [1366, 1024], [800, 800], [820, 760], [320, 568], [667, 375]];

test('texts never share space with the arena, at any screen shape', () => {
  for (const [w, h] of sizes) for (const edge of [16, 60]) {
    const { view, box } = soloLayout({ w, h, hudBottom: 92, edge, column: 230, textHeight: 150 });
    const name = `${w}x${h}`;
    const x = Math.max(box.left, Math.min(view.x, box.left + box.width)), y = Math.max(box.top, Math.min(view.y, box.top + box.height));
    assert.ok(Math.hypot(x - view.x, y - view.y) > view.r + 4, `${name}: text touches the arena`);
    assert.ok(view.x - view.r >= 0 && view.x + view.r <= w && view.y - view.r >= 0 && view.y + view.r <= h, `${name}: arena leaves the screen`);
    assert.ok(box.left >= 0 && box.top >= 92 && box.top + box.height <= h, `${name}: texts leave the screen`);
    assert.ok(w > h ? box.width >= 229 : box.height >= 149, `${name}: too little room for texts`);
  }
});

test('the arena stays as large as before on phones and wide screens', () => {
  for (const [w, h] of [[360, 640], [390, 844], [844, 390], [1440, 900]]) {
    assert.ok(soloLayout({ w, h, hudBottom: 86, edge: 16, column: 220, textHeight: 140 }).view.r >= Math.min(w, h) / 2 - 7);
  }
});
