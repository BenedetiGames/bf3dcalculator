/* BF3DCALCULATOR · regras de custo e preço.
   Funções puras, sem tela e sem banco. Testadas em Node (test/calc.test.js). */
(function (root) {
  'use strict';

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function blank(v) { return v == null || String(v).trim() === ''; }

  /* ---------- configurações ---------- */
  function defaultSettings() {
    return {
      v: 2,
      fallbackPricePerKg: 110,
      machineHour: 0.15, wearHour: 0, laborHour: 0, packaging: 0, failPct: 0,
      margins: [40, 60], round90: false,
      channels: [
        { id: 'direta', name: 'Venda direta', tiers: [{ upTo: null, pct: 0, fixed: 0 }], extraPct: 0, extraFixed: 0 },
        { id: 'shopee', name: 'Shopee', tiers: [
          { upTo: 79.99, pct: 20, fixed: 4 }, { upTo: 99.99, pct: 14, fixed: 16 },
          { upTo: 199.99, pct: 14, fixed: 20 }, { upTo: 499.99, pct: 14, fixed: 26 },
          { upTo: null, pct: 14, fixed: 26 }], extraPct: 0, extraFixed: 0 },
        { id: 'tiktok', name: 'TikTok Shop', tiers: [
          { upTo: 49.99, pct: 10, fixed: 4 }, { upTo: null, pct: 6, fixed: 6 }], extraPct: 0, extraFixed: 0 }
      ],
      hashtags: '#impressao3d #3dprint #BF3Dlab #feitoamao'
    };
  }
  function sortTiers(ts) {
    return ts.slice().sort(function (a, b) {
      var x = a.upTo == null ? Infinity : a.upTo, y = b.upTo == null ? Infinity : b.upTo;
      return x - y;
    });
  }
  function normalizeSettings(raw) {
    var d = defaultSettings(), s = Object.assign({}, d, raw || {});
    ['fallbackPricePerKg', 'machineHour', 'wearHour', 'laborHour', 'packaging', 'failPct'].forEach(function (k) { s[k] = num(s[k]); });
    if (!(s.fallbackPricePerKg > 0)) s.fallbackPricePerKg = d.fallbackPricePerKg;
    s.round90 = !!s.round90;
    if (!Array.isArray(s.margins) || s.margins.length < 2) s.margins = d.margins;
    s.margins = [num(s.margins[0]), num(s.margins[1])].sort(function (a, b) { return a - b; });
    if (!Array.isArray(s.channels) || !s.channels.length) s.channels = d.channels;
    s.channels = s.channels.map(function (c, i) {
      var tiers = Array.isArray(c.tiers) && c.tiers.length ? c.tiers : [{ upTo: null, pct: 0, fixed: 0 }];
      tiers = sortTiers(tiers.map(function (t) {
        return { upTo: (t.upTo == null || t.upTo === '') ? null : num(t.upTo), pct: num(t.pct), fixed: num(t.fixed) };
      }));
      return { id: c.id || ('c' + i), name: String(c.name || 'Canal'), tiers: tiers, extraPct: num(c.extraPct), extraFixed: num(c.extraFixed) };
    });
    s.hashtags = String(s.hashtags == null ? '' : s.hashtags);
    delete s.filaments;
    return s;
  }

  /* ---------- estoque ---------- */
  function byDate(a, b) { return String(a.date).localeCompare(String(b.date)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')); }

  /* Preço por unidade (kg para filamento, un para consumível) e de onde ele veio. */
  function itemPrice(item, moves) {
    var buys = moves.filter(function (m) {
      return m.itemId === item.id && m.kind === 'compra' && m.qty > 0 && m.totalPrice != null && m.totalPrice >= 0;
    }).sort(byDate);
    if (item.priceMode === 'manual' && item.manualPrice != null) return { price: item.manualPrice, source: 'manual' };
    if (buys.length) {
      if (item.priceMode === 'ultima') {
        var l = buys[buys.length - 1];
        return { price: l.totalPrice / l.qty, source: 'última compra' };
      }
      var q = 0, t = 0;
      buys.forEach(function (m) { q += m.qty; t += m.totalPrice; });
      return { price: t / q, source: 'média de ' + buys.length + (buys.length === 1 ? ' compra' : ' compras') };
    }
    if (item.manualPrice != null) return { price: item.manualPrice, source: 'manual' };
    return { price: null, source: 'sem compra' };
  }
  function stockOf(item, moves) {
    var s = 0;
    moves.forEach(function (m) { if (m.itemId === item.id) s += m.qty; });
    return s;
  }
  function boughtOf(item, moves) {
    var q = 0, t = 0;
    moves.forEach(function (m) { if (m.itemId === item.id && m.kind === 'compra' && m.qty > 0) { q += m.qty; t += (m.totalPrice || 0); } });
    return { qty: q, total: t };
  }

  /* Contexto de custo montado a partir do estoque. */
  function buildCtx(S, items, moves) {
    var byId = {}, hourly = 0, hourlyList = [], missing = [];
    items.forEach(function (it) { byId[it.id] = it; });
    items.forEach(function (it) {
      if (it.kind !== 'consumivel' || !it.active || !(it.lifeAmount > 0)) return;
      var p = itemPrice(it, moves);
      if (p.price == null) { missing.push(it); return; }
      var per = p.price / it.lifeAmount;
      if (it.lifeBasis === 'hora') { hourly += per; hourlyList.push({ item: it, perHour: per, price: p.price }); }
    });
    return {
      S: S,
      hourly: hourly, hourlyList: hourlyList, missing: missing,
      item: function (id) { return byId[id] || null; },
      filament: function (id) {
        var it = byId[id];
        if (!it || it.kind !== 'filamento') return { kg: S.fallbackPricePerKg, source: 'preço padrão', name: 'Filamento (preço padrão)' };
        var p = itemPrice(it, moves);
        if (p.price == null) return { kg: S.fallbackPricePerKg, source: 'preço padrão', name: it.name };
        return { kg: p.price, source: p.source, name: it.name };
      },
      pieceCost: function (id) {
        var it = byId[id]; if (!it || !(it.lifeAmount > 0)) return 0;
        var p = itemPrice(it, moves); if (p.price == null) return 0;
        return p.price / it.lifeAmount;
      }
    };
  }

  /* ---------- custo por unidade ---------- */
  function computeCost(item, S, ctx) {
    var fil = ctx.filament(item.materialId);
    var per = Math.max(1, Math.floor(num(item.perPlate)) || 1);
    var hours = num(item.timeH) + num(item.timeM) / 60;
    var material = num(item.weightG) / per * (fil.kg / 1000);
    var energy = hours / per * S.machineHour;
    var consumables = hours / per * ctx.hourly;
    var wear = hours / per * S.wearHour;
    var failPct = blank(item.failPct) ? S.failPct : num(item.failPct);
    var fail = (material + energy + consumables + wear) * failPct / 100;
    var components = num(item.components);
    var packaging = blank(item.packaging) ? S.packaging : num(item.packaging);
    var labor = num(item.laborMin) / 60 * S.laborHour;
    var extras = 0;
    (item.extras || []).forEach(function (e) { extras += ctx.pieceCost(e.itemId) * (num(e.qty) || 0); });
    var total = material + energy + consumables + wear + fail + components + packaging + labor + extras;
    return {
      material: material, energy: energy, consumables: consumables, wear: wear, fail: fail,
      components: components, packaging: packaging, labor: labor, extras: extras, total: total,
      gPer: num(item.weightG) / per, minPer: hours * 60 / per, per: per,
      filament: fil.name, kg: fil.kg, kgSource: fil.source
    };
  }
  function incomplete(p) {
    return !(num(p.weightG) > 0 || num(p.timeH) > 0 || num(p.timeM) > 0 || num(p.components) > 0);
  }

  /* ---------- taxas e preço ---------- */
  function tierFor(ch, price) {
    var ts = ch.tiers;
    for (var i = 0; i < ts.length; i++) { if (ts[i].upTo == null || price <= ts[i].upTo + 1e-9) return ts[i]; }
    return ts[ts.length - 1];
  }
  function feeAt(ch, price) {
    if (!(price > 0)) return 0;
    var t = tierFor(ch, price);
    return price * (t.pct + ch.extraPct) / 100 + t.fixed + ch.extraFixed;
  }
  function roundPrice(P, round90) {
    var c = Math.ceil(P * 100 - 1e-9) / 100;
    if (!round90) return c;
    var r = Math.floor(c) + 0.90; if (r < c - 1e-9) r += 1;
    return Math.round(r * 100) / 100;
  }
  function priceForMargin(C, ch, m, round90) {
    var lower = 0;
    for (var i = 0; i < ch.tiers.length; i++) {
      var t = ch.tiers[i], p = (t.pct + ch.extraPct) / 100, den = 1 - p - m;
      var up = t.upTo == null ? Infinity : t.upTo;
      if (den > 0.0001) {
        var P = (C + t.fixed + ch.extraFixed) / den;
        if (P <= up + 1e-9) return roundPrice(Math.max(P, lower), round90);
      }
      if (t.upTo != null) lower = t.upTo + 0.01;
    }
    return null;
  }
  function profitAt(price, C, ch) {
    var fee = feeAt(ch, price), profit = price - C - fee;
    return { fee: fee, profit: profit, margin: price > 0 ? profit / price : 0 };
  }

  var api = {
    num: num, blank: blank, defaultSettings: defaultSettings, normalizeSettings: normalizeSettings, sortTiers: sortTiers,
    itemPrice: itemPrice, stockOf: stockOf, boughtOf: boughtOf, buildCtx: buildCtx,
    computeCost: computeCost, incomplete: incomplete,
    tierFor: tierFor, feeAt: feeAt, roundPrice: roundPrice, priceForMargin: priceForMargin, profitAt: profitAt
  };
  root.BF3D_CALC = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
