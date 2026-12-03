// The circuit: a closed Catmull-Rom loop through the control points, sampled into a dense
// polyline with cumulative lengths, so the game can ask "where on the track is this point?"
// and "how far along am I?" every step. Progress is windowed around the last known sample,
// which also stops a car cutting across the infield from gaining progress it did not earn.

import { TRACK } from './config.js';

/** Samples per control-point span: the loop comes out near 700 points, ~5 px apart. */
const SAMPLES_PER_SPAN = 70;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleLoop(points) {
  const n = points.length;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s += 1) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
    }
  }
  return pts;
}

function buildTrack() {
  const pts = sampleLoop(TRACK.points);
  const n = pts.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[n];
  // Heading (radians) at each sample, from the chord to the next sample.
  const heading = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  // Curvature ahead: |heading change| over the next 14 samples, as a 0..1 tightness.
  const curve = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let turn = 0;
    for (let k = 0; k < 14; k += 1) {
      let d = heading[(i + k + 1) % n] - heading[(i + k) % n];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turn += Math.abs(d);
    }
    curve[i] = Math.min(1, turn / 1.1);
  }
  // Start/finish: the sample nearest the configured start point.
  let startIndex = 0;
  let startDist = Infinity;
  for (let i = 0; i < n; i += 1) {
    const d = Math.hypot(pts[i][0] - TRACK.startPoint[0], pts[i][1] - TRACK.startPoint[1]);
    if (d < startDist) {
      startDist = d;
      startIndex = i;
    }
  }
  return { pts, n, cum, length, heading, curve, startIndex };
}

const T = buildTrack();

/** Distance from (x, y) to the centreline, and the nearest sample index. */
export function nearestOnTrack(x, y, hint = -1) {
  let best = -1;
  let bestD = Infinity;
  if (hint >= 0) {
    // Windowed search first: cars move a few samples per step, and a window keeps a
    // shortcut across the infield from ever counting as progress.
    for (let k = -48; k <= 48; k += 1) {
      const i = (hint + k + T.n) % T.n;
      const p = T.pts[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD < 120 * 120) return { index: best, dist: Math.sqrt(bestD) };
  }
  for (let i = 0; i < T.n; i += 1) {
    const p = T.pts[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function trackLength() {
  return T.length;
}

export function trackPoints() {
  return T.pts;
}

export function trackCount() {
  return T.n;
}

export function trackHeading(i) {
  return T.heading[((i % T.n) + T.n) % T.n];
}

export function trackCurve(i) {
  return T.curve[((i % T.n) + T.n) % T.n];
}

export function trackPoint(i) {
  return T.pts[((i % T.n) + T.n) % T.n];
}

/** Distance along the loop (px) of sample i, measured from sample 0. */
export function trackDistance(i) {
  return T.cum[((i % T.n) + T.n) % T.n];
}

export function startIndex() {
  return T.startIndex;
}

/** Distance along the loop from the start/finish line to sample i (0..length). */
export function distanceFromStart(i) {
  const d = T.cum[((i % T.n) + T.n) % T.n] - T.cum[T.startIndex];
  return d < 0 ? d + T.length : d;
}
