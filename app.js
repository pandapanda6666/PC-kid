'use strict';
const LOGIN_HUB = 'https://pandapandaai.vercel.app/login-hub/';
const SERVER_URL_FILES = [
  'https://pandapandaai.vercel.app/login-hub/server_url.txt',
  'https://pandapanda6666.github.io/login-hub/server_url.txt'
];
const TOKEN_KEY = 'panda_session_token';
const NONCE_KEY = 'pckid_login_nonce';
const SLOT_NAMES = { morning: '上午', afternoon: '下午', evening: '晚上' };
const STATE_NAMES = { yes: '有空', maybe: '可能' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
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
function parse(d) { return new Date(d + 'T00:00:00Z'); }
function niceDate(d) { const x = parse(d); return `${x.getUTCMonth() + 1} 月 ${x.getUTCDate()} 日（${WEEK[x.getUTCDay()]}）`; }
function niceOption(o) { return `${niceDate(o.date)}${SLOT_NAMES[o.slot]}`; }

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
  $('app').hidden = true; $('account').hidden = true; $('gate').hidden = false;
}

function renderCalendar() {
  const box = $('calendar');
  box.replaceChildren();
  const { start, end, slots } = state.settings;
  let month = '', week = null;
  for (let t = +parse(start); t <= +parse(end); t += 864e5) {
    const date = new Date(t).toISOString().slice(0, 10);
    const d = parse(date), wd = d.getUTCDay();
    if (date.slice(0, 7) !== month) {
      month = date.slice(0, 7);
      box.append(el('div', { className: 'month', textContent: `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月` }));
      const names = el('div', { className: 'week names' }, ...WEEK.map((w) => el('span', { textContent: w })));
      names.setAttribute('aria-hidden', 'true');
      box.append(names);
      week = null;
    }
    if (!week || wd === 0) { week = el('div', { className: 'week' }); box.append(week); }
    const day = el('div', { className: 'day' }, el('b', { textContent: d.getUTCDate() }));
    if (!week.children.length) day.style.gridColumnStart = wd + 1;
    for (const slot of slots) {
      const key = `${date}|${slot}`;
      const b = el('button', { type: 'button', textContent: SLOT_NAMES[slot], disabled: !state.open });
      const paint = () => {
        b.className = `slot ${picks[key] || ''}`;
        b.setAttribute('aria-label', `${niceDate(date)}${SLOT_NAMES[slot]}：${STATE_NAMES[picks[key]] || '沒空'}`);
      };
      b.onclick = () => {
        if (!picks[key]) picks[key] = 'yes';
        else if (picks[key] === 'yes') picks[key] = 'maybe';
        else delete picks[key];
        paint(); markDirty();
      };
      paint();
      day.append(b);
    }
    week.append(day);
  }
}
function markDirty() { dirty = true; $('saveState').textContent = '還沒儲存'; }

function loadMine() {
  const { start, end, slots } = state.settings;
  picks = {};
  for (const [k, v] of Object.entries(state.mine.picks)) {
    const [date, slot] = k.split('|');
    if (date >= start && date <= end && slots.includes(slot)) picks[k] = v;
  }
  $('note').value = state.mine.note;
  dirty = false;
  $('saveState').textContent = state.mine.updatedAt ? '已儲存' : '';
}

function renderResults() {
  const { people, options } = state.results;
  $('people').textContent = people ? `已經有 ${people} 個人填寫。` : '還沒有人填寫。';
  const list = $('ranking');
  list.replaceChildren();
  for (const o of options.slice(0, 10)) {
    const y = el('span', { className: 'y' }), m = el('span', { className: 'm' });
    y.style.width = `${o.yes / people * 100}%`; m.style.width = `${o.maybe / people * 100}%`;
    const li = el('li', null,
      el('div', { className: 'rank-head' }, el('b', { textContent: niceOption(o) }), el('span', { textContent: `${o.yes} 人有空，${o.maybe} 人可能` })),
      el('div', { className: 'bar' }, y, m));
    if (state.me.admin) {
      const names = [];
      if (o.yesNames.length) names.push(`有空：${o.yesNames.join('、')}`);
      if (o.maybeNames.length) names.push(`可能：${o.maybeNames.join('、')}`);
      li.append(el('p', { className: 'names-list', textContent: names.join('　') }));
      const f = state.settings.final;
      if (!f || f.date !== o.date || f.slot !== o.slot) {
        li.append(el('button', { type: 'button', textContent: '決定這個時間', onclick: () => {
          if (confirm(`確定聚會時間是 ${niceOption(o)} 嗎？決定後就不能再填寫。`)) act(() => api('final', { date: o.date, slot: o.slot }));
        } }));
      }
    }
    list.append(li);
  }
}

function renderAdmin() {
  const s = state.settings, form = $('settings');
  $('admin').hidden = !state.me.admin;
  if (!state.me.admin) return;
  for (const k of ['title', 'start', 'end', 'deadline']) form.elements[k].value = s[k];
  form.querySelectorAll('[name=slots]').forEach((c) => { c.checked = s.slots.includes(c.value); });
  $('responses').replaceChildren(...state.results.responses.map((r) => el('li', null,
    el('b', { textContent: r.nickname === r.username ? r.username : `${r.nickname}（${r.username}）` }), el('span', { textContent: r.note }))));
  if (!state.results.responses.length) $('responses').append(el('li', { textContent: '還沒有人填寫。' }));
  $('adminManage').hidden = !state.me.serverAdmin;
  if (!state.me.serverAdmin) return;
  $('admins').replaceChildren(...state.admins.map((a) => el('li', null,
    el('span', { textContent: `${a.nickname}（${a.username}），由 ${a.addedBy} 指派` }),
    el('button', { type: 'button', textContent: '移除', onclick: () => {
      if (confirm(`要移除 ${a.nickname} 的管理員身分嗎？`)) act(() => api('admins/remove', { username: a.username }));
    } }))));
  if (!state.admins.length) $('admins').append(el('li', { textContent: '還沒有指派任何人。' }));
}

function render() {
  const s = state.settings, ready = !!(s.start && s.end);
  $('gate').hidden = true; $('app').hidden = false; $('account').hidden = false;
  $('who').textContent = state.me.nickname;
  $('title').textContent = s.title;
  document.title = `${s.title}｜時間票選`;
  $('lead').textContent = !ready ? '管理員還沒設定日期，設定好就可以填寫。'
    : s.final ? '時間已經決定了。'
    : !state.open ? '填寫已經截止，等管理員公布時間。'
    : s.deadline ? `勾選你有空的時間，${niceDate(s.deadline)}截止。` : '勾選你有空的時間。';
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
    const { start, end, slots } = state.settings;
    picks = Object.fromEntries(Object.entries(keep.picks).filter(([k]) => { const [d, s] = k.split('|'); return d >= start && d <= end && slots.includes(s); }));
    $('note').value = keep.note;
    markDirty();
  }
  render();
}
async function act(fn, done) {
  say('');
  try { await fn(); await refresh(); if (done) say(done); }
  catch (e) { say(e.message, true); $('message').scrollIntoView({ block: 'center' }); }
}

$('login').onclick = goLogin;
$('logout').onclick = () => {
  if (dirty && !confirm('你填的時間還沒儲存，確定要登出嗎？')) return;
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
  } catch (e) { $('saveState').textContent = dirty ? '沒有儲存成功' : '已儲存'; say(e.message, true); }
  $('save').disabled = !(state && state.open);
};
$('settings').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  act(() => api('settings', { title: f.get('title'), start: f.get('start'), end: f.get('end'), deadline: f.get('deadline'), slots: f.getAll('slots') }), '設定已儲存。');
};
$('addAdmin').onsubmit = (e) => {
  e.preventDefault();
  const input = e.target.elements.username;
  act(async () => { await api('admins/add', { username: input.value }); input.value = ''; }, '已指派管理員。');
};
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

(async () => {
  takeLoginResult();
  if (!localStorage.getItem(TOKEN_KEY)) return;
  $('gate').hidden = true;
  say('連線中…');
  try { server = await findServer(); await refresh(); say(''); }
  catch (e) { $('gate').hidden = !!localStorage.getItem(TOKEN_KEY); say(e.message, true); }
})();
