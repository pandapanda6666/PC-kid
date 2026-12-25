'use strict';
const LOGIN_HUB = 'https://pandapandaai.vercel.app/login-hub/';
const SERVER_URL_FILES = [
  'https://pandapandaai.vercel.app/login-hub/server_url.txt',
  'https://pandapanda6666.github.io/login-hub/server_url.txt'
];
const TOKEN_KEY = 'panda_session_token';
const GUEST_KEY = 'pckid_guest';
const NONCE_KEY = 'pckid_login_nonce';
const STATE_NAMES = { yes: '有空', maybe: '可能' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const $ = (id) => document.getElementById(id);
let server = '';
let state = null;
let slots = [];
let chosen = new Set();
let pickState = 'yes';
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
// 時間一律用「當天第幾分鐘」計算：09:30 是 570
function hm(t) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
// 接受 09:30、9:30、930、0930，也接受全形字；看不懂就回傳 null
function readTime(text) {
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(text.normalize('NFKC').replace(/\s/g, ''));
  if (!m) return null;
  const t = +m[1] * 60 + +(m[2] || 0);
  return +(m[2] || 0) < 60 && t <= 1440 ? t : null;
}
function lasts(n) { return [n >= 60 ? `${Math.floor(n / 60)} 小時` : '', n % 60 ? `${n % 60} 分鐘` : ''].filter(Boolean).join(' '); }
function niceOption(o) { return `${niceDate(o.date)}${hm(o.from)}–${hm(o.to)}`; }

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

// 沒登入時的身分：只存在這台裝置的隨機憑證
function guestToken() {
  let t = localStorage.getItem(GUEST_KEY);
  if (!/^guest:[0-9a-f]{32}$/.test(t || '')) {
    t = `guest:${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    localStorage.setItem(GUEST_KEY, t);
  }
  return t;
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
  const session = localStorage.getItem(TOKEN_KEY);
  let r, data;
  try {
    r = await fetch(`${server}/api/pckid/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ 'X-Session-Token': session || guestToken(), 'ngrok-skip-browser-warning': '1' },
        body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    data = await r.json();
  } catch (e) { throw new Error('連不上伺服器，請稍後再試。'); }
  if (r.status === 401 && session) {
    localStorage.removeItem(TOKEN_KEY);
    if (path === 'state') { say('登入已經過期，現在是訪客模式。'); return api(path); }
    throw new Error('登入已經過期。請重新登入，或再按一次用訪客身分儲存。');
  }
  if (!r.ok || !data.success) throw new Error(data.msg || '操作失敗，請再試一次。');
  return data;
}

function allDates() {
  const { start, end } = state.settings, out = [];
  for (let t = +parse(start); t <= +parse(end); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
function headText(d) {
  const x = parse(d);
  return [el('small', { textContent: WEEK[x.getUTCDay()] }), el('b', { textContent: `${x.getUTCMonth() + 1}/${x.getUTCDate()}` })];
}
function byDay(list) {
  const days = new Map();
  for (const x of [...list].sort((a, b) => a.date.localeCompare(b.date) || a.from - b.from)) {
    if (!days.has(x.date)) days.set(x.date, []);
    days.get(x.date).push(x);
  }
  return [...days];
}

function warn(text) { $('timeError').textContent = text; $('timeError').hidden = !text; }
// 回傳錯誤說明；沒問題就回傳空字串
function rangeProblem(from, to) {
  const s = state.settings;
  if (from === null || to === null) return '看不懂這個時間，請用 09:30 這種寫法。';
  if (to <= from) return '結束時間要晚於開始時間。';
  if (from < s.from || to > s.to) return `時間要在 ${hm(s.from)} 到 ${hm(s.to)} 之間。`;
  return '';
}
// 放進新時段：和舊時段重疊的部分以新的為準，相鄰又同狀態的接成一段
function putSlot(n) {
  const rest = [];
  for (const x of slots) {
    if (x.date !== n.date || x.to < n.from || x.from > n.to) { rest.push(x); continue; }
    if (x.state === n.state) { n.from = Math.min(n.from, x.from); n.to = Math.max(n.to, x.to); continue; }
    if (x.from < n.from) rest.push({ ...x, to: n.from });
    if (x.to > n.to) rest.push({ ...x, from: n.to });
  }
  slots = [...rest, n];
}
function addChosen() {
  const from = readTime($('from').value), to = readTime($('to').value);
  const problem = chosen.size ? rangeProblem(from, to) : '請先選要套用的日期。';
  warn(problem);
  if (problem) return false;
  for (const date of chosen) putSlot({ date, from, to, state: pickState });
  chosen.clear();
  markDirty(); renderDays(); renderSlots();
  return true;
}
function renderDays() {
  const dates = allDates();
  $('days').replaceChildren(...dates.map((d) => {
    const b = el('button', { type: 'button', className: 'day', disabled: !state.open, ariaLabel: niceDate(d), onclick: () => {
      if (!chosen.delete(d)) chosen.add(d);
      b.setAttribute('aria-pressed', chosen.has(d)); allLabel();
    } }, ...headText(d));
    b.setAttribute('aria-pressed', chosen.has(d));
    return b;
  }));
  const allLabel = () => { $('allDays').textContent = chosen.size === dates.length ? '全部不選' : '全選'; };
  $('allDays').onclick = () => { chosen = new Set(chosen.size === dates.length ? [] : dates); renderDays(); };
  allLabel();
}
function timeInput(x, field) {
  const input = el('input', { className: 'time', inputMode: 'numeric', autocomplete: 'off', maxLength: 5, value: hm(x[field]), disabled: !state.open,
    ariaLabel: `${niceDate(x.date)}${field === 'from' ? '開始' : '結束'}時間` });
  input.dataset[field] = x[field];
  input.onfocus = () => input.select();
  input.onchange = () => {
    const next = { ...x, [field]: readTime(input.value) };
    const clash = slots.some((o) => o !== x && o.date === x.date && o.from < next.to && o.to > next.from);
    const problem = rangeProblem(next.from, next.to) || (clash ? '和同一天的其他時段重疊了。' : '');
    warn(problem ? `${problem}已改回原本的時間。` : '');
    if (!problem && next[field] !== x[field]) { x[field] = next[field]; markDirty(); }
    input.value = hm(x[field]);
  };
  return input;
}
// 這一天還空著的時間；優先接在最後一段後面
function freeGap(d) {
  const day = slots.filter((x) => x.date === d).sort((a, b) => a.from - b.from), gaps = [];
  let at = state.settings.from;
  for (const x of day) { if (x.from > at) gaps.push([at, x.from]); at = x.to; }
  if (at < state.settings.to) gaps.push([at, state.settings.to]);
  return gaps.pop();
}
function slotRow(x) {
  const kind = el('button', { type: 'button', className: `kind ${x.state}`, textContent: STATE_NAMES[x.state], title: '按一下切換', disabled: !state.open, onclick: () => {
    x.state = x.state === 'yes' ? 'maybe' : 'yes';
    kind.className = `kind ${x.state}`; kind.textContent = STATE_NAMES[x.state]; markDirty();
  } });
  return el('div', { className: 'slot' }, timeInput(x, 'from'), '–', timeInput(x, 'to'), kind,
    el('button', { type: 'button', className: 'remove', textContent: '刪除', disabled: !state.open, ariaLabel: `刪除${niceOption(x)}`, onclick: () => { slots = slots.filter((o) => o !== x); markDirty(); renderSlots(); } }));
}
// 每一天一列，各自設定
function renderSlots() {
  const days = new Map(byDay(slots));
  $('slots').replaceChildren(...allDates().map((d) => {
    const list = days.get(d) || [];
    const row = el('div', { className: 'slot-day' }, el('b', { textContent: niceDate(d) }), el('div', null, ...list.map(slotRow)));
    if (state.open) row.lastChild.append(el('button', { type: 'button', className: 'add-slot', textContent: list.length ? '＋ 再加一段' : '＋ 加時間', ariaLabel: `${niceDate(d)}加時間`, onclick: () => {
      const gap = freeGap(d);
      if (!gap) { warn(`${niceDate(d)}已經選滿了，先把原本的時間改短，再加一段。`); $('timeError').scrollIntoView({ block: 'center' }); return; }
      const [from, to] = gap, x = { date: d, from, to, state: 'yes' };
      slots.push(x); warn(''); markDirty(); renderSlots();
      $('slots').querySelector(`[aria-label="${niceDate(d)}開始時間"][data-from="${from}"]`)?.focus();
    } }));
    else if (!list.length) row.lastChild.append(el('span', { className: 'none', textContent: '沒有選時間' }));
    return row;
  }));
}
function renderFill() {
  for (const id of ['from', 'to', 'add', 'allDays']) $(id).disabled = !state.open;
  $('entry').hidden = !state.open;
  $('from').value ||= hm(state.settings.from);
  $('to').value ||= hm(state.settings.to);
  $('rangeHint').textContent = `每一天可以分開設定，填 ${hm(state.settings.from)} 到 ${hm(state.settings.to)} 之間的任何時間。沒空的日子留空就好。`;
  renderDays(); renderSlots();
}
for (const id of ['from', 'to']) {
  $(id).onfocus = (e) => e.target.select();
  $(id).onchange = (e) => { const t = readTime(e.target.value); if (t !== null) e.target.value = hm(t); };
  $(id).onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) addChosen(); };
}
$('add').onclick = addChosen;
document.querySelectorAll('.brush').forEach((b) => {
  b.onclick = () => {
    pickState = b.dataset.brush;
    document.querySelectorAll('.brush').forEach((x) => x.setAttribute('aria-pressed', x === b));
  };
});
function markDirty() { dirty = true; $('saveState').textContent = '還沒儲存'; }
// 管理員改過範圍後，超出的部分不顯示也不送出
function fitRange(list) {
  const { start, end, from, to } = state.settings;
  return list.filter((x) => x.date >= start && x.date <= end)
    .map((x) => ({ ...x, from: Math.max(x.from, from), to: Math.min(x.to, to) })).filter((x) => x.from < x.to);
}

function loadMine() {
  slots = fitRange(state.mine.slots);
  $('note').value = state.mine.note;
  $('guestName').value = state.mine.guestName;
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
  if (options.length) renderTimeline();
  for (const o of options.slice(0, 5)) {
    const y = el('span', { className: 'y' }), m = el('span', { className: 'm' });
    y.style.width = `${o.yes / people * 100}%`; m.style.width = `${o.maybe / people * 100}%`;
    const li = el('li', null,
      el('div', { className: 'rank-head' }, el('b', { textContent: niceOption(o) }, el('small', { textContent: lasts(o.to - o.from) })), el('span', { textContent: `${o.yes} 人有空${o.maybe ? `，${o.maybe} 人可能` : ''}` })),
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

// 每天一條時間軸，色塊的位置和長短就是實際的幾點幾分
function renderTimeline() {
  const { people, options } = state.results, { from, to } = state.settings, span = to - from;
  const place = (n, a, b) => { n.style.left = `${(a - from) / span * 100}%`; if (b) n.style.width = `${(b - a) / span * 100}%`; return n; };
  const step = [60, 120, 180, 240].find((n) => span / n <= 6) || 240, marks = [];
  for (let t = Math.ceil(from / 60) * 60; t <= to; t += step) marks.push(t);
  const days = new Map(byDay(options));
  $('timePick').textContent = '點色塊可以看詳細時間。';
  $('timeline').replaceChildren(
    el('div', { className: 'line axis', ariaHidden: 'true' }, el('span'), el('div', { className: 'track' }, ...marks.map((t) => place(el('span', { textContent: hm(t) }), t)))),
    ...allDates().map((d) => el('div', { className: 'line' }, el('span', { className: 'line-day' }, ...headText(d)),
      el('div', { className: 'track' }, ...marks.map((t) => place(el('i'), t)), ...(days.get(d) || []).map((o) => {
        const text = `${niceOption(o)}：${o.yes} 人有空${o.maybe ? `，${o.maybe} 人可能` : ''}`;
        const b = place(el('button', { type: 'button', className: `block ${o.yes ? '' : 'maybe'}`, title: text, ariaLabel: text, textContent: (o.to - o.from) / span < 0.05 ? '' : o.yes || `(${o.maybe})`,
          onclick: () => { $('timePick').textContent = text; } }), o.from, o.to);
        if (o.yes) { const p = Math.round(20 + 80 * o.yes / people); b.style.background = `color-mix(in srgb, var(--yes) ${p}%, #fff)`; if (p > 60) b.style.color = '#fff'; }
        return b;
      })))));
}
function decide(o) {
  const f = $('decideForm').elements;
  $('decideDate').textContent = `${niceDate(o.date)}，${o.yes} 人有空。可以縮短成實際聚會的時間。`;
  f.from.value = hm(o.from); f.to.value = hm(o.to);
  $('decideError').hidden = true;
  $('decideForm').onsubmit = async (e) => {
    e.preventDefault();
    const from = readTime(f.from.value), to = readTime(f.to.value), problem = rangeProblem(from, to);
    $('decideError').textContent = problem; $('decideError').hidden = !problem;
    if (problem) return;
    $('decide').close();
    if (await act(() => api('final', { date: o.date, from, to }))) { $('final').scrollIntoView({ block: 'center' }); confetti($('final')); }
  };
  $('decide').showModal();
}

function renderAdmin() {
  const s = state.settings, form = $('settings');
  $('admin').hidden = !state.me.admin;
  if (!state.me.admin) return;
  for (const k of ['title', 'start', 'end', 'deadline']) form.elements[k].value = s[k];
  form.elements.from.value = hm(s.from); form.elements.to.value = hm(s.to);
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
  const body = $('detailBody'), list = byDay(r.slots).map(([d, day]) => el('div', { className: 'detail-day' }, el('b', { textContent: niceDate(d) }),
    ...day.map((x) => el('span', { className: `key ${x.state}`, textContent: `${hm(x.from)}–${hm(x.to)}${x.state === 'maybe' ? ' 可能' : ''}` }))));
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
  const guest = state.me.guest;
  $('app').hidden = false; $('account').hidden = false; $('retry').hidden = true;
  $('who').textContent = guest ? '訪客' : state.me.nickname;
  $('login').hidden = !guest; $('logout').hidden = guest;
  $('guestBox').hidden = !guest; $('guestName').disabled = !state.open;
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
  if (ready) { renderFill(); renderResults(); }
  renderAdmin();
}

async function refresh() {
  const keep = dirty ? { slots, note: $('note').value, name: $('guestName').value } : null;
  state = await api('state');
  loadMine();
  if (keep && state.open) {
    slots = fitRange(keep.slots);
    $('note').value = keep.note;
    $('guestName').value = keep.name;
    markDirty();
  }
  render();
}
async function act(fn, done) {
  say('');
  try { await fn(); await refresh(); if (done) say(done); return true; }
  catch (e) { say(e.message, true); $('message').scrollIntoView({ block: 'center' }); }
}

$('login').onclick = async () => {
  if (dirty && !await ask('你填的時間還沒儲存，要先離開去登入嗎？', '去登入')) return;
  dirty = false;
  goLogin();
};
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
  localStorage.removeItem(TOKEN_KEY); chosen.clear();
  act(async () => {}, '已登出，現在是訪客模式。');
};
$('note').oninput = markDirty;
$('guestName').oninput = markDirty;
$('save').onclick = async () => {
  // 填好了卻忘記按「套用」：一起存進去
  if (chosen.size && !addChosen()) { $('timeError').scrollIntoView({ block: 'center' }); return; }
  if (state.me.guest && !$('guestName').value.trim()) { say('請先填你的名字，管理員才知道是誰。', true); $('guestName').focus(); return; }
  $('save').disabled = true; $('saveState').textContent = '儲存中…';
  try {
    await api('availability', { slots, note: $('note').value, name: $('guestName').value });
    dirty = false;
    await refresh();
    say(''); warn('');
    confetti($('save'));
  } catch (e) { $('saveState').textContent = dirty ? '沒有儲存成功' : '已儲存'; say(e.message, true); }
  $('save').disabled = !(state && state.open);
};
$('settings').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target), from = readTime(f.get('from')), to = readTime(f.get('to'));
  if (from === null || to === null || to <= from) { say('每天的時間請用 09:30 這種寫法，結束要晚於開始。', true); $('message').scrollIntoView({ block: 'center' }); return; }
  act(() => api('settings', { title: f.get('title'), start: f.get('start'), end: f.get('end'), deadline: f.get('deadline'), from, to }), '設定已儲存。');
};
$('addAdmin').onsubmit = (e) => {
  e.preventDefault();
  const input = e.target.elements.username;
  act(async () => { await api('admins/add', { username: input.value }); input.value = ''; }, '已指派管理員。');
};
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

async function start() {
  say('連線中…');
  $('retry').hidden = true;
  try {
    server = server || await findServer();
    let done = '';
    if (localStorage.getItem(TOKEN_KEY) && localStorage.getItem(GUEST_KEY)) {
      try {
        const r = await api('claim', { guest: localStorage.getItem(GUEST_KEY) });
        localStorage.removeItem(GUEST_KEY);
        if (r.claimed === 'moved') done = '你用訪客填的時間，已經移到這個帳號。';
        if (r.claimed === 'kept-account') done = '這個帳號之前已經填過，所以保留帳號的時間，訪客那份已移除。';
      } catch (e) { if (!localStorage.getItem(TOKEN_KEY)) done = e.message.startsWith('登入') ? '登入已經過期，現在是訪客模式。' : ''; }
    }
    const before = $('message').textContent;
    await refresh();
    if (done || $('message').textContent === before) say(done);
  } catch (e) { say(e.message, true); $('retry').hidden = false; }
}
$('retry').onclick = start;
snow();
takeLoginResult();
start();
