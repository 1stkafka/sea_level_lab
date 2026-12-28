import { actionById } from './model.js';
const $ = s => document.querySelector(s), page = $('#page'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAGE = ['', '예상하기', '실험 1', '실험 2', '비교하기', '정리하기'];
let pin = '', cls = 1, size = 25, rows = [], pick = null, timer = null, at = '', bad = false;
try { cls = +localStorage.getItem('sea-t:cls') || 1; size = +localStorage.getItem('sea-t:size') || 25; } catch { }
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); };
async function api(action, extra = {}) {
  try { const r = await fetch('/api/teacher', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin, action, cls, ...extra }) }); const j = await r.json(); return r.ok ? j : { error: j.error || 'net' }; } catch { return { error: 'net' }; }
}
function login(msg = '') {
  clearInterval(timer); $('#bar').innerHTML = '';
  page.innerHTML = `<form class="box log" id="f"><h3>교사 PIN</h3><label class="f">넷리파이에 정해 둔 TEACHER_PIN<input id="p" type="password" autocomplete="off" maxlength="100" required style="width:100%;min-height:46px;border:2px solid #8fb2c0;border-radius:10px;padding:8px 12px"></label><p class="err" role="alert">${msg}</p><div class="end"><button class="go">들어가기</button></div></form>`;
  $('#p').focus();
  $('#f').onsubmit = async e => { e.preventDefault(); pin = $('#p').value.trim(); const r = await api('check'); if (r.ok) return start();
    login(r.error === 'setup' ? '설정이 끝나지 않았습니다. 넷리파이 환경 변수에 TEACHER_PIN(6자리 이상)과 CLASS_CODE를 넣고 다시 배포해 주세요.' : r.error === 'pin' ? 'PIN이 맞지 않습니다.' : '서버에 연결하지 못했습니다. GitHub 연결 방식으로 배포했는지 확인해 주세요.'); };
}
function start() {
  $('#bar').innerHTML = `<label>반<select id="c">${Array.from({ length: 15 }, (_, i) => `<option value="${i + 1}" ${cls === i + 1 ? 'selected' : ''}>4-${i + 1}</option>`).join('')}</select></label><label>마지막 번호<input id="n" type="number" min="1" max="40" value="${size}"></label><button id="csv">CSV 내려받기</button><button id="del" style="color:var(--more)">반 기록 지우기</button>`;
  $('#c').onchange = e => { cls = +e.target.value; pick = null; rows = []; at = ''; remember(); draw(); load(); };
  $('#n').onchange = e => { size = Math.min(40, Math.max(1, +e.target.value || 25)); e.target.value = size; remember(); draw(); };
  $('#csv').onclick = csv; $('#del').onclick = del; draw(); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 10000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#c')) load(); });
const remember = () => { try { localStorage.setItem('sea-t:cls', cls); localStorage.setItem('sea-t:size', size); } catch { } };
async function load() {
  const want = cls, r = await api('list'); if (want !== cls) return;
  if (r.error === 'pin' || r.error === 'setup') return login('PIN을 다시 입력해 주세요.');
  bad = !!r.error; if (!bad) { rows = r.rows.sort((a, b) => a.num - b.num || (a.startedAt < b.startedAt ? -1 : 1)); at = new Date().toLocaleTimeString('ko-KR'); } draw();
}
const time = t => t ? new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
function draw() {
  const by = {}; rows.forEach(r => (by[r.num] ||= []).push(r)); const last = Math.max(size, ...rows.map(r => r.num)), ks = Object.values(by);
  const done = ks.filter(v => v.some(r => r.status === 'done')).length;
  page.innerHTML = `<div class="t"><div><div class="sum"><span>제출 완료 <b>${done}명</b></span><span>작성 중 <b>${ks.length - done}명</b></span><span>미시작 <b>${last - ks.length}명</b></span><span class="${bad ? 'err' : 'hint'}">${bad ? '연결이 끊겼습니다. 다시 시도하는 중' : at ? `${at} 기준, 10초마다 새로 고침` : '불러오는 중'}</span></div><div class="nums">${Array.from({ length: last }, (_, i) => { const n = i + 1, v = by[n], d = v?.some(r => r.status === 'done'), m = v && Math.max(...v.map(r => r.record.stage)); return `<button data-n="${n}" class="${!v ? '' : d ? 'done' : 'draft'}" aria-pressed="${pick === n}" ${v ? '' : 'disabled'}><b>${n}번</b><span>${!v ? '미시작' : d ? '✓ 제출 완료' : '작성 중 · ' + STAGE[m]}${v?.length > 1 ? `<br>기록 ${v.length}개` : ''}</span></button>`; }).join('')}</div></div><div class="box det">${pick && by[pick] ? by[pick].map(detail).join('<hr>') : '<h3>학생 기록 보기</h3><p class="hint">번호를 누르면 예상, 실험 결과, 쓴 글이 나타납니다.</p>'}</div></div>`;
  page.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { pick = +b.dataset.n; draw(); });
}
const did = a => Object.entries(a || {}).map(([k, n]) => `${actionById[k]?.name || k} ${n}번`).join(', ');
const nf = (v, d) => v == null ? '' : v.toFixed(d);
function detail(r) {
  const d = r.record, L = (t, v) => `<tr><th>${t}</th><td>${v ? esc(v) : '<span class="hint">-</span>'}</td></tr>`;
  const X = (e, n) => e ? L(`실험 ${n}`, `${e.year}년, +${nf(e.T, 1)}℃, 해수면 +${nf(e.S, 0)}cm\n잠긴 시설: ${e.sunk.join(', ') || '없음'}\n${did(e.actions)}`) + L('본 것', e.saw) + L('까닭', e.why) : L(`실험 ${n}`, '');
  return `<h3>4-${r.cls} ${r.num}번</h3><p class="hint">${r.status === 'done' ? `제출 ${time(r.submittedAt)} (${r.submitCount}번)` : '작성 중'} · 마지막 저장 ${time(r.updatedAt)}</p><table class="facts">${L('예상', d.predict)}${L('예상한 까닭', d.predictWhy)}${X(d.exp1, 1)}${X(d.exp2, 2)}${L('비교', d.compare)}${L('카드 순서', d.cards ? `6장 중 ${d.cards.right}장 맞음, ${d.cards.tries}번 확인 (${d.cards.order})` : '')}${L('알게 된 점', d.learned)}${L('내가 할 일', d.me)}${L('사회가 할 일', d.society)}</table>`;
}
export const cell = v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[\s]*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
function csv() {
  if (!rows.length) return toast('내려받을 기록이 없습니다.');
  const ex = n => ['한 일', '연도', '기온 상승(℃)', '해수면(cm)', '잠긴 시설', '본 것', '까닭'].map(t => `실험${n} ${t}`);
  const E = e => e ? [did(e.actions), e.year, +nf(e.T, 1), +nf(e.S, 0), e.sunk.join(', '), e.saw, e.why] : Array(7).fill('');
  const out = [['반', '번호', '상태', '단계', '제출 시각', '마지막 저장', '제출 횟수', '예상', '예상한 까닭', ...ex(1), ...ex(2), '비교', '카드 맞은 수', '카드 확인 횟수', '알게 된 점', '내가 할 일', '사회가 할 일'],
    ...rows.map(r => { const d = r.record; return [`4-${r.cls}반`, r.num, r.status === 'done' ? '제출 완료' : '작성 중', STAGE[d.stage], time(r.submittedAt), time(r.updatedAt), r.submitCount, d.predict, d.predictWhy, ...E(d.exp1), ...E(d.exp2), d.compare, d.cards?.right ?? '', d.cards?.tries ?? '', d.learned, d.me, d.society]; })];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `해수면실험_4-${cls}_${new Date().toLocaleDateString('sv-SE')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function del() {
  if (!rows.length) return toast('지울 기록이 없습니다.');
  const c = cls, name = `4-${c}`;
  dlg.innerHTML = `<h2>${name}반 기록 ${rows.length}개를 지울까요?</h2><p>되돌릴 수 없습니다. 먼저 CSV를 내려받아 두세요.</p><label class="f" style="margin-top:12px">지우려면 <b>${name}</b> 입력<input id="cf" type="text" autocomplete="off"></label><div class="end"><button id="no">취소</button><button id="dc">CSV 내려받기</button><button id="dy" disabled style="color:var(--more)">지우기</button></div>`; dlg.style.width = 'min(560px,94vw)'; dlg.showModal();
  $('#cf').oninput = e => { $('#dy').disabled = e.target.value.trim() !== name; }; $('#no').onclick = () => dlg.close(); $('#dc').onclick = csv;
  $('#dy').onclick = async () => { const r = await api('delete', { cls: c, confirm: name }); dlg.close(); toast(r.ok ? `기록 ${r.deleted}개를 지웠습니다.` : '지우지 못했습니다. 다시 시도해 주세요.'); pick = null; load(); };
}
login();
