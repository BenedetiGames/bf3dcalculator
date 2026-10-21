/* Testes das regras de custo, preço e estoque. Rodar: node test/calc.test.js */
const L = require('../calc.js');
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log('FALHOU', m); } };
const close = (a, b, t = 1e-6) => Math.abs(a - b) < t;
const S = L.normalizeSettings(null);

// leitura de números em pt-BR
ok(L.num('4,50') === 4.5, 'num 4,50'); ok(L.num('4.50') === 4.5, 'num 4.50'); ok(L.num('1.234,56') === 1234.56, 'num 1.234,56'); ok(L.num('') === 0, 'num vazio');

// ---------- sem estoque: usa o preço padrão (R$ 110/kg) ----------
const ctx0 = L.buildCtx(S, [], []);
const chav = { materialId: null, weightG: '22', timeH: '1', timeM: '18', perPlate: '16', components: '0,40', packaging: null, laborMin: '', failPct: null };
const c1 = L.computeCost(chav, S, ctx0);
ok(close(c1.material, 0.15125), 'chaveiro material');
ok(close(c1.energy, 0.0121875), 'chaveiro energia');
ok(close(c1.total, 0.5634375), 'chaveiro total 0,5634');
const a1 = L.profitAt(4.5, c1.total, S.channels[0]);
ok(close(a1.profit, 3.9365625), 'chaveiro lucro'); ok(close(a1.margin, 0.87479, 1e-4), 'chaveiro margem');
ok(close(64 * 4.5 - 64 * c1.total, 251.94), '64 un lucro 251,94');
const sup = { weightG: '88,45', timeH: '2', timeM: '18', perPlate: '4', components: '' };
const c2 = L.computeCost(sup, S, ctx0);
ok(close(c2.total, 2.51866, 1e-3), 'suporte total 2,52');

// ---------- itens incompletos ----------
ok(L.incomplete({ weightG: 0, timeH: 0, timeM: 0, components: 0 }) === true, 'sem dados = incompleto');
ok(L.incomplete({ weightG: 10 }) === false, 'com peso = completo');
ok(L.incomplete({ components: 3 }) === false, 'só componente = completo');

// ---------- preço do filamento pela média das compras ----------
const petg = { id: 'petg', kind: 'filamento', name: 'PETG', priceMode: 'media', manualPrice: null, active: true };
const mv = (id, itemId, kind, date, qty, total) => ({ id, itemId, kind, date, qty, totalPrice: total, createdAt: date });
let p = L.itemPrice(petg, []);
ok(p.price === null && p.source === 'sem compra', 'sem compra = sem preço');
let moves = [mv('1', 'petg', 'compra', '2026-10-01', 1, 79)];
p = L.itemPrice(petg, moves); ok(close(p.price, 79), 'PETG 1 rolo a 79');
moves.push(mv('2', 'petg', 'compra', '2026-10-10', 2, 178));              // 89 por kg na promoção
p = L.itemPrice(petg, moves); ok(close(p.price, (79 + 178) / 3), 'média ponderada (79+178)/3 = 85,67');
ok(close(L.stockOf(petg, moves), 3), 'estoque 3 kg');
moves.push(mv('3', 'petg', 'baixa', '2026-10-12', -0.4, null));
ok(close(L.stockOf(petg, moves), 2.6), 'baixa reduz estoque');
p = L.itemPrice(petg, moves); ok(close(p.price, (79 + 178) / 3), 'baixa não altera o preço médio');
const pu = L.itemPrice(Object.assign({}, petg, { priceMode: 'ultima' }), moves); ok(close(pu.price, 89), 'última compra = 89');
const pm = L.itemPrice(Object.assign({}, petg, { priceMode: 'manual', manualPrice: 95 }), moves); ok(close(pm.price, 95), 'valor fixo ignora compras');
const pf = L.itemPrice(Object.assign({}, petg, { manualPrice: 100 }), []); ok(close(pf.price, 100), 'valor inicial até a primeira compra');
const b = L.boughtOf(petg, moves); ok(close(b.qty, 3) && close(b.total, 257), 'total comprado');

// custo usa o filamento do estoque
const ctx1 = L.buildCtx(S, [petg], moves);
const peca = { materialId: 'petg', weightG: '100', timeH: '0', timeM: '0', perPlate: '1', components: '' };
const c3 = L.computeCost(peca, S, ctx1);
ok(close(c3.material, 100 / 1000 * (257 / 3)), 'material pelo preço médio do PETG');
ok(c3.kgSource.indexOf('média') === 0, 'origem do preço = média');
const c3b = L.computeCost(Object.assign({}, peca, { materialId: 'inexistente' }), S, ctx1);
ok(close(c3b.kg, 110) && c3b.kgSource === 'preço padrão', 'material desconhecido usa preço padrão');
const semCompra = L.buildCtx(S, [{ id: 'x', kind: 'filamento', name: 'TPU', priceMode: 'media', manualPrice: null, active: true }], []);
ok(close(semCompra.filament('x').kg, 110), 'filamento sem compra usa preço padrão');

// ---------- consumíveis: por hora e por peça ----------
const bico = { id: 'bico', kind: 'consumivel', name: 'Bico 0.4', priceMode: 'media', manualPrice: null, lifeAmount: 300, lifeBasis: 'hora', active: true };
const cola = { id: 'cola', kind: 'consumivel', name: 'Cola', priceMode: 'media', manualPrice: null, lifeAmount: 150, lifeBasis: 'peca', active: true };
const graxa = { id: 'graxa', kind: 'consumivel', name: 'Graxa', priceMode: 'media', manualPrice: null, lifeAmount: 1000, lifeBasis: 'hora', active: true };
const old = { id: 'old', kind: 'consumivel', name: 'Bico velho', priceMode: 'media', manualPrice: 30, lifeAmount: 100, lifeBasis: 'hora', active: false };
const mc = [mv('b1', 'bico', 'compra', '2026-10-01', 3, 90), mv('c1', 'cola', 'compra', '2026-10-01', 1, 15)];   // bico 30/un, cola 15/un
const ctx2 = L.buildCtx(S, [bico, cola, graxa, old], mc);
ok(close(ctx2.hourly, 30 / 300), 'consumíveis por hora = 0,10 (só o bico tem compra)');
ok(ctx2.missing.length === 1 && ctx2.missing[0].id === 'graxa', 'graxa sem compra fica fora e é avisada');
ok(close(ctx2.pieceCost('cola'), 15 / 150), 'cola custa 0,10 por peça');
ok(!ctx2.hourlyList.some(h => h.item.id === 'old'), 'item inativo não entra na conta');
const it2 = { weightG: '22', timeH: '1', timeM: '18', perPlate: '16', components: '0,40', extras: [{ itemId: 'cola', qty: 2 }] };
const c4 = L.computeCost(it2, S, ctx2);
ok(close(c4.consumables, 1.3 / 16 * 0.10), 'consumíveis por hora rateados pelas peças da placa');
ok(close(c4.extras, 0.20), 'extras por peça: 2 × 0,10');
ok(close(c4.total, c1.total + c4.consumables + c4.extras), 'total soma consumíveis e extras');

// ---------- falhas e mão de obra ----------
const S2 = Object.assign({}, S, { laborHour: 20 });
const c5 = L.computeCost(Object.assign({}, chav, { failPct: '10', laborMin: '3' }), S2, ctx0);
ok(close(c5.fail, (c5.material + c5.energy + c5.consumables + c5.wear) * 0.1, 1e-9), 'falhas 10%');
ok(close(c5.labor, 1, 1e-9), 'mão de obra 3 min a 20/h = 1,00');
const S3 = Object.assign({}, S, { failPct: 5 });
const c6 = L.computeCost(chav, S3, ctx0); ok(close(c6.fail, (c6.material + c6.energy) * 0.05, 1e-9), 'falha padrão dos ajustes');
const c7 = L.computeCost(Object.assign({}, chav, { failPct: '0' }), S3, ctx0); ok(c7.fail === 0, 'falha 0 no item vence o padrão');

// ---------- preço por canal ----------
const shopee = S.channels.find(c => c.id === 'shopee'), tik = S.channels.find(c => c.id === 'tiktok'), dir = S.channels[0];
for (const ch of [dir, shopee, tik]) for (const m of [0, 0.4, 0.6]) {
  const P = L.priceForMargin(c1.total, ch, m, false), a = L.profitAt(P, c1.total, ch);
  ok(a.margin >= m - 1e-4, ch.name + ' margem >= ' + m);
}
ok(L.priceForMargin(c1.total, dir, 0.6, false) === 1.41, 'direta 60% = 1,41');
const Ph = L.priceForMargin(60, shopee, 0.4, false);
ok(Ph > 79.99 && L.profitAt(Ph, 60, shopee).margin >= 0.4 - 1e-4, 'salta para a faixa seguinte');
ok(close(L.feeAt(shopee, 50), 50 * 0.2 + 4), 'taxa Shopee R$ 50 = 14,00');
ok(close(L.feeAt(shopee, 120), 120 * 0.14 + 20), 'taxa Shopee R$ 120 = 36,80');
ok(close(L.feeAt(tik, 49.99), 49.99 * 0.1 + 4), 'TikTok abaixo de 50');
ok(close(L.feeAt(tik, 50), 50 * 0.06 + 6), 'TikTok a partir de 50');
const pf3 = Object.assign({}, shopee, { extraFixed: 3 }); ok(close(L.feeAt(pf3, 50), 50 * 0.2 + 4 + 3), 'adicional fixo pessoa física');
ok(L.roundPrice(4.62, true) === 4.9 && L.roundPrice(4.95, true) === 5.9 && L.roundPrice(4.9, true) === 4.9, 'arredondamento ,90');
ok(L.priceForMargin(1, { tiers: [{ upTo: null, pct: 50, fixed: 0 }], extraPct: 20, extraFixed: 0 }, 0.4, false) === null, 'margem impossível = null');

// ---------- configurações ----------
const ns = L.normalizeSettings({ margins: [60, 40], fallbackPricePerKg: 0, channels: [{ name: 'X', tiers: [{ upTo: '', pct: '5', fixed: '1,5' }, { upTo: '20', pct: '9', fixed: '0' }] }] });
ok(ns.margins[0] === 40 && ns.margins[1] === 60, 'margens ordenadas');
ok(ns.fallbackPricePerKg === 110, 'preço padrão inválido volta a 110');
ok(ns.channels[0].tiers[0].upTo === 20 && ns.channels[0].tiers[1].upTo === null, 'faixas ordenadas, vazio = sem limite');
ok(ns.channels[0].tiers[1].fixed === 1.5, 'taxa fixa 1,5');

console.log(fail ? ('FALHAS: ' + fail + ' de ' + n) : ('TODOS OS ' + n + ' TESTES PASSARAM'));
process.exit(fail ? 1 : 0);
