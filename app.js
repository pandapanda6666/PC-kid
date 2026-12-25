'use strict';
const LOGIN_HUB = 'https://pandapandaai.vercel.app/login-hub/';
const SERVER_URL_FILES = [
  'https://pandapandaai.vercel.app/login-hub/server_url.txt',
  'https://pandapanda6666.github.io/login-hub/server_url.txt'
];
const TOKEN_KEY = 'panda_session_token';
const NONCE_KEY = 'pckid_login_nonce';
const STATE_NAMES = { yes: '有空', maybe: '可能' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const $ = (id) => document.getElementById(id);
let server = '';
let state = null;
let picks = {};
let dirty = false;

function el(tag, props, ...children) {
  const n = Object.assign(document.createElement(tag), props || {});
  n.append(...children);
  return n;
}
function say(text, bad) {
  $('message').textContent = text || '';
  $('message').classList.toggle('bad', !!bad);
  $('message').hidden = !text;
}
function ask(text, yes) {
  return new Promise((done) => {
    const d = $('ask');
    $('askText').textContent = text; $('askYes').textContent = yes;
    d.returnValue = '';
    $('askYes').onclick = () => d.close('yes');
    $('askNo').onclick = () => d.close();
    d.onclose = () => done(d.returnValue === 'yes');
    d.showModal();
  });
}
function confetti(from) {
  if (CALM) return;
  const r = from.getBoundingClientRect();
  for (let i = 0; i < 36; i++) {
    const p = el('i', { className: 'confetti' });
    p.style.left = `${r.left + r.width / 2}px`; p.style.top = `${r.top}px`;
    p.style.background = ['#ffd35c', '#d8574a', '#2f9e73', '#5aa9d6'][i % 4];
    document.body.append(p);
    const x = (Math.random() - 0.5) * 420, up = 120 + Math.random() * 240;
    p.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x * 0.7}px,${-up}px) rotate(300deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x}px,140px) rotate(800deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 700, easing: 'ease-out' }).onfinish = () => p.remove();
  }
}
function snow() {
  if (CALM) return;
  for (let i = 0; i < 36; i++) {
    const f = el('i'), size = 3 + Math.random() * 5, t = 7 + Math.random() * 9;
    f.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${t}s;animation-delay:-${Math.random() * t}s`;
    $('snow').append(f);
  }
}
function when(iso) { return new Date(iso).toLocaleString('zh-TW', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function parse(d) { return new Date(d + 'T00:00:00Z'); }
function niceDate(d) { const x = parse(d); return `${x.getUTCMonth() + 1} 月 ${x.getUTCDate()} 日（${WEEK[x.getUTCDay()]}）`; }
function hh(h) { return `${String(h).padStart(2, '0')}:00`; }
function niceOption(o) { return `${niceDate(o.date)}${hh(o.from)}–${hh(o.to)}`; }

// 登入頁會把 token 放在網址帶回來：只接受這台裝置自己發起的登入，並立刻從網址清掉
function takeLoginResult() {
  const url = new URL(location.href);
  const token = url.searchParams.get('token');
  const nonce = url.searchParams.get('s');
  if (token && nonce && nonce === localStorage.getItem(NONCE_KEY)) localStorage.setItem(TOKEN_KEY, token);
  if (token) localStorage.removeItem(NONCE_KEY);
  if (url.search) history.replaceState(null, '', url.pathname);
}
// 用 redirect 不用 from：官網的 custom_ui.js 會把網址裡的 from 刪掉
function goLogin() {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(NONCE_KEY, nonce);
  location.href = `${LOGIN_HUB}?require=1&redirect=${encodeURIComponent(`${location.origin}${location.pathname}?s=${nonce}`)}`;
}

async function findServer() {
  if (LOCAL) return 'http://127.0.0.1:48990';
  for (const file of SERVER_URL_FILES) {
    try {
      const r = await fetch(`${file}?t=${Date.now()}`);
      if (!r.ok) continue;
      const u = new URL(atob((await r.text()).trim().split('').reverse().join('')));
      if (u.protocol === 'https:') return u.origin;
    } catch (e) { /* 換下一個來源 */ }
  }
  throw new Error('找不到伺服器，可能還沒開機，請稍後再試。');
}
async function api(path, body) {
  let r, data;
  try {
    r = await fetch(`${server}/api/pckid/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ 'X-Session-Token': localStorage.getItem(TOKEN_KEY) || '', 'ngrok-skip-browser-warning': '1' },
        body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    data = await r.json();
  } catch (e) { throw new Error('連不上伺服器，請稍後再試。'); }
  if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); showGate(); }
  if (!r.ok || !data.success) throw new Error(data.msg || '操作失敗，請再試一次。');
  return data;
}

function showGate() {
  state = null;
  $('app').hidden = true; $('account').hidden = true; $('gate').hidden = false; $('login').hidden = false;
}

// 把起訖日期每 7 天切成一塊，畫成「小時 × 日期」的表格
function buildGrid(box, cell, head) {
  const { start, end, from, to } = state.settings;
  const dates = [];
  for (let t = +parse(start); t <= +parse(end); t += 864e5) dates.push(new Date(t).toISOString().slice(0, 10));
  box.replaceChildren();
  for (let i = 0; i < dates.length; i += 7) {
    const week = dates.slice(i, i + 7), grid = el('div', { className: 'grid' }, el('span'));
    grid.style.gridTemplateColumns = `var(--hours) repeat(${week.length}, minmax(0, 1fr))`;
    if (week.length < 7) grid.style.maxWidth = `calc(var(--hours) + (100% - var(--hours)) * ${week.length} / 7)`;
    for (const d of week) grid.append(head(d));
    for (let h = from; h < to; h++) {
      grid.append(el('span', { className: 'hour', textContent: hh(h) }));
      for (const d of week) grid.append(cell(d, h));
    }
    grid.append(el('span', { className: 'hour end', textContent: hh(to) }), el('span', { className: 'grid-foot' }));
    box.append(grid);
  }
}
function headText(d) {
  const x = parse(d);
  return [el('small', { textContent: WEEK[x.getUTCDay()] }), el('b', { textContent: `${x.getUTCMonth() + 1}/${x.getUTCDate()}` })];
}
// 同一天連續而且狀態一樣的小時，合併成一段
function ranges(source) {
  const out = [];
  const keys = Object.keys(source).map((k) => k.split('|')).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
  for (const [date, h] of keys) {
    const hour = +h, s = source[`${date}|${h}`], last = out[out.length - 1];
    if (last && last.date === date && last.to === hour && last.state === s) last.to++;
    else out.push({ date, from: hour, to: hour + 1, state: s });
  }
  return out;
}
function rangeList(source) {
  const days = new Map();
  for (const r of ranges(source)) { if (!days.has(r.date)) days.set(r.date, []); days.get(r.date).push(r); }
  return [...days].map(([d, list]) => el('div', { className: 'detail-day' }, el('b', { textContent: niceDate(d) }),
    ...list.map((r) => el('span', { className: `key ${r.state}`, textContent: `${hh(r.from)}–${hh(r.to)}${r.state === 'maybe' ? ' 可能' : ''}` }))));
}

let brush = 'yes', drag = null, mouseHandled = false;
function paintCell(b) {
  const [d, h] = b.dataset.key.split('|'), s = picks[b.dataset.key];
  b.className = `cell ${s || ''}`;
  b.setAttribute('aria-label', `${niceDate(d)}${hh(+h)}到${hh(+h + 1)}：${STATE_NAMES[s] || '沒選'}`);
}
function setCell(b, value) {
  if ((picks[b.dataset.key] || '') === value) return;
  if (value) picks[b.dataset.key] = value; else delete picks[b.dataset.key];
  paintCell(b); markDirty(); renderSummary();
}
function nextValue(b) { return picks[b.dataset.key] === brush ? '' : brush; }
function renderSummary() {
  const list = rangeList(picks);
  $('summary').replaceChildren(...(list.length ? [el('h3', { textContent: '你選的時間' }), ...list] : []));
}
function renderCalendar() {
  buildGrid($('calendar'), (d, h) => {
    const b = el('button', { type: 'button', disabled: !state.open });
    b.dataset.key = `${d}|${h}`;
    paintCell(b);
    return b;
  }, (d) => {
    const b = el('button', { type: 'button', className: 'day-head', disabled: !state.open, ariaLabel: `${niceDate(d)}整天`, onclick: () => {
      const cells = [...$('calendar').querySelectorAll(`[data-key^="${d}"]`)];
      const value = cells.every((c) => (picks[c.dataset.key] || '') === brush) ? '' : brush;
      cells.forEach((c) => setCell(c, value));
    } }, ...headText(d));
    return b;
  });
  renderSummary();
}
$('calendar').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.cell');
  if (!b || b.disabled || e.pointerType !== 'mouse' || e.button) return;
  mouseHandled = true; drag = { key: b.dataset.key, value: nextValue(b), before: { ...picks } }; setCell(b, drag.value);
});
$('calendar').addEventListener('pointerover', (e) => {
  const b = e.target.closest('.cell');
  if (!b || !drag) return;
  // 起點到目前格子之間整塊選取；拖得快也不會漏格，往回拖會還原
  const [d1, h1] = drag.key.split('|'), [d2, h2] = b.dataset.key.split('|');
  const [da, db] = [d1, d2].sort(), ha = Math.min(h1, h2), hb = Math.max(h1, h2);
  for (const c of $('calendar').querySelectorAll('.cell')) {
    const [d, h] = c.dataset.key.split('|');
    setCell(c, d >= da && d <= db && +h >= ha && +h <= hb ? drag.value : drag.before[c.dataset.key] || '');
  }
});
addEventListener('pointerup', () => { drag = null; setTimeout(() => { mouseHandled = false; }); });
$('calendar').addEventListener('click', (e) => {
  const b = e.target.closest('.cell');
  if (b && !mouseHandled) setCell(b, nextValue(b));
});
document.querySelectorAll('.brush').forEach((b) => {
  b.onclick = () => {
    brush = b.dataset.brush;
    document.querySelectorAll('.brush').forEach((x) => x.setAttribute('aria-pressed', x === b));
  };
});
function markDirty() { dirty = true; $('saveState').textContent = '還沒儲存'; }
function inRange(k) {
  const { start, end, from, to } = state.settings, [d, h] = k.split('|');
  return d >= start && d <= end && +h >= from && +h < to;
}

function loadMine() {
  picks = Object.fromEntries(Object.entries(state.mine.picks).filter(([k]) => inRange(k)));
  $('note').value = state.mine.note;
  dirty = false;
  $('withdraw').hidden = !(state.mine.updatedAt && state.open);
  $('saveState').textContent = state.mine.updatedAt ? '已儲存' : '';
}

function renderResults() {
  const { people, options } = state.results;
  $('people').textContent = people ? `已經有 ${people} 個人填寫。` : '還沒有人填寫，來當第一個吧！';
  const list = $('ranking');
  list.replaceChildren();
  $('heatCard').hidden = !options.length;
  if (options.length) renderHeat();
  for (const o of options.slice(0, 5)) {
    const y = el('span', { className: 'y' }), m = el('span', { className: 'm' });
    y.style.width = `${o.yes / people * 100}%`; m.style.width = `${o.maybe / people * 100}%`;
    const li = el('li', null,
      el('div', { className: 'rank-head' }, el('b', { textContent: niceOption(o) }), el('span', { textContent: `${o.yes} 人有空${o.maybe ? `，${o.maybe} 人可能` : ''}` })),
      el('div', { className: 'bar' }, y, m));
    if (state.me.admin) {
      const names = [];
      if (o.yesNames.length) names.push(`有空：${o.yesNames.join('、')}`);
      if (o.maybeNames.length) names.push(`可能：${o.maybeNames.join('、')}`);
      li.append(el('p', { className: 'names-list', textContent: names.join('　') }));
      const f = state.settings.final;
      if (!f || f.date !== o.date || f.from !== o.from || f.to !== o.to) {
        li.append(el('button', { type: 'button', textContent: '決定這個時間', onclick: () => decide(o) }));
      }
    }
    list.append(li);
  }
}

function renderHeat() {
  const { people, heat } = state.results;
  buildGrid($('heat'), (d, h) => {
    const [y, m] = heat[`${d}|${h}`] || [0, 0];
    const c = el('span', { className: 'cell heat', textContent: y || (m ? `(${m})` : ''), title: `${niceDate(d)}${hh(h)}–${hh(h + 1)}：${y} 人有空，${m} 人可能` });
    if (y) { const p = Math.round(20 + 80 * y / people); c.style.background = `color-mix(in srgb, var(--yes) ${p}%, #fff)`; if (p > 60) c.style.color = '#fff'; }
    return c;
  }, (d) => el('span', { className: 'day-head' }, ...headText(d)));
}
function hourOptions(select, min, max, value) {
  select.replaceChildren();
  for (let h = min; h <= max; h++) select.append(el('option', { value: h, textContent: hh(h) }));
  select.value = value;
}
function decide(o) {
  const f = $('decideForm').elements;
  $('decideDate').textContent = `${niceDate(o.date)}，${o.yes} 人有空。可以縮短成實際聚會的時間。`;
  hourOptions(f.from, o.from, o.to - 1, o.from);
  hourOptions(f.to, o.from + 1, o.to, o.to);
  $('decideForm').onsubmit = async (e) => {
    e.preventDefault();
    $('decide').close();
    if (await act(() => api('final', { date: o.date, from: +f.from.value, to: +f.to.value }))) { $('final').scrollIntoView({ block: 'center' }); confetti($('final')); }
  };
  $('decide').showModal();
}

function renderAdmin() {
  const s = state.settings, form = $('settings');
  $('admin').hidden = !state.me.admin;
  if (!state.me.admin) return;
  for (const k of ['title', 'start', 'end', 'deadline']) form.elements[k].value = s[k];
  hourOptions(form.elements.from, 0, 23, s.from); hourOptions(form.elements.to, 1, 24, s.to);
  $('responses').replaceChildren(...state.results.responses.map((r) => el('li', null,
    el('span', null, el('b', { textContent: r.nickname }), el('small', { textContent: `${when(r.updatedAt)}更新` })),
    el('button', { type: 'button', textContent: '查看', ariaLabel: `查看 ${r.nickname} 的回覆`, onclick: () => showDetail(r) }))));
  if (!state.results.responses.length) $('responses').append(el('li', { textContent: '還沒有人填寫。' }));
  $('adminManage').hidden = !state.me.serverAdmin;
  if (!state.me.serverAdmin) return;
  $('admins').replaceChildren(...state.admins.map((a) => el('li', null,
    el('span', { textContent: `${a.nickname}（${a.username}），由 ${a.addedBy} 指派` }),
    el('button', { type: 'button', textContent: '移除', onclick: async () => {
      if (await ask(`要移除 ${a.nickname} 的管理員身分嗎？`, '移除')) act(() => api('admins/remove', { username: a.username }));
    } }))));
  if (!state.admins.length) $('admins').append(el('li', { textContent: '還沒有指派任何人。' }));
}

function showDetail(r) {
  $('detailName').textContent = r.nickname === r.username ? r.username : `${r.nickname}（${r.username}）`;
  $('detailTime').textContent = `${when(r.updatedAt)}更新`;
  const body = $('detailBody'), list = rangeList(r.picks);
  body.replaceChildren(...list);
  if (!list.length) body.append(el('p', { textContent: '沒有選任何有空的時間。' }));
  if (r.note) body.append(el('p', { className: 'quote', textContent: r.note }));
  $('detailDelete').onclick = async () => {
    if (!await ask(`要刪除 ${r.nickname} 的回覆嗎？刪掉後救不回來，對方可以重新填寫。`, '刪除')) return;
    $('detail').close();
    act(() => api('responses/delete', { username: r.username }), `已刪除 ${r.nickname} 的回覆。`);
  };
  $('detail').showModal();
}

function render() {
  const s = state.settings, ready = !!(s.start && s.end);
  $('gate').hidden = true; $('login').hidden = true; $('app').hidden = false; $('account').hidden = false;
  $('who').textContent = state.me.nickname;
  $('title').textContent = s.title;
  document.title = `${s.title}｜時間票選`;
  $('lead').textContent = !ready ? '管理員還沒設定日期，設定好就可以填寫。'
    : s.final ? '時間已經決定了。'
    : !state.open ? '填寫已經截止，等管理員公布時間。'
    : s.deadline ? `選出你有空的時間，${niceDate(s.deadline)}截止。` : '選出你有空的時間。';
  $('final').hidden = !s.final;
  if (s.final) {
    $('final').replaceChildren(document.createTextNode('聚會時間'), el('strong', { textContent: niceOption(s.final) }));
    if (state.me.admin) $('final').append(el('button', { type: 'button', textContent: '取消決定，重新開放', onclick: () => act(() => api('final', { clear: true })) }));
  }
  $('fill').hidden = !ready; $('results').hidden = !ready;
  $('save').disabled = !state.open; $('note').disabled = !state.open;
  if (ready) { renderCalendar(); renderResults(); }
  renderAdmin();
}

async function refresh() {
  const keep = dirty ? { picks, note: $('note').value } : null;
  state = await api('state');
  loadMine();
  if (keep && state.open) {
    picks = Object.fromEntries(Object.entries(keep.picks).filter(([k]) => inRange(k)));
    $('note').value = keep.note;
    markDirty();
  }
  render();
}
async function act(fn, done) {
  say('');
  try { await fn(); await refresh(); if (done) say(done); return true; }
  catch (e) { say(e.message, true); $('message').scrollIntoView({ block: 'center' }); }
}

$('login').onclick = goLogin;
$('detailClose').onclick = () => $('detail').close();
$('decideNo').onclick = () => $('decide').close();
$('withdraw').onclick = async () => {
  if (!await ask('要撤回你填的時間嗎？撤回後可以再重新填。', '撤回')) return;
  dirty = false;
  act(() => api('responses/delete', { username: state.me.username }), '已撤回你的填寫。');
};
$('logout').onclick = async () => {
  if (dirty && !await ask('你填的時間還沒儲存，確定要登出嗎？', '登出')) return;
  dirty = false;
  localStorage.removeItem(TOKEN_KEY); say(''); showGate();
};
$('note').oninput = markDirty;
$('save').onclick = async () => {
  $('save').disabled = true; $('saveState').textContent = '儲存中…';
  try {
    await api('availability', { picks, note: $('note').value });
    dirty = false;
    await refresh();
    say('');
    confetti($('save'));
  } catch (e) { $('saveState').textContent = dirty ? '沒有儲存成功' : '已儲存'; say(e.message, true); }
  $('save').disabled = !(state && state.open);
};
$('settings').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  act(() => api('settings', { title: f.get('title'), start: f.get('start'), end: f.get('end'), deadline: f.get('deadline'), from: +f.get('from'), to: +f.get('to') }), '設定已儲存。');
};
$('addAdmin').onsubmit = (e) => {
  e.preventDefault();
  const input = e.target.elements.username;
  act(async () => { await api('admins/add', { username: input.value }); input.value = ''; }, '已指派管理員。');
};
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

(async () => {
  snow();
  takeLoginResult();
  if (!localStorage.getItem(TOKEN_KEY)) return;
  $('gate').hidden = true; $('login').hidden = true;
  say('連線中…');
  try { server = await findServer(); await refresh(); say(''); }
  catch (e) { $('gate').hidden = $('login').hidden = !!localStorage.getItem(TOKEN_KEY); say(e.message, true); }
})();
