// 雪地上的動物：每隻都有自己的需求，會看周圍的情況決定要做什麼，動作由骨架即時算出來
(() => {
  const cv = document.getElementById('animals'), g = cv && cv.getContext('2d');
  if (!g || !window.PCKID_TREES) return;
  const { sin, cos, PI, hypot, atan2, sqrt, abs, min, max, sign, exp } = Math;
  const R = (d) => d * PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => max(a, min(b, v));
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (l) => l[Math.floor(rnd(l.length))], chance = (p) => Math.random() < p;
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
    const p = new Path2D();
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
  const body = (a, S) => { const P = a.P, c = [6 * S.k, -76 * S.k], y = a.bob + P.drop, an = R(P.pitch); return (p) => { const q = rot([p[0] - c[0], p[1] - c[1]], an, c); return [q[0], q[1] + y]; }; };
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
  const eye = (H, u, y, z, r, cols) => [-1, 1].forEach((s) => { const d = H.d(.45, 0, .9 * s); if (d < .12) return; const p = H.l(u, y, z * s), w = min(1, d + .15); cols.forEach(([c, k, dx]) => { g.fillStyle = c; g.beginPath(); g.ellipse(p[0] + (dx || 0) * r, p[1] + (dx || 0) * r, r * k * w, r * k * .92, 0, 0, 7); g.fill(); }); });
  // 把腿、身體、脖子、頭依照離鏡頭遠近排好再畫
  const paint = (Q) => Q.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
  const limb = (a, F, S, i, q, B, draw) => {
    const fr = i % 2, sd = i < 2 ? -1 : 1, L = S[fr ? 'F' : 'H'], pts = legLine(S, fr, B(L.root), [L.foot + q[0], q[1]], q[2]).map((p, j) => F.p(p[0], p[1], sd * lerp(L.z[0], L.z[1], min(1, j / 4)))), s = pts.map((p, j) => ball(p, L.rad[j] * (a.bone || 1)));
    return [pts[0][2] * .6 + pts[7][2] * .4 + (sd * F.c > 0 ? .5 : -.5), () => draw(s, clamp(-sd * F.c, 0, 1), pts)];
  };

  const drawDeer = (a) => {
    const S = DEER, C = a.C, P = a.P, px = pivot(a), F = frame(a, px), B = body(a, S), L = legs(a, S), Q = [], sec = torso(a, F, B, S.sec), T = shade(F, -98 + a.bob, -52 + a.bob, [[0, C.d], [.32, C.b], [.76, C.b], [1, C.l]]);
    L.forEach((q, i) => Q.push(limb(a, F, S, i, q, B, (s, dark, p) => {
      const c = (v) => mix(v, C.dp, dark * .6); solid(smooth(s.slice(0, 4)), c(C.b)); solid(smooth(s.slice(2, 6)), c(mix(C.b, C.leg, .55))); solid(smooth(s.slice(4)), c(C.leg)); solid([ball(mid(p[6], p[7], .4), 2.1), ball(p[7], 2.6)], '#1f1817');
    })));
    Q.push([0, () => {
      solid(sec, T); if (abs(F.c) > .3) { g.save(); const o = F.p(0, 0); g.transform(F.c, 0, 0, 1, o[0], a.bob + P.drop); g.translate(6, -76); g.rotate(R(P.pitch)); g.translate(-6, 76); strokeFur(FUR.deer, C.l, .34 * abs(F.c)); strokeFur(FUR.deer2, C.dp, .42 * abs(F.c)); g.restore(); }
      hairs(sec, 26, 0, 3.4, F.c * .8, .5, C.l, .5, .35, 2.7); if (a.shag) hairs(sec, 40, 30, 5, F.c * .7, .8, C.dp, .5, .2, 2.9);
    }]);
    // 臀部白斑和尾巴：從後面看才會整片露出來
    const rear = -F.s, tl = B([44, -86]), tp = F.p(tl[0], tl[1], bend(a, 44)), sw = R(a.wag), up = clamp(P.tail / 60, 0, 1);
    Q.push([-44 * F.s * (rear > 0 ? 1.1 : .6) + 1, () => { const q = B([42, -78]), c = F.p(q[0], q[1], bend(a, 42)); if (rear > -.35) { const w = 8.5 * max(0, rear) + 3 * abs(F.c); solid([[c[0], c[1] - 4, w, 0, 0, 8], [c[0], c[1] + 5, w * .8, 0, 0, 7]], C.rump, .92); } const e = F.v(lerp(4, 7, up), lerp(12, -8, up), 7 * sin(sw)), m = F.v(4, lerp(5, -2, up), 3 * sin(sw)); solid([ball(tp, 2.4), ball([tp[0] + m[0], tp[1] + m[1]], 3.1), ball([tp[0] + e[0], tp[1] + e[1]], .7)], up > .5 ? '#efe7db' : C.d); }]);
    const [nb, p] = poll(a, S), yaw = P.yaw + a.lead, N = turnAt(a, F, px, [nb[0], nb[1], bend(a, -24)], yaw), H = headFrame(a, N, p, P.hd, a.hs), r0 = (a.shag ? 16.5 : 14) * (a.thick || 1), r1 = a.shag ? 8 : 6.3, back = B([-3, -76]), bow = lerp(-6, 5, clamp((P.na + 30) / 90, 0, 1)), dx = p[0] - nb[0], dy = p[1] - nb[1], h = hypot(dx, dy) || 1, pt = (t, k) => N.p(lerp(nb[0], p[0], t) - dy / h * bow * k, lerp(nb[1], p[1], t) + dx / h * bow * k);
    const ns = smooth([ball(F.p(...back), r0 * .92), ball(N.p(...nb), r0 * .93), ball(pt(.35, 1), lerp(r0, r1, .48)), ball(pt(.7, .8), lerp(r0, r1, .85)), ball(N.p(...p), r1)]);
    Q.push([N.p(...p)[2] * .5 + 1.5, () => { solid(ns, shade(F, -118, -58, [[0, C.d], [.5, C.b], [1, C.b]])); if (a.shag) { hairs(ns.slice(2), 60, 10, 6.5, F.c * .25, 1, C.dp, .75, .1, 3, 1); hairs(ns.slice(2), 30, 60, 5, F.c * .25, 1, C.l, .35, .1, 3); } else hairs(ns.slice(2), 22, 20, 3, F.c * .4, .7, C.l, .4); if (a.throat && N.s > -.5) { const f = [ball(pt(.72, .8), 3), ball(pt(.95, .4), 3.4)]; const o = N.v(-dy / h * -3.4 * -1, abs(dx / h) * 3.4); f.forEach((q) => { q[0] += o[0]; q[1] += o[1]; }); solid(f, C.rump, .8); } }]);
    Q.push([H.l(8, 2)[2] * .9 + 3, () => {
      const E_ = (s) => [H.d(0, 0, s), () => ear(H, [-1.5, -2.6, 4 * s], [-.3 - (P.ear + a.flick * (s > 0 ? 1 : .4)) / 45, -.66, .66 * s], [.85, .15, -.45 * s], [.45, 0, .85 * s], 16, 4.1, C.d, '#c3a995')];
      // 鹿角有左右兩支，轉身時會跟著張開
      const rack = (s) => [H.d(0, 0, s) - .01, () => { const k = a.antler, f = (u, y, z) => H.l(-1 + (u + 1) * k, -4 + (y + 4) * k, z * k * s * (a.spread || 1)), c = H.d(0, 0, s) > 0 ? '#a48e78' : '#6f5c4e', b = (l, r) => solid(smooth(l.map((q, i) => ball(f(...q), r[i]))), c); b([[-.5, -4.5, 2.6], [-4, -15, 7], [-10, -25, 13], [-14, -36, 15], [-9, -47, 10]], [2, 1.8, 1.6, 1.2, .3]); [[[-1.4, -7, 3.2], [6, -10, 6], [12, -17, 5]], [[-4.5, -16, 7.5], [3, -20, 11], [8, -28, 10]], [[-10.5, -26, 13], [-4, -31, 17], [-1, -39, 15]], [[-13.8, -37, 15], [-18, -43, 17], [-19, -51, 14]]].slice(0, a.tines).forEach((t) => b(t, [1.5, 1.1, .25])); }];
      const parts = [E_(-1), E_(1)]; if (a.antler) parts.push(rack(-1), rack(1)); parts.sort((x, y) => x[0] - y[0]); parts.filter((q) => q[0] < 0).forEach((q) => q[1]());
      const jaw = headSec(H, [[5, 6, 2.6, 3], [14, 5.8 + P.chew * .9, 1.9, 2.4], [22, 5.6 + P.chew, 1.2, 1.9]], a.face), sk = headSec(H, [[-4.5, 2.4, 4, 3.4], [0, 2, 7, 5], [6, 1.5, 6.7, 5.2], [11, 2.4, 5.2, 3.9], [17, 3.3, 3.9, 2.9], [22.5, 3.9, 3, 2.6], [25, 4, 1.8, 1.7]], a.face);
      solid(jaw, C.l); solid(sk, C.b); if (H.s > -.4) { solid(headSec(H, [[1, -2.6, 2.1, 3], [8, -2, 1.8, 2.4], [14, .6, 1.4, 1.5]], a.face), C.d, a.mask); solid(headSec(H, [[18.5, 5, 2.1, 2.8], [23, 5, 1.7, 2.3]], a.face), C.rump, .75); solid(headSec(H, [[22.8, 2.4, 1.4, 1.9], [25.2, 3.4, 1.7, 1.7]], a.face), '#1b1516'); }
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
      solid(headSec(H, [[-4.4, .4, 3, 2.8], [-1.4, -.1, 4.8, 4.5], [2.6, .1, 5, 5.2], [6, .7, 3.7, 3.9], [8.8, 1.3, 2.45, 2.3], [12.5, 1.6, 1.8, 1.55], [16, 1.6, 1.25, 1.1], [17.2, 1.5, .8, .8]]), C.b);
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
    stag: () => ({ C: coat('#54403a', { rump: '#cdb79c' }), antler: 1, tines: 4, spread: 1.1, shag: 1, belly: 1.05, thick: 1.05, size: 1.12, mask: .8, throat: 0, power: 1 }),
    young: () => ({ C: coat('#8c5c3e'), antler: .68, tines: 2, spread: .85, belly: .93, thick: .95, size: .98, mask: .3, bone: .95, power: .75 }),
    doe: () => ({ C: coat('#7b6a5d', { rump: '#e6dccd' }), size: .95, mask: .5, throat: 1 }),
    pale: () => ({ C: coat('#ac8c69', { leg: '#8a6d52' }), size: .9, mask: .15, belly: .95, nk: 1.06 }),
    dark: () => ({ C: coat('#5f4030', { leg: '#38261f' }), size: .92, mask: .9, belly: 1.07, thick: 1.08, nk: .95 }),
    fawn: () => ({ C: coat('#a87c55', { rump: '#efe3d2' }), size: .58, nk: .8, hs: 1.2, face: .78, bone: 1.05, belly: .9, mask: .25 }),
    red: () => ({ C: coat('#c26a35'), size: 1.2, sock: 3, tip: 11, brush: 1.08 }),
    dusk: () => ({ C: coat('#94674c', { d: '#4b3a35', dp: '#2c2322' }), size: 1.08, sock: 2, tip: 13, brush: .95, earL: 1.1, belly: .94 }),
    brown: () => ({ C: coat('#94795f'), size: 1.12 }), grey: () => ({ C: coat('#827b78'), size: 1, earL: 1.1, belly: .94 }), snow: () => ({ C: coat('#d8d2cc', { d: '#b7aca3', dp: '#8b817b' }), size: 1.04, earL: .92, belly: 1.05 }),
  };

  /* ---------- 世界 ---------- */
  const TOP = 492, BOT = 549;
  const W = { t: 0, dt: 0, x0: 0, x1: 1920, all: [], grass: [], voles: [], bits: [], tracks: [], birds: [], scenes: [], cd: {}, log: [] };
  const trees = window.PCKID_TREES.map((t) => ({ x: (t.b[0] + t.b[1]) / 2, y: t.b[3], w: t.b[1] - t.b[0], t }));
  const depth = (y) => .43 + (y - TOP) / (BOT - TOP) * .25;
  const of = (...sp) => W.all.filter((a) => sp.includes(a.sp));
  const far = (a, b) => hypot(a.x - b.x, (a.y - b.y) * 2);
  const free = (a) => !a.scene && !a.fear && W.t > a.busy;
  const note = (s) => { W.log.push([+W.t.toFixed(1), s]); if (W.log.length > 200) W.log.shift(); };
  const spot = (a, x, y) => { x = clamp(x, W.x0 + 30, W.x1 - 30); y = clamp(y, TOP, BOT); for (const t of trees) if (abs(t.x - x) < 22 && abs(t.y - y) < 9) y = t.y - 10 < TOP ? t.y + 9 : t.y - 10; return { x, y: clamp(y, TOP, BOT) }; };
  // 被前面的樹遮住多少；互動和吃草都會挑看得到的空地
  const hidden = (x, y, hw) => trees.reduce((n, t) => n + (t.y > y - 1 ? max(0, t.w * .42 + hw - abs(t.x - x)) : 0), 0);
  const clearing = (x, y, hw, ...who) => {
    let best = [x, y], c = 1e9; for (let i = 0; i < 60; i++) { const X = clamp(x + (i ? rnd(-1, 1) * min(420, i * 14) : 0), W.x0 + hw + 15, W.x1 - hw - 15), Y = i ? rnd(TOP + 5, BOT - 3) : y; let k = abs(X - x) * .35 + abs(Y - y) * .5 + hidden(X, Y, hw) * 5; for (const a of W.all) if (!who.includes(a)) k += max(0, hw + 45 - abs(a.x - X)) * (a.y > Y ? 1.6 : .5); if (k < c) { c = k; best = [X, Y]; } }
    return best;
  };
  const nice = (f, hw = 30) => { let b, c = 1e9; for (let i = 0; i < 7; i++) { const q = f(), k = hidden(clamp(q[0], W.x0 + 30, W.x1 - 30), q[1], hw); if (k < c) { c = k; b = q; } } return b; };
  const spray = (x, y, n, v, c = '#fff') => { for (let i = 0; i < n; i++) W.bits.push({ x: x + rnd(-4, 4), y, z: 0, vx: rnd(-v, v), vz: rnd(v * .4, v * 1.3), r: rnd(.6, 1.7), l: 1, c }); };
  const puff = (a) => { const n = noseAt(a); W.bits.push({ x: n[0], y: a.y, z: a.y - n[1], vx: a.dir * rnd(4, 9), vz: rnd(2, 6), r: rnd(2, 3.5), l: .9, fog: 1, c: '#dfe8f5' }); };
  const BASE = { deer: { na: 62, nl: 56, hd: 25, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0, yaw: 0 }, fox: { na: 40, nl: 13.5, hd: 12, yaw: 0, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0, wag: 0 }, hare: { dn: 0, up: 0, ear: 0, chew: 0, yaw: 0 } };
  const make = (sp, o) => { const a = Object.assign({ sp, x: 0, y: 520, z: 0, rot: 0, size: 1, dir: chance(.5) ? 1 : -1, v: 0, tv: 0, ph: rnd(), run: 0, amp: 0, bob: 0, air: 0, box: 0, paw: 0, pawTo: 0, pawT: 0, wag: 0, flick: 0, tw: rnd(9), seed: rnd(99), busy: 0, hunger: rnd(.3, .9), T: { ...BASE[sp] }, P: { ...BASE[sp] }, slow: 4, nk: 1, hs: sp === 'fox' ? .94 : 1.02, om: 0, off: 0, lead: 0, bend: 0, spin: 0, side: 1, sock: 3, tip: 12, brush: 1, earL: 1, face: 1, mask: .4, tines: 4, nextFlick: rnd(4), nextWag: rnd(6), puff: rnd(4) }, LOOK[o.look](), o); a.th = a.dir > 0 ? PI : 0; a.k = depth(a.y) * a.size; a.turn0 = a.turn; return a; };
  const relax = (a, o = {}) => { Object.assign(a.T, BASE[a.sp], a.sp === 'deer' ? { na: rnd(52, 70), hd: rnd(18, 32), ear: rnd(-10, 14), yaw: chance(.35) ? rnd(-1, 1) : 0 } : {}, o); a.slow = 4; };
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
    let tv = a.tv, tilt = 0, D = 0, ux = 0, uy = 0; const G_ = a.goal;
    if (G_) {
      const dx = G_.x - a.x, dy = G_.y - a.y; D = hypot(dx, dy * 1.6);
      if (D < 3) { a.goal = null; tv = 0; if (G_.face) a.dir = G_.face; } else { if (abs(dx) > 6 || abs(dx) > abs(dy)) a.dir = sign(dx) || a.dir; tilt = clamp(atan2(dy * 1.6, abs(dx)), -1.3, 1.3) * clamp((D - 6) / 25, 0, 1); tv = min(G_.sp, D * 2 + 5); ux = dx / D; uy = dy / D; }
    }
    // 身體有慣性地轉過去；頭先看過去，背跟著彎，腳原地踏步
    let off = wrap((a.dir > 0 ? PI - tilt : tilt) - a.th); if (abs(off) > 2.3) { if (abs(a.off) < 1.6) a.side = chance(.65) ? 1 : -1; off = abs(off) * (cos(a.th) > 0 ? 1 : -1) * a.side; } a.off = off;
    const most = a.turn * (abs(a.v) > 60 ? 1.25 : .85); a.om += (clamp(off * 5, -most, most) - a.om) * min(1, dt * 9); a.th = wrap(a.th + a.om * dt);
    a.lead += (clamp(off * .75, -.95, .95) - a.lead) * min(1, dt * 7); a.bend += (clamp(off, -1, 1) - a.bend) * min(1, dt * 6);
    if (G_ && cos(off) < .5) tv *= abs(a.v) > 60 ? .45 : .2;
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
      const T = a.jv > 80 ? .27 : .36; a.jump += dt / T; const u = min(1, a.jump); a.x += a.jv * 1.25 * ux * dt; a.y = clamp(a.y + a.jv * 1.25 * uy * dt, TOP, BOT);
      a.z = 4 * u * (1 - u) * (a.jv > 80 ? 9 : a.jv < 10 ? 2.5 : 5) * a.k * 2; a.air = sin(PI * u) ** .7 * (a.jv < 10 ? .25 : 1); a.rot = (a.jv < 10 ? 3 : 14) * cos(PI * u);
      if (a.jump >= 1) { a.jump = undefined; a.z = a.air = a.rot = 0; a.nextHop = W.t + (a.jv > 80 ? .03 : rnd(.12, .3)); spray(a.x, a.y, a.jv > 80 ? 4 : 1, 18); W.tracks.push({ x: a.x, y: a.y, r: 1.6 * a.k, l: 1 }); }
    }
  };
  const pose = (a, dt) => {
    for (const k in a.T) { let t = a.T[k]; if (a.sp !== 'hare') { if (k === 'na') t += noise(W.t * .7, a.seed) * 1.6 + 2.4 * sin(4 * PI * a.ph) * a.amp - 22 * a.run * (a.sp === 'deer' ? 1 : .6); if (k === 'hd') t += noise(W.t * .6, a.seed + 5) * 2 - 6 * a.run; if (k === 'pitch') t += 5 * sin(2 * PI * a.ph) * a.run * a.amp; } a.P[k] += (t - a.P[k]) * (1 - exp(-dt * (k === 'chew' ? 20 : k === 'pitch' || k === 'drop' ? 7 : a.slow))); }
    if (W.t > a.nextFlick) { a.flickT = W.t; a.flickA = rnd(-26, 28); a.nextFlick = W.t + rnd(.6, 6); } a.flick = a.flickA ? a.flickA * max(0, 1 - abs(W.t - a.flickT - .12) / .12) : 0;
    if (W.t > a.nextWag) { a.wagT = W.t; a.nextWag = W.t + rnd(2, 9); } const w = W.t - (a.wagT ?? -9); a.wag = w < .7 ? sin(w * 27) * 24 * (1 - w / .7) : 0;
    a.tw += dt * (2 + a.amp * 7 + (a.P.wag || 0) * .3); a.paw += (a.pawTo - a.paw) * min(1, dt * 7); a.pawT += dt * 1.5;
    if (a.sp === 'deer' && W.t > a.puff) { puff(a); a.puff = W.t + (a.run > .4 || a.hot > W.t ? .5 : rnd(2.4, 4)); }
  };

  /* ---------- 各自的行為 ---------- */
  const munch = (a) => { a.T.chew = .9 * max(0, sin(W.t * 6.2 + a.seed)); };
  const tuft = (a) => W.grass.filter((p) => p.n > .25 && p.on !== a && !p.on && p.x > W.x0 + 20 && p.x < W.x1 - 20).sort((p, q) => far(a, p) * rnd(.7, 1.3) - far(a, q) * rnd(.7, 1.3))[0];
  function* graze(a) {
    const p = tuft(a); if (!p) return void (yield* look(a));
    p.on = a; a.food = p; const reach = () => 52 * depth(p.y) * a.size * a.nk ** .5;
    const d = a.x < p.x ? 1 : -1; go(a, p.x - d * reach(), p.y, rnd(15, 24) * (a.size < .7 ? 1.4 : 1), d); relax(a, { na: rnd(30, 55) });
    if (!(yield* until(there(a), 25))) return; a.dir = d; yield* wait(rnd(.3, .9));
    if (p.snow > 0) { a.T.na = 20; a.T.hd = 52; a.pawTo = 1; note(a.id + ' 刨雪'); const e = W.t + rnd(1.8, 3.4); while (W.t < e) { if (chance(W.dt * 9)) spray(a.x + a.dir * 14 * a.k, a.y, 2, 16); p.snow = max(0, p.snow - W.dt * .45); yield; } a.pawTo = 0; }
    note(a.id + ' 吃草'); const end = W.t + rnd(7, 17); let sx = 0, nx = W.t;
    while (W.t < end && p.n > .05) {
      if (W.t > nx) { sx = rnd(-5, 5); nx = W.t + rnd(1.2, 2.8); if (chance(.22)) { a.T.na = rnd(12, 60); a.T.nl = 56; a.T.hd = 26; const e = W.t + rnd(1, 2.6); while (W.t < e) { munch(a); yield; } } }
      a.slow = 3.4; aim(a, p.x + sx, p.y - 1.5, 72); munch(a); p.n = max(0, p.n - W.dt * .022); a.hunger = max(0, a.hunger - W.dt * .045); yield;
    }
    a.T.chew = 0; relax(a);
  }
  function* look(a) { relax(a, { na: rnd(60, 74), hd: rnd(12, 26) }); if (chance(.3)) a.dir *= -1; yield* wait(rnd(1.5, 5)); }
  function* browse(a) { // 抬頭啃樹枝
    const t = trees.filter((q) => q.x > W.x0 + 40 && q.x < W.x1 - 40 && q.y - 12 >= TOP).sort((p, q) => far(a, p) - far(a, q))[0]; if (!t) return void (yield* look(a));
    const d = a.x < t.x ? 1 : -1; go(a, t.x - d * (t.w * .28 + 58 * a.k), t.y - 7, 20, d); relax(a); if (!(yield* until(there(a), 25))) return; note(a.id + ' 啃樹枝');
    for (let i = 0; i < 3; i++) { aim(a, t.x - d * t.w * .24, t.y - rnd(70, 105) * a.k, rnd(-8, 12)); const e = W.t + rnd(1.5, 3); while (W.t < e) { munch(a); yield; } } a.T.chew = 0; a.hunger = max(0, a.hunger - .15); relax(a);
  }
  function* follow(a) { const m = a.mum && W.all.includes(a.mum) ? a.mum : pick(of('deer').filter((b) => b !== a)); if (!m) return void (yield* look(a)); relax(a); go(a, m.x + rnd(-70, 70), m.y + rnd(-9, 9), a.mum ? 34 : 24); yield* until(there(a), 14); yield* wait(rnd(.5, 2)); }
  function* deerLife(a) {
    for (;;) {
      const o = [[a.hunger * 1.5 + .35 + rnd(.5), graze], [.35 + rnd(.4), look], [a.hunger * .7 + .1 + rnd(.75), browse], [(a.mum && far(a, a.mum) > 120 ? 1.6 : .25) + rnd(.5), follow]]; a.hunger = min(1, a.hunger + .12);
      yield* o.sort((p, q) => q[0] - p[0])[0][1](a); if (a.food) { a.food.on = null; a.food = null; } a.pawTo = 0; yield;
    }
  }
  function* foxLife(a) {
    for (;;) {
      relax(a, { tail: 0 }); const out = chance(.18); if (out) a.goal = { x: chance(.5) ? W.x0 - 90 : W.x1 + 90, y: rnd(TOP + 6, BOT), sp: 46 }; else go(a, ...nice(() => [a.x + (chance(.7) ? a.dir : -a.dir) * rnd(90, 330), rnd(TOP + 4, BOT)]), rnd(36, 52));
      yield* until(there(a), 22);
      if (out) yield* wait(rnd(4, 10));
      else if (chance(.5)) { aim(a, a.x + a.dir * 24 * a.k, a.y - 1, 48); a.T.ear = -8; yield* wait(rnd(1, 2.6)); } else { relax(a, { na: 58, hd: 6 }); yield* wait(rnd(.8, 2.4)); }
      yield;
    }
  }
  function* hareLife(a) {
    for (;;) {
      const p = chance(.7) && tuft(a);
      if (p) { const d = a.x < p.x ? 1 : -1; go(a, p.x - d * 14 * a.k, p.y + 1, rnd(26, 40), d); } else go(a, ...nice(() => [a.x + rnd(-120, 120), rnd(TOP + 8, BOT)], 14), 32);
      relax(a); yield* until(there(a), 14);
      if (p && p.n > .1) { a.T.dn = 1; const e = W.t + rnd(4, 10); let n = W.t + rnd(2, 4); while (W.t < e) { munch(a); p.n = max(0, p.n - W.dt * .008); if (W.t > n) { a.T.dn = 0; a.T.up = 1; a.T.ear = -12; const q = W.t + rnd(.8, 2); while (W.t < q) { munch(a); yield; } a.T.up = 0; a.T.dn = 1; n = W.t + rnd(2, 5); } yield; } }
      relax(a, { up: chance(.6) ? 1 : 0, ear: -10 }); yield* wait(rnd(1.5, 5)); yield;
    }
  }
  const LIFE = { deer: deerLife, fox: foxLife, hare: hareLife };

  /* ---------- 兩隻以上的互動 ---------- */
  const start = (name, gen, ...who) => { for (const a of who) { a.scene = name; halt(a); a.life = null; if (a.food) { a.food.on = null; a.food = null; } a.pawTo = 0; } W.scenes.push({ name, gen, who }); note(name + '：' + who.map((a) => a.id).join('、')); };
  const stop = (s) => { W.scenes = W.scenes.filter((q) => q !== s); for (const a of s.who) if (a.scene === s.name) { a.scene = null; a.z = a.rot = a.tuck = a.box = 0; a.wide = 1; a.clip = 0; a.T.chew = 0; a.turn = a.turn0; if (!a.fear) { halt(a); relax(a); } } };
  // 公鹿較勁：打量、並排走、頂角推擠，輸的退開
  function* spar(a, b) {
    if (a.x > b.x) [a, b] = [b, a]; const [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 110, a, b), k = () => (a.k + b.k) / 2;
    relax(a, { na: 72, hd: 14 }); relax(b, { na: 72, hd: 14 }); go(a, c - 105, y, 30, 1); go(b, c + 105, y + 2, 30, -1); if (!(yield* until(there(a, b), 26))) return; yield* wait(rnd(1, 2));
    const d = c > (W.x0 + W.x1) / 2 ? -1 : 1; if (chance(.6) && W.x1 - W.x0 > 700) { go(a, a.x + d * 80, y - 5, 24); go(b, b.x + d * 80, y + 5, 24); yield* until(there(a, b), 9); }
    const m = (a.x + b.x) / 2, gap = () => 176 * k(), low = (q, s) => { q.slow = 7; q.T.na = 4 + 5 * noise(W.t * 1.7, s); q.T.nl = 50; q.T.hd = 84 + 7 * noise(W.t * 2.1, s + 3); q.T.ear = 26; q.T.drop = 5; q.T.pitch = -4; };
    let o = m, w = (a.power + rnd(.5)) - (b.power + rnd(.5)), rounds = chance(.5) ? 2 : 1;
    while (rounds--) {
      a.dir = 1; b.dir = -1; low(a, 1); low(b, 7); yield* wait(.7); go(a, o - gap() / 2, y, 95, 1); go(b, o + gap() / 2, y, 95, -1); yield* until(() => b.x - a.x < gap() + 8, 3); a.goal = b.goal = null; note('頂角'); spray(o, y, 10, 30);
      a.hot = b.hot = W.t + 14; const e = W.t + rnd(4, 8); let v = 0;
      while (W.t < e && abs(o - m) < 70) {
        v += ((w * 16 + 34 * noise(W.t * 1.3, a.seed)) - v) * min(1, W.dt * 3); o = clamp(o + v * W.dt, W.x0 + 90, W.x1 - 90); low(a, 1); low(b, 7); a.wide = b.wide = 2.2;
        // 角卡在一起，兩隻跟著同一個接觸點進退
        for (const [q, s] of [[a, 1], [b, -1]]) { const tx = o - s * gap() / 2; q.dir = s; q.y += (y - q.y) * min(1, W.dt * 3); q.tv = clamp((tx - q.x) * 6 + v, -70, 70) * s; } if (chance(W.dt * 6)) spray(pick([a, b]).x + rnd(-18, 18), y, 2, 18); yield;
      }
      if (rounds) { a.tv = -26; b.tv = -26; a.T.na = b.T.na = 45; a.T.hd = b.T.hd = 40; yield* wait(1); a.tv = b.tv = 0; yield* wait(rnd(.5, 1.2)); }
    }
    const [win, lose] = o > m ? [a, b] : [b, a]; note(win.id + ' 贏'); win.tv = 0; lose.wide = win.wide = 1; relax(lose, { na: 30, ear: 26, tail: 50 }); go(lose, lose.x - lose.dir * 240, lose.y + rnd(-16, 16), 105);
    yield* wait(.6); relax(win, { na: 58, nl: 64, hd: -16 }); win.slow = 5; for (let i = 0; i < 3; i++) { win.T.chew = 2.4; puff(win); yield* wait(.5); win.T.chew = 0; yield* wait(.35); } yield* until(there(lose), 5);
  }
  // 碰鼻子打招呼，再互相理毛
  function* groom(a, b) {
    if (a.x > b.x) [a, b] = [b, a]; const [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 75, a, b), h = (a.k + b.k) / 2, s = a.mum || b.mum ? .82 : 1;
    go(a, c - 76 * h * s, y, 24, 1); go(b, c + 76 * h * s, y + 2, 24, -1); if (!(yield* until(there(a, b), 24))) return;
    const ny = y - min(a.k * a.nk, b.k * b.nk) * 84; aim(a, c - .5, ny, 14); aim(b, c + .5, ny, 14); a.T.ear = b.T.ear = -14; note('碰鼻子'); yield* wait(rnd(1.8, 3));
    go(a, c - 48 * h * s, y - 3, 14, 1); go(b, c + 48 * h * s, y + 3, 14, -1); yield* until(there(a, b), 4); note('理毛');
    for (let r = 0; r < 4; r++) { const [p, q] = r % 2 ? [b, a] : [a, b]; relax(q, { na: 48, hd: 30, ear: 18 }); const e = W.t + rnd(2, 3.6), n = body(q, DEER)([-34, -92]), tx = q.x - n[0] * q.k * q.dir, ty = q.y + n[1] * q.k; while (W.t < e) { p.slow = 5; aim(p, tx + 3 * sin(W.t * 2.3), ty + 4 * sin(W.t * 5.5), 30); p.T.chew = max(0, sin(W.t * 11)) * .7; yield; } p.T.chew = 0; }
  }
  function* gambol(a, m) { // 小鹿繞著媽媽跑跳
    relax(m, { na: 58 }); m.dir = a.x > m.x ? 1 : -1; a.turn = 5;
    for (let i = 0; i < 4; i++) { go(a, m.x + (i % 2 ? -1 : 1) * rnd(60, 110), m.y + (i % 2 ? -8 : 9), rnd(85, 120)); while (a.goal) { m.dir = a.x > m.x ? 1 : -1; if (!a.z && a.run > .5 && chance(W.dt * 2)) { let u = 0; while (u < 1) { u += W.dt / .45; a.z = 4 * u * (1 - u) * 13; a.T.pitch = 16 * cos(PI * u); if (u >= 1) { a.z = 0; a.T.pitch = 0; spray(a.x, a.y, 5, 20); } yield; } } yield; } if (chance(.5)) { relax(a, { pitch: -14, na: 20, hd: 10, tail: 50 }); yield* wait(rnd(.4, .9)); relax(a); } }
    go(a, m.x + m.dir * 60 * m.k, m.y + 2, 26, -m.dir); yield* until(there(a), 6); const n = noseAt(a); aim(m, n[0], n[1] - 4, 48); yield* wait(2.2);
  }
  function* boxing(a, b) { // 野兔站起來互相揮拳
    if (a.x > b.x) [a, b] = [b, a]; const [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 35, a, b), h = () => a.k + b.k, gap = (v, t) => { for (const q of [a, b]) q.y += (y - q.y) * min(1, W.dt * 4); a.x += (c - v * h() - a.x) * min(1, W.dt * t); b.x += (c + v * h() - b.x) * min(1, W.dt * t); }; go(a, c - 13 * h(), y, 60, 1); go(b, c + 13 * h(), y, 60, -1); if (!(yield* until(there(a, b), 12))) return; a.dir = 1; b.dir = -1; note('揮拳');
    for (let r = 0; r < 2 + rnd(2); r++) { const e = W.t + rnd(1.2, 2.4); while (W.t < e) { gap(2.6 + 1.2 * sin(W.t * 5), 9); for (const q of [a, b]) { q.rot += (52 + 7 * sin(W.t * 9 + q.seed) - q.rot) * min(1, W.dt * 10); q.box += (1 - q.box) * min(1, W.dt * 10); q.z = max(0, sin(W.t * 8 + q.seed)) * 2.5; q.T.ear = 30; } if (chance(W.dt * 8)) spray(c, y - 2, 1, 16, '#cbbcb3'); yield; } while (a.rot > 2) { gap(13, 9); for (const q of [a, b]) { q.rot *= 1 - min(1, W.dt * 9); q.box = 0; q.z = 0; } yield; } yield* wait(rnd(.3, .8)); }
    a.rot = b.rot = 0; const l = pick([a, b]), w = l === a ? b : a; go(l, l.x - l.dir * 150, l.y + rnd(-14, 14), 130); yield* wait(.25); go(w, l.x - l.dir * 90, l.y, 115); yield* until(there(l), 4);
  }
  function* foxPlay(a, b) { // 狐狸邀玩、追逐、撲打
    const [c, y] = clearing((a.x + b.x) / 2, (a.y + b.y) / 2, 70, a, b); if (a.x > b.x) [a, b] = [b, a]; go(a, c - 40 * a.k * 1.6, y, 60, 1); go(b, c + 40 * b.k * 1.6, y + 1, 60, -1); if (!(yield* until(there(a, b), 16))) return;
    const n = [c, a.y - 34 * a.k]; aim(a, ...n, 8); aim(b, ...n, 8); a.T.wag = b.T.wag = 14; note('狐狸打招呼'); yield* wait(1.8); let [p, q] = chance(.5) ? [a, b] : [b, a];
    for (let r = 0; r < 3; r++) {
      relax(p, { pitch: -20, drop: 3, na: 40, hd: 0, tail: 55, wag: 18 }); yield* wait(rnd(.7, 1.3)); relax(p); const d = p.x > q.x ? 1 : -1, x = p.x + d * rnd(130, 220), to = clearing(x > W.x1 - 40 || x < W.x0 + 40 ? p.x - d * 190 : x, rnd(TOP + 6, BOT), 50, p, q); go(p, ...to, 125); yield* wait(.2); const e = W.t + 3; while (p.goal && W.t < e) { go(q, p.x - p.dir * 30, p.y, 135); yield; } halt(p); halt(q); yield* wait(.25);
      p.dir = q.x > p.x ? 1 : -1; q.dir = -p.dir; const [m, my] = clearing((p.x + q.x) / 2, q.y, 45, p, q), g_ = 21 * (p.k + q.k); if (p.x > q.x !== p.dir < 0) p.dir = -(q.dir = -q.dir); go(p, m - p.dir * g_ * .95, my, 80, p.dir); go(q, m - q.dir * g_ * .95, my, 80, q.dir); yield* until(there(p, q), 3); note('狐狸撲打'); const f = W.t + rnd(1.2, 2.2); while (W.t < f) { for (const z of [p, q]) { z.rot += (38 + 9 * sin(W.t * 7 + z.seed) - z.rot) * min(1, W.dt * 8); z.pawTo = 1; z.T.chew = 2; z.T.ear = 22; } yield; } while (abs(p.rot) > 2 || abs(q.rot) > 2) { p.rot *= 1 - min(1, W.dt * 8); q.rot *= 1 - min(1, W.dt * 8); yield; } p.rot = q.rot = 0; p.pawTo = q.pawTo = 0; [p, q] = [q, p];
    }
  }
  function* mousing(a, v) { // 聽雪下的田鼠，跳起來頭下腳上鑽進雪裡
    const d = a.x < v.x ? 1 : -1; relax(a); go(a, v.x - d * 74, v.y, 40, d); if (!(yield* until(there(a), 14))) return; v.still = W.t + 9;
    relax(a, { na: 52, hd: 34, ear: -10 }); note('狐狸聽聲音'); for (let i = 0; i < 3; i++) { a.T.hd = rnd(24, 46); a.T.ear = rnd(-22, 4); yield* wait(rnd(.5, 1.1)); }
    a.dir = v.x > a.x ? 1 : -1; a.T.drop = 8; a.T.na = 20; a.T.wag = 8; yield* wait(.55); a.T.drop = 0;
    const x0 = a.x, x1 = v.x - a.dir * 38 * a.k, y0 = a.y; let u = 0; note('狐狸撲雪'); spray(a.x, a.y, 8, 26); while (u < 1) { u = min(1, u + W.dt / .68); a.x = lerp(x0, x1, u); a.y = lerp(y0, v.y, u); a.z = 4 * u * (1 - u) * 34; a.rot = lerp(34, -58, ease(u * 1.05)); a.tuck = sin(PI * u) ** .6; a.T.na = lerp(40, 5, u); a.T.tail = lerp(-10, 40, u); a.clip = u > .8 ? 1 : 0; yield; }
    a.z = 0; a.tuck = 0; spray(a.x + a.dir * 34 * a.k, a.y, 34, 46); const got = chance(.5), e = W.t + rnd(.9, 1.6); while (W.t < e) { a.rot = -56 + 5 * sin(W.t * 13); a.T.wag = 22; if (chance(W.dt * 14)) spray(a.x + a.dir * 34 * a.k, a.y, 2, 24); yield; }
    v.gone = W.t + rnd(12, 30); if (got) a.prey = 1; else v.hop = 1; note(got ? '狐狸抓到田鼠' : '田鼠跑掉'); while (abs(a.rot) > 2) { a.rot *= 1 - min(1, W.dt * 6); yield; } a.rot = 0; a.clip = 0;
    if (got) { relax(a, { na: 52, hd: 4 }); yield* wait(.8); go(a, a.x + a.dir * rnd(70, 150), a.y + rnd(-12, 12), 48); yield* until(there(a), 8); aim(a, a.x + a.dir * 25 * a.k, a.y - 1, 58); yield* wait(.7); a.prey = 0; const q = W.t + 3; while (W.t < q) { a.T.chew = 1.6 * max(0, sin(W.t * 9)); yield; } } else { aim(a, a.x + a.dir * 24 * a.k, a.y, 52); a.pawTo = 1; const q = W.t + 1.6; while (W.t < q) { if (chance(W.dt * 10)) spray(a.x + a.dir * 14 * a.k, a.y, 2, 20); yield; } a.pawTo = 0; }
  }
  function* hunt(f, h) { // 狐狸潛行、追野兔；野兔急轉彎甩開
    h.life = LIFE.hare(h); h.scene = null; const seen = rnd(75, 125); note('狐狸潛行'); relax(f, { drop: 7, na: 4, hd: 4, ear: 12, tail: -8 }); const e = W.t + 16;
    while (W.t < e) { if (h.scene || h.fear) return; const d = far(f, h); if (d < seen) break; go(f, h.x + sign(f.x - h.x) * 20, h.y, d > 220 ? 44 : chance(.02) ? 0 : 20); yield; } if (far(f, h) > 170) return;
    h.scene = '追逐'; h.life = null; halt(h); relax(h, { up: 1, ear: -16 }); h.dir = f.x > h.x ? 1 : -1; yield* wait(.28); relax(h, { ear: 20 }); relax(f, { na: 14, hd: 6, ear: 14 }); note('追逐'); h.turn = 12; const end = W.t + rnd(4, 6.5); let nx = 0, d = h.x > f.x ? 1 : -1; f.hot = end;
    while (W.t < end) {
      const near = far(f, h); if (near < 34 && W.t > nx) { d *= -1; nx = W.t + .8; note('急轉彎'); spray(h.x, h.y, 8, 26); } if (h.x > W.x1 + 60 || h.x < W.x0 - 60) break; if (h.x > W.x1 - 20 && d > 0 && near < 90 && chance(.02)) d = -1; if (h.x < W.x0 + 20 && d < 0 && near < 90 && chance(.02)) d = 1;
      h.goal = { x: h.x + d * 90, y: clamp(h.y + 26 * sin(W.t * 2.6 + h.seed), TOP + 2, BOT), sp: 150 }; go(f, h.x, h.y, 146); if (f.x < W.x0 + 35 || f.x > W.x1 - 35) f.goal = { x: h.x, y: h.y, sp: 146 }; yield;
    }
    note('野兔逃脫'); h.goal = { x: h.x + d * 170, y: h.y, sp: 140 }; halt(f); relax(f, { na: 44, hd: 20 }); const q = W.t + 3; while (W.t < q) { f.T.chew = 1.2 + sin(W.t * 15); yield; } f.T.chew = 0;
  }
  function* defend(m, f) { // 母鹿趕走靠近小鹿的狐狸
    relax(m, { na: 20, hd: 34, ear: 26, tail: 50 }); m.dir = f.x > m.x ? 1 : -1; m.pawTo = 1; relax(f, { drop: 3, ear: 18 }); f.dir = m.x > f.x ? 1 : -1; yield* wait(.8); m.pawTo = 0; const d = f.x > m.x ? 1 : -1; f.goal = { x: f.x + d * 330, y: f.y, sp: 130 }; f.T.tail = -14; go(m, f.x + d * 90, f.y, 105); note('母鹿趕狐狸'); yield* until(there(m), 4); relax(m, { na: 74, hd: 16 }); yield* wait(1.6);
  }

  /* ---------- 旁觀者的反應、安排互動 ---------- */
  const react = () => {
    for (const f of of('fox')) for (const a of W.all) {
      if (a.sp === 'fox' || a.fear || (a.scene && a.scene !== '野兔打架')) continue; const d = far(a, f), quick = f.v > 80;
      if (a.sp === 'hare' && d < (quick ? 130 : 60)) { a.fear = W.t + 2.4; a.life = a.scene = null; a.rot = a.box = a.z = 0; relax(a, { ear: 20 }); go(a, a.x + sign(a.x - f.x || 1) * rnd(120, 220), a.y + rnd(-18, 18), 135); }
      else if (a.sp === 'deer' && d < (quick ? 110 : 45) && W.t > (a.calm || 0)) { // 先抬頭盯著看，其他鹿也跟著警覺
        a.calm = W.t + rnd(20, 45); a.fear = W.t + rnd(2, 4); a.life = null; if (a.food) { a.food.on = null; a.food = null; } a.pawTo = 0; halt(a); a.dir = f.x > a.x ? 1 : -1; relax(a, { na: 76, hd: 14, ear: -18 }); a.slow = 8; note(a.id + ' 警戒');
        if (a.mum || (quick && d < 60)) { go(a, a.x - a.dir * rnd(90, 170), a.y, 105); a.T.tail = 60; }
        for (const b of of('deer')) if (b !== a && free(b) && far(a, b) < 170 && W.t > (b.calm || 0)) { b.calm = W.t + rnd(20, 40); b.fear = W.t + rnd(1.5, 3); b.life = null; if (b.food) { b.food.on = null; b.food = null; } b.pawTo = 0; halt(b); b.dir = f.x > b.x ? 1 : -1; relax(b, { na: 74, hd: 16, ear: -16 }); b.slow = rnd(4, 8); }
      }
    }
  };
  const near = (l, d) => { const o = []; l.forEach((a, i) => l.slice(i + 1).forEach((b) => { if (far(a, b) < d && abs(a.x - b.x) > 24) o.push([a, b]); })); return o.length ? pick(o) : null; };
  const inView = (a) => a.x > W.x0 + 10 && a.x < W.x1 - 10;
  const TRY = {
    spar: () => { const l = of('deer').filter((a) => a.antler && free(a)); if (l.length > 1) { start('公鹿較勁', spar(l[0], l[1]), l[0], l[1]); return 45; } },
    groom: () => { const p = near(of('deer').filter((a) => !a.antler && free(a)), 330); if (p) { start('理毛', groom(...p), ...p); return 65; } },
    gambol: () => { const a = of('deer').find((q) => q.mum && free(q) && free(q.mum) && far(q, q.mum) < 260); if (a) { start('小鹿玩耍', gambol(a, a.mum), a, a.mum); return 40; } },
    box: () => { const p = near(of('hare').filter(free), 300); if (p) { start('野兔打架', boxing(...p), ...p); return 32; } },
    play: () => { const l = of('fox').filter((a) => free(a) && inView(a)); if (l.length > 1 && far(...l) < 600) { start('狐狸玩耍', foxPlay(...l), ...l); return 45; } },
    mouse: () => { const f = of('fox').filter((a) => free(a) && inView(a)), v = W.voles.filter((q) => W.t > q.gone); if (!f.length || !v.length) return; const a = pick(f), t = v.sort((p, q) => far(a, p) - far(a, q))[0]; if (far(a, t) > 420) return; start('捕田鼠', mousing(a, t), a); return 22; },
    hunt: () => { const f = of('fox').filter((a) => free(a) && inView(a)), h = of('hare').filter((a) => free(a) && inView(a)); if (!f.length || !h.length) return; const a = pick(f), t = h.sort((p, q) => far(a, p) - far(a, q))[0]; if (far(a, t) > 460) return; W.cd.hunt = 0; start('獵野兔', hunt(a, t), a, t); return 40; },
    defend: () => { const c = of('deer').find((q) => q.mum && !q.mum.scene), f = c && of('fox').find((q) => !q.scene && far(q, c) < 85); if (f) { c.mum.fear = f.fear = 0; start('護小鹿', defend(c.mum, f), c.mum, f); return 25; } },
  };
  const direct = () => { for (const k of Object.keys(TRY).sort(() => rnd() - .5)) if (W.t > (W.cd[k] ?? (W.cd[k] = k === 'defend' ? 0 : rnd(3, 28)))) { const c = TRY[k](); W.cd[k] = W.t + (c ? c * rnd(.6, 1.5) : 1.5); } };

  /* ---------- 草、田鼠、鳥 ---------- */
  const growTuft = (p = {}) => { const q = spot(0, ...nice(() => [rnd(W.x0 + 40, W.x1 - 40), rnd(TOP + 3, BOT - 2)], 45)); return Object.assign(p, { x: q.x, y: q.y, n: 0, full: rnd(.6, 1), wait: 0, on: null, snow: chance(.6) ? 1 : 0, b: Array.from({ length: 11 }, () => [rnd(-7, 7), rnd(5, 12), rnd(-4, 4), rnd(.7, 1.2)]) }); };
  const nature = (dt) => {
    for (const p of W.grass) { if (p.wait) { if (W.t > p.wait) growTuft(p); } else if (p.n <= .06 && p.old) { p.wait = W.t + rnd(6, 18); p.old = 0; } else if (!p.on && p.n < p.full) { p.n += dt * (p.old ? .008 : .05); if (p.n > .4) p.old = 1; } if (!p.on && p.snow > 0 && p.snow < 1) p.snow = min(1, p.snow + dt * .01); }
    for (const v of W.voles) { if (W.t < v.gone) { if (v.hop) { v.x += v.d * 60 * dt; if (!inView(v)) v.hop = 0; if (W.t > v.gone - 9) v.hop = 0; } continue; } v.hop = 0; if (W.t < v.still) continue; if (!v.to || abs(v.to - v.x) < 2) { v.show = 0; if (W.t > v.next) { v.to = clamp(nice(() => [v.x + rnd(-90, 90), v.y], 50)[0], W.x0 + 60, W.x1 - 60); v.next = W.t + rnd(3, 11); } } else { v.show = 1; v.d = sign(v.to - v.x); v.x += v.d * 34 * dt; } }
    for (const b of W.bits) { b.x += b.vx * dt; b.z += b.vz * dt; if (b.fog) { b.r += dt * 3; b.l -= dt * .8; } else { b.vz -= 75 * dt; b.l -= dt * 1.1; if (b.z < 0) b.l = 0; } } W.bits = W.bits.filter((b) => b.l > 0).slice(-260);
    for (const t of W.tracks) t.l -= dt / 26; W.tracks = W.tracks.filter((t) => t.l > 0).slice(-220);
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
  let V = { s: 1, ox: 0, oy: 0 }, small = null;
  const populate = () => {
    Object.assign(W, { all: [], scenes: [], bits: [], tracks: [], cd: {}, log: [] }); const n = W.x1 - W.x0, X = () => rnd(W.x0 + 60, W.x1 - 60), Y = () => rnd(TOP + 2, BOT - 4);
    const deer = [['大公鹿', 'stag'], ['年輕公鹿', 'young'], ['母鹿', 'doe']]; if (n > 800) deer.push(['淺色母鹿', 'pale']); if (n > 1500) deer.push(['深色母鹿', 'dark']);
    for (const [id, look] of deer) W.all.push(make('deer', { id, look, x: X(), y: Y(), turn: look === 'stag' ? 2.7 : 3.3 })); const mum = W.all[2]; W.all.push(make('deer', { id: '小鹿', look: 'fawn', mum, x: mum.x + 40, y: mum.y + 3, turn: 4 }));
    const foxes = ['red', 'dusk'].sort(() => rnd() - .5), hares = ['brown', 'grey', 'snow'].sort(() => rnd() - .5);
    for (let i = 0; i < (n > 800 ? 2 : 1); i++) W.all.push(make('fox', { id: '狐狸' + (i + 1), look: foxes[i], x: X(), y: Y(), turn: 5 })); for (let i = 0; i < (n > 800 ? 3 : 2); i++) W.all.push(make('hare', { id: '野兔' + (i + 1), look: hares[i], x: X(), y: Y(), turn: 7 }));
    W.grass = Array.from({ length: Math.round(clamp(n / 130, 5, 14)) }, () => { const p = growTuft(); p.n = p.full; p.old = 1; return p; }); W.voles = Array.from({ length: n > 800 ? 4 : 2 }, () => { const [x, y] = nice(() => [X(), rnd(TOP + 8, BOT)], 55); return { x, y, gone: 0, still: 0, next: rnd(6), d: 1 }; });
    W.flock = { x: X(), y: 150, t: rnd(6) }; const bx = X(); W.birds = Array.from({ length: n > 800 ? 9 : 5 }, () => ({ x: bx + rnd(-90, 90), y: rnd(90, 190), vx: 40, vy: 0, s: rnd(99), k: rnd(.5, .78), a: 1, p: rnd(6), f: 1 }));
  };
  const update = (dt) => {
    W.t += dt; W.dt = dt; nature(dt); react(); direct();
    for (const s of [...W.scenes]) { if (s.who.some((a) => a.scene !== s.name && !(s.name === '獵野兔' && a === s.who[1])) || s.gen.next().done) { stop(s); for (const a of s.who) { if (a.scene === '追逐') a.scene = null; a.busy = W.t + (a.sp === 'deer' ? rnd(10, 25) : rnd(2, 6)); } } }
    for (const a of W.all) {
      if (a.fear && W.t > a.fear) { a.fear = 0; if (!a.scene) { relax(a); halt(a); } }
      if (!a.scene && !a.fear) { a.life = a.life || LIFE[a.sp](a); a.life.next(); }
      move(a, dt); pose(a, dt);
    }
    // 不互動時不要疊在一起
    for (const a of W.all) for (const b of W.all) if (a !== b && a.sp !== 'hare' && !a.scene && !b.scene && abs(a.x - b.x) < 50 * a.k && abs(a.y - b.y) < 7) a.y = clamp(a.y + (a.y >= b.y ? 1 : -1) * 5 * dt, TOP - 2, BOT + 2);
  };
  const shadow = (x, y, w, al = 1) => { g.save(); g.translate(x, y); g.scale(1, .13); const q = g.createRadialGradient(0, 0, 0, 0, 0, w); q.addColorStop(0, `rgba(63,86,130,${.5 * al})`); q.addColorStop(1, 'rgba(63,86,130,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); g.restore(); };
  const drawAnimal = (a) => {
    const w = a.sp === 'deer' ? 46 : a.sp === 'fox' ? 30 : 20; shadow(a.x, a.y, w * lerp(.55, 1, abs(cos(a.th))) * a.k * (1 - min(.4, a.z / 90)), 1 - min(.5, a.z / 80));
    g.save(); g.translate(a.x, a.y); if (a.clip) { g.beginPath(); g.rect(-200, -300, 400, 300); g.clip(); } g.translate(0, -a.z);
    g.scale(a.k, a.k);
    (a.sp === 'deer' ? drawDeer : a.sp === 'fox' ? drawFox : drawHare)(a); g.restore();
  };
  const drawTuft = (p) => { if (p.n < .03) return; const k = depth(p.y) * 1.5; g.lineCap = 'round'; p.b.forEach(([x, h, l, w], i) => { const s = noise(W.t * .8, p.x + i) * .8; g.strokeStyle = i % 3 ? '#a08c5c' : '#7d7350'; g.lineWidth = w * k; g.beginPath(); g.moveTo(p.x + x * k, p.y); g.quadraticCurveTo(p.x + (x + l * .3) * k, p.y - h * p.n * k * .6, p.x + (x + l + s) * k, p.y - h * p.n * k); g.stroke(); }); if (p.snow > 0) { g.fillStyle = '#f3f7fb'; g.globalAlpha = p.snow; g.beginPath(); g.ellipse(p.x, p.y, 10 * k, 2.6 * k, 0, 0, 7); g.fill(); g.globalAlpha = 1; } };
  const drawVole = (v) => { if (W.t < v.gone ? !v.hop : !v.show) return; const k = depth(v.y) * .95; g.save(); g.translate(v.x, v.y); g.scale(-v.d * k, k); blob([[-7, -2], [-3, -5], [3, -5.5], [7, -3], [7, 0], [-5, 0]], '#6b625f'); g.strokeStyle = '#5b5351'; g.lineWidth = .9; g.beginPath(); g.moveTo(7, -1); g.quadraticCurveTo(11, -2, 14, 0); g.stroke(); blob([[-5.4, -2.8], [-4.8, -2.2], [-4.6, -3], [-5, -3.4]], '#120d0f'); g.restore(); };
  const draw = () => {
    const d = V.dpr; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, V.w, V.h); g.setTransform(d * V.s, 0, 0, d * V.s, d * V.ox, d * V.oy);
    W.birds.forEach(drawBird); g.fillStyle = '#7f97bd'; for (const t of W.tracks) { g.globalAlpha = .34 * t.l; g.beginPath(); g.ellipse(t.x, t.y, t.r * 1.5, t.r * .6, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    const q = []; for (const t of trees) if (t.x + t.w > W.x0 - 60 && t.x - t.w < W.x1 + 60) q.push([t.y, () => { shadow(t.x, t.y - 1, t.w * .5); g.drawImage(t.img, t.t.b[0] - 2, t.t.b[2] - 2, t.t.b[1] - t.t.b[0] + 4, t.t.b[3] - t.t.b[2] + 4); }]);
    for (const p of W.grass) q.push([p.y + .5, () => drawTuft(p)]); for (const v of W.voles) q.push([v.y, () => drawVole(v)]); for (const a of W.all) q.push([a.y, () => drawAnimal(a)]);
    q.sort((a, b) => a[0] - b[0]).forEach((z) => z[1]());
    for (const b of W.bits) { g.globalAlpha = clamp(b.l, 0, 1) * (b.fog ? .22 : .95); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y - b.z, b.r, 0, 7); g.fill(); } g.globalAlpha = 1;
  };
  const fit = () => {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = min(2, window.devicePixelRatio || 1); if (V.w === w && V.h === h && V.dpr === dpr) return;
    const s = max(w / 1920, h / 560); V = { w, h, dpr, s, ox: (w - 1920 * s) / 2, oy: h - 560 * s }; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); W.x0 = max(0, -V.ox / s); W.x1 = min(1920, (w - V.ox) / s);
    for (const t of trees) { const [x0, x1, y0, y1] = t.t.b, c = document.createElement('canvas'), z = s * dpr; c.width = Math.ceil((x1 - x0 + 4) * z); c.height = Math.ceil((y1 - y0 + 4) * z); const q = c.getContext('2d'); q.scale(c.width / (x1 - x0 + 4), c.height / (y1 - y0 + 4)); q.translate(2 - x0, 2 - y0); q.fillStyle = '#182a4b'; q.fill(new Path2D(t.t.d)); q.globalAlpha = .92; q.fillStyle = '#dfe9f5'; q.fill(new Path2D(t.t.s)); t.img = c; }
    const k = [W.x1 - W.x0 > 800, W.x1 - W.x0 > 1500].join(); if (k !== small) { small = k; populate(); for (let i = 0; i < 90; i++) update(1 / 30); }
  };
  // 減少動態：只畫一張靜止的畫面；看不到時也不耗電
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); let on = true, last = 0, raf = 0, hold = false, cost = 0, skipOne = false;
  const loop = (t) => { raf = 0; const dt = min(.05, (t - last) / 1000 || .016); last = t; update(dt); if (cost < 9 || (skipOne = !skipOne)) { const b = performance.now(); draw(); cost += (performance.now() - b - cost) * .05; } tick(); };
  const tick = () => { if (!raf && on && !hold && !document.hidden && !calm.matches) raf = requestAnimationFrame(loop); };
  const refresh = () => { fit(); draw(); tick(); };
  new ResizeObserver(refresh).observe(cv); new IntersectionObserver(([e]) => { on = e.isIntersecting; tick(); }).observe(cv); document.addEventListener('visibilitychange', tick); calm.addEventListener('change', refresh); refresh();
  // 測試用：暫停、快轉、指定互動
  window.PCKidAnimals = { W, TRY, hold: (v) => { hold = v; cancelAnimationFrame(raf); raf = 0; tick(); }, skip: (s, fps = 60, show = true) => { for (let i = 0; i < Math.round(s * fps); i++) update(1 / fps); if (show) draw(); }, populate, draw, make, drawAnimal, LOOK };
})();
