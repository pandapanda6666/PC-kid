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
  const tube = (line, rad) => {
    const n = line.length, l = [], r = [];
    for (let i = 0; i < n; i++) {
      const a = line[max(0, i - 1)], b = line[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], h = hypot(dx, dy) || 1, q = rad[i], p = line[i];
      l.push([p[0] - dy / h * q, p[1] + dx / h * q]); r.unshift([p[0] + dy / h * q, p[1] - dx / h * q]);
    }
    return l.concat(r);
  };
  const ik = (a, c, l1, l2, s) => {
    const dx = c[0] - a[0], dy = c[1] - a[1], h = hypot(dx, dy) || 1, d = clamp(h, abs(l1 - l2) + .01, (l1 + l2) * .995);
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), m = sqrt(max(0, l1 * l1 - k * k)), ux = dx / h, uy = dy / h;
    return [a[0] + ux * k - uy * m * s, a[1] + uy * k + ux * m * s];
  };
  const grad = (x0, y0, x1, y1, ...st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const fur = (n, L, [x0, y0, x1, y1], ang) => {
    const p = new Path2D();
    for (let i = 0; i < n; i++) { const x = rnd(x0, x1), y = rnd(y0, y1), a = R(ang + rnd(-16, 16)), l = L * rnd(.6, 1.3); p.moveTo(x, y); p.lineTo(x + cos(a) * l, y + sin(a) * l); }
    return p;
  };
  const strokeFur = (p, c, al) => { g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = .7; g.lineCap = 'round'; g.stroke(p); g.globalAlpha = 1; };

  /* ---------- 骨架（面向左，腳在 y=0） ---------- */
  const DEER = {
    k: 1, F: { root: [-21, -69], foot: -23, len: [21, 25, 24], rad: [8.5, 6.6, 4.6, 3, 2.5, 1.8, 2.1, 2.5] },
    H: { root: [31, -76], foot: 31, len: [27, 27, 31], rad: [13, 11.5, 7.6, 4.2, 2.7, 2, 2.2, 2.5] },
    torso: [[-22, -97], [-8, -96], [6, -93.5], [20, -95], [32, -96], [41, -91], [45, -80], [41, -66], [28, -59], [14, -56], [0, -53], [-14, -54], [-27, -59], [-35, -69], [-35, -82], [-30, -92]],
    neck: [-24, -83], nose: [25, 4], A: [17, 31], duty: [.64, .36], lift: [10, 17], ph: [[.5, .75, 0, .25], [.12, .62, 0, .5]], fast: [45, 200],
  };
  const FOX = {
    k: .5, F: { root: [-14, -27], foot: -15, len: [8.5, 10, 10], rad: [4.6, 3.4, 2.3, 1.6, 1.4, 1.2, 1.3, 1.6] },
    H: { root: [18, -29], foot: 18, len: [11, 11.5, 12], rad: [6.8, 6, 4, 2.2, 1.5, 1.2, 1.3, 1.6] },
    torso: [[-16, -38], [-8, -38.5], [2, -37], [12, -38], [20, -38], [26, -34], [26, -28], [20, -24], [12, -22], [4, -21], [-6, -19.5], [-15, -19.5], [-22, -24], [-24, -30], [-21, -36]],
    neck: [-17, -31], nose: [17, 1], A: [12, 17], duty: [.52, .36], lift: [6.5, 8], ph: [[0, .5, .5, 0], [.12, .62, 0, .5]], fast: [110, 250],
  };
  const legLine = (S, front, root, foot, flex) => {
    const [l1, l2, l3] = S[front ? 'F' : 'H'].len, base = atan2(root[1] - foot[1], root[0] - foot[0]);
    const a = base + (front ? R(3) - R(62) * flex : R(17) + R(14) * flex), top = [foot[0] + cos(a) * l3, foot[1] + sin(a) * l3];
    const m = ik(root, top, l1, l2, front ? -1 : 1), f = mid(top, foot, .8); f[0] += (front ? 1 : 1.2) * S.k;
    return [root, mid(root, m, .55), m, mid(m, top), top, mid(top, f), f, [foot[0] - 1.8 * S.k, foot[1]]];
  };
  const step = (p, duty, A, lift) => {
    p = ((p % 1) + 1) % 1;
    if (p < duty) return [-A + 2 * A * p / duty, 0, 0];
    const t = (p - duty) / (1 - duty); return [A - 2 * A * ease(t), -lift * sin(PI * t) ** 1.2, max(0, sin(PI * min(1, t * 1.1))) ** 1.3];
  };
  // 四條腿的位置：後遠、前遠、後近、前近
  const REST = [[3, 0], [4, 0], [-4, 0], [-3, 0]];
  const legs = (a, S) => {
    const r = a.run, A = lerp(...S.A, r), duty = lerp(...S.duty, r), lift = lerp(...S.lift, r);
    return [0, 1, 2, 3].map((i) => {
      const s = step(a.ph + lerp(S.ph[0][i], S.ph[1][i], r), duty, A, lift), w = a.amp, o = REST[i][0] * S.k * (a.wide || 1);
      let q = [lerp(o, s[0], w), s[1] * w, s[2] * w];
      if (a.tuck) q = [lerp(q[0], i % 2 ? 4 : -5 + 14 * (1 - a.tuck), a.tuck), q[1] - 11 * a.tuck, max(q[2], .9 * a.tuck)];
      if (i === 3 && a.paw > .01) { const u = (a.pawT % 1 + 1) % 1, x = u < .45 ? lerp(12, -12, ease(u / .45)) : lerp(-12, 12, ease((u - .45) / .55)); q = [lerp(q[0], x * S.k - 5, a.paw), q[1] - (u < .45 ? 17 * sin(PI * u / .45) : 1) * S.k * a.paw, max(q[2], a.paw * (u < .45 ? .9 * sin(PI * u / .45) : 0))]; }
      return q;
    });
  };
  const neckTube = (b, p, r0, r1, bow, back) => {
    const d = [p[0] - b[0], p[1] - b[1]], h = hypot(...d) || 1, n = [-d[1] / h, d[0] / h], q = (t, k) => { const m = mid(b, p, t); return [m[0] + n[0] * bow * k, m[1] + n[1] * bow * k]; };
    const m1 = q(.35, 1), m2 = q(.7, .8), l = [mid(back, b, .55), mid(b, m1, .35), m1, m2, p], r = [r0 * .86, r0 * .88, lerp(r0, r1, .45), lerp(r0, r1, .85), r1];
    return tube([back, ...l], [r0 * .45, ...r]);
  };
  const HEAD = {
    deer: { sk: [[-3, -2.5], [2, -5.2], [7, -5.4], [12, -3], [18, -.6], [23, 1], [25, 3.2], [24, 6], [20, 7, 1], [14, 7.6, 1], [8, 9], [2, 9.5], [-3, 7], [-5, 2]], nose: [[22.5, .8], [25, 2.2], [25.6, 4], [24, 5], [22.6, 3.4]], muz: [[17, 3.5], [23, 4.4], [24.6, 5.4], [23, 7, 1], [18, 7.6, 1], [13, 8]], eye: [7.4, -.6, 1.25], e0: [-1, -3.8], el: 15, ew: 3.9, ea: [112, 140] },
    fox: { sk: [[-3, -3.5], [1.5, -5], [5, -4.6], [7.5, -2.4], [11, -1], [15, 0], [17, 1.3], [15.8, 3.2, .6], [11, 4.4, .6], [7, 6], [3, 8], [-1, 8.5], [-4, 6], [-5, 1]], nose: [[15.6, -.2], [17.2, .5], [17.4, 1.7], [16, 2], [15, 1]], muz: [[6, 2.5], [11, 1.7], [15.6, 2.4], [13, 4, .6], [8, 5.8], [4, 7.8], [0, 8.3], [1, 5]], eye: [6, -1.3, .8], e0: [.6, -4.2], el: 9.5, ew: 3.1, ea: [82, 104] },
  };
  const head = (kind, poll, hd, ear, sc, chew) => {
    const H = HEAD[kind], f = (p) => rot([-p[0], p[1] + (p[2] || 0) * chew], -R(hd), poll, sc);
    const er = (a, l, w, o) => { a = R(a + ear); const d = [cos(a), -sin(a)], n = [-d[1], d[0]]; return [[0, -.45], [.35, -1], [.7, -.75], [1, 0], [.7, .7], [.35, .9], [0, .5]].map(([u, v]) => f([o[0] + d[0] * l * u + n[0] * w * v, o[1] + d[1] * l * u + n[1] * w * v])); };
    const e = H.eye;
    return { f, skull: H.sk.map(f), nose: H.nose.map(f), muz: H.muz.map(f), eye: [[1.15, 0], [0, 1], [-1.15, 0], [0, -1]].map(([x, y]) => f([e[0] + x * e[2], e[1] + y * e[2]])), ear: er(H.ea[0], H.el, H.ew, H.e0), earin: er(H.ea[0], H.el * .8, H.ew * .5, [H.e0[0] + .2, H.e0[1]]), far: er(H.ea[1] - 46, H.el * .92, H.ew * .85, [H.e0[0] + 2.5, H.e0[1] - .3]) };
  };
  const PAL = { stag: ['#5b463c', '#4a3831', '#83695a', '#3a2c29'], young: ['#6a5144', '#56423a', '#8d7262', '#40312d'], doe: ['#74594a', '#5f483d', '#9a7f6b', '#463530'], pale: ['#80654f', '#69513f', '#a68b73', '#4d3b33'], fawn: ['#8a6c55', '#735845', '#b1967c', '#544038'] };
  let G = {};
  const paints = () => {
    G = {};
    for (const [k, [b, d, l, dp]] of Object.entries(PAL)) G[k] = { b, d, l, dp, T: grad(0, -98, 0, -52, [0, d], [.3, b], [.78, b], [1, l]), L: grad(0, -90, 0, 0, [0, b], [.45, d], [1, dp]), N: grad(8, -104, -12, -60, [0, d], [.45, b], [1, b]) };
    G.fox = { B: grad(0, -39, 0, -19, [0, '#8d4a31'], [.35, '#b5673f'], [.8, '#c07a50'], [1, '#dcc3ad']), L: grad(0, -34, 0, 0, [0, '#b5673f'], [.4, '#8a4a34'], [.6, '#33201f'], [1, '#241718']) };
    G.hare = grad(0, -21, 0, 0, [0, '#7a6a63'], [.6, '#9a8980'], [1, '#cfc3bb']);
  };
  const FUR = { deer: fur(70, 4.5, [-24, -88, 34, -62], 8), deer2: fur(40, 4, [-14, -91, 34, -84], 4), fox: fur(46, 3, [-18, -36, 20, -26], 6), fox2: fur(24, 3, [-16, -38, 22, -34], 4), hare: fur(40, 2.6, [-9, -16, 13, -6], 12) };
  // 身體起伏、前後傾斜、壓低
  const body = (a, S) => { const P = a.P, c = [6 * S.k, -76 * S.k], y = a.bob + P.drop, an = R(P.pitch); return (p) => { const q = rot([p[0] - c[0], p[1] - c[1]], an, c); return [q[0], q[1] + y]; }; };
  const bodyFur = (a, S, list) => { const c = [6 * S.k, -76 * S.k]; g.save(); g.translate(c[0], c[1] + a.bob + a.P.drop); g.rotate(R(a.P.pitch)); g.translate(-c[0], -c[1]); list.forEach((l) => strokeFur(...l)); g.restore(); };

  const drawDeer = (a) => {
    const S = DEER, C = G[a.pal], P = a.P, B = body(a, S), L = legs(a, S), leg = (j, fr, far) => { const Q = S[fr ? 'F' : 'H'], [x, y, fl] = L[j]; return [legLine(S, fr, B([Q.root[0] + (far ? 5 : 0), Q.root[1]]), [Q.foot + (far ? 6 : 0) + x, y - (far ? 2 : 0)], fl), Q.rad]; };
    [0, 1].forEach((j) => { const [l, r] = leg(j, j === 1, true); blob(tube(l, r.map((q) => q * .92)), C.dp); });
    const nb = B(S.neck), na = R(P.na + P.pitch * .5), p = [nb[0] - cos(na) * P.nl * a.nk, nb[1] - sin(na) * P.nl * a.nk], H = head('deer', p, P.hd, P.ear + a.flick, a.hs, P.chew);
    blob(H.far, C.dp);
    if (a.antler) for (const [off, col] of [[2.6, C.dp], [0, '#9b8672']]) {
      const f = (x, y) => H.f([-1 + (x + 1) * a.antler + off, -5 + (y + 5) * a.antler]);
      blob(tube([f(-.5, -4.5), f(-3, -15), f(-11, -25), f(-15, -37), f(-9, -48)], [1.9, 1.7, 1.5, 1.2, .3]), col);
      const ti = [[-1.2, -7, 5, -10, 11, -17], [-3.5, -16, 3, -20, 7, -28], [-11, -26, -5, -31, -3, -39], [-14.6, -38, -19, -43, -19, -51]];
      ti.slice(0, a.antler < .9 ? 3 : 4).forEach((t) => blob(tube([f(t[0], t[1]), f(t[2], t[3]), f(t[4], t[5])], [1.4, 1, .2]), col));
    }
    blob(S.torso.map(B), C.T);
    blob([[40, -91], [45, -85], [46, -78], [42, -69], [38, -66], [39, -76], [37, -86]].map(B), '#cbb7a0', .8);
    const q = B([43, -88]), tw = R(-a.wag - P.tail); blob(tube([q, rot([3, 5], tw, q), rot([3.5, 11], tw * 1.3, q)], [2.2, 2.8, .5]), P.tail > 40 ? '#e9dfd2' : C.l);
    [2, 3].forEach((j) => { const [l, r] = leg(j, j === 3, false); blob(tube(l, r), C.L); blob(tube([mid(l[6], l[7], .45), l[7]], [2.2, 2.6]), '#241b1b'); });
    blob(neckTube(nb, p, a.antler ? 17 : 15, a.antler ? 8.2 : 6.6, lerp(-6, 5, clamp((P.na + 30) / 90, 0, 1)), B([-2, -76])), C.N);
    bodyFur(a, S, [[FUR.deer, C.l, .32], [FUR.deer2, C.dp, .4]]);
    blob(H.skull, C.b); blob(H.muz, C.l, .75); blob(H.nose, '#1d1618'); blob(H.eye, '#120d0f'); blob(H.ear, C.d); blob(H.earin, '#b39c8b', .7);
  };
  const drawFox = (a) => {
    const S = FOX, P = a.P, B = body(a, S), L = legs(a, S), leg = (j, fr, far) => { const Q = S[fr ? 'F' : 'H'], [x, y, fl] = L[j]; return [legLine(S, fr, B([Q.root[0] + (far ? 2 : 0), Q.root[1]]), [Q.foot + (far ? 2 : 0) + x, y - (far ? 1 : 0)], fl), Q.rad]; };
    [0, 1].forEach((j) => { const [l, r] = leg(j, j === 1, true); blob(tube(l, r.map((q) => q * .92)), '#3a2424'); });
    // 尾巴一節一節跟著擺
    const t = [B([25, -33])]; let an = R(18 - P.tail); for (let i = 0; i < 4; i++) { an += R(-P.tail * .12 + sin(a.tw - i * .8) * (3 + a.amp * 5 + P.wag)); const q = t[i], l = [9.5, 10.5, 11, 11][i]; t.push([q[0] + cos(an) * l, q[1] + sin(an) * l]); }
    blob(tube(t, [2, 4, 5.9, 5.6, .6]), '#a85c38'); blob(tube([mid(t[3], t[4], .15), mid(t[3], t[4], .55), t[4]], [5.2, 3.7, .5]), '#e9ddd0');
    blob(S.torso.map(B), G.fox.B);
    [2, 3].forEach((j) => { const [l, r] = leg(j, j === 3, false); blob(tube(l, r), G.fox.L); });
    const nb = B(S.neck), na = R(P.na + P.pitch * .5), p = [nb[0] - cos(na) * P.nl, nb[1] - sin(na) * P.nl], H = head('fox', p, P.hd, P.ear + a.flick, 1.02, P.chew);
    blob(H.far, '#2c1d1e'); blob(neckTube(nb, p, 7.6, 5.6, -1.5, B([-6, -29])), '#b0653f');
    bodyFur(a, S, [[FUR.fox, '#e0a077', .4], [FUR.fox2, '#6d3725', .45]]);
    blob(H.skull, '#b86a41'); blob(H.muz, '#ede2d6');
    if (a.prey) { const q = H.f([15, 5]); blob([[q[0] - 3.5, q[1]], [q[0], q[1] - 2], [q[0] + 3.5, q[1]], [q[0] + 1, q[1] + 2.4], [q[0] - 2, q[1] + 2.2]], '#6b625f'); }
    blob(H.nose, '#150f11'); blob(H.eye, '#150f11'); blob(H.ear, '#7a4230'); blob(H.earin, '#2c1d1e');
  };
  const drawHare = (a) => {
    const P = a.P, st = a.air, dn = P.dn, up = P.up, br = .35 * sin(W.t * 4 + a.seed), q = (x, y) => [x * (1 + .16 * st), y * (1 - .1 * st) - br * max(0, -y) / 20];
    const hx = -15 - 3 * dn + 3 * up - 4 * st, hy = -20 + 11 * dn - 6 * up + 3 * st, box = a.box, hit = (o) => sin(W.t * 17 + o) * box;
    blob([[15, -10], [19, -11], [20, -7], [17, -4], [14, -5]].map((p) => q(...p)), '#d9d2d0');
    const fr = (o, r, c) => blob(tube(box > .3 ? [q(-9, -11), [-17 - 3 * hit(o), -13 - 3 * hit(o + 1)], [-23 - 5 * hit(o), -15 + 5 * hit(o + 1.6)]] : [q(-9 + up, -8), [lerp(-11 + up, -18, st), lerp(-3, -7, st)], [lerp(-15 + up, -25, st), lerp(0, -4, st)]], r), c);
    fr(2, [2.4, 1.6, 1.4], '#5d5150');
    blob([q(-12 + 2 * up, -19 - 3 * up + 7 * dn), q(-3, -19 - 1.5 * up + 3 * dn), q(7, -20), q(15, -15), q(17.5, -8), q(15, -1.5 - 4 * st), q(5, -.3 - 5 * st), q(-6, -2 - 4 * st), q(-14 + 2 * up, -7 - 2 * up + 2 * dn), q(-16 + 2 * up, -13 - 3 * up + 5 * dn)], G.hare);
    blob([[3, -12], [9, -13.5], [14, -9], [13.5, -3], [8, -.6], [2, -3], [1, -8]].map((p) => q(...p)), '#8a7a72');
    blob(tube([[lerp(12, 15, st), lerp(-1.4, -7, st)], [lerp(5, 21, st), lerp(-.9, -4, st)], [lerp(-3, 28, st), lerp(-.7, -1, st)]], [1.8, 1.6, 1]), '#75665f');
    fr(0, [2.8, 1.8, 1.4], '#8a7a72'); strokeFur(FUR.hare, '#cbbcb3', .45);
    const er = (o, an, l, w, c, al) => { an = R(an); const d = [cos(an), -sin(an)], n = [-d[1], d[0]]; blob([[0, -.4], [.4, -1], [.75, -.85], [1, 0], [.75, .8], [.4, .95], [0, .4]].map(([u, v]) => [o[0] + d[0] * l * u + n[0] * w * v, o[1] + d[1] * l * u + n[1] * w * v]), c, al); };
    const e = P.ear + 30 * st + 20 * dn;
    er([hx + 3, hy - 4], 66 - e + a.flick, 17, 2.4, '#564a49');
    blob([[hx + 5, hy - 3], [hx + 1, hy - 5.4], [hx - 4, hy - 4.4], [hx - 8, hy - 1], [hx - 9.5, hy + 1.6], [hx - 7.5, hy + 4 + P.chew * .5], [hx - 2, hy + 5.2], [hx + 4, hy + 4]], '#93827a');
    blob([[hx - 9, hy + 1.8], [hx - 5, hy + 1.6], [hx - 1, hy + 3], [hx - 2, hy + 5], [hx - 7, hy + 4 + P.chew * .5]], '#c9bcb4', .75);
    er([hx + 4, hy - 3.4], 54 - e, 18, 2.7, '#8a7971'); er([hx + 4.2, hy - 3.6], 54 - e, 15.5, 1.4, '#c7a99f', .6);
    blob([[hx - 2.6, hy - 1.4], [hx - 3.7, hy - .3], [hx - 4.8, hy - 1.4], [hx - 3.7, hy - 2.5]], '#140f10');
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
  const BASE = { deer: { na: 62, nl: 56, hd: 25, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0 }, fox: { na: 36, nl: 17.5, hd: 12, ear: 0, chew: 0, pitch: 0, drop: 0, tail: 0, wag: 0 }, hare: { dn: 0, up: 0, ear: 0, chew: 0 } };
  const make = (sp, o) => { const a = Object.assign({ sp, x: 0, y: 520, z: 0, rot: 0, size: 1, dir: chance(.5) ? 1 : -1, v: 0, tv: 0, ph: rnd(), run: 0, amp: 0, bob: 0, air: 0, box: 0, paw: 0, pawTo: 0, pawT: 0, wag: 0, flick: 0, tw: rnd(9), seed: rnd(99), busy: 0, hunger: rnd(.3, .9), T: { ...BASE[sp] }, P: { ...BASE[sp] }, slow: 4, nk: 1, hs: 1.02, nextFlick: rnd(4), nextWag: rnd(6), puff: rnd(4) }, o); a.f = a.dir; a.k = depth(a.y) * a.size; return a; };
  const relax = (a, o = {}) => { Object.assign(a.T, BASE[a.sp], a.sp === 'deer' ? { na: rnd(52, 70), hd: rnd(18, 32), ear: rnd(-10, 14) } : {}, o); a.slow = 4; };
  const S_ = (a) => (a.sp === 'deer' ? DEER : FOX);
  const noseAt = (a) => {
    if (a.sp === 'hare') return [a.x + a.dir * 24 * a.k, a.y - 20 * a.k];
    const S = S_(a), P = a.P, nb = body(a, S)(S.neck), n = R(P.na + P.pitch * .5), p = [nb[0] - cos(n) * P.nl * a.nk, nb[1] - sin(n) * P.nl * a.nk], q = rot([-S.nose[0], S.nose[1]], -R(P.hd), p, a.hs); return [a.x - q[0] * a.k * a.dir, a.y + q[1] * a.k];
  };
  // 讓鼻子碰到世界裡的某一點（吃草、互相聞、理毛都用這個）
  const aim = (a, px, py, hd) => {
    const S = S_(a), l = [-(px - a.x) / (a.k * a.dir), (py - a.y) / a.k], v = rot([-S.nose[0], S.nose[1]], -R(hd), [0, 0], a.hs), p = [l[0] - v[0], l[1] - v[1]], dx = S.neck[0] - p[0], dy = S.neck[1] + a.T.drop - p[1];
    a.T.hd = hd; a.T.na = clamp(atan2(dy, dx) * 180 / PI, -78, 82); a.T.nl = clamp(hypot(dx, dy) / a.nk, BASE[a.sp].nl * .82, BASE[a.sp].nl * 1.22);
  };
  const go = (a, x, y, sp, face) => { a.goal = { ...spot(a, x, y), sp, face }; a.lie = 0; };
  const halt = (a) => { a.goal = null; a.tv = 0; };
  function* wait(s) { const e = W.t + s; while (W.t < e) yield; }
  function* until(f, s = 12) { const e = W.t + s; while (!f() && W.t < e) yield; return !!f(); }
  const there = (...l) => () => l.every((a) => !a.goal && abs(a.v) < 3);

  /* ---------- 移動和姿勢 ---------- */
  const move = (a, dt) => {
    let tv = a.tv, ux = 1, uy = 0; const G_ = a.goal;
    if (G_) {
      const dx = G_.x - a.x, dy = G_.y - a.y, D = hypot(dx, dy * 1.3);
      if (D < 2.5) { a.goal = null; tv = 0; if (G_.face) a.dir = G_.face; } else { if (abs(dx) > 3) a.dir = sign(dx); tv = min(G_.sp, D * 2 + 5); ux = abs(dx) / D; uy = dy / D; }
    }
    a.f += clamp(a.dir - a.f, -a.turn * dt, a.turn * dt);
    if (a.f * a.dir < .5) tv *= .15;
    const acc = (abs(tv) > 60 || abs(a.v) > 60 ? 260 : 60) * dt; a.v += clamp(tv - a.v, -acc, acc);
    if (a.sp === 'hare') hop(a, dt, ux, uy);
    else {
      a.x += a.dir * a.v * ux * dt; a.y = clamp(a.y + abs(a.v) * uy * dt, TOP - 2, BOT + 2);
      const S = S_(a), s = abs(a.v) / a.k; a.run += (ease((s - S.fast[0]) / (S.fast[1] - S.fast[0])) - a.run) * min(1, dt * 5); a.amp += (ease(s / 14) - a.amp) * min(1, dt * 9);
      const p0 = a.ph; a.ph += a.v / a.k * lerp(...S.duty, a.run) / (2 * lerp(...S.A, a.run)) * dt;
      if (a.amp > .5 && !a.z && Math.floor(p0 * 4) !== Math.floor(a.ph * 4)) { W.tracks.push({ x: a.x + rnd(-18, 18) * a.k, y: a.y + rnd(-1.5, 1.5), r: (a.sp === 'deer' ? 2.6 : 2) * a.k, l: 1 }); if (a.run > .4) spray(a.x + a.dir * -20 * a.k, a.y, 2, 22); }
      a.bob = lerp(.5 * sin(W.t * 1.5 + a.seed), lerp(-.9 * cos(4 * PI * a.ph), 4 - 9 * abs(sin(PI * a.ph + .6)), a.run), a.amp) * S.k * (S === FOX ? 1.3 : 1);
    }
    a.x = clamp(a.x, W.x0 - 110, W.x1 + 110); a.k = depth(a.y) * a.size;
  };
  // 野兔用跳的：蹲、蹬出去、落地，速度快時一步接一步
  const hop = (a, dt, ux, uy) => {
    const want = abs(a.v) > 4 && a.f * a.dir > 0;
    if (a.jump === undefined && want && W.t > (a.nextHop || 0)) { a.jump = 0; a.jv = max(26, abs(a.v)); }
    if (a.jump !== undefined) {
      const T = a.jv > 80 ? .27 : .36; a.jump += dt / T; const u = min(1, a.jump); a.x += a.dir * a.jv * 1.25 * ux * dt; a.y = clamp(a.y + a.jv * 1.25 * uy * dt, TOP, BOT);
      a.z = 4 * u * (1 - u) * (a.jv > 80 ? 9 : 5) * a.k * 2; a.air = sin(PI * u) ** .7; a.rot = 14 * cos(PI * u);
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
      const o = [[a.hunger * 1.5 + .35 + rnd(.5), graze], [.35 + rnd(.4), look], [a.hunger * .7 + .3 + rnd(1.1), browse], [(a.mum && far(a, a.mum) > 120 ? 1.6 : .25) + rnd(.5), follow]]; a.hunger = min(1, a.hunger + .12);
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
  const stop = (s) => { W.scenes = W.scenes.filter((q) => q !== s); for (const a of s.who) if (a.scene === s.name) { a.scene = null; a.z = a.rot = a.tuck = a.box = 0; a.wide = 1; a.clip = 0; a.T.chew = 0; a.turn = a.sp === 'deer' ? 3.4 : 6; if (!a.fear) { halt(a); relax(a); } } };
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
    const deer = [['大公鹿', { pal: 'stag', antler: 1, size: 1.1, power: 1 }], ['年輕公鹿', { pal: 'young', antler: .78, size: 1, power: .75 }], ['母鹿', { pal: 'doe', size: .95 }]]; if (n > 800) deer.push(['淺色母鹿', { pal: 'pale', size: .92 }]);
    if (n > 1500) deer.push(['另一隻母鹿', { pal: 'doe', size: .9 }]);
    for (const [id, o] of deer) W.all.push(make('deer', { id, x: X(), y: Y(), turn: 3.4, ...o })); const mum = W.all[2]; W.all.push(make('deer', { id: '小鹿', pal: 'fawn', size: .6, nk: .84, hs: 1.22, mum, x: mum.x + 40, y: mum.y + 3, turn: 4 }));
    for (let i = 0; i < (n > 800 ? 2 : 1); i++) W.all.push(make('fox', { id: '狐狸' + (i + 1), x: X(), y: Y(), size: 1.15, turn: 6 })); for (let i = 0; i < (n > 800 ? 3 : 2); i++) W.all.push(make('hare', { id: '野兔' + (i + 1), x: X(), y: Y(), size: 1.05, turn: 8 }));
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
    const w = a.sp === 'deer' ? 46 : a.sp === 'fox' ? 30 : 20; shadow(a.x, a.y, w * a.k * (1 - min(.4, a.z / 90)), 1 - min(.5, a.z / 80));
    g.save(); g.translate(a.x, a.y); if (a.clip) { g.beginPath(); g.rect(-200, -300, 400, 300); g.clip(); } g.translate(0, -a.z);
    let f = sin(a.f * PI / 2); if (abs(f) < .22) f = .22 * (sign(f) || a.dir); g.scale(-f * a.k, a.k); if (a.rot) { const p = a.sp === 'hare' ? 9 : a.rot > 0 && !a.tuck ? 18 : a.clip ? -14 : 2; g.translate(p, 0); g.rotate(R(a.rot)); g.translate(-p, 0); }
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
    paints(); const k = [W.x1 - W.x0 > 800, W.x1 - W.x0 > 1500].join(); if (k !== small) { small = k; populate(); for (let i = 0; i < 90; i++) update(1 / 30); }
  };
  // 減少動態：只畫一張靜止的畫面；看不到時也不耗電
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); let on = true, last = 0, raf = 0, hold = false;
  const frame = (t) => { raf = 0; const dt = min(.05, (t - last) / 1000 || .016); last = t; update(dt); draw(); tick(); };
  const tick = () => { if (!raf && on && !hold && !document.hidden && !calm.matches) raf = requestAnimationFrame(frame); };
  const refresh = () => { fit(); draw(); tick(); };
  new ResizeObserver(refresh).observe(cv); new IntersectionObserver(([e]) => { on = e.isIntersecting; tick(); }).observe(cv); document.addEventListener('visibilitychange', tick); calm.addEventListener('change', refresh); refresh();
  // 測試用：暫停、快轉、指定互動
  window.PCKidAnimals = { W, TRY, hold: (v) => { hold = v; tick(); }, skip: (s, fps = 60, show = true) => { for (let i = 0; i < Math.round(s * fps); i++) update(1 / fps); if (show) draw(); }, populate, draw };
})();
