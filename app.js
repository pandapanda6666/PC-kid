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
let dirty = false;
let picks = new Set();        // 投票時勾選的時間
let voteDirty = false;
const dropped = new Map();    // 剛取消的日期原本填的時間，再點一次就還原
const opened = new Set();     // 時間軸上展開的日期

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

// 讓雪景的動物知道伺服器在哪裡；找不到時牠們會自己活動
function tellAnimals(url) { window.PCKID_SERVER = url; dispatchEvent(new Event('pckid-server')); }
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
const phase = () => (state.settings.final ? 3 : state.settings.vote ? 2 : 1);
const ofDay = (d) => slots.filter((x) => x.date === d).sort((a, b) => a.from - b.from);
function toggleDay(d) {
  const now = ofDay(d);
  if (now.length) { dropped.set(d, now); slots = slots.filter((x) => x.date !== d); }
  else slots.push(...(dropped.get(d) || [{ date: d, from: state.settings.from, to: state.settings.to, state: 'yes' }]));
  warn(''); markDirty(); renderDays(); renderSlots();
}
// 月曆：從星期日排起，範圍外的日子是空格
// 時間軸：越多人有空，綠色越深
const shade = (yes) => `color-mix(in srgb, var(--yes) ${Math.round(12 + 53 * yes / Math.max(1, state.results.people))}%, #fff)`;
function renderDays() {
  const dates = allDates(), focus = document.activeElement?.dataset?.day, count = (d) => state.results.filled.filter((p) => p.slots.some((x) => x.date === d)).length;
  $('calendar').replaceChildren(...WEEK.map((w) => el('span', { className: 'week', textContent: w, ariaHidden: 'true' })), ...Array.from({ length: parse(dates[0]).getUTCDay() }, () => el('span')),
    ...dates.map((d, i) => {
      const x = parse(d), n = count(d), mine = [...new Set(ofDay(d).map((s) => s.state))], day = x.getUTCDate();
      const b = el('button', { type: 'button', className: 'day', disabled: !state.open, ariaLabel: `${niceDate(d)}${mine.length ? `，你選了${mine.map((k) => STATE_NAMES[k]).join('和')}` : ''}${n ? `，${n} 人填了這天` : ''}`, onclick: () => toggleDay(d) },
        el('b', { textContent: i && day > 1 ? day : `${x.getUTCMonth() + 1}/${day}` }), el('small', { textContent: n ? `${n} 人` : '' }));
      b.classList.add(...mine); // 只看自己選的：有空是綠色，可能是黃色，兩種都有就各半
      b.dataset.day = d; b.setAttribute('aria-pressed', ofDay(d).length > 0);
      return b;
    }));
  if (focus) $('calendar').querySelector(`[data-day="${focus}"]`)?.focus();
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
    if (!problem && next[field] !== x[field]) { x[field] = next[field]; markDirty(); renderSame(); const more = input.closest('.slot-day').querySelector('.more'); if (more) more.hidden = !freeGap(x.date); }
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
    kind.className = `kind ${x.state}`; kind.textContent = STATE_NAMES[x.state]; markDirty(); renderDays(); renderSame();
  } });
  return el('div', { className: 'slot' }, timeInput(x, 'from'), '–', timeInput(x, 'to'), kind,
    el('button', { type: 'button', className: 'icon', textContent: '✕', title: '刪除', disabled: !state.open, ariaLabel: `刪除${niceOption(x)}`, onclick: () => { dropped.delete(x.date); slots = slots.filter((o) => o !== x); markDirty(); renderDays(); renderSlots(); } }));
}
// 把第一天的時間套用到所有選好的日期
function renderSame() {
  const days = byDay(slots), b = $('sameAll');
  b.hidden = !state.open || days.length < 2;
  if (b.hidden) return;
  const [d, first] = days[0];
  b.textContent = `每天都和 ${niceDate(d)}一樣`;
  b.onclick = () => { slots = days.flatMap(([date]) => first.map((x) => ({ ...x, date }))); warn(''); markDirty(); renderSlots(); };
}
// 選好的每一天一列，各自設定
function renderSlots() {
  const days = new Map(byDay(slots));
  $('slots').replaceChildren(...[...days].map(([d, list]) => {
    const row = el('div', { className: 'slot-day' }, el('b', { textContent: niceDate(d) }), el('div', null, ...list.map(slotRow)));
    if (state.open) row.lastChild.lastChild.append(el('button', { type: 'button', className: 'icon more', textContent: '＋', title: '再加一段時間', hidden: !freeGap(d), ariaLabel: `${niceDate(d)}再加一段時間`, onclick: () => {
      const gap = freeGap(d);
      if (!gap) { warn(`${niceDate(d)}已經選滿了，先把原本的時間改短，再加一段。`); $('timeError').scrollIntoView({ block: 'center' }); return; }
      const [from, to] = gap, x = { date: d, from, to, state: 'yes' };
      slots.push(x); warn(''); markDirty(); renderSlots();
      $('slots').querySelector(`[aria-label="${niceDate(d)}開始時間"][data-from="${from}"]`)?.focus();
    } }));
    return row;
  }));
  renderSame();
}
function renderFill() {
  $('publicHint').textContent = state.me.guest ? '大家都看得到你的名字和時間。沒登入的話，只能用這台裝置修改。' : `大家都看得到你的暱稱「${state.me.shownAs}」和時間。`;
  renderDays(); renderSlots();
}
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
  $('noteBox').open = !!state.mine.note;
  $('guestName').value = state.mine.guestName;
  dirty = false; dropped.clear();
  $('withdraw').hidden = !(state.mine.updatedAt && state.open);
  $('saveState').textContent = state.mine.updatedAt ? '已儲存' : '';
}

function loadVote() {
  picks = new Set(state.mine.choices || []); voteDirty = false;
  $('voteName').value = state.mine.guestName;
}
function renderVote() {
  const s = state.settings, votes = state.results.votes, live = phase() === 2;
  $('vote').hidden = !live;
  if (!live) return;
  $('voteNameBox').hidden = !state.me.guest || !!state.mine.updatedAt;
  $('voteCancel').hidden = !state.me.admin;
  $('voteState').textContent = voteDirty ? '還沒送出' : state.mine.choices ? '已投票' : '';
  $('voteList').replaceChildren(...votes.map((o) => {
    const box = el('input', { type: 'checkbox', checked: picks.has(o.id), onchange: () => { if (box.checked) picks.add(o.id); else picks.delete(o.id); voteDirty = true; $('voteState').textContent = '還沒送出'; } });
    const card = el('div', { className: 'vote-row' }, el('label', null, box, el('b', { textContent: niceOption(o) }), el('span', { textContent: `${o.names.length} 票` })));
    if (o.names.length) card.append(el('p', { className: 'names-list', textContent: o.names.join('、') }));
    if (state.me.admin) card.append(el('button', { type: 'button', className: 'link', textContent: '決定這個時間', onclick: () => decide(o) }));
    return card;
  }));
}
// 開始投票：先放三個不同天、最多人有空的時間，管理員可以改
function setupRow(o) {
  const row = el('div', { className: 'setup-row' }), pick = el('select', { ariaLabel: '日期' }, ...allDates().map((d) => el('option', { value: d, textContent: niceDate(d), selected: d === o.date })));
  const time = (v, name) => el('input', { className: 'time', inputMode: 'numeric', autocomplete: 'off', maxLength: 5, value: hm(v), ariaLabel: name });
  row.append(pick, time(o.from, '開始時間'), '–', time(o.to, '結束時間'), el('button', { type: 'button', className: 'remove', textContent: '刪除', onclick: () => row.remove() }));
  return row;
}
$('voteOpen').onclick = () => {
  const top = bestDays();
  $('setupRows').replaceChildren(...top.map(setupRow)); $('setupError').hidden = true;
  $('setup').showModal();
};
$('setupAdd').onclick = () => { if ($('setupRows').children.length < 8) $('setupRows').append(setupRow({ date: state.settings.start, from: state.settings.from, to: state.settings.to })); };
$('setupNo').onclick = () => $('setup').close();
$('setupForm').onsubmit = async (e) => {
  e.preventDefault();
  const options = [...$('setupRows').children].map((n) => { const [a, b] = n.querySelectorAll('input'); return { date: n.querySelector('select').value, from: readTime(a.value), to: readTime(b.value) }; });
  let problem = options.length < 2 ? '至少要放 2 個時間。' : options.map((o) => rangeProblem(o.from, o.to)).find(Boolean) || '';
  if (!problem && new Set(options.map((o) => [o.date, o.from, o.to].join())).size < options.length) problem = '有兩個時間一樣。';
  $('setupError').textContent = problem; $('setupError').hidden = !problem;
  if (problem) return;
  $('setup').close();
  if (await act(() => api('vote/start', { options }), '投票開始了。')) $('steps').scrollIntoView({ block: 'center' });
};
$('voteCancel').onclick = async () => {
  if (await ask('要取消投票嗎？已經投的票會全部清掉，大家可以重新填時間。', '取消投票')) act(() => api('vote/cancel', {}), '已取消投票，重新開放填時間。');
};
$('voteSave').onclick = async () => {
  if (!$('voteNameBox').hidden && !$('voteName').value.trim()) { say('請先填你的名字，大家才知道是誰。', true); $('voteName').focus(); return; }
  if (!picks.size && !state.mine.choices) { say('請先勾選至少一個時間。', true); $('message').scrollIntoView({ block: 'center' }); return; }
  $('voteSave').disabled = true;
  try {
    await api('vote', { choices: [...picks], name: $('voteName').value });
    voteDirty = false; const some = picks.size;
    await refresh();
    say(some ? '' : '已收回你的投票。'); if (some) confetti($('voteSave'));
  } catch (e) { say(e.message, true); $('message').scrollIntoView({ block: 'center' }); }
  $('voteSave').disabled = false;
};
$('voteName').oninput = () => { voteDirty = true; };

// 每天只取最多人有空的一段，最多三天
function bestDays() { const all = state.results.options; return all.filter((o, i) => all.findIndex((x) => x.date === o.date) === i).slice(0, 3); }
function renderResults() {
  const { people, options } = state.results;
  $('people').textContent = `看大家的時間（${people} 人）`; $('more').hidden = !people;
  $('best').hidden = phase() !== 1 || !options.length;
  $('filled').replaceChildren(...state.results.filled.map((p) => el('li', { textContent: p.name })));
  $('voteOpen').hidden = !state.me.admin || phase() !== 1;
  const list = $('ranking');
  list.replaceChildren();
  $('timeline').hidden = $('timePick').hidden = !options.length;
  if (options.length) renderTimeline();
  for (const o of bestDays()) {
    const li = el('li', null, el('b', { textContent: niceOption(o) }), el('span', { textContent: `${o.yes} 人${o.maybe ? `，${o.maybe} 人可能` : ''}` }));
    if (state.me.admin) li.append(el('button', { type: 'button', className: 'link', textContent: '直接決定', ariaLabel: `直接決定 ${niceOption(o)}`, onclick: () => decide(o) }));
    list.append(li);
  }
}

function whoText(o) { return [o.yesNames.length ? `有空：${o.yesNames.join('、')}` : '', o.maybeNames.length ? `可能：${o.maybeNames.join('、')}` : ''].filter(Boolean).join('　'); }
// 每天一條時間軸，色塊的位置和長短就是實際的幾點幾分
function renderTimeline() {
  const { options } = state.results, { from, to } = state.settings, span = to - from;
  const place = (n, a, b) => { n.style.left = `${(a - from) / span * 100}%`; if (b) n.style.width = `${(b - a) / span * 100}%`; return n; };
  const step = [60, 120, 180, 240].find((n) => span / n <= 6) || 240, marks = [];
  for (let t = Math.ceil(from / 60) * 60; t <= to; t += step) marks.push(t);
  const days = new Map(byDay(options));
  $('timePick').textContent = '點日期看每個人的時間，點色塊看有誰。';
  $('timeline').replaceChildren(
    el('div', { className: 'line axis', ariaHidden: 'true' }, el('span'), el('div', { className: 'track' }, ...marks.map((t) => place(el('span', { textContent: hm(t) }), t)))),
    ...[...days.keys()].flatMap((d) => [el('div', { className: 'line' }, dayHead(d),
      el('div', { className: 'track' }, ...marks.map((t) => place(el('i'), t)), ...(days.get(d) || []).map((o) => {
        const text = `${niceOption(o)}。${whoText(o)}`;
        const b = place(el('button', { type: 'button', className: `block ${o.yes ? '' : 'maybe'}`, title: text, ariaLabel: text, textContent: (o.to - o.from) / span < 0.05 ? '' : o.yes || `(${o.maybe})`,
          onclick: () => { $('timePick').textContent = text; } }), o.from, o.to);
        if (o.yes) b.style.background = shade(o.yes);
        return b;
      }))), ...(opened.has(d) ? personRows(d) : [])]));
  function dayHead(d) {
    const b = el('button', { type: 'button', className: 'line-day', ariaLabel: `${niceDate(d)}，看每個人的時間`, onclick: () => { if (!opened.delete(d)) opened.add(d); renderTimeline(); $('timeline').querySelector(`[data-open="${d}"]`)?.focus(); } }, ...headText(d));
    b.dataset.open = d; b.setAttribute('aria-expanded', opened.has(d));
    return b;
  }
  function personRows(d) {
    return state.results.filled.filter((p) => p.slots.some((x) => x.date === d)).map((p) => el('div', { className: 'line person' }, el('span', { textContent: p.name, title: p.name }),
      el('div', { className: 'track' }, ...p.slots.filter((x) => x.date === d).map((x) => place(el('span', { className: `own ${x.state}`, textContent: `${hm(x.from)}–${hm(x.to)}`, title: `${hm(x.from)}–${hm(x.to)} ${STATE_NAMES[x.state]}` }), x.from, x.to)))));
  }
}
function decide(o) {
  const f = $('decideForm').elements;
  $('decideDate').textContent = `${niceDate(o.date)}，${o.names ? `${o.names.length} 票` : `${o.yes} 人有空`}。可以縮短成實際聚會的時間。`;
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
  if (!list.length) body.append(el('p', { textContent: r.voteOnly ? '沒有填時間，只有投票。' : '沒有選任何有空的時間。' }));
  const voted = (state.settings.vote?.options || []).filter((o) => (r.choices || []).includes(o.id));
  if (voted.length) body.append(el('p', { textContent: `投票：${voted.map(niceOption).join('、')}` }));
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
    : s.vote ? '投票開始了，勾選你可以參加的時間。'
    : !state.open ? '填寫已經截止，等管理員公布時間。'
    : s.deadline ? `選出你有空的時間，${niceDate(s.deadline)}截止。` : '選出你有空的時間。';
  $('final').hidden = !s.final;
  if (s.final) {
    $('final').replaceChildren(document.createTextNode('聚會時間'), el('strong', { textContent: niceOption(s.final) }));
    if (state.me.admin) $('final').append(el('button', { type: 'button', textContent: s.vote ? '取消決定，繼續投票' : '取消決定，重新開放', onclick: () => act(() => api('final', { clear: true })) }));
  }
  $('steps').hidden = !ready;
  [...$('steps').children].forEach((n, i) => { n.className = i + 1 < phase() ? 'done' : ''; if (i + 1 === phase()) n.setAttribute('aria-current', 'step'); else n.removeAttribute('aria-current'); });
  $('fill').hidden = !ready || phase() > 1; $('results').hidden = !ready;
  $('save').disabled = !state.open; $('note').disabled = !state.open;
  if (ready) { if (phase() === 1) renderFill(); renderVote(); renderResults(); }
  renderAdmin();
}

async function refresh() {
  const keep = dirty ? { slots, note: $('note').value, name: $('guestName').value } : null;
  const vote = voteDirty ? { picks, name: $('voteName').value } : null;
  state = await api('state');
  loadMine(); loadVote();
  if (vote && phase() === 2) { const ids = state.settings.vote.options.map((o) => o.id); picks = new Set([...vote.picks].filter((x) => ids.includes(x))); $('voteName').value = vote.name; voteDirty = true; }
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
  if ((dirty || voteDirty) && !await ask('你填的還沒儲存，要先離開去登入嗎？', '去登入')) return;
  dirty = voteDirty = false;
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
  if ((dirty || voteDirty) && !await ask('你填的還沒儲存，確定要登出嗎？', '登出')) return;
  dirty = voteDirty = false;
  localStorage.removeItem(TOKEN_KEY);
  act(async () => {}, '已登出，現在是訪客模式。');
};
$('note').oninput = markDirty;
$('guestName').oninput = markDirty;
$('save').onclick = async () => {
  if (state.me.guest && !$('guestName').value.trim()) { say('請先填你的名字，大家才知道是誰。', true); $('guestName').focus(); return; }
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
addEventListener('beforeunload', (e) => { if (dirty || voteDirty) e.preventDefault(); });

async function start() {
  say('連線中…');
  $('retry').hidden = true;
  try {
    server = server || await findServer(); tellAnimals(server);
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
  } catch (e) { say(e.message, true); $('retry').hidden = false; if (!server) tellAnimals(null); }
}
$('retry').onclick = start;
snow();
takeLoginResult();
start();

// 背景音樂：按了才播，切到別的分頁會先暫停
{
  const b = $('music'); let song, on = false;
  const show = () => { b.setAttribute('aria-pressed', on); b.textContent = on ? '♪ 音樂開' : '♪ 音樂關'; };
  const play = () => song.play().catch(() => { on = false; show(); });
  b.onclick = () => { if (!song) { song = new Audio('music.m4a'); song.loop = true; song.volume = 0.5; song.onerror = () => { on = false; song = null; show(); }; } on = !on; show(); if (on) play(); else song.pause(); };
  document.addEventListener('visibilitychange', () => { if (on) { if (document.hidden) song.pause(); else play(); } });
}
