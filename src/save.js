// 讀存檔：瀏覽器裡的內容誰都能改，也可能是舊版留下來的。
// 只收認得的欄位、對的型別、合理的大小；不認得的丟掉，讓那一段重新開始，不讓壞資料進到劇本。
// 新增旗標時這裡要一起加：tests/sim.mjs 會核對每一份真的存檔讀回來都一模一樣。

export const MAX = 100000;   // 正常的七天紀錄不到兩萬字

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const yes = (x) => (x === true ? true : undefined);
const bool = (x) => (typeof x === 'boolean' ? x : undefined);
const one = (words) => { const set = new Set(words.split(' ')); return (x) => (typeof x === 'string' && set.has(x) ? x : undefined); };
const int = (a, b) => (x) => (Number.isInteger(x) && x >= a && x <= b ? x : undefined);
// 不重複的清單，壞掉的項目略過
const list = (check, max) => (x) => (Array.isArray(x) ? [...new Set(x.slice(0, 200).map(check).filter((v) => v !== undefined))].slice(0, max) : undefined);
// 固定欄位的小物件：need 是一定要有的欄位與預設值，其餘可有可無
const shape = (fields, need = {}) => (x) => {
  if (!isObj(x)) return undefined;
  const o = {};
  for (const k in fields) { const v = Object.hasOwn(x, k) ? fields[k](x[k]) : undefined; if (v !== undefined) o[k] = v; else if (k in need) o[k] = structuredClone(need[k]); }
  return o;
};
// 每一項都要在，而且不能重複（一個位置只放一樣東西）
// 睡前擺的四樣東西：缺一不可，位置不能重複，只有門邊放得下避難包和恐龍隊長兩樣
const laid = (fields) => (x) => { const o = shape(fields)(x), v = o && Object.values(o); return v && v.length === 4 && new Set(v).size === (o.bag === 'putDoor' && o.dino === 'putDoor' ? 3 : 4) ? o : undefined; };
// 可以缺，但重複的只留第一個
const unique = (fields) => (x) => { const o = shape(fields)(x); if (!o) return undefined; const seen = new Set(); for (const k in o) if (seen.has(o[k])) delete o[k]; else seen.add(o[k]); return o; };

const PLACE = one('putDoor putSofa putTable putWater'), BED = int(1, 5);
const BEDS = unique({ guard: BED, chen: BED, kai: BED, yi: BED });
const spot = (p) => (isObj(p) && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 40 && Math.abs(p.z) <= 40 ? { x: p.x, z: p.z } : undefined);

const FLAG = {
  ama: one('call text'), amaText: one('safe me brush'), an: one('frog breathe sit'), answer: one('here honest'), beds: BEDS, bowl: yes,
  bring: one('noodle corn apple pudding'), broPick: yes, chenClue: yes, chenDinner: yes, chenHelped: yes, chenRadio: yes, chenWater: yes, clean: yes,
  dino: one('with guard hand'), dish: one('give keep got'), end: one('think frog'), food: one('one share two keep'), frog: one('found back'), frogs: int(1, 10), guard: yes,
  kai: one('private public'), kaiLate: yes, kaiLoop: yes, kaiOk: yes, kaiPlan: yes, lamps: int(2, 5), late: bool, lead: yes,
  letter: one('now paper'), lin: one('limit rest'), linLate: yes, lit: list(one('chen yi store center shelter'), 5), map: yes, meet: one('bench notice sign'), meetLate: yes, met: yes,
  night: one('bro mom dad'), photo: one('keep none'), plant: bool, put: laid({ torch: PLACE, shoes: PLACE, bag: PLACE, dino: PLACE }), queue: one('back end'), reg: yes, returnNoodle: yes,
  route: one('park scoot lift'), scout: one('me kai wu'), sign: yes, sip: one('all save'), siren: yes, sleep: int(0, 4), spare: int(0, 6),
  trail: (x) => (Array.isArray(x) ? x.slice(0, 15).map(spot).filter(Boolean) : undefined),
  wait: one('joke bus quiet'), water: int(1, 2), waterBack: yes, where: one('school shelter store center home'), wuHelp: yes, yi: one('copy sit'), yiPaper: yes,
  // 每一章玩到一半的進度
  p0: shape({ light: int(0, 3), lead: bool, out: yes }, { light: 3, lead: false }),
  d1: shape({ ev: shape({ radio: yes, board: yes, chen: yes, loop: yes }), told: list(one('kai lin yi'), 3), stage: one('ask tell home'), heard: bool, kaiAsked: bool, linAsked: bool, posters: list(int(1, 3), 3) },
    { ev: {}, told: [], stage: 'ask', heard: false, kaiAsked: false, linAsked: false, posters: [] }),
  d3: shape({ stage: one('find home') }, { stage: 'find' }),
  d3n: shape({ met: list(one('mirror laundry wu'), 3) }, { met: [] }),
  d4: shape({ stage: one('chair push'), has: bool }, { stage: 'chair', has: true }),
  d4q: shape({ stage: one('line take home'), cup: yes }, { stage: 'line' }),
  d5: shape({ stage: one('cams lead home'), done: list(one('cam1 cam2 cam3'), 3) }, { stage: 'cams', done: [] }),
  d5n: shape({ at: one('home f3 f2 f1 b1'), hint: yes, x1: yes }, { at: 'home' }),
  d6: shape({ stage: one('pack march'), took: list(one('radio photo'), 2), join: list(one('x1 yi kai chen lin guard'), 6), gap: bool, drink: bool }, { stage: 'pack', took: [], join: [], gap: false, drink: false }),
  d6g: shape({ reg: bool, beds: BEDS, asked: list(one('guard chen kai yi'), 4), call: bool }, { reg: false, beds: {}, asked: [], call: false }),
  d7: shape({ stage: one('fold lay'), extra: int(0, 30) }, { stage: 'fold', extra: 0 }),
  d7n: shape({ stage: one('bus feast') }, { stage: 'bus' }),
};

export function cleanFlag(x) {
  const F = shape(FLAG)(x) || {};
  // 三支手機都擋過了，才會走到下一步；少了紀錄就把那一段補齊
  if (F.d5 && F.d5.stage === 'cams' && F.d5.done.length === 3) F.d5.stage = 'lead';
  if (F.d3n) { F.lit ||= []; const n = F.lamps || 2; if (F.lit.length > n) F.lit.length = n; }
  if (F.d7 && F.d7.stage === 'lay' && !F.frogs) F.frogs = 7;
  return F;
}
export function cleanRes(x) {
  if (!isObj(x)) return null;
  const o = {};
  for (const [k, top] of [['water', 999], ['food', 999], ['bat', 100], ['calm', 100]]) { if (!Number.isFinite(x[k])) return null; o[k] = Math.max(0, Math.min(top, x[k])); }
  return o;
}
// 任何一段存檔文字：太長、不是 JSON、不是物件，一律當作沒有
export function parse(text) {
  if (typeof text !== 'string' || text.length > MAX) return null;
  try { const o = JSON.parse(text); return isObj(o) ? o : null; } catch { return null; }
}
export function readSave(text, ids) {
  const o = parse(text);
  if (!o || o.v !== 1 || !(o.id === 'end' || ids.includes(o.id)) || !isObj(o.flag)) return null;
  const res = cleanRes(o.res);
  return res && { v: 1, id: o.id, flag: cleanFlag(o.flag), res };
}
export function readDays(text) {
  const o = parse(text), out = {};
  if (o) for (let i = 1; i <= 7; i++) { const d = Object.hasOwn(o, 'd' + i) ? o['d' + i] : null, res = isObj(d) && isObj(d.flag) ? cleanRes(d.res) : null; if (res) out['d' + i] = { flag: cleanFlag(d.flag), res }; }
  return out;
}
