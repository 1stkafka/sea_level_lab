// 해수면 상승 수업용 단순 모형 (IPCC 6차 보고서 전망에 가깝게 맞춤)
export const START = { E: 50, year: 2025, T: 1.3, S: 7 };
export const END_YEAR = 2100;
export const STEP = 5;
export const SURGE = 30; // 태풍 때 잠깐 더 높아지는 물 높이(cm), 가상 값

export const ACTIONS = [
  { id: 'car',     kind: 'more', d: 5,   icon: '🚗', name: '휘발유 자동차 늘리기' },
  { id: 'plant',   kind: 'more', d: 10,  icon: '🔥', name: '화력 발전소 늘리기' },
  { id: 'factory', kind: 'more', d: 10,  icon: '🏭', name: '공장 늘리기' },
  { id: 'waste',   kind: 'more', d: 5,   icon: '💡', name: '전기를 낭비하기' },
  { id: 'ev',      kind: 'less', d: -5,  icon: '🔌', name: '전기차로 바꾸기' },
  { id: 'renew',   kind: 'less', d: -10, icon: '🌞', name: '태양광·풍력 짓기' },
  { id: 'transit', kind: 'less', d: -5,  icon: '🚌', name: '버스·자전거 타기' },
  { id: 'save',    kind: 'less', d: -5,  icon: '🌙', name: '전기 아껴 쓰기' },
  { id: 'forest',  kind: 'less', d: -5,  icon: '🌳', name: '숲 가꾸기' },
];
export const actionById = Object.fromEntries(ACTIONS.map(a => [a.id, a]));

// 바닷물이 닿는 높이(cm). 푸른시는 가상 도시이므로 수업용으로 정한 값이다.
export const FACILITIES = [
  { id: 'beach',    name: '해변',        cm: 25 },
  { id: 'harbor',   name: '항구',        cm: 35 },
  { id: 'road',     name: '해안 도로',   cm: 45 },
  { id: 'subway',   name: '지하철 입구', cm: 55 },
  { id: 'houses',   name: '낮은 집들',   cm: 65 },
  { id: 'school',   name: '학교',        cm: 95 },
  { id: 'hospital', name: '병원',        cm: 118 },
];
export const sunkList = S => FACILITIES.filter(f => S >= f.cm).map(f => f.name);

export function newSim() {
  return { ...START, actions: {}, series: [[START.year, START.S]] };
}
export function act(sim, id) {
  const a = actionById[id];
  if (sim.year >= END_YEAR) return 'end';
  if (a.d > 0 && sim.E >= 100) return 'max';
  if (a.d < 0 && sim.E <= 0) return 'min';
  sim.E = Math.min(100, Math.max(0, sim.E + a.d));
  sim.actions[id] = (sim.actions[id] || 0) + 1;
  return 'ok';
}
export function step(sim) {
  if (sim.year >= END_YEAR) return false;
  sim.T = sim.T + 0.207 * (sim.E / 100);
  sim.S = sim.S + 2.07 + 1.57 * (sim.T - 1.3);
  sim.year += STEP;
  sim.series.push([sim.year, sim.S]);
  return true;
}
