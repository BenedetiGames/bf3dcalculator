/* BF3DCALCULATOR · interface */
(function () {
'use strict';
var C = window.BF3D_CALC, D = window.BF3D_DATA, CFG = window.BF3D_CONFIG || {};
var num = C.num, blank = C.blank;

/* ---------- utilidades ---------- */
var $ = function (s, r) { return (r || document).querySelector(s); };
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
var brl = function (n) { return BRL.format(isFinite(n) ? n : 0); };
var pc = function (n) { return isFinite(n) ? (n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—'; };
var nf = function (n, d) { return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d == null ? 2 : d }); };
var toStr = function (n) { return n == null ? '' : String(n).replace('.', ','); };
var today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
var fmtDate = function (s) { var p = String(s || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; };
var LAYERS = '<svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><rect x="7" y="3" width="14" height="4" rx="1.5"/><rect x="4" y="9" width="20" height="4" rx="1.5"/><rect x="2" y="21" width="24" height="4" rx="1.5"/><rect x="2" y="15" width="24" height="4" rx="1.5"/></svg>';
var toastT;
function toast(msg) {
  var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT);
  toastT = setTimeout(function () { t.hidden = true; }, 3200);
}
function errMsg(e) { return (e && (e.message || e.error_description)) ? e.message || e.error_description : 'erro desconhecido'; }

/* ---------- estado ---------- */
var A = { be: null, user: null, ready: false, tab: 'catalogo', items: [], moves: [], products: [], sales: [], urls: {},
  editing: null, editingItem: null, search: '', sort: 'recent', saleDraft: null, diag: null, loginErr: '', busy: false };
var ST = C.normalizeSettings(null), CTX = null;
try { var lt = localStorage.getItem('bf3d.tab'); if (lt === 'catalogo' || lt === 'estoque' || lt === 'vendas' || lt === 'ajustes') A.tab = lt; } catch (e) {}

function rebuildCtx() { CTX = C.buildCtx(ST, A.items, A.moves); }
rebuildCtx();
function costOf(p) { return C.computeCost(p, ST, CTX); }
function productById(id) { return A.products.find(function (p) { return p.id === id; }); }
function itemById(id) { return A.items.find(function (i) { return i.id === id; }); }
function chanById(id) { return ST.channels.find(function (c) { return c.id === id; }) || ST.channels[0]; }
function soldUnits(pid) { return A.sales.filter(function (s) { return s.productId === pid; }).reduce(function (a, s) { return a + s.qty; }, 0); }
function marginClass(m) {
  if (!isFinite(m)) return 'none';
  if (m * 100 >= ST.margins[1]) return 'good';
  if (m * 100 >= ST.margins[0]) return 'warn';
  return 'bad';
}
function filaments() { return A.items.filter(function (i) { return i.kind === 'filamento'; }); }
function consumables() { return A.items.filter(function (i) { return i.kind === 'consumivel'; }); }

/* ---------- fotos ---------- */
function thumbPath(p) { return p.replace(/\.jpg$/, '_t.jpg'); }
async function ensureUrls(paths) {
  var now = Date.now(), need = paths.filter(function (p) { return p && (!A.urls[p] || A.urls[p].exp < now); });
  if (!need.length) return;
  try {
    var m = await A.be.photoUrls(need);
    Object.keys(m).forEach(function (p) { A.urls[p] = { url: m[p], exp: now + 50 * 60 * 1000 }; });
  } catch (e) { /* fotos são opcionais na tela */ }
}
function urlOf(p) { return p && A.urls[p] ? A.urls[p].url : ''; }
async function ensureCoverThumbs() {
  await ensureUrls(A.products.filter(function (p) { return p.photos && p.photos.length; }).map(function (p) { return thumbPath(p.photos[0]); }));
}

/* ---------- casca ---------- */
function renderChip() {
  var c = $('#chip');
  if (!A.ready) { c.className = 'chip'; c.querySelector('span').textContent = A.user ? 'Carregando' : 'Entrar'; return; }
  var demo = A.be.mode === 'demo';
  c.className = 'chip ' + (demo ? 'warn' : 'ok');
  c.querySelector('span').textContent = demo ? 'Modo demonstração (só neste navegador)' : 'Conectado · ' + (A.user.email || '');
}
function renderTabs() {
  var t = $('#tabs');
  if (!A.ready || A.editing || A.editingItem) { t.hidden = true; return; }
  t.hidden = false;
  var defs = [['catalogo', 'Catálogo', A.products.length], ['estoque', 'Estoque', A.items.length], ['vendas', 'Vendas', A.sales.length], ['ajustes', 'Ajustes', null]];
  t.innerHTML = defs.map(function (d) {
    return '<button class="tab" role="tab" data-act="tab" data-tab="' + d[0] + '" aria-selected="' + (A.tab === d[0]) + '">' + d[1] + (d[2] != null ? ' <span class="n">' + d[2] + '</span>' : '') + '</button>';
  }).join('');
}
function render() {
  renderChip(); renderTabs();
  $('#app').classList.toggle('has-bar', !!A.editing);
  var v = $('#view');
  if (!A.ready) return;
  if (A.editing) { v.innerHTML = editorHTML(); updateRes(); renderPhotos(); }
  else if (A.editingItem) { v.innerHTML = itemEditorHTML(); updateItemSummary(); }
  else if (A.tab === 'catalogo') { v.innerHTML = catalogHTML(); renderGrid(); }
  else if (A.tab === 'estoque') v.innerHTML = stockHTML();
  else if (A.tab === 'vendas') { v.innerHTML = salesHTML(); updateSalePreview(); }
  else v.innerHTML = settingsHTML();
}
function go(tab) {
  A.tab = tab; A.editing = null; A.editingItem = null;
  try { localStorage.setItem('bf3d.tab', tab); } catch (e) {}
  render(); window.scrollTo(0, 0);
}

/* ---------- login ---------- */
function renderLogin() {
  A.ready = false; A.user = null; renderChip(); renderTabs();
  $('#app').classList.remove('has-bar');
  $('#view').innerHTML =
    '<div class="panel login"><h2>Entrar</h2>' +
    '<form id="loginForm" class="sec" autocomplete="on">' +
    '<div class="field"><label for="lg-email">E-mail</label><input type="text" inputmode="email" id="lg-email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false"></div>' +
    '<div class="field"><label for="lg-pass">Senha</label><input type="password" id="lg-pass" name="password" autocomplete="current-password"></div>' +
    (A.loginErr ? '<div class="alert bad">' + esc(A.loginErr) + '</div>' : '') +
    '<button class="btn pri" type="submit" id="lg-btn">Entrar</button></form></div>';
}
async function doLogin() {
  var email = $('#lg-email').value.trim(), pass = $('#lg-pass').value;
  if (!email || !pass) { A.loginErr = 'Informe e-mail e senha.'; renderLogin(); return; }
  var btn = $('#lg-btn'); btn.disabled = true; btn.textContent = 'Entrando…';
  try { A.user = await A.be.signIn(email, pass); A.loginErr = ''; await bootData(); }
  catch (e) {
    A.loginErr = /invalid login/i.test(errMsg(e)) ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar: ' + errMsg(e);
    renderLogin();
  }
}

/* ---------- catálogo ---------- */
function salesTotals() {
  var u = 0, rev = 0, cost = 0, fee = 0;
  A.sales.forEach(function (s) { u += s.qty; rev += s.qty * s.price; cost += s.qty * s.costUn; fee += s.qty * s.feeUn; });
  var profit = rev - cost - fee;
  return { units: u, rev: rev, cost: cost, fee: fee, profit: profit, margin: rev > 0 ? profit / rev : NaN };
}
function catalogHTML() {
  var tot = salesTotals();
  var tiles = A.sales.length ?
    '<div class="tiles">' +
    '<div class="tile"><span class="lbl">Itens</span><b>' + A.products.length + '</b></div>' +
    '<div class="tile"><span class="lbl">Unidades vendidas</span><b>' + nf(tot.units, 0) + '</b></div>' +
    '<div class="tile"><span class="lbl">Receita</span><b>' + brl(tot.rev) + '</b></div>' +
    '<div class="tile"><span class="lbl">Lucro líquido</span><b>' + brl(tot.profit) + '</b><span class="small muted">margem real ' + pc(tot.margin) + '</span></div></div>' : '';
  return tiles +
    '<div class="toolbar">' +
    '<input class="grow" type="text" id="q" placeholder="Buscar item ou categoria" value="' + esc(A.search) + '" aria-label="Buscar">' +
    '<select id="sort" aria-label="Ordenar"><option value="recent">Mais recentes</option><option value="name">Nome</option><option value="margin">Maior margem</option><option value="sold">Mais vendidos</option><option value="incomplete">Faltam dados</option></select>' +
    '<button class="btn pri" data-act="new">Novo item</button></div><div id="grid"></div>';
}
function renderGrid() {
  var g = $('#grid'); if (!g) return;
  $('#sort').value = A.sort;
  var q = A.search.trim().toLowerCase();
  if (!A.products.length) {
    g.innerHTML = '<div class="empty"><div style="width:44px;height:44px;opacity:.45">' + LAYERS + '</div><h3>Seu catálogo está vazio</h3><p>Cadastre o primeiro item com o peso, o tempo da placa e quantas peças saem por impressão. O custo e o preço por canal aparecem na hora.</p><button class="btn pri" data-act="new">Cadastrar primeiro item</button></div>';
    return;
  }
  var rows = A.products.filter(function (p) { return !q || (p.name + ' ' + (p.category || '')).toLowerCase().indexOf(q) >= 0; }).map(function (p) {
    var c = costOf(p), inc = C.incomplete(p), m = NaN;
    if (p.price > 0 && !inc) m = C.profitAt(p.price, c.total, chanById(p.channelId)).margin;
    return { p: p, c: c, inc: inc, m: m };
  });
  rows.sort(function (a, b) {
    if (A.sort === 'name') return a.p.name.localeCompare(b.p.name, 'pt-BR');
    if (A.sort === 'incomplete') return (b.inc - a.inc) || a.p.name.localeCompare(b.p.name, 'pt-BR');
    if (A.sort === 'margin') return (isFinite(b.m) ? b.m : -9) - (isFinite(a.m) ? a.m : -9);
    if (A.sort === 'sold') return soldUnits(b.p.id) - soldUnits(a.p.id);
    return String(b.p.updatedAt || '').localeCompare(String(a.p.updatedAt || ''));
  });
  if (!rows.length) { g.innerHTML = '<div class="empty"><p>Nenhum item encontrado para essa busca.</p></div>'; return; }
  g.innerHTML = '<div class="grid">' + rows.map(function (r) {
    var p = r.p, sold = soldUnits(p.id), th = p.photos && p.photos.length ? urlOf(thumbPath(p.photos[0])) : '';
    return '<button class="card" data-act="open" data-id="' + esc(p.id) + '">' +
      '<div class="ph">' + (th ? '<img alt="" loading="lazy" src="' + esc(th) + '">' : LAYERS) + '</div>' +
      '<div class="bd"><div class="nm">' + esc(p.name) + '</div>' + (p.category ? '<div class="ct">' + esc(p.category) + '</div>' : '') +
      '<div class="kv"><span>Custo</span><span class="num">' + (r.inc ? '—' : brl(r.c.total)) + '</span></div>' +
      '<div class="kv"><span>Preço</span><span class="num">' + (p.price > 0 ? brl(p.price) : '—') + '</span></div>' +
      '<div class="kv"><span>' + (sold ? nf(sold, 0) + ' vendidos' : 'Margem') + '</span><span class="pill ' + marginClass(r.m) + '">' + (isFinite(r.m) ? pc(r.m) : (r.inc ? 'falta custo' : 'sem preço')) + '</span></div>' +
      '</div></button>';
  }).join('') + '</div>';
}

/* ---------- editor de produto ---------- */
function blankDraft() {
  var f = filaments().filter(function (i) { return i.active; })[0];
  return { id: null, name: '', category: '', desc: '', materialId: f ? f.id : '', weightG: '', timeH: '', timeM: '', perPlate: '1',
    components: '', packaging: '', laborMin: '', failPct: '', price: '', channelId: ST.channels[0].id, notes: '', extras: [],
    photos: [], removed: [], loading: false, dirty: false, qty: '10', createdAt: null };
}
function draftFrom(p) {
  return { id: p.id, name: p.name, category: p.category || '', desc: p.desc || '', materialId: p.materialId || '', weightG: toStr(p.weightG), timeH: toStr(p.timeH),
    timeM: toStr(p.timeM), perPlate: toStr(p.perPlate), components: toStr(p.components), packaging: p.packaging == null ? '' : toStr(p.packaging),
    laborMin: toStr(p.laborMin), failPct: p.failPct == null ? '' : toStr(p.failPct), price: p.price == null ? '' : toStr(p.price),
    channelId: p.channelId || ST.channels[0].id, notes: p.notes || '', extras: (p.extras || []).map(function (e) { return { itemId: e.itemId, qty: toStr(e.qty) }; }),
    photos: (p.photos || []).map(function (path) { return { id: path.split('/').pop().replace(/\.jpg$/, ''), path: path, url: '', isNew: false }; }),
    removed: [], loading: !!(p.photos && p.photos.length), dirty: false, qty: '10', createdAt: p.createdAt };
}
function fld(id, label, key, o) {
  o = o || {};
  var inner = '<input class="num" type="text" inputmode="decimal" id="' + id + '" data-f="' + key + '" value="' + esc(A.editing[key]) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + ' autocomplete="off">';
  if (o.unit) inner = '<div class="unit">' + inner + '<em>' + o.unit + '</em></div>';
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + inner + (o.hint ? '<span class="hint">' + o.hint + '</span>' : '') + '</div>';
}
function extrasHTML() {
  var D_ = A.editing, opts = consumables().filter(function (i) { return i.lifeBasis === 'peca' && i.active; });
  var rows = D_.extras.map(function (e, i) {
    var it = itemById(e.itemId), list = opts.slice(); if (it && list.indexOf(it) < 0) list.push(it);
    return '<div class="xrow"><div class="field"><label for="xi' + i + '">Consumível</label><select id="xi' + i + '" data-xi="' + i + '" data-xk="item">' +
      list.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === e.itemId ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="xq' + i + '">Por unidade</label><input class="num" type="text" inputmode="decimal" id="xq' + i + '" data-xi="' + i + '" data-xk="qty" value="' + esc(e.qty) + '" autocomplete="off"></div>' +
      '<button class="btn danger" data-act="rmextra" data-i="' + i + '" aria-label="Remover consumível">✕</button></div>';
  }).join('');
  var hint = opts.length ? '' : '<span class="hint">Cadastre no Estoque um consumível com vida útil em peças (ex.: cola instantânea) para usar aqui.</span>';
  return rows + '<div class="btns"><button class="btn sm" data-act="addextra"' + (opts.length ? '' : ' disabled') + '>Adicionar consumível por peça</button></div>' + hint;
}
function editorHTML() {
  var d = A.editing, isNew = !d.id;
  var cats = Array.from(new Set(A.products.map(function (p) { return p.category; }).filter(Boolean)));
  var fils = filaments().filter(function (i) { return i.active || i.id === d.materialId; });
  var filOpts = '<option value="">Preço padrão · ' + brl(ST.fallbackPricePerKg) + '/kg</option>' + fils.map(function (f) {
    var p = C.itemPrice(f, A.moves);
    return '<option value="' + esc(f.id) + '"' + (f.id === d.materialId ? ' selected' : '') + '>' + esc(f.name + (f.color ? ' ' + f.color : '')) + ' · ' + (p.price != null ? brl(p.price) + '/kg' : 'sem preço') + '</option>';
  }).join('');
  return '<div class="edhead"><div class="btns"><button class="btn" id="backBtn" data-act="back">← Voltar</button><h2>' + (isNew ? 'Novo item' : esc(d.name || 'Item sem nome')) + '</h2></div>' +
    '<div class="btns">' + (isNew ? '' : '<button class="btn" data-act="dup">Duplicar</button><button class="btn danger" data-act="delp" data-confirm="Confirmar exclusão">Excluir</button>') + '<button class="btn pri" data-act="save">Salvar item</button></div></div>' +
    '<div class="ed"><div class="panel sec-wrap">' +
    '<div class="sec"><h3>Identificação</h3>' +
    '<div class="field"><label for="f-name">Nome do item</label><input type="text" id="f-name" data-f="name" value="' + esc(d.name) + '" placeholder="Ex.: Chaveiro" autocomplete="off"></div>' +
    '<div class="row"><div class="field"><label for="f-cat">Categoria</label><input type="text" id="f-cat" data-f="category" list="cats" value="' + esc(d.category) + '" placeholder="Ex.: Chaveiros" autocomplete="off"><datalist id="cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div></div>' +
    '<div class="field"><label for="f-desc">Descrição para o anúncio</label><textarea id="f-desc" data-f="desc" placeholder="Tamanho, cores, uso, diferenciais">' + esc(d.desc) + '</textarea></div></div>' +
    '<div class="sec"><h3>Fotos</h3><div class="photos" id="photos"></div></div>' +
    '<div class="sec"><h3>Impressão (a placa inteira)</h3>' +
    '<div class="row"><div class="field" style="grid-column:1/-1"><label for="f-mat">Filamento</label><select id="f-mat" data-f="materialId">' + filOpts + '</select><span class="hint">O preço por kg vem do Estoque: média do que você pagou.</span></div></div>' +
    '<div class="row">' + fld('f-w', 'Peso total', 'weightG', { unit: 'g', hint: 'Valor que o fatiador mostra para a placa' }) + fld('f-per', 'Peças por placa', 'perPlate', { unit: 'un' }) + '</div>' +
    '<div class="row">' + fld('f-th', 'Tempo: horas', 'timeH', { unit: 'h' }) + fld('f-tm', 'Tempo: minutos', 'timeM', { unit: 'min' }) + '<div class="field"><label>Por peça</label><div class="num" id="perpiece" style="padding:9px 0"></div></div></div></div>' +
    '<div class="sec"><h3>Custos por unidade</h3>' +
    '<div class="row">' + fld('f-comp', 'Componentes', 'components', { unit: 'R$', hint: 'Argola, imã, LED, parafuso…' }) + fld('f-pack', 'Embalagem', 'packaging', { unit: 'R$', ph: nf(ST.packaging), hint: 'Vazio usa o padrão dos Ajustes' }) +
    fld('f-lab', 'Mão de obra', 'laborMin', { unit: 'min', hint: 'Acabamento e montagem por peça' }) + fld('f-fail', 'Falhas e perdas', 'failPct', { unit: '%', ph: nf(ST.failPct), hint: 'Vazio usa o padrão dos Ajustes' }) + '</div>' +
    '<div class="lbl">Consumíveis por peça</div><div id="extras">' + extrasHTML() + '</div></div>' +
    '<div class="sec"><h3>Preço que você pratica</h3>' +
    '<div class="row">' + fld('f-price', 'Preço de venda', 'price', { unit: 'R$' }) +
    '<div class="field"><label for="f-chan">Canal</label><select id="f-chan" data-f="channelId">' + ST.channels.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === d.channelId ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
    '<div class="field"><label for="f-notes">Anotações</label><textarea id="f-notes" data-f="notes" placeholder="Arquivo do modelo, configuração do fatiador, fornecedor do componente">' + esc(d.notes) + '</textarea></div></div>' +
    '</div><div class="side panel" id="res"></div></div>' +
    '<div class="livebar"><div><span class="lbl">Custo por unidade</span><div class="num" id="barcost"></div></div><div id="barm"></div><button class="btn pri" data-act="save">Salvar</button></div>';
}
function photosHTML() {
  var d = A.editing, ph = d.photos, cv = ph[0] && ph[0].url;
  var h = '<div class="cover" id="cover">' + (cv ? '<img alt="Foto de capa" src="' + esc(cv) + '">' : (d.loading ? '<span class="small">Carregando fotos…</span>' : '<div style="width:48px;height:48px;opacity:.45">' + LAYERS + '</div>')) + '</div>';
  h += '<div class="strip">' + ph.map(function (p, i) {
    return '<div class="thumb' + (i === 0 ? ' cv' : '') + '">' + (p.thumbUrl || p.url ? '<img alt="Foto ' + (i + 1) + '" src="' + esc(p.thumbUrl || p.url) + '">' : '') +
      '<button class="rm" data-act="rmphoto" data-i="' + i + '" aria-label="Remover foto ' + (i + 1) + '">✕</button>' +
      (i === 0 ? '' : '<button class="mk" data-act="coverphoto" data-i="' + i + '">Capa</button>') + '</div>';
  }).join('') + '</div>';
  h += '<div class="btns"><button class="btn sm" data-act="addphoto"' + (ph.length >= 4 ? ' disabled' : '') + '>Adicionar foto</button><span class="small muted">Até 4 fotos. A primeira é a capa.</span></div>';
  return h;
}
function renderPhotos() {
  var el = $('#photos'); if (!el || !A.editing) return;
  var d = A.editing;
  if (d.loading) {
    var tgt = d, paths = d.photos.map(function (p) { return p.path; });
    ensureUrls(paths.concat(paths.map(thumbPath))).then(function () {
      tgt.photos.forEach(function (p) { if (p.path) { p.url = urlOf(p.path); p.thumbUrl = urlOf(thumbPath(p.path)); } });
      tgt.loading = false; if (A.editing === tgt) renderPhotos();
    });
  }
  el.innerHTML = photosHTML();
}
function draftCalc() {
  var d = A.editing, c = costOf(d), price = num(d.price), ch = chanById(d.channelId);
  return { c: c, price: price, ch: ch, at: price > 0 ? C.profitAt(price, c.total, ch) : null };
}
function adText(d, c, price) {
  var lines = [d.name || 'Nome do item', ''];
  if (d.desc.trim()) lines.push(d.desc.trim(), '');
  var fn = c.filament.replace(/ \(preço padrão\)$/, ''); if (fn === 'Filamento') fn = '';
  lines.push('Impressão 3D' + (fn ? ' em ' + fn : '') + (d.category ? ' · ' + d.category : ''));
  lines.push(price > 0 ? 'Valor: ' + brl(price) : 'Valor: consulte');
  if (ST.hashtags.trim()) lines.push('', ST.hashtags.trim());
  return lines.join('\n');
}
function simInner(k) {
  var q = Math.max(0, num(A.editing.qty)), c = k.c;
  return '<span class="muted">Receita</span><b class="num">' + brl(k.price * q) + '</b><span class="muted">Custo + taxas</span><b class="num">' + brl((c.total + k.at.fee) * q) + '</b><span class="muted">Lucro</span><b class="num">' + brl(k.at.profit * q) + '</b>';
}
function updateSim() { var el = $('#simres'); if (!el) return; var k = draftCalc(); if (k.at) el.innerHTML = simInner(k); }
function updateRes() {
  var d = A.editing, res = $('#res'); if (!res || !d) return;
  var k = draftCalc(), c = k.c, inc = C.incomplete(d);
  var parts = [['Filamento', c.material], ['Energia', c.energy], ['Consumíveis por hora', c.consumables], ['Outros desgastes', c.wear], ['Falhas e perdas', c.fail],
    ['Componentes', c.components], ['Consumíveis por peça', c.extras], ['Embalagem', c.packaging], ['Mão de obra', c.labor]].filter(function (p) { return p[1] > 0; });
  var mx = Math.max.apply(null, parts.map(function (p) { return p[1]; }).concat([0.0001]));
  var pp = $('#perpiece'); if (pp) pp.textContent = nf(c.gPer, 2) + ' g · ' + nf(c.minPer, 1) + ' min';
  var cols = [0].concat(ST.margins);
  var head = '<tr><th>Canal</th>' + cols.map(function (m) { return '<th>' + (m === 0 ? 'Sem lucro' : nf(m, 0) + '% margem') + '</th>'; }).join('') + '</tr>';
  var body = ST.channels.map(function (ch) {
    return '<tr><td>' + esc(ch.name) + '</td>' + cols.map(function (m) {
      var P = C.priceForMargin(c.total, ch, m / 100, m === 0 ? false : ST.round90);
      if (P == null) return '<td class="muted">—</td>';
      var a = C.profitAt(P, c.total, ch);
      return '<td><b class="num">' + brl(P) + '</b><small class="num">lucro ' + brl(a.profit) + '</small></td>';
    }).join('') + '</tr>';
  }).join('');
  var yours;
  if (inc) yours = '<p class="muted small" style="margin:0">Sem custo cadastrado, o lucro e a margem ainda não podem ser calculados.</p>';
  else if (k.at) {
    yours = '<div class="kvs"><span class="muted">Preço em ' + esc(k.ch.name) + '</span><b class="num">' + brl(k.price) + '</b><span class="muted">Taxas do canal</span><b class="num">' + brl(k.at.fee) + '</b>' +
      '<span class="muted">Custo</span><b class="num">' + brl(c.total) + '</b><span class="muted">Lucro por unidade</span><b class="num">' + brl(k.at.profit) + '</b>' +
      '<span class="muted">Margem</span><b><span class="pill ' + marginClass(k.at.margin) + '">' + pc(k.at.margin) + '</span></b></div>' +
      '<hr class="rule"><div class="field"><label for="f-qty">Se vender</label><div class="unit"><input class="num" type="text" inputmode="numeric" id="f-qty" data-f="qty" value="' + esc(d.qty) + '" autocomplete="off"><em>un</em></div></div>' +
      '<div class="kvs" id="simres" style="margin-top:10px">' + simInner(k) + '</div>';
  } else yours = '<p class="muted small" style="margin:0">Informe o preço de venda para ver lucro e margem no seu canal.</p>';
  var mid = inc ?
    '<div class="lbl">Custo por unidade</div><div class="num" style="font-size:28px;font-weight:600">—</div><p class="muted small" style="margin:8px 0 0">Preencha o peso e o tempo da placa, as peças por placa ou o custo dos componentes. Assim o custo e o preço sugerido por canal aparecem aqui.</p>' :
    '<div class="cost-big"><div><span class="lbl">Custo por unidade</span><div><b>' + brl(c.total) + '</b></div></div><span class="small muted num">' + nf(c.gPer, 2) + ' g · ' + nf(c.minPer, 1) + ' min</span></div>' +
    '<p class="small muted" style="margin:8px 0 0">' + esc(c.filament) + ' a ' + brl(c.kg) + '/kg (' + esc(c.kgSource) + ')</p>' +
    '<div class="brk">' + parts.map(function (p) { return '<div class="l"><span>' + p[0] + '</span><span class="num">' + brl(p[1]) + '</span><div class="bar"><i style="width:' + Math.max(2, p[1] / mx * 100).toFixed(1) + '%"></i></div></div>'; }).join('') + '</div>' +
    '<hr class="rule"><div class="lbl" style="margin-bottom:6px">Preço sugerido</div><div class="scroll"><table class="tbl">' + head + body + '</table></div>';
  res.innerHTML = mid + '<hr class="rule"><div class="lbl" style="margin-bottom:8px">No seu preço</div>' + yours +
    '<hr class="rule"><div class="field"><label for="f-ad">Texto do anúncio</label><textarea id="f-ad" style="min-height:150px"></textarea></div>' +
    '<div class="btns" style="margin-top:8px"><button class="btn sm" data-act="genad">Gerar texto</button><button class="btn sm" data-act="copyad">Copiar</button></div>';
  var ad = $('#f-ad'); if (ad) { ad.value = d.adText != null ? d.adText : adText(d, c, k.price); d.adText = ad.value; }
  var bc = $('#barcost'); if (bc) bc.textContent = inc ? '—' : brl(c.total);
  var bm = $('#barm'); if (bm) bm.innerHTML = inc ? '<span class="small muted">sem custo</span>' : k.at ? '<span class="pill ' + marginClass(k.at.margin) + '">' + pc(k.at.margin) + ' margem</span>' : '<span class="small muted">sem preço</span>';
}
function draftToProduct(d, id) {
  return { id: id, name: d.name.trim(), category: d.category.trim(), desc: d.desc, notes: d.notes, materialId: d.materialId || null,
    weightG: num(d.weightG), timeH: num(d.timeH), timeM: num(d.timeM), perPlate: Math.max(1, Math.floor(num(d.perPlate)) || 1),
    components: num(d.components), packaging: blank(d.packaging) ? null : num(d.packaging), laborMin: num(d.laborMin),
    failPct: blank(d.failPct) ? null : num(d.failPct), price: blank(d.price) ? null : num(d.price), channelId: d.channelId,
    extras: d.extras.filter(function (e) { return e.itemId && num(e.qty) > 0; }).map(function (e) { return { itemId: e.itemId, qty: num(e.qty) }; }), photos: [] };
}
async function saveProduct() {
  var d = A.editing;
  if (!d.name.trim()) { toast('Dê um nome ao item antes de salvar'); $('#f-name').focus(); return; }
  if (d.loading) { toast('Aguarde as fotos terminarem de carregar'); return; }
  if (A.busy) return; A.busy = true;
  var isNew = !d.id, id = d.id || D.uuid(), prod = draftToProduct(d, id), uploaded = [];
  try {
    for (var i = 0; i < d.photos.length; i++) {
      var p = d.photos[i];
      if (p.isNew) {
        p.path = A.be.photoPath(id, p.id);
        await A.be.uploadPhoto(p.path, p.blob); uploaded.push(p.path);
        await A.be.uploadPhoto(thumbPath(p.path), p.thumbBlob); uploaded.push(thumbPath(p.path));
      }
    }
    prod.photos = d.photos.map(function (p) { return p.path; });
    await A.be.saveProduct(prod);
  } catch (e) {
    A.busy = false;
    if (uploaded.length) { try { await A.be.removePhotos(uploaded); } catch (x) {} }
    toast('Não foi possível salvar: ' + errMsg(e)); return;
  }
  try { await A.be.removePhotos(d.removed.concat(d.removed.map(thumbPath))); } catch (e) {}
  prod.createdAt = d.createdAt || new Date().toISOString(); prod.updatedAt = new Date().toISOString();
  var ix = A.products.findIndex(function (x) { return x.id === id; });
  if (ix >= 0) A.products[ix] = prod; else A.products.push(prod);
  await ensureCoverThumbs();
  A.busy = false; A.editing = null; render(); window.scrollTo(0, 0);
  toast(isNew ? 'Item salvo no catálogo' : 'Alterações salvas');
}
async function deleteProduct() {
  var d = A.editing; if (!d.id) return;
  try {
    var paths = d.photos.map(function (p) { return p.path; }).filter(Boolean).concat(d.removed);
    await A.be.deleteProduct(d.id);
    try { await A.be.removePhotos(paths.concat(paths.map(thumbPath))); } catch (e) {}
  } catch (e) { toast('Não foi possível excluir: ' + errMsg(e)); return; }
  A.products = A.products.filter(function (p) { return p.id !== d.id; });
  A.sales.forEach(function (s) { if (s.productId === d.id) s.productId = null; });
  A.editing = null; render(); toast('Item excluído'); window.scrollTo(0, 0);
}
function openEditor(p) { A.editing = p ? draftFrom(p) : blankDraft(); render(); window.scrollTo(0, 0); }

/* ---------- foto: processamento no navegador ---------- */
function loadImage(file) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () { URL.revokeObjectURL(url); res(im); };
    im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('imagem inválida')); };
    im.src = url;
  });
}
function toBlob(cv, q) { return new Promise(function (res) { cv.toBlob(res, 'image/jpeg', q); }); }
async function encodeBlob(im, maxSide, maxBytes) {
  var scale = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight)), out = null;
  for (var a = 0; a < 6; a++) {
    var w = Math.max(1, Math.round(im.naturalWidth * scale)), h = Math.max(1, Math.round(im.naturalHeight * scale));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
    for (var q = 0.82; q >= 0.5; q -= 0.08) { out = await toBlob(cv, q); if (out && out.size <= maxBytes) return out; }
    scale *= 0.82;
  }
  return out;
}
async function addPhotos(files) {
  var d = A.editing; if (!d) return;
  var room = 4 - d.photos.length;
  if (room <= 0) { toast('Limite de 4 fotos por item'); return; }
  var list = Array.prototype.slice.call(files).slice(0, room);
  if (files.length > room) toast('Só cabem mais ' + room + ' foto(s); o resto foi ignorado');
  for (var i = 0; i < list.length; i++) {
    try {
      var im = await loadImage(list[i]);
      var full = await encodeBlob(im, 1280, 380 * 1024), th = await encodeBlob(im, 400, 40 * 1024);
      d.photos.push({ id: D.uuid(), path: null, blob: full, thumbBlob: th, url: URL.createObjectURL(full), thumbUrl: URL.createObjectURL(th), isNew: true });
      d.dirty = true; renderPhotos();
    } catch (e) { toast('Não consegui abrir uma das imagens'); }
  }
}

/* ---------- estoque ---------- */
function qtyTxt(it, q) { return it.kind === 'filamento' ? nf(q, 3) + ' kg' : nf(q, 2) + ' un'; }
function costTxt(it, p) {
  if (p.price == null) return '<span class="pill none">sem compra</span>';
  if (it.kind === 'filamento') return '<b class="num">' + brl(p.price) + '</b><small class="num">por kg</small>';
  if (it.lifeAmount > 0) {
    var per = p.price / it.lifeAmount;
    return '<b class="num">' + brl(per) + '</b><small class="num">por ' + (it.lifeBasis === 'hora' ? 'hora' : 'peça') + '</small>';
  }
  return '<b class="num">' + brl(p.price) + '</b><small class="num">por unidade</small>';
}
function stockTable(list, title, kind) {
  var rows = list.map(function (it) {
    var p = C.itemPrice(it, A.moves), st = C.stockOf(it, A.moves), low = it.minStock != null && st < it.minStock;
    var sub = [it.brand, it.color, it.category].filter(Boolean).join(' · ');
    return '<tr><td><button class="link" data-act="openitem" data-id="' + esc(it.id) + '">' + esc(it.name) + '</button>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (it.active ? '' : '<small>inativo</small>') + '</td>' +
      '<td>' + costTxt(it, p) + '<small>' + esc(p.source) + '</small></td>' +
      '<td><b class="num">' + qtyTxt(it, st) + '</b>' + (low ? '<small class="warnTxt">abaixo do mínimo</small>' : '') + '</td></tr>';
  }).join('');
  return '<div class="panel"><div class="edhead" style="margin-bottom:10px"><h2>' + title + '</h2><button class="btn sm pri" data-act="newitem" data-kind="' + kind + '">' + (kind === 'filamento' ? 'Novo filamento' : 'Novo consumível') + '</button></div>' +
    (list.length ? '<div class="scroll"><table class="tbl st"><tr><th>Item</th><th>' + (kind === 'filamento' ? 'Preço' : 'Custo') + '</th><th>Em estoque</th></tr>' + rows + '</table></div>' :
      '<p class="muted" style="margin:0">' + (kind === 'filamento' ? 'Cadastre seus filamentos (PLA, PETG, TPU…) e registre cada compra para o app calcular o preço médio por kg.' : 'Cadastre bicos, lubrificante, graxa, cola e outros. Informe quanto cada um dura para entrar no custo de impressão.') + '</p>') + '</div>';
}
function stockHTML() {
  var val = 0, low = 0;
  A.items.forEach(function (it) {
    var p = C.itemPrice(it, A.moves), st = C.stockOf(it, A.moves);
    if (p.price != null && st > 0) val += p.price * st;
    if (it.minStock != null && st < it.minStock && it.active) low++;
  });
  var tiles = '<div class="tiles"><div class="tile"><span class="lbl">Filamentos</span><b>' + filaments().length + '</b></div><div class="tile"><span class="lbl">Consumíveis</span><b>' + consumables().length + '</b></div>' +
    '<div class="tile"><span class="lbl">Valor em estoque</span><b>' + brl(val) + '</b></div><div class="tile"><span class="lbl">Abaixo do mínimo</span><b>' + low + '</b></div></div>';
  var hr = CTX.hourly;
  var note = '<div class="panel"><div class="lbl">Custo de impressão por hora</div><div class="num" style="font-size:22px;font-weight:600;margin-top:4px">' + brl(ST.machineHour + ST.wearHour + hr) + '/h</div>' +
    '<p class="small muted" style="margin:6px 0 0">Energia ' + brl(ST.machineHour) + ' + outros desgastes ' + brl(ST.wearHour) + ' + consumíveis do estoque ' + brl(hr) + (CTX.hourlyList.length ? ' (' + CTX.hourlyList.map(function (h) { return esc(h.item.name) + ' ' + brl(h.perHour); }).join(', ') + ')' : '') + '. Esse valor entra no custo de todos os itens.' +
    (CTX.missing.length ? ' <span class="warnTxt">Sem compra registrada e fora da conta: ' + CTX.missing.map(function (m) { return esc(m.name); }).join(', ') + '.</span>' : '') + '</p></div>';
  return tiles + note + stockTable(filaments(), 'Filamentos', 'filamento') + stockTable(consumables(), 'Consumíveis', 'consumivel');
}

/* ----- editor de item de estoque ----- */
function blankItem(kind) {
  return { id: D.uuid(), isNew: true, kind: kind, name: '', category: '', brand: '', color: '', unit: kind === 'filamento' ? 'kg' : 'un', priceMode: 'media', manualPrice: '',
    lifeAmount: '', lifeBasis: kind === 'consumivel' ? 'hora' : '', minStock: '', active: true, notes: '', first: { qty: '', total: '', date: today() },
    mv: { kind: 'compra', date: today(), qty: '', total: '', supplier: '', note: '' } };
}
function itemDraftFrom(it) {
  return { id: it.id, isNew: false, kind: it.kind, name: it.name, category: it.category, brand: it.brand, color: it.color, unit: it.unit, priceMode: it.priceMode, manualPrice: toStr(it.manualPrice),
    lifeAmount: toStr(it.lifeAmount), lifeBasis: it.lifeBasis || '', minStock: toStr(it.minStock), active: it.active, notes: it.notes,
    mv: { kind: 'compra', date: today(), qty: '', total: '', supplier: '', note: '' } };
}
function draftToItem(d) {
  return { id: d.id, kind: d.kind, name: d.name.trim(), category: d.category.trim(), brand: d.brand.trim(), color: d.color.trim(), unit: d.unit, priceMode: d.priceMode,
    manualPrice: blank(d.manualPrice) ? null : num(d.manualPrice), lifeAmount: blank(d.lifeAmount) ? null : num(d.lifeAmount),
    lifeBasis: d.kind === 'consumivel' ? (d.lifeBasis || 'hora') : null, minStock: blank(d.minStock) ? null : num(d.minStock), active: !!d.active, notes: d.notes };
}
function ifld(id, label, key, o) {
  o = o || {};
  var d = A.editingItem, inner = '<input class="' + (o.text ? '' : 'num') + '" type="text"' + (o.text ? '' : ' inputmode="decimal"') + ' id="' + id + '" data-i="' + key + '" value="' + esc(d[key]) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.list ? ' list="' + o.list + '"' : '') + ' autocomplete="off">';
  if (o.unit) inner = '<div class="unit">' + inner + '<em>' + o.unit + '</em></div>';
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + inner + (o.hint ? '<span class="hint">' + o.hint + '</span>' : '') + '</div>';
}
function itemEditorHTML() {
  var d = A.editingItem, fil = d.kind === 'filamento', u = fil ? 'kg' : 'un';
  var sel = function (id, key, opts, val) { return '<select id="' + id + '" data-i="' + key + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
  var form = '<div class="panel sec-wrap"><div class="sec"><h3>' + (fil ? 'Filamento' : 'Consumível') + '</h3>' +
    ifld('i-name', 'Nome', 'name', { text: true, ph: fil ? 'Ex.: PLA, PETG, TPU' : 'Ex.: Bico 0.4 mm, Graxa, Cola instantânea' }) +
    '<div class="row">' + ifld('i-brand', 'Marca', 'brand', { text: true }) + (fil ? ifld('i-color', 'Cor', 'color', { text: true }) : ifld('i-cat', 'Categoria', 'category', { text: true, list: 'icats', ph: 'bico, graxa, cola…' })) + '</div>' +
    '<datalist id="icats"><option value="bico"><option value="lubrificante"><option value="graxa"><option value="cola"><option value="correia"><option value="outro"></datalist></div>' +
    '<div class="sec"><h3>Preço</h3><div class="row"><div class="field"><label for="i-mode">Como calcular o preço</label>' +
    sel('i-mode', 'priceMode', [['media', 'Média do que paguei'], ['ultima', 'Última compra'], ['manual', 'Valor fixo']], d.priceMode) + '</div>' +
    ifld('i-man', 'Valor fixo ou inicial', 'manualPrice', { unit: 'R$/' + u, hint: 'Usado como valor fixo, ou como valor inicial até a primeira compra' }) + '</div></div>';
  if (!fil) {
    form += '<div class="sec"><h3>Vida útil</h3><div class="row">' + ifld('i-life', 'Quanto dura uma unidade', 'lifeAmount', { hint: 'Ex.: bico 300 horas; cola 150 peças' }) +
      '<div class="field"><label for="i-basis">Contado em</label>' + sel('i-basis', 'lifeBasis', [['hora', 'horas de impressão'], ['peca', 'peças']], d.lifeBasis || 'hora') + '<span class="hint">Em horas, vira custo por hora em todos os itens. Em peças, você escolhe em quais itens usar.</span></div></div></div>';
  }
  form += '<div class="sec"><h3>Controle</h3><div class="row">' + ifld('i-min', 'Estoque mínimo', 'minStock', { unit: u, hint: 'Avisa quando ficar abaixo' }) +
    '<div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" id="i-active" data-i="active"' + (d.active ? ' checked' : '') + '> Em uso</label></div></div>' +
    '<div class="field"><label for="i-notes">Anotações</label><textarea id="i-notes" data-i="notes">' + esc(d.notes) + '</textarea></div></div>';
  if (d.isNew) {
    form += '<div class="sec"><h3>Primeira compra (opcional)</h3><div class="row">' + '<div class="field"><label for="i-fq">Quantidade</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="i-fq" data-fi="qty" value="' + esc(d.first.qty) + '" autocomplete="off"><em>' + u + '</em></div></div>' +
      '<div class="field"><label for="i-ft">Valor total pago</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="i-ft" data-fi="total" value="' + esc(d.first.total) + '" autocomplete="off"><em>R$</em></div></div>' +
      '<div class="field"><label for="i-fd">Data</label><input type="date" id="i-fd" data-fi="date" value="' + esc(d.first.date) + '"></div></div></div>';
  }
  form += '</div>';
  var side = '<div class="side">' + '<div class="panel" id="isum"></div>' + (d.isNew ? '<div class="panel muted small">Salve o item para registrar compras, baixas e ajustes do estoque.</div>' : movesHTML(d)) + '</div>';
  return '<div class="edhead"><div class="btns"><button class="btn" id="backBtn" data-act="backitem">← Voltar</button><h2>' + (d.isNew ? (fil ? 'Novo filamento' : 'Novo consumível') : esc(d.name || 'Item')) + '</h2></div>' +
    '<div class="btns">' + (d.isNew ? '' : '<button class="btn danger" data-act="delitem" data-confirm="Confirmar exclusão">Excluir</button>') + '<button class="btn pri" data-act="saveitem">Salvar</button></div></div><div class="ed">' + form + side + '</div>';
}
function movesHTML(d) {
  var fil = d.kind === 'filamento', u = fil ? 'kg' : 'un', mv = d.mv;
  var list = A.moves.filter(function (m) { return m.itemId === d.id; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
  var rows = list.map(function (m) {
    var kindTxt = m.kind === 'compra' ? 'Compra' : m.kind === 'baixa' ? 'Baixa' : 'Ajuste';
    var per = m.kind === 'compra' && m.qty > 0 && m.totalPrice != null ? brl(m.totalPrice / m.qty) + '/' + u : '';
    return '<tr><td>' + fmtDate(m.date) + '<small>' + kindTxt + (m.supplier ? ' · ' + esc(m.supplier) : '') + (m.note ? ' · ' + esc(m.note) : '') + '</small></td><td><b class="num">' + (m.qty > 0 ? '+' : '') + nf(m.qty, 3) + ' ' + u + '</b>' + (m.totalPrice != null && m.kind === 'compra' ? '<small class="num">' + brl(m.totalPrice) + (per ? ' · ' + per : '') + '</small>' : '') + '</td>' +
      '<td><button class="btn sm danger" data-act="delmove" data-id="' + esc(m.id) + '" data-confirm="Confirmar" aria-label="Excluir movimentação">✕</button></td></tr>';
  }).join('');
  return '<div class="panel"><h2 style="font-size:17px;margin-bottom:10px">Movimentações</h2><div class="sec">' +
    '<div class="row"><div class="field"><label for="m-kind">Tipo</label><select id="m-kind" data-mv="kind"><option value="compra"' + (mv.kind === 'compra' ? ' selected' : '') + '>Compra</option><option value="baixa"' + (mv.kind === 'baixa' ? ' selected' : '') + '>Baixa (usei ou perdi)</option><option value="ajuste"' + (mv.kind === 'ajuste' ? ' selected' : '') + '>Ajuste (+ ou −)</option></select></div>' +
    '<div class="field"><label for="m-date">Data</label><input type="date" id="m-date" data-mv="date" value="' + esc(mv.date) + '"></div></div>' +
    '<div class="row"><div class="field"><label for="m-qty">Quantidade</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="m-qty" data-mv="qty" value="' + esc(mv.qty) + '" autocomplete="off"><em>' + u + '</em></div>' + (fil ? '<span class="hint">1 rolo = 1 kg</span>' : '') + '</div>' +
    '<div class="field"><label for="m-total">Valor total pago</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="m-total" data-mv="total" value="' + esc(mv.total) + '" autocomplete="off"' + (mv.kind === 'compra' ? '' : ' disabled') + '><em>R$</em></div></div></div>' +
    '<div class="row"><div class="field"><label for="m-sup">Fornecedor</label><input type="text" id="m-sup" data-mv="supplier" value="' + esc(mv.supplier) + '" autocomplete="off"></div><div class="field"><label for="m-note">Observação</label><input type="text" id="m-note" data-mv="note" value="' + esc(mv.note) + '" autocomplete="off"></div></div>' +
    '<div class="kvs" id="mvprev"></div><div class="btns"><button class="btn pri" data-act="addmove">Registrar</button></div></div>' +
    (list.length ? '<hr class="rule"><div class="scroll"><table class="tbl st"><tr><th>Quando</th><th>Quantidade</th><th></th></tr>' + rows + '</table></div>' : '<p class="muted small" style="margin:12px 0 0">Nenhuma movimentação ainda.</p>') + '</div>';
}
function updateMovePreview() {
  var el = $('#mvprev'); if (!el || !A.editingItem) return;
  var d = A.editingItem, mv = d.mv, q = Math.abs(num(mv.qty)), t = num(mv.total), u = d.kind === 'filamento' ? 'kg' : 'un';
  el.innerHTML = mv.kind === 'compra' && q > 0 && t > 0 ? '<span class="muted">Preço desta compra</span><b class="num">' + brl(t / q) + ' por ' + u + '</b>' : '';
}
function updateItemSummary() {
  var el = $('#isum'); if (!el || !A.editingItem) return;
  var d = A.editingItem, it = draftToItem(d), fil = it.kind === 'filamento', u = fil ? 'kg' : 'un';
  var p = C.itemPrice(it, A.moves), st = d.isNew ? 0 : C.stockOf(it, A.moves), b = C.boughtOf(it, A.moves);
  var rows = '<span class="muted">Preço atual</span><b class="num">' + (p.price != null ? brl(p.price) + '/' + u : '—') + '</b><span class="muted">Origem</span><b>' + esc(p.source) + '</b>';
  if (!fil && it.lifeAmount > 0 && p.price != null) rows += '<span class="muted">Custo de uso</span><b class="num">' + brl(p.price / it.lifeAmount) + ' por ' + (it.lifeBasis === 'hora' ? 'hora' : 'peça') + '</b>';
  if (!fil && !(it.lifeAmount > 0)) rows += '<span class="muted">Custo de uso</span><b class="warnTxt">informe a vida útil</b>';
  if (!d.isNew) rows += '<span class="muted">Em estoque</span><b class="num">' + qtyTxt(it, st) + '</b><span class="muted">Total comprado</span><b class="num">' + qtyTxt(it, b.qty) + ' · ' + brl(b.total) + '</b>';
  el.innerHTML = '<div class="lbl" style="margin-bottom:8px">Resumo</div><div class="kvs">' + rows + '</div>';
}
async function saveItem() {
  var d = A.editingItem;
  if (!d.name.trim()) { toast('Dê um nome ao item antes de salvar'); $('#i-name').focus(); return; }
  if (A.busy) return; A.busy = true;
  var it = draftToItem(d), fq = d.isNew ? Math.abs(num(d.first.qty)) : 0, ft = d.isNew ? num(d.first.total) : 0;
  try {
    await A.be.saveItem(it);
    var ix = A.items.findIndex(function (x) { return x.id === it.id; });
    if (ix >= 0) A.items[ix] = it; else A.items.push(it);
    if (d.isNew && fq > 0) {
      var m = { id: D.uuid(), itemId: it.id, kind: 'compra', date: d.first.date || today(), qty: fq, totalPrice: ft > 0 ? ft : null, supplier: '', note: 'Primeira compra', createdAt: new Date().toISOString() };
      await A.be.saveMove(m); A.moves.push(m);
    }
  } catch (e) { A.busy = false; toast('Não foi possível salvar: ' + errMsg(e)); return; }
  rebuildCtx(); A.busy = false;
  var wasNew = d.isNew; A.editingItem = null; render(); window.scrollTo(0, 0);
  toast(wasNew ? 'Item de estoque criado' : 'Alterações salvas');
}
async function deleteItem() {
  var d = A.editingItem;
  try { await A.be.deleteItem(d.id); } catch (e) { toast('Não foi possível excluir: ' + errMsg(e)); return; }
  A.items = A.items.filter(function (i) { return i.id !== d.id; }); A.moves = A.moves.filter(function (m) { return m.itemId !== d.id; });
  A.products.forEach(function (p) { if (p.materialId === d.id) p.materialId = null; p.extras = (p.extras || []).filter(function (e) { return e.itemId !== d.id; }); });
  rebuildCtx(); A.editingItem = null; render(); toast('Item excluído'); window.scrollTo(0, 0);
}
async function addMove() {
  var d = A.editingItem, mv = d.mv, q = num(mv.qty);
  if (!q) { toast('Informe a quantidade'); $('#m-qty').focus(); return; }
  var qty = mv.kind === 'compra' ? Math.abs(q) : mv.kind === 'baixa' ? -Math.abs(q) : q;
  var total = null;
  if (mv.kind === 'compra') { total = num(mv.total); if (!(total > 0)) { toast('Informe o valor total pago na compra'); $('#m-total').focus(); return; } }
  var m = { id: D.uuid(), itemId: d.id, kind: mv.kind, date: mv.date || today(), qty: qty, totalPrice: total, supplier: mv.supplier.trim(), note: mv.note.trim(), createdAt: new Date().toISOString() };
  try { await A.be.saveMove(m); } catch (e) { toast('Não foi possível registrar: ' + errMsg(e)); return; }
  A.moves.push(m); rebuildCtx();
  d.mv = { kind: mv.kind, date: today(), qty: '', total: '', supplier: mv.supplier, note: '' };
  render(); toast(mv.kind === 'compra' ? 'Compra registrada' : 'Movimentação registrada');
}

/* ---------- vendas ---------- */
function salesHTML() {
  if (!A.products.length) return '<div class="empty"><h3>Cadastre um item para registrar vendas</h3><p>Cada venda guarda o custo e as taxas do dia, então o lucro não muda se você alterar preços depois.</p><button class="btn pri" data-act="new">Cadastrar item</button></div>';
  if (!A.saleDraft || !productById(A.saleDraft.pid)) { var p0 = A.products[0]; A.saleDraft = { pid: p0.id, qty: '1', price: toStr(p0.price), channelId: p0.channelId || ST.channels[0].id, date: today() }; }
  var d = A.saleDraft, tot = salesTotals();
  var tiles = '<div class="tiles"><div class="tile"><span class="lbl">Unidades</span><b>' + nf(tot.units, 0) + '</b></div><div class="tile"><span class="lbl">Receita</span><b>' + brl(tot.rev) + '</b></div>' +
    '<div class="tile"><span class="lbl">Custo e taxas</span><b>' + brl(tot.cost + tot.fee) + '</b></div><div class="tile"><span class="lbl">Lucro líquido</span><b>' + brl(tot.profit) + '</b><span class="small muted">margem ' + pc(tot.margin) + '</span></div></div>';
  var prods = A.products.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
  var form = '<div class="panel"><h2>Registrar venda</h2><div class="sec"><div class="field"><label for="s-pid">Item</label><select id="s-pid" data-sl="pid">' + prods.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === d.pid ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div>' +
    '<div class="row"><div class="field"><label for="s-qty">Quantidade</label><input class="num" type="text" inputmode="numeric" id="s-qty" data-sl="qty" value="' + esc(d.qty) + '" autocomplete="off"></div>' +
    '<div class="field"><label for="s-price">Preço por unidade</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="s-price" data-sl="price" value="' + esc(d.price) + '" autocomplete="off"><em>R$</em></div></div>' +
    '<div class="field"><label for="s-chan">Canal</label><select id="s-chan" data-sl="channelId">' + ST.channels.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === d.channelId ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="s-date">Data</label><input type="date" id="s-date" data-sl="date" value="' + esc(d.date) + '"></div></div><div class="kvs" id="salePrev"></div>' +
    '<div class="btns"><button class="btn pri" data-act="addsale">Registrar venda</button></div></div></div>';
  var byItem = {};
  A.sales.forEach(function (s) { var k = s.productName, o = byItem[k] || (byItem[k] = { name: k, u: 0, rev: 0, profit: 0 }); o.u += s.qty; o.rev += s.qty * s.price; o.profit += s.qty * (s.price - s.costUn - s.feeUn); });
  var items = Object.keys(byItem).map(function (k) { return byItem[k]; }).sort(function (a, b) { return b.profit - a.profit; });
  var summary = items.length ? '<div class="panel"><h2>Por item</h2><div class="scroll"><table class="tbl"><tr><th>Item</th><th>Un.</th><th>Receita</th><th>Lucro</th></tr>' + items.map(function (o) { return '<tr><td>' + esc(o.name) + '</td><td class="num">' + nf(o.u, 0) + '</td><td class="num">' + brl(o.rev) + '</td><td class="num">' + brl(o.profit) + '</td></tr>'; }).join('') + '</table></div></div>' : '';
  var hist = A.sales.slice().sort(function (a, b) { return String(b.date + (b.createdAt || '')).localeCompare(String(a.date + (a.createdAt || ''))); });
  var history = '<div class="panel"><h2>Histórico</h2>' + (hist.length ? '<div class="list">' + hist.map(function (s) {
    var profit = s.qty * (s.price - s.costUn - s.feeUn), m = s.price > 0 ? (s.price - s.costUn - s.feeUn) / s.price : NaN;
    return '<div class="sale"><div><div class="t">' + esc(s.productName) + '</div><div class="m">' + fmtDate(s.date) + ' · ' + nf(s.qty, 0) + ' un × ' + brl(s.price) + ' · ' + esc(s.channelName) + '</div></div>' +
      '<div style="text-align:right"><div class="num"><b>' + brl(profit) + '</b></div><span class="pill ' + marginClass(m) + '">' + pc(m) + '</span></div><div></div><div style="text-align:right"><button class="btn sm danger" data-act="delsale" data-id="' + esc(s.id) + '" data-confirm="Confirmar">Excluir</button></div></div>';
  }).join('') + '</div>' : '<p class="muted" style="margin:0">Nenhuma venda registrada ainda. Registre acima e o lucro real aparece aqui e no catálogo.</p>') + '</div>';
  return tiles + form + summary + history;
}
function saleCalc() {
  var d = A.saleDraft, p = productById(d.pid); if (!p) return null;
  var c = costOf(p), ch = chanById(d.channelId), price = num(d.price), qty = Math.max(0, Math.floor(num(d.qty)));
  return { p: p, c: c, ch: ch, price: price, qty: qty, a: C.profitAt(price, c.total, ch) };
}
function updateSalePreview() {
  var el = $('#salePrev'); if (!el || !A.saleDraft) return;
  var k = saleCalc(); if (!k) { el.innerHTML = ''; return; }
  var warn = C.incomplete(k.p) ? '<span class="small" style="grid-column:1/-1;color:var(--warn)">Este item ainda não tem custo cadastrado. O lucro desta venda será calculado sem custo.</span>' : '';
  el.innerHTML = warn + '<span class="muted">Custo por unidade</span><b class="num">' + brl(k.c.total) + '</b><span class="muted">Taxas do canal por unidade</span><b class="num">' + brl(k.a.fee) + '</b>' +
    '<span class="muted">Lucro desta venda</span><b class="num">' + brl(k.a.profit * k.qty) + '</b><span class="muted">Margem</span><b><span class="pill ' + marginClass(k.price > 0 ? k.a.margin : NaN) + '">' + (k.price > 0 ? pc(k.a.margin) : '—') + '</span></b>';
}
async function addSale() {
  var k = saleCalc();
  if (!k || k.qty < 1) { toast('Informe a quantidade vendida'); return; }
  if (!(k.price > 0)) { toast('Informe o preço por unidade'); return; }
  var s = { id: D.uuid(), productId: k.p.id, productName: k.p.name, date: A.saleDraft.date || today(), qty: k.qty, price: k.price, channelId: k.ch.id, channelName: k.ch.name,
    costUn: +k.c.total.toFixed(4), feeUn: +k.a.fee.toFixed(4), createdAt: new Date().toISOString() };
  try { await A.be.saveSale(s); } catch (e) { toast('Não foi possível registrar a venda: ' + errMsg(e)); return; }
  A.sales.push(s); A.saleDraft.qty = '1'; render(); toast('Venda registrada');
}

/* ---------- ajustes ---------- */
function setField(id, label, key, unit, hint) {
  return '<div class="field"><label for="' + id + '">' + label + '</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="' + id + '" data-s="' + key + '" value="' + esc(toStr(ST[key])) + '" autocomplete="off"><em>' + unit + '</em></div>' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
}
function settingsHTML() {
  var chans = ST.channels.map(function (c, ci) {
    return '<div class="chan"><div class="chrow" style="grid-template-columns:minmax(0,1fr) 40px"><div class="field"><label for="cn' + ci + '">Nome do canal</label><input type="text" id="cn' + ci + '" data-ch="' + ci + ':name" value="' + esc(c.name) + '" autocomplete="off"></div>' +
      '<button class="btn danger" data-act="delchan" data-i="' + ci + '" aria-label="Remover canal"' + (ST.channels.length < 2 ? ' disabled' : '') + '>✕</button></div><div class="lbl">Faixas de preço</div>' +
      c.tiers.map(function (t, ti) {
        var k = ci + '_' + ti;
        return '<div class="tier"><div class="field"><label for="tu' + k + '">Até (R$)</label><input class="num" type="text" inputmode="decimal" id="tu' + k + '" data-tier="' + ci + ':' + ti + ':upTo" value="' + (t.upTo == null ? '' : esc(toStr(t.upTo))) + '" placeholder="sem limite" autocomplete="off"></div>' +
          '<div class="field"><label for="tp' + k + '">Comissão %</label><input class="num" type="text" inputmode="decimal" id="tp' + k + '" data-tier="' + ci + ':' + ti + ':pct" value="' + esc(toStr(t.pct)) + '" autocomplete="off"></div>' +
          '<div class="field"><label for="tf' + k + '">Taxa fixa R$</label><input class="num" type="text" inputmode="decimal" id="tf' + k + '" data-tier="' + ci + ':' + ti + ':fixed" value="' + esc(toStr(t.fixed)) + '" autocomplete="off"></div>' +
          '<button class="btn danger" data-act="deltier" data-ci="' + ci + '" data-ti="' + ti + '" aria-label="Remover faixa"' + (c.tiers.length < 2 ? ' disabled' : '') + '>✕</button></div>';
      }).join('') + '<div><button class="btn sm" data-act="addtier" data-ci="' + ci + '">Adicionar faixa</button></div>' +
      '<div class="row"><div class="field"><label for="ce' + ci + '">Adicional % sobre o preço</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="ce' + ci + '" data-ch="' + ci + ':extraPct" value="' + esc(toStr(c.extraPct)) + '" autocomplete="off"><em>%</em></div><span class="hint">Ex.: programa de frete, campanhas</span></div>' +
      '<div class="field"><label for="cf' + ci + '">Adicional fixo por item</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="cf' + ci + '" data-ch="' + ci + ':extraFixed" value="' + esc(toStr(c.extraFixed)) + '" autocomplete="off"><em>R$</em></div></div></div></div>';
  }).join('');
  var diag = A.diag ? '<div class="list">' + A.diag.map(function (r) { return '<div class="sale"><div><div class="t">' + (r.ok ? '✓ ' : '✗ ') + esc(r.name) + '</div><div class="m">' + esc(r.detail) + '</div></div><div></div></div>'; }).join('') + '</div>' : '';
  return (A.be.mode === 'demo' ? '<div class="alert warn"><b>Modo demonstração.</b> Os dados ficam só neste navegador. Para guardar no Supabase, preencha o arquivo <code>config.js</code> (veja o README).</div>' : '') +
    '<div class="panel"><div class="sec"><h3>Custos de impressão</h3><div class="row">' +
    setField('s-fb', 'Preço padrão do filamento', 'fallbackPricePerKg', 'R$/kg', 'Usado quando o item não tem filamento do Estoque') +
    setField('s-mh', 'Energia da impressora', 'machineHour', 'R$/h', 'Custo de energia por hora de impressão') +
    setField('s-wh', 'Outros desgastes', 'wearHour', 'R$/h', 'O que não está no Estoque. Zero ignora') +
    setField('s-lh', 'Mão de obra', 'laborHour', 'R$/h', 'Seu valor por hora. Zero ignora') +
    setField('s-pk', 'Embalagem padrão', 'packaging', 'R$/un', 'Usada quando o item não define') +
    setField('s-fp', 'Falhas e perdas padrão', 'failPct', '%', 'Acréscimo sobre material e máquina') + '</div></div></div>' +
    '<div class="panel"><div class="sec"><h3>Margens-alvo e arredondamento</h3><div class="row">' +
    '<div class="field"><label for="s-m0">Margem mínima</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="s-m0" data-s="margins.0" value="' + esc(toStr(ST.margins[0])) + '" autocomplete="off"><em>%</em></div><span class="hint">Abaixo disso o item aparece em vermelho</span></div>' +
    '<div class="field"><label for="s-m1">Margem ideal</label><div class="unit"><input class="num" type="text" inputmode="decimal" id="s-m1" data-s="margins.1" value="' + esc(toStr(ST.margins[1])) + '" autocomplete="off"><em>%</em></div><span class="hint">Acima disso aparece em verde</span></div></div>' +
    '<label class="check"><input type="checkbox" id="s-r90" data-s="round90"' + (ST.round90 ? ' checked' : '') + '> Terminar preços sugeridos em ,90</label>' +
    '<p class="small muted" style="margin:0">Margem é o lucro dividido pelo preço de venda, depois das taxas do canal.</p></div></div>' +
    '<div class="panel"><div class="sec"><h3>Canais de venda</h3><p class="small muted" style="margin:0">Valores iniciais de referência para out/2026: Shopee 20% + R$ 4 até R$ 79,99, depois 14% com taxa fixa de R$ 16 a R$ 26; pessoa física paga R$ 3 a mais por item (use o adicional fixo). TikTok Shop 10% + R$ 4 abaixo de R$ 50 e 6% + R$ 6 a partir de R$ 50. Confirme no painel do vendedor, porque as taxas mudam.</p>' + chans +
    '<div><button class="btn sm" data-act="addchan">Adicionar canal</button></div></div></div>' +
    '<div class="panel"><div class="sec"><h3>Anúncio</h3><div class="field"><label for="s-ht">Hashtags padrão</label><textarea id="s-ht" data-s="hashtags">' + esc(ST.hashtags) + '</textarea></div></div></div>' +
    '<div class="panel"><div class="sec"><h3>Dados e conta</h3><div class="btns"><button class="btn" data-act="export">Baixar cópia dos dados (JSON)</button><button class="btn" data-act="diag">Testar conexão</button>' + (A.be.mode === 'supabase' ? '<button class="btn" data-act="logout">Sair</button>' : '') + '</div>' + diag +
    '<p class="small muted" style="margin:0">' + (A.be.mode === 'supabase' ? 'Conectado como ' + esc(A.user.email || '') + '. Os dados ficam no Supabase; as fotos ficam no Storage.' : 'Os dados ficam só neste navegador.') + ' A cópia em JSON guarda itens, estoque, vendas e ajustes (as fotos ficam de fora).</p></div></div>';
}
var saveT;
function saveSettingsSoon() {
  clearTimeout(saveT);
  saveT = setTimeout(function () { A.be.saveSettings(ST).catch(function (e) { toast('Não foi possível salvar os ajustes: ' + errMsg(e)); }); }, 700);
}
function saveSettingsNow() { clearTimeout(saveT); return A.be.saveSettings(ST).catch(function (e) { toast('Não foi possível salvar os ajustes: ' + errMsg(e)); }); }
function applySettingInput(el) {
  var s = el.getAttribute('data-s'), ch = el.getAttribute('data-ch'), tr = el.getAttribute('data-tier');
  if (s) {
    if (s === 'round90') ST.round90 = el.checked; else if (s === 'hashtags') ST.hashtags = el.value;
    else if (s.indexOf('margins.') === 0) ST.margins[+s.split('.')[1]] = num(el.value); else ST[s] = num(el.value);
  } else if (ch) { var b = ch.split(':'); ST.channels[+b[0]][b[1]] = b[1] === 'name' ? el.value : num(el.value); }
  else if (tr) { var c = tr.split(':'); ST.channels[+c[0]].tiers[+c[1]][c[2]] = (c[2] === 'upTo' && blank(el.value)) ? null : num(el.value); }
  rebuildCtx(); saveSettingsSoon();
}
function exportBackup() {
  var data = { app: 'BF3DCALCULATOR', v: 2, exportedAt: new Date().toISOString(), settings: ST, items: A.items, moves: A.moves, products: A.products, sales: A.sales };
  var name = 'bf3dcalculator-dados-' + today() + '.json';
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('Cópia baixada');
}

/* ---------- eventos ---------- */
var armed = null;
function confirmGate(btn) {
  var label = btn.getAttribute('data-confirm'); if (!label) return true;
  if (armed && armed.el === btn) { clearTimeout(armed.t); armed = null; return true; }
  if (armed) { clearTimeout(armed.t); armed.el.classList.remove('armed'); armed.el.textContent = armed.txt; }
  var txt = btn.textContent; btn.textContent = label; btn.classList.add('armed');
  armed = { el: btn, txt: txt, t: setTimeout(function () { btn.textContent = txt; btn.classList.remove('armed'); armed = null; }, 3500) };
  return false;
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b) return;
  var act = b.getAttribute('data-act');
  if (!confirmGate(b)) return;
  var d = A.editing;
  switch (act) {
    case 'tab': go(b.getAttribute('data-tab')); break;
    case 'new': A.tab = 'catalogo'; openEditor(null); break;
    case 'open': openEditor(productById(b.getAttribute('data-id'))); break;
    case 'back':
      if (d && d.dirty && !b.__ok) { b.textContent = 'Descartar alterações?'; b.classList.add('danger', 'armed'); b.__ok = true; setTimeout(function () { b.__ok = false; b.textContent = '← Voltar'; b.classList.remove('danger', 'armed'); }, 3500); return; }
      A.editing = null; render(); window.scrollTo(0, 0); break;
    case 'save': saveProduct(); break;
    case 'dup':
      var cp = JSON.parse(JSON.stringify(d)); cp.id = null; cp.name = d.name + ' (cópia)'; cp.photos = []; cp.removed = []; cp.createdAt = null; cp.dirty = true; cp.loading = false; cp.adText = null;
      A.editing = cp; render(); toast('Cópia criada, sem fotos'); window.scrollTo(0, 0); break;
    case 'delp': deleteProduct(); break;
    case 'addphoto': $('#photoIn').click(); break;
    case 'rmphoto': var i = +b.getAttribute('data-i'); var r = d.photos.splice(i, 1)[0]; if (r && !r.isNew && r.path) d.removed.push(r.path); d.dirty = true; renderPhotos(); break;
    case 'coverphoto': var j = +b.getAttribute('data-i'); d.photos.unshift(d.photos.splice(j, 1)[0]); d.dirty = true; renderPhotos(); break;
    case 'addextra':
      var opt = consumables().filter(function (x) { return x.lifeBasis === 'peca' && x.active; })[0];
      if (opt) { d.extras.push({ itemId: opt.id, qty: '1' }); d.dirty = true; $('#extras').innerHTML = extrasHTML(); updateRes(); } break;
    case 'rmextra': d.extras.splice(+b.getAttribute('data-i'), 1); d.dirty = true; $('#extras').innerHTML = extrasHTML(); updateRes(); break;
    case 'genad': d.adText = null; updateRes(); toast('Texto atualizado'); break;
    case 'copyad':
      var ta = $('#f-ad'), txt = ta.value, done = function () { toast('Texto copiado'); };
      var fb = function () { ta.focus(); ta.select(); try { document.execCommand('copy'); done(); } catch (x) { toast('Selecione e copie o texto manualmente'); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fb); else fb();
      break;
    case 'addsale': addSale(); break;
    case 'delsale':
      var sid = b.getAttribute('data-id');
      A.be.deleteSale(sid).then(function () { A.sales = A.sales.filter(function (s) { return s.id !== sid; }); render(); toast('Venda excluída'); }, function (er) { toast('Não foi possível excluir: ' + errMsg(er)); });
      break;
    case 'newitem': A.editingItem = blankItem(b.getAttribute('data-kind')); render(); window.scrollTo(0, 0); break;
    case 'openitem': A.editingItem = itemDraftFrom(itemById(b.getAttribute('data-id'))); render(); window.scrollTo(0, 0); break;
    case 'backitem': A.editingItem = null; render(); window.scrollTo(0, 0); break;
    case 'saveitem': saveItem(); break;
    case 'delitem': deleteItem(); break;
    case 'addmove': addMove(); break;
    case 'delmove':
      var mid = b.getAttribute('data-id');
      A.be.deleteMove(mid).then(function () { A.moves = A.moves.filter(function (m) { return m.id !== mid; }); rebuildCtx(); render(); toast('Movimentação excluída'); }, function (er) { toast('Não foi possível excluir: ' + errMsg(er)); });
      break;
    case 'addchan': ST.channels.push({ id: D.uuid().slice(0, 8), name: 'Novo canal', tiers: [{ upTo: null, pct: 0, fixed: 0 }], extraPct: 0, extraFixed: 0 }); saveSettingsNow(); render(); break;
    case 'delchan': ST.channels.splice(+b.getAttribute('data-i'), 1); saveSettingsNow(); render(); break;
    case 'addtier': ST.channels[+b.getAttribute('data-ci')].tiers.push({ upTo: null, pct: 0, fixed: 0 }); saveSettingsNow(); render(); break;
    case 'deltier': ST.channels[+b.getAttribute('data-ci')].tiers.splice(+b.getAttribute('data-ti'), 1); saveSettingsNow(); render(); break;
    case 'export': exportBackup(); break;
    case 'diag': b.disabled = true; A.be.diagnose().then(function (r) { A.diag = r; render(); }, function (er) { A.diag = [{ name: 'Teste', ok: false, detail: errMsg(er) }]; render(); }); break;
    case 'logout': A.be.signOut().then(function () { A.items = []; A.moves = []; A.products = []; A.sales = []; renderLogin(); }); break;
  }
});
document.addEventListener('input', function (e) {
  var el = e.target, ds = el.dataset || {};
  if (el.id === 'q') { A.search = el.value; renderGrid(); return; }
  if (ds.f !== undefined && A.editing) {
    A.editing[ds.f] = el.value;
    if (ds.f === 'qty') { updateSim(); return; }
    A.editing.dirty = true;
    if (ds.f === 'name') { var h = $('.edhead h2'); if (h) h.textContent = el.value || (A.editing.id ? 'Item sem nome' : 'Novo item'); }
    if (['name', 'desc', 'category', 'materialId', 'price'].indexOf(ds.f) >= 0) A.editing.adText = null;
    updateRes(); return;
  }
  if (ds.xi !== undefined && A.editing) { A.editing.extras[+ds.xi][ds.xk === 'item' ? 'itemId' : 'qty'] = el.value; A.editing.dirty = true; updateRes(); return; }
  if (el.id === 'f-ad' && A.editing) { A.editing.adText = el.value; return; }
  if (ds.i !== undefined && A.editingItem) {
    A.editingItem[ds.i] = el.type === 'checkbox' ? el.checked : el.value;
    if (ds.i === 'name') { var h2 = $('.edhead h2'); if (h2) h2.textContent = el.value || 'Item'; }
    updateItemSummary(); return;
  }
  if (ds.fi !== undefined && A.editingItem) { A.editingItem.first[ds.fi] = el.value; return; }
  if (ds.mv !== undefined && A.editingItem) { A.editingItem.mv[ds.mv] = el.value; updateMovePreview(); return; }
  if (ds.sl !== undefined && A.tab === 'vendas' && !A.editing) { A.saleDraft[ds.sl] = el.value; updateSalePreview(); return; }
  if (!A.editing && !A.editingItem && A.tab === 'ajustes' && (ds.s !== undefined || ds.ch !== undefined || ds.tier !== undefined)) applySettingInput(el);
});
document.addEventListener('change', function (e) {
  var el = e.target, ds = el.dataset || {};
  if (el.id === 'sort') { A.sort = el.value; renderGrid(); return; }
  if (ds.sl === 'pid' && A.tab === 'vendas') {
    var p = productById(el.value); A.saleDraft.pid = el.value;
    if (p) { A.saleDraft.price = toStr(p.price); A.saleDraft.channelId = p.channelId || ST.channels[0].id; $('#s-price').value = A.saleDraft.price; $('#s-chan').value = A.saleDraft.channelId; }
    updateSalePreview(); return;
  }
  if (ds.mv === 'kind' && A.editingItem) { A.editingItem.mv.kind = el.value; render(); return; }
  if (ds.i === 'priceMode' && A.editingItem) { A.editingItem.priceMode = el.value; updateItemSummary(); return; }
  if (!A.editing && !A.editingItem && A.tab === 'ajustes' && el.type === 'checkbox') applySettingInput(el);
  if (!A.editing && !A.editingItem && A.tab === 'ajustes' && ds.tier !== undefined) {
    var moved = false;
    ST.channels.forEach(function (c) { var srt = C.sortTiers(c.tiers); if (srt.some(function (t, i) { return t !== c.tiers[i]; })) { c.tiers = srt; moved = true; } });
    if (moved) { saveSettingsNow(); render(); }
  }
});
document.addEventListener('submit', function (e) { if (e.target.id === 'loginForm') { e.preventDefault(); doLogin(); } });
$('#photoIn').addEventListener('change', function (e) { var f = e.target.files; if (f && f.length) addPhotos(f); e.target.value = ''; });

/* ---------- início ---------- */
async function bootData() {
  var data = await A.be.loadAll();
  var fresh = !data.settings;
  ST = C.normalizeSettings(data.settings);
  A.items = data.items; A.moves = data.moves; A.products = data.products; A.sales = data.sales;
  rebuildCtx();
  A.ready = true; render();
  ensureCoverThumbs().then(function () { if (A.ready && !A.editing && !A.editingItem && A.tab === 'catalogo') renderGrid(); });
  if (fresh) A.be.saveSettings(ST).catch(function () {});
}
(async function start() {
  var cfgOk = !!(CFG.url && CFG.key);
  if (cfgOk && !window.supabase) {
    $('#view').innerHTML = '<div class="alert bad">Não consegui carregar a biblioteca do Supabase. Verifique a conexão com a internet e recarregue a página.</div>'; return;
  }
  A.be = cfgOk ? D.makeSupabase(CFG) : D.makeDemo();
  try {
    A.user = await A.be.init();
    A.be.onSignedOut(function () { A.items = []; A.moves = []; A.products = []; A.sales = []; renderLogin(); });
    if (!A.user) { renderLogin(); return; }
    await bootData();
  } catch (e) {
    $('#view').innerHTML = '<div class="alert bad">Não foi possível conectar: ' + esc(errMsg(e)) + '. Confira a URL e a chave em config.js.</div>';
  }
})();
})();
