/* BF3DCALCULATOR · camada de dados.
   Dois armazenamentos com a mesma interface:
   - supabase: banco PostgreSQL + login + fotos no Storage (uso normal)
   - demo: guarda só no navegador, para testar sem configurar nada */
(function (root) {
  'use strict';

  function uuid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16);
    });
  }
  var nz = function (v) { return v == null ? null : Number(v); };

  /* ---------- mapeamento banco <-> app ---------- */
  var M = {
    item: {
      from: function (r) {
        return { id: r.id, kind: r.kind, name: r.name, category: r.category || '', brand: r.brand || '', color: r.color || '',
          unit: r.unit, priceMode: r.price_mode, manualPrice: nz(r.manual_price), lifeAmount: nz(r.life_amount),
          lifeBasis: r.life_basis || null, minStock: nz(r.min_stock), active: r.active !== false, notes: r.notes || '' };
      },
      to: function (i) {
        return { id: i.id, kind: i.kind, name: i.name, category: i.category || null, brand: i.brand || null, color: i.color || null,
          unit: i.unit, price_mode: i.priceMode, manual_price: i.manualPrice, life_amount: i.lifeAmount,
          life_basis: i.lifeBasis || null, min_stock: i.minStock, active: i.active !== false, notes: i.notes || null };
      }
    },
    move: {
      from: function (r) {
        return { id: r.id, itemId: r.item_id, kind: r.kind, date: r.moved_on, qty: Number(r.qty), totalPrice: nz(r.total_price),
          supplier: r.supplier || '', note: r.note || '', createdAt: r.created_at };
      },
      to: function (m) {
        return { id: m.id, item_id: m.itemId, kind: m.kind, moved_on: m.date, qty: m.qty, total_price: m.totalPrice,
          supplier: m.supplier || null, note: m.note || null };
      }
    },
    product: {
      from: function (r) {
        return { id: r.id, name: r.name, category: r.category || '', desc: r.description || '', notes: r.notes || '',
          materialId: r.material_id || null, weightG: Number(r.weight_g), timeH: Number(r.time_h), timeM: Number(r.time_m),
          perPlate: r.per_plate, components: Number(r.components), packaging: nz(r.packaging), laborMin: Number(r.labor_min),
          failPct: nz(r.fail_pct), price: nz(r.price), channelId: r.channel_id || null, extras: Array.isArray(r.extras) ? r.extras : [],
          photos: Array.isArray(r.photo_paths) ? r.photo_paths : [], createdAt: r.created_at, updatedAt: r.updated_at };
      },
      to: function (p) {
        return { id: p.id, name: p.name, category: p.category || null, description: p.desc || null, notes: p.notes || null,
          material_id: p.materialId || null, weight_g: p.weightG, time_h: p.timeH, time_m: p.timeM, per_plate: p.perPlate,
          components: p.components, packaging: p.packaging, labor_min: p.laborMin, fail_pct: p.failPct, price: p.price,
          channel_id: p.channelId || null, extras: p.extras || [], photo_paths: p.photos || [] };
      }
    },
    sale: {
      from: function (r) {
        return { id: r.id, productId: r.product_id || null, productName: r.product_name, date: r.sold_on, qty: r.qty, price: Number(r.price),
          channelId: r.channel_id || null, channelName: r.channel_name || '', costUn: Number(r.cost_unit), feeUn: Number(r.fee_unit),
          createdAt: r.created_at };
      },
      to: function (s) {
        return { id: s.id, product_id: s.productId || null, product_name: s.productName, sold_on: s.date, qty: s.qty, price: s.price,
          channel_id: s.channelId || null, channel_name: s.channelName || null, cost_unit: s.costUn, fee_unit: s.feeUn };
      }
    }
  };

  /* ====================== Supabase ====================== */
  function makeSupabase(cfg) {
    var sb = null, userId = null, userEmail = '';

    function must(r) { if (r.error) throw r.error; return r; }
    async function fetchAll(table, order) {
      var out = [], from = 0, step = 1000;
      for (;;) {
        var q = sb.from(table).select('*');
        if (order) q = q.order(order, { ascending: true });
        var r = must(await q.range(from, from + step - 1));
        out = out.concat(r.data);
        if (r.data.length < step) break;
        from += step;
      }
      return out;
    }

    return {
      mode: 'supabase',
      label: 'Supabase',
      async init() {
        sb = root.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
        var s = must(await sb.auth.getSession()).data.session;
        if (s) { userId = s.user.id; userEmail = s.user.email || ''; return { id: userId, email: userEmail }; }
        return null;
      },
      onSignedOut(cb) { sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') cb(); }); },
      async signIn(email, password) {
        var r = await sb.auth.signInWithPassword({ email: email, password: password });
        if (r.error) throw r.error;
        userId = r.data.user.id; userEmail = r.data.user.email || email;
        return { id: userId, email: userEmail };
      },
      async signOut() { await sb.auth.signOut(); userId = null; },
      async loadAll() {
        var st = must(await sb.from('settings').select('data').maybeSingle());
        var res = await Promise.all([
          fetchAll('inventory_items', 'created_at'), fetchAll('stock_moves', 'moved_on'),
          fetchAll('products', 'created_at'), fetchAll('sales', 'sold_on')
        ]);
        return {
          settings: st.data ? st.data.data : null,
          items: res[0].map(M.item.from), moves: res[1].map(M.move.from),
          products: res[2].map(M.product.from), sales: res[3].map(M.sale.from)
        };
      },
      async saveSettings(obj) { must(await sb.from('settings').upsert({ user_id: userId, data: obj }, { onConflict: 'user_id' })); },
      async saveItem(i) { must(await sb.from('inventory_items').upsert(M.item.to(i), { onConflict: 'id' })); },
      async deleteItem(id) { must(await sb.from('inventory_items').delete().eq('id', id)); },
      async saveMove(m) { must(await sb.from('stock_moves').upsert(M.move.to(m), { onConflict: 'id' })); },
      async deleteMove(id) { must(await sb.from('stock_moves').delete().eq('id', id)); },
      async saveProduct(p) { must(await sb.from('products').upsert(M.product.to(p), { onConflict: 'id' })); },
      async deleteProduct(id) { must(await sb.from('products').delete().eq('id', id)); },
      async saveSale(s) { must(await sb.from('sales').upsert(M.sale.to(s), { onConflict: 'id' })); },
      async deleteSale(id) { must(await sb.from('sales').delete().eq('id', id)); },

      photoPath(productId, photoId) { return userId + '/' + productId + '/' + photoId + '.jpg'; },
      async uploadPhoto(path, blob) {
        must(await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' }));
      },
      async photoUrls(paths) {
        var out = {};
        if (!paths.length) return out;
        var r = must(await sb.storage.from('photos').createSignedUrls(paths, 3600));
        r.data.forEach(function (x) { if (x.signedUrl) out[x.path] = x.signedUrl; });
        return out;
      },
      async removePhotos(paths) { if (paths.length) must(await sb.storage.from('photos').remove(paths)); },

      async diagnose() {
        var out = [];
        var add = function (name, ok, detail) { out.push({ name: name, ok: ok, detail: detail || '' }); };
        try { var u = must(await sb.auth.getUser()); add('Login', true, u.data.user.email); } catch (e) { add('Login', false, e.message); }
        var tables = ['settings', 'inventory_items', 'stock_moves', 'products', 'sales'];
        for (var i = 0; i < tables.length; i++) {
          try { var r = must(await sb.from(tables[i]).select('*', { count: 'exact', head: true })); add('Tabela ' + tables[i], true, r.count + ' linhas'); }
          catch (e) { add('Tabela ' + tables[i], false, e.message + ' (rodou o schema.sql?)'); }
        }
        try { must(await sb.storage.from('photos').list(userId, { limit: 1 })); add('Fotos (bucket photos)', true, 'acessível'); }
        catch (e) { add('Fotos (bucket photos)', false, e.message + ' (rodou o schema.sql?)'); }
        return out;
      }
    };
  }

  /* ====================== Demonstração (só neste navegador) ====================== */
  function makeDemo() {
    var KEY = 'bf3d.demo.v2', PKEY = 'bf3d.demo.photos.v2';
    var db = { settings: null, items: [], moves: [], products: [], sales: [] }, photos = {};
    function load() {
      try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) db = d; } catch (e) {}
      try { photos = JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { photos = {}; }
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
    function savePhotos() { try { localStorage.setItem(PKEY, JSON.stringify(photos)); } catch (e) { throw new Error('Sem espaço no navegador para mais fotos no modo demonstração'); } }
    function upsert(list, o) {
      var i = list.findIndex(function (x) { return x.id === o.id; });
      var now = new Date().toISOString();
      if (i >= 0) list[i] = Object.assign({}, list[i], o, { updatedAt: now }); else list.push(Object.assign({ createdAt: now, updatedAt: now }, o));
    }
    function del(list, id) { var i = list.findIndex(function (x) { return x.id === id; }); if (i >= 0) list.splice(i, 1); }
    function blobToDataUrl(b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(b); }); }

    return {
      mode: 'demo',
      label: 'Demonstração',
      async init() { load(); return { id: 'demo', email: 'modo demonstração' }; },
      onSignedOut() {},
      async signIn() { return { id: 'demo', email: 'modo demonstração' }; },
      async signOut() {},
      async loadAll() { return JSON.parse(JSON.stringify(db)); },
      async saveSettings(o) { db.settings = o; save(); },
      async saveItem(i) { upsert(db.items, i); save(); },
      async deleteItem(id) {
        del(db.items, id); db.moves = db.moves.filter(function (m) { return m.itemId !== id; });
        db.products.forEach(function (p) { if (p.materialId === id) p.materialId = null; });
        save();
      },
      async saveMove(m) { upsert(db.moves, m); save(); },
      async deleteMove(id) { del(db.moves, id); save(); },
      async saveProduct(p) { upsert(db.products, p); save(); },
      async deleteProduct(id) { del(db.products, id); db.sales.forEach(function (s) { if (s.productId === id) s.productId = null; }); save(); },
      async saveSale(s) { upsert(db.sales, s); save(); },
      async deleteSale(id) { del(db.sales, id); save(); },
      photoPath(productId, photoId) { return 'demo/' + productId + '/' + photoId + '.jpg'; },
      async uploadPhoto(path, blob) { photos[path] = await blobToDataUrl(blob); savePhotos(); },
      async photoUrls(paths) { var o = {}; paths.forEach(function (p) { if (photos[p]) o[p] = photos[p]; }); return o; },
      async removePhotos(paths) { paths.forEach(function (p) { delete photos[p]; }); try { savePhotos(); } catch (e) {} },
      async diagnose() { return [{ name: 'Modo demonstração', ok: true, detail: 'dados só neste navegador; configure config.js para usar o Supabase' }]; }
    };
  }

  root.BF3D_DATA = { uuid: uuid, makeSupabase: makeSupabase, makeDemo: makeDemo };
})(window);
