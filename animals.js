// 雪地上的動物：每隻都有自己的需求，會看周圍的情況決定要做什麼，動作由骨架即時算出來
(() => {
  // 伺服器和每台裝置都跑這一份，從同一個狀態算出一樣的結果。改了行為要換版本。
  const VERSION = 'world-1', cv = window.document ? document.getElementById('animals') : null; let g = cv && cv.getContext('2d');
  if ((window.document && !g) || !window.PCKID_TREES) return;
  // 各家瀏覽器的 Math.sin 之類最後幾位數可能不同，久了動物就會走散；所以只用加減乘除和開根號自己算
  const { PI, sqrt, abs, min, max, sign } = Math;
  const sc = (x, q) => { if (!(x > -1e12 && x < 1e12)) return 0; const n = Math.round(x / (PI / 2)), v = x - n * 1.5707963267341256 - n * 6.077100506506192e-11, z = v * v, k = (((n + q) % 4) + 4) % 4, y = k % 2 ? 1 - z / 2 * (1 - z / 12 * (1 - z / 30 * (1 - z / 56 * (1 - z / 90 * (1 - z / 132 * (1 - z / 182)))))) : v * (1 - z / 6 * (1 - z / 20 * (1 - z / 42 * (1 - z / 72 * (1 - z / 110 * (1 - z / 156)))))); return k > 1 ? -y : y; };
  const sin = (x) => sc(x, 0), cos = (x) => sc(x, 1), hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
  const atan = (t) => { if (t < 0) return -atan(-t); if (t > 1) return PI / 2 - atan(1 / t); if (t > .4142135623730951) return PI / 4 + atan((t - 1) / (t + 1)); const z = t * t; let y = 0; for (let i = 25; i > 0; i -= 2) y = 1 / i - z * y; return t * y; };
  const atan2 = (y, x) => (x > 0 ? atan(y / x) : x < 0 ? atan(y / x) + (y < 0 ? -PI : PI) : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0);
  const exp = (x) => { if (x < -60) return 0; const n = Math.round(x / 0.6931471805599453), v = x - n * 0.6931471805599453; let y = 1; for (let i = 14; i > 0; i--) y = 1 + v / i * y; for (let i = 0; i < abs(n); i++) y = n > 0 ? y * 2 : y / 2; return y; };
  const soft = (x) => sqrt(x * sqrt(x)); // x 的 0.75 次方
  const R = (d) => d * PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => max(a, min(b, v));
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // 隨機數也有種子，放在世界的狀態裡
  let seed = 20261225; const dice = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rnd = (a = 1, b) => (b === undefined ? dice() * a : a + dice() * (b - a));
  const pick = (l) => l[Math.floor(rnd(l.length))], chance = (p) => dice() < p;
  const shuffle = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const noise = (t, s) => sin(t * 1.1 + s) * .5 + sin(t * 2.3 + s * 2.1) * .3 + sin(t * .47 + s * 3.7) * .5;
  const mid = (a, b, t = .5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const rot = (p, a, o = [0, 0], k = 1) => { const c = cos(a), s = sin(a); return [o[0] + k * (p[0] * c - p[1] * s), o[1] + k * (p[0] * s + p[1] * c)]; };

  /* ---------- 畫圖工具 ---------- */
  const blob = (pts, fill, al = 1) => {
    const n = pts.length; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
      g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    }
    g.fillStyle = fill; g.globalAlpha = al; g.fill(); g.globalAlpha = 1;
  };
  const ik = (a, c, l1, l2, s) => {
    const dx = c[0] - a[0], dy = c[1] - a[1], h = hypot(dx, dy) || 1, d = clamp(h, abs(l1 - l2) + .01, (l1 + l2) * .995);
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), m = sqrt(max(0, l1 * l1 - k * k)), ux = dx / h, uy = dy / h;
    return [a[0] + ux * k - uy * m * s, a[1] + uy * k + ux * m * s];
  };
  const fur = (n, L, [x0, y0, x1, y1], ang) => {
    if (!cv) return null; const p = new Path2D();
    for (let i = 0; i < n; i++) { const x = rnd(x0, x1), y = rnd(y0, y1), a = R(ang + rnd(-16, 16)), l = L * rnd(.6, 1.3); p.moveTo(x, y); p.lineTo(x + cos(a) * l, y + sin(a) * l); }
    return p;
  };
  const strokeFur = (p, c, al) => { g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = .7; g.lineCap = 'round'; g.stroke(p); g.globalAlpha = 1; };

  /* ---------- 立體骨架：x 前後（頭在 -x）、y 高度、z 左右；th 是身體朝向，0 向左、PI 向右 ---------- */
  const DIR = Array.from({ length: 16 }, (_, i) => [cos(i * PI / 8), sin(i * PI / 8)]);
  const MIX = new Map(), mix = (a, b, t) => { t = Math.round(clamp(t, 0, 1) * 24) / 24; const key = a + b + t; let v = MIX.get(key); if (!v) { if (MIX.size > 3000) MIX.clear(); MIX.set(key, v = blend(a, b, t)); } return v; }, blend = (a, b, t) => { const f = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), p = f(a), q = f(b); return '#' + p.map((v, i) => Math.round(clamp(lerp(v, q[i], t), 0, 255)).toString(16).padStart(2, '0')).join(''); };
  const smooth = (P, n = 2) => {
    const o = [], L = P.length; for (let i = 0; i < L - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(L - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; o.push(b.map((v, k) => .5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t2 + (3 * v - a[k] - 3 * c[k] + d[k]) * t3))); } }
    o.push(P[L - 1]); return o;
  };
  // 一串橢圓截面包出來的外形：從任何角度看都有厚度
  const LV = new Float64Array(512), LL = new Float64Array(512);
  const solid = (S, fill, al = 1) => {
    const N = S.length, D = DIR.length; g.beginPath();
    // 先沿整圈算好每個截面的支撐距離，再把相鄰兩截面包起來
    for (let j = 0; j < D; j++) { const ux = DIR[j][0], uy = DIR[j][1]; for (let i = 0; i < N; i++) { const q = S[i], m = q[2] * ux + q[3] * uy, n = q[4] * ux + q[5] * uy, l = Math.sqrt(m * m + n * n) || 1e-6; LL[i * D + j] = l; LV[i * D + j] = q[0] * ux + q[1] * uy + l; } }
    for (let i = 0; i < max(1, N - 1); i++) {
      for (let j = 0; j < D; j++) { const k = i + 1 < N && LV[(i + 1) * D + j] > LV[i * D + j] ? i + 1 : i, q = S[k], ux = DIR[j][0], uy = DIR[j][1], l = LL[k * D + j], m = (q[2] * ux + q[3] * uy) / l, n = (q[4] * ux + q[5] * uy) / l, x = q[0] + q[2] * m + q[4] * n, y = q[1] + q[3] * m + q[5] * n; if (j) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath();
    }
    g.globalAlpha = al; g.fillStyle = fill; g.fill(); g.globalAlpha = 1;
  };
  const ball = (p, r) => [p[0], p[1], r, 0, 0, r];
  const HAIR = Array.from({ length: 90 }, () => [rnd(), rnd(2 * PI), rnd(.5, 1.3)]);
  // 毛邊：沿著外形長出短毛，順著 (fx, fy) 的方向倒
  const hairs = (S, n, from, len, fx, fy, col, al, a0 = 0, a1 = 2 * PI, w = .75) => {
    g.beginPath(); for (let i = 0; i < n; i++) { const [t, f, l] = HAIR[(i + from) % 90], u = t * (S.length - 1), k = min(S.length - 2, Math.floor(u)), q = S[k].map((v, j) => lerp(v, S[k + 1][j], u - k)), an = a0 + (f / (2 * PI)) * (a1 - a0), x = (q[2] * cos(an) + q[4] * sin(an)), y = (q[3] * cos(an) + q[5] * sin(an)), h = hypot(x, y) || 1; g.moveTo(q[0] + x * .9, q[1] + y * .9); g.lineTo(q[0] + x * .9 + (x / h * .55 + fx) * len * l, q[1] + y * .9 + (y / h * .55 + fy) * len * l); }
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.globalAlpha = al; g.stroke(); g.globalAlpha = 1;
  };
  const frame = (a, px, yaw = 0) => {
    const c = cos(a.th + yaw), s = sin(a.th + yaw), c0 = cos(a.th), s0 = sin(a.th), r = R(a.rot), rc = cos(r), rs = sin(r);
    const v = (x, y, z = 0) => { const X = x * rc - y * rs; return [X * c + z * s, x * rs + y * rc, z * c - X * s]; };
    return { c, s, v, p: (x, y, z = 0) => { const q = v(x - px, y, z); return [q[0] + px * c0, q[1], q[2] - px * s0]; } };
  };
  // 脖子和頭可以自己轉，不必跟身體同方向
  const turnAt = (a, F, px, b, yaw) => { const N = frame(a, px, yaw), o = F.p(...b); return { c: N.c, s: N.s, v: N.v, p: (x, y, z = 0) => { const q = N.v(x - b[0], y - b[1], z - (b[2] || 0)); return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; } }; };

  const DEER = {
    k: 1, F: { root: [-21, -69], foot: -23, len: [21, 25, 24], rad: [8.5, 6.4, 4.4, 2.8, 2.4, 1.7, 2, 2.4], z: [7, 5.5] },
    H: { root: [31, -76], foot: 31, len: [27, 27, 31], rad: [13, 11, 7.2, 3.9, 2.6, 1.9, 2.1, 2.4], z: [6, 6] },
    sec: [[-36, -78, 7, 5], [-31, -77, 14, 9], [-22, -76, 20.5, 12], [-10, -75, 21, 13.5], [4, -73.5, 20, 13.5], [18, -75.5, 19.5, 13.5], [30, -78.5, 17.5, 13], [39, -79.5, 13, 11], [44.5, -79, 7.5, 6.5]],
    neck: [-24, -83], nose: [25.3, 4], A: [17, 31], duty: [.64, .36], lift: [10, 17], ph: [[.5, .75, 0, .25], [.12, .62, 0, .5]], fast: [45, 200],
  };
  const FOX = {
    k: .5, F: { root: [-14.5, -28], foot: -15.5, len: [9, 10.2, 10], rad: [4.4, 3.3, 2.1, 1.45, 1.25, 1.1, 1.25, 1.55], z: [3.4, 2.5] },
    H: { root: [18.5, -30], foot: 18, len: [11.5, 11.8, 12], rad: [6.4, 5.6, 3.6, 1.95, 1.4, 1.15, 1.25, 1.55], z: [3, 2.7] },
    sec: [[-22.5, -31.5, 4, 3], [-19, -31, 7.4, 5.2], [-13, -30.4, 9, 6.4], [-5, -30.6, 8.7, 6.6], [4, -31.6, 7.5, 6], [12, -32.4, 7, 5.8], [19, -32.6, 7.3, 6], [24.5, -32.6, 5.6, 4.8], [27.5, -33, 3, 2.8]],
    neck: [-17, -34], nose: [17.2, 1.6], A: [12, 17], duty: [.52, .36], lift: [6.5, 8], ph: [[0, .5, .5, 0], [.12, .62, 0, .5]], fast: [110, 250],
  };
  const HARE = [[-15.5, -12, 4, 3.4], [-11, -12, 7, 5], [-3, -10.8, 8.6, 6], [5, -10.4, 9.7, 6.8], [11, -9.7, 8.4, 6.8], [16, -8.4, 5.2, 4.6], [18, -7.8, 2.5, 2.3]];
  const legLine = (S, front, root, foot, flex) => {
    const [l1, l2, l3] = S[front ? 'F' : 'H'].len, base = atan2(root[1] - foot[1], root[0] - foot[0]);
    const a = base + (front ? R(3) - R(62) * flex : R(17) + R(14) * flex), top = [foot[0] + cos(a) * l3, foot[1] + sin(a) * l3];
    const m = ik(root, top, l1, l2, front ? -1 : 1), f = mid(top, foot, .8); f[0] += (front ? 1 : 1.2) * S.k;
    return [root, mid(root, m, .55), m, mid(m, top), top, mid(top, f), f, [foot[0] - (S === FOX ? 2.3 : 1.8), foot[1]]];
  };
  const step = (p, duty, A, lift) => {
    p = ((p % 1) + 1) % 1;
    if (p < duty) return [-A + 2 * A * p / duty, 0, 0];
    const t = (p - duty) / (1 - duty); return [A - 2 * A * ease(t), -lift * sin(PI * t) ** 1.2, max(0, sin(PI * min(1, t * 1.1))) ** 1.3];
  };
  // 四條腿的位置：右後、右前、左後、左前。原地轉身時小步踏，不會滑
  const REST = [3, 4, -4, -3];
  const legs = (a, S) => {
    const r = a.run, spin = a.spin, A = lerp(...S.A, r) * lerp(1, .4, spin), duty = lerp(...S.duty, r), lift = lerp(...S.lift, r);
    return [0, 1, 2, 3].map((i) => {
      const s = step(a.ph + lerp(S.ph[0][i], S.ph[1][i], r), duty, A, lift), w = a.amp, o = REST[i] * S.k * (a.wide || 1);
      let q = [lerp(o, s[0], w), s[1] * w, s[2] * w];
      if (a.tuck) q = [lerp(q[0], i % 2 ? 4 : -5 + 14 * (1 - a.tuck), a.tuck), q[1] - 11 * a.tuck, max(q[2], .9 * a.tuck)];
      if (i === (cos(a.th) > 0 ? 3 : 1) && a.paw > .01) { const u = (a.pawT % 1 + 1) % 1, x = u < .45 ? lerp(12, -12, ease(u / .45)) : lerp(-12, 12, ease((u - .45) / .55)); q = [lerp(q[0], x * S.k - 5, a.paw), q[1] - (u < .45 ? 17 * sin(PI * u / .45) : 1) * S.k * a.paw, max(q[2], a.paw * (u < .45 ? .9 * sin(PI * u / .45) : 0))]; }
      return q;
    });
  };
  // 身體起伏、前後傾斜、壓低
  const body = (a, S) => { const P = a.P, c = [6 * S.k, -76 * S.k], y = a.bob + P.drop + (S === FOX ? 21 : 47) * ease(a.down), an = R(P.pitch - 11 * sin(PI * a.down)); return (p) => { const q = rot([p[0] - c[0], p[1] - c[1]], an, c); return [q[0], q[1] + y]; }; };
  const pivot = (a) => (a.sp === 'hare' ? 9 : a.rot > 0 && !a.tuck ? 18 : a.clip ? -14 : 2);
  const poll = (a, S) => { const nb = body(a, S)(S.neck), n = R(a.P.na + a.P.pitch * .5); return [nb, [nb[0] - cos(n) * a.P.nl * a.nk, nb[1] - sin(n) * a.P.nl * a.nk]]; };
  const bend = (a, x) => a.bend * (x / 30) ** 2 * (a.sp === 'deer' ? 5 : 2.4);
  const torso = (a, F, B, sec) => { const an = R(a.P.pitch || 0), b = a.belly || 1; return smooth(sec.map(([x, y, h, w]) => { const q = B([x, y]), c = F.p(q[0], q[1], bend(a, x)), v = F.v(-sin(an) * h * b, cos(an) * h * b), l = F.v(0, 0, w * b); return [c[0], c[1], v[0], v[1], l[0], l[1]]; })); };
  const shade = (F, y0, y1, st) => { const p = F.p(4, y0), q = F.p(4, y1), G_ = g.createLinearGradient(p[0], p[1], q[0], q[1]); st.forEach(([o, c]) => G_.addColorStop(o, c)); return G_; };
  // 耳朵：有正反面的葉片
  const ear = (H, base, up, side, inner, len, w, back, front, tip) => {
    const n = (v) => { const h = hypot(...v); return v.map((x) => x / h); }, U = n(up), S = n(side), at = (u, v, k = 1) => H.l(...[0, 1, 2].map((i) => base[i] + U[i] * len * u + S[i] * w * v * k)), L = [[0, -.5], [.35, -1], [.7, -.72], [1, 0], [.7, .7], [.35, .95], [0, .5]];
    solid(smooth([0, .4, .8, 1].map((u, i) => ball(at(u, 0), [1.3, 1.5, 1, .3][i] * w / 4))), back); const sees = H.d(...inner); blob(L.map(([u, v]) => at(u, v)), back); if (sees > .08) blob(L.map(([u, v]) => at(.08 + u * .84, v, .62)), front, min(1, sees * 2.2)); if (tip) solid([ball(at(.8, 0), w * .42), ball(at(.98, 0), w * .16)], tip);
  };
  const headFrame = (a, N, p, hd, sc) => { const o = N.p(...p), v = (u, w, z = 0) => { const q = rot([-u * sc, w * sc], -R(hd)); return N.v(q[0], q[1], z * sc); }; return { c: N.c, s: N.s, v, l: (u, w, z = 0) => { const q = v(u, w, z); return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; }, d: (u, w, z) => v(u, w, z)[2] / sc }; };
  const headSec = (H, L, face = 1) => smooth(L.map(([u, y, h, w]) => { u = u > 5 ? 5 + (u - 5) * face : u; const c = H.l(u, y), v = H.v(0, h), l = H.v(0, 0, w); return [c[0], c[1], v[0], v[1], l[0], l[1]]; }));
  let SHUT = 0;
  const eye = (H, u, y, z, r, cols) => [-1, 1].forEach((s) => { const d = H.d(.45, 0, .9 * s); if (d < .12) return; if (SHUT) { const p = H.l(u - r * 1.2, y, z * s), q = H.l(u + r * 1.2, y + r * .3, z * s), m = H.l(u, y + r * .8, z * s); g.strokeStyle = '#1a1211'; g.lineWidth = r * .55; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(m[0], m[1], q[0], q[1]); g.stroke(); return; } const p = H.l(u, y, z * s), w = min(1, d + .15); cols.forEach(([c, k, dx]) => { g.fillStyle = c; g.beginPath(); g.ellipse(p[0] + (dx || 0) * r, p[1] + (dx || 0) * r, r * k * w, r * k * .92, 0, 0, 7); g.fill(); }); });
  // 把腿、身體、脖子、頭依照離鏡頭遠近排好再畫
  const paint = (Q) => Q.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
  const FOLD = [[[23, -21], [13, -15], [28, -10], [43, -6], [33, -4], [21, -3], [15, -3]], [[-20, -20], [-17, -14], [-28, -10], [-39, -6], [-32, -4], [-23, -3], [-17, -3]]];
  const FOLDF = [[[15, -10], [9, -7], [16, -5], [24, -3], [19, -2], [12, -1.5], [9, -1.5]], [[-14, -9], [-12, -6], [-17, -5], [-23, -3], [-26, -2], [-30, -1.5], [-33, -1.5]]];
  const limb = (a, F, S, i, q, B, draw) => {
    const fr = i % 2, sd = i < 2 ? -1 : 1, L = S[fr ? 'F' : 'H'], pts = legLine(S, fr, B(L.root), [L.foot + q[0], q[1]], q[2]).map((p, j) => { if (!a.down || !j) return p; const t = (S === FOX ? FOLDF : FOLD)[fr][j - 1], u = ease(a.down); return [lerp(p[0], t[0], u), lerp(p[1], t[1], u)]; }).map((p, j) => F.p(p[0], p[1], sd * lerp(L.z[0], L.z[1], min(1, j / 4)))), s = pts.map((p, j) => ball(p, L.rad[j] * (a.bone || 1)));
    return [pts[0][2] * .6 + pts[7][2] * .4 + (sd * F.c > 0 ? .5 : -.5), () => draw(s, clamp(-sd * F.c, 0, 1), pts)];
  };

  const drawDeer = (a) => {
    const S = DEER, C = a.C, P = a.P, px = pivot(a), F = frame(a, px), B = body(a, S), L = legs(a, S), Q = [], sec = torso(a, F, B, S.sec), T = shade(F, -98 + a.bob, -52 + a.bob, [[0, C.d], [.32, C.b], [.76, C.b], [1, C.l]]);
    L.forEach((q, i) => Q.push(limb(a, F, S, i, q, B, (s, dark, p) => {
      const c = (v) => mix(v, C.dp, dark * .6); solid(smooth(s.slice(0, 4)), c(C.b)); solid(smooth(s.slice(2, 6)), c(mix(C.b, C.leg, .55))); solid(smooth(s.slice(4)), c(C.leg)); solid([ball(mid(p[4], p[6], .9), 2.1), ball(p[6], 2.4)], c(mix(C.leg, C.rump, .6))); solid([ball(mid(p[6], p[7], .5), 2.6), ball(p[7], 3.2)], '#1f1817');
    })));
    Q.push([0, () => {
      solid(sec, T); if (abs(F.c) > .3) { g.save(); const o = F.p(0, 0); g.transform(F.c, 0, 0, 1, o[0], a.bob + P.drop); g.translate(6, -76); g.rotate(R(P.pitch)); g.translate(-6, 76); strokeFur(FUR.deer, C.l, .34 * abs(F.c)); strokeFur(FUR.deer2, C.dp, .42 * abs(F.c)); g.restore(); }
      hairs(sec, 26, 0, 3.4, F.c * .8, .5, C.l, .5, .35, 2.7); if (a.shag) hairs(sec, 40, 30, 5, F.c * .7, .8, C.dp, .5, .2, 2.9);
    }]);
    // 臀部白斑和尾巴：從後面看才會整片露出來
    const rear = -F.s, tl = B([44, -86]), tp = F.p(tl[0], tl[1], bend(a, 44)), sw = R(a.wag), up = clamp(P.tail / 60, 0, 1);
    Q.push([-44 * F.s * (rear > 0 ? 1.1 : .6) + 1, () => { const q = B([42, -78]), c = F.p(q[0], q[1], bend(a, 42)); if (rear > -.35) { const w = 8.5 * max(0, rear) + 3 * abs(F.c); solid([[c[0], c[1] - 4, w, 0, 0, 8], [c[0], c[1] + 5, w * .8, 0, 0, 7]], C.rump, .92); } const e = F.v(lerp(4, 7, up), lerp(12, -8, up), 7 * sin(sw)), m = F.v(4, lerp(5, -2, up), 3 * sin(sw)); solid([ball(tp, 2.4), ball([tp[0] + m[0], tp[1] + m[1]], 3.1), ball([tp[0] + e[0], tp[1] + e[1]], .7)], up > .5 ? '#efe7db' : C.d); }]);
    const [nb, p] = poll(a, S), yaw = P.yaw + a.lead, N = turnAt(a, F, px, [nb[0], nb[1], bend(a, -24)], yaw), H = headFrame(a, N, p, P.hd, a.hs), r0 = lerp(14, 17, a.shag || 0) * (a.thick || 1), r1 = lerp(6.3, 8.4, a.shag || 0), back = B([-3, -76]), bow = lerp(-6, 5, clamp((P.na + 30) / 90, 0, 1)), dx = p[0] - nb[0], dy = p[1] - nb[1], h = hypot(dx, dy) || 1, pt = (t, k) => N.p(lerp(nb[0], p[0], t) - dy / h * bow * k, lerp(nb[1], p[1], t) + dx / h * bow * k);
    const ns = smooth([ball(F.p(...back), r0 * .92), ball(N.p(...nb), r0 * .93), ball(pt(.35, 1), lerp(r0, r1, .48)), ball(pt(.7, .8), lerp(r0, r1, .85)), ball(N.p(...p), r1)]);
    Q.push([N.p(...p)[2] * .5 + 1.5, () => { const u0 = F.p(...back), u1 = pt(.75, .8), G_ = g.createLinearGradient(u0[0], u0[1], u1[0] + (abs(u1[0] - u0[0]) < 1 ? 1 : 0), u1[1]); [[0, C.b], [.34, C.b], [.68, C.neck], [1, C.neck]].forEach(([o, c]) => G_.addColorStop(o, c)); solid(ns, G_); if (a.shag) { hairs(ns.slice(2), 60, 10, 4 + 5 * a.shag, F.c * .25, 1, C.neck, .95, .1, 3, 1); hairs(ns.slice(2), 26, 60, 5, F.c * .25, 1, C.d, .3, .1, 3); } else hairs(ns.slice(2), 22, 20, 3, F.c * .4, .7, C.l, .4); if (a.throat && N.s > -.5) { const f = [ball(pt(.72, .8), 3), ball(pt(.95, .4), 3.4)]; const o = N.v(-dy / h * -3.4 * -1, abs(dx / h) * 3.4); f.forEach((q) => { q[0] += o[0]; q[1] += o[1]; }); solid(f, C.rump, .8); } }]);
    Q.push([H.l(8, 2)[2] * .9 + 3, () => {
      const E_ = (s) => [H.d(0, 0, s), () => ear(H, [-1.5, -2.6, 4 * s], [-.3 - (P.ear + a.flick * (s > 0 ? 1 : .4)) / 45, -.66, .66 * s], [.85, .15, -.45 * s], [.45, 0, .85 * s], 16, 4.1, C.d, '#c3a995')];
      // 鹿角有左右兩支，轉身時會跟著張開
      const rack = (s) => [H.d(0, 0, s) - .01, () => { const k = a.antler, f = (u, y, z) => H.l(-1 + (u + 1) * k, -4 + (y + 4) * k, z * k * s * (a.spread || 1)), c = H.d(0, 0, s) > 0 ? (a.velvet ? '#7d6250' : '#a8947f') : a.velvet ? '#5c483d' : '#75645a', b = (l, r) => solid(smooth(l.map((q, i) => ball(f(...q), r[i] * (a.thin || 1) * (a.velvet ? 1.35 : 1)))), c); if (!a.tines) { b([[-.5, -4.5, 2.6], [-6, -26, 6], [-9, -44, 8]], [2, 1.7, .5]); return; } b([[-.5, -4.5, 2.6], [-7, -14, 7], [-15, -26, 13], [-17, -40, 17], [-11, -52, 15], [-1, -60, 11]], [2.1, 1.9, 1.7, 1.5, 1.2, .3]); [[[-1, -6, 3], [8, -10, 3.5], [15, -10, 2.5]], [[-5, -11.5, 6], [4, -20, 9], [13, -25, 9]], [[-15.5, -46, 16.5], [-21, -52, 19], [-22, -60, 18]], [[-9, -54, 14.5], [-9, -62, 16], [-6, -69, 15]]].slice(0, a.tines).forEach((t) => b(t, [1.6, 1.3, .35])); }];
      const parts = [E_(-1), E_(1)]; if (a.antler) parts.push(rack(-1), rack(1)); parts.sort((x, y) => x[0] - y[0]); parts.filter((q) => q[0] < 0).forEach((q) => q[1]());
      const jaw = headSec(H, [[5, 6, 2.6, 3], [14, 5.8 + P.chew * .9, 1.9, 2.4], [22, 5.6 + P.chew, 1.2, 1.9]], a.face), sk = headSec(H, [[-4.5, 2.4, 4, 3.4], [0, 2, 7, 5], [6, 1.5, 6.7, 5.2], [11, 2.4, 5.2, 3.9], [17, 3.3, 3.9, 2.9], [22.5, 3.9, 3, 2.6], [25, 4, 1.8, 1.7]], a.face);
      solid(jaw, C.l); solid(sk, C.face || C.b); if (H.s > -.4) { solid(headSec(H, [[1, -2.6, 2.1, 3], [8, -2, 1.8, 2.4], [14, .6, 1.4, 1.5]], a.face), C.d, a.mask); solid(headSec(H, [[18.5, 5, 2.1, 2.8], [23, 5, 1.7, 2.3]], a.face), C.rump, .75); solid(headSec(H, [[22.8, 2.4, 1.4, 1.9], [25.2, 3.4, 1.7, 1.7]], a.face), '#1b1516'); }
      eye(H, 7, -.5, 4.6, 1.5, [[C.l, 1.55], ['#130d0e', 1], ['#d9dde6', .28, -.3]]); parts.filter((q) => q[0] >= 0).forEach((q) => q[1]());
    }]);
    paint(Q);
  };
  const drawFox = (a) => {
    const S = FOX, C = a.C, P = a.P, px = pivot(a), F = frame(a, px), B = body(a, S), L = legs(a, S), Q = [], sec = torso(a, F, B, S.sec);
    L.forEach((q, i) => Q.push(limb(a, F, S, i, q, B, (s, dark, p) => { const c = (v) => mix(v, '#2a1a18', dark * .55); solid(smooth(s.slice(0, 4)), c(C.b)); solid(smooth(s.slice(a.sock, a.sock + 2)), c(mix(C.b, C.black, .5))); solid(smooth(s.slice(a.sock + 1)), c(C.black)); solid([ball(p[6], 1.25), ball(p[7], 1.6)], c(C.black)); })));
    Q.push([0, () => {
      solid(sec, shade(F, -41 + a.bob, -21 + a.bob, [[0, C.d], [.28, C.b], [.68, C.m], [.9, C.l], [1, C.l]])); if (abs(F.c) > .3) { g.save(); const o = F.p(0, 0), an = R(a.rot); g.transform(F.c, 0, 0, 1, o[0], 0); g.translate(px, 0); g.rotate(an); g.translate(-px, a.bob + P.drop); g.translate(3, -38); g.rotate(R(P.pitch)); g.translate(-3, 38); strokeFur(FUR.fox, C.hi, .5 * abs(F.c)); strokeFur(FUR.fox2, C.dp, .5 * abs(F.c)); g.restore(); }
      hairs(sec, 34, 5, 3, F.c * .9, .45, C.m, .8, .3, 2.8, .7); hairs(sec, 18, 50, 2.4, F.c * .9, .1, C.d, .7, 3.4, 6, .6);
    }]);
    // 尾巴又長又蓬，一節一節晚一拍跟著身體
    const t0 = B([26, -34]), t = [[t0[0], t0[1], bend(a, 26)]]; let an = R(24 - P.tail), yw = 0;
    for (let i = 0; i < 5; i++) { an += R(-P.tail * .1 - 7 + sin(a.tw - i * .8) * (2.2 + a.amp * 4 + P.wag * .5)); yw += -a.om * .07 + sin(a.tw * .8 - i * .7) * (.05 + P.wag * .012); const l = [7, 8.5, 9, 8.5, 6.5][i], q = t[i]; t.push([q[0] + cos(an) * cos(yw) * l, q[1] + sin(an) * l, q[2] - sin(yw) * l]); }
    const tr = [2.1, 3.7, 5.4, 6.1, 4.9, .9].map((r) => r * a.brush), ts = t.map((q, i) => ball(F.p(...q), tr[i])), td = F.p(...t[3])[2];
    Q.push([td * .6 - .6, () => { const s = smooth(ts, 3), e = F.v(t[5][0] - t[3][0], t[5][1] - t[3][1], t[5][2] - t[3][2]), h = hypot(e[0], e[1]) || 1; solid(s, C.b); solid(s.map((q) => [q[0], q[1] - q[5] * .42, q[2] * .72, 0, 0, q[5] * .5]).slice(1, -3), C.d, .55); solid(s.slice(a.tip), '#efe6da'); hairs(s.slice(2, a.tip - 1), 44, 0, 3, e[0] / h, e[1] / h, C.d, .4, 0, 6.28, .7); hairs(s.slice(a.tip - 1), 26, 40, 2.6, e[0] / h, e[1] / h, '#f4ede3', .9, 0, 6.28, .7); }]);
    const [nb, p] = poll(a, S), yaw = P.yaw + a.lead, N = turnAt(a, F, px, [nb[0], nb[1], bend(a, -17)], yaw), H = headFrame(a, N, p, P.hd, a.hs), back = B([-8, -31.5]), pt = (t) => N.p(lerp(nb[0], p[0], t), lerp(nb[1], p[1], t) + .8 * sin(PI * t)), ns = smooth([ball(F.p(...back), 7.2), ball(N.p(...nb), 7.3), ball(pt(.5), 6.3), ball(pt(1), 4.7)]);
    Q.push([N.p(...p)[2] * .5 + 1, () => { solid(ns, shade(F, -50, -26, [[0, C.d], [.45, C.b], [1, C.m]])); hairs(ns.slice(1), 30, 15, 3.2, F.c * .8, .5, C.d, .5, 3, 6.4, .7); if (N.s > -.45) { const d = [p[0] - nb[0], p[1] - nb[1]], h = hypot(...d) || 1, o = N.v(d[1] / h, -d[0] / h), bib = smooth([[-.45, 3.2, 4], [.15, 4.4, 3.6], [.62, 3.8, 3.2], [1, 3, 2.6]].map(([t, k, r]) => { const q = pt(t); return ball([q[0] + o[0] * k, q[1] + o[1] * k], r * lerp(.8, 1, clamp(N.s, 0, 1))); })); solid(bib, '#eee5d9', .96); hairs(bib, 26, 33, 3, F.c * .6, .9, '#f6f0e7', .9, .1, 3, .7); } }]);
    Q.push([H.l(6, 1)[2] * .9 + 2.5, () => {
      const E_ = (s) => [H.d(0, 0, s), () => ear(H, [-1, -3.4, 3.1 * s], [-.1 - (P.ear + a.flick * (s > 0 ? 1 : .4)) / 60, -.95, .22 * s], [.62, 0, -.78 * s], [.78, 0, .62 * s], 9.2 * a.earL, 3.3, C.black, '#d9c3ae')], parts = [E_(-1), E_(1)].sort((x, y) => x[0] - y[0]);
      parts[0][1](); const ch = P.chew; solid(headSec(H, [[7, 3.2, 1.3, 2], [12, 3 + ch * .8, 1, 1.5], [15.6, 2.8 + ch, .7, .9]]), '#e6dace');
      solid(headSec(H, [[-4.4, .4, 3, 2.8], [-1.4, -.1, 4.8, 4.5], [2.6, .1, 5, 5.2], [6, .7, 3.7, 3.9], [8.8, 1.3, 2.45, 2.3], [12.5, 1.6, 1.8, 1.55], [16, 1.6, 1.25, 1.1], [17.2, 1.5, .8, .8]]), C.face || C.b);
      if (H.s > -.35) { solid(headSec(H, [[-.8, -3.2, 1.4, 3], [4, -2.9, 1.3, 2.6], [8, -.5, .8, 1.4]]), C.d, .5); solid(headSec(H, [[-.6, 3.2, 2.1, 4.4], [3, 3.1, 2.2, 4.9], [7, 2.7, 1.6, 2.7], [12, 2.5, 1, 1.5], [15.6, 2.3, .6, .9]]), '#f1e9de'); [-1, 1].forEach((s) => { if (H.d(.3, 0, s) > .15) solid([ball(H.l(8.2, .6, 2.2 * s), .55), ball(H.l(12.4, 1.7, 1.5 * s), .75)], '#4a2c22', .75); }); const c = headSec(H, [[1.5, 2.6, 2.4, 4.8], [4, 2.8, 1.6, 4]]); hairs(c, 16, 9, 2.2, F.c * .8, .5, '#f7f1e8', .9, .2, 3, .6); }
      if (a.prey) { const q = H.l(14.5, 3.6); solid([ball([q[0] - 3, q[1] + .6], 1.6), ball([q[0] + 2.6, q[1] + 1], 2)], '#6b625f'); g.strokeStyle = '#5b5351'; g.lineWidth = .7; g.beginPath(); g.moveTo(q[0] + 4, q[1] + 1); g.lineTo(q[0] + 7, q[1] + 4.5); g.stroke(); }
      if (H.s > -.6) solid([ball(H.l(16.6, 1, 0), .95), ball(H.l(17.5, 1.3, 0), .95)], '#141012'); eye(H, 5.8, -.7, 3.3, .95, [['#2a1a16', 1.35], ['#d99a35', 1], ['#120c0c', .55]]); parts[1][1]();
    }]);
    paint(Q);
  };
  const drawHare = (a) => {
    const P = a.P, C = a.C, st = a.air, dn = P.dn, up = P.up, px = pivot(a), F = frame(a, px), br = .35 * sin(W.t * 4 + a.seed), Q = [], box = a.box, hit = (o) => sin(W.t * 17 + o) * box;
    const B = ([x, y]) => { const t = clamp(-x / 14, 0, 1.2); return [x * (1 + .2 * st) + 2.5 * up * t, y * (1 - .08 * st) + (6 * dn - 4 * up) * t - (x > 0 ? 0 : br)]; }, sec = torso(a, F, B, HARE);
    Q.push([-16 * F.s, () => { const p = F.p(...B([18.5, -10]), 0); solid([ball(p, 2.8), ball([p[0] + F.c, p[1] - 2.2], 2)], '#ece7e3'); }], [0, () => { solid(sec, shade(F, -21, 0, [[0, C.d], [.5, C.b], [.85, C.l], [1, '#ddd4cb']])); hairs(sec, 40, 0, 2.4, F.c * .9, .35, C.hi, .55, 0, 6.28, .6); hairs(sec, 26, 45, 2, F.c * .9, .3, C.dp, .4, 3, 6.4, .6); }]);
    for (const s of [-1, 1]) {
      const near = s * F.c, dark = clamp(-near, 0, 1), c = (v) => mix(v, C.dp, dark * .6);
      Q.push([near * 5 - 8 * F.s, () => { solid(smooth([[3, -7, 4.5], [8, -7.6, 6], [13, -6.5, 4.4]].map(([x, y, r]) => ball(F.p(x + 3 * st, y - 3 * st, 2.8 * s), r))), c(C.m)); solid([[lerp(12, 15, st), lerp(-1.5, -7, st), 1.8], [lerp(5, 21, st), lerp(-1.1, -4, st), 1.7], [lerp(-3, 28, st), lerp(-.9, -1, st), 1.1]].map(([x, y, r]) => ball(F.p(x, y, 4 * s), r)), c(mix(C.m, '#e6ddd4', .35))); }]);
      Q.push([near * 3 + 11 * F.s, () => { const o = s > 0 ? 0 : 2, L = box > .3 ? [[-9, -11], [-17 - 3 * hit(o), -13 - 3 * hit(o + 1)], [-23 - 5 * hit(o), -15 + 5 * hit(o + 1.6)]] : [[-9 + up, -8], [lerp(-11 + up, -18, st), lerp(-3.4, -7, st)], [lerp(-14.5 + up, -25, st), lerp(-.7, -4, st)]]; solid(smooth(L.map((q, i) => ball(F.p(q[0], q[1], 2.6 * s), [2.8, 1.7, 1.3][i]))), c(C.m)); }]);
    }
    const nb = B([-12, -15]), hx = nb[0] - 1.5 - 2 * st, hy = nb[1] - 5 + 3.5 * dn - 1.5 * up, N = turnAt(a, F, px, [nb[0], nb[1]], a.lead + (P.yaw || 0)), H = headFrame(a, N, [hx, hy], 16 + 30 * dn - 6 * up, 1);
    Q.push([12 * N.s + 1, () => { solid([ball(F.p(...B([-8, -13])), 6), ball(N.p(hx + 1, hy + 2), 4.2)], C.b); }], [15 * N.s + 3, () => {
      const e = P.ear + 30 * st + 14 * dn, E_ = (s) => [H.d(0, 0, s), () => { const an = R((s > 0 ? 58 : 68) - e + a.flick * (s > 0 ? .5 : 1)), u = N.v(cos(an), -sin(an), .16 * s), o = H.l(-1.2, -3, 1.7 * s), w = N.v(-.55 * sin(an), -.55 * cos(an), -.8 * s), at = (t, k) => [o[0] + u[0] * 17.5 * a.earL * t + w[0] * k, o[1] + u[1] * 17.5 * a.earL * t + w[1] * k], l = (k) => [[0, -.5], [.4, -1], [.75, -.85], [1, 0], [.75, .8], [.4, .95], [0, .5]].map(([t, v]) => at(t, v * 2.8 * k)), c = H.d(0, 0, s) > 0 ? C.m : C.d; solid([ball(at(0, 0), 1), ball(at(.5, 0), 1.2), ball(at(1, 0), .4)], c); blob(l(1), c); if (H.d(.7, 0, .6 * s) > .1) blob(l(.55), '#d3b3a6', .75); solid([ball(at(.86, 0), 1.25), ball(at(.99, 0), .5)], '#2a2322'); }], parts = [E_(-1), E_(1)].sort((x, y) => x[0] - y[0]);
      parts[0][1](); solid(headSec(H, [[-3.4, .4, 2.8, 2.4], [0, 0, 4.4, 3.6], [4, .7, 3.9, 3.2], [7.6, 1.5, 2.9, 2.4], [9.8, 1.8, 1.6, 1.4]]), C.b); if (H.s > -.4) { solid(headSec(H, [[0, 2.7, 1.3, 2.4], [4, 2.9, 1.3, 2.3], [7.4, 2.9 + P.chew * .4, .8, 1.3]]), '#ddd3ca', .9); solid([ball(H.l(9.9, .9), .7), ball(H.l(10.3, 1.4), .6)], '#6d4a45'); } eye(H, 3.1, -.7, 3.1, 1.05, [[C.l, 1.5], ['#1a100d', 1], ['#e3e6ec', .3, -.3]]); parts[1][1]();
    }]);
    paint(Q);
  };
  const FUR = { deer: fur(70, 4.5, [-22, -88, 34, -62], 8), deer2: fur(40, 4, [-14, -91, 34, -84], 4), fox: fur(54, 2.8, [-15, -36, 19, -27], 8), fox2: fur(34, 2.6, [-13, -38, 20, -35], 4) };

  /* ---------- 每一隻的長相 ---------- */
  const coat = (b, o = {}) => { b = mix(b, chance(.5) ? '#ffffff' : '#20140f', rnd(.05)); return { b, d: mix(b, '#20140f', .3), m: mix(b, '#fff3e2', .12), l: mix(b, '#fff3e2', .38), hi: mix(b, '#fff3e2', .3), dp: mix(b, '#1a1216', .55), leg: mix(b, '#1a1216', .32), rump: '#dccbb5', black: '#231817', ...o }; };
  const LOOK = {
    // 馴鹿：成年公鹿入冬就掉角，母鹿、年輕公鹿和小鹿的角會留到春天
    bull: () => ({ C: coat('#665850', { neck: '#cfc4b6', rump: '#e4dacd', leg: '#3d3230' }), shag: 1, belly: 1.12, thick: 1.12, size: 1.12, mask: .7, bone: 1.15, nk: .9, power: .62, is: { bold: .5, temper: .4 } }),
    young: () => ({ C: coat('#7a6454', { neck: '#b8a794', rump: '#e0d4c4', leg: '#46362f' }), antler: .62, tines: 3, spread: .9, thin: .8, shag: .5, belly: 1.02, size: .99, mask: .5, bone: 1.08, nk: .9, power: .72, is: { temper: .7, fun: .7 } }),
    doe: () => ({ C: coat('#85756a', { neck: '#d6cabb', rump: '#ece4d8', leg: '#4c3f3a' }), antler: .6, tines: 4, spread: 1, thin: .75, shag: .7, belly: 1.1, size: .97, mask: .6, bone: 1.08, nk: .9, power: .86, is: { bold: .75, temper: .5 } }),
    pale: () => ({ C: coat('#b3a493', { neck: '#ece5da', rump: '#f3ede4', leg: '#76675b' }), antler: .5, tines: 3, spread: .85, thin: .7, shag: .5, belly: 1.05, size: .92, mask: .3, bone: 1.05, nk: .92, power: .78, is: { social: .7, temper: .4 } }),
    dark: () => ({ C: coat('#54453d', { neck: '#a39384', rump: '#dacdbd', leg: '#2f2624' }), antler: .7, tines: 4, spread: 1.05, thin: .8, shag: .6, belly: 1.12, size: .95, mask: .9, bone: 1.1, nk: .88, power: .92, is: { bold: .7, temper: .8 } }),
    fawn: () => ({ C: coat('#94816f', { neck: '#c0b09d', rump: '#efe6d9', leg: '#5a4a40' }), antler: .22, tines: 0, thin: .8, size: .66, nk: .78, hs: 1.16, face: .8, bone: 1.1, belly: 1, mask: .3, power: .3, is: { fun: .9, temper: .2 } }),
    red: () => ({ C: coat('#c26a35'), size: 1.2, sock: 3, tip: 11, brush: 1.08 }),
    dusk: () => ({ C: coat('#94674c', { d: '#4b3a35', dp: '#2c2322' }), size: 1.08, sock: 2, tip: 13, brush: .95, earL: 1.1, belly: .94 }),
    brown: () => ({ C: coat('#94795f'), size: 1.12 }), white: () => ({ C: coat('#e4e0dc', { d: '#c3bab2', dp: '#8f8680' }), size: 1, earL: .95, belly: 1 }), snow: () => ({ C: coat('#d8d2cc', { d: '#b7aca3', dp: '#8b817b' }), size: 1.04, earL: .92, belly: 1.05 }),
  };

  /* ---------- 世界 ---------- */
  const TOP = 492, BOT = 549, HZ = 60, DAY = 86400, G = 590; // G：重力，狐狸肩高約 24 單位＝40 公分
  const flight = (h) => sqrt(8 * h / G); // 跳 h 這麼高，在空中的時間
  const W = { t: 0, dt: 0, x0: 0, x1: 1920, all: [], grass: [], voles: [], bits: [], tracks: [], birds: [], scenes: [], log: [], rest: [], sheds: [], count: {}, yr: 0, n: 0, epoch: 0, saved: 0, need: 0, m: 0, x: 0, snow: 1, bloom: 0, seen: 0, check: 0, join: 0, dust: '#ffffff', print: '#7f97bd', blade: ['#a08c5c', '#7d7350'] };
  const trees = window.PCKID_TREES.map((t) => ({ x: (t.b[0] + t.b[1]) / 2, y: t.b[3], w: t.b[1] - t.b[0], t }));
  const depth = (y) => .43 + (y - TOP) / (BOT - TOP) * .25;
  const of = (...sp) => W.all.filter((a) => sp.includes(a.sp) && !a.dying && !a.gone);
  const far = (a, b) => hypot(a.x - b.x, (a.y - b.y) * 2);
  const free = (a) => !a.scene && !a.fear && !a.dying && !a.wet && W.t > a.busy;
  const note = (s) => { W.log.push([+W.t.toFixed(1), s]); if (W.log.length > 200) W.log.shift(); };
  const spot = (a, x, y) => { x = clamp(x, W.x0 + 30, W.x1 - 30); y = clamp(y, TOP, BOT); for (const t of trees) if (abs(t.x - x) < 22 && abs(t.y - y) < 9) y = t.y - 10 < TOP ? t.y + 9 : t.y - 10; return { x, y: clamp(y, TOP, BOT) }; };
  // 被前面的樹遮住多少；互動和吃草都會挑看得到的空地
  const hidden = (x, y, hw) => trees.reduce((n, t) => n + (t.y > y - 1 ? max(0, t.w * .42 + hw - abs(t.x - x)) : 0), 0);
  const clearing = (x, y, hw, ...who) => {
    let best = [x, y], c = 1e9; for (let i = 0; i < 60; i++) { const X = clamp(x + (i ? rnd(-1, 1) * min(420, i * 14) : 0), W.x0 + hw + 15, W.x1 - hw - 15), Y = i ? rnd(TOP + 5, BOT - 3) : y; let k = abs(X - x) * .35 + abs(Y - y) * .5 + hidden(X, Y, hw) * 5 + abs(X - 960) * .012; for (const a of W.all) if (!who.includes(a)) k += max(0, hw + 45 - abs(a.x - X)) * (a.y > Y ? 1.6 : .5); if (k < c) { c = k; best = [X, Y]; } }
    return best;
  };
  const nice = (f, hw = 30) => { let b, c = 1e9; for (let i = 0; i < 7; i++) { const q = f(), k = hidden(clamp(q[0], W.x0 + 30, W.x1 - 30), q[1], hw) + abs(q[0] - 960) * .012 + W.all.reduce((n, o) => n + (abs(o.x - q[0]) < 55 && abs(o.y - q[1]) < 16 ? 16 : 0), 0); if (k < c) { c = k; b = q; } } return b; };
  const spray = (x, y, n, v, c = W.dust) => { for (let i = 0; i < n; i++) W.bits.push({ x: x + rnd(-4, 4), y, z: 0, vx: rnd(-v, v), vz: rnd(v * .4, v * 1.3), r: rnd(.6, 1.7), l: 1, c }); };
  const puff = (a) => { if (W.snow < .4) return; const n = noseAt(a); W.bits.push({ x: n[0], y: a.y, z: a.y - n[1], vx: a.dir * rnd(4, 9), vz: rnd(2, 6), r: rnd(2, 3.5), l: .9, fog: 1, c: '#dfe8f5' }); };
  const BASE = { deer: { na: 44, nl: 54, hd: 25, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0, yaw: 0 }, fox: { na: 40, nl: 13.5, hd: 12, yaw: 0, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0, wag: 0 }, hare: { dn: 0, up: 0, ear: 0, chew: 0, yaw: 0 } };
  const make = (sp, o) => { const a = Object.assign({ sp, x: 0, y: 520, z: 0, rot: 0, size: 1, dir: chance(.5) ? 1 : -1, v: 0, tv: 0, ph: rnd(), run: 0, amp: 0, bob: 0, air: 0, box: 0, paw: 0, pawTo: 0, pawT: 0, wag: 0, flick: 0, tw: rnd(9), seed: rnd(99), busy: 0, down: 0, lie: 0, power: .5, T: { ...BASE[sp] }, P: { ...BASE[sp] }, slow: 4, nk: 1, hs: sp === 'fox' ? .94 : 1.02, om: 0, off: 0, lead: 0, bend: 0, spin: 0, side: 1, sock: 3, tip: 12, brush: 1, earL: 1, face: 1, mask: .4, tines: 4, nextFlick: rnd(4), nextWag: rnd(6), puff: rnd(4) }, LOOK[o.look](), o); a.th = a.dir > 0 ? PI : 0; a.k = depth(a.y) * a.size; a.turn0 = a.turn; return mind(a); };
  const relax = (a, o = {}) => { Object.assign(a.T, BASE[a.sp], a.sp === 'deer' ? { na: rnd(32, 54), hd: rnd(18, 32), ear: rnd(-10, 14), yaw: chance(.35) ? rnd(-1, 1) : 0 } : {}, o); a.slow = 4; };
  const S_ = (a) => (a.sp === 'deer' ? DEER : FOX);
  const noseAt = (a) => {
    if (a.sp === 'hare') return [a.x - cos(a.th) * 24 * a.k, a.y - 20 * a.k];
    const S = S_(a), px = pivot(a), F = frame(a, px), [nb, p] = poll(a, S), q = headFrame(a, turnAt(a, F, px, nb, a.P.yaw + a.lead), p, a.P.hd, a.hs).l(...S.nose); return [a.x + q[0] * a.k, a.y + q[1] * a.k];
  };
  // 讓鼻子碰到世界裡的某一點（吃草、互相聞、理毛都用這個）
  const aim = (a, px, py, hd) => {
    const S = S_(a), l = [-(px - a.x) / (a.k * a.dir), (py - a.y) / a.k], v = rot([-S.nose[0], S.nose[1]], -R(hd), [0, 0], a.hs), p = [l[0] - v[0], l[1] - v[1]], dx = S.neck[0] - p[0], dy = S.neck[1] + a.T.drop - p[1];
    a.T.yaw = 0; a.T.hd = hd; a.T.na = clamp(atan2(dy, dx) * 180 / PI, -78, 82); a.T.nl = clamp(hypot(dx, dy) / a.nk, BASE[a.sp].nl * .82, BASE[a.sp].nl * 1.22);
  };
  const go = (a, x, y, sp, face) => { a.goal = { ...spot(a, x, y), sp, face }; a.lie = 0; };
  const halt = (a) => { a.goal = null; a.tv = 0; };
  function* wait(s) { const e = W.t + s; while (W.t < e) yield; }
  function* until(f, s = 12) { const e = W.t + s; while (!f() && W.t < e) yield; return !!f(); }
  const there = (...l) => () => l.every((a) => !a.goal && abs(a.v) < 3 && abs(a.off) < .35);

  /* ---------- 移動和姿勢 ---------- */
  const wrap = (v) => atan2(sin(v), cos(v));
  const move = (a, dt) => {
    if (a.down > .04) { a.v = a.om = a.off = 0; a.amp *= .9; a.run *= .9; a.spin *= .9; a.bend *= .9; a.lead *= .9; a.bob = (a.sp === 'fox' ? .4 : .7) * sin(W.t * 1.5 + a.seed) * (a.breath ?? 1); return; }
    let tv = a.tv, tilt = 0, D = 0, ux = 0, uy = 0; const G_ = a.goal;
    if (G_) {
      const dx = G_.x - a.x, dy = G_.y - a.y; D = hypot(dx, dy * 1.6);
      if (D < (a.sp === 'hare' ? 7 : 3)) { a.goal = null; tv = 0; if (G_.face) a.dir = G_.face; } else { if (abs(dx) > 6 || abs(dx) > abs(dy)) a.dir = sign(dx) || a.dir; tilt = clamp(atan2(dy * 1.6, abs(dx)), -1.3, 1.3) * clamp((D - 6) / 25, 0, 1); tv = min(G_.sp, D * 2 + 5); ux = dx / D; uy = dy / D; }
    }
    // 身體有慣性地轉過去；頭先看過去，背跟著彎，腳原地踏步
    let off = wrap((a.dir > 0 ? PI - tilt : tilt) - a.th); if (abs(off) > 2.3) { if (abs(a.off) < 1.6) a.side = chance(.65) ? 1 : -1; off = abs(off) * (cos(a.th) > 0 ? 1 : -1) * a.side; } a.off = off;
    const most = a.turn * (abs(a.v) > 60 ? 1.25 : .85); a.om += (clamp(off * 5, -most, most) - a.om) * min(1, dt * 9); a.th = wrap(a.th + a.om * dt);
    a.lead += (clamp(off * .75, -.95, .95) - a.lead) * min(1, dt * 7); a.bend += (clamp(off, -1, 1) - a.bend) * min(1, dt * 6);
    if (G_ && cos(off) < .5) tv *= abs(a.v) > 60 ? .45 : .2;
    tv *= 1 - .45 * (a.frail || 0);
    const acc = (abs(tv) > 60 || abs(a.v) > 60 ? 260 : 60) * dt; a.v += clamp(tv - a.v, -acc, acc);
    const near = a.goal ? clamp((D - 10) / 30, 0, 1) : 1, vx = lerp(ux, -cos(a.th), near), vy = lerp(uy, sin(a.th) * .62, near);
    if (a.sp === 'hare') hop(a, dt, vx, vy);
    else {
      a.x += a.v * vx * dt; a.y = clamp(a.y + (a.goal ? a.v * vy * dt : 0), TOP - 2, BOT + 2);
      const S = S_(a), s = abs(a.v) / a.k, w = abs(a.om); a.run += (ease((s - S.fast[0]) / (S.fast[1] - S.fast[0])) - a.run) * min(1, dt * 5); a.amp += (max(ease(s / 14), min(.75, w * .55)) - a.amp) * min(1, dt * 9); a.spin += ((s < 10 ? min(1, w) : 0) - a.spin) * min(1, dt * 7);
      const p0 = a.ph; a.ph += (a.v / a.k * lerp(...S.duty, a.run) / (2 * lerp(...S.A, a.run)) + (s < 10 ? w * .42 : 0)) * dt;
      if (a.amp > .5 && !a.z && Math.floor(p0 * 4) !== Math.floor(a.ph * 4)) { W.tracks.push({ x: a.x + rnd(-18, 18) * a.k * abs(cos(a.th)), y: a.y + rnd(-1.5, 1.5), r: (a.sp === 'deer' ? 2.6 : 2) * a.k, l: 1 }); if (a.run > .4) spray(a.x + cos(a.th) * 20 * a.k, a.y, 2, 22); }
      a.bob = lerp(.5 * sin(W.t * 1.5 + a.seed), lerp(-.9 * cos(4 * PI * a.ph), 4 - 9 * abs(sin(PI * a.ph + .6)), a.run), a.amp) * S.k * (S === FOX ? 1.3 : 1);
    }
    a.x = clamp(a.x, W.x0 - 110, W.x1 + 110); a.k = depth(a.y) * a.size;
  };
  // 野兔用跳的：蹲、蹬出去、落地，速度快時一步接一步
  const hop = (a, dt, ux, uy) => {
    const want = (abs(a.v) > 4 && cos(a.off) > .2) || abs(a.om) > 1.5;
    if (a.jump === undefined && want && W.t > (a.nextHop || 0)) { a.jump = 0; a.jv = abs(a.v) > 4 ? max(26, abs(a.v)) : 5; }
    if (a.jump !== undefined) {
      const h = a.jv > 80 ? 6 : a.jv < 10 ? 1.4 : 3.6, T = flight(h); a.jump += dt / T; const u = min(1, a.jump); a.x += a.jv * 1.25 * ux * dt; a.y = clamp(a.y + a.jv * 1.25 * uy * dt, TOP, BOT);
      a.z = 4 * u * (1 - u) * h; a.air = soft(sin(PI * u)) * (a.jv < 10 ? .25 : 1); a.rot = (a.jv < 10 ? 2 : a.jv > 80 ? 11 : 7) * cos(PI * u);
      if (a.jump >= 1) { a.jump = undefined; a.z = a.air = a.rot = 0; a.nextHop = W.t + (a.jv > 80 ? .03 : rnd(.12, .3)); spray(a.x, a.y, a.jv > 80 ? 4 : 1, 18); W.tracks.push({ x: a.x, y: a.y, r: 1.6 * a.k, l: 1 }); }
    }
  };
  const pose = (a, dt) => {
    for (const k in a.T) { let t = a.T[k]; if (a.sp !== 'hare') { if (a.breath < 1) t += 0; else if (k === 'na') t += noise(W.t * .7, a.seed) * 1.6 + 2.4 * sin(4 * PI * a.ph) * a.amp - 22 * a.run * (a.sp === 'deer' ? 1 : .6); if (k === 'hd' && !(a.breath < 1)) t += noise(W.t * .6, a.seed + 5) * 2 - 6 * a.run; if (k === 'pitch') t += 5 * sin(2 * PI * a.ph) * a.run * a.amp; } a.P[k] += (t - a.P[k]) * (1 - exp(-dt * (k === 'chew' ? 20 : k === 'pitch' || k === 'drop' ? 7 : a.slow))); }
    if (W.t > a.nextFlick && !(a.breath < 1)) { a.flickT = W.t; a.flickA = rnd(-26, 28); a.nextFlick = W.t + rnd(.6, 6); } a.flick = a.flickA ? a.flickA * max(0, 1 - abs(W.t - a.flickT - .12) / .12) : 0;
    if (W.t > a.nextWag && !(a.breath < 1)) { a.wagT = W.t; a.nextWag = W.t + rnd(2, 9); } const w = W.t - (a.wagT ?? -9); a.wag = w < .7 ? sin(w * 27) * 24 * (1 - w / .7) : 0;
    a.tw += dt * (2 + a.amp * 7 + (a.P.wag || 0) * .3); a.paw += (a.pawTo - a.paw) * min(1, dt * 7); a.pawT += dt * 1.5;
    if (a.sp === 'deer' && !(a.breath < .5) && W.t > a.puff) { puff(a); a.puff = W.t + (a.run > .4 || a.hot > W.t ? .5 : rnd(2.4, 4)); }
  };

  /* ---------- 每一隻自己的想法：個性、需要、記得誰贏過誰 ---------- */
  const LOW = { bold: .5, temper: .5, social: .5, fun: .5, curious: .5 };
  const mind = (a) => { a.m = {}; for (const k in LOW) a.m[k] = clamp((a.is?.[k] ?? .5) + rnd(-.35, .35), .05, 1); a.n = { hunger: rnd(.2, .9), tired: rnd(.6), lonely: rnd(.7), fun: rnd(.7) }; a.mem = new Map(); a.cool = {}; return a; };
  const rank = (a, b) => a.mem.get(b) ?? clamp((a.power - b.power) * 1.2, -1, 1);
  const learn = (w, l, s = .3) => { w.mem.set(l, min(1, rank(w, l) + s)); l.mem.set(w, max(-1, rank(l, w) - s)); };
  const needs = (a, dt) => {
    const n = a.n, m = a.m, up = (k, v) => { n[k] = clamp(n[k] + v * dt, 0, 1); }; up('hunger', .009); up('tired', a.lie ? -.035 : .003 + a.run * .02 + (a.scene ? .008 : 0)); up('lonely', .012 * m.social); up('fun', .014 * m.fun);
  };
  const weigh = (o) => { const l = Object.entries(o).map(([k, v]) => [k, max(0, v)]); let r = rnd(l.reduce((s, q) => s + q[1], 0)); for (const [k, v] of l) if ((r -= v) <= 0) return k; return l[0][0]; };
  const ready = (a, k) => W.t > (a.cool[k] || 0), rest_ = (a, k, x, y) => { a.cool[k] = W.t + rnd(x, y); };
  const drop = (a) => { if (a.food) { a.food.on = null; a.food = null; } a.pawTo = 0; a.T.chew = 0; a.shut = 0; };
  const inView = (a) => a.x > W.x0 + 10 && a.x < W.x1 - 10;
  const others = (a, d, ...sp) => of(...(sp.length ? sp : [a.sp])).filter((b) => b !== a && inView(b) && far(a, b) < d);
  const start = (name, gen, ...who) => { for (const a of who) { a.scene = name; halt(a); a.life = null; a.lie = 0; drop(a); } W.scenes.push({ name, gen, who }); note(name + '：' + who.map((a) => a.id).join('、')); };
  const stop = (s) => { W.scenes = W.scenes.filter((q) => q !== s); for (const a of s.who) if (a.scene === s.name) { a.scene = null; a.z = a.rot = a.tuck = a.box = 0; a.wide = 1; a.clip = a.prey = 0; a.pawTo = 0; a.T.chew = 0; a.turn = a.turn0; if (!a.fear) { halt(a); relax(a); } } };
  // 走近另一隻；對方這段時間照樣做自己的事
  function* near(a, b, d, sp, s = 14) { const e = W.t + s; while (W.t < e) { if (b.scene || b.fear || !inView(b)) return false; if (b.dying) return false; const k = far(a, b); if (k < d) { halt(a); return true; } go(a, b.x + sign(a.x - b.x || 1) * d * .8, b.y, sp); yield; } return false; }
  // 被靠近的那隻自己決定：接受、讓開，或不理
  const answer = (b, a, kind) => {
    const r = rank(b, a), m = b.m, n = b.n;
    if (kind === 'fight') return weigh({ yes: .25 + m.temper + r * .7, leave: .35 + (1 - m.bold) * .7 - r, no: .12 });
    if (kind === 'greet') return weigh({ yes: .2 + m.social + n.lonely, leave: .15 + (1 - m.social) * .5 + max(0, -r) * .4, no: .4 });
    return weigh({ yes: m.fun + n.fun * 1.2, leave: .15 + n.tired * .4, no: .35 + n.hunger * .3 });
  };
  function* leave(b, a, sp = 40) { note(b.id + ' 讓開'); b.lie = 0; b.shut = 0; const d = sign(b.x - a.x || 1), out = b.x + d * 120 > W.x1 || b.x + d * 120 < W.x0; relax(b, b.sp === 'deer' ? { ear: 22, na: 40 } : { ear: 20 }); go(b, b.x + (out ? -d * rnd(180, 300) : d * rnd(90, 220)), b.y + rnd(-22, 22), sp); yield* until(there(b), 9); b.dir = sign(a.x - b.x) || 1; relax(b); yield* wait(rnd(.5, 2.5)); }
  const send = (b, a, sp) => { drop(b); halt(b); b.life = (function* () { yield* leave(b, a, sp); })(); };

  /* ---------- 衝突：沒有劇本，兩隻輪流看對方的反應決定下一步 ---------- */
  const half = (q) => q.k * (q.sp === 'hare' ? 13 : q.sp === 'fox' ? 21 : 63 + 24 * (q.antler > .3 ? q.antler : .6));
  const pace = (a) => (a.sp === 'deer' ? 1 : a.sp === 'fox' ? .9 : .7);
  const LOOKS = {
    deer: { stare: { na: 54, hd: 20, ear: -8 }, threat: { na: 22, hd: 44, ear: 36 }, step: { na: 14, hd: 60, ear: 32, drop: 3 }, back: { na: 58, hd: 16, ear: 24, pitch: 4 }, away: { na: 44, hd: 26, yaw: 1.1 } },
    fox: { stare: { na: 38, hd: 8, ear: -6, tail: 10 }, threat: { na: 26, hd: 2, ear: 44, tail: 42, drop: 2.5, pitch: 7, chew: 3 }, step: { na: 12, hd: 6, ear: 26, drop: 4, tail: -6 }, back: { na: 40, hd: 4, ear: 40, drop: 3, tail: -14 }, away: { na: 34, hd: 14, yaw: 1.1 } },
    hare: { stare: { up: .5, ear: -10 }, threat: { up: 1, ear: 26 }, step: { ear: 30 }, back: { dn: .4, ear: 30 }, away: { ear: 0, yaw: 1 } },
  };
  // 角卡在一起互推，誰力氣大、誰比較有決心就往前
  function* lock(a, b, y) {
    const low = (q, s) => { q.slow = 7; q.T.na = 4 + 4 * noise(W.t * 1.1, s); q.T.nl = 50; q.T.hd = 84 + 5 * noise(W.t * 1.2, s + 3); q.T.ear = 26; q.T.drop = 5; q.T.pitch = -4 + 3 * noise(W.t * 1.3, s + 7); }, gap = () => half(a) + half(b);
    low(a, a.seed); low(b, b.seed); yield* wait(rnd(.2, .6)); const m = (a.x + b.x) / 2, sp = rnd(110, 170); go(a, m + 60, y, sp, 1); go(b, m - 60, y, sp, -1); yield* until(() => b.x - a.x < gap() + 6, 3); a.goal = b.goal = null; a.v = b.v = 0; let o = (a.x * half(b) + b.x * half(a)) / gap(); note('頂角'); spray(o, y, 24, 44);
    for (const q of [a, b]) q.hot = W.t + 10; const o0 = o, will = (q) => q.power + q.nerve * .7, e = W.t + rnd(1.5, 6.5); let v = (will(a) - will(b)) * 50;
    while (W.t < e && abs(o - o0) < 130) {
      v += ((will(a) - will(b)) * 34 + 70 * noise(W.t * 1.7, a.seed) - v) * min(1, W.dt * 4); o = clamp(o + v * W.dt, W.x0 + 90, W.x1 - 90); low(a, a.seed); low(b, b.seed); a.wide = b.wide = 2.2;
      for (const [q, s] of [[a, 1], [b, -1]]) { const tx = o - s * half(q); q.dir = s; q.y += (y - q.y) * min(1, W.dt * 3); q.tv = clamp((tx - q.x) * 6 + v, -110, 110) * s; }
      if (chance(W.dt * 12)) spray(pick([a, b]).x + rnd(-18, 18), y, 3, 26); const l = o > o0 ? b : a; l.nerve -= W.dt * abs(o - o0) * .0018; if (chance(W.dt * .5 * (1 - l.nerve))) break; yield;
    }
    a.wide = b.wide = 1; return o > o0 ? a : b;
  }
  // 站起來互推互打：狐狸、野兔，沒有角的鹿則是揚起前腳踢
  function* rise(a, b, y, dur, rough = 1) {
    const S = { deer: [30, .72, 6], fox: [43, .24, 11], hare: [52, .2, 9] }[a.sp], c = (a.x + b.x) / 2, h = half(a) + half(b), e = W.t + dur; let sway = 0; a.goal = b.goal = null; a.v = b.v = a.tv = b.tv = 0; spray(c, y, 12, 32);
    while (W.t < e) {
      sway += ((a.power + a.nerve - b.power - b.nerve) * 9 + 22 * noise(W.t * 1.9, a.seed)) * W.dt;
      for (const [q, s] of [[a, -1], [b, 1]]) { q.dir = -s; q.x += clamp((c + sway + s * h * S[1] * .5 * (a.sp === 'hare' ? 1 + .4 * sin(W.t * 5) : 1) - q.x) * min(1, W.dt * 8), -150 * W.dt, 150 * W.dt); q.y += (y - q.y) * min(1, W.dt * 4); q.rot += (S[0] + 9 * noise(W.t * S[2] * .4, q.seed) - q.rot) * min(1, W.dt * 11); q.pawTo = 1; q.box += (1 - q.box) * min(1, W.dt * 10); q.T.ear = 32; if (a.sp === 'hare') q.z = max(0, sin(W.t * 8 + q.seed)) * 2.5; else { q.T.chew = a.sp === 'fox' ? 3 * max(0, sin(W.t * 13 + q.seed)) * rough : 0; q.T.hd = (a.sp === 'fox' ? 8 : 24) + 16 * noise(W.t * 4, q.seed); } }
      if (chance(W.dt * 13 * rough)) spray(c + sway + rnd(-8, 8), y - 4, 2, 27, pick([a.C.b, b.C.l, '#f3f7fb'])); if (chance(W.dt * .35)) break; yield;
    }
    while (abs(a.rot) > 2 || abs(b.rot) > 2) { for (const q of [a, b]) { q.rot *= 1 - min(1, W.dt * 9); q.box = q.z = 0; } yield; } for (const q of [a, b]) { q.rot = q.box = q.z = q.pawTo = 0; q.T.chew = 0; } return a.power + a.nerve + rnd(.8) > b.power + b.nerve + rnd(.8) ? a : b;
  }
  // 單方面撲過去：角頂、前腳踢或咬一口，對方往後閃
  function* lunge(q, o) { relax(q, LOOKS[q.sp].step); if (q.sp === 'deer') { if (armed(q)) Object.assign(q.T, { na: 6, hd: 80 }); else q.pawTo = 1; } else if (q.sp === 'fox') q.T.chew = 4; relax(o, LOOKS[o.sp].back); q.slow = o.slow = 9; q.tv = 95 * pace(q); yield* wait(rnd(.1, .25)); o.tv = -110 * pace(o); spray(q.x + q.dir * half(q) * .5, q.y, 9, 32); yield* wait(rnd(.25, .5)); q.tv = o.tv = 0; q.pawTo = 0; q.T.chew = 0; yield* wait(rnd(.1, .3)); }
  function* part(w, l) {
    learn(w, l); l.n.tired = min(1, l.n.tired + .1); const d = sign(l.x - w.x) || 1; note(l.id + ' 認輸'); relax(l, l.sp === 'deer' ? { na: 30, ear: 26, tail: 50 } : { ear: 34, drop: 3, tail: -14 });
    if (chance(.35 + l.m.bold * .3) && !chance(w.m.temper * .5)) { go(l, l.x + d * rnd(100, 200), l.y + rnd(-14, 14), 42 * pace(l)); relax(w, LOOKS[w.sp].stare); yield* wait(rnd(.8, 2.4)); return; }
    l.goal = { x: l.x + d * rnd(220, 420), y: clamp(l.y + rnd(-16, 16), TOP, BOT), sp: 165 }; yield* wait(rnd(.1, .5));
    if (chance(.2 + w.m.temper * .75)) { note(w.id + ' 追趕'); const e = W.t + rnd(.7, 3); while (l.goal && W.t < e) { go(w, l.x - d * half(w) * 1.3, l.y, 152); if (w.sp === 'deer') Object.assign(w.T, { na: 16, hd: 66, ear: 26 }); yield; } }
    halt(w); relax(w, w.sp === 'deer' ? { na: 56, nl: 62, hd: -8 } : {}); yield* wait(rnd(.4, 1.8)); yield* until(there(l), 2);
  }
  function* duel(a, b) {
    if (a.x > b.x) [a, b] = [b, a]; const h = () => half(a) + half(b), [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, h() * 1.05, a, b), far0 = rnd(.75, 1.15); go(a, c - h() * far0, y, 58 * pace(a), 1); go(b, c + h() * far0, y, 58 * pace(b), -1); if (!(yield* until(there(a, b), 14))) return;
    for (const [q, o] of [[a, b], [b, a]]) { q.nerve = .4 + q.m.bold * .45 + rank(q, o) * .3 + rnd(.3); q.act = 'stare'; q.nx = W.t + rnd(.9); relax(q, LOOKS[q.sp].stare); }
    const end = W.t + rnd(10, 26); let hits = 0;
    while (W.t < end) {
      let hit = null; const d = b.x - a.x;
      for (const [q, o] of [[a, b], [b, a]]) {
        q.dir = q === a ? 1 : -1; q.y += (y - q.y) * min(1, W.dt * 2);
        if (W.t > q.nx) {
          if (q.nerve < .05) { yield* part(o, q); return; } const f = q.nerve - o.nerve, t = q.m.temper;
          q.act = weigh({ stare: .6, threat: .5 + t, step: .4 + max(0, f), hit: (d < h() * 2.6 ? 1 : .15) * (.35 + t + f), back: .15 + max(0, -f) * 1.4, away: hits ? .1 + (1 - t) * .3 : .04 }); q.nx = W.t + rnd(.4, 1.6);
          relax(q, LOOKS[q.sp][q.act] || LOOKS[q.sp].step); q.slow = 6; q.pawTo = q.sp === 'deer' && q.act === 'threat' && chance(.6) ? 1 : 0; if (q.act === 'threat') { o.nerve -= rnd(.02, .12) * (1 + q.power - o.power); if (q.sp === 'deer') spray(q.x + q.dir * 14 * q.k, y, 5, 22); }
          if (q.act === 'away' && (o.act === 'away' || o.act === 'back' || chance(1 - o.m.temper))) { note(q.id + ' 不想打了'); go(q, q.x - q.dir * rnd(60, 170), q.y + rnd(-14, 14), 34); yield* wait(rnd(1, 2.4)); return; } if (q.act === 'hit') { hit = [q, o]; break; }
        }
        const v = (q.act === 'step' ? 30 : q.act === 'back' ? -34 : 0) * pace(q); q.tv = (v > 0 && d < h() * 1.15) || (v < 0 && d > h() * 3) ? 0 : v;
      }
      if (hit) {
        const [q, o] = hit; hits++; a.tv = b.tv = 0; a.pawTo = b.pawTo = 0; const r = weigh({ meet: .3 + o.nerve + o.m.temper * .5, dodge: .45, flee: o.nerve < .35 ? .6 : 0 });
        if (r === 'flee') { yield* lunge(q, o); yield* part(q, o); return; }
        if (r === 'dodge') { yield* lunge(q, o); o.nerve -= rnd(.05, .2); q.nerve -= .03; }
        else {
          let w; if (a.sp === 'deer' && armed(a) && armed(b)) w = yield* lock(a, b, y); else { const m = (a.x + b.x) / 2; note(a.sp === 'deer' ? '踢' : a.sp === 'fox' ? '狐狸打架' : '揮拳'); go(a, m - 4, y, 140, 1); go(b, m + 4, y, 140, -1); yield* until(() => b.x - a.x < h() * (a.sp === 'deer' ? 1.05 : 1.2), 1.5); w = yield* rise(a, b, y, rnd(.8, 2.6)); }
          const l = w === a ? b : a; l.nerve -= rnd(.12, .5); w.nerve -= rnd(0, .14); for (const z of [a, b]) { relax(z, LOOKS[z.sp].back); z.tv = -rnd(25, 70) * pace(z); z.nx = W.t + rnd(.5, 1.5); } yield* wait(rnd(.4, .9));
        }
        a.tv = b.tv = 0; a.act = b.act = 'stare';
      }
      yield;
    }
    note('各自走開');
  }
  // 靠近、聞一聞；要不要繼續看當下的心情
  function* greet(a, b) {
    if (a.x > b.x) [a, b] = [b, a]; const [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 75, a, b), kin = a.mum === b || b.mum === a, F = a.sp === 'fox', u = F ? 32 : 76, ny = () => y - min(a.k * a.nk, b.k * b.nk) * (F ? 34 : 68);
    go(a, c - u * a.k, y, F ? 50 : 26, 1); go(b, c + u * b.k, y + 2, F ? 50 : 26, -1); if (!(yield* until(there(a, b), 22))) return; aim(a, c - .5, ny(), F ? 8 : 20); aim(b, c + .5, ny(), F ? 8 : 20); a.T.ear = b.T.ear = -12; note('碰鼻子'); yield* wait(rnd(.8, 3));
    for (const q of [a, b]) q.n.lonely = max(0, q.n.lonely - .5);
    if (kin || (F && chance(.5))) {
      go(a, c - u * .63 * a.k, y - 3, 14, 1); go(b, c + u * .63 * b.k, y + 3, 14, -1); yield* until(there(a, b), 4); note('理毛');
      for (let i = 0; i < 6; i++) { const p = i && chance(.4) ? pick([a, b]) : a.mum ? b : a, q = p === a ? b : a; relax(q, { ear: 18, na: 40 }); const e = W.t + rnd(1, 4), sx = rnd(-14, 14), n = body(q, S_(q))(F ? [-15, -38] : [-30 + sx, -90]), tx = q.x - n[0] * q.k * q.dir, ty = q.y + n[1] * q.k; while (W.t < e) { p.slow = 5; aim(p, tx + 3 * sin(W.t * 2.3), ty + 4 * sin(W.t * 5.5), 30); p.T.chew = max(0, sin(W.t * 11)) * .7; yield; } p.T.chew = 0; if (chance(.35)) { note(q.id + ' 走開'); go(q, q.x - q.dir * rnd(60, 140), q.y + rnd(-10, 10), 26); yield* wait(.8); return; } }
    }
  }
  // 玩耍：誰想跑、誰想追、誰想休息都由牠們自己決定
  function* romp(a, b) {
    if (a.x > b.x) [a, b] = [b, a]; const [c, y0] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 70, a, b); go(a, c - 34, y0, 60, 1); go(b, c + 34, y0 + 1, 60, -1); if (!(yield* until(there(a, b), 14))) return;
    const end = W.t + rnd(8, 28); while (W.t < end) {
      const p = rnd(a.n.fun + a.m.fun) > rnd(b.n.fun + b.m.fun) ? a : b, q = p === a ? b : a, act = weigh({ bow: .8, run: .5 + p.m.bold, wrestle: .7, sniff: .3, stop: 1.1 - p.n.fun - p.m.fun * .4 }); p.n.fun = max(0, p.n.fun - .12); q.n.fun = max(0, q.n.fun - .07); p.dir = q.x > p.x ? 1 : -1; q.dir = -p.dir;
      if (act === 'stop') { note(p.id + ' 不玩了'); go(p, p.x - p.dir * rnd(70, 160), p.y + rnd(-12, 12), 44); yield* wait(rnd(.8, 1.6)); return; }
      if (act === 'bow') { relax(p, { pitch: -20, drop: 3, na: 40, hd: 0, tail: 55, wag: 18 }); note('狐狸邀玩'); yield* wait(rnd(.5, 1.6)); relax(p); }
      else if (act === 'sniff') { relax(p, { na: 6, hd: 20, wag: 8 }); go(p, q.x - p.dir * 30 * p.k * 1.6, q.y + 3, 30, p.dir); yield* wait(rnd(1, 2)); }
      else if (act === 'run') {
        const d = chance(.75) ? -p.dir : p.dir, x = p.x + d * rnd(110, 280), to = clearing(x > W.x1 - 40 || x < W.x0 + 40 ? p.x - d * rnd(120, 220) : x, rnd(TOP + 6, BOT), 45, p, q), chase = chance(.45 + q.m.fun * .5); go(p, ...to, rnd(105, 145)); yield* wait(rnd(.1, .5)); const e = W.t + rnd(1.5, 4); if (chase) note(q.id + ' 追著玩');
        while (p.goal && W.t < e) { if (chase) go(q, p.x - p.dir * 30, p.y, 142); else q.dir = p.x > q.x ? 1 : -1; yield; } halt(p); halt(q); yield* wait(rnd(.1, .5)); if (!chase) { yield* wait(rnd(.4, 1.4)); if (chance(.5)) { note(p.id + ' 跑回來'); go(p, q.x + sign(p.x - q.x) * 40, q.y, 70); yield* until(there(p), 4); } }
      } else { const l = p.x < q.x ? p : q, r = l === p ? q : p, m = (l.x + r.x) / 2, y = (l.y + r.y) / 2; go(l, m - 6, y, 85, 1); go(r, m + 6, y, 85, -1); yield* until(() => r.x - l.x < (half(l) + half(r)) * 1.2, 3); l.nerve = r.nerve = .5; note('狐狸撲打'); yield* rise(l, r, y, rnd(.7, 2.4), .4); }
      yield;
    }
  }

  /* ---------- 自己一隻做的事 ---------- */
  const munch = (a) => { a.T.chew = .9 * max(0, sin(W.t * 6.2 + a.seed)); };
  const tuft = (a) => W.grass.filter((p) => p.n > .25 && !p.on && p.x > W.x0 + 20 && p.x < W.x1 - 20).sort((p, q) => far(a, p) - far(a, q)).slice(0, 3);
  function* watch(a) { // 注意到什麼就看什麼：正在動的、離得近的先看
    const l = W.all.filter((b) => b !== a && far(a, b) < 420).sort((p, q) => far(a, p) - p.v * 2 - far(a, q) + q.v * 2), b = l[Math.floor(rnd(min(3, l.length)))], e = W.t + rnd(1.2, 5 + a.m.curious * 3); if (a.sp === 'hare') relax(a, { up: chance(.6) ? 1 : 0, ear: -12 }); else relax(a, a.sp === 'deer' ? { na: rnd(48, 66), hd: rnd(12, 26) } : { na: 54, hd: 6 });
    while (W.t < e) { if (b) { a.dir = b.x > a.x ? 1 : -1; if (a.sp !== 'hare') a.T.yaw = clamp((b.y - a.y) / 60, -.5, .5) * a.dir; } if (chance(W.dt * .25)) return; yield; }
  }
  function* roam(a, sp) { const far_ = rnd(80, 200 + a.m.curious * 260), d = chance(.65) ? a.dir : -a.dir; relax(a); go(a, ...nice(() => [a.x + d * far_ + rnd(-40, 40), rnd(TOP + 3, BOT)]), sp * rnd(.8, 1.25)); const e = W.t + 20; while (a.goal && W.t < e) { if (chance(W.dt * .05)) { halt(a); note(a.id + ' 改變主意'); return; } yield; } yield* wait(rnd(.2, 1.5)); }
  function* dig(a, p) { // 用前腳刨開雪找地衣和枯草；吃多久、要不要抬頭看都看當下
    p.on = a; a.food = p; const reach = () => 52 * depth(p.y) * a.size * sqrt(a.nk), d = a.x < p.x ? 1 : -1; go(a, p.x - d * reach(), p.y, rnd(16, 30) * (a.mum ? 1.4 : 1), d); relax(a, { na: rnd(20, 44) }); if (!(yield* until(there(a), 25))) return; a.dir = d; yield* wait(rnd(.1, .9));
    if (p.snow > 0) { a.T.na = 14; a.T.hd = 52; note(a.id + ' 刨雪'); const e = W.t + 6; while (p.snow > .05 && W.t < e) { a.pawTo = noise(W.t * .9, a.seed) > -.45 ? 1 : 0; if (a.pawTo) { if (chance(W.dt * 9)) spray(a.x + a.dir * 14 * a.k, a.y, 2, 16); p.snow = max(0, p.snow - W.dt * .4); } yield; } p.snow = 0; a.pawTo = 0; }
    note(a.id + ' 吃草'); let sx = 0, nx = W.t; while (p.n > .05 && a.n.hunger > .04) { if (W.t > nx) { sx = rnd(-5, 5); nx = W.t + rnd(.8, 3.2); if (chance(.12 + (1 - a.m.bold) * .2)) { a.T.na = rnd(20, 56); a.T.nl = 56; a.T.hd = 26; a.T.yaw = rnd(-.8, .8); const e = W.t + rnd(.6, 3); while (W.t < e) { munch(a); yield; } } } a.slow = 3.4; aim(a, p.x + sx, p.y - 1.5, 72); munch(a); p.n = max(0, p.n - W.dt * .022); a.n.hunger = max(0, a.n.hunger - W.dt * .05); if (chance(W.dt * .02)) break; yield; }
    a.T.chew = 0; relax(a);
  }
  function* browse(a) { // 吃樹枝上垂下來的地衣
    const t = trees.filter((q) => q.x > W.x0 + 40 && q.x < W.x1 - 40 && q.y - 12 >= TOP).sort((p, q) => far(a, p) - far(a, q))[0]; if (!t) return void (yield* watch(a)); const d = a.x < t.x ? 1 : -1; go(a, t.x - d * (t.w * .28 + 58 * a.k), t.y - 7, 22, d); relax(a); if (!(yield* until(there(a), 25))) return; note(a.id + ' 啃樹枝');
    for (let i = 0; i < 1 + rnd(4); i++) { aim(a, t.x - d * t.w * .24, t.y - rnd(70, 105) * a.k, rnd(-8, 12)); const e = W.t + rnd(.8, 3.4); while (W.t < e) { munch(a); a.n.hunger = max(0, a.n.hunger - W.dt * .025); yield; } } a.T.chew = 0; relax(a);
  }
  function* bed(a, by) { // 趴下來休息、反芻；小鹿會去靠著媽媽
    if (by) { go(a, by.x - by.dir * 6, by.y + 5, 34, by.dir); if (!(yield* until(there(a), 14)) || !by.lie) return; } else { const [x, y] = nice(() => [a.x + rnd(-90, 90), rnd(TOP + 8, BOT)], 50); go(a, x, y, 22); if (!(yield* until(there(a), 14))) return; } relax(a, a.sp === 'fox' ? { na: 34, hd: 8 } : { na: 40, hd: 24 }); a.lie = 1; note(a.id + ' 趴下休息'); yield* laze(a, by);
  }
  function* laze(a, by) {
    const e = W.t + rnd(12, 45); while (W.t < e && a.n.hunger < .97) { a.T.chew = a.sp === 'deer' && !a.shut && noise(W.t * .4, a.seed) > -.2 ? .8 * max(0, sin(W.t * 5 + a.seed)) : 0; if (chance(W.dt * .16)) relax(a, (a.shut = +chance(.4)) ? a.sp === 'fox' ? { na: rnd(-34, -20), hd: 4, ear: 10 } : { na: rnd(-20, -4), hd: rnd(20, 40), ear: 10, yaw: rnd(-.6, .6) } : { na: rnd(34, 58), hd: rnd(14, 30), yaw: rnd(-.8, .8) }); if (by && !by.lie && chance(W.dt * .5)) break; yield; }
    a.T.chew = 0; a.lie = 0; a.shut = 0; relax(a); yield* until(() => a.down < .05, 3); yield* wait(rnd(.3, 1.2));
  }
  function* caper(a) { // 小鹿自己亂跑亂跳，媽媽不一定理牠
    const m = a.mum || a; a.turn = 5; note(a.id + ' 跑跳'); while (a.n.fun > .15) { a.n.fun -= rnd(.08, .25); go(a, m.x + rnd(-150, 150), m.y + rnd(-14, 14), rnd(70, 125)); while (a.goal) { if (!a.z && a.run > .5 && chance(W.dt * 1.8)) { let u = 0; const h = rnd(9, 15); while (u < 1) { u = min(1, u + W.dt / flight(h)); a.z = 4 * u * (1 - u) * h; a.T.pitch = 12 * cos(PI * u); yield; } a.z = 0; a.T.pitch = 0; spray(a.x, a.y, 5, 20); } if (chance(W.dt * .3)) halt(a); yield; } if (chance(.4)) { relax(a, { pitch: -14, na: 20, hd: 10, tail: 50 }); yield* wait(rnd(.3, .9)); relax(a); } } a.turn = a.turn0;
  }
  function* sniff(a) { const t = W.tracks.length && chance(.6) ? pick(W.tracks) : null; if (t && far(a, t) < 300) go(a, t.x, t.y, 38); else go(a, a.x + a.dir * rnd(20, 80), a.y + rnd(-10, 10), 30); relax(a, { na: -8, hd: 30 }); yield* until(there(a), 9); const e = W.t + rnd(.6, 3); while (W.t < e) { a.slow = 6; aim(a, a.x + a.dir * (22 + 5 * sin(W.t * 3)) * a.k, a.y - 1, 48); yield; } relax(a); }
  function* nibble(a) { const p = pick(tuft(a)); if (!p) return void (yield* watch(a)); const d = a.x < p.x ? 1 : -1; go(a, p.x - d * 14 * a.k, p.y + 1, rnd(26, 42), d); relax(a); if (!(yield* until(there(a), 14))) return; a.T.dn = 1; note(a.id + ' 吃草'); while (p.n > .08 && a.n.hunger > .05) { munch(a); p.n = max(0, p.n - W.dt * .008); a.n.hunger = max(0, a.n.hunger - W.dt * .06); if (chance(W.dt * (.15 + (1 - a.m.bold) * .3))) { a.T.dn = 0; a.T.up = 1; a.T.ear = -12; const q = W.t + rnd(.5, 2.6); while (W.t < q) { munch(a); yield; } a.T.up = 0; a.T.dn = 1; } if (chance(W.dt * .03)) break; yield; } relax(a); }
  // 主動去找另一隻，看對方怎麼回應
  function* seek(a, b, kind, name, scene) {
    relax(a, kind === 'fight' ? LOOKS[a.sp].step : {}); if (!(yield* near(a, b, kind === 'fight' ? half(a) + half(b) + 45 : 95, kind === 'greet' ? 28 : 56 * pace(a)))) return; if (!free(b) && b.busy > W.t + 3) return;
    for (let i = 0; i < 2; i++) { const r = answer(b, a, kind); if (r === 'yes') { start(name, scene(a, b), a, b); return void (yield); } if (r === 'leave') { if (kind === 'fight') learn(a, b, .08); send(b, a, kind === 'fight' ? rnd(50, 120) : 34); relax(a, { na: 48 }); yield* wait(rnd(.5, 1.8)); return; } note(b.id + ' 不理 ' + a.id); if (kind !== 'fight' || !chance(a.m.temper)) break; a.tv = 40 * pace(a); yield* wait(.4); a.tv = 0; yield* wait(rnd(.3, .9)); }
    yield* watch(a);
  }
  const nearest = (a, l) => l.sort((p, q) => far(a, p) - far(a, q))[0];
  const IDEAS = {
    deer: (a) => {
      const { n, m } = a, l = others(a, 430).filter((b) => !b.scene && !b.fear), o = [[n.hunger * 1.4 + .1, '覓食', () => { const p = pick(tuft(a)); return p ? dig(a, p) : browse(a); }], [n.hunger * .6 + .1, '樹枝', () => browse(a)], [.35 + m.curious * .4, '看', () => watch(a)], [.25 + m.curious * .5, '走走', () => roam(a, 26)], [n.tired * 1.3 - n.hunger * .3, '休息', () => bed(a)]];
      const rob = nearest(a, l.filter((b) => b.food && b !== a.mum && b.mum !== a)), foe = pick(l.filter((b) => armed(a) && armed(b) && grown(a) && grown(b))), rut = W.m > 9 && W.m < 10.4 && foe && a.sex === 'm' && foe.sex === 'm' ? .6 : 0, pal = a.mum && l.includes(a.mum) && chance(.7) ? a.mum : pick(l);
      if (rob && !a.mum && ready(a, 'rob')) o.push([n.hunger * .7 + m.temper * .5 + rank(a, rob) * .5, '搶食', () => { rest_(a, 'rob', 14, 40); return seek(a, rob, 'fight', '馴鹿搶食', duel); }]);
      if (foe && ready(a, 'spar')) o.push([m.temper * .7 + n.fun * .5 + rut, '較勁', () => { rest_(a, 'spar', 18, 50); a.n.fun *= .4; return seek(a, foe, 'fight', '馴鹿較勁', duel); }]);
      if (pal && ready(a, 'greet')) o.push([n.lonely * .8, '找同伴', () => { rest_(a, 'greet', 25, 70); return seek(a, pal, 'greet', '馴鹿打招呼', greet); }]);
      if (a.mum) { const d = far(a, a.mum); if (a.age < .6) o.push([n.hunger * 1.9 + .1, '喝奶', () => nurse(a)]); if (a.age < .12) o[0][0] = o[1][0] = 0; o.push([n.fun * 1.2, '跑跳', () => caper(a)], [d > 170 ? 1.7 : .1, '跟媽媽', function* () { relax(a); go(a, a.mum.x + rnd(-60, 60), a.mum.y + rnd(-8, 8), rnd(34, 70)); yield* until(there(a), 14); }]); if (a.mum.lie) o.push([1 + n.tired, '靠著媽媽', () => bed(a, a.mum)]); }
      return o;
    },
    fox: (a) => {
      const { n, m } = a, o = [[.35 + m.curious * .3, '巡視', () => roam(a, 44)], [.2 + m.curious * .4, '聞', () => sniff(a)], [.3, '看', () => watch(a)]]; if (!inView(a)) return [[1, '回來', () => roam(a, 50)]];
      if (!a.mum && !of('fox').some((c) => c.mum === a) && ready(a, 'out')) o.push([.25 + (1 - m.social) * .3, '離開', function* () { rest_(a, 'out', 40, 110); a.goal = { x: chance(.5) ? W.x0 - 90 : W.x1 + 90, y: rnd(TOP + 6, BOT), sp: 48 }; relax(a); yield* until(there(a), 22); yield* wait(rnd(4, 12)); }]);
      const v = nearest(a, W.voles.filter((q) => W.t > q.gone && far(a, q) < 420)), h = nearest(a, others(a, 460, 'hare').filter(free)), f = nearest(a, others(a, 650).filter((q) => free(q))), kid = !grown(a), kin = f && (kid || !grown(f) || f.mum === a || a.mum === f);
      o.push([n.tired * 1.2 - n.hunger * .2, '休息', () => bed(a)]); if (a.mum && far(a, a.mum) > 90) o.push([1.3, '跟媽媽', function* () { relax(a); go(a, a.mum.x + rnd(-50, 50), a.mum.y + rnd(-8, 8), rnd(40, 80)); yield* until(there(a), 9); }]);
      const busy = of('fox').find((q) => q !== a && q.scene === '捕田鼠' && far(a, q) < 190); if (busy) o.push([3, '走開', function* () { relax(a); const d = sign(a.x - busy.x) || 1, x = a.x + d * rnd(140, 240); go(a, x < W.x0 + 30 || x > W.x1 - 30 ? busy.x - d * rnd(200, 300) : x, a.y + rnd(-14, 14), 46); yield* until(there(a), 9); }]);
      if (v && a.age > .3 && ready(a, 'mouse') && !others(a, 130, 'fox').length) o.push([n.hunger * 1.1 + .1, '田鼠', () => { rest_(a, 'mouse', 25, 70); start('捕田鼠', mousing(a, v), a); return wait(0); }]);
      if (h && !kid && ready(a, 'hunt')) o.push([n.hunger * .9 + m.bold * .35, '野兔', () => { rest_(a, 'hunt', 60, 180); start('獵野兔', hunt(a, h), a, h); return wait(0); }]);
      if (f && ready(a, 'fox')) o.push([kin ? 0 : m.temper * .7 + .2, '趕走對方', () => { rest_(a, 'fox', 22, 60); return seek(a, f, 'fight', '狐狸爭地盤', duel); }], [n.fun * .8 + m.social * .2 + kid * .5, '玩', () => { rest_(a, 'fox', kid ? 8 : 30, kid ? 20 : 70); return seek(a, f, 'play', '狐狸玩耍', romp); }], [n.lonely * .5, '打招呼', () => { rest_(a, 'fox', 20, 50); return seek(a, f, 'greet', '狐狸打招呼', greet); }]);
      return o;
    },
    hare: (a) => {
      const { n, m } = a, b = nearest(a, others(a, 320).filter((q) => free(q) && grown(q) && grown(a))), o = [[n.hunger * 1.2 + .15, '吃', () => nibble(a)], [.3 + (1 - m.bold) * .3, '看', () => watch(a)], [.2 + m.curious * .3, '走走', () => roam(a, 38)], [n.tired * .7, '縮著', function* () { relax(a, { dn: .25, ear: 26 }); a.n.tired *= .4; yield* wait(rnd(3, 11)); }]];
      if (b && ready(a, 'box')) o.push([m.temper * .75 + n.fun * .4, '打架', () => { rest_(a, 'box', 14, 45); a.n.fun *= .4; return seek(a, b, 'fight', '野兔打架', duel); }]); return o;
    },
  };
  // 想一想：依現在的需要和個性替每個念頭打分，做分數最高的；剛做過的比較不想再做
  const TIRING = new Set(['搶食', '較勁', '跑跳', '野兔', '趕走對方', '玩', '打架', '離開']);
  function* think(a) { for (;;) { const l = IDEAS[a.sp](a).map((o) => [o[0] + rnd(.4) - (a.want === o[1] ? .3 : 0) + (TIRING.has(o[1]) ? -1.3 : o[1] === '休息' || o[1] === '縮著' ? 1.1 : 0) * (a.frail || 0), o[1], o[2]]).sort((p, q) => q[0] - p[0])[0]; a.want = l[1]; yield* l[2](); if (!a.scene) { drop(a); a.lie = 0; } yield; } }
  const LIFE = { deer: think, fox: think, hare: think };
  function* then(a, first) { yield* first; if (!a.scene) { drop(a); a.lie = 0; } yield* think(a); }

  /* ---------- 四季和一生 ---------- */
  const TURN = [[2.6, 3.6], [5.3, 6.3], [8.3, 9.3], [10.5, 11.5]]; // 季節照實際日期（台灣時間），月份 0 是一月初
  const tone = (l) => { const i = Math.floor(W.x) % 4; return mix(l[i], l[(i + 1) % 4], W.x % 1); };
  const season = (dt) => {
    if (W.t >= W.seen) { const d = new Date(W.epoch + W.t * 1000 + 288e5), y = d.getUTCFullYear(), k = d.getUTCMonth(); W.m = k + (d.getUTCDate() - 1 + d.getUTCHours() / 24) / new Date(Date.UTC(y, k + 1, 0)).getUTCDate(); W.yr = y + W.m / 12; } W.x = TURN.reduce((s, [a, b]) => s + ease((W.m - a) / (b - a)), 0) % 4; W.snow = W.x < 1 ? 1 - W.x : W.x > 3 ? W.x - 3 : 0; W.bloom = clamp(W.x < 1.5 ? (W.x - .55) * 2.2 : (2.7 - W.x) * 1.6, 0, 1);
    if (W.t < W.seen) return; W.seen = W.t + .2; W.dust = tone(['#ffffff', '#8fae72', '#8a9a5c', '#b0905a']); W.print = tone(['#7f97bd', '#6a955c', '#4f7f48', '#93794a']); W.blade = [tone(['#a08c5c', '#6fa34c', '#4f8a3f', '#b08a45']), tone(['#7d7350', '#4f8a45', '#3b7038', '#8c6a38'])];
  };
  const BIG = () => W.x1 - W.x0 > 800, cap = (sp) => ({ deer: [5, 7], fox: [3, 4], hare: [4, 6] })[sp][+BIG()];
  const since = (m) => (W.m - m + 12) % 12, grown = (a) => a.age > { deer: 1.5, fox: .6, hare: .4 }[a.sp], armed = (a) => a.antler > .3 && !a.velvet;
  const gone = (a) => { drop(a); a.gone = 1; for (const b of W.all) { if (b.mum === a) b.mum = null; if (b.kin === a) b.kin = null; b.mem.delete(a); } };
  // 體型、比例、毛色和鹿角都跟著年紀與季節改變
  const SMALL = { deer: [.42, .92], fox: [.42, 5], hare: [.38, 6] };
  const grow = (a) => {
    const [s, v] = SMALL[a.sp], u = 1 - exp(-a.age * v), old = clamp((a.age / a.span - .78) / .2, 0, 1), young = clamp(1 - u * 1.25, 0, 1); a.old = old; a.frail = max(a.ill, old * .8); a.size = a.full * lerp(s, 1, u); a.belly = a.belly0 * (1 + .17 * (a.preg ? a.preg : 0)) * (1 - .07 * a.frail);
    a.nk = lerp(a.nk0, .76, young); a.hs = lerp(a.hs0, a.sp === 'deer' ? 1.2 : 1.12, young); a.face = lerp(1, .78, young);
    if (a.sp === 'deer') {
      const calf = a.age < 1, bull = a.sex === 'm' && a.age > 4, [g0, g1, off] = calf ? [6.5, 9.5, 3.8] : a.sex === 'f' ? [5.3, 8.4, a.preg || a.calved ? a.due : 3.5] : bull ? [2.6, 7, 10.7] : [3.8, 7.6, 2.8], t = since(g0), L = t < g1 - g0 ? ease(t / (g1 - g0)) : t < (off - g0 + 12) % 12 ? 1 : 0;
      const top = calf ? .22 : a.sex === 'm' ? lerp(.45, 1, clamp((a.age - 1) / 4, 0, 1)) : a.rack * clamp(a.age / 2.5, .6, 1); if (a.antler > .3 && L === 0 && inView(a) && !calf) { W.sheds.push({ x: a.x + rnd(-20, 20), y: a.y + 1, k: a.k * a.antler, l: 1, d: a.dir }); note(a.id + ' 掉角'); }
      a.antler = L * top < .04 ? 0 : L * top; a.velvet = L > 0 && L < 1; a.tines = calf ? 0 : max(2, Math.round(a.tn * clamp(a.age / 3, .5, 1))); a.shag = a.shag0 * (.2 + .8 * W.snow);
    }
    const C = a.C = {}; for (const k in a.C0) { let c = mix(a.C1[k], a.C0[k], W.snow); if (young > 0) c = mix(c, a.C2[k], min(1, young * 1.3)); if (a.ill > .2) c = mix(c, '#8f8a85', .3 * a.ill); C[k] = c; } C.face = mix(C.b, '#d6d0ca', .5 * old);
  };
  const sp_ = { deer: 4.9, fox: 3.1 };
  const born = (a, sex, age) => { // 每一隻出生時就決定自己的體型、毛色和大概能活多久
    a.sex = sex; a.age = age; a.full = a.size; a.belly0 = a.belly || 1; a.nk0 = a.nk; a.hs0 = a.hs; a.shag0 = a.shag || 0; a.rack = a.antler || .6; a.tn = a.tines || 4; a.antler = 0; a.ill = 0; a.preg = 0; a.due = { deer: rnd(4.4, 5.5), fox: rnd(2.9, 3.3), hare: 0 }[a.sp]; if (age > .7 && !a.mum && sp_[a.sp]) { const f = since(sp_[a.sp] + rnd(-.3, .3)) / 12; a.age = max(0, Math.round(age - f)) + f; if (!grown(a)) a.age++; } a.span = { deer: sex === 'f' ? rnd(11, 15) : rnd(8, 12), fox: rnd(3, 6), hare: rnd(2.5, 5) }[a.sp]; a.span = max(a.span, a.age + .5);
    const c = a.C, tint = (to, t, o = {}) => { const q = {}; for (const k in c) q[k] = mix(c[k], to, t); return Object.assign(q, o); }; a.C0 = c; a.C1 = a.sp === 'deer' ? tint('#5d3f2c', .55, { rump: c.rump, neck: mix(mix(c.b, '#5d3f2c', .5), c.neck || c.b, .3) }) : a.sp === 'hare' && a.look !== 'brown' ? { ...LOOK.brown().C } : c; a.C2 = a.sp === 'deer' ? tint('#9a6238', .55, { rump: c.rump }) : a.sp === 'fox' ? tint('#6b5648', .6) : a.C1; grow(a); return a;
  };
  const add = (sp, look, sex, age, o) => { W.count[sp] = (W.count[sp] || 0) + 1; const a = born(make(sp, { look, turn: { deer: 3.3, fox: 5, hare: 7 }[sp], id: { deer: '馴鹿', fox: '狐狸', hare: '野兔' }[sp] + W.count[sp], ...o }), sex, age); a.k = depth(a.y) * a.size; W.all.push(a); return a; };
  const looks = (sp, sex) => pick(sp === 'deer' ? (sex === 'm' ? ['bull', 'young'] : ['doe', 'pale', 'dark']) : sp === 'fox' ? ['red', 'dusk'] : ['brown', 'white', 'snow']);

  // 出生：母鹿離開鹿群趴下，小鹿生下來，舔乾，搖搖晃晃站起來，然後喝奶
  function* birth(a) {
    const [x, y] = clearing(a.x, a.y, 110, a); note(a.id + ' 找地方生產'); relax(a, { na: 20 }); go(a, x, y, 26); yield* until(there(a), 20); a.lie = 1; relax(a, { na: 34, ear: 14 }); yield* wait(rnd(6, 9)); const sex = chance(.5) ? 'm' : 'f'; for (const b of W.all) if (b.mum === a) b.mum = null;
    const c = add('deer', looks('deer', sex), sex, 0, { x: a.x - a.dir * 22 * a.k, y: a.y - 1.2, mum: a, dir: a.dir }); c.C2 = Object.fromEntries(Object.entries(c.C2).map(([k, v]) => [k, mix(v, a.C1[k] || v, .3)])); c.down = c.lie = 1; c.life = arrive(c); a.preg = 0; a.calved = 1; note(c.id + ' 出生');
    yield* wait(rnd(1.5, 3)); a.lie = 0; yield* until(() => a.down < .05, 4); go(a, c.x - a.dir * 78 * a.k, a.y + 1, 30, a.dir); yield* until(there(a), 9); note('舔小鹿'); const e = W.t + rnd(7, 11); while (W.t < e) { a.slow = 4; aim(a, c.x + 4 * sin(W.t * 1.7), c.y - lerp(30, 15, c.down) * c.k * 1.6 + 2 * sin(W.t * 5), 42); a.T.chew = max(0, sin(W.t * 10)) * .7; yield; } relax(a); a.T.chew = 0; yield* wait(rnd(5, 9));
  }
  function* arrive(c) {
    c.wet = 1; // 剛出生還站不起來，不會跑也不會被邀去玩
    relax(c, { na: 10, hd: 20, ear: 24 }); yield* wait(rnd(5, 7)); relax(c, { na: 44 }); yield* wait(rnd(1, 2));
    for (let i = 0; i < 1 + rnd(3); i++) { c.lie = rnd(.35, .6); note(c.id + ' 想站起來'); yield* wait(rnd(.8, 1.4)); c.lie = 1; yield* wait(rnd(.6, 1.6)); } c.lie = 0; c.wide = 2; const e = W.t + 4; while (W.t < e) { c.T.pitch = 5 * noise(W.t * 2.4, c.seed); yield; } c.wide = 1; c.T.pitch = 0; c.wet = 0; c.n.hunger = .9; yield* nurse(c);
  }
  function* nurse(c) { const m = c.mum; if (!m || m.dying) return; const at = () => [m.x + m.dir * 8 * m.k, m.y + 2.4]; go(c, ...at(), 40, -m.dir); if (!(yield* until(there(c), 10)) || c.mum !== m) return; if (free(m) && !m.lie && !m.preg) { m.life = (function* () { halt(m); relax(m, { na: 46 }); yield* wait(rnd(6, 11)); })(); } note(c.id + ' 喝奶'); const e = W.t + rnd(4, 10); while (W.t < e && c.mum === m && far(c, m) < 60 && !m.goal) { c.dir = -m.dir; c.slow = 5; aim(c, m.x + m.dir * 24 * m.k, m.y - 48 * m.k + 1.4 * sin(W.t * 2.4), -14); c.T.tail = 40; c.n.hunger = max(0, c.n.hunger - W.dt * .12); yield; } relax(c); }
  // 狐狸在洞裡生，小狐狸大一點才跟著媽媽出來
  function* den(a) { note(a.id + ' 回洞裡生產'); const s = a.x > (W.x0 + W.x1) / 2 ? 1 : -1; relax(a); a.goal = { x: s > 0 ? W.x1 + 90 : W.x0 - 90, y: a.y, sp: 48 }; yield* until(there(a), 40); yield* wait(rnd(8, 20)); const n = clamp(cap('fox') - of('fox').length, 0, 1 + Math.floor(rnd(3))); a.preg = 0; for (let i = 0; i < n; i++) { const sex = chance(.5) ? 'm' : 'f'; add('fox', looks('fox', sex), sex, since(3.1) / 12, { x: a.x + s * (14 + i * 16), y: clamp(a.y + rnd(-8, 8), TOP + 4, BOT), mum: a, dir: -s }); } if (n) note(a.id + ' 帶小狐狸出來'); go(a, a.x - s * rnd(230, 340), rnd(TOP + 10, BOT), 34); yield* until(there(a), 20); yield* wait(2); }
  function* litter(a) { const p = pick(tuft(a)); if (p) { go(a, p.x, p.y - 2, 34); yield* until(there(a), 12); } relax(a, { dn: .25, ear: 26 }); yield* wait(rnd(3, 5)); const n = clamp(cap('hare') - of('hare').length, 0, 1 + Math.floor(rnd(2))); for (let i = 0; i < n; i++) add('hare', a.look, chance(.5) ? 'm' : 'f', .02, { x: a.x + rnd(-14, 14), y: a.y - 1 - i, mum: a }); if (n) note(a.id + ' 生小兔'); relax(a); yield* wait(rnd(1, 3)); }
  function* depart(a) { a.leaving = W.t + 40; note(a.id + ' 離開，去找自己的地方'); relax(a); a.goal = { x: a.x > (W.x0 + W.x1) / 2 ? W.x1 + 100 : W.x0 - 100, y: a.y, sp: a.sp === 'deer' ? 30 : 48 }; yield* until(there(a), 60); if (!inView(a)) gone(a); }

  // 死亡：走到安靜的地方趴下，呼吸慢慢停；同伴會過來聞一聞。之後雪或草慢慢蓋上去，那裡的花草會長得比較好
  function* fade(a) {
    note(a.id + ' 走不動了'); const [x, y] = nice(() => [a.x + rnd(-110, 110), rnd(TOP + 8, BOT - 4)], 70), F = a.sp === 'fox', H = a.sp === 'hare'; relax(a, H ? { ear: 26 } : { na: F ? 14 : 16, hd: 24, ear: 18 }); go(a, x, y, H ? 22 : 15); yield* until(there(a), 16); halt(a); if (H) relax(a, { dn: .4, ear: 30 }); else { a.lie = 1; relax(a, { na: F ? 20 : 26, hd: 20, ear: 16 }); } yield* wait(rnd(4, 7));
    if (H) relax(a, { dn: .62, ear: 40 }); else relax(a, { na: F ? -34 : -31, hd: F ? 0 : 6, ear: 20 }); a.slow = .7; yield* wait(4); a.shut = 1; const e = W.t + 7; while (W.t < e) { a.breath = (e - W.t) / 7; yield; } a.breath = 0; a.dead = W.t; note(a.id + ' 死去'); W.rest.push({ x: a.x, y: a.y, k: a.k * { deer: 1, fox: .62, hare: .45 }[a.sp], t: W.t + 16, b: Array.from({ length: 26 }, () => [rnd(-46, 46), rnd(6, 15), rnd(-4, 4), rnd(.7, 1.2), pick(['#f3e9ff', '#ffd76a', '#f2a7b8', '#ffffff']), rnd()]) });
    for (const b of of(a.sp)) if (b !== a && !b.scene && !b.fear && far(a, b) < 420 && (b.mum === a || a.mum === b || chance(.55))) { drop(b); halt(b); b.lie = 0; b.life = visit(b, a); } gone2(a); for (;;) yield;
  }
  const gone2 = (a) => { for (const b of W.all) if (b.mum === a) { b.kin = a; b.mum = null; } };
  function* visit(b, a) { const s = sign(b.x - a.x) || 1, kin = b.kin === a || a.mum === b, H = b.sp === 'hare', d = b.sp === 'deer' ? 84 : b.sp === 'fox' ? 34 : 24; relax(b); yield* wait(rnd(0, 4)); go(b, a.x + s * (d * b.k + 16 * a.k + rnd(4)), a.y + rnd(-2, 3), H ? 30 : 24, -s); if (!(yield* until(there(b), 22))) return; note(b.id + ' 靠近聞一聞'); const e = W.t + rnd(3, 6) + (kin ? 9 : 0); while (W.t < e) { if (H) b.T.dn = .4; else { b.slow = 3; aim(b, a.x + s * 10 * a.k + 3 * sin(W.t), a.y - 13 * a.k, 40); } yield; } relax(b); yield* wait(rnd(1, 4)); }

  // 每隔一下檢查：年紀、懷孕、生病、離家、搬來
  const life = (dt) => {
    if (W.t < W.check) return; const dd = (W.t - W.check + .25) / DAY; W.check = W.t + .25; const winter = W.snow > .5 ? 1.8 : 1, busy = W.all.some((a) => a.dying);
    for (const a of W.all) {
      if (a.dead) { if (W.t > a.dead + 52) gone(a); continue; } a.age += dd / 365.25; grow(a); if (a.dying) continue; const n = of(a.sp).length, calm = !a.scene && !a.fear && inView(a), y = Math.floor(W.yr);
      if (a.mum && (a.age > { deer: .93, fox: .6, hare: .12 }[a.sp])) a.mum = null;
      if (a.sick) { a.ill += (a.sick.sev - a.ill) * .06; if (W.t > a.sick.end) { const lost = chance(a.sick.sev * (.06 + .6 * a.old + (a.age < .3 ? .15 : 0))); a.sick = null; if (lost) a.span = a.age; else { a.well = 1; note(a.id + ' 病好了'); } } } else { a.ill = max(0, a.ill - .01); if (chance(dd * (.03 + a.old * .12) * winter * (1 + (a.n.hunger > .9) * .6))) { a.sick = { sev: rnd(.35, 1), end: W.t + rnd(6, 40) * 3600 }; note(a.id + ' 生病'); } }
      if (a.age >= a.span && !busy && calm && !W.all.some((q) => q.dying)) { a.dying = 1; a.preg = 0; drop(a); halt(a); a.lie = 0; a.life = fade(a); continue; } if (a.age > a.span + .1 && !inView(a) && !a.scene) { gone(a); continue; }
      const mate = a.sex === 'f' && a.ill < .3 && of(a.sp).some((b) => b.sex === 'm' && grown(b));
      if (a.sp === 'deer') { if (mate && a.age > 1.8 && W.m > 9.3 && W.m < 10 && a.asked !== y) { a.asked = y; a.calved = 0; if (chance(n + of('deer').filter((b) => b.preg).length < cap('deer') ? .85 : 0)) a.preg = .01; } if (a.preg) { a.preg = clamp(since(9.2) / 7.6, .01, 1); if (W.m > a.due && W.m < 6.3 && calm && a.labor !== a.life) { drop(a); a.lie = a.shut = 0; a.life = a.labor = birth(a); } else if (W.m > 8.4 && W.m < 9) a.preg = 0; } if (W.m > 8.4 && W.m < 8.6) a.calved = 0; }
      if (a.sp === 'fox') { if (mate && a.age > .8 && W.m > .8 && W.m < 1.6 && a.asked !== y && n < cap('fox')) { a.asked = y; if (chance(.8)) a.preg = .01; } if (a.preg && W.m < 6) { a.preg = clamp((W.m - 1) / 2, .01, 1); if (W.m > a.due + .9 && !a.scene && !a.fear && a.labor !== a.life) { drop(a); a.lie = a.shut = 0; a.life = a.labor = den(a); } } else if (W.m > 6 && W.m < 8) a.preg = 0; }
      if (a.sp === 'hare' && mate && grown(a) && W.m > 3.6 && W.m < 7.6 && n < cap('hare') && calm && ready(a, 'litter')) { rest_(a, 'litter', 25 * DAY, 45 * DAY); drop(a); a.life = litter(a); }
      if (calm && !a.mum && !a.preg && ((a.sp === 'fox' && n > 2 && a.age > .5 && a.age < 1.2 && W.m > 8.6 && W.m < 11) || (a.sp === 'hare' && n > 3 && a.age < 1 && W.m > 8.6) || (a.sp === 'deer' && n > cap('deer') - 2 && a.age > .93 && a.age < 3.2 && W.m > 3 && W.m < 4.2) || (a.sp === 'deer' && n > cap('deer') && a.age > .93 && W.m > 8)) && !W.all.some((q) => q.leaving > W.t) && chance(dd * (n > cap(a.sp) ? 1.5 : .12))) { drop(a); a.life = depart(a); }
    }
    // 少了一隻，過幾個小時才會有別的動物走進來；年紀有大有小
    let lack = null; for (const [sp, sex, k, age] of [['deer', 'm', 1, 3], ['deer', 'f', 2, 3], ['fox', 'm', 1, 1], ['fox', 'f', 1, 1], ['hare', 'f', 1, .7], ['hare', 'm', 2, .7]]) if (of(sp).filter((a) => a.sex === sex && (grown(a) || a.age > .9)).length < k && of(sp).length < cap(sp) + 1) { lack = [sp, sex, age]; break; }
    if (!lack) W.need = 0; else if (!W.need) W.need = W.t + rnd(1, 7) * 3600; else if (W.t > W.need) {
      W.need = 0; const [sp, sex, age] = lack, s = chance(.5), a = add(sp, looks(sp, sex), sex, age * rnd(.9, 2), { x: s ? W.x0 - 80 : W.x1 + 80, y: rnd(TOP + 6, BOT) }); if (chance(.3)) a.span = max(a.age * 1.03, a.span * .4);
      go(a, s ? W.x0 + rnd(200, 600) : W.x1 - rnd(200, 600), a.y, 40); note(a.id + ' 來到這裡'); a.life = (function* () { yield* until(there(a), 40); })();
    }
    W.all = W.all.filter((a) => !a.gone);
  };
  const drawRest = (r) => { // 蓋上去的雪或花草
    const u = clamp((W.t - r.t) / 34, 0, 1), old = clamp(((W.t - r.t) / DAY - 3) / 1.5, 0, 1), k = r.k; if (!u || old >= 1) return;
    if (W.snow > .02) { const h = 15 * k * ease(u) * (1 - old) * (1 - .55 * clamp((W.t - r.t - 34) / 40, 0, 1)); g.globalAlpha = W.snow; blob([[r.x - 58 * k, r.y + 1.5], [r.x - 34 * k, r.y - h * .7], [r.x - 4 * k, r.y - h], [r.x + 30 * k, r.y - h * .75], [r.x + 56 * k, r.y + 1.5], [r.x, r.y + 3.5 * k]], '#eaf1f8', W.snow); }
    const v = (1 - W.snow) * (1 - old) * u; if (v > .03) { g.lineCap = 'round'; r.b.forEach(([x, h, l, w, c, z], i) => { const t = clamp(v * 1.6 - z * .6, 0, 1), q = 1.7 * k, tx = r.x + (x + l) * k + noise(W.t * .8, i) * .8, ty = r.y + (i % 3) - h * q * t; g.strokeStyle = W.blade[i % 2]; g.lineWidth = w * q; g.beginPath(); g.moveTo(r.x + x * k, r.y + (i % 3)); g.quadraticCurveTo(r.x + (x + l * .3) * k, r.y - h * q * t * .6, tx, ty); g.stroke(); if (W.bloom > .05 && i % 2) { g.fillStyle = c; g.globalAlpha = W.bloom; g.beginPath(); g.arc(tx, ty, 2.3 * q * t * .7, 0, 7); g.fill(); g.globalAlpha = 1; } }); }
  };
  const drawShed = (q) => { g.save(); g.translate(q.x, q.y); g.scale(q.d * q.k, q.k); g.globalAlpha = min(1, q.l * 3); g.strokeStyle = '#9b8873'; g.lineCap = 'round'; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, -14, 24, -3); g.moveTo(-10, -4); g.lineTo(-12, -15); g.moveTo(4, -8); g.lineTo(6, -18); g.moveTo(15, -6); g.lineTo(21, -14); g.stroke(); g.restore(); g.globalAlpha = 1; };

  /* ---------- 捕獵和保護 ---------- */
  function* mousing(a, v) { // 聽雪下的田鼠，跳起來頭下腳上鑽進雪裡
    const d = a.x < v.x ? 1 : -1; relax(a); go(a, v.x - d * 58, v.y, 40, d); if (!(yield* until(there(a), 14))) return; v.still = W.t + 9;
    relax(a, { na: 52, hd: 34, ear: -10 }); note('狐狸聽聲音'); for (let i = 0; i < 3; i++) { a.T.hd = rnd(24, 46); a.T.ear = rnd(-22, 4); yield* wait(rnd(.5, 1.1)); }
    if (abs(v.x - a.x) > 130 || W.t < v.gone) { note('田鼠早就走了'); relax(a); return; }
    a.dir = v.x > a.x ? 1 : -1; a.T.drop = 5; a.T.na = 20; a.T.wag = 6; yield* wait(.55); a.T.drop = 0;
    // 跳起來用前腳壓住田鼠，嘴巴探進雪裡一下就抬起來
    const x0 = a.x, x1 = v.x - a.dir * 26 * a.k, y0 = a.y, h = 9 + rnd(5), T = flight(h); let u = 0; note('狐狸撲雪'); spray(a.x, a.y, 5, 20);
    while (u < 1) { u = min(1, u + W.dt / T); a.x = lerp(x0, x1, u); a.y = lerp(y0, v.y, u); a.z = 4 * u * (1 - u) * h; a.rot = lerp(16, -15, ease(u)); a.tuck = .7 * soft(sin(PI * u)); a.T.na = lerp(34, 6, u); a.T.hd = lerp(20, 50, u); a.T.tail = lerp(-6, 18, u); yield; }
    a.z = a.tuck = 0; spray(a.x + a.dir * 24 * a.k, a.y, W.snow > .4 ? 16 : 6, 28); a.slow = 9; aim(a, a.x + a.dir * 27 * a.k, a.y + (W.snow > .4 ? 2 : 0), 62); a.T.wag = 8; const got = chance(.5), e = W.t + rnd(.35, .7); while (W.t < e || abs(a.rot) > .6) { a.rot *= 1 - min(1, W.dt * 7); yield; } a.rot = 0; a.T.wag = 0;
    v.gone = W.t + rnd(12, 30); if (got) a.prey = 1; else v.hop = 1; if (got) a.n.hunger = max(0, a.n.hunger - .5); note(got ? '狐狸抓到田鼠' : '田鼠跑掉'); 
    if (got) { relax(a, { na: 52, hd: 4 }); yield* wait(.8); go(a, a.x + a.dir * rnd(70, 150), a.y + rnd(-12, 12), 48); yield* until(there(a), 8); aim(a, a.x + a.dir * 25 * a.k, a.y - 1, 58); yield* wait(.7); a.prey = 0; const q = W.t + 3; while (W.t < q) { a.T.chew = 1.6 * max(0, sin(W.t * 9)); yield; } } else { aim(a, a.x + a.dir * 24 * a.k, a.y, 52); a.pawTo = 1; const q = W.t + 1.6; while (W.t < q) { if (chance(W.dt * 10)) spray(a.x + a.dir * 14 * a.k, a.y, 2, 20); yield; } a.pawTo = 0; }
  }
  function* hunt(f, h) { // 狐狸潛行、追野兔；野兔急轉彎甩開
    h.life = LIFE.hare(h); h.scene = null; const seen = rnd(75, 125); note('狐狸潛行'); relax(f, { drop: 7, na: 4, hd: 4, ear: 12, tail: -8 }); const e = W.t + 16;
    while (W.t < e) { if (h.scene || h.fear) return; if (chance(W.dt * .05 * (1.2 - f.m.bold))) { note(f.id + ' 放棄'); return; } const d = far(f, h); if (d < seen) break; go(f, h.x + sign(f.x - h.x) * 20, h.y, d > 220 ? 44 : chance(.02) ? 0 : 20); yield; } if (far(f, h) > 170) return;
    h.scene = '追逐'; h.life = null; halt(h); relax(h, { up: 1, ear: -16 }); h.dir = f.x > h.x ? 1 : -1; yield* wait(.28); relax(h, { ear: 20 }); relax(f, { na: 14, hd: 6, ear: 14 }); note('追逐'); h.turn = 12; const end = W.t + rnd(6, 10); let lu = 2, nl = W.t + 1, nx = 0, d = h.x > f.x ? 1 : -1; f.hot = end;
    while (W.t < end) {
      const near = far(f, h); if (near < 34 && W.t > nx) { d *= -1; nx = W.t + .8; note('急轉彎'); spray(h.x, h.y, 8, 26); } if (h.x > W.x1 + 60 || h.x < W.x0 - 60) break; if (h.x > W.x1 - 20 && d > 0 && near < 90 && chance(.02)) d = -1; if (h.x < W.x0 + 20 && d < 0 && near < 90 && chance(.02)) d = 1;
      h.goal = { x: h.x + d * 90, y: clamp(h.y + 26 * sin(W.t * 2.6 + h.seed), TOP + 2, BOT), sp: 172 }; go(f, h.x, h.y, 170);
      if (near < 62 && W.t > nl && lu > 1) { lu = 0; nl = W.t + rnd(1.1, 2); note('狐狸飛撲'); spray(f.x, f.y, 6, 26); } if (lu <= 1) { lu += W.dt / flight(9); f.z = max(0, 4 * lu * (1 - lu) * 9); f.T.pitch = 13 * cos(PI * min(1, lu)); if (lu > 1) { f.z = 0; f.T.pitch = 0; d *= chance(.6) ? -1 : 1; nx = W.t + .7; spray(f.x, f.y, 14, 34); } } if (f.x < W.x0 + 35 || f.x > W.x1 - 35) f.goal = { x: h.x, y: h.y, sp: 170 }; yield;
    }
    f.n.tired = min(1, f.n.tired + .3);
    if (chance(.0005 + .006 * h.frail + (h.age < .2 ? .002 : 0))) { const s = h.x > (W.x0 + W.x1) / 2 ? 1 : -1, x = s > 0 ? W.x1 + 100 : W.x0 - 100, e = W.t + 9; f.z = f.T.pitch = 0; note('追出畫面'); while (W.t < e && abs(h.x - x) > 25) { h.goal = { x, y: h.y, sp: 150 }; go(f, h.x, h.y, 150); f.goal.x = h.x; yield; } if (!inView(h)) { gone(h); f.n.hunger = 0; halt(f); yield* wait(rnd(10, 18)); return; } }
    note('野兔逃脫'); h.goal = { x: h.x + d * 170, y: h.y, sp: 140 }; halt(f); relax(f, { na: 44, hd: 20 }); const q = W.t + 3; while (W.t < q) { f.T.chew = 1.2 + sin(W.t * 15); yield; } f.T.chew = 0;
  }
  function* defend(m, f) { // 母鹿趕走靠近小鹿的狐狸
    relax(m, { na: 20, hd: 34, ear: 26, tail: 50 }); m.dir = f.x > m.x ? 1 : -1; m.pawTo = 1; relax(f, { drop: 3, ear: 18 }); f.dir = m.x > f.x ? 1 : -1; yield* wait(.8); m.pawTo = 0; const d = f.x > m.x ? 1 : -1; f.goal = { x: f.x + d * 330, y: f.y, sp: 130 }; f.T.tail = -14; go(m, f.x + d * 90, f.y, 105); note('母鹿趕狐狸'); yield* until(there(m), 4); relax(m, { na: 74, hd: 16 }); yield* wait(rnd(.6, 2));
  }

  /* ---------- 旁觀者的反應、安排互動 ---------- */
  const react = () => {
    for (const f of of('fox')) for (const a of W.all) {
      if (a.sp === 'fox' || a.dying || a.wet || a.labor && a.labor === a.life || f.age < .4 || a.fear || (a.scene && a.scene !== '野兔打架')) continue; const d = far(a, f), quick = f.v > 80;
      if (a.sp === 'hare' && d < (quick ? 130 : 60)) { a.fear = W.t + 2.4; a.life = a.scene = null; a.rot = a.box = a.z = 0; if (!quick && d > 34 && a.m.bold < .5) { if (W.t < (a.froze || 0)) continue; a.froze = W.t + rnd(4, 9); a.fear = W.t + rnd(1.5, 4); halt(a); relax(a, { dn: .25, ear: 34 }); note(a.id + ' 趴低不動'); continue; } relax(a, { ear: 20 }); go(a, a.x + sign(a.x - f.x || 1) * rnd(120, 220), a.y + rnd(-18, 18), 135); }
      else if (a.sp === 'deer' && d < (quick ? 110 : 45) && W.t > (a.calm || 0)) { // 先抬頭盯著看，其他鹿也跟著警覺
        a.calm = W.t + rnd(20, 45); a.fear = W.t + rnd(2, 4); a.life = null; drop(a); if (quick || d < 32) a.lie = 0; halt(a); a.dir = f.x > a.x ? 1 : -1; relax(a, { na: 76, hd: 14, ear: -18 }); a.slow = 8; note(a.id + ' 警戒');
        if (a.mum || (quick && d < 60)) { go(a, a.x - a.dir * rnd(90, 170), a.y, 105); a.T.tail = 60; }
        for (const b of of('deer')) if (b !== a && free(b) && far(a, b) < 170 && W.t > (b.calm || 0)) { b.calm = W.t + rnd(20, 40); b.fear = W.t + rnd(1.5, 3); b.life = null; drop(b); if (quick) b.lie = 0; halt(b); b.dir = f.x > b.x ? 1 : -1; relax(b, { na: 74, hd: 16, ear: -16 }); b.slow = rnd(4, 8); }
      }
    }
  };
  // 媽媽看到狐狸太靠近小鹿，會自己衝過去
  const guard = () => { for (const c of of('deer')) if (c.mum && !c.mum.scene && ready(c.mum, 'guard')) { const f = of('fox').find((q) => !q.scene && far(q, c) < 85); if (f) { rest_(c.mum, 'guard', 12, 30); c.mum.fear = f.fear = 0; start('護小鹿', defend(c.mum, f), c.mum, f); } } };

  /* ---------- 草、田鼠、鳥 ---------- */
  const growTuft = (p = {}) => { const q = spot(0, ...nice(() => [rnd(W.x0 + 40, W.x1 - 40), rnd(TOP + 3, BOT - 2)], 45)); return Object.assign(p, { x: q.x, y: q.y, n: 0, full: rnd(.6, 1), wait: 0, on: null, snow: W.snow > .6 && chance(.6) ? 1 : 0, fl: chance(.45) ? pick(['#f3e9ff', '#ffd76a', '#f2a7b8', '#ffffff']) : null, b: Array.from({ length: 11 }, () => [rnd(-7, 7), rnd(5, 12), rnd(-4, 4), rnd(.7, 1.2)]) }); };
  const nature = (dt) => {
    for (const p of W.grass) { if (p.wait) { if (W.t > p.wait) growTuft(p); } else if (p.n <= .06 && p.old) { p.wait = W.t + rnd(6, 18); p.old = 0; } else if (!p.on && p.n < p.full) { p.n += dt * (p.old ? .008 : .05) * (1 + 2.5 * (1 - W.snow)); if (p.n > .4) p.old = 1; } if (!p.on && p.snow > 0 && p.snow < 1) p.snow = min(1, p.snow + dt * .01); if (W.snow < .5) p.snow = min(p.snow, W.snow * 2); else if (!p.snow && !p.on && W.snow > .9 && chance(dt * .012)) p.snow = .05; }
    for (const v of W.voles) { if (W.t < v.gone) { if (v.hop) { v.x += v.d * 60 * dt; if (!inView(v)) v.hop = 0; if (W.t > v.gone - 9) v.hop = 0; } continue; } v.hop = 0; if (W.t < v.still) continue; if (!v.to || abs(v.to - v.x) < 2) { v.show = 0; if (W.t > v.next) { v.to = clamp(nice(() => [v.x + rnd(-90, 90), v.y], 50)[0], W.x0 + 60, W.x1 - 60); v.next = W.t + rnd(3, 11); } } else { v.show = 1; v.d = sign(v.to - v.x); v.x += v.d * 34 * dt; } }
    for (const b of W.bits) { b.x += b.vx * dt; b.z += b.vz * dt; if (b.fog) { b.r += dt * 3; b.l -= dt * .8; } else { b.vz -= 75 * dt; b.l -= dt * 1.1; if (b.z < 0) b.l = 0; } } W.bits = W.bits.filter((b) => b.l > 0).slice(-260);
    for (const t of W.tracks) t.l -= dt / 26; W.tracks = W.tracks.filter((t) => t.l > 0).slice(-220); for (const d of W.sheds) d.l -= dt / (4 * DAY); W.sheds = W.sheds.filter((d) => d.l > 0); W.rest = W.rest.filter((r) => W.t - r.t < 4.5 * DAY);
    // 鳥群：靠近同伴、保持距離、對齊方向，領頭的一直換目標
    const F = W.flock; if (W.t > F.t) { F.x = chance(.5) ? rnd(W.x0, W.x1) : pick([W.x0 - 260, W.x1 + 260]); F.y = rnd(70, 230); F.t = W.t + rnd(5, 12); }
    for (const b of W.birds) {
      let ax = (F.x - b.x) * .05, ay = (F.y - b.y) * .16 + noise(W.t * .8, b.s) * 9; for (const c of W.birds) if (c !== b) { const dx = b.x - c.x, dy = b.y - c.y, d = hypot(dx, dy) || 1; if (d < 34) { ax += dx / d * (34 - d) * 1.3; ay += dy / d * (34 - d) * 1.3; } else if (d < 190) { ax -= dx * .035; ay -= dy * .05; } ax += (c.vx - b.vx) * .05; ay += (c.vy - b.vy) * .05; }
      b.vx += ax * dt; b.vy += ay * dt; const s = hypot(b.vx, b.vy) || 1, m = clamp(s, 34, 58); b.vx *= m / s; b.vy = clamp(b.vy * m / s, -15, 15); if (abs(b.vx) < 14) b.vx += sign(b.vx || 1) * 30 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const fl = b.vy < 1.5 || noise(W.t * .5, b.s) > .2 ? 1 : .1; b.a += (fl - b.a) * min(1, dt * 3); b.p += dt * (7 + b.a * 7); b.f += clamp(sign(b.vx) - b.f, -3 * dt, 3 * dt);
    }
  };
  const drawBird = (b) => {
    g.save(); g.translate(b.x, b.y); const f = abs(b.f) < .2 ? .2 * (sign(b.f) || 1) : b.f; g.scale(b.k * f, b.k); g.rotate(clamp(b.vy * .015, -.25, .25)); const am = b.a, a_ = am * cos(b.p) * 46 + 7, fo = am * max(0, -sin(b.p)), by = -1.6 * am * cos(b.p);
    [['#1b2746', 2, .93], ['#101a33', 0, 1]].forEach(([c, dx, s], i) => { const sh = [-1 + dx, -1 + by], A = R(a_), el = [sh[0] + 3, sh[1] - sin(A) * 9 * s - cos(A)], tp = [el[0] + 7 + 4 * fo, el[1] - sin(A * (1 - .7 * fo)) * 13 * s + 3 * fo]; blob([[sh[0] - 4, sh[1]], [el[0] - 3.5, el[1] - .4], [tp[0] - 1, tp[1]], [tp[0] + 1.5, tp[1] + .6], [el[0] + 5, el[1] + 1.6], [sh[0] + 6, sh[1] + 1.2]].map(([x, y]) => [-x, y]), c); if (!i) blob([[-17, -1.8], [-13, -3], [-6, -3], [4, -2.6], [12, -1.4], [17, -.6], [12, .4], [3, 1.8], [-6, 1.6], [-12, -.6]].map(([x, y]) => [-x, y + by]), '#101a33'); });
    g.restore();
  };

  /* ---------- 開場、更新、繪製 ---------- */
  let V = { s: 1, ox: 0, oy: 0, x0: 0, x1: 1920 }, veil = null;
  const populate = () => {
    Object.assign(W, { all: [], scenes: [], bits: [], tracks: [], rest: [], sheds: [], count: {}, need: 0, seen: 0, check: W.t, saved: W.n, log: [] }); const n = W.x1 - W.x0, X = () => rnd(W.x0 + 60, W.x1 - 60), Y = () => rnd(TOP + 2, BOT - 4);
    season(0); const D = [['大公鹿', 'bull', 'm', rnd(6, 8)], ['年輕公鹿', 'young', 'm', rnd(1.8, 2.6)], ['母鹿', 'doe', 'f', rnd(4, 7)]]; if (n > 800) D.push(['淺色母鹿', 'pale', 'f', rnd(2.6, 5)]); if (n > 1100) D.push(['深色母鹿', 'dark', 'f', rnd(5, 9)]);
    for (const [id, look, sex, age] of D) add('deer', look, sex, age, { id, x: X(), y: Y(), turn: look === 'bull' ? 2.7 : 3.3 }); const mum = W.all[2], f0 = chance(.5) ? 'm' : 'f'; const ca = since(5.3) / 12; if (ca < .9) { add('deer', looks('deer', f0), f0, ca, { id: '小鹿', mum, x: mum.x + 40, y: mum.y + 3, turn: 4 }); mum.calved = 1; mum.due = 5.3; }
    for (const a of of('deer')) if (a.sex === 'f' && grown(a) && (W.m > 9.8 || W.m < 6.2) && !(W.m > 5 && a.calved) && (a.look !== 'doe' || W.m > 4 && W.m < 7 || chance(.5))) { a.preg = .3; a.due = max(a.due, W.m < 6.2 ? W.m + rnd(.02, .4) : 0); }
    const foxes = shuffle(['red', 'dusk']), hares = shuffle(['brown', 'white', 'snow']);
    for (let i = 0; i < (n > 800 ? 2 : 1); i++) add('fox', foxes[i], i ? 'm' : 'f', rnd(.9, 3), { x: X(), y: Y() }); for (let i = 0; i < (n > 800 ? 3 : 2); i++) add('hare', hares[i], i % 2 ? 'm' : 'f', rnd(.6, 2.2), { x: X(), y: Y() });
    const vix = of('fox').find((a) => a.sex === 'f' && grown(a)); if (vix && W.m > 1.2 && W.m < 5.2 && chance(.85)) vix.preg = .1;
    if (vix && W.m >= 5.2 && W.m < 8.6) for (let i = 0; i < (n > 800 ? 2 : 1); i++) { const sex = chance(.5) ? 'm' : 'f'; add('fox', looks('fox', sex), sex, since(3.1) / 12, { mum: vix, x: vix.x + 20 + i * 16, y: vix.y + 2 }); }
    // 有一隻已經很老了
    const elder = pick(W.all.filter((a) => a.sp !== 'fox' && !a.mum && !a.preg && grown(a) && a.id !== '母鹿' && a.id !== '年輕公鹿')); if (elder) { elder.age += max(0, Math.floor(elder.span - elder.age)); elder.span = elder.age * 1.02; grow(elder); }
    for (const a of of('deer')) if (a.sex === 'm' && !a.antler && grown(a) && (a.age > 4 ? W.m > 10.7 : W.m > 2.8 && W.m < 3.6)) W.sheds.push({ x: X(), y: Y(), k: depth(520) * (a.age > 4 ? 1 : .6), l: 1, d: 1 }); // 剛掉的角
    W.grass = Array.from({ length: Math.round(clamp(n / 130, 5, 14)) }, () => { const p = growTuft(); p.n = p.full; p.old = 1; return p; }); W.voles = Array.from({ length: n > 800 ? 4 : 2 }, () => { const [x, y] = nice(() => [X(), rnd(TOP + 8, BOT)], 55); return { x, y, gone: 0, still: 0, next: rnd(6), d: 1 }; });
    W.flock = { x: X(), y: 150, t: rnd(6) }; const bx = X(); W.birds = Array.from({ length: n > 800 ? 9 : 5 }, () => ({ x: bx + rnd(-90, 90), y: rnd(90, 190), vx: 40, vy: 0, s: rnd(99), k: rnd(.5, .78), a: 1, p: rnd(6), f: 1 }));
  };
  /* ---------- 存檔：整個世界變成一段文字，伺服器和每台裝置都從同一段文字接下去 ---------- */
  const pack = () => {
    const ids = new Map(), out = [], enc = (v) => {
      if (typeof v === 'number') return Object.is(v, -0) ? { n: '-0' } : Number.isFinite(v) ? v : { n: String(v) };
      if (v === undefined) return { u: 1 }; if (v === null || typeof v !== 'object') return v; if (ids.has(v)) return { r: ids.get(v) };
      const i = out.length; ids.set(v, i); out.push(0); const l = [];
      if (Array.isArray(v)) { l.push('a'); for (const q of v) l.push(enc(q)); } else if (v instanceof Map) { l.push('m'); for (const [k, q] of v) l.push(enc(k), enc(q)); }
      else { l.push('o'); for (const k in v) { const q = v[k]; if (typeof q === 'function' || (q && typeof q.next === 'function')) continue; l.push(k, enc(q)); } }
      out[i] = l; return { r: i };
    }; enc({ ...W, scenes: [], log: W.log.slice(-8), seed }); return JSON.stringify(out);
  };
  const unpack = (text) => {
    const src = JSON.parse(text), out = src.map((l) => (l[0] === 'a' ? [] : l[0] === 'm' ? new Map() : {})), dec = (v) => (v === null || typeof v !== 'object' ? v : 'r' in v ? out[v.r] : 'u' in v ? undefined : Number(v.n));
    src.forEach((l, i) => { const o = out[i]; if (l[0] === 'a') for (let j = 1; j < l.length; j++) o.push(dec(l[j])); else if (l[0] === 'm') for (let j = 1; j < l.length; j += 2) o.set(dec(l[j]), dec(l[j + 1])); else for (let j = 1; j < l.length; j += 2) o[l[j]] = dec(l[j + 1]); });
    for (const k in W) delete W[k]; Object.assign(W, out[0]); seed = W.seed; delete W.seed; for (const a of W.all) a.re = 1;
  };
  // 大家都沒在互動的時候存一次；自己也從存檔重新讀，才會和後來的人完全一樣
  let onSave = null; const seenAt = new Map();
  const mark = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
  const keep = () => {
    const wait_ = W.n - W.saved < 150 * HZ; if (wait_ && (W.scenes.length || W.all.some((a) => a.scene || a.fear || a.wet || a.z || (a.dying && !a.dead) || (a.labor && a.labor === a.life)))) return;
    for (const s of [...W.scenes]) stop(s); for (const a of W.all) { a.life = a.labor = null; a.z = a.rot = 0; a.jump = undefined; a.air = 0; if (a.scene) a.scene = null; }
    W.saved = W.n; const t = pack(); unpack(t); seenAt.set(W.n, mark(t)); if (seenAt.size > 20) seenAt.delete(seenAt.keys().next().value); onSave?.(t, W.n);
  };

  const update = (dt) => {
    W.n++; W.t = W.n / HZ; W.dt = dt; season(dt); life(dt); nature(dt); react(); guard();
    for (const s of [...W.scenes]) { if (s.who.some((a) => a.scene !== s.name && !(s.name === '獵野兔' && a === s.who[1])) || s.gen.next().done) { stop(s); for (const a of s.who) { if (a.scene === '追逐') a.scene = null; a.busy = W.t + rnd(1, a.sp === 'deer' ? 8 : 4); } } }
    for (const a of W.all) {
      if (a.dead) { pose(a, dt); continue; } if (a.gone) continue;
      if (a.fear && W.t > a.fear) { a.fear = 0; if (!a.scene) { relax(a); halt(a); } }
      if (!a.scene && !a.fear) { if (!a.life) { const re = a.re; a.re = 0; a.life = a.dying ? fade(a) : a.wet ? arrive(a) : re && a.lie ? then(a, laze(a)) : re && a.food && a.sp === 'deer' ? then(a, dig(a, a.food)) : re && a.goal ? then(a, until(there(a), 12)) : LIFE[a.sp](a); if (!a.lie || !re) a.lie = a.shut = 0; } if (a.life.next().done) a.life = null; }
      needs(a, dt); a.down += clamp((a.lie || 0) - a.down, -dt / 1.5, dt / 1.5); move(a, dt); pose(a, dt);
    }
    // 不互動時不要疊在一起
    for (const a of W.all) if (a.sp !== 'hare' && !a.scene) for (const b of W.all) if (abs(a.y - b.y) < 8 && a !== b && !b.scene && abs(a.x - b.x) < 62 * a.k) a.y = clamp(a.y + (a.y >= b.y ? 1 : -1) * 5 * dt, TOP - 2, BOT + 2);
    if (W.n - W.saved > 45 * HZ) keep();
  };
  const shadow = (x, y, w, al = 1) => { g.save(); g.translate(x, y); g.scale(1, .13); const q = g.createRadialGradient(0, 0, 0, 0, 0, w); q.addColorStop(0, `rgba(63,86,130,${.5 * al})`); q.addColorStop(1, 'rgba(63,86,130,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); g.restore(); };
  const drawAnimal = (a) => {
    SHUT = a.shut || 0; const sink = a.dead ? ease((W.t - a.dead - 18) / 32) * { deer: 26, fox: 13, hare: 10 }[a.sp] * a.k : 0;
    const w = a.sp === 'deer' ? 46 : a.sp === 'fox' ? 30 : 20; shadow(a.x, a.y, w * lerp(.55, 1, abs(cos(a.th))) * a.k * (1 - min(.4, a.z / 90)), (1 - min(.5, a.z / 80)) * (a.dead ? 1 - ease((W.t - a.dead - 16) / 34) : 1));
    g.save(); g.translate(a.x, a.y); if (a.clip || sink) { g.beginPath(); g.rect(-200, -300, 400, 300); g.clip(); } g.translate(0, sink - a.z);
    g.scale(a.k, a.k);
    const go_ = a.sp === 'deer' ? drawDeer : a.sp === 'fox' ? drawFox : drawHare;
    if (!sink) go_(a); else { // 死去之後整隻一起慢慢變淡
      const m = g, f = (veil ||= document.createElement('canvas')); f.width = cv.width; f.height = cv.height; g = f.getContext('2d'); g.setTransform(m.getTransform()); go_(a); g = m; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1 - ease((W.t - a.dead - 22) / 26); g.drawImage(f, 0, 0); g.restore();
    }
    g.restore();
  };
  const drawTuft = (p) => { if (p.n < .03) return; const k = depth(p.y) * 1.5; g.lineCap = 'round'; p.b.forEach(([x, h, l, w], i) => { const s = noise(W.t * .8, p.x + i) * .8; g.strokeStyle = W.blade[i % 3 ? 0 : 1]; g.lineWidth = w * k; g.beginPath(); g.moveTo(p.x + x * k, p.y); g.quadraticCurveTo(p.x + (x + l * .3) * k, p.y - h * p.n * k * .6, p.x + (x + l + s) * k, p.y - h * p.n * k); g.stroke(); if (p.fl && i % 3 === 1 && W.bloom > .05) { g.fillStyle = p.fl; g.globalAlpha = W.bloom; g.beginPath(); g.arc(p.x + (x + l + s) * k, p.y - h * p.n * k, 1.7 * k * p.n, 0, 7); g.fill(); g.globalAlpha = 1; } }); if (p.snow > 0) { g.fillStyle = '#f3f7fb'; g.globalAlpha = p.snow; g.beginPath(); g.ellipse(p.x, p.y, 10 * k, 2.6 * k, 0, 0, 7); g.fill(); g.globalAlpha = 1; } };
  const drawVole = (v) => { if (W.t < v.gone ? !v.hop : !v.show) return; const k = depth(v.y) * .95; g.save(); g.translate(v.x, v.y); g.scale(-v.d * k, k); blob([[-7, -2], [-3, -5], [3, -5.5], [7, -3], [7, 0], [-5, 0]], '#6b625f'); g.strokeStyle = '#5b5351'; g.lineWidth = .9; g.beginPath(); g.moveTo(7, -1); g.quadraticCurveTo(11, -2, 14, 0); g.stroke(); blob([[-5.4, -2.8], [-4.8, -2.2], [-4.6, -3], [-5, -3.4]], '#120d0f'); g.restore(); };
  const draw = () => {
    const d = V.dpr; if (!d) return; if (V.sx !== W.x) { V.sx = W.x; window.PCKID_SEASON?.(W.x); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, V.w, V.h); g.setTransform(d * V.s, 0, 0, d * V.s, d * V.ox, d * V.oy);
    W.birds.forEach(drawBird); g.fillStyle = W.print; for (const t of W.tracks) { g.globalAlpha = .34 * t.l; g.beginPath(); g.ellipse(t.x, t.y, t.r * 1.5, t.r * .6, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    const q = []; for (const t of trees) if (t.x + t.w > V.x0 - 60 && t.x - t.w < V.x1 + 60) q.push([t.y, () => { shadow(t.x, t.y - 1, t.w * .5); [t.img, t.leaf].forEach((c, i) => { g.globalAlpha = i ? 1 - W.snow : 1; if (g.globalAlpha > .01) g.drawImage(c, t.t.b[0] - 2, t.t.b[2] - 2, t.t.b[1] - t.t.b[0] + 4, t.t.b[3] - t.t.b[2] + 4); }); g.globalAlpha = 1; }]);
    for (const r of W.rest) q.push([r.y + .8, () => drawRest(r)]); for (const d of W.sheds) q.push([d.y, () => drawShed(d)]);
    for (const p of W.grass) q.push([p.y + .5, () => drawTuft(p)]); for (const v of W.voles) q.push([v.y, () => drawVole(v)]); for (const a of W.all) if (a.x > V.x0 - 90 && a.x < V.x1 + 90) q.push([a.y, () => drawAnimal(a)]);
    q.sort((a, b) => a[0] - b[0]).forEach((z) => z[1]());
    for (const b of W.bits) { g.globalAlpha = clamp(b.l, 0, 1) * (b.fog ? .22 : .95); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y - b.z, b.r, 0, 7); g.fill(); } g.globalAlpha = 1;
  };
  const fit = () => {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = min(2, window.devicePixelRatio || 1); if (V.w === w && V.h === h && V.dpr === dpr) return;
    const s = max(w / 1920, h / 560); V = { w, h, dpr, s, ox: (w - 1920 * s) / 2, oy: h - 560 * s }; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); V.x0 = max(0, -V.ox / s); V.x1 = min(1920, (w - V.ox) / s);
    for (const t of trees) for (const [key, dark, light, al] of [['img', '#182a4b', '#dfe9f5', .92], ['leaf', '#1c3f3b', '#4f8064', .55]]) { const [x0, x1, y0, y1] = t.t.b, c = document.createElement('canvas'), z = s * dpr; c.width = Math.ceil((x1 - x0 + 4) * z); c.height = Math.ceil((y1 - y0 + 4) * z); const q = c.getContext('2d'); q.scale(c.width / (x1 - x0 + 4), c.height / (y1 - y0 + 4)); q.translate(2 - x0, 2 - y0); q.fillStyle = dark; q.fill(new Path2D(t.t.d)); q.globalAlpha = al; q.fillStyle = light; q.fill(new Path2D(t.t.s)); t[key] = c; }
  };
  // 開一個新的世界（伺服器第一次啟動，或連不上伺服器時自己用）
  const create = (now, s) => { seed = s | 0; W.epoch = now; W.n = 0; W.t = 0; W.saved = 0; populate(); for (let i = 0; i < 90; i++) update(1 / HZ); };
  // 伺服器停了很久才恢復：時間直接跳過去，年紀和病況照算
  const leap = (n) => { for (const s_ of [...W.scenes]) stop(s_); for (const a of W.all) a.life = a.labor = null; W.n = n; W.t = n / HZ; W.saved = n - 999 * HZ; keep(); };
  const api = { VERSION, HZ, W, get V() { return V; }, create, leap, pack, unpack, step: () => update(1 / HZ), onSave: (f) => { onSave = f; }, duel, romp, greet, hunt, mousing, bed, start, birth, fade, add, grow, season, populate, draw, make, drawAnimal, LOOK };
  window.PCKidAnimals = api; if (!cv) return;

  /* ---------- 網頁：跟著伺服器的世界走 ---------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); let on = true, last = 0, raf = 0, hold = false, cost = 0, skipOne = false, alive = false, shift = 0, acc = 0, base = null, asking = false;
  const now = () => performance.timeOrigin + performance.now() + shift, due = () => Math.floor((now() - W.epoch) * HZ / 1000);
  const load = (d, sent) => { if (d.version !== VERSION) return false; shift = d.now - (sent + (performance.timeOrigin + performance.now() - sent) / 2); unpack(d.world); seenAt.set(W.n, mark(d.world)); alive = 'server'; acc = 0; cv.dataset.world = 'server'; return true; };
  const alone = () => { if (alive) return; shift = 0; create(Date.now() - 1500, Date.now() | 0); alive = 'local'; cv.dataset.world = 'local'; };
  const ask = async () => {
    if (!base || asking || hold) return; asking = true;
    try {
      const sent = performance.timeOrigin + performance.now(), r = await fetch(`${base}/api/pckid/world`, { headers: { 'ngrok-skip-browser-warning': '1' } }), d = await r.json(); if (!r.ok || !d.world) throw 0;
      // 已經和伺服器一樣就不用重讀
      if (alive !== 'server' || seenAt.get(d.n) !== mark(d.world)) { if (alive === 'server' && d.n > W.n && d.epoch === W.epoch && due() - W.n < 2 * HZ) shift = d.now - (sent + (performance.timeOrigin + performance.now() - sent) / 2); else if (!load(d, sent)) alone(); }
    } catch { alone(); } finally { asking = false; tick(); }
  };
  // 落後時先趕上進度，趕上之前不畫
  const loop = (t) => {
    raf = 0; if (!alive) return; const el = min(.25, (t - last) / 1000 || 0); last = t; const gap = due() - W.n;
    if (gap > 600 * HZ && alive === 'server') { ask(); return void setTimeout(tick, 1500); } if (gap > 600 * HZ) leap(due());
    if (gap > 20) { const e = performance.now() + 40; while (W.n < due() && performance.now() < e) update(1 / HZ); acc = 0; if (due() - W.n > 20) return tick(); }
    else { acc += el * HZ; let k = Math.floor(acc + .5); acc -= k; if (gap > 6) k++; else if (gap < -6) k = max(0, k - 1); for (let i = 0; i < k; i++) update(1 / HZ); }
    if (cost < 9 || (skipOne = !skipOne)) { const b = performance.now(); draw(); cost += (performance.now() - b - cost) * .05; } if (calm.matches) return; tick();
  };
  const tick = () => { if (!raf && on && !hold && !document.hidden) raf = requestAnimationFrame(loop); };
  const refresh = () => { fit(); if (alive) draw(); tick(); };
  new ResizeObserver(refresh).observe(cv); new IntersectionObserver(([e]) => { on = e.isIntersecting; if (!calm.matches) tick(); }).observe(cv); document.addEventListener('visibilitychange', () => { last = 0; if (!calm.matches) tick(); }); calm.addEventListener('change', refresh); fit();
  // app.js 找到伺服器後會通知；太久找不到就先自己演
  const meet = () => { if (window.PCKID_SERVER) { base = window.PCKID_SERVER; ask(); } else if (window.PCKID_SERVER === null) { alone(); tick(); } };
  window.addEventListener('pckid-server', meet); meet(); setTimeout(() => { if (!alive) { alone(); tick(); } }, 9000); setInterval(() => { if (!document.hidden && on) ask(); }, 9e5);
  // 測試用：暫停、快轉、指定互動
  Object.assign(api, { ask, due, seenAt, mark, hold: (v) => { hold = v; cancelAnimationFrame(raf); raf = 0; tick(); }, skip: (sec, fps = 60, show = true) => { for (let i = 0; i < Math.round(sec * HZ); i++) update(1 / HZ); if (show) draw(); } });
})();
