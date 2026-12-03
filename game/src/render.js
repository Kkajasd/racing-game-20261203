// The painter: grass, asphalt, curbs and cars on one canvas, plus the HUD and the screens.
// The playfield is a fixed 1280x720 logical area scaled to the window; decorations are seeded,
// so the same seed always paints the same circuit.

import { BEST_KEY, CAR, FIELD, FONT, KMH_PER_PXS, PALETTE, RACE_LAPS, TRACK } from './config.js';
import { createRandom } from './random.js';
import { distanceFromStart, startIndex, trackCount, trackCurve, trackHeading, trackLength, trackPoint, trackPoints } from './track.js';

export const SCREEN_TITLE = 0;
export const SCREEN_COUNTDOWN = 1;
export const SCREEN_PLAY = 2;
export const SCREEN_PAUSED = 3;
export const SCREEN_FINISHED = 4;

const HALF = TRACK.width / 2;

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, seed = 1) {
  const ctx = canvas.getContext('2d');
  const decor = buildDecor(createRandom(seed * 7919 + 13));

  /** Trees, speckles and tyre stacks, placed once from the seed. */
  function buildDecor(random) {
    const trees = [];
    const speckles = [];
    const pts = trackPoints();
    const n = pts.length;
    // A tree is clear of the asphalt when its distance to every nearby centreline sample
    // is well outside the track; check against every 8th sample (cheap, still strict).
    function clearOfTrack(x, y, margin) {
      for (let i = 0; i < n; i += 8) {
        const p = pts[i];
        if (Math.abs(p[0] - x) < margin + 40 && Math.abs(p[1] - y) < margin + 40) {
          if (Math.hypot(p[0] - x, p[1] - y) < margin) return false;
        }
      }
      return true;
    }
    let guard = 0;
    while (trees.length < 46 && guard < 600) {
      guard += 1;
      const x = 40 + random() * (FIELD.width - 80);
      const y = 40 + random() * (FIELD.height - 80);
      if (clearOfTrack(x, y, HALF + 26)) trees.push({ x, y, r: 13 + random() * 12 });
    }
    for (let i = 0; i < 260; i += 1) {
      speckles.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 1 + random() * 2.2 });
    }
    // Tyre stacks guard the outside of the two tightest corners.
    const stacks = [];
    for (const at of [0.31, 0.62]) {
      const idx = Math.floor(trackCount() * at);
      const p = trackPoint(idx);
      const h = trackHeading(idx);
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      for (let k = -1; k <= 1; k += 1) {
        stacks.push({ x: p[0] + nx * (HALF + 22) + Math.cos(h) * k * 22, y: p[1] + ny * (HALF + 22) + Math.sin(h) * k * 22 });
      }
    }
    return { trees, speckles, stacks };
  }

  function drawTrack() {
    const pts = trackPoints();
    const n = pts.length;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Asphalt edge, then the asphalt itself.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK.width + 10;
    path();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width;
    path();
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = PALETTE.edgeLine;
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= n; i += 1) {
        const p = pts[i % n];
        const h = trackHeading(i);
        const x = p[0] - Math.sin(h) * side * (HALF - 5);
        const y = p[1] + Math.cos(h) * side * (HALF - 5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Red/white curbs where the circuit bends hardest: short segments hugging each edge,
    // alternating colour every few samples so they read as a kerb, not a barcode.
    ctx.lineWidth = 8;
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i += 1) {
        if (trackCurve(i) < 0.5) continue;
        const p = pts[i];
        const q = pts[(i + 1) % n];
        const h = trackHeading(i);
        const nx = -Math.sin(h);
        const ny = Math.cos(h);
        ctx.strokeStyle = Math.floor(i / 4) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
        ctx.beginPath();
        ctx.moveTo(p[0] + nx * side * (HALF - 1), p[1] + ny * side * (HALF - 1));
        ctx.lineTo(q[0] + nx * side * (HALF - 1), q[1] + ny * side * (HALF - 1));
        ctx.stroke();
      }
    }
    drawStartLine();
  }

  function drawStartLine() {
    const i = startIndex();
    const p = trackPoint(i);
    const h = trackHeading(i);
    const dx = Math.cos(h);
    const dy = Math.sin(h);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const cols = 8;
    const cellW = TRACK.width / cols;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111214' : '#f5f5f5';
        const cx = p[0] + dx * (r * 7 - 7) + nx * (-HALF + c * cellW);
        const cy = p[1] + dy * (r * 7 - 7) + ny * (-HALF + c * cellW);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(h);
        ctx.fillRect(0, 0, 7, cellW);
        ctx.restore();
      }
    }
  }

  function drawDecor() {
    // Grandstand beside the top straight, clear of the HUD panels.
    ctx.fillStyle = '#20242c';
    roundRect(ctx, 868, 20, 208, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#39404d';
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 16; c += 1) {
        ctx.fillStyle = ['#e5534b', '#f2c94c', '#4fc3f7', '#eef1f5'][(r + c) % 4];
        ctx.fillRect(876 + c * 12, 28 + r * 12, 8, 8);
      }
    }
    // Infield lettering.
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.font = `900 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('EMBER CIRCUIT', FIELD.width / 2, 400);
    ctx.restore();
    // Tyre stacks.
    for (const s of decor.stacks) {
      ctx.fillStyle = PALETTE.tire;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2e3238';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees.
    for (const t of decor.trees) {
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLight;
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Wheels.
    ctx.fillStyle = '#101216';
    for (const [wx, wy] of [[-12, -11], [10, -11], [-12, 11], [10, 11]]) {
      ctx.fillRect(wx - 5, wy - 3, 10, 6);
    }
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.fillStyle = car.dark;
    roundRect(ctx, -CAR.length / 2 + 3, -CAR.width / 2 + 3, 7, CAR.width - 6, 3);
    ctx.fill();
    // Cabin + windshield.
    ctx.fillStyle = '#1d2733';
    roundRect(ctx, -6, -7, 13, 14, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.85)';
    roundRect(ctx, 4, -6, 4, 12, 2);
    ctx.fill();
    // Nose stripe for the player, number for everyone.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -CAR.width / 2, 4, CAR.width);
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-11, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#11141b';
    ctx.font = `700 8px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number ?? '?'), -11, 0.5);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(state, player, position) {
    const lap = Math.min(player.lap, RACE_LAPS);
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap.
    panel(16, 14, 168, 64);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${lap}/${RACE_LAPS}`, 30, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(state.phase === 'finished' ? 'FINISHED' : 'EMBER CIRCUIT', 30, 66);
    // Top-centre: race time + best lap.
    panel(FIELD.width / 2 - 130, 14, 260, 64);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(fmtTime(state.raceTime), FIELD.width / 2, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`BEST LAP ${fmtTime(state.bestLap)}`, FIELD.width / 2, 66);
    // Top-right: position.
    panel(FIELD.width - 184, 14, 168, 64);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`P${position}`, FIELD.width - 100, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('OF 4', FIELD.width - 100, 66);
    // Bottom-right: speed.
    const kmh = Math.round(Math.abs(player.speed) * KMH_PER_PXS);
    panel(FIELD.width - 204, FIELD.height - 92, 188, 78);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), FIELD.width - 66, FIELD.height - 40);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('km/h', FIELD.width - 58, FIELD.height - 40);
    if (player.offTrack && state.phase === 'race') {
      ctx.fillStyle = '#ffb03a';
      ctx.font = `800 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOW!', FIELD.width - 110, FIELD.height - 100);
    }
    // Bottom-left: minimap.
    const mw = 190;
    const mh = 96;
    const mx = 16;
    const my = FIELD.height - mh - 14;
    panel(mx, my, mw, mh);
    const pts = trackPoints();
    const sx = (mw - 16) / FIELD.width;
    const sy = (mh - 16) / FIELD.height;
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i += 1) {
      const p = pts[i % pts.length];
      const x = mx + 8 + p[0] * sx;
      const y = my + 8 + p[1] * sy;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(mx + 8 + car.x * sx, my + 8 + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('MAKE.FUN  •  BEST RACING GAME', FIELD.width / 2, 218);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 92px ${FONT}`;
    ctx.fillText('EMBER CIRCUIT', FIELD.width / 2, 316);
    ctx.fillStyle = '#d5dae1';
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText('5 laps  •  4 cars  •  one champion', FIELD.width / 2, 360);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText('Press SPACE or click to race', FIELD.width / 2, 440);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → / A D steer    P pause', FIELD.width / 2, 486);
    if (best) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`Best race: ${fmtTime(best)}`, FIELD.width / 2, 528);
    }
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 20, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = n > 0 ? PALETTE.text : '#7ee787';
    ctx.font = `900 150px ${FONT}`;
    ctx.fillText(n > 0 ? String(n) : 'GO!', FIELD.width / 2, FIELD.height / 2 + 50);
  }

  function drawFinished(state) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7ee787';
    ctx.font = `900 84px ${FONT}`;
    ctx.fillText('FINISH!', FIELD.width / 2, 260);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(`Total time  ${fmtTime(state.totalTime)}`, FIELD.width / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 22px ${FONT}`;
    const laps = state.lapTimes.map((t, i) => `Lap ${i + 1}: ${fmtTime(t)}`).join('    ');
    ctx.fillText(laps || '', FIELD.width / 2, 376);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`Best lap  ${fmtTime(state.bestLap)}`, FIELD.width / 2, 420);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('Press SPACE to race again', FIELD.width / 2, 500);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('P or Esc to resume', FIELD.width / 2, FIELD.height / 2 + 48);
  }

  function draw(state, screen, best, position) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    const ox = (w - FIELD.width * scale) / 2;
    const oy = (h - FIELD.height * scale) / 2;
    ctx.fillStyle = '#0e1218';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    // Grass with mow stripes and speckles.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.grassLight;
    for (let y = 0; y < FIELD.height; y += 120) ctx.fillRect(0, y, FIELD.width, 60);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (const s of decor.speckles) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    drawTrack();
    drawDecor();
    const player = state.cars.find((c) => c.isPlayer);
    const sorted = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) drawCar(car);
    drawHud(state, player, position);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_FINISHED) drawFinished(state);
    ctx.restore();
  }

  return { draw };
}
