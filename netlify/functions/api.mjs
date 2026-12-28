// 해수면 상승 실험실 저장 서버 (Netlify Functions + Netlify Blobs)
// 학생 한 명(기기 한 대)마다 상자 하나:  records/4-2/15/제출ID
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_CLASS = 15;   // 4학년 반 수의 최댓값
const MAX_NUM = 40;     // 번호의 최댓값
const MAX_BODY = 20000; // 한 번에 받는 글자 수의 최댓값

const store = () => getStore({ name: 'sea-level-lab', consistency: 'strong' });
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const env = k => (process.env[k] || '').trim();
const hash = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 받은 자료 검사: 정해진 칸만, 정해진 길이만 남긴다 ---------- */
const text = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const ACTIONS = ['car', 'plant', 'factory', 'waste', 'ev', 'renew', 'transit', 'save', 'forest'];

function cleanExp(e) {
  if (!e || typeof e !== 'object') return null;
  const actions = {};
  for (const k of ACTIONS) if (intIn(e.actions?.[k], 1, 999)) actions[k] = e.actions[k];
  return {
    actions, E: num(e.E, 0, 100), year: num(e.year, 2025, 2100), T: num(e.T, 0, 10), S: num(e.S, 0, 200),
    sunk: Array.isArray(e.sunk) ? e.sunk.slice(0, 10).map(s => text(s, 20)) : [],
    saw: text(e.saw), why: text(e.why),
  };
}
function cleanRecord(r) {
  r = r && typeof r === 'object' ? r : {};
  return {
    stage: intIn(r.stage, 1, 5) ? r.stage : 1,
    predict: text(r.predict, 40), predictWhy: text(r.predictWhy),
    exp1: cleanExp(r.exp1), exp2: cleanExp(r.exp2), compare: text(r.compare),
    cards: r.cards && typeof r.cards === 'object'
      ? { right: num(r.cards.right, 0, 6), tries: num(r.cards.tries, 0, 999), order: text(r.cards.order, 200) } : null,
    learned: text(r.learned), me: text(r.me), society: text(r.society),
  };
}

/* ---------- 학생 ---------- */
async function join(b) {
  if (!env('CLASS_CODE')) return json({ error: 'setup' }, 503);
  if (!same(text(b.code, 50).trim(), env('CLASS_CODE'))) { await wait(300); return json({ error: 'code' }, 403); }
  return json({ ok: true });
}
async function save(b) {
  if (!env('CLASS_CODE')) return json({ error: 'setup' }, 503);
  if (!same(text(b.code, 50).trim(), env('CLASS_CODE'))) { await wait(300); return json({ error: 'code' }, 403); }
  if (!intIn(b.cls, 1, MAX_CLASS) || !intIn(b.num, 1, MAX_NUM)) return json({ error: 'who' }, 400);
  if (!/^[0-9a-f-]{32,40}$/.test(b.id || '') || !intIn(b.rev, 1, 1e6)) return json({ error: 'id' }, 400);

  const s = store();
  const key = `records/4-${b.cls}/${b.num}/${b.id}`;
  const old = await s.get(key, { type: 'json' });
  // 늦게 도착한 예전 요청이 새 기록을 덮어쓰지 않게 한다.
  if (old && old.rev > b.rev) return json({ ok: true, status: old.status, submitCount: old.submitCount });

  const now = new Date().toISOString();
  const again = old && old.rev === b.rev; // 응답을 못 받아 똑같이 다시 보낸 경우
  const submitCount = (old?.submitCount || 0) + (b.submit === true && !again ? 1 : 0);
  const doc = {
    cls: b.cls, num: b.num, rev: b.rev,
    status: submitCount > 0 ? 'done' : 'draft', submitCount,
    startedAt: old?.startedAt || now, updatedAt: now,
    submittedAt: b.submit === true ? now : old?.submittedAt || null,
    record: cleanRecord(b.record),
  };
  await s.setJSON(key, doc);
  return json({ ok: true, status: doc.status, submitCount });
}

/* ---------- 교사 ---------- */
const cache = new Map(); // 바뀌지 않은 기록을 다시 읽지 않기 위한 임시 보관
async function teacher(b) {
  const pin = env('TEACHER_PIN');
  if (pin.length < 6 || !env('CLASS_CODE')) return json({ error: 'setup' }, 503);
  if (!same(text(b.pin, 100).trim(), pin)) { await wait(700); return json({ error: 'pin' }, 403); }
  if (b.action === 'check') return json({ ok: true });
  if (!intIn(b.cls, 1, MAX_CLASS)) return json({ error: 'who' }, 400);

  const s = store();
  const prefix = `records/4-${b.cls}/`;
  const { blobs } = await s.list({ prefix });
  if (b.action === 'list') {
    const rows = await Promise.all(blobs.map(async ({ key, etag }) => {
      const hit = cache.get(key);
      if (etag && hit?.etag === etag) return hit.doc;
      const doc = await s.get(key, { type: 'json' });
      if (doc && etag) cache.set(key, { etag, doc });
      return doc;
    }));
    return json({ ok: true, now: new Date().toISOString(), rows: rows.filter(Boolean) });
  }
  if (b.action === 'delete') {
    if (b.confirm !== `4-${b.cls}`) return json({ error: 'confirm' }, 400);
    await Promise.all(blobs.map(({ key }) => { cache.delete(key); return s.delete(key); }));
    return json({ ok: true, deleted: blobs.length });
  }
  return json({ error: 'action' }, 400);
}

export default async req => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ error: 'type' }, 415);
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: 'big' }, 413);
    let b; try { b = JSON.parse(raw); } catch { return json({ error: 'json' }, 400); }
    if (!b || typeof b !== 'object') return json({ error: 'json' }, 400);
    const path = new URL(req.url).pathname;
    if (path === '/api/join') return await join(b);
    if (path === '/api/save') return await save(b);
    if (path === '/api/teacher') return await teacher(b);
    return json({ error: 'path' }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
};
export const config = { path: '/api/*' };
