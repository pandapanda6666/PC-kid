// 四季的風景：同一張 scene.svg 換顏色，做成春、夏、秋三張疊在冬天上面，用透明度慢慢換
(() => {
  const base = document.getElementById('winter'), flakes = document.getElementById('snow');
  if (!base) return;
  const KEYS = ['#5f6f9f', '#c79aa6', '#f3c3a0', '#e9dfe9', '#a9a7c9', '#b59fb9', '#d5dcee', '#7f8db8', '#7583ac', '#4c5c8b', '#62709c', '#4a5c8a', '#2c3f69', '#7f95bd', '#b9c9df'];
  const LOOK = {
    spring: { c: ['#6278a4', '#cfa3a8', '#f6cba6', '#e6e2ea', '#9da9bd', '#a5a9b8', '#cfd9e2', '#7c9a9c', '#6f9089', '#4b6a78', '#5c7f80', '#46706c', '#2a5350', '#6f9a78', '#8fb584'], g: ['#7fae74', '#98c07c', '#8ab56c'], box: '#d98aa0' },
    summer: { c: ['#5f7aa6', '#d9a99a', '#f8cf98', '#b7b8c9', '#8f9bb8', '#9fa3b4', '#8fa9a6', '#668c86', '#5f8579', '#3f6468', '#52776f', '#3b6a5c', '#214b42', '#56875f', '#73a166'], g: ['#5f9457', '#78a85c', '#6b9c50'], box: '#c8574f' },
    autumn: { c: ['#6a6a96', '#d08f86', '#f2b27c', '#c3b9c4', '#a39fb5', '#b39ba8', '#b9a79f', '#93837f', '#8a7670', '#5f5a70', '#77686f', '#8a6a4c', '#3d4a52', '#a08a5c', '#b99a62'], g: ['#a98f58', '#c2a368', '#b39257'], box: '#8a6a3c' },
  };
  const layers = {}, snowy = base.alt; let text, now = 0;
  const make = async (name) => {
    layers[name] = null; text ||= fetch('scene.svg').then((r) => (r.ok ? r.text() : Promise.reject())); const L = LOOK[name];
    try {
      let s = await text;
      s = s.replace(/(<linearGradient id="sn"[^>]*>).*?(<\/linearGradient>)/, (_, a, b) => a + L.g.map((c, i) => `<stop offset="${[0, .4, 1][i]}" stop-color="${c}"/>`).join('') + b);
      s = s.replace(/(<path d="M-54-10[^>]*fill=")#f4f8fc/, `$1${L.box}`).replace('#f4f8fc', '#8c5a4a').replace('#a9bcd6', '#6d453d').replace('#f2f6fb', '#574452').replace('fill="#fff" opacity=".55"', 'fill="#ead7a8" opacity=".6"');
      s = s.replace('M0 548Q240 526 480 545T960 544T1440 546T1920 538V560', 'M0 559Q240 553 480 558T960 557T1440 559T1920 555V560'); // 草地往下延伸，動物才不會站到外面
      KEYS.forEach((k, i) => { s = s.replaceAll(k, L.c[i]); });
      const img = new Image(); img.className = 'scene'; img.alt = ''; img.style.opacity = 0; img.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); await img.decode(); const before = ['spring', 'summer', 'autumn'].slice(0, ['spring', 'summer', 'autumn'].indexOf(name)).map((q) => layers[q]).filter(Boolean).pop() || base; before.after(img); layers[name] = img; window.PCKID_SEASON(now);
    } catch { delete layers[name]; text = null; }
  };
  // x：0 冬、1 春、2 夏、3 秋、4 又回到冬
  window.PCKID_SEASON = (x) => {
    now = x; const alt = x > .5 && x < 3.5 ? '傍晚的山和松林，一間小屋亮著燈，草地上有馴鹿、狐狸和野兔' : snowy; if (base.alt !== alt) base.alt = alt;
    const o = { spring: x < 1 ? x : x < 2.99 ? 1 : 0, summer: x < 1 ? 0 : x < 2 ? x - 1 : x < 2.99 ? 1 : 0, autumn: x < 2 ? 0 : x < 3 ? x - 2 : 4 - x };
    for (const k in o) { if (!(k in layers) && o[k] > 0) make(k); if (layers[k]) layers[k].style.opacity = o[k]; }
    if (flakes) flakes.style.opacity = x < 1 ? 1 - Math.min(1, x * 1.6) : Math.max(0, x * 2 - 7);
  };
})();
