import { ACTIONS, FACILITIES, END_YEAR, SURGE, actionById, sunkList, newSim, act, step } from './model.js';
import { INFO, TERMS } from './info.js';

const $ = s => document.querySelector(s), page = $('#page'), lab = $('#lab'), side = $('#side'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const term = t => `<button type="button" class="term" data-term="${t}">${t}</button>`;
const KEY = 'sea-level-lab:v1';
const STEPS = [['예상하기', 5], ['실험 1', 8], ['실험 2', 8], ['비교하기', 7], ['정리·제출', 10]];
const EXP = {
  1: { title: '실험 1 · 화석 연료를 많이 쓰는 미래', color: '#b83a22', short: '많이 쓰는 미래' },
  2: { title: '실험 2 · 화석 연료를 줄이는 미래', color: '#0b6b57', short: '줄이는 미래' },
};
const CARDS = ['화석 연료를 많이 써요', '온실가스가 늘어나요', '지구의 기온이 올라가요', '육지의 얼음이 녹고, 바닷물의 부피가 늘어나요', '해수면이 높아져요', '바닷가 시설이 물에 잠겨요'];
const DECK = [3, 0, 5, 1, 4, 2];
const uid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- 기록 보관 ---------- */
const blank = () => ({ id: uid(), rev: 0, joined: false, cls: 0, num: 0, code: '', stage: 1, predict: '', predictWhy: '', exp1: null, exp2: null, compare: '', cards: null, slots: [], learned: '', me: '', society: '', submitCount: 0, pending: false, sims: {}, free: [] });
let R = blank(), canStore = true;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.id) R = { ...R, ...s }; } catch { }
function keep() { try { localStorage.setItem(KEY, JSON.stringify(R)); canStore = true; } catch { canStore = false; } }
addEventListener('pagehide', keep);

/* ---------- 서버로 보내기 ---------- */
let sending = null, queued = false, state = '';
async function post(path, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal });
    const j = await r.json().catch(() => null);
    return r.ok && j?.ok ? j : { error: j?.error || 'net' };
  } catch { return { error: 'net' }; } finally { clearTimeout(t); }
}
const pack = () => { const e = x => x && { actions: x.actions, E: x.E, year: x.year, T: x.T, S: x.S, sunk: x.sunk, saw: x.saw, why: x.why };
  return { stage: R.stage, predict: R.predict, predictWhy: R.predictWhy, exp1: e(R.exp1), exp2: e(R.exp2), compare: R.compare, cards: R.cards, learned: R.learned, me: R.me, society: R.society }; };
async function save(submit = false) {
  R.pending = true; keep();
  if (!R.code) { state = 'local'; who(); return { error: 'nocode' }; }
  if (sending) { if (!submit) { queued = true; return; } await sending; }
  state = 'busy'; who();
  const body = { code: R.code, id: R.id, cls: R.cls, num: R.num, rev: ++R.rev, submit, record: pack() }; keep();
  sending = post('save', body); const r = await sending; sending = null;
  if (r.ok) { R.pending = queued; R.submitCount = r.submitCount; state = 'ok'; } else state = 'bad';
  keep(); who();
  if (queued) { queued = false; save(); }
  return r;
}
addEventListener('online', () => { if (R.joined && R.pending && R.code) save(); });

/* ---------- 공통 화면 ---------- */
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); }
function open(html, wide) { dlg.innerHTML = html; dlg.style.width = wide ? '' : 'min(600px,94vw)'; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const close = () => dlg.open && dlg.close();
document.addEventListener('click', e => {
  const t = e.target.closest('[data-term]'); if (t) { e.preventDefault(); const d = t.dataset.term; if (dlg.open) toast(`${d}: ${TERMS[d]}`); else open(`<h2>${d}</h2><p>${TERMS[d]}</p><div class="end" style="margin-top:14px"><button class="go" data-close>알겠어요</button></div>`); }
  if (e.target.closest('[data-close]')) close();
  if (e.target.closest('[data-go]')) go(+e.target.closest('[data-go]').dataset.go);
});
const bind = (root, sel, key, obj = R) => { const el = root.querySelector(sel); if (el) el.addEventListener('input', () => { obj[key] = el.value; keep(); }); };
function who() {
  const msg = { busy: '저장하는 중', ok: '✓ 저장했어요', bad: '아직 보내지 못했어요', local: '이 기기에만 저장 중' }[state] || '';
  $('#who').innerHTML = R.joined ? `<span>4-${R.cls} ${R.num}번</span><span id="sv" class="${state === 'bad' ? 'bad' : ''}">${canStore ? msg : '브라우저 저장이 막혀 있어요'}</span>${state === 'bad' ? '<button id="again" type="button">다시 보내기</button>' : ''}<button id="menu" type="button">메뉴</button>` : '';
  $('#again')?.addEventListener('click', () => save()); $('#menu')?.addEventListener('click', menu);
}
function menu() {
  open(`<h2>메뉴</h2><div class="slots deck"><button data-m="free">🔬 자유 실험 (빨리 끝냈을 때)</button><button data-m="ice">🧊 얼음 비교 실험 (빨리 끝냈을 때)</button><button data-m="print">🖨️ 내 기록 인쇄하거나 PDF로 저장</button><button data-m="wipe">🗑️ 내 기록 모두 지우기</button></div><div class="end" style="margin-top:14px"><button data-close>닫기</button></div>`);
  dlg.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { close(); ({ free: () => go(6), ice, print: doPrint, wipe })[b.dataset.m](); });
}
function wipe() {
  open(`<h2>내 기록을 모두 지울까요?</h2><p>이 크롬북에 있는 실험 결과와 쓴 글이 모두 사라져요. 되돌릴 수 없어요.${R.rev ? '<br>선생님께 이미 저장된 기록은 지워지지 않아요.' : ''}</p><div class="end" style="margin-top:16px"><button data-close>지우지 않기</button><button id="yes" style="color:var(--more)">모두 지우기</button></div>`);
  $('#yes').onclick = () => { stopPlay(); R = blank(); state = ''; keep(); close(); go(1); };
}
const done = n => [R.predict, R.exp1, R.exp2, R.compare, R.submitCount][n - 1];
function head() {
  $('#steps').innerHTML = STEPS.map(([n, m], i) => `<button type="button" data-go="${i + 1}" class="${done(i + 1) ? 'ok' : ''}" ${R.stage === i + 1 && !free ? 'aria-current="step"' : ''} ${R.joined ? '' : 'disabled'}><b>${done(i + 1) ? '✓' : i + 1}</b>${n}<small>${m}분</small></button>`).join('');
  who();
}
let free = false;
function go(n) {
  stopPlay(); hidePop(); free = n === 6; if (!free) R.stage = n; keep(); head();
  const inLab = n === 2 || n === 3 || free;
  page.hidden = inLab; lab.hidden = !inLab;
  if (inLab) openLab(free ? 'free' : n - 1); else { view?.stop(); [intro, , , compare, finish][n - 1](); page.scrollTop = 0; }
}

/* ---------- 1. 들어가기·예상하기 ---------- */
function intro() {
  if (!R.joined) {
    page.innerHTML = `<div class="wrap"><h2>바다가 높아져요!</h2><p class="lead">우리가 쓰는 에너지가 바다를 어떻게 바꿀까요? 상상 속 바닷가 도시 <b>푸른시</b>의 미래를 2100년까지 실험해 봅시다.</p>
    <form class="box" id="f" style="max-width:560px"><h3>들어가기</h3><div class="two"><label class="f">4학년 몇 반인가요?<input id="c" type="number" min="1" max="15" inputmode="numeric" required></label><label class="f">몇 번인가요?<input id="n" type="number" min="1" max="40" inputmode="numeric" required></label></div>
    <label class="f">수업 코드<input id="k" type="text" autocomplete="off" maxlength="50" placeholder="선생님이 알려 주신 코드"></label><p class="hint">이름은 쓰지 않아요.</p><p class="err" id="er" role="alert"></p><div class="end"><button type="button" id="solo" hidden>저장 없이 시작하기</button><button class="go" id="in">실험실 들어가기</button></div></form></div>`;
    const read = () => { const c = +$('#c').value, n = +$('#n').value; if (!(Number.isInteger(c) && c >= 1 && c <= 15 && Number.isInteger(n) && n >= 1 && n <= 40)) { $('#er').textContent = '반과 번호를 확인해 주세요.'; return null; } return { cls: c, num: n }; };
    const enter = (w, code) => { Object.assign(R, w, { code, joined: true }); if (code) save(); else { state = 'local'; keep(); } go(1); };
    $('#f').onsubmit = async e => { e.preventDefault(); const w = read(); if (!w) return; const code = $('#k').value.trim(); if (!code) { $('#er').textContent = '수업 코드를 써 주세요.'; return; }
      $('#in').disabled = true; $('#er').textContent = ''; const r = await post('join', { code }); if (!$('#in')) return; $('#in').disabled = false;
      if (r.ok) return enter(w, code);
      $('#er').textContent = r.error === 'code' ? '수업 코드가 달라요. 다시 확인해 주세요.' : r.error === 'setup' ? '저장 기능이 아직 준비되지 않았어요. 선생님께 말씀드려요.' : '인터넷에 연결하지 못했어요. 다시 눌러 보세요.';
      if (r.error !== 'code') $('#solo').hidden = false; };
    $('#solo').onclick = () => { const w = read(); if (w) enter(w, ''); };
    return;
  }
  page.innerHTML = `<div class="wrap"><h2>어떻게 될지 예상해 봅시다</h2><p class="lead">석유, 석탄 같은 ${term('화석 연료')}를 지금보다 훨씬 많이 쓰면 2100년 바다는 어떻게 될까요?</p>
  <div class="box"><fieldset class="opts"><legend style="font-weight:700;margin-bottom:8px">${term('해수면')}은 어떻게 될까요?</legend>${['많이 높아져요', '조금 높아져요', '그대로예요', '낮아져요'].map(o => `<label><input type="radio" name="p" value="${o}" ${R.predict === o ? 'checked' : ''}>${o}</label>`).join('')}</fieldset>
  <label class="f">그렇게 생각한 까닭<textarea id="pw" maxlength="200" placeholder="왜냐하면 ~">${esc(R.predictWhy)}</textarea></label></div>
  <div class="box"><h3>실험하는 방법</h3><p>1. 오른쪽 버튼으로 푸른시의 모습을 바꿔요.<br>2. <b>2100년까지 재생</b>을 누르고 바다와 시설을 지켜봐요.<br>3. <b>이 결과 기록하기</b>를 누르고 본 것과 까닭을 써요.<br>도시는 손가락이나 마우스로 끌어 돌려 볼 수 있어요. 물체를 누르면 설명이 나와요.</p></div>
  <div class="end"><button class="go" id="nx">실험 1 시작하기</button></div></div>`;
  page.querySelectorAll('[name=p]').forEach(i => i.onchange = () => { R.predict = i.value; keep(); head(); });
  bind(page, '#pw', 'predictWhy');
  $('#nx').onclick = () => { if (!R.predict) return toast('예상을 하나 골라 주세요.'); save(); go(2); };
}

/* ---------- 그래프 ---------- */
function chart(lines, h = 160, w = 370) {
  const L = 34, Rr = 10, T = 18, B = 24, X = y => L + (y - 2025) / 75 * (w - L - Rr), Y = s => h - B - s / 90 * (h - T - B);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="연도별 해수면 꺾은선 그래프">${[0, 30, 60, 90].map(v => `<line x1="${L}" x2="${w - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5e4ea"/><text x="${L - 5}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`).join('')}<text x="2" y="12">cm</text>${[2025, 2050, 2075, 2100].map(v => `<text x="${X(v)}" y="${h - 6}" text-anchor="${v === 2100 ? 'end' : 'middle'}">${v}</text>`).join('')}
  ${lines.map(l => { const e = l.s.at(-1); return `<polyline fill="none" stroke="${l.c}" stroke-width="${l.thin ? 2.5 : 4}" stroke-linejoin="round" ${l.dash ? 'stroke-dasharray="8 5"' : ''} points="${l.s.map(([y, s]) => X(y).toFixed(1) + ',' + Y(s).toFixed(1)).join(' ')}"/><circle cx="${X(e[0])}" cy="${Y(e[1])}" r="${l.thin ? 3 : 5}" fill="${l.c}"/>${l.t ? `<text x="${X(e[0]) - 8}" y="${Y(e[1]) + (l.below ? 21 : -9)}" text-anchor="${X(e[0]) > w * .4 ? 'end' : 'start'}" style="fill:${l.c};font-weight:700">${esc(l.t)}</text>` : ''}`; }).join('')}</svg>`;
}

/* ---------- 실험실 ---------- */
let view = null, view3 = null, view2 = null, which = 1, sim = null, playing = null, plan = null, storming = false;
async function ensure() {
  if (view) return;
  let want2 = false; try { want2 = localStorage.getItem(KEY + ':flat') === '1'; } catch { }
  if (!want2) { try { await make3(); } catch (e) { console.warn(e); toast('이 크롬북에서는 간단 그림으로 보여 줄게요.'); $('#bFlat').hidden = true; } }
  if (!view3) await use(true); else await use(false);
}
async function make3() { const m = await import('./scene3d.js'); view3 = m.create3D($('#cv'), $('#labels'), showPop); $('#cv').addEventListener('lost3d', () => { toast('간단 그림으로 바꿨어요.'); use(true); }); }
async function use(flat) {
  if (flat && !view2) view2 = (await import('./scene2d.js')).create2D($('#flat'));
  if (!flat && !view3) await make3();
  view?.stop(); view?.cancelStorm(); storming = false; view = flat ? view2 : view3;
  $('#flat').hidden = !flat; $('#cv').hidden = $('#labels').hidden = flat; $('#bHome').hidden = $('#bGas').hidden = flat; $('#gasNote').hidden = flat || $('#bGas').getAttribute('aria-pressed') !== 'true'; $('#bFlat').setAttribute('aria-pressed', flat);
  if (sim) { view.update(sim, true); timeBar(); } if (!lab.hidden) view.start();
}
$('#bHome').onclick = () => view.home();
$('#bGas').onclick = e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); view.gas(on); $('#gasNote').hidden = !on; };
$('#bFlat').onclick = async () => { const f = view.kind === '3d'; hidePop(); try { await use(f); try { localStorage.setItem(KEY + ':flat', f ? '1' : '0'); } catch { } } catch { toast('이 크롬북에서는 3D를 볼 수 없어요.'); await use(true); } };
function showPop(id, x = 0, y = 0) { if (!id) return hidePop(); const p = $('#pop'), [t, d] = INFO[id]; p.innerHTML = `<h3>${t}</h3><p>${d}</p>`; p.hidden = false; const w = $('#stage'); p.style.left = Math.max(8, Math.min(x + 14, w.clientWidth - 300)) + 'px'; p.style.top = Math.max(8, Math.min(y + 14, w.clientHeight - p.offsetHeight - 8)) + 'px'; }
function hidePop() { $('#pop').hidden = true; }

async function openLab(k) {
  which = k; plan = null; sim = R.sims[k] ||= newSim();
  side.innerHTML = sideHtml(); wireSide(); hud(); timeBar();
  await ensure(); if (lab.hidden || which !== k) return;
  view.cancelStorm(); storming = false; view.update(sim, true); view.start(); timeBar();
}
const group = kind => `<div class="acts ${kind}"><h3>${kind === 'more' ? '화석 연료를 더 써요' : '화석 연료를 덜 써요'}</h3>${ACTIONS.filter(a => a.kind === kind).map(a => `<button type="button" data-a="${a.id}"><i>${a.icon}</i><span>${a.name}</span><em></em></button>`).join('')}</div>`;
function sideHtml() {
  const t = which === 'free'
    ? `<div class="row" style="justify-content:space-between"><h2>자유 실험</h2><button type="button" id="back">원래 활동으로</button></div><p class="mission">언제부터 줄이는지에 따라 달라질까요?</p><div class="row"><button type="button" id="now" style="flex:1">지금부터 줄이기</button><button type="button" id="late" style="flex:1">2050년부터 줄이기</button></div><div id="ch"></div>`
    : `<h2 class="t${which}">${EXP[which].title}</h2><p class="mission">${which === 1 ? `<b>빨간 버튼</b>을 누르고 2100년까지 가 봐요.` : `<b>초록 버튼</b>을 누르고 2100년까지 가 봐요.`}</p>`;
  return t + (which === 2 ? group('less') + group('more') : group('more') + group('less')) + `<div class="meter"><span>배출 점수</span><div class="bar"><i></i></div><span id="ev"></span></div>` + (which === 'free' ? '' : `<div id="ch"></div><button type="button" class="go" id="rec">이 결과 기록하기</button>`);
}
function wireSide() {
  side.querySelectorAll('[data-a]').forEach(b => b.onclick = () => press(b.dataset.a));
  $('#rec')?.addEventListener('click', record);
  $('#back')?.addEventListener('click', () => go(R.stage));
  const run = (year, name) => { if (storming) return; if (sim.year > 2025) R.free = R.free.filter(f => f.t !== name); restart(); plan = { year, name }; if (year === 2025) doPlan(); play(); };
  $('#now')?.addEventListener('click', () => run(2025, '지금부터')); $('#late')?.addEventListener('click', () => run(2050, '2050년부터'));
}
function doPlan() { ['renew', 'renew', 'ev', 'ev', 'transit', 'save'].forEach(id => act(sim, id)); plan.did = true; toast(`${sim.year}년, 화석 연료를 줄이기 시작했어요.`); changed(); }
function press(id) {
  if (storming) return;
  const r = act(sim, id);
  if (r === 'end') return toast('2100년이 되었어요. 다시 시작을 누르면 새로 실험할 수 있어요.');
  if (r === 'max') return toast('배출 점수가 가장 높은 100이라 더 늘릴 수 없어요.');
  if (r === 'min') return toast('배출 점수가 가장 낮은 0이라 더 줄일 수 없어요.');
  if (id === 'waste') toast('불을 켜 두면 전기를 더 만들어야 해요.');
  if (id === 'forest') toast('나무가 이산화 탄소를 흡수해요.');
  changed();
}
function changed(jump) { keep(); view?.update(sim, jump); hud(); }
let shown = null;
function hud() {
  const now = sunkList(sim.S), up = Math.max(0, sim.S - 7);
  $('#hud').innerHTML = `<div class="y">연도<b>${sim.year}년</b></div><div>🌡️ 기온 상승<b>+${sim.T.toFixed(1)}℃</b></div><div>🌊 해수면<b>+${sim.S.toFixed(0)}cm</b></div><div>⚠️ 잠긴 시설<b>${now.length}곳 / ${FACILITIES.length}곳</b></div>`;
  const y = v => 98 - v * .6; // 140cm 어린이와 견주기
  $('#kid').innerHTML = `<svg viewBox="0 0 110 104" aria-hidden="true"><g fill="#e0803c"><circle cx="38" cy="${y(128)}" r="8"/><rect x="28" y="${y(113)}" width="20" height="33" rx="7"/><rect x="29" y="${y(62)}" width="7" height="37" rx="3"/><rect x="40" y="${y(62)}" width="7" height="37" rx="3"/></g><rect x="0" y="${y(up)}" width="110" height="${up * .6}" fill="#2f9fc4" opacity=".6"/><line x1="0" x2="110" y1="98" y2="98" stroke="#12324a" stroke-width="2"/><line x1="66" x2="66" y1="${y(140)}" y2="98" stroke="#12324a"/><text x="70" y="24" font-size="13" fill="#12324a">140cm</text></svg>2025년보다<br><b>${up.toFixed(0)}cm</b> 높아요`;
  side.querySelectorAll('[data-a]').forEach(b => { const n = sim.actions[b.dataset.a] || 0, e = b.querySelector('em'); e.textContent = n; e.hidden = !n; e.title = `${n}번 눌렀어요`; });
  $('.bar i').style.left = sim.E + '%'; $('#ev').textContent = sim.E;
  const lines = [];
  if (which === 'free') R.free.forEach((f, i) => lines.push({ s: f.s, c: i ? '#8a4fc0' : '#0b6b57', thin: 1, dash: 1, t: `${f.t} ${f.s.at(-1)[1].toFixed(0)}cm`, below: f.t === '지금부터' }));
  if (which === 2 && R.exp1) lines.push({ s: R.exp1.series, c: EXP[1].color, thin: 1, dash: 1, t: '실험 1' });
  lines.push({ s: sim.series, c: which === 'free' ? '#0d6e8c' : EXP[which].color, below: which !== 1 });
  $('#ch').innerHTML = chart(lines, 140);
}
function timeBar() {
  const end = sim.year >= END_YEAR, on = !!playing, slow = view?.kind === '2d';
  $('#time').innerHTML = `<button type="button" class="go" id="pl" ${end || storming ? 'disabled' : ''}>${on ? '❚❚ 멈춤' : '▶ 2100년까지 재생'}</button><button type="button" id="st" ${end || on || storming ? 'disabled' : ''}>5년 지나기</button><button type="button" id="re" ${storming ? 'disabled' : ''}>↺ 다시 시작</button><button type="button" id="ty" ${on || storming ? 'disabled' : ''}>🌀 태풍 오는 날</button><span id="why">${end ? '2100년이 되었어요!' : '실제 예측은 더 복잡하며 범위로 나타냅니다.'}</span>`;
  $('#pl').onclick = () => on ? stopPlay() : play(); $('#st').onclick = () => tick(); $('#re').onclick = () => { restart(); timeBar(); }; $('#ty').onclick = typhoon;
}
function restart() { stopPlay(); plan = null; view?.cancelStorm(); storming = false; sim = R.sims[which] = newSim(); changed(true); }
function tick() {
  if (plan && !plan.did && sim.year >= plan.year) doPlan();
  const before = sunkList(sim.S); if (!step(sim)) return;
  changed(); const fresh = sunkList(sim.S).filter(n => !before.includes(n)); if (fresh.length) toast(`${sim.year}년, ${fresh.join('·')}${/[가-힣]$/.test(fresh.at(-1)) && (fresh.at(-1).charCodeAt(fresh.at(-1).length - 1) - 44032) % 28 ? '이' : '가'} 물에 잠겼어요.`);
  if (sim.year >= END_YEAR) { if (plan) { R.free = [...R.free.filter(f => f.t !== plan.name), { t: plan.name, s: sim.series }]; keep(); hud(); } stopPlay(); }
  timeBar();
}
function play() { if (playing || sim.year >= END_YEAR) return; hidePop(); playing = setInterval(tick, 2000); tick(); timeBar(); }
function stopPlay() { if (playing) { clearInterval(playing); playing = null; if (sim) timeBar(); } }
function typhoon() {
  storming = true; timeBar(); hidePop(); const s = sim, a = sunkList(s.S), b = sunkList(s.S + SURGE), k = which;
  toast('태풍이 와요! 바닷물이 잠깐 더 높아져요.');
  view.storm(() => { storming = false; timeBar(); if (lab.hidden || which !== k) return;
    open(`<h2>태풍이 지나갔어요</h2><p>평소에 잠겨 있던 시설은 <b>${a.length}곳</b>, 태풍 때 물이 들어온 시설은 <b>${b.length}곳</b>이에요.</p><p style="margin-top:6px">${b.length ? '태풍 때 물이 들어온 곳: ' + b.join(', ') : ''}</p><p class="hint" style="margin-top:8px">같은 태풍이라도 해수면이 높을수록 바닷물이 더 안쪽까지 들어와요. (태풍 때 ${SURGE}cm 더 높아진다고 정한 가상 실험이에요.)</p><div class="end" style="margin-top:14px"><button class="go" data-close>알겠어요</button></div>`); });
}
/* 기록하기 */
const did = a => Object.entries(a).map(([k, n]) => `${actionById[k].name} ${n}번`).join(', ') || '누른 버튼 없음';
const facts = e => `<table class="facts"><tr><th>한 일</th><td>${did(e.actions)}</td></tr><tr><th>연도</th><td>${e.year}년</td></tr><tr><th>기온 상승</th><td>+${e.T.toFixed(1)}℃</td></tr><tr><th>해수면</th><td>+${e.S.toFixed(0)}cm</td></tr><tr><th>잠긴 시설</th><td>${e.sunk.length ? e.sunk.join(', ') : '없음'}</td></tr></table>`;
async function record() {
  if (storming) return; stopPlay();
  const n = which, old = R['exp' + n];
  const warn = sim.year < END_YEAR ? `아직 ${sim.year}년이에요. 2100년까지 가 보고 기록하면 두 실험을 비교하기 좋아요.` : n === 1 && sim.S < 58 ? '화석 연료를 많이 쓰는 실험인데 배출 점수가 높지 않았어요. 다시 해 볼까요?' : n === 2 && sim.S > 57 ? '화석 연료를 줄이는 실험인데 배출 점수가 낮지 않았어요. 다시 해 볼까요?' : '';
  const photo = await view.photo().catch(() => '');
  const e = { actions: { ...sim.actions }, E: sim.E, year: sim.year, T: sim.T, S: sim.S, sunk: sunkList(sim.S), series: sim.series.map(p => [...p]), photo, saw: old?.saw || '', why: old?.why || '' };
  open(`<h2>${EXP[n].title}</h2>${warn ? `<p class="err">${warn}</p>` : ''}<div class="rec"><div>${photo ? `<img class="shot" src="${photo}" alt="실험 장면">` : ''}${facts(e)}</div><div><label class="f">본 것<textarea id="sw" maxlength="200" placeholder="${n === 1 ? '화석 연료를 많이 썼더니 ~' : '화석 연료를 줄였더니 ~'}">${esc(e.saw)}</textarea></label><label class="f">그렇게 된 까닭<textarea id="wy" maxlength="200" placeholder="온실가스가 ~ 때문에 ~">${esc(e.why)}</textarea></label><p class="hint">바다, 빙하, 시설이 어떻게 달라졌는지 떠올려 봐요.</p></div></div><div class="end" style="margin-top:12px"><button data-close>더 실험하기</button><button class="go" id="ks">${n === 1 ? '기록하고 실험 2로' : '기록하고 비교하기로'}</button></div>`, true);
  bind(dlg, '#sw', 'saw', e); bind(dlg, '#wy', 'why', e);
  $('#ks').onclick = () => { R['exp' + n] = e; close(); save(); if (!canStore) { e.photo = ''; keep(); } go(n + 2); };
}

/* ---------- 4. 비교하기 ---------- */
function compare() {
  const a = R.exp1, b = R.exp2;
  const col = (e, n) => `<div class="box"><h3 class="t${n}">${EXP[n].short}</h3>${e ? `${e.photo ? `<img class="shot" src="${e.photo}" alt="${EXP[n].short} 장면">` : ''}${facts(e)}` : `<p>아직 기록이 없어요.</p><button data-go="${n + 1}">실험 ${n} 하러 가기</button>`}</div>`;
  page.innerHTML = `<div class="wrap"><h2>두 미래를 비교해 봅시다</h2>${a && b && a.year !== b.year ? `<p class="err">두 실험의 연도가 달라요(${a.year}년, ${b.year}년). 같은 연도까지 실험하면 더 정확하게 비교할 수 있어요.</p>` : ''}<div class="two">${col(a, 1)}${col(b, 2)}</div>
  ${a || b ? `<div class="box"><h3>해수면은 어떻게 달라졌나요?</h3>${chart([a && { s: a.series, c: EXP[1].color, t: `실험 1  ${a.S.toFixed(0)}cm` }, b && { s: b.series, c: EXP[2].color, dash: 1, t: `실험 2  ${b.S.toFixed(0)}cm`, below: 1 }].filter(Boolean), 230, 760)}
  <p style="margin-top:8px"><b>잘 살펴봐요.</b> 화석 연료를 줄인 미래에서도 해수면은 <b>내려가지 않았어요.</b> 바다와 빙하는 천천히 변해서, 이미 데워진 영향이 오래 이어지거든요. 하지만 <b>높아지는 빠르기</b>는 달라졌어요.</p><p class="hint" style="margin-top:6px">실제 예측은 더 복잡하며 범위로 나타냅니다. 해수면은 1995~2014년 평균과 견준 값이에요.</p></div>` : ''}
  <div class="box"><label class="f">두 미래에서 같은 점과 다른 점은 무엇인가요?<textarea id="cp" maxlength="200" placeholder="두 미래 모두 ~. 하지만 실험 2에서는 ~">${esc(R.compare)}</textarea></label></div>
  <div class="end"><button class="go" id="nx">정리하고 제출하기</button></div></div>`;
  bind(page, '#cp', 'compare'); $('#nx').onclick = () => { save(); go(5); };
}

/* ---------- 5. 정리·제출 ---------- */
function finish() {
  page.innerHTML = `<div class="wrap"><h2>알게 된 점을 정리해 봅시다</h2><div class="box"><h3>원인과 결과를 순서대로 놓아 봐요</h3><p class="hint">카드를 누르면 빈칸에 차례로 들어가요. 놓은 카드를 누르면 다시 나와요.</p><div class="two" style="margin-top:10px"><div class="deck" id="dk"></div><div class="slots" id="sl"></div></div><div class="end" style="margin-top:10px"><span id="cm" style="font-weight:700;margin-right:auto" role="status"></span><button id="ck">순서 확인하기</button></div></div>
  <div class="box"><label class="f">오늘 알게 된 점<textarea id="l" maxlength="250" placeholder="화석 연료를 많이 쓰면 ~">${esc(R.learned)}</textarea></label><div class="two"><label class="f">내가 실천할 일<textarea id="m" maxlength="200" placeholder="나는 ~">${esc(R.me)}</textarea></label><label class="f">사회가 함께 할 일<textarea id="s" maxlength="200" placeholder="우리 사회는 ~">${esc(R.society)}</textarea></label></div><p>미래는 정해져 있지 않아요. 함께 선택하면 바다가 높아지는 빠르기를 늦출 수 있어요.</p></div>
  <div class="box"><h3>제출하기</h3><div id="sb"></div></div></div>`;
  bind(page, '#l', 'learned'); bind(page, '#m', 'me'); bind(page, '#s', 'society');
  const draw = () => {
    $('#dk').innerHTML = DECK.filter(i => !R.slots.includes(i)).map(i => `<button type="button" data-c="${i}">${CARDS[i]}</button>`).join('') || '<p class="hint">카드를 모두 놓았어요. 순서를 확인해 봐요.</p>';
    $('#sl').innerHTML = CARDS.map((_, k) => { const i = R.slots[k]; return `<button type="button" data-s="${k}" class="${i === undefined ? '' : 'full'}" ${i === undefined ? 'disabled' : ''}><b>${k + 1}</b>${i === undefined ? '' : CARDS[i]}</button>`; }).join('');
    $('#dk').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { R.slots.push(+b.dataset.c); $('#cm').textContent = ''; keep(); draw(); });
    $('#sl').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { R.slots.splice(+b.dataset.s, 1); $('#cm').textContent = ''; keep(); draw(); });
    $('#ck').disabled = R.slots.length < 6;
  }; draw();
  $('#ck').onclick = () => { const right = R.slots.filter((c, k) => c === k).length; R.cards = { right, tries: (R.cards?.tries || 0) + 1, order: R.slots.map(i => i + 1).join('→') }; $('#cm').textContent = right === 6 ? '모두 맞았어요!' : `6장 가운데 ${right}장이 알맞은 자리에 있어요. 무엇이 먼저 일어날지 다시 생각해 봐요.`; save(); };
  submitBox();
}
const missing = () => [['예상', R.predict && R.predictWhy], ['실험 1 기록', R.exp1?.saw && R.exp1?.why], ['실험 2 기록', R.exp2?.saw && R.exp2?.why], ['비교하기', R.compare], ['원인과 결과 카드', R.cards], ['알게 된 점', R.learned], ['내가 실천할 일', R.me], ['사회가 할 일', R.society]].filter(x => !(typeof x[1] === 'string' ? x[1].trim() : x[1])).map(x => x[0]);
function submitBox(msg = '') {
  const el = $('#sb'); if (!el) return;
  el.innerHTML = `${msg}${R.submitCount ? `<p style="margin-bottom:8px"><b class="t2">✓ 선생님께 제출했어요.</b> 고친 내용이 있으면 다시 제출할 수 있어요.</p>` : ''}${R.code ? '' : `<label class="f" style="max-width:360px">수업 코드를 쓰면 제출할 수 있어요<input id="kc" type="text" maxlength="50" autocomplete="off"></label>`}<div class="end"><button id="pd">인쇄·PDF로 저장</button><button class="go" id="su">${R.submitCount ? '고쳐서 다시 제출하기' : '선생님께 제출하기'}</button></div>`;
  $('#pd').onclick = doPrint; $('#su').onclick = async () => {
    if (!R.code) { const code = $('#kc').value.trim(); if (!code) return toast('수업 코드를 써 주세요.'); const r = await post('join', { code }); if (!r.ok) return submitBox(`<p class="err">${r.error === 'code' ? '수업 코드가 달라요.' : '지금은 연결할 수 없어요. PDF로 저장해 두세요.'}</p>`); R.code = code; keep(); submitBox(); }
    preview(); };
}
const lineOf = (t, v) => `<tr><th>${t}</th><td>${v ? esc(v) : '<span class="err">빈칸</span>'}</td></tr>`;
function preview() {
  const m = missing(), x = (e, n) => e ? `<tr><th>실험 ${n}</th><td>${e.year}년, +${e.T.toFixed(1)}℃, 해수면 +${e.S.toFixed(0)}cm</td></tr>${lineOf('본 것', e.saw)}${lineOf('까닭', e.why)}` : `<tr><th>실험 ${n}</th><td><span class="err">기록 없음</span></td></tr>`;
  open(`<h2>이대로 제출할까요?</h2>${m.length ? `<p class="err">비어 있는 곳: ${m.join(', ')}</p><p class="hint">빈칸이 있어도 제출할 수 있어요.</p>` : '<p>빈칸 없이 모두 썼어요.</p>'}<table class="facts">${lineOf('예상', R.predict)}${lineOf('예상한 까닭', R.predictWhy)}${x(R.exp1, 1)}${x(R.exp2, 2)}${lineOf('비교', R.compare)}<tr><th>카드 순서</th><td>${R.cards ? `6장 가운데 ${R.cards.right}장 맞음` : '<span class="err">확인 안 함</span>'}</td></tr>${lineOf('알게 된 점', R.learned)}${lineOf('내가 할 일', R.me)}${lineOf('사회가 할 일', R.society)}</table><p id="se" role="alert"></p><div class="end"><button data-close>더 고치기</button><button class="go" id="ok">제출하기</button></div>`, true);
  $('#ok').onclick = async () => { const b = $('#ok'); b.disabled = true; b.textContent = '보내는 중'; const r = await save(true); if (!$('#ok')) return;
    if (r.ok) { open(`<h2>제출했어요!</h2><p>선생님께 기록이 잘 도착했어요. 시간이 남으면 더 실험해 봐요.</p><div class="end" style="margin-top:16px"><button id="ex1">🧊 얼음 비교 실험</button><button id="ex2">🔬 자유 실험</button><button class="go" data-close>마치기</button></div>`); $('#ex1').onclick = ice; $('#ex2').onclick = () => { close(); go(6); }; head(); submitBox(); }
    else { b.disabled = false; b.textContent = '다시 보내기'; $('#se').innerHTML = `<b class="err">${r.error === 'code' ? '수업 코드가 바뀌었어요. 선생님께 말씀드려요.' : '아직 보내지 못했어요. 쓴 글은 그대로 있어요.'}</b> 계속 안 되면 창을 닫고 <b>인쇄·PDF로 저장</b>을 눌러요.`; } };
}

/* ---------- 선택 활동: 얼음 비교 실험 ---------- */
function ice() {
  let t = 0, tm = null;
  const cup = (land, m) => { const base = 150, rise = land ? 34 * m : 0, y = base - rise, k = 1 - m, s = 52 * Math.sqrt(k);
    return `<svg viewBox="0 0 240 240"><rect x="30" y="${y}" width="180" height="${220 - y}" fill="#58b4d6"/>${land ? '<path d="M125 220 V108 H210 V220 Z" fill="#a98f6d"/>' : ''}${k > .02 ? (land ? `<rect x="${167 - s / 2}" y="${108 - s}" width="${s}" height="${s}" rx="6" fill="#f4fbff" stroke="#8fc6dc" stroke-width="3"/>` : `<rect x="${120 - s / 2}" y="${y - s * .1}" width="${s}" height="${s}" rx="6" fill="#f4fbff" stroke="#8fc6dc" stroke-width="3" opacity=".95"/>`) : ''}<line x1="22" x2="218" y1="${base}" y2="${base}" stroke="#b83a22" stroke-width="3" stroke-dasharray="7 5"/><path d="M30 40 V220 H210 V40" fill="none" stroke="#12324a" stroke-width="5" stroke-linejoin="round"/></svg>`; };
  open(`<h2>얼음 비교 실험</h2><p>어느 쪽 얼음이 녹을 때 물이 높아질까요? 먼저 예상하고 얼음을 녹여 봐요.</p><div class="cups" style="margin-top:10px"><div><b>물에 떠 있는 얼음</b><div id="c1"></div></div><div><b>받침 위에 있는 얼음</b><div id="c2"></div></div></div><p id="im" style="min-height:3em">빨간 점선은 처음 물 높이예요.</p><div class="end"><button data-close>닫기</button><button class="go" id="mt">얼음 녹이기</button></div>`, true);
  const d = () => { $('#c1').innerHTML = cup(false, t); $('#c2').innerHTML = cup(true, t); }; d();
  $('#mt').onclick = () => { clearInterval(tm); t = 0; $('#im').textContent = '얼음이 녹고 있어요.'; tm = setInterval(() => { if (!$('#c1')) return clearInterval(tm); t = Math.min(1, t + .02); d(); if (t >= 1) { clearInterval(tm); $('#im').innerHTML = '떠 있는 얼음은 이미 물을 밀어내고 있어서 녹아도 물 높이가 거의 그대로예요. 받침 위 얼음은 녹은 물이 새로 흘러들어 물이 높아져요. <b>육지 빙하가 바로 받침 위 얼음과 같아요.</b>'; $('#mt').textContent = '다시 녹이기'; } }, 80); };
}

/* ---------- 인쇄 ---------- */
async function doPrint() {
  const e = (x, n) => `<div><h2>실험 ${n}. ${EXP[n].short}</h2>${x ? `${x.photo ? `<img src="${x.photo}" alt="">` : ''}<p>${did(x.actions)}</p><p><b>${x.year}년</b> · 기온 +${x.T.toFixed(1)}℃ · 해수면 +${x.S.toFixed(0)}cm · 잠긴 시설: ${x.sunk.join(', ') || '없음'}</p><p><b>본 것</b></p><p class="w">${esc(x.saw)}</p><p><b>까닭</b></p><p class="w">${esc(x.why)}</p>` : '<p>기록 없음</p>'}</div>`;
  const w = (t, v) => `<h2>${t}</h2><p class="w">${esc(v)}</p>`;
  $('#print').innerHTML = `<h1>해수면 상승 실험 기록장 <small style="font-size:11pt">4학년 ${R.cls || '__'}반 ${R.num || '__'}번</small></h1>${w('예상: ' + (esc(R.predict) || '-'), R.predictWhy)}<div class="pr">${e(R.exp1, 1)}${e(R.exp2, 2)}</div>${w('두 미래의 같은 점과 다른 점', R.compare)}${w('알게 된 점', R.learned)}<div class="pr"><div>${w('내가 실천할 일', R.me)}</div><div>${w('사회가 함께 할 일', R.society)}</div></div><p style="font-size:8.5pt;margin-top:6px">IPCC 6차 보고서의 전망에 가깝게 맞춘 수업용 단순 모형의 결과입니다. 실제 예측은 더 복잡하며 범위로 나타냅니다.</p>`;
  await Promise.all([...document.querySelectorAll('#print img')].map(i => i.decode().catch(() => { }))); window.print();
}

/* ---------- 시작 ---------- */
if (R.joined) { state = !R.code ? 'local' : R.pending ? 'bad' : 'ok'; if (R.pending && R.code) save(); }
go(R.stage);
window.__lab = { get view() { return view; }, get R() { return R; } };
