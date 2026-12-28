// 3D를 쓸 수 없거나 크롬북이 느릴 때 보여 주는 옆모습 그림
import { START, SURGE, FACILITIES } from './model.js';
const ICON = { beach: '⛱️', harbor: '⚓', road: '🛣️', subway: '🚇', houses: '🏠', school: '🏫', hospital: '🏥' };
const mix = (a, b, t) => a + (b - a) * t, clamp = v => Math.min(1, Math.max(0, v));
export function create2D(box) {
  let s = { ...START, actions: {} }, surge = 0, timer = null;
  const Y = cm => 400 - (cm - START.S) * 2.6;
  function svg() {
    const lv = s.S + surge, k = clamp((s.T - 1.3) / 3.1), m = clamp((s.S - START.S) / 70), n = q => s.actions[q] || 0;
    const sky = `rgb(${mix(207, 246, k)|0},${mix(234, 207, k)|0},${mix(245, 166, k)|0})`, w = 74, x0 = 440;
    let land = `M400 520 L400 430`; FACILITIES.forEach((f, i) => { land += ` L${x0 + i * w} ${Y(f.cm)} L${x0 + (i + 1) * w - 6} ${Y(f.cm)}`; }); land += ` L1000 ${Y(118)} L1000 520 Z`;
    const icons = FACILITIES.map((f, i) => { const wet = lv >= f.cm, x = x0 + i * w + 32; return `<g opacity="${wet ? .55 : 1}"><text x="${x}" y="${Y(f.cm) - 6}" font-size="38" text-anchor="middle">${ICON[f.id]}</text></g><text x="${x}" y="${Y(f.cm) + 20}" font-size="15" font-weight="700" text-anchor="middle" fill="${wet ? '#b3261e' : '#12324a'}">${f.name}${wet ? ' ✕' : ''}</text>`; }).join('');
    const row = [['🚗', Math.max(0, 3 + n('car') - n('ev') - n('transit'))], ['🔥', Math.max(0, 1 + n('plant') - n('renew'))], ['🏭', 1 + n('factory')], ['🔌', n('ev')], ['🌞', n('renew')], ['🚌', 1 + n('transit')], ['🌳', 3 + n('forest')]].map(([i, c], j) => `<text x="${330 + j * 78}" y="106" font-size="30">${i}</text><text x="${367 + j * 78}" y="104" font-size="20" font-weight="700" fill="#12324a">×${c}</text>`).join('');
    const wide = mix(150, 60, m);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 520" width="1000" height="520" font-family="sans-serif" role="img" aria-label="푸른시 옆모습. 해수면 ${s.S.toFixed(0)}cm"><rect width="1000" height="520" fill="${surge ? '#8fa0ab' : sky}"/>
<path d="${land}" fill="#c8b27e"/><path d="M200 520 L200 ${Y(lv)} L1000 ${Y(lv)} L1000 520 Z" fill="#2f9fc4" opacity=".55"/><path d="M0 520 L0 260 L130 110 L260 330 L300 520 Z" fill="#8d9a8c"/><path d="M130 110 L${130 - wide * .66} ${110 + wide * .9} L${130 + wide * .5} ${110 + wide * .9} Z" fill="#fff"/><text x="130" y="100" font-size="16" text-anchor="middle" font-weight="700" fill="#12324a">육지 빙하</text>
<rect x="330" y="${Y(lv) - 10}" width="${mix(60, 14, k)}" height="18" rx="5" fill="#fff"/><line x1="200" x2="1000" y1="${Y(START.S)}" y2="${Y(START.S)}" stroke="#12324a" stroke-dasharray="7 6"/><text x="204" y="${Y(START.S) + 20}" font-size="15" fill="#12324a">2025년 해수면</text>${icons}${row}</svg>`;
  }
  const draw = () => { box.innerHTML = svg(); };
  draw();
  return { kind: '2d', update(v) { s = v; draw(); }, storm(done) { surge = SURGE; draw(); timer = setTimeout(() => { surge = 0; draw(); done?.(); }, 5000); }, cancelStorm() { clearTimeout(timer); surge = 0; draw(); }, gas() {}, home() {}, start() {}, stop() {}, fps: 60,
    photo: () => new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 640; c.height = 333; c.getContext('2d').drawImage(i, 0, 0, 640, 333); res(c.toDataURL('image/jpeg', .75)); }; i.onerror = () => res(''); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg()); }) };
}
