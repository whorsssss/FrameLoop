"use strict";
// Equal arc-length spacing keeps the fit independent of pointer sampling rate.
function smoothStroke(points, width) {
  if (points.length < 3) return points;
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const arc = [0];
  for (let i = 1; i < points.length; i++)
    arc.push(arc[i - 1] + distance(points[i], points[i - 1]));
  const length = arc.at(-1);
  if (length < 3) return [points[0], points.at(-1)];
  const count = Math.min(4096, Math.max(2, Math.ceil(length / 2.5))),
    step = length / count;
  const uniform = [points[0]];
  for (let i = 1, j = 1; i < count; i++) {
    const s = i * step;
    while (j < arc.length - 1 && arc[j] < s) j++;
    const t = (s - arc[j - 1]) / Math.max(1e-8, arc[j] - arc[j - 1]);
    uniform.push(points[j].map((v, k) => points[j - 1][k] * (1 - t) + v * t));
  }
  uniform.push(points.at(-1));
  const sigma = Math.min(length * 0.135, 18 + Math.min(width, 12) * 1.2);
  const radius = Math.ceil((2.5 * sigma) / step);
  const fit = uniform.map((point, i) => {
    if (i === 0 || i === count) return point;
    const n = Math.min(count, radius);
    let total = 0,
      x = 0,
      y = 0;
    for (let j = -n; j <= n; j++) {
      const w = Math.exp(-0.5 * ((j * step) / sigma) ** 2);
      const k = i + j,
        point =
          k < 0
            ? uniform[-k].map((v, a) => 2 * uniform[0][a] - v)
            : k > count
              ? uniform[2 * count - k].map((v, a) => 2 * uniform[count][a] - v)
              : uniform[k];
      x += point[0] * w;
      y += point[1] * w;
      total += w;
    }
    return [x / total, y / total];
  });
  // Keep the major bends, including loops, and both exact endpoints.
  let keep = new Set([0, count]),
    stack = [[0, count]];
  const tolerance = Math.min(3.5, 1.55 + width * 0.18);
  while (stack.length) {
    const [i, j] = stack.pop(),
      [x, y] = fit[i],
      dx = fit[j][0] - x,
      dy = fit[j][1] - y;
    let max = tolerance,
      split = 0;
    for (let k = i + 1; k < j; k++) {
      const a = fit[k][0] - x,
        b = fit[k][1] - y,
        t = Math.max(
          0,
          Math.min(1, (a * dx + b * dy) / (dx * dx + dy * dy || 1)),
        );
      const dist = Math.hypot(a - t * dx, b - t * dy);
      if (dist > max) {
        max = dist;
        split = k;
      }
    }
    if (split) {
      keep.add(split);
      stack.push([i, split], [split, j]);
    }
  }
  return fit.filter((_, i) => keep.has(i));
}

// Sample at a fixed spatial interval so the pressure profile follows distance.
const brushCache = new WeakMap();
function brushGeometry(m) {
  const cached = brushCache.get(m);
  if (cached?.p === m.p && cached.t === m.t) return cached;
  const center = new Path2D(),
    ink = new Path2D(),
    points = [m.p[0]],
    arc = [0],
    t = m.t;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  center.moveTo(...points[0]);
  function cubic(b, c, d) {
    const a = points.at(-1);
    center.bezierCurveTo(...b, ...c, ...d);
    const n = Math.max(
      4,
      Math.min(2048, Math.ceil((dist(a, b) + dist(b, c) + dist(c, d)) / 1.7)),
    );
    for (let i = 1; i <= n; i++) {
      const f = i / n,
        u = 1 - f;
      const q = [0, 1].map(
        (k) =>
          u * u * u * a[k] +
          3 * f * u * u * b[k] +
          3 * f * f * u * c[k] +
          f * f * f * d[k],
      );
      const ds = dist(points.at(-1), q);
      if (ds < 0.001) continue;
      points.push(q);
      arc.push(arc.at(-1) + ds);
    }
  }
  function line(end, bend) {
    const a = points.at(-1),
      l = dist(a, end) || 1,
      offset = Math.min(l * 0.008, 1.8) * bend;
    const ctrl = (f) => {
      const p = mix(a, end, f);
      return [
        p[0] - ((end[1] - a[1]) * offset) / l,
        p[1] + ((end[0] - a[0]) * offset) / l,
      ];
    };
    cubic(ctrl(0.34), ctrl(0.71), end);
  }
  const p = m.p;
  if (m.k === "curve") cubic(p[1], p[2], p[3]);
  else if (m.k === "line") line(p[3], 0.68);
  else if (m.k === "rect") {
    const [x, y] = p[0],
      [u, v] = p[3],
      corners = [
        [x, y],
        [u, y],
        [u, v],
        [x, v],
      ];
    const r = Math.min(
      Math.abs(x - u) / 5,
      Math.abs(y - v) / 5,
      Math.max(3, t * 1.5),
    );
    function near(a, b) {
      return mix(a, b, r / (dist(a, b) || 1));
    }
    points[0] = near(corners[0], corners[1]);
    center.moveTo(...points[0]);
    for (let i = 1; i <= 4; i++) {
      const b = corners[i % 4];
      line(near(b, corners[i - 1]), i % 2 ? 0.7 : 1);
      cubic(b, b, near(b, corners[(i + 1) % 4]));
    }
    center.closePath();
  } else {
    // Clamped cubic B-spline: preserve endpoints and make curvature continuous across joins.
    if (p.length >= 2) {
      const knots = [p[0], p[0], ...p, p.at(-1), p.at(-1)];
      for (let i = 0; i < knots.length - 3; i++) {
        const b = knots[i + 1],
          c = knots[i + 2],
          d = knots[i + 3];
        cubic(
          mix(b, c, 1 / 3),
          mix(b, c, 2 / 3),
          c.map((v, k) => (b[k] + 4 * v + d[k]) / 6),
        );
      }
    }
  }
  const L = arc.at(-1),
    arrow = m.k === "arrow" || m.k === "curve";
  const radius = (f) => {
    const wave = Math.sin(Math.PI * f);
    if (m.k === "marker") return 2 * t * (0.85 + 0.15 * wave);
    if (m.k === "rect")
      return (
        0.51 *
        t *
        (1 +
          0.12 * Math.sin(8 * Math.PI * f) +
          0.07 * Math.sin(4 * Math.PI * f))
      );
    if (arrow)
      return (
        t *
        (0.105 + 0.73 * Math.pow(wave, 0.8)) *
        (1 + 0.08 * Math.sin(2 * Math.PI * f))
      );
    return (
      t *
      (0.15 + 0.47 * Math.pow(wave, 0.6)) *
      (1 + 0.13 * Math.sin(3 * Math.PI * f))
    );
  };
  const disk = (p, r) => {
    ink.moveTo(p[0] + r, p[1]);
    ink.arc(...p, r, 0, -Math.PI * 2, true);
    ink.closePath();
  };
  if (L < 1) disk(points[0], t * 0.5);
  else {
    const head = arrow ? Math.min(10 + t * 3.6, L * 0.38) : 0;
    const left = [],
      right = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(i + 1, points.length - 1)],
        l = dist(a, b) || 1;
      const [x, y] = points[i],
        r = radius(arc[i] / L),
        dx = ((a[1] - b[1]) * r) / l,
        dy = ((b[0] - a[0]) * r) / l;
      left.push([x + dx, y + dy]);
      right.push([x - dx, y - dy]);
    }
    ink.moveTo(...left[0]);
    for (const q of left) ink.lineTo(...q);
    for (const q of right.reverse()) ink.lineTo(...q);
    ink.closePath();
    disk(points[0], radius(0));
    if (!arrow) disk(points.at(-1), radius(1));
    if (arrow) {
      const tip = points.at(-1);
      let j = points.length - 2;
      while (j > 0 && L - arc[j] < head * 0.66) j--;
      const a = points[j],
        d = dist(a, tip) || 1,
        dx = ((tip[0] - a[0]) * head) / d,
        dy = ((tip[1] - a[1]) * head) / d;
      const q = (u, v) => [tip[0] - dx * u - dy * v, tip[1] - dy * u + dx * v];
      // A curved, pressure-tapered arrowhead aligned to the last section.
      ink.moveTo(...q(0, 0));
      ink.bezierCurveTo(...q(0.2, -0.2), ...q(0.62, -0.27), ...q(0.98, -0.49));
      ink.quadraticCurveTo(...q(1.1, -0.51), ...q(0.96, -0.36));
      ink.quadraticCurveTo(...q(0.76, -0.14), ...q(0.48, 0));
      ink.quadraticCurveTo(...q(0.76, 0.15), ...q(0.96, 0.39));
      ink.quadraticCurveTo(...q(1.06, 0.52), ...q(0.94, 0.47));
      ink.bezierCurveTo(...q(0.65, 0.28), ...q(0.17, 0.18), ...q(0, 0));
      ink.closePath();
    }
  }
  const g = { p: m.p, t, center, ink };
  brushCache.set(m, g);
  return g;
}
