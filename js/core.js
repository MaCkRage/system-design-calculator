/* Калькулятор system design — расчётное ядро без DOM.
   Браузер: window.SDCore. Node: var SDCore = require('./core.js').
   Единицы десятичные: 1 ГБ = 10^9 Б, 1 Мбит/с = 10^6 бит/с. Месяц = 730 ч, сутки = 86 400 с.
   Шаг расчёта: { l: подпись, f: формула, p: параметры [значение, единица, по умолчанию?], v: итог, u: единица }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SDCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEC_DAY = 86400, H_MONTH = 730, D_MONTH = H_MONTH / 24, SEC_MONTH = H_MONTH * 3600;
  var GB = 1e9, MB = 1e6;

  /* Скалярные вводные. d — по умолчанию (null — обязательное или вычисляется),
     min/max — допустимый диапазон, opts — допустимые значения. */
  var DEFS = {
    'load.mode': { d: 'rps', opts: ['rps', 'users'] },
    'load.rpsAvg': { d: null, min: 0 },
    'load.rpsPeak': { d: null, min: 0 },
    'load.dau': { d: null, min: 0 },
    'load.actions': { d: null, min: 0 },
    'load.peakFactor': { d: 3, min: 1, max: 100 },
    'growth.pct': { d: 0, min: -50, max: 300 },
    'growth.horizon': { d: 12, opts: [12, 24, 36] },
    'net.headerBytes': { d: 400, min: 0 },
    'data.metaBytes': { d: 64, min: 0 },
    'data.indexPct': { d: 30, min: 0, max: 1000 },
    'data.initialGB': { d: 0, min: 0 },
    'data.retention': { d: 0, min: 0 },
    'data.headroomPct': { d: 30, min: 0, max: 1000 },
    'db.vcpu': { d: 4, opts: [2, 4, 8, 16, 32, 64, 96, 128] },
    'db.ramPerVcpu': { d: 8, min: 1, max: 64 },
    'db.writesPerVcpu': { d: 1000, min: 1 },
    'db.readsPerVcpu': { d: 2500, min: 1 },
    'db.maxShardGB': { d: 2000, min: 1 },
    'cpu.ms': { d: 10, min: 0.001 },
    'cpu.util': { d: 60, min: 5, max: 100 },
    'cpu.vcpu': { d: 4, opts: [1, 2, 4, 8, 16, 32, 64] },
    'cpu.ramPerVcpu': { d: 4, min: 0.5, max: 64 },
    'cpu.minInst': { d: 2, min: 1 },
    'cpu.conns': { d: 0, min: 0 },
    'cpu.connsPerInst': { d: 50000, min: 1 },
    'rel.sla': { d: 99.9, opts: [99, 99.5, 99.9, 99.95, 99.99, 99.999] },
    'rel.zones': { d: 2, opts: [1, 2, 3] },
    'rel.zoneLoss': { d: true, opts: [true, false] },
    'rel.dbReplicas': { d: 1, min: 0, max: 15 },
    'rel.backupDays': { d: 7, min: 0, max: 3650 },
    'rel.dr': { d: 'none', opts: ['none', 'backup', 'warm', 'active'] },
    'cache.hitPct': { d: 80, min: 0, max: 100 },
    'cache.hotPct': { d: 20, min: 0, max: 100 },
    'cache.overheadPct': { d: 25, min: 0, max: 1000 },
    'cache.replicas': { d: 1, min: 0, max: 5 },
    'cache.nodeGB': { d: 13, min: 0.5 },
    'cache.opsPerNode': { d: 100000, min: 1 },
    'q.perWrite': { d: 1, min: 0 },
    'q.perRead': { d: 0, min: 0 },
    'q.eventBytes': { d: null, min: 1 },
    'q.retentionDays': { d: 7, min: 0 },
    'q.rf': { d: 3, opts: [1, 2, 3, 4, 5] },
    'q.groups': { d: 2, min: 1 },
    'q.partMBs': { d: 10, min: 0.01 },
    'q.minPartitions': { d: 6, min: 1 },
    'q.brokerMBs': { d: 50, min: 1 },
    'q.brokerDiskGB': { d: 1000, min: 1 },
    'files.perDay': { d: null, min: 0 },
    'files.downloads': { d: 10, min: 0 },
    'files.cdnHitPct': { d: 90, min: 0, max: 100 },
    'files.retention': { d: 0, min: 0 },
    'files.uplinkMbps': { d: 10, min: 0.01 },
    'streams.retention': { d: 1, min: 0 },
    'gpu.util': { d: 70, min: 5, max: 100 },
    'gpu.prefill': { d: 0.1, min: 0, max: 1 },
    'gpu.kvPct': { d: 20, min: 0, max: 500 },
    'cost.otherPct': { d: 10, min: 0, max: 500 }
  };

  /* Строки списков: значения по умолчанию полей. */
  var ROWS = {
    flows: { name: '', share: null, write: 10, req: 500, resp: 1000, rec: null, recs: 1, cpu: null, reqJson: '', respJson: '' },
    fileTypes: { name: '', ext: '', share: null, avgMB: 1, maxMB: 10, deriv: 0 },
    streams: { name: '', perDay: null, minutes: 5, conc: null, inKbps: 0, outKbps: 0, cdn: false, recPct: 0, storeKbps: null, vcpu: 0 },
    gpu: { name: '', kind: 'llm', gpu: 'L4', rps: null, conc: null, inTok: 1000, outTok: 200, paramsB: 8, prec: 'fp16', perGpu: null, minRep: 1, apiIn: null, apiOut: null }
  };
  var RANGE = { share: [0, 100], write: [0, 100], recPct: [0, 100], minRep: [1, 1e5], paramsB: [0.01, 1e4], perGpu: [0.001, Infinity] };
  var ROW_OPTS = { kind: ['llm', 'stream', 'rps'], prec: ['fp16', 'int8', 'int4'] };
  var ROW_TEXT = { name: 1, ext: 1, reqJson: 1, respJson: 1 };
  var BPP = { fp16: 2, int8: 1, int4: 0.5 };          // байт на параметр модели
  var DR = { none: [0, 0], backup: [0, 1], warm: [0.5, 1], active: [1, 1] };  // доля [вычислений, хранения] во втором регионе
  var CAT = { app: 'c', transcode: 'c', dbNodes: 'c', cache: 'c', kafka: 'c', gpu: 'c', dbDisk: 's', dbBackup: 's', obj: 's', objReq: 't', cdn: 't', egress: 't', lb: 't' };
  var PROVIDERS = ['aws', 'yc', 'onprem'];

  /* ---------- утилиты ---------- */
  function isEmpty(x) { return x === undefined || x === null || x === ''; }
  function coerce(x) { return (typeof x === 'string' && x.trim() !== '' && !isNaN(+x)) ? +x : x; }
  function okDef(x, d) {
    if (d.opts) return d.opts.indexOf(x) >= 0;
    if (typeof x !== 'number' || !isFinite(x)) return false;
    return !(d.min !== undefined && x < d.min) && !(d.max !== undefined && x > d.max);
  }
  function sum(a, k) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i][k] || 0; return s; }
  function ceil(x) { return Math.ceil(x - 1e-9); }

  /* Число из ввода: «10k», «2,5M», «1 000 000», «1e6»; en допускает «1,000». null — пусто, NaN — ошибка. */
  function parseNum(s, lang) {
    if (typeof s === 'number') return isFinite(s) ? s : NaN;
    if (s === null || s === undefined) return null;
    var t = String(s).replace(/[\s  _]/g, '');
    if (t === '') return null;
    if (lang === 'en' && /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?[a-zа-я]?$/i.test(t)) t = t.replace(/,/g, '');
    else t = t.replace(',', '.');
    var m = t.match(/^(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([kкmмbgг]?)$/i);
    if (!m) return NaN;
    var mult = { '': 1, k: 1e3, 'к': 1e3, m: 1e6, 'м': 1e6, b: 1e9, g: 1e9, 'г': 1e9 }[m[2].toLowerCase()];
    return parseFloat(m[1]) * mult;
  }

  function utf8Len(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }
  /* Размер примера контракта: минифицированный JSON в UTF-8; не JSON — длина текста и ok: false. */
  function jsonBytes(text) {
    var s = String(text || '').trim();
    if (!s) return { bytes: 0, ok: true };
    try { return { bytes: utf8Len(JSON.stringify(JSON.parse(s))), ok: true }; }
    catch (e) { return { bytes: utf8Len(s), ok: false }; }
  }

  /* Ступенчатая цена: «0.09@10TB; 0.085@50TB; 0.05» — цена за ГБ до накопленного объёма. */
  function parseTiers(x, mult) {
    if (typeof x === 'number') return isFinite(x) ? [{ to: Infinity, p: x * mult }] : null;
    var parts = String(x).split(';'), out = [];
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].trim();
      if (!s) continue;
      var m = s.match(/^([\d.,]+)\s*(?:@\s*([\d.,]+)\s*(GB|TB|PB)?)?$/i);
      if (!m) return null;
      var p = parseFloat(m[1].replace(',', '.'));
      var to = m[2] ? parseFloat(m[2].replace(',', '.')) * { GB: 1, TB: 1e3, PB: 1e6 }[(m[3] || 'GB').toUpperCase()] : Infinity;
      if (!isFinite(p)) return null;
      out.push({ to: to, p: p * mult });
    }
    return out.length ? out : null;
  }
  function tierCost(gb, tiers) {
    if (!tiers) return NaN;
    var cost = 0, prev = 0;
    for (var i = 0; i < tiers.length && gb > prev; i++) {
      cost += (Math.min(gb, tiers[i].to) - prev) * tiers[i].p;
      prev = tiers[i].to;
    }
    return cost;
  }

  /* ---------- цены ---------- */
  /* On-prem: цены выводятся из параметров железа. Месяц сервера = цена ÷ срок + стойка;
     половина — на vCPU, половина — на память; сверху эксплуатация (люди, лицензии). */
  function onpremItems(book, ov) {
    var d = book.onprem, o = {};
    function g(k) { var v = parseNum(ov['onprem.' + k]); return (v === null || isNaN(v)) ? d[k] : v; }
    var ops = 1 + g('opsPct') / 100, am = g('amortMonths');
    var srv = g('serverUSD') / am + g('coloMonth');
    o.vcpuH = srv * 0.5 / g('serverVcpu') / H_MONTH * ops;
    o.ramGBh = srv * 0.5 / g('serverRamGB') / H_MONTH * ops;
    o.dbVcpuH = o.vcpuH; o.dbRamGBh = o.ramGBh;
    o.dbStorageGBm = g('nvmeTB') / 1000 / am * 2 * ops;                 // зеркало RAID 1/10
    o.backupGBm = g('hddTB') / 1000 / am * g('objCopies') * ops;
    o.backupFreePct = 0;
    o.cacheGBh = srv / g('serverRamGB') / H_MONTH * ops;                // узел кэша упирается в память
    o.kafkaBrokerH = 2 * o.vcpuH + 8 * o.ramGBh;                       // брокер 2 vCPU / 8 ГБ
    o.kafkaStorageGBm = o.dbStorageGBm;
    o.objGBm = o.backupGBm; o.putPer1k = 0; o.getPer1k = 0;
    o.egressGB = 0; o.egressFreeGB = 0; o.transitMbpsM = g('transitMbps');
    o.cdnGB = g('cdnGB'); o.cdnFreeGB = 0; o.cdnReqPer10k = 0; o.originGB = 0;
    o.lbMonth = 0; o.lbGB = 0; o.interRegionGB = 0;
    Object.keys(book.gpus).forEach(function (t) {
      var card = g('gpu.' + t);
      var power = book.gpus[t].watt / 1000 * H_MONTH * g('kwh') * g('pue');
      o['gpuH.' + t] = card ? (card * (1 + g('gpuHostPct') / 100) / am + power) / H_MONTH * ops : null;
    });
    return o;
  }

  /* Цены выбранного провайдера в USD. Переопределения: ov['aws.vcpuH'], ov['fx.rub'], ov['onprem.serverUSD']. */
  function resolvePrices(book, ov, prov) {
    ov = ov || {};
    var fx = parseNum(ov['fx.rub']); if (!(fx > 0)) fx = book.fxRub;
    var base = prov === 'onprem' ? onpremItems(book, ov) : null;
    var P = { prov: prov, fx: fx, bad: [] };
    book.items.forEach(function (it) {
      var o = ov[prov + '.' + it.k], raw = !isEmpty(o) ? o : (base ? base[it.k] : it[prov]);
      var mult = (prov === 'yc' && !it.q) ? 1 / fx : 1;
      if (raw === null || raw === undefined || raw === '') { P[it.k] = null; return; }
      if (it.tier) { P[it.k] = parseTiers(typeof raw === 'string' ? raw : +raw, mult); if (!P[it.k]) P.bad.push(it.k); }
      else { var n = parseNum(raw); P[it.k] = (n === null || isNaN(n)) ? null : n * mult; if (isNaN(n)) P.bad.push(it.k); }
    });
    return P;
  }

  /* ---------- контекст вводных ---------- */
  function Ctx(sc, gpus) {
    this.sc = sc || {}; this.v = this.sc.v || {}; this.mods = this.sc.modules || {};
    this.gpus = gpus || {}; this.src = {}; this.eff = {};
  }
  Ctx.prototype.get = function (k) {
    var d = DEFS[k], raw = coerce(this.v[k]), val, src;
    if (isEmpty(raw)) { val = d.d; src = 'd'; } else if (okDef(raw, d)) { val = raw; src = 'u'; } else { val = d.d; src = 'x'; }
    this.src[k] = src; this.eff[k] = val;
    return val;
  };
  Ctx.prototype.p = function (k, u) { var v = this.get(k); return [v, u, this.src[k] !== 'u']; };
  Ctx.prototype.set = function (k, val, src) { if (this.src[k] !== 'x') this.src[k] = src; this.eff[k] = val; return val; };
  Ctx.prototype.list = function (n) { var a = this.sc[n]; return Array.isArray(a) ? a : []; };
  Ctx.prototype.rf = function (n, i, f) {
    var row = this.list(n)[i] || {}, raw = coerce(row[f]), k = n + '.' + i + '.' + f, val, src;
    if (ROW_TEXT[f]) return isEmpty(raw) ? '' : String(raw);
    if (isEmpty(raw)) { val = ROWS[n][f]; src = 'd'; } else if (this.rowOk(f, raw)) { val = raw; src = 'u'; } else { val = ROWS[n][f]; src = 'x'; }
    this.src[k] = src; this.eff[k] = val;
    return val;
  };
  Ctx.prototype.rp = function (n, i, f, u) { var v = this.rf(n, i, f); return [v, u, this.src[n + '.' + i + '.' + f] !== 'u']; };
  Ctx.prototype.isDef = function (k) { return this.src[k] !== 'u'; };
  Ctx.prototype.rowOk = function (f, x) {
    if (f === 'gpu') return !!this.gpus[x];
    if (f === 'cdn') return typeof x === 'boolean';
    if (ROW_OPTS[f]) return ROW_OPTS[f].indexOf(x) >= 0;
    if (typeof x !== 'number' || !isFinite(x)) return false;
    var r = RANGE[f] || [0, Infinity];
    return x >= r[0] && x <= r[1];
  };

  /* Доли строк списка: пустые делят остаток до 100% поровну, затем нормировка. */
  function shares(ctx, n, cnt) {
    var sh = [], spec = 0, un = 0, i, tot = 0;
    for (i = 0; i < cnt; i++) { var s = ctx.rf(n, i, 'share'); sh.push(s); if (s === null) un++; else spec += s; }
    var rest = Math.max(0, 100 - spec);
    for (i = 0; i < cnt; i++) { if (sh[i] === null) sh[i] = ctx.set(n + '.' + i + '.share', un ? rest / un : 0, 'd'); tot += sh[i]; }
    return { pct: sh, total: tot, frac: sh.map(function (s) { return tot > 0 ? s / tot : 1 / cnt; }) };
  }

  /* Накопленный объём к концу месяца m: начальный + Σ приростов base·(1+g)^(k−1) с учётом срока хранения R. */
  function accum(init, base, g, m, R) {
    var s = (R > 0 && m > R) ? 0 : init;
    for (var k = (R > 0 ? Math.max(1, m - R + 1) : 1); k <= m; k++) s += base * Math.pow(1 + g, k - 1);
    return s;
  }

  /* ---------- срез на месяц m ---------- */
  function snapshot(ctx, P, m, rec) {
    var st = {}, W = [], need = [], mods = ctx.mods, R = { ok: true, m: m };
    function S(b, l, f, p, v, u) { if (rec) (st[b] = st[b] || []).push({ l: l, f: f, p: p || {}, v: v, u: u }); return v; }
    function warn(lv, k, p) { if (rec) W.push({ lv: lv, k: k, p: p || {} }); }
    function pk(k, u) { return ctx.p(k, u); }
    function label(n, i) { var s = ctx.rf(n, i, 'name'); return { raw: s || '#' + (i + 1) }; }

    /* Нагрузка */
    var mode = ctx.get('load.mode'), avg0, peak0, dau = null, act;
    if (mode === 'users') {
      dau = ctx.get('load.dau'); act = ctx.get('load.actions');
      if (dau === null || act === null) return { ok: false, missing: ['load.dau', 'load.actions'].filter(function (k) { return ctx.eff[k] === null; }) };
      avg0 = S('load', 's.rpsAvg', 'f.usersRps', { a: pk('load.dau', 'n'), b: pk('load.actions', 'n') }, dau * act / SEC_DAY, 'rps');
      peak0 = S('load', 's.rpsPeak', 'f.mul', { a: [avg0, 'rps'], k: pk('load.peakFactor', 'n') }, avg0 * ctx.get('load.peakFactor'), 'rps');
    } else {
      var ra = ctx.get('load.rpsAvg'), rp = ctx.get('load.rpsPeak');
      if (ra === null && rp === null) return { ok: false, missing: ['load.rpsAvg'] };
      avg0 = ra !== null ? ra : ctx.set('load.rpsAvg', S('load', 's.rpsAvg', 'f.div', { a: [rp, 'rps'], k: pk('load.peakFactor', 'n') }, rp / ctx.get('load.peakFactor'), 'rps'), 'd');
      peak0 = rp !== null ? rp : ctx.set('load.rpsPeak', S('load', 's.rpsPeak', 'f.mul', { a: [ra, 'rps'], k: pk('load.peakFactor', 'n') }, ra * ctx.get('load.peakFactor'), 'rps'), 'd');
    }
    if (peak0 < avg0) warn('bad', 'w.peakLow');
    var g = ctx.get('growth.pct') / 100, gm = Math.pow(1 + g, m - 1);
    var kp = avg0 > 0 ? peak0 / avg0 : 1, avg = avg0 * gm, peak = peak0 * gm;
    S('load', 's.reqDay', 'f.perDay', { a: [avg, 'rps'] }, avg * SEC_DAY, 'n');
    R.load = { avg: avg, peak: peak, kp: kp, reqDay: avg * SEC_DAY, reqMonth: avg * SEC_MONTH, dau: dau === null ? null : dau * gm };

    /* Потоки запросов */
    var nF = Math.max(1, ctx.list('flows').length), sh = shares(ctx, 'flows', nF), F = [], i;
    for (i = 0; i < nF; i++) {
      var f = { i: i, label: label('flows', i), frac: sh.frac[i], pct: sh.pct[i] };
      f.write = ctx.rf('flows', i, 'write') / 100;
      f.req = sizeField(ctx, i, 'req', 'reqJson', warn, f.label);
      f.resp = sizeField(ctx, i, 'resp', 'respJson', warn, f.label);
      f.avg = avg * f.frac; f.peak = peak * f.frac; f.wAvg = f.avg * f.write; f.rAvg = f.avg - f.wAvg;
      F.push(f);
    }
    if (Math.abs(sh.total - 100) > 0.01) warn('info', 'w.shares', { t: [sh.total, 'pct'] });
    var multi = nF > 1, wAvg = sum(F, 'wAvg'), rAvg = avg - wAvg, wPeak = wAvg * kp, rPeak = rAvg * kp;
    if (multi) F.forEach(function (f) { S('load', f.label, 'f.flow', { a: [avg, 'rps'], s: [f.frac * 100, 'pct'], w: [f.write * 100, 'pct'] }, f.avg, 'rps'); });
    S('load', 's.rw', 'f.rw', { r: [rAvg, 'rps'], w: [wAvg, 'rps'], rp: [rPeak, 'rps'], wp: [wPeak, 'rps'] }, null, null);
    R.load.rAvg = rAvg; R.load.wAvg = wAvg; R.load.rPeak = rPeak; R.load.wPeak = wPeak;

    /* Надёжность */
    var sla = ctx.get('rel.sla'), Z = ctx.get('rel.zones'), down = 1 - sla / 100;
    R.rel = { sla: sla, zones: Z, downMin: down * H_MONTH * 60, downYearH: down * 8760, dr: ctx.get('rel.dr') };
    S('rel', 's.downM', 'f.downM', { a: [sla, 'pct'] }, R.rel.downMin, 'min');
    S('rel', 's.downY', 'f.downY', { a: [sla, 'pct'] }, R.rel.downYearH * 60, 'min');
    if (sla >= 99.95 && Z === 1) warn('bad', 'w.slaZone', { s: [sla, 'pct'] });

    /* Данные (БД) */
    var idx = ctx.get('data.indexPct') / 100, rowsS = 0, bytesS = 0, writers = F.filter(function (f) { return f.write > 0; });
    writers.forEach(function (f) {
      f.recs = ctx.rf('flows', f.i, 'recs');
      f.rec = ctx.rf('flows', f.i, 'rec');
      if (f.rec === null) f.rec = ctx.set('flows.' + f.i + '.rec', f.req + ctx.get('data.metaBytes'), 'd');
      f.rowsS = f.wAvg * f.recs; rowsS += f.rowsS; bytesS += f.rowsS * f.rec;
    });
    if (writers.length === 1 && !multi) {
      var f0 = writers[0];
      S('db', 's.rows', 'f.rows', { a: [f0.wAvg, 'rps'], n: ctx.rp('flows', f0.i, 'recs', 'n') }, rowsS, 'rowsps');
      if (ctx.isDef('flows.' + f0.i + '.rec')) S('db', 's.rowBytes', 'f.rowBytes', { a: [f0.req, 'B'], b: pk('data.metaBytes', 'B') }, f0.rec, 'B');
    } else writers.forEach(function (f) {
      S('db', f.label, 'f.rowsB', { a: [f.wAvg, 'rps'], n: ctx.rp('flows', f.i, 'recs', 'n'), b: [f.rec, 'B', ctx.isDef('flows.' + f.i + '.rec')] }, f.rowsS * f.rec, 'Bps');
    });
    var avgRow = rowsS > 0 ? bytesS / rowsS : 0;
    var dayB = S('db', 's.dbDay', 'f.dbDay', { r: [rowsS, 'rowsps'], b: [avgRow, 'B'], i: pk('data.indexPct', 'pct') }, bytesS * SEC_DAY * (1 + idx), 'B');
    var monthB = S('db', 's.dbMonth', 'f.month', { a: [dayB, 'B'] }, dayB * D_MONTH, 'B');
    var init = ctx.get('data.initialGB') * GB, ret = ctx.get('data.retention');
    var sizeB = accum(init, monthB / gm, g, m, ret);
    S('db', 's.dbSize1', 'f.plus', { a: [init, 'B', ctx.isDef('data.initialGB')], b: [monthB, 'B'] }, sizeB, 'B');

    var util = ctx.get('cpu.util') / 100, dbV = ctx.get('db.vcpu');
    var rowsPk = rowsS * kp, wCap = ctx.get('db.writesPerVcpu') * dbV * util;
    var shW = Math.max(1, ceil(rowsPk / wCap)), shS = Math.max(1, ceil(sizeB / GB / ctx.get('db.maxShardGB')));
    var shards = Math.max(shW, shS);
    S('db', 's.shardsW', 'f.shardsW', { a: [rowsPk, 'rowsps'], c: pk('db.writesPerVcpu', 'n'), v: pk('db.vcpu', 'n'), u: pk('cpu.util', 'pct') }, shW, 'n');
    if (shS > 1) S('db', 's.shardsS', 'f.shardsS', { a: [sizeB, 'B'], c: [ctx.get('db.maxShardGB'), 'GB', ctx.isDef('db.maxShardGB')] }, shS, 'n');
    var hit = mods.cache ? ctx.get('cache.hitPct') / 100 : 0, dbReadsPk = rPeak * (1 - hit);
    if (mods.cache) S('db', 's.dbReads', 'f.afterCache', { a: [rPeak, 'rps'], h: pk('cache.hitPct', 'pct') }, dbReadsPk, 'rps');
    var rCap = ctx.get('db.readsPerVcpu') * dbV * util, repHA = ctx.get('rel.dbReplicas');
    var reps = Math.max(repHA, Math.max(0, ceil(dbReadsPk / shards / rCap) - 1));
    S('db', 's.replicas', 'f.replicas', { h: pk('rel.dbReplicas', 'n'), a: [dbReadsPk, 'rps'], s: [shards, 'n'], c: pk('db.readsPerVcpu', 'n'), v: [dbV, 'n'], u: [util * 100, 'pct'] }, reps, 'n');
    var nodes = S('db', 's.nodes', 'f.nodes', { s: [shards, 'n'], r: [reps, 'n'] }, shards * (1 + reps), 'n');
    var hr = ctx.get('data.headroomPct') / 100;
    var diskB = S('db', 's.disk', 'f.disk', { a: [sizeB, 'B'], h: pk('data.headroomPct', 'pct'), r: [1 + reps, 'n'] }, sizeB * (1 + hr) * (1 + reps), 'B');
    var bDays = ctx.get('rel.backupDays'), backupB = bDays > 0 ? sizeB + dayB * bDays : 0;
    S('db', 's.backup', 'f.backup', { a: [sizeB, 'B'], d: [dayB, 'B'], n: pk('rel.backupDays', 'n') }, backupB, 'B');
    if (shards > 1) warn('bad', shW >= shS ? 'w.shardW' : 'w.shardS', { n: [shards, 'n'] });
    if (Z >= 2 && repHA === 0) warn('bad', 'w.noReplica');
    R.db = { rowsS: rowsS, rowsPk: rowsPk, dayB: dayB, monthB: monthB, sizeB: sizeB, shards: shards, reps: reps, nodes: nodes, vcpu: dbV, ram: dbV * ctx.get('db.ramPerVcpu'), diskB: diskB, backupB: backupB, readsPk: dbReadsPk };

    /* Кэш */
    if (mods.cache) {
      var hot = ctx.get('cache.hotPct') / 100, cov = ctx.get('cache.overheadPct') / 100, readDayB = 0;
      F.forEach(function (f) { readDayB += f.rAvg * f.resp * SEC_DAY; });
      var avgResp = rAvg > 0 ? readDayB / SEC_DAY / rAvg : 0;
      S('cache', 's.readDay', 'f.readDay', { a: [rAvg, 'rps'], b: [avgResp, 'B'] }, readDayB, 'B');
      var memB = S('cache', 's.mem', 'f.mem', { a: [readDayB, 'B'], h: pk('cache.hotPct', 'pct'), o: pk('cache.overheadPct', 'pct') }, readDayB * hot * (1 + cov), 'B');
      if (sizeB > 0 && memB > sizeB * (1 + cov)) memB = S('cache', 's.memCap', 'f.memCap', { a: [sizeB, 'B'], o: [cov * 100, 'pct'] }, sizeB * (1 + cov), 'B');
      var cNode = ctx.get('cache.nodeGB'), ops = rPeak + wPeak;
      var cSh = Math.max(1, ceil(memB / GB / cNode), ceil(ops / ctx.get('cache.opsPerNode')));
      S('cache', 's.cShards', 'f.cShards', { m: [memB, 'B'], n: pk('cache.nodeGB', 'GB'), o: [ops, 'rps'], p: pk('cache.opsPerNode', 'n') }, cSh, 'n');
      var cNodes = S('cache', 's.nodes', 'f.nodes', { s: [cSh, 'n'], r: pk('cache.replicas', 'n') }, cSh * (1 + ctx.get('cache.replicas')), 'n');
      R.cache = { readDayB: readDayB, memB: memB, shards: cSh, nodes: cNodes, nodeGB: cNode, hit: hit, ops: ops, dbReadsPk: dbReadsPk };
    }

    /* Вычисления */
    var vNeed = 0, msSum = 0, msDef = true;
    F.forEach(function (f) {
      f.cpu = ctx.rf('flows', f.i, 'cpu');
      if (f.cpu === null) { f.cpu = ctx.set('flows.' + f.i + '.cpu', ctx.get('cpu.ms'), 'd'); if (!ctx.isDef('cpu.ms')) msDef = false; }
      else msDef = false;
      vNeed += f.peak * f.cpu / 1000; msSum += f.peak * f.cpu;
    });
    vNeed = S('compute', 's.vcpu', 'f.vcpu', { a: [peak, 'rps'], c: [peak > 0 ? msSum / peak : 0, 'ms', msDef], u: pk('cpu.util', 'pct') }, vNeed / util, 'n');
    var vpi = ctx.get('cpu.vcpu'), instC = S('compute', 's.instCpu', 'f.ceilDiv', { a: [vNeed, 'n'], b: pk('cpu.vcpu', 'n') }, ceil(vNeed / vpi), 'n');
    var conns = ctx.get('cpu.conns') * gm, instN = 0;
    if (conns > 0) instN = S('compute', 's.instConn', 'f.ceilDiv', { a: [conns, 'n'], b: pk('cpu.connsPerInst', 'n') }, ceil(conns / ctx.get('cpu.connsPerInst')), 'n');
    var inst = Math.max(instC, instN, 1);
    if (Z >= 2 && ctx.get('rel.zoneLoss')) inst = S('compute', 's.zoneLoss', 'f.zoneLoss', { a: [inst, 'n'], z: [Z, 'n'], y: [Z - 1, 'n'] }, ceil(inst * Z / (Z - 1)), 'n');
    inst = Math.max(inst, ctx.get('cpu.minInst'), Z);
    if (Z > 1) inst = ceil(inst / Z) * Z;
    S('compute', 's.inst', 'f.instFinal', { m: pk('cpu.minInst', 'n'), z: [Z, 'n'] }, inst, 'n');
    R.compute = { vNeed: vNeed, inst: inst, vcpu: vpi, ram: vpi * ctx.get('cpu.ramPerVcpu'), conns: conns };

    /* Очередь (Kafka) */
    if (mods.queue) {
      var pw = ctx.get('q.perWrite'), pRead = ctx.get('q.perRead');
      var evAvg = S('queue', 's.events', 'f.events', { w: [wAvg, 'rps'], a: pk('q.perWrite', 'n'), r: [rAvg, 'rps'], b: pk('q.perRead', 'n') }, wAvg * pw + rAvg * pRead, 'evps');
      var evPk = evAvg * kp, eb = ctx.get('q.eventBytes');
      if (eb === null) {
        var wb = 0, ab = 0;
        F.forEach(function (f) { wb += f.wAvg * f.req; ab += f.avg * f.req; });
        eb = ctx.set('q.eventBytes', wAvg > 0 ? wb / wAvg : (avg > 0 ? ab / avg : 500), 'd');
      }
      var inBs = S('queue', 's.qIn', 'f.qIn', { a: [evPk, 'evps'], b: [eb, 'B', ctx.isDef('q.eventBytes')] }, evPk * eb, 'Bps');
      S('queue', 's.qOut', 'f.mul', { a: [inBs, 'Bps'], k: pk('q.groups', 'n') }, inBs * ctx.get('q.groups'), 'Bps');
      var parts = S('queue', 's.parts', 'f.parts', { m: pk('q.minPartitions', 'n'), a: [inBs, 'Bps'], p: [ctx.get('q.partMBs') * MB, 'Bps', ctx.isDef('q.partMBs')] }, Math.max(ctx.get('q.minPartitions'), ceil(inBs / MB / ctx.get('q.partMBs'))), 'n');
      var rf = ctx.get('q.rf'), qB = S('queue', 's.qStore', 'f.qStore', { a: [evAvg, 'evps'], b: [eb, 'B'], d: pk('q.retentionDays', 'n'), r: pk('q.rf', 'n') }, evAvg * eb * SEC_DAY * ctx.get('q.retentionDays') * rf, 'B');
      var qDisk = qB * (1 + hr);
      var brokers = Math.max(rf, ceil(qDisk / GB / ctx.get('q.brokerDiskGB')), ceil(inBs / MB * rf / ctx.get('q.brokerMBs')));
      if (Z > 1) brokers = ceil(brokers / Z) * Z;
      S('queue', 's.brokers', 'f.brokers', { r: [rf, 'n'], a: [qDisk, 'B'], d: [ctx.get('q.brokerDiskGB'), 'GB', ctx.isDef('q.brokerDiskGB')], i: [inBs, 'Bps'], t: [ctx.get('q.brokerMBs') * MB, 'Bps', ctx.isDef('q.brokerMBs')], z: [Z, 'n'] }, brokers, 'n');
      R.queue = { evAvg: evAvg, evPk: evPk, inBs: inBs, outBs: inBs * ctx.get('q.groups'), parts: parts, storeB: qB, diskB: qDisk, brokers: brokers };
    }

    /* Файлы и CDN */
    if (mods.files) {
      var perDay0 = ctx.get('files.perDay');
      if (perDay0 === null) { need.push('files.perDay'); warn('bad', 'w.needFiles'); }
      else {
        var nT = Math.max(1, ctx.list('fileTypes').length), fsh = shares(ctx, 'fileTypes', nT), T = [], avgB = 0, storeB = 0, putK = 0;
        var up = ctx.get('files.uplinkMbps');
        for (i = 0; i < nT; i++) {
          var t = { i: i, label: label('fileTypes', i), frac: fsh.frac[i] };
          t.avgMB = ctx.rf('fileTypes', i, 'avgMB'); t.maxMB = ctx.rf('fileTypes', i, 'maxMB'); t.deriv = ctx.rf('fileTypes', i, 'deriv') / 100;
          avgB += t.frac * t.avgMB * MB; storeB += t.frac * t.avgMB * MB * (1 + t.deriv); putK += t.frac * (t.deriv > 0 ? 1 : 0);
          t.upSec = S('files', t.label, 'f.upTime', { a: [t.maxMB * MB, 'B', ctx.isDef('fileTypes.' + i + '.maxMB')], u: pk('files.uplinkMbps', 'Mbps') }, t.maxMB * 8 / up, 's');
          if (t.maxMB < t.avgMB) warn('bad', 'w.maxLtAvg', { t: [0, 'raw', t.label.raw] });
          if (t.maxMB > 5e6) warn('bad', 'w.s3max', { t: [0, 'raw', t.label.raw] });
          else if (t.maxMB > 100) warn('info', 'w.multipart', { t: [0, 'raw', t.label.raw], p: [Math.max(16, ceil(t.maxMB / 10000)) * MB, 'B'], n: [ceil(t.maxMB / Math.max(16, ceil(t.maxMB / 10000))), 'n'] });
          if (t.upSec > 60) warn('info', 'w.resumable', { t: [0, 'raw', t.label.raw], s: [t.upSec, 's'] });
          T.push(t);
        }
        if (Math.abs(fsh.total - 100) > 0.01) warn('info', 'w.fileShares', { t: [fsh.total, 'pct'] });
        var perDay = perDay0 * gm, kf = ctx.get('load.peakFactor');
        S('files', 's.fileAvg', 'f.fileAvg', {}, avgB, 'B');
        var addB = S('files', 's.fileMonth', 'f.fileMonth', { a: [perDay, 'n'], b: [storeB, 'B'] }, perDay * D_MONTH * storeB, 'B');
        var storedB = accum(0, addB / gm, g, m, ctx.get('files.retention'));
        S('files', 's.fileStored', 'f.eq', { a: [storedB, 'B'] }, storedB, 'B');
        var upPk = perDay / SEC_DAY * kf;
        var inPkBps = S('files', 's.fileIn', 'f.fileBw', { a: [upPk, 'n'], b: [avgB, 'B'] }, upPk * avgB * 8, 'bps');
        var hitC = ctx.get('files.cdnHitPct') / 100, dlDay = perDay * ctx.get('files.downloads');
        var outPkBps = S('files', 's.fileOut', 'f.fileBw', { a: [dlDay / SEC_DAY * kf, 'n'], b: [avgB, 'B'] }, dlDay / SEC_DAY * kf * avgB * 8, 'bps');
        var dlGB = S('files', 's.dlMonth', 'f.dlMonth', { a: [perDay, 'n'], d: pk('files.downloads', 'n'), b: [avgB, 'B'] }, dlDay * D_MONTH * avgB, 'B') / GB;
        var cdn = hitC > 0;
        if (cdn) S('files', 's.origin', 'f.afterCache', { a: [dlGB * GB, 'B'], h: pk('files.cdnHitPct', 'pct') }, dlGB * (1 - hitC) * GB, 'B');
        R.files = {
          types: T, perDay: perDay, avgB: avgB, addB: addB, storedB: storedB, inPkBps: inPkBps, outPkBps: outPkBps, cdn: cdn,
          cdnGB: cdn ? dlGB : 0, originGB: cdn ? dlGB * (1 - hitC) : 0, egressGB: cdn ? 0 : dlGB, originPkBps: cdn ? outPkBps * (1 - hitC) : 0,
          puts: perDay * D_MONTH * (1 + putK), gets: dlDay * D_MONTH * (cdn ? 1 - hitC : 1), cdnReq: cdn ? dlDay * D_MONTH : 0,
          maxUpSec: Math.max.apply(null, T.map(function (x) { return x.upSec; }))
        };
      }
    }

    /* Потоки аудио и видео */
    if (mods.streams) {
      var nS = Math.max(1, ctx.list('streams').length), pfS = ctx.get('load.peakFactor'), sr = { inBps: 0, outBps: 0, outCdnBps: 0, outGB: 0, outCdnGB: 0, recGB0: 0, vcpu: 0, conc: 0, rows: [] };
      for (i = 0; i < nS; i++) {
        var pd = ctx.rf('streams', i, 'perDay'), cc = ctx.rf('streams', i, 'conc'), lb = label('streams', i);
        if (pd === null && cc === null) { need.push('streams.' + i + '.perDay'); warn('bad', 'w.needRow', { t: [0, 'raw', lb.raw] }); continue; }
        var mins = ctx.rf('streams', i, 'minutes');
        var cAvg0 = pd !== null ? pd * mins / 1440 : cc / pfS, cPk0 = cc !== null ? cc : cAvg0 * pfS;
        var cAvg = cAvg0 * gm, cPk = cPk0 * gm;
        if (cc === null) S('streams', lb, 'f.conc', { a: [pd, 'n'], m: ctx.rp('streams', i, 'minutes', 'min'), k: pk('load.peakFactor', 'n') }, cPk, 'n');
        var iK = ctx.rf('streams', i, 'inKbps'), oK = ctx.rf('streams', i, 'outKbps'), viaCdn = ctx.rf('streams', i, 'cdn');
        var recP = ctx.rf('streams', i, 'recPct') / 100, stK = ctx.rf('streams', i, 'storeKbps'), vc = ctx.rf('streams', i, 'vcpu');
        if (stK === null) stK = ctx.set('streams.' + i + '.storeKbps', Math.max(iK, oK), 'd');
        var oGB = cAvg * oK * 1000 / 8 * SEC_MONTH / GB;
        sr.inBps += cPk * iK * 1000; sr.outBps += cPk * oK * 1000;
        if (viaCdn) { sr.outCdnBps += cPk * oK * 1000; sr.outCdnGB += oGB; } else sr.outGB += oGB;
        sr.recGB0 += cAvg0 * recP * stK * 1000 / 8 * SEC_MONTH / GB;
        sr.vcpu += cPk * vc; sr.conc += cPk;
        S('streams', lb, 'f.sBw', { c: [cPk, 'n'], i: [iK, 'kbps'], o: [oK, 'kbps'] }, cPk * (iK + oK) * 1000, 'bps');
        sr.rows.push({ label: lb, conc: cPk });
      }
      sr.recB = accum(0, sr.recGB0 * GB, g, m, ctx.get('streams.retention'));
      if (sr.recGB0 > 0) S('streams', 's.recStored', 'f.recStored', { a: [sr.recGB0 * gm * GB, 'B'], r: pk('streams.retention', 'mo') }, sr.recB, 'B');
      if (sr.vcpu > 0) S('streams', 's.transcode', 'f.eq', {}, sr.vcpu, 'n');
      R.streams = sr;
    }

    /* GPU */
    if (mods.gpu) {
      var nG = Math.max(1, ctx.list('gpu').length), gu = ctx.get('gpu.util') / 100, gr = [], pfG = null;
      for (i = 0; i < nG; i++) {
        var kind = ctx.rf('gpu', i, 'kind'), type = ctx.rf('gpu', i, 'gpu'), spec = ctx.gpus[type], gl = label('gpu', i), minRep = ctx.rf('gpu', i, 'minRep'), per, cnt, kpre = 'gpu.' + i + '.';
        var row = { label: gl, type: type, kind: kind, apiUsd: null };
        if (kind === 'llm') {
          var rpsG = ctx.rf('gpu', i, 'rps');
          if (rpsG === null) { need.push(kpre + 'rps'); warn('bad', 'w.needRow', { t: [0, 'raw', gl.raw] }); continue; }
          var inT = ctx.rf('gpu', i, 'inTok'), outT = ctx.rf('gpu', i, 'outTok'), pB = ctx.rf('gpu', i, 'paramsB'), prec = ctx.rf('gpu', i, 'prec');
          per = ctx.rf('gpu', i, 'perGpu');
          if (per === null) per = ctx.set(kpre + 'perGpu', spec.tps * 8 / pB, 'd');
          var memG = S('gpu', gl, 'f.gMem', { p: ctx.rp('gpu', i, 'paramsB', 'n'), b: [BPP[prec], 'n'], k: pk('gpu.kvPct', 'pct') }, pB * BPP[prec] * (1 + ctx.get('gpu.kvPct') / 100), 'GB');
          var perRep = S('gpu', 's.gPerRep', 'f.gPerRep', { a: [memG, 'GB'], m: [spec.mem, 'GB'] }, Math.max(1, ceil(memG / spec.mem)), 'n');
          var tok = S('gpu', 's.gTok', 'f.gTok', { r: [rpsG * gm, 'rps'], o: ctx.rp('gpu', i, 'outTok', 'n'), n: ctx.rp('gpu', i, 'inTok', 'n'), w: pk('gpu.prefill', 'n') }, rpsG * gm * (outT + inT * ctx.get('gpu.prefill')), 'tokps');
          var repsG = S('gpu', 's.gReps', 'f.gReps', { m: ctx.rp('gpu', i, 'minRep', 'n'), t: [tok, 'tokps'], s: [per, 'tokps', ctx.isDef(kpre + 'perGpu')], n: [perRep, 'n'], u: pk('gpu.util', 'pct') }, Math.max(minRep, ceil(tok / (per * perRep * gu))), 'n');
          cnt = repsG * perRep;
          var aIn = ctx.rf('gpu', i, 'apiIn'), aOut = ctx.rf('gpu', i, 'apiOut');
          if (aIn !== null && aOut !== null) {
            if (pfG === null) pfG = ctx.get('load.peakFactor');
            row.apiUsd = rpsG * gm / pfG * SEC_MONTH * (inT * aIn + outT * aOut) / 1e6;
            S('gpu', 's.gApi', 'f.gApi', { r: [rpsG * gm / pfG, 'rps'], n: [inT, 'n'], a: [aIn, 'usdp'], o: [outT, 'n'], b: [aOut, 'usdp'] }, row.apiUsd, 'usd');
          }
        } else {
          var dem = ctx.rf('gpu', i, kind === 'stream' ? 'conc' : 'rps');
          if (dem === null) { need.push(kpre + (kind === 'stream' ? 'conc' : 'rps')); warn('bad', 'w.needRow', { t: [0, 'raw', gl.raw] }); continue; }
          per = ctx.rf('gpu', i, 'perGpu');
          if (per === null) per = ctx.set(kpre + 'perGpu', kind === 'stream' ? spec.streams : 10, 'd');
          cnt = S('gpu', gl, kind === 'stream' ? 'f.gStream' : 'f.gRps', { m: ctx.rp('gpu', i, 'minRep', 'n'), a: [dem * gm, 'n'], s: [per, 'n', ctx.isDef(kpre + 'perGpu')], u: pk('gpu.util', 'pct') }, Math.max(minRep, ceil(dem * gm / (per * gu))), 'n');
        }
        row.count = cnt; gr.push(row);
      }
      R.gpu = { rows: gr, count: sum(gr, 'count') };
    }

    /* Сеть */
    var hdr = ctx.get('net.headerBytes'), apiIn = 0, apiOut = 0;
    F.forEach(function (f) { apiIn += f.avg * (f.req + hdr); apiOut += f.avg * (f.resp + hdr); });
    var fl = R.files, sm = R.streams;
    if (multi) S('net', 's.apiIn', 'f.bwN', { n: [nF, 'n'], h: pk('net.headerBytes', 'B') }, apiIn * kp * 8, 'bps');
    else S('net', 's.apiIn', 'f.bw', { a: [peak, 'rps'], b: [F[0].req, 'B', ctx.isDef('flows.0.req')], h: pk('net.headerBytes', 'B') }, apiIn * kp * 8, 'bps');
    if (multi) S('net', 's.apiOut', 'f.bwN', { n: [nF, 'n'], h: [hdr, 'B', ctx.isDef('net.headerBytes')] }, apiOut * kp * 8, 'bps');
    else S('net', 's.apiOut', 'f.bw', { a: [peak, 'rps'], b: [F[0].resp, 'B', ctx.isDef('flows.0.resp')], h: [hdr, 'B', ctx.isDef('net.headerBytes')] }, apiOut * kp * 8, 'bps');
    var inPk = apiIn * kp * 8 + (fl ? fl.inPkBps : 0) + (sm ? sm.inBps : 0);
    var outPk = apiOut * kp * 8 + (fl ? fl.outPkBps : 0) + (sm ? sm.outBps : 0);
    var cdnPk = (fl && fl.cdn ? fl.outPkBps : 0) + (sm ? sm.outCdnBps : 0);
    if (fl || sm) {
      S('net', 's.inPk', 'f.netSum', { a: [apiIn * kp * 8, 'bps'], f: [fl ? fl.inPkBps : 0, 'bps'], s: [sm ? sm.inBps : 0, 'bps'] }, inPk, 'bps');
      S('net', 's.outPk', 'f.netSum', { a: [apiOut * kp * 8, 'bps'], f: [fl ? fl.outPkBps : 0, 'bps'], s: [sm ? sm.outBps : 0, 'bps'] }, outPk, 'bps');
    }
    var egrPk = outPk - cdnPk + (fl ? fl.originPkBps : 0);
    var egrGB = apiOut * SEC_MONTH / GB + (fl ? fl.egressGB : 0) + (sm ? sm.outGB : 0);
    var cdnGB = (fl ? fl.cdnGB : 0) + (sm ? sm.outCdnGB : 0);
    S('net', 's.egress', 'f.egress', { a: [apiOut, 'Bps'] }, egrGB * GB, 'B');
    if (cdnGB > 0) S('net', 's.cdnMonth', 'f.eq', {}, cdnGB * GB, 'B');
    var lbGB = (apiIn + apiOut) * SEC_MONTH / GB;
    R.net = { inPk: inPk, outPk: outPk, cdnPk: cdnPk, egrPk: egrPk, egrGB: egrGB, cdnGB: cdnGB, lbGB: lbGB, apiInPk: apiIn * kp * 8, apiOutPk: apiOut * kp * 8 };

    /* Стоимость, USD в месяц */
    var L = [];
    function pr(k) { var v = P[k]; return (v === null || v === undefined) ? NaN : v; }
    function line(k, usd, f, p) {
      var bad = !isFinite(usd);
      if (bad) warn('bad', 'w.noPrice', { t: [0, 'raw', k] });
      L.push({ k: k, cat: CAT[k] || '', usd: bad ? 0 : usd, noPrice: bad });
      S('cost.' + k, 's.cost', f, p, bad ? null : usd, 'usd');
    }
    function instCost(n, v, ram, pv, pm) { return n * (v * pv + ram * pm) * H_MONTH; }
    var C = R.compute;
    line('app', instCost(C.inst, C.vcpu, C.ram, pr('vcpuH'), pr('ramGBh')), 'f.cInst', { n: [C.inst, 'n'], c: [C.vcpu, 'n'], pc: [pr('vcpuH'), 'usdp'], r: [C.ram, 'n'], pm: [pr('ramGBh'), 'usdp'] });
    if (sm && sm.vcpu > 0) {
      var tInst = ceil(sm.vcpu / util / C.vcpu);
      line('transcode', instCost(tInst, C.vcpu, C.ram, pr('vcpuH'), pr('ramGBh')), 'f.cInst', { n: [tInst, 'n'], c: [C.vcpu, 'n'], pc: [pr('vcpuH'), 'usdp'], r: [C.ram, 'n'], pm: [pr('ramGBh'), 'usdp'] });
    }
    var D = R.db;
    line('dbNodes', instCost(D.nodes, D.vcpu, D.ram, pr('dbVcpuH'), pr('dbRamGBh')), 'f.cInst', { n: [D.nodes, 'n'], c: [D.vcpu, 'n'], pc: [pr('dbVcpuH'), 'usdp'], r: [D.ram, 'n'], pm: [pr('dbRamGBh'), 'usdp'] });
    line('dbDisk', D.diskB / GB * pr('dbStorageGBm'), 'f.cGBm', { a: [D.diskB / GB, 'GB'], p: [pr('dbStorageGBm'), 'usdp'] });
    if (D.backupB > 0) {
      var freeB = (P.backupFreePct || 0) / 100 * D.sizeB * (1 + hr);
      line('dbBackup', Math.max(0, D.backupB - freeB) / GB * pr('backupGBm'), 'f.cBackup', { a: [D.backupB / GB, 'GB'], f: [freeB / GB, 'GB'], p: [pr('backupGBm'), 'usdp'] });
    }
    if (R.cache) line('cache', R.cache.nodes * R.cache.nodeGB * pr('cacheGBh') * H_MONTH, 'f.cCache', { n: [R.cache.nodes, 'n'], g: [R.cache.nodeGB, 'GB'], p: [pr('cacheGBh'), 'usdp'] });
    if (R.queue) line('kafka', R.queue.brokers * pr('kafkaBrokerH') * H_MONTH + R.queue.diskB / GB * pr('kafkaStorageGBm'), 'f.cKafka', { n: [R.queue.brokers, 'n'], p: [pr('kafkaBrokerH'), 'usdp'], s: [R.queue.diskB / GB, 'GB'], q: [pr('kafkaStorageGBm'), 'usdp'] });
    var objB = (fl ? fl.storedB : 0) + (sm ? sm.recB : 0);
    if (objB > 0) line('obj', tierCost(objB / GB, P.objGBm), 'f.cTier', { a: [objB / GB, 'GB'] });
    if (fl) line('objReq', fl.puts / 1000 * pr('putPer1k') + fl.gets / 1000 * pr('getPer1k'), 'f.cReq', { a: [fl.puts, 'n'], p: [pr('putPer1k'), 'usdp'], b: [fl.gets, 'n'], q: [pr('getPer1k'), 'usdp'] });
    if (cdnGB > 0) {
      var cdnReq = fl ? fl.cdnReq : 0, orig = fl ? fl.originGB : 0;
      line('cdn', tierCost(Math.max(0, cdnGB - (P.cdnFreeGB || 0)), P.cdnGB) + cdnReq / 1e4 * (P.cdnReqPer10k || 0) + orig * (P.originGB || 0),
        'f.cCdn', { a: [cdnGB, 'GB'], f: [P.cdnFreeGB || 0, 'GB'], r: [cdnReq, 'n'], p: [P.cdnReqPer10k || 0, 'usdp'] });
    }
    if (P.prov === 'onprem') line('egress', egrPk / MB * pr('transitMbpsM'), 'f.cTransit', { a: [egrPk / MB, 'Mbps'], p: [pr('transitMbpsM'), 'usdp'] });
    else line('egress', tierCost(Math.max(0, egrGB - (P.egressFreeGB || 0)), P.egressGB), 'f.cEgress', { a: [egrGB, 'GB'], f: [P.egressFreeGB || 0, 'GB'] });
    if (P.prov !== 'onprem') line('lb', pr('lbMonth') + lbGB * pr('lbGB'), 'f.cLb', { b: [pr('lbMonth'), 'usd'], a: [lbGB, 'GB'], p: [pr('lbGB'), 'usdp'] });
    if (R.gpu && R.gpu.count > 0) {
      var gc = 0;
      R.gpu.rows.forEach(function (r) { r.usd = r.count * pr('gpuH.' + r.type) * H_MONTH; gc += r.usd; S('cost.gpu', r.label, 'f.cGpu', { n: [r.count, 'n'], t: [0, 'raw', r.type], p: [pr('gpuH.' + r.type), 'usdp'] }, isFinite(r.usd) ? r.usd : null, 'usd'); });
      line('gpu', gc, 'f.sumAbove', {});
    }
    var dr = DR[R.rel.dr], cSum = 0, sSum = 0;
    L.forEach(function (l) { if (l.cat === 'c') cSum += l.usd; if (l.cat === 's') sSum += l.usd; });
    if (dr[0] + dr[1] > 0) {
      var xferGB = (monthB + (fl ? fl.addB : 0) + (sm ? sm.recGB0 * gm * GB : 0)) / GB;
      line('dr', cSum * dr[0] + sSum * dr[1] + xferGB * pr('interRegionGB'), 'f.cDr', { c: [cSum, 'usd'], k: [dr[0] * 100, 'pct'], s: [sSum, 'usd'], j: [dr[1] * 100, 'pct'], a: [xferGB, 'GB'], p: [pr('interRegionGB'), 'usdp'] });
    }
    L.sort(function (a, b) { return b.usd - a.usd; });
    var sub = sum(L, 'usd'), op = ctx.get('cost.otherPct') / 100;
    if (op > 0) line('other', sub * op, 'f.cOther', { a: [sub, 'usd'], o: pk('cost.otherPct', 'pct') });
    var total = sum(L, 'usd');
    R.cost = { lines: L, total: total, perM: R.load.reqMonth > 0 ? total / (R.load.reqMonth / 1e6) : null, perDau: R.load.dau ? total / R.load.dau : null };
    S('cost', 's.perM', 'f.perM', { a: [total, 'usd'], r: [R.load.reqMonth, 'n'] }, R.cost.perM, 'usdp');
    if (R.load.dau) S('cost', 's.perDau', 'f.perDau', { a: [total, 'usd'], d: [R.load.dau, 'n'] }, R.cost.perDau, 'usdp');

    R.steps = st; R.warnings = W; R.need = need;
    return R;
  }

  /* Размер запроса или ответа: число из поля, иначе размер JSON-примера. */
  function sizeField(ctx, i, f, jf, warn, lb) {
    var row = ctx.list('flows')[i] || {}, k = 'flows.' + i + '.' + f;
    if (isEmpty(row[f]) && !isEmpty(row[jf]) && String(row[jf]).trim()) {
      var js = jsonBytes(row[jf]);
      if (!js.ok) warn('bad', 'w.json', { t: [0, 'raw', lb.raw] });
      return ctx.set(k, js.bytes, 'u');
    }
    return ctx.rf('flows', i, f);
  }

  /* ---------- точка входа ---------- */
  function compute(sc, book) {
    sc = sc || {};
    var prov = PROVIDERS.indexOf(sc.provider) >= 0 ? sc.provider : 'aws';
    var ctx = new Ctx(sc, book.gpus), P = resolvePrices(book, sc.prices, prov);
    var r = snapshot(ctx, P, 1, true);
    r.provider = prov; r.prices = P;
    var eff = {}, src = {}, k;
    for (k in ctx.eff) eff[k] = ctx.eff[k];
    for (k in ctx.src) src[k] = ctx.src[k];
    r.eff = eff; r.src = src;
    r.invalid = Object.keys(src).filter(function (x) { return src[x] === 'x'; });
    var keys = Object.keys(src).filter(function (x) { return x !== 'load.mode'; });
    r.filled = keys.filter(function (x) { return src[x] === 'u'; }).length; r.fields = keys.length;
    if (!r.ok) { r.warnings = []; r.need = []; return r; }
    if (P.bad.length) r.warnings.push({ lv: 'bad', k: 'w.badPrice', p: { t: [0, 'raw', P.bad.join(', ')] } });

    var H = ctx.get('growth.horizon'), series = [], sumAll = 0, sumYear = 0;
    for (var m = 1; m <= H; m++) {
      var s = m === 1 ? r : snapshot(ctx, P, m, false);
      series.push({ m: m, rpsPeak: s.load.peak, dbB: s.db.sizeB, objB: (s.files ? s.files.storedB : 0) + (s.streams ? s.streams.recB : 0), cost: s.cost.total, inst: s.compute.inst, shards: s.db.shards });
      sumAll += s.cost.total; if (m <= 12) sumYear += s.cost.total;
    }
    r.series = series;
    r.db.yearB = series[11].dbB; r.db.horizonB = series[H - 1].dbB; r.db.horizon = H;
    var gp = [ctx.get('growth.pct'), 'pct', ctx.isDef('growth.pct')], rt = [ctx.get('data.retention'), 'mo', ctx.isDef('data.retention')];
    r.steps.db.splice(r.steps.db.findIndex(function (x) { return x.l === 's.dbSize1'; }) + 1, 0,
      { l: 's.dbYear', f: 'f.grow', p: { a: [r.db.monthB, 'B'], g: gp, m: [12, 'n'], r: rt }, v: r.db.yearB, u: 'B' });
    if (H > 12) r.steps.db.push({ l: 's.dbHorizon', f: 'f.grow', p: { a: [r.db.monthB, 'B'], g: gp, m: [H, 'n'], r: rt }, v: r.db.horizonB, u: 'B' });
    r.cost.horizon = series[H - 1].cost; r.cost.sum = sumAll; r.cost.sumYear = sumYear; r.horizon = H;
    return r;
  }

  return {
    compute: compute, resolvePrices: resolvePrices, onpremItems: onpremItems,
    parseNum: parseNum, jsonBytes: jsonBytes, parseTiers: parseTiers, tierCost: tierCost, accum: accum,
    DEFS: DEFS, ROWS: ROWS, PROVIDERS: PROVIDERS,
    K: { SEC_DAY: SEC_DAY, H_MONTH: H_MONTH, D_MONTH: D_MONTH, SEC_MONTH: SEC_MONTH }
  };
}));
