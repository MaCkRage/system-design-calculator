/* Калькулятор system design — интерфейс. Нужны SDCore, SD_PRICES, SD_TEMPLATES, SD_I18N.
   Состояние — S.sc (сценарий, он же экспорт), расчёт — SDCore.compute. Сохранение — только экспорт/импорт JSON. */
(function (root) {
  'use strict';

  const isRps = s => (s.v['load.mode'] || 'rps') === 'rps';
  const isUsers = s => s.v['load.mode'] === 'users';
  const multiZone = s => (s.v['rel.zones'] === undefined ? 2 : s.v['rel.zones']) >= 2;

  /* Поля разделов. adv — в «Допущениях», when — условие показа, u — единица в поле. */
  const SECTIONS = [
    { id: 'load', open: true, fields: [
      { k: 'load.mode', t: 'seg', wide: 1 },
      { k: 'load.rpsAvg', u: 'rps', when: isRps }, { k: 'load.rpsPeak', u: 'rps', when: isRps },
      { k: 'load.dau', when: isUsers }, { k: 'load.actions', u: 'perDay', when: isUsers },
      { k: 'load.peakFactor', u: 'x' }, { k: 'growth.pct', u: 'pctMo' },
      { k: 'growth.horizon', t: 'seg', wide: 1 }
    ] },
    { id: 'flows', open: true, list: 'flows' },
    { id: 'data', fields: [
      { k: 'data.initialGB', u: 'GB' }, { k: 'data.retention', u: 'mo' },
      { k: 'data.indexPct', u: 'pct', adv: 1 }, { k: 'data.metaBytes', u: 'B', adv: 1 }, { k: 'data.headroomPct', u: 'pct', adv: 1 },
      { k: 'db.vcpu', t: 'sel', adv: 1 }, { k: 'db.ramPerVcpu', u: 'GB', adv: 1 },
      { k: 'db.writesPerVcpu', u: 'perS', adv: 1 }, { k: 'db.readsPerVcpu', u: 'perS', adv: 1 }, { k: 'db.maxShardGB', u: 'GB', adv: 1 }
    ] },
    { id: 'compute', fields: [
      { k: 'cpu.ms', u: 'ms' }, { k: 'cpu.conns' },
      { k: 'cpu.util', u: 'pct', adv: 1 }, { k: 'cpu.vcpu', t: 'sel', adv: 1 }, { k: 'cpu.ramPerVcpu', u: 'GB', adv: 1 },
      { k: 'cpu.minInst', adv: 1 }, { k: 'cpu.connsPerInst', adv: 1 }, { k: 'net.headerBytes', u: 'B', adv: 1 }
    ] },
    { id: 'rel', fields: [
      { k: 'rel.sla', t: 'sel' }, { k: 'rel.dr', t: 'sel' }, { k: 'rel.zones', t: 'seg', wide: 1 }, { k: 'rel.zoneLoss', t: 'bool', when: multiZone },
      { k: 'rel.dbReplicas' }, { k: 'rel.backupDays', u: 'days' }
    ] },
    { id: 'cache', mod: 1, fields: [
      { k: 'cache.hitPct', u: 'pct' }, { k: 'cache.hotPct', u: 'pct' },
      { k: 'cache.overheadPct', u: 'pct', adv: 1 }, { k: 'cache.replicas', adv: 1 }, { k: 'cache.nodeGB', u: 'GB', adv: 1 }, { k: 'cache.opsPerNode', u: 'perS', adv: 1 }
    ] },
    { id: 'queue', mod: 1, fields: [
      { k: 'q.perWrite' }, { k: 'q.perRead' }, { k: 'q.eventBytes', u: 'B' }, { k: 'q.retentionDays', u: 'days' },
      { k: 'q.rf', t: 'sel', adv: 1 }, { k: 'q.groups', adv: 1 }, { k: 'q.partMBs', u: 'MBs', adv: 1 }, { k: 'q.minPartitions', adv: 1 },
      { k: 'q.brokerMBs', u: 'MBs', adv: 1 }, { k: 'q.brokerDiskGB', u: 'GB', adv: 1 }
    ] },
    { id: 'files', mod: 1, list: 'fileTypes', fields: [
      { k: 'files.perDay' }, { k: 'files.downloads' }, { k: 'files.cdnHitPct', u: 'pct' },
      { k: 'files.retention', u: 'mo' }, { k: 'files.uplinkMbps', u: 'Mbps' }
    ] },
    { id: 'streams', mod: 1, list: 'streams', fields: [{ k: 'streams.retention', u: 'mo' }] },
    { id: 'gpu', mod: 1, list: 'gpu', fields: [{ k: 'gpu.util', u: 'pct' }, { k: 'gpu.prefill', adv: 1 }, { k: 'gpu.kvPct', u: 'pct', adv: 1 }] }
  ];
  /* Поля строк списков. kinds — для каких типов строки GPU показывать. */
  const LISTS = {
    flows: [{ f: 'share', u: 'pct' }, { f: 'write', u: 'pct' }, { f: 'req', u: 'B' }, { f: 'resp', u: 'B' }, { f: 'rec', u: 'B' }, { f: 'recs' }, { f: 'cpu', u: 'ms' }],
    fileTypes: [{ f: 'ext', t: 'text', wide: 1 }, { f: 'share', u: 'pct' }, { f: 'avgMB', u: 'MB' }, { f: 'maxMB', u: 'MB' }, { f: 'deriv', u: 'pct' }],
    streams: [{ f: 'perDay' }, { f: 'minutes', u: 'min' }, { f: 'conc' }, { f: 'inKbps', u: 'kbps' }, { f: 'outKbps', u: 'kbps' }, { f: 'storeKbps', u: 'kbps' }, { f: 'recPct', u: 'pct' }, { f: 'vcpu' }, { f: 'cdn', t: 'bool', wide: 1 }],
    gpu: [{ f: 'kind', t: 'seg', wide: 1 }, { f: 'gpu', t: 'sel' }, { f: 'prec', t: 'sel', kinds: ['llm'] },
      { f: 'rps', u: 'rps', kinds: ['llm', 'rps'] }, { f: 'conc', kinds: ['stream'] },
      { f: 'inTok', u: 'tok', kinds: ['llm'] }, { f: 'outTok', u: 'tok', kinds: ['llm'] }, { f: 'paramsB', u: 'bn', kinds: ['llm'] },
      { f: 'perGpu' }, { f: 'minRep' }, { f: 'apiIn', u: 'perMtok', kinds: ['llm'] }, { f: 'apiOut', u: 'perMtok', kinds: ['llm'] }]
  };
  const ROW_OPTS = { kind: ['llm', 'stream', 'rps'], prec: ['fp16', 'int8', 'int4'] };
  const LIST_NAMES = ['flows', 'fileTypes', 'streams', 'gpu'];

  if (typeof module === 'object' && module.exports) { module.exports = { SECTIONS: SECTIONS, LISTS: LISTS, ROW_OPTS: ROW_OPTS }; return; }

  const C = root.SDCore, BOOK = root.SD_PRICES, TPL = root.SD_TEMPLATES, I18N = root.SD_I18N;
  const emptySc = () => ({ name: '', provider: 'aws', modules: {}, v: {}, flows: [{}], fileTypes: [{}], streams: [{}], gpu: [{}], prices: {} });
  const S = { lang: 'ru', rough: false, tab: 'calc', sc: emptySc(), res: null, cards: {}, secOpen: {}, advOpen: {}, json: {}, badText: {}, dirty: false };

  /* ---------- утилиты ---------- */
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const idOf = k => 'f-' + k.replace(/[^\w-]/g, '_');
  const has = k => (I18N[S.lang] || {})[k] !== undefined || I18N.ru[k] !== undefined;
  function t(k, p) {
    let s = (I18N[S.lang] || {})[k];
    if (s === undefined) s = I18N.ru[k];
    if (s === undefined) return k;
    return p ? s.replace(/\{(\w+)\}/g, (m, x) => (p[x] !== undefined ? p[x] : m)) : s;
  }

  /* ---------- числа и единицы ---------- */
  const loc = () => (S.lang === 'ru' ? 'ru-RU' : 'en-US');
  const nf = (v, d) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d }).format(v);
  const sig = (v, n) => new Intl.NumberFormat(loc(), { maximumSignificantDigits: n }).format(v);
  /* Обычный режим: целые от 1000, дробные — по digits(). «Грубо»: одна значащая цифра. */
  function round(v) {
    if (!isFinite(v) || v === 0) return v;
    if (!S.rough) return Math.abs(v) >= 1000 ? Math.round(v) : v;
    const p = Math.pow(10, Math.floor(Math.log10(Math.abs(v))));
    return Math.round(v / p) * p;
  }
  function digits(a) { return a === 0 || a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : Math.min(6, 2 - Math.floor(Math.log10(a))); }
  function num(v, exact) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    if (exact && Number.isInteger(v) && (!S.rough || Math.abs(v) < 100)) return nf(v, 0);
    const x = round(v);
    return (S.rough && x !== v ? '≈' : '') + nf(x, digits(Math.abs(x)));
  }
  function scaled(v, units) {
    if (!isFinite(v)) return '—';
    let x = round(v), i = 0;
    while (Math.abs(x) >= 1000 && i < units.length - 1) { x /= 1000; i++; }
    x = parseFloat(x.toPrecision(12));
    return (S.rough && round(v) !== v ? '≈' : '') + nf(x, digits(Math.abs(x))) + ' ' + units[i];
  }
  function money(v) { const s = num(v); return s.charAt(0) === '≈' ? '≈$' + s.slice(1) : '$' + s; }
  function dur(sec) {
    if (sec < 120) return num(sec) + ' ' + t('u.sec');
    if (sec < 7200) return num(sec / 60) + ' ' + t('u.min');
    if (sec < 172800) return num(sec / 3600) + ' ' + t('u.hour');
    return num(sec / 86400) + ' ' + t('u.days');
  }
  function fmt(v, u) {
    if (u === 'raw') return esc(v);
    if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return '—';
    const B = t('u.bytes').split(','), b = t('u.bits').split(',');
    switch (u) {
      case 'B': return scaled(v, B);
      case 'GB': return scaled(v * 1e9, B);
      case 'Bps': return scaled(v, B) + t('u.perSec');
      case 'bps': return scaled(v, b);
      case 'kbps': return scaled(v * 1e3, b);
      case 'Mbps': return scaled(v * 1e6, b);
      case 'usd': return money(v);
      case 'usdp': return '$' + sig(v, 4);
      case 'n': return num(v, true);
      case 'pct': return num(v) + '%';
      case 's': return dur(v);
      case 'min': return dur(v * 60);
      default: return num(v) + (u && has('u.' + u) ? ' ' + t('u.' + u) : '');
    }
  }
  const inputVal = v => (typeof v === 'number' ? new Intl.NumberFormat(loc(), { maximumFractionDigits: 10 }).format(v) : String(v));
  const dateFmt = d => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: S.lang === 'ru' ? '2-digit' : 'short', year: 'numeric' }).format(new Date(d + 'T00:00:00'));

  /* ---------- расчёт ---------- */
  function recalc() { S.res = C.compute(S.sc, BOOK); }
  function update() { recalc(); renderResults(); syncInputs(); syncDerived(); renderChrome(); }
  function renderAll() { recalc(); renderChrome(); renderInputs(); renderResults(); renderTemplates(); renderPrices(); syncInputs(); syncDerived(); }

  /* ---------- шапка ---------- */
  function seg(attr, cur, opts, label) {
    return `<div class="seg" role="radiogroup" aria-label="${esc(label)}">` + opts.map(o =>
      `<button type="button" role="radio" aria-checked="${o[0] === cur}" ${attr}="${esc(o[0])}">${esc(o[1])}</button>`).join('') + '</div>';
  }
  function renderChrome() {
    document.documentElement.lang = S.lang;
    document.title = t('app.title');
    $('#title').textContent = t('app.title');
    $('#tabs').innerHTML = ['calc', 'templates', 'prices'].map(id =>
      `<button type="button" role="tab" id="tb-${id}" aria-selected="${S.tab === id}" aria-controls="tab-${id}" data-tab="${id}">${esc(t('tab.' + id))}</button>`).join('');
    $('#tools').innerHTML =
      seg('data-prov', S.sc.provider, C.PROVIDERS.map(p => [p, t('prov.' + p)]), t('ui.provider')) +
      `<button type="button" class="tgl" data-act="rough" aria-pressed="${S.rough}" title="${esc(t('ui.roughTip'))}">≈ ${esc(t('ui.rough'))}</button>` +
      seg('data-lang', S.lang, [['ru', 'RU'], ['en', 'EN']], t('ui.lang')) +
      `<button type="button" class="btn ghost" data-act="import">${esc(t('io.import'))}</button>` +
      `<button type="button" class="btn" data-act="export">${esc(t('io.export'))}${S.dirty ? `<span class="dot" title="${esc(t('io.dirty'))}" aria-label="${esc(t('io.dirty'))}"></span>` : ''}</button>`;
    ['calc', 'templates', 'prices'].forEach(id => { $('#tab-' + id).hidden = S.tab !== id; });
  }

  /* ---------- поля ---------- */
  function optLabel(k, o) {
    if (typeof o === 'boolean') return t('o.bool.' + o);
    if (has('o.' + k + '.' + o)) return t('o.' + k + '.' + o);
    if (typeof o === 'number') return nf(o, 3) + (k === 'rel.sla' ? '%' : '');
    return String(o);
  }
  function hintAttr(key) { return has(key) ? ` title="${esc(t(key))}"` : ''; }
  function effOf(k) { const v = S.sc.v[k]; return v === undefined ? C.DEFS[k].d : v; }
  function valOf(key, v) { return S.badText[key] !== undefined ? S.badText[key] : (v === undefined || v === null ? '' : inputVal(v)); }
  function unitTag(u) { return u ? `<i>${esc(t('u.' + u))}</i>` : ''; }

  function scalarField(f) {
    const k = f.k, def = C.DEFS[k], id = idOf(k), lab = esc(t('l.' + k)), tt = hintAttr('h.' + k), w = f.wide ? ' wide' : '';
    if (f.t === 'seg') {
      const cur = effOf(k);
      return `<div class="fld${w}"${tt}><span class="lb" id="${id}-l">${lab}</span><div class="seg" role="radiogroup" aria-labelledby="${id}-l">` +
        def.opts.map(o => `<button type="button" role="radio" aria-checked="${o === cur}" data-k="${k}" data-val="${esc(JSON.stringify(o))}">${esc(optLabel(k, o))}</button>`).join('') + '</div></div>';
    }
    if (f.t === 'sel') {
      return `<label class="fld${w}"${tt}><span class="lb">${lab}</span><select id="${id}" data-k="${k}"><option value="">${esc(t('ui.byDefault', { v: optLabel(k, def.d) }))}</option>` +
        def.opts.map(o => `<option value="${esc(JSON.stringify(o))}"${S.sc.v[k] === o ? ' selected' : ''}>${esc(optLabel(k, o))}</option>`).join('') + '</select></label>';
    }
    if (f.t === 'bool') {
      return `<label class="fld swf${w}"${tt}><input type="checkbox" class="sw" data-k="${k}"${effOf(k) ? ' checked' : ''}><span class="lb">${lab}</span></label>`;
    }
    return `<label class="fld${w}"${tt}><span class="lb">${lab}</span><span class="in"><input id="${id}" data-k="${k}" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(valOf(k, S.sc.v[k]))}">${unitTag(f.u)}</span></label>`;
  }

  const rowName = r => (r && typeof r.name === 'object' && r.name ? (r.name[S.lang] || r.name.ru || '') : (r && r.name) || '');
  const hasData = r => Object.keys(r || {}).some(k => r[k] !== undefined && r[k] !== null && r[k] !== '');

  function rowField(name, i, r, f, kind) {
    const key = `${name}.${i}.${f.f}`, w = f.wide ? ' wide' : '';
    const lk = f.f === 'perGpu' ? `r.gpu.perGpu.${kind}` : `r.${name}.${f.f}`, lab = esc(t(lk)), tt = hintAttr(lk.replace(/^r\./, 'rh.'));
    const attrs = `data-l="${name}" data-i="${i}" data-f="${f.f}"`;
    if (f.t === 'seg') {
      const cur = r[f.f] || C.ROWS[name][f.f];
      return `<div class="fld${w}"${tt}><span class="lb">${lab}</span><div class="seg" role="radiogroup" aria-label="${lab}">` +
        ROW_OPTS[f.f].map(o => `<button type="button" role="radio" aria-checked="${o === cur}" ${attrs} data-val="${esc(JSON.stringify(o))}">${esc(t('o.' + f.f + '.' + o))}</button>`).join('') + '</div></div>';
    }
    if (f.t === 'sel') {
      const opts = f.f === 'gpu' ? Object.keys(BOOK.gpus) : ROW_OPTS[f.f], d = C.ROWS[name][f.f];
      return `<label class="fld${w}"${tt}><span class="lb">${lab}</span><select ${attrs}><option value="">${esc(t('ui.byDefault', { v: d }))}</option>` +
        opts.map(o => `<option value="${esc(JSON.stringify(o))}"${r[f.f] === o ? ' selected' : ''}>${esc(o)}</option>`).join('') + '</select></label>';
    }
    if (f.t === 'bool') return `<label class="fld swf${w}"${tt}><input type="checkbox" class="sw" ${attrs}${r[f.f] ? ' checked' : ''}><span class="lb">${lab}</span></label>`;
    if (f.t === 'text') return `<label class="fld${w}"${tt}><span class="lb">${lab}</span><span class="in"><input ${attrs} autocomplete="off" spellcheck="false" value="${esc(r[f.f] || '')}" placeholder="${esc(t('ph.' + f.f))}"></span></label>`;
    return `<label class="fld${w}"${tt}><span class="lb">${lab}</span><span class="in"><input ${attrs} inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(valOf(key, r[f.f]))}">${unitTag(f.u)}</span></label>`;
  }

  function jsonBlock(i, r) {
    const open = !!S.json[i], set = !!((r.reqJson || '').trim() || (r.respJson || '').trim());
    let h = `<button type="button" class="link" data-act="json" data-i="${i}" aria-expanded="${open}">${esc(t('ui.json'))}${set ? ' · ' + esc(t('ui.jsonSet')) : ''}</button>`;
    if (open) h += '<div class="grid json">' + ['reqJson', 'respJson'].map(f =>
      `<label class="fld wide"><span class="lb">${esc(t('r.flows.' + f))}</span><textarea rows="3" data-l="flows" data-i="${i}" data-f="${f}" spellcheck="false" placeholder='{"id": 1}'>${esc(r[f] || '')}</textarea><span class="hint" data-jsize="${i}.${f}"></span></label>`).join('') + '</div>';
    return h;
  }

  function listHtml(name) {
    const rows = S.sc[name] && S.sc[name].length ? S.sc[name] : [{}];
    return `<div class="list">` + rows.map((r, i) => {
      const kind = name === 'gpu' ? (r.kind || 'llm') : null;
      const fields = LISTS[name].filter(f => !f.kinds || f.kinds.indexOf(kind) >= 0);
      const del = rows.length > 1 || hasData(r) ? `<button type="button" class="del" data-act="del" data-l="${name}" data-i="${i}" title="${esc(t('ui.delete'))}" aria-label="${esc(t('ui.delete'))}">×</button>` : '';
      return `<div class="row"><div class="row-h"><input class="row-name" data-l="${name}" data-i="${i}" data-f="name" value="${esc(rowName(r))}" placeholder="${esc(t('ph.' + name, { n: i + 1 }))}" aria-label="${esc(t('ui.rowName'))}">${del}</div>` +
        `<div class="grid g4">${fields.map(f => rowField(name, i, r, f, kind)).join('')}</div>` + (name === 'flows' ? jsonBlock(i, r) : '') + '</div>';
    }).join('') + `<button type="button" class="add" data-act="add" data-l="${name}">+ ${esc(t('add.' + name))}</button></div>`;
  }

  function sectionHtml(sec) {
    const on = !sec.mod || !!S.sc.modules[sec.id];
    const open = on && (S.secOpen[sec.id] !== undefined ? S.secOpen[sec.id] : !!(sec.open || sec.mod));
    const title = esc(t('sec.' + sec.id));
    const head = `<div class="blk-h"><button type="button" class="blk-t" data-sec="${sec.id}" aria-expanded="${open}"${on ? '' : ' disabled'}>${title}</button>` +
      `<span class="blk-c" data-count="${sec.id}"></span>` +
      (sec.mod ? `<input type="checkbox" class="sw" data-mod="${sec.id}"${on ? ' checked' : ''} aria-label="${esc(t('ui.module', { m: t('sec.' + sec.id) }))}">` : '') + '</div>';
    if (!open) return `<section class="blk${on ? '' : ' off'}" data-blk="${sec.id}">${head}</section>`;
    const vis = (sec.fields || []).filter(f => !f.when || f.when(S.sc)), main = vis.filter(f => !f.adv), adv = vis.filter(f => f.adv);
    let body = main.length ? `<div class="grid">${main.map(scalarField).join('')}</div>` : '';
    if (sec.list) body += listHtml(sec.list);
    if (adv.length) body += `<details class="adv" data-adv="${sec.id}"${S.advOpen[sec.id] ? ' open' : ''}><summary>${esc(t('ui.assumptions'))}</summary><div class="grid">${adv.map(scalarField).join('')}</div></details>`;
    return `<section class="blk" data-blk="${sec.id}">${head}<div class="blk-b">${body}</div></section>`;
  }

  function renderInputs() {
    const a = document.activeElement, key = a && a.dataset ? ['k', 'l', 'i', 'f', 'sec', 'mod', 'val', 'act'].map(x => a.dataset[x] || '').join('|') : null;
    $('#inputs').innerHTML = `<label class="fld wide name"><span class="lb">${esc(t('ui.scenario'))}</span><span class="in"><input data-act="name" value="${esc(S.sc.name)}" placeholder="${esc(t('ph.scenario'))}" autocomplete="off"></span></label>` +
      SECTIONS.map(sectionHtml).join('');
    if (key && key.replace(/\|/g, '')) {
      const el = $$('#inputs [data-k], #inputs [data-l], #inputs [data-sec], #inputs [data-mod], #inputs [data-act]').find(e =>
        ['k', 'l', 'i', 'f', 'sec', 'mod', 'val', 'act'].map(x => e.dataset[x] || '').join('|') === key);
      if (el) el.focus();
    }
  }

  /* Подсказки в пустых полях — значения, которые использовал расчёт. */
  function phOf(key, eff, need) {
    if (need.has(key)) return t('ph.req');
    const v = eff[key];
    if (typeof v === 'number') return sig(v, 4);
    if (v === null) return t('ph.auto');
    const p = key.split('.');
    const d = C.DEFS[key] ? C.DEFS[key].d : (p.length === 3 && C.ROWS[p[0]] ? C.ROWS[p[0]][p[2]] : null);
    return typeof d === 'number' ? sig(d, 4) : t('ph.auto');
  }
  function syncInputs() {
    const r = S.res || {}, eff = r.eff || {}, inv = new Set(r.invalid || []), need = new Set((r.missing || []).concat(r.need || []));
    $$('input[data-k], #inputs input[data-f]').forEach(el => {
      if (el.type === 'checkbox' || el.dataset.f === 'name' || el.dataset.f === 'ext') return;
      const key = el.dataset.k || `${el.dataset.l}.${el.dataset.i}.${el.dataset.f}`;
      el.placeholder = phOf(key, eff, need);
      const bad = S.badText[key] !== undefined || inv.has(key);
      el.setAttribute('aria-invalid', String(bad));
      const fld = el.closest('.fld'); if (fld) fld.classList.toggle('bad', bad);
    });
    $$('#inputs [data-jsize]').forEach(el => {
      const [i, f] = el.dataset.jsize.split('.'), txt = ((S.sc.flows[+i] || {})[f] || '').trim();
      if (!txt) { el.textContent = ''; el.className = 'hint'; return; }
      const js = C.jsonBytes(txt);
      el.textContent = js.ok ? t('ui.jsonSize', { s: fmt(js.bytes, 'B') }) : t('ui.jsonBad', { s: fmt(js.bytes, 'B') });
      el.className = 'hint' + (js.ok ? '' : ' bad');
    });
    SECTIONS.forEach(sec => {
      const el = $(`#inputs [data-count="${sec.id}"]`); if (!el) return;
      let n = (sec.fields || []).filter(f => S.sc.v[f.k] !== undefined && f.k !== 'load.mode').length;
      if (sec.list) (S.sc[sec.list] || []).forEach(row => { n += Object.keys(row).filter(k => k !== 'name' && row[k] !== '' && row[k] !== undefined).length; });
      el.textContent = n ? t('ui.setN', { n: n }) : '';
    });
  }

  /* ---------- результаты ---------- */
  function fparam(p) {
    if (!p) return '';
    if (p[1] === 'raw') return esc(p[2]);
    const s = fmt(p[0], p[1]);
    return p[2] === true ? `<span class="dflt" title="${esc(t('ui.dflt'))}">${s}</span>` : s;
  }
  function params(p) { const o = {}; Object.keys(p || {}).forEach(x => { o[x] = fparam(p[x]); }); return o; }
  function stepHtml(st) {
    const lab = typeof st.l === 'object' ? esc(st.l.raw) : esc(t(st.l)), f = t(st.f, params(st.p));
    const v = st.v === null || st.v === undefined ? '' : fmt(st.v, st.u);
    return `<li><span class="st-l">${lab}</span><span class="st-f">${f}${f && v ? ' = ' : ''}${v ? `<b>${v}</b>` : ''}</span></li>`;
  }
  const stepsHtml = list => `<ol class="steps">${(list || []).map(stepHtml).join('')}</ol>`;

  function cardsOf(r) {
    const L = r.load, D = r.db, out = [];
    out.push({ id: 'load', v: `${num(L.avg)} / ${fmt(L.peak, 'rps')}`, s: [t('card.load.s1'), t('card.load.s2', { d: fmt(L.reqDay, 'n') }), t('card.load.s3', { r: fmt(L.rAvg, 'rps'), w: fmt(L.wAvg, 'rps') })] });
    const N = r.net;
    out.push({ id: 'net', v: `↓\u00a0${fmt(N.inPk, 'bps')} · ↑\u00a0${fmt(N.outPk, 'bps')}`, s: [t('card.net.s1'), t('card.net.s2', { e: fmt(N.egrGB, 'GB') }), N.cdnGB > 0 ? t('card.net.s3', { c: fmt(N.cdnGB, 'GB') }) : ''] });
    out.push({ id: 'db', v: `${fmt(D.sizeB, 'B')} → ${fmt(D.yearB, 'B')}`, s: [t('card.db.s1'), r.horizon > 12 ? t('card.db.sH', { m: r.horizon, v: fmt(D.horizonB, 'B') }) : '', t('card.db.s2', { s: D.shards, c: 1 + D.reps, v: D.vcpu, r: D.ram }), t('card.db.s3', { w: fmt(D.rowsPk, 'rowsps') })] });
    const P = r.compute;
    out.push({ id: 'compute', v: `${P.inst} × ${P.vcpu} vCPU`, s: [t('card.cpu.s1', { r: P.ram }), t('card.cpu.s2', { v: num(P.vNeed) }), P.conns > 0 ? t('card.cpu.s3', { c: fmt(P.conns, 'n') }) : ''] });
    if (r.cache) out.push({ id: 'cache', v: fmt(r.cache.memB, 'B'), s: [t('card.cache.s1', { n: r.cache.nodes, g: fmt(r.cache.nodeGB, 'GB') }), t('card.cache.s2', { d: fmt(r.cache.dbReadsPk, 'rps') })] });
    if (r.queue) { const Q = r.queue; out.push({ id: 'queue', v: fmt(Q.evPk, 'evps'), s: [t('card.q.s1', { i: fmt(Q.inBs, 'Bps'), o: fmt(Q.outBs, 'Bps') }), t('card.q.s2', { p: Q.parts, b: Q.brokers }), t('card.q.s3', { s: fmt(Q.storeB, 'B') })] }); }
    if (S.sc.modules.files) {
      const F = r.files;
      if (!F) out.push({ id: 'files', v: '—', s: [t('card.need.files')] });
      else out.push({ id: 'files', v: `+${fmt(F.addB, 'B')} ${t('u.perMonthShort')}`, s: [t('card.files.s1', { y: fmt(r.series[11].objB, 'B') }), t('card.files.s2', { i: fmt(F.inPkBps, 'bps'), o: fmt(F.outPkBps, 'bps') }), t('card.files.s3', { s: fmt(F.maxUpSec, 's') })] });
    }
    if (r.streams) { const M = r.streams; out.push({ id: 'streams', v: `${fmt(M.conc, 'n')} ${t('card.str.v')}`, s: [`↓\u00a0${fmt(M.inBps, 'bps')} · ↑\u00a0${fmt(M.outBps, 'bps')}`, M.recB > 0 ? t('card.str.s1', { s: fmt(M.recB, 'B') }) : '', M.vcpu > 0 ? t('card.str.s2', { v: num(M.vcpu) }) : ''] }); }
    if (r.gpu) out.push({ id: 'gpu', v: `${r.gpu.count} GPU`, s: r.gpu.rows.map(g => t('card.gpu.row', { l: esc(g.label.raw), n: g.count, t: esc(g.type) }) + (g.apiUsd !== null ? ' · ' + t('card.gpu.api', { u: fmt(g.apiUsd, 'usd') }) : '')) });
    const R = r.rel;
    out.push({ id: 'rel', v: fmt(R.sla, 'pct'), s: [t('card.rel.s1', { m: fmt(R.downMin, 'min'), y: fmt(R.downYearH * 60, 'min') }), t('card.rel.s2', { z: R.zones, r: D.reps }), R.dr !== 'none' ? t('card.rel.s3', { d: t('o.rel.dr.' + R.dr) }) : ''] });
    return out;
  }
  function cardHtml(c, r) {
    const open = !!S.cards[c.id], st = r.steps[c.id] || [];
    return `<article class="card${open ? ' open' : ''}"><button type="button" class="card-h" data-card="${c.id}" aria-expanded="${open}"${st.length ? '' : ' disabled'}>` +
      `<span class="card-t">${esc(t('card.' + c.id))}</span><span class="card-v">${c.v}</span>` +
      c.s.filter(Boolean).map(s => `<span class="card-s">${s}</span>`).join('') + `</button>${open ? stepsHtml(st) : ''}</article>`;
  }
  function meterHtml(r) {
    const pct = r.fields ? r.filled / r.fields * 100 : 0;
    return `<div class="meter"><div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="${r.fields}" aria-valuenow="${r.filled}" aria-label="${esc(t('ui.filledLabel'))}"><i style="width:${pct.toFixed(1)}%"></i></div>` +
      `<span>${t('ui.filled', { a: r.filled, b: r.fields })}</span></div>`;
  }
  /* Ключи цен и статей в предупреждениях — человеческими названиями. */
  const priceName = k => (k.indexOf('gpuH.') === 0 ? 'GPU ' + k.slice(5) : (has('pi.' + k) ? t('pi.' + k) : k));
  function warnHtml(w) {
    const p = Object.assign({}, w.p);
    if (w.k === 'w.noPrice') p.t = [0, 'raw', t('c.' + p.t[2])];
    if (w.k === 'w.badPrice') p.t = [0, 'raw', p.t[2].split(', ').map(priceName).join(', ')];
    return `<li class="w ${w.lv}">${t(w.k, params(p))}</li>`;
  }
  function emptyHtml() {
    return `<div class="hero empty"><div class="hero-row"><span class="hero-v">$—</span><span class="hero-u">${esc(t('ui.perMonth'))}</span></div>` +
      `<p>${t(isUsers(S.sc) ? 'empty.users' : 'empty.rps')}</p><p class="muted">${t('empty.more')}</p>` +
      `<button type="button" class="link" data-tab="templates">${esc(t('empty.tpl'))}</button></div>`;
  }
  function renderResults() {
    const r = S.res, el = $('#results');
    if (!r.ok) { el.innerHTML = emptyHtml(); return; }
    const H = r.horizon, K = r.cost;
    let h = `<div class="hero"><div class="hero-row"><span class="hero-v" aria-live="polite">${fmt(K.total, 'usd')}</span><span class="hero-u">${esc(t('ui.perMonth'))}</span>${K.lines.some(l => l.noPrice) ? `<em class="tag bad">${esc(t('ui.partial'))}</em>` : ''}</div>` +
      `<div class="meta">${esc(t('prov.' + r.provider))} · ${esc(t('ui.onDemand'))} · ${esc(t('ui.pricesAt', { d: dateFmt(BOOK.date) }))}</div>` +
      `<ul class="kpis"><li><span>${t('k.horizon', { m: H })}</span><b>${fmt(K.horizon, 'usd')}</b></li><li><span>${t('k.sum', { m: H })}</span><b>${fmt(K.sum, 'usd')}</b></li>` +
      `<li><span>${t('k.perM')}</span><b>${fmt(K.perM, 'usdp')}</b></li>` + (K.perDau !== null ? `<li><span>${t('k.perDau')}</span><b>${fmt(K.perDau, 'usdp')}</b></li>` : '') + '</ul>' +
      meterHtml(r) + '</div>';
    if (r.warnings.length) h += '<ul class="warns">' + r.warnings.map(warnHtml).join('') + '</ul>';
    h += '<div class="cards">' + cardsOf(r).map(c => cardHtml(c, r)).join('') + '</div>';

    const tot = K.total || 1, lines = K.lines.filter(l => l.usd >= 0.005 || l.noPrice);
    h += `<section class="sec"><h2>${esc(t('ui.costTitle'))}</h2><ul class="cost">` + lines.map(l => {
      const open = !!S.cards['cost.' + l.k], pct = l.usd / tot * 100;
      return `<li class="${open ? 'open' : ''}"><button type="button" class="cl" data-card="cost.${l.k}" aria-expanded="${open}">` +
        `<span class="cl-l">${esc(t('c.' + l.k))}${l.noPrice ? ` <em class="tag bad">${esc(t('ui.noPrice'))}</em>` : ''}</span>` +
        `<span class="bar" aria-hidden="true"><i style="width:${Math.max(pct, 0.6).toFixed(1)}%"></i></span>` +
        `<span class="cl-v">${fmt(l.usd, 'usd')}</span><span class="cl-p">${nf(pct, pct < 10 ? 1 : 0)}%</span></button>${open ? stepsHtml(r.steps['cost.' + l.k]) : ''}</li>`;
    }).join('') + '</ul></section>';

    const ms = [1, 3, 6, 12, 18, 24, 36].filter(m => m <= H), sr = r.series, rows = [['g.rps', x => fmt(x.rpsPeak, 'rps')], ['g.db', x => fmt(x.dbB, 'B')]];
    if (sr.some(x => x.objB > 0)) rows.push(['g.obj', x => fmt(x.objB, 'B')]);
    rows.push(['g.inst', x => fmt(x.inst, 'n')]);
    if (sr.some(x => x.shards > 1)) rows.push(['g.shards', x => fmt(x.shards, 'n')]);
    rows.push(['g.cost', x => fmt(x.cost, 'usd')]);
    h += `<section class="sec"><h2>${esc(t('ui.growthTitle'))}</h2><div class="tbl"><table class="grow"><thead><tr><th scope="col"><span class="sr">${esc(t('ui.metric'))}</span></th>` +
      ms.map(m => `<th scope="col">${t('g.month', { m: m })}</th>`).join('') + '</tr></thead><tbody>' +
      rows.map(rw => `<tr><th scope="row">${esc(t(rw[0]))}</th>${ms.map(m => `<td>${rw[1](sr[m - 1])}</td>`).join('')}</tr>`).join('') + '</tbody></table></div></section>';
    el.innerHTML = h;
  }

  /* ---------- шаблоны ---------- */
  const MOD_IDS = ['cache', 'queue', 'files', 'streams', 'gpu'];
  function renderTemplates() {
    $('#tab-templates').innerHTML = `<div class="page"><h2>${esc(t('tpl.title'))}</h2><p class="muted">${esc(t('tpl.lead'))}</p><div class="tpls">` +
      TPL.map(x => `<article class="tpl"><h3>${esc(x.name[S.lang])}</h3><p>${esc(x.desc[S.lang])}</p>` +
        `<p class="chips">${MOD_IDS.filter(m => x.sc.modules && x.sc.modules[m]).map(m => `<span>${esc(t('sec.' + m))}</span>`).join('')}</p>` +
        `<button type="button" class="btn" data-tpl="${x.id}">${esc(t('tpl.apply'))}</button></article>`).join('') +
      `<article class="tpl blank"><h3>${esc(t('tpl.blank'))}</h3><p>${esc(t('tpl.blankDesc'))}</p><button type="button" class="btn ghost" data-tpl="">${esc(t('tpl.reset'))}</button></article></div></div>`;
  }
  function hasUserData() {
    return !!(S.sc.name || Object.keys(S.sc.v).length || MOD_IDS.some(m => S.sc.modules[m]) || LIST_NAMES.some(n => (S.sc[n] || []).some(hasData)));
  }
  function applyTemplate(id) {
    if (hasUserData() && !window.confirm(t('tpl.confirm'))) return;
    const x = TPL.find(z => z.id === id), sc = x ? JSON.parse(JSON.stringify(x.sc)) : {};
    S.sc = Object.assign(emptySc(), sc, { provider: S.sc.provider, prices: S.sc.prices, name: x ? x.name[S.lang] : '' });
    LIST_NAMES.forEach(n => { S.sc[n] = (S.sc[n] && S.sc[n].length ? S.sc[n] : [{}]).map(r => (r.name && typeof r.name === 'object' ? Object.assign(r, { name: r.name[S.lang] }) : r)); });
    S.badText = {}; S.json = {}; S.cards = {}; S.secOpen = {}; S.dirty = false; S.tab = 'calc';
    renderAll();
    toast(x ? t('tpl.done', { n: esc(x.name[S.lang]) }) : t('tpl.cleared'), 'ok');
  }

  /* ---------- цены ---------- */
  function priceInput(key, label, ph, unit) {
    return `<label class="fld"><span class="lb">${esc(label)}</span><span class="in"><input data-p="${key}" inputmode="decimal" autocomplete="off" value="${esc(S.sc.prices[key] || '')}" placeholder="${esc(ph)}">${unit ? `<i>${esc(unit)}</i>` : ''}</span></label>`;
  }
  function derived(v) { return v === null || v === undefined ? '—' : (typeof v === 'number' ? sig(v, 4) : esc(v)); }
  function renderPrices() {
    const prov = S.sc.provider, op = C.onpremItems(BOOK, S.sc.prices), cls = p => (p === prov ? ' class="cur"' : '');
    let h = `<div class="page"><h2>${esc(t('pr.title'))}</h2><p class="muted">${esc(t('pr.lead', { d: dateFmt(BOOK.date) }))}</p>` +
      `<div class="grid g4 narrow">${priceInput('fx.rub', t('pr.fx'), BOOK.fxRub, '₽')}${scalarField({ k: 'cost.otherPct', u: 'pct' })}</div>` +
      `<div class="tbl"><table class="prices"><thead><tr><th scope="col">${esc(t('pr.item'))}</th><th scope="col">${esc(t('pr.unit'))}</th>` +
      C.PROVIDERS.map(p => `<th scope="col"${cls(p)}>${esc(t('prov.' + p))}, ${p === 'yc' ? '₽' : '$'}</th>`).join('') + '</tr></thead><tbody>';
    ['compute', 'db', 'cache', 'kafka', 'obj', 'net', 'gpu'].forEach(g => {
      h += `<tr class="grp"><th colspan="5" scope="colgroup">${esc(t('pg.' + g))}</th></tr>`;
      BOOK.items.filter(it => it.g === g).forEach(it => {
        const lab = it.k.indexOf('gpuH.') === 0 ? it.k.slice(5) : t('pi.' + it.k);
        h += `<tr><th scope="row">${esc(lab)}</th><td class="muted">${esc(t('pu.' + it.u))}</td>` +
          ['aws', 'yc'].map(p => {
            const base = it[p], chk = it.chk && it.chk.indexOf(p) >= 0;
            return `<td${cls(p)}><span class="pc"><input class="pin${it.tier ? ' wide' : ''}" data-p="${p}.${it.k}" value="${esc(S.sc.prices[p + '.' + it.k] || '')}" placeholder="${esc(base === null || base === undefined ? '—' : base)}" aria-label="${esc(lab + ', ' + t('prov.' + p))}" autocomplete="off">` +
              (chk ? `<span class="chk" title="${esc(t('pr.chkTip'))}">†</span>` : '') + '</span></td>';
          }).join('') + `<td${cls('onprem')}><span class="ro" data-derived="${it.k}">${derived(op[it.k])}</span></td></tr>`;
      });
    });
    h += `</tbody></table></div><p class="foot">† ${esc(t('pr.chkTip'))}. ${esc(t('pr.tiers'))}</p>`;
    h += `<h3>${esc(t('pr.onprem'))}</h3><p class="muted">${esc(t('pr.onpremLead'))}</p><div class="grid g4">` +
      Object.keys(BOOK.onprem).map(k => priceInput('onprem.' + k, k.indexOf('gpu.') === 0 ? t('op.gpu', { g: k.slice(4) }) : t('op.' + k), BOOK.onprem[k], '')).join('') + '</div>';
    h += `<h3>${esc(t('pr.gpus'))}</h3><div class="tbl"><table class="specs"><thead><tr><th scope="col">GPU</th><th scope="col">${esc(t('gs.mem'))}</th><th scope="col">${esc(t('gs.tps'))}</th><th scope="col">${esc(t('gs.streams'))}</th><th scope="col">${esc(t('gs.watt'))}</th></tr></thead><tbody>` +
      Object.keys(BOOK.gpus).map(g => { const x = BOOK.gpus[g]; return `<tr><th scope="row">${esc(g)}</th><td>${x.mem}</td><td>${nf(x.tps, 0)}</td><td>${x.streams}</td><td>${x.watt}</td></tr>`; }).join('') + '</tbody></table></div>';
    h += `<details class="src"><summary>${esc(t('pr.sources'))}</summary><ul>${BOOK.sources.map(s => `<li>${esc(s)}</li>`).join('')}</ul></details>` +
      `<p><button type="button" class="btn ghost" data-act="resetPrices">${esc(t('pr.reset'))}</button></p></div>`;
    $('#tab-prices').innerHTML = h;
  }
  function syncDerived() {
    const op = C.onpremItems(BOOK, S.sc.prices);
    $$('#tab-prices [data-derived]').forEach(el => { el.innerHTML = derived(op[el.dataset.derived]); });
    const bad = new Set((S.res && S.res.prices && S.res.prices.bad || []).map(k => S.sc.provider + '.' + k));
    $$('#tab-prices input[data-p]').forEach(el => { const b = bad.has(el.dataset.p) || (el.value.trim() !== '' && !/@|;/.test(el.value) && isNaN(C.parseNum(el.value, S.lang))); el.setAttribute('aria-invalid', String(b)); el.classList.toggle('bad', b); });
  }

  /* ---------- импорт и экспорт ---------- */
  let toastTimer = null;
  function toast(html, lv) {
    const el = $('#toast');
    el.innerHTML = html; el.className = 'toast show ' + (lv || '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = 'toast'; }, 3500);
  }
  const fileName = n => ((n || '').trim().replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'system-design');
  function exportSc() {
    const data = Object.assign({ format: 'sd-calculator', version: 1, saved: new Date().toISOString() }, S.sc);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = fileName(S.sc.name) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    S.dirty = false; renderChrome();
    toast(t('io.saved', { f: esc(a.download) }), 'ok');
  }
  function normalize(o) {
    const sc = emptySc();
    sc.name = typeof o.name === 'string' ? o.name : '';
    sc.provider = C.PROVIDERS.indexOf(o.provider) >= 0 ? o.provider : 'aws';
    ['modules', 'v', 'prices'].forEach(k => { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) sc[k] = o[k]; });
    LIST_NAMES.forEach(k => { const a = Array.isArray(o[k]) ? o[k].filter(r => r && typeof r === 'object' && !Array.isArray(r)) : []; sc[k] = a.length ? a : [{}]; });
    return sc;
  }
  function importFile(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const o = JSON.parse(rd.result);
        if (!o || typeof o !== 'object' || Array.isArray(o) || !(o.v || o.flows)) throw new Error(t('io.notScenario'));
        S.sc = normalize(o); S.badText = {}; S.json = {}; S.cards = {}; S.secOpen = {}; S.dirty = false; S.tab = 'calc';
        renderAll(); toast(t('io.loaded', { f: esc(file.name) }), 'ok');
      } catch (e) { toast(t('io.error', { e: esc(e.message) }), 'bad'); }
    };
    rd.onerror = () => toast(t('io.error', { e: '' }), 'bad');
    rd.readAsText(file);
  }

  /* ---------- события ---------- */
  function touch() { S.dirty = true; }
  function rowRef(el) { const n = el.dataset.l, i = +el.dataset.i; if (!S.sc[n] || !S.sc[n].length) S.sc[n] = [{}]; if (!S.sc[n][i]) S.sc[n][i] = {}; return S.sc[n][i]; }
  function setNum(obj, f, key, text) {
    const n = C.parseNum(text, S.lang);
    if (n === null) { delete obj[f]; delete S.badText[key]; }
    else if (isNaN(n)) { delete obj[f]; S.badText[key] = text; }
    else { obj[f] = n; delete S.badText[key]; }
  }
  const STRUCT = { 'load.mode': 1, 'rel.zones': 1 };

  /* После перерисовки фокус возвращается на кнопку с теми же data-атрибутами — клавиатура не теряет место. */
  const sig2 = el => JSON.stringify(Object.assign({}, el.dataset));
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const key = sig2(b);
    handleClick(b);
    if (!document.contains(b)) { const nb = $$('button').find(x => sig2(x) === key); if (nb) nb.focus({ preventScroll: true }); }
  }
  function handleClick(b) {
    const d = b.dataset;
    if (d.tab) { S.tab = d.tab; renderChrome(); window.scrollTo(0, 0); return; }
    if (d.prov) { S.sc.provider = d.prov; touch(); renderPrices(); update(); return; }
    if (d.lang) { S.lang = d.lang; renderAll(); return; }
    if (d.tpl !== undefined) { applyTemplate(d.tpl); return; }
    if (d.card) { S.cards[d.card] = !S.cards[d.card]; renderResults(); return; }
    if (d.sec) { S.secOpen[d.sec] = b.getAttribute('aria-expanded') !== 'true'; renderInputs(); syncInputs(); return; }
    if (d.k && d.val !== undefined) { S.sc.v[d.k] = JSON.parse(d.val); touch(); renderInputs(); update(); return; }
    if (d.l && d.f && d.val !== undefined) { rowRef(b)[d.f] = JSON.parse(d.val); touch(); renderInputs(); update(); return; }
    switch (d.act) {
      case 'rough': S.rough = !S.rough; renderChrome(); renderResults(); return;
      case 'export': exportSc(); return;
      case 'import': $('#importFile').click(); return;
      case 'add': (S.sc[d.l] = S.sc[d.l] || []).push({}); touch(); renderInputs(); update(); return;
      case 'del': {
        const a = S.sc[d.l]; a.splice(+d.i, 1); if (!a.length) a.push({});
        Object.keys(S.badText).forEach(k => { if (k.indexOf(d.l + '.') === 0) delete S.badText[k]; });
        if (d.l === 'flows') S.json = {};
        touch(); renderInputs(); update(); return;
      }
      case 'json': S.json[d.i] = !S.json[d.i]; renderInputs(); syncInputs(); return;
      case 'resetPrices': if (Object.keys(S.sc.prices).length && window.confirm(t('pr.resetConfirm'))) { S.sc.prices = {}; touch(); renderPrices(); update(); } return;
      default:
    }
  }
  function onInput(e) {
    const el = e.target, d = el.dataset;
    if (d.act === 'name') { S.sc.name = el.value; touch(); renderChrome(); return; }
    if (d.p) { const v = el.value.trim(); if (v) S.sc.prices[d.p] = v; else delete S.sc.prices[d.p]; touch(); update(); syncDerived(); return; }
    if (el.tagName === 'SELECT' || el.type === 'checkbox') return;
    if (d.k) { setNum(S.sc.v, d.k, d.k, el.value); touch(); update(); return; }
    if (d.l && d.f) {
      const row = rowRef(el);
      if (d.f === 'name' || d.f === 'ext' || d.f === 'reqJson' || d.f === 'respJson') { if (el.value) row[d.f] = el.value; else delete row[d.f]; }
      else setNum(row, d.f, `${d.l}.${d.i}.${d.f}`, el.value);
      touch(); update();
    }
  }
  function onChange(e) {
    const el = e.target, d = el.dataset;
    if (el.id === 'importFile') { if (el.files[0]) importFile(el.files[0]); el.value = ''; return; }
    if (d.mod) { S.sc.modules[d.mod] = el.checked; if (el.checked) S.secOpen[d.mod] = true; touch(); renderInputs(); update(); return; }
    if (el.tagName === 'SELECT') {
      const v = el.value === '' ? undefined : JSON.parse(el.value);
      const obj = d.k ? S.sc.v : rowRef(el), f = d.k || d.f;
      if (v === undefined) delete obj[f]; else obj[f] = v;
      touch(); if (STRUCT[d.k]) renderInputs(); update(); return;
    }
    if (el.type === 'checkbox') {
      if (d.k) S.sc.v[d.k] = el.checked; else if (d.l) rowRef(el)[d.f] = el.checked;
      touch(); update();
    }
  }

  function init() {
    if (!C || !BOOK || !TPL || !I18N) { document.body.textContent = 'Script files are missing: js/core.js, prices.js, templates.js, i18n.js.'; return; }
    S.lang = /^ru\b/i.test(navigator.language || 'ru') ? 'ru' : 'en';
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('toggle', e => { const d = e.target.dataset; if (d && d.adv) S.advOpen[d.adv] = e.target.open; }, true);
    window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    renderAll();
  }
  init();
}(typeof self !== 'undefined' ? self : this));
