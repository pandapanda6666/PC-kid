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
const ICONS = {
  morning: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>',
  afternoon: '<path d="M7 9a4.500 4.500 0 0 1 8.500-2M3 6l1.500 1M9 2.500V4M15 3l-1 1.500"/><path d="M8 19.500h9a3.800 3.800 0 0 0 .4-7.600 5.300 5.300 0 0 0-10.100 1.100A3.300 3.300 0 0 0 8 19.500z"/>',
  evening: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'
};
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
function icon(slot) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('icon');
  s.innerHTML = ICONS[slot];
  return s;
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
  $('app').hidden = true; $('account').hidden = true; $('gate').hidden = false; $('login').hidden = false;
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
      const b = el('button', { type: 'button', disabled: !state.open }, icon(slot), SLOT_NAMES[slot]);
      const paint = () => {
        b.className = `slot ${picks[key] || ''}`;
        b.setAttribute('aria-label', `${niceDate(date)}${SLOT_NAMES[slot]}：${STATE_NAMES[picks[key]] || '沒空'}`);
      };
      b.onclick = () => {
        if (!picks[key]) picks[key] = 'yes';
        else if (picks[key] === 'yes') picks[key] = 'maybe';
        else delete picks[key];
        paint(); markDirty();
        if (!CALM) b.animate([{ transform: 'scale(.85)' }, { transform: 'scale(1.1)' }, { transform: 'none' }], 260);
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
  $('withdraw').hidden = !(state.mine.updatedAt && state.open);
  $('saveState').textContent = state.mine.updatedAt ? '已儲存' : '';
}

function renderResults() {
  const { people, options } = state.results;
  $('people').textContent = people ? `已經有 ${people} 個人填寫。` : '還沒有人填寫，來當第一個吧！';
  const list = $('ranking');
  list.replaceChildren();
  if (!options.length) list.append(el('li', { className: 'empty' }, el('img', { src: 'mascot.svg', alt: '', width: 84, height: 100 })));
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
        li.append(el('button', { type: 'button', textContent: '決定這個時間', onclick: async () => {
          if (!await ask(`確定聚會時間是 ${niceOption(o)} 嗎？決定後就不能再填寫。`, '決定')) return;
          if (await act(() => api('final', { date: o.date, slot: o.slot }))) { $('final').scrollIntoView({ block: 'center' }); confetti($('final')); }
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
  const days = {};
  for (const k of Object.keys(r.picks).sort()) { const [d, s] = k.split('|'); (days[d] ||= {})[s] = r.picks[k]; }
  const body = $('detailBody');
  body.replaceChildren(...Object.entries(days).map(([d, slots]) => el('div', { className: 'detail-day' }, el('b', { textContent: niceDate(d) }),
    ...Object.keys(SLOT_NAMES).filter((s) => slots[s]).map((s) => el('span', { className: `key ${slots[s]}` }, icon(s), `${SLOT_NAMES[s]}${STATE_NAMES[slots[s]]}`)))));
  if (!Object.keys(days).length) body.append(el('p', { textContent: '沒有勾選任何有空的時間。' }));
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
  try { await fn(); await refresh(); if (done) say(done); return true; }
  catch (e) { say(e.message, true); $('message').scrollIntoView({ block: 'center' }); }
}

$('login').onclick = goLogin;
$('detailClose').onclick = () => $('detail').close();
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
  act(() => api('settings', { title: f.get('title'), start: f.get('start'), end: f.get('end'), deadline: f.get('deadline'), slots: f.getAll('slots') }), '設定已儲存。');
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
