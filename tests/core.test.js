/* Запуск из папки калькулятора: node --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const BOOK = require('../js/prices.js');
const TPL = require('../js/templates.js');
const I18N = require('../js/i18n.js');
const UI = require('../js/ui.js');

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-6) * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const run = (v, extra) => C.compute(Object.assign({ provider: 'aws', modules: {}, v: v, flows: [{}] }, extra || {}), BOOK);
const holes = s => (s.match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1));
const tplScenario = (x, prov) => Object.assign(JSON.parse(JSON.stringify(x.sc)), { provider: prov });

test('parseNum: suffixes, separators, errors', () => {
  assert.equal(C.parseNum('10k'), 1e4);
  assert.equal(C.parseNum('3к'), 3000);
  assert.equal(C.parseNum('2,5M'), 2.5e6);
  assert.equal(C.parseNum('1 000 000'), 1e6);
  assert.equal(C.parseNum('1 000'), 1000);
  assert.equal(C.parseNum('1e6'), 1e6);
  assert.equal(C.parseNum('1,5', 'ru'), 1.5);
  assert.equal(C.parseNum('1,000', 'en'), 1000);
  assert.equal(C.parseNum('-5'), -5);
  assert.equal(C.parseNum(''), null);
  assert.ok(Number.isNaN(C.parseNum('abc')));
});

test('jsonBytes: minified UTF-8, invalid JSON falls back to text length', () => {
  assert.deepEqual(C.jsonBytes('{ "a": 1 }'), { bytes: 7, ok: true });
  assert.deepEqual(C.jsonBytes('{"имя": "Ян"}'), { bytes: 17, ok: true });
  assert.deepEqual(C.jsonBytes('not json'), { bytes: 8, ok: false });
  assert.deepEqual(C.jsonBytes('  '), { bytes: 0, ok: true });
});

test('tiered prices', () => {
  const t = C.parseTiers('0.09@10TB; 0.085@50TB; 0.05', 1);
  near(C.tierCost(15000, t), 10000 * 0.09 + 5000 * 0.085);
  near(C.tierCost(100, C.parseTiers(0.02, 1)), 2);
  assert.equal(C.parseTiers('x', 1), null);
  assert.ok(Number.isNaN(C.tierCost(5, null)));
});

test('accum: growth and retention', () => {
  near(C.accum(0, 1, 0.1, 3, 0), 1 + 1.1 + 1.21);
  near(C.accum(10, 1, 0, 5, 2), 2);   // начальный объём выбыл, хранятся 2 последних месяца
  near(C.accum(10, 1, 0, 2, 3), 12);
});

test('missing load gives ok: false', () => {
  const r = run({});
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, ['load.rpsAvg']);
  const u = run({ 'load.mode': 'users', 'load.dau': 1000 });
  assert.equal(u.ok, false);
  assert.deepEqual(u.missing, ['load.actions']);
});

test('users mode: DAU × actions ÷ 86 400', () => {
  const r = run({ 'load.mode': 'users', 'load.dau': 1e6, 'load.actions': 20 });
  near(r.load.avg, 1e6 * 20 / 86400);
  near(r.load.peak, r.load.avg * 3);
  near(r.cost.perDau, r.cost.total / 1e6);
});

test('peak only: average derived from the peak factor', () => {
  const r = run({ 'load.rpsPeak': 900 });
  near(r.load.avg, 300);
  assert.equal(r.eff['load.rpsAvg'], 300);
});

test('database size per day, month, year', () => {
  const r = run({ 'load.rpsAvg': 1000 });
  near(r.db.rowsS, 100);                                   // запись 10% по умолчанию
  const day = 100 * (500 + 64) * 86400 * 1.3;
  near(r.db.dayB, day);
  near(r.db.monthB, day * 730 / 24);
  near(r.db.yearB, day * 730 / 24 * 12);
  const g = run({ 'load.rpsAvg': 1000, 'growth.pct': 10, 'growth.horizon': 24 });
  assert.equal(g.series.length, 24);
  near(g.series[1].rpsPeak, g.series[0].rpsPeak * 1.1);
  near(g.db.yearB, C.accum(0, g.db.monthB, 0.1, 12, 0));
});

test('downtime from SLA', () => {
  const r = run({ 'load.rpsAvg': 10 });
  near(r.rel.downMin, 43.8);
  near(r.rel.downYearH, 8.76);
});

test('zone loss: 3 instances become 6 with 3 zones', () => {
  const r = run({ 'load.rpsAvg': 100, 'load.rpsPeak': 720, 'rel.zones': 3 });
  near(r.compute.vNeed, 12);
  assert.equal(r.compute.inst, 6);
  const one = run({ 'load.rpsAvg': 100, 'load.rpsPeak': 720, 'rel.zones': 1, 'rel.dbReplicas': 0 });
  assert.equal(one.compute.inst, 3);
});

test('write shards and warning', () => {
  const r = run({ 'load.rpsAvg': 10000 }, { flows: [{ write: 100 }] });
  assert.equal(r.db.shards, Math.ceil(30000 / (1000 * 4 * 0.6)));
  assert.ok(r.warnings.some(w => w.k === 'w.shardW'));
});

test('invalid input is flagged and replaced by the default', () => {
  const r = run({ 'load.rpsAvg': 100, 'cpu.util': 500 });
  assert.ok(r.invalid.includes('cpu.util'));
  assert.equal(r.eff['cpu.util'], 60);
});

test('price overrides and providers', () => {
  const base = run({ 'load.rpsAvg': 1000 });
  const pricier = run({ 'load.rpsAvg': 1000 }, { prices: { 'aws.vcpuH': '0.0586' } });
  const app = r => r.cost.lines.find(l => l.k === 'app').usd;
  assert.ok(app(pricier) > app(base));
  const op = run({ 'load.rpsAvg': 1000 }, { provider: 'onprem' });
  assert.ok(!op.cost.lines.some(l => l.k === 'lb'));
  const yc = run({ 'load.rpsAvg': 1000 }, { provider: 'yc', prices: { 'fx.rub': '100' } });
  near(yc.prices.vcpuH, 1.24 / 100);
  const bad = run({ 'load.rpsAvg': 1000 }, { prices: { 'aws.egressGB': '0.09@abc' } });
  assert.ok(bad.warnings.some(w => w.k === 'w.badPrice'));
});

test('templates compute on every provider without NaN', () => {
  for (const x of TPL) for (const prov of C.PROVIDERS) {
    const r = C.compute(tplScenario(x, prov), BOOK);
    assert.ok(r.ok, `${x.id}/${prov}`);
    assert.ok(Number.isFinite(r.cost.total) && r.cost.total > 0, `${x.id}/${prov} total`);
    r.cost.lines.forEach(l => assert.ok(Number.isFinite(l.usd), `${x.id}/${prov} ${l.k}`));
    r.series.forEach(s => assert.ok(Number.isFinite(s.cost) && Number.isFinite(s.dbB), `${x.id}/${prov} month ${s.m}`));
  }
});

test('i18n: RU and EN have the same keys and placeholders', () => {
  const ru = Object.keys(I18N.ru).sort(), en = Object.keys(I18N.en).sort();
  assert.deepEqual(ru.filter(k => I18N.en[k] === undefined), []);
  assert.deepEqual(en.filter(k => I18N.ru[k] === undefined), []);
  ru.forEach(k => assert.deepEqual(holes(I18N.en[k]).sort(), holes(I18N.ru[k]).sort(), k));
});

test('i18n: every step, formula, warning and cost line has text with matching parameters', () => {
  const seen = new Set();
  const scs = TPL.map(x => x.sc).concat([{ v: { 'load.rpsAvg': 1000, 'growth.horizon': 36, 'rel.dr': 'active', 'rel.zones': 1, 'rel.sla': 99.99, 'data.initialGB': 5000, 'files.perDay': 1000 },
    modules: { cache: true, queue: true, files: true, streams: true, gpu: true },
    flows: [{ reqJson: '{"a": 1' }], fileTypes: [{ maxMB: 300000 }, { avgMB: 50, maxMB: 10, share: 10 }, { maxMB: 6e6, share: 1 }], streams: [{}], gpu: [{ kind: 'llm', rps: 5, apiIn: 3, apiOut: 15 }, { kind: 'rps', rps: 50 }] }]);
  for (const sc of scs) for (const prov of C.PROVIDERS) {
    const r = C.compute(Object.assign(JSON.parse(JSON.stringify(sc)), { provider: prov }), BOOK);
    for (const lang of ['ru', 'en']) {
      const T = I18N[lang];
      Object.keys(r.steps).forEach(b => r.steps[b].forEach(st => {
        if (typeof st.l === 'string') assert.ok(T[st.l] !== undefined, `${lang} ${st.l}`);
        assert.ok(T[st.f] !== undefined, `${lang} ${st.f}`);
        if (st.f !== 'f.eq') assert.deepEqual(holes(T[st.f]).sort(), Object.keys(st.p).sort(), `${lang} ${st.f}`);
        seen.add(st.f);
      }));
      r.warnings.forEach(w => {
        assert.ok(T[w.k] !== undefined, `${lang} ${w.k}`);
        assert.deepEqual(holes(T[w.k]).sort(), Object.keys(w.p).sort(), `${lang} ${w.k}`);
        seen.add(w.k);
      });
      r.cost.lines.forEach(l => assert.ok(T['c.' + l.k] !== undefined, `${lang} c.${l.k}`));
    }
  }
  ['w.shardS', 'w.json', 'w.multipart', 'w.s3max', 'w.maxLtAvg', 'w.slaZone', 'w.needRow', 'f.gApi', 'f.cDr', 'f.gRps'].forEach(k => assert.ok(seen.has(k), `covered ${k}`));
});

test('UI schema: every input is reachable and labelled', () => {
  const inUi = new Set(['cost.otherPct']);
  UI.SECTIONS.forEach(s => (s.fields || []).forEach(f => inUi.add(f.k)));
  assert.deepEqual(Object.keys(C.DEFS).filter(k => !inUi.has(k)), []);
  Object.keys(C.ROWS).forEach(n => {
    const f = new Set(UI.LISTS[n].map(x => x.f).concat(['name', 'reqJson', 'respJson']));
    assert.deepEqual(Object.keys(C.ROWS[n]).filter(k => !f.has(k)), [], n);
  });
  for (const lang of ['ru', 'en']) {
    const T = I18N[lang], miss = [];
    const need = k => { if (T[k] === undefined) miss.push(k); };
    UI.SECTIONS.forEach(s => { need('sec.' + s.id); (s.fields || []).forEach(f => need('l.' + f.k)); if (s.list) { need('add.' + s.list); need('ph.' + s.list); } });
    Object.keys(UI.LISTS).forEach(n => UI.LISTS[n].forEach(f => { if (f.f === 'perGpu') UI.ROW_OPTS.kind.forEach(k => need('r.gpu.perGpu.' + k)); else need(`r.${n}.${f.f}`); }));
    Object.keys(UI.ROW_OPTS).forEach(f => UI.ROW_OPTS[f].forEach(o => { if (f === 'kind') need('o.kind.' + o); }));
    BOOK.items.forEach(it => { need('pg.' + it.g); need('pu.' + it.u); if (it.k.indexOf('gpuH.') !== 0) need('pi.' + it.k); });
    Object.keys(BOOK.onprem).forEach(k => need(k.indexOf('gpu.') === 0 ? 'op.gpu' : 'op.' + k));
    C.PROVIDERS.forEach(p => need('prov.' + p));
    assert.deepEqual(miss, [], lang);
  }
});
