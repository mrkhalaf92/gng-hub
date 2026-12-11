(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  var COLS = ['todo', 'progress', 'review', 'done'];
  var S = { view: 'papan', dept: '', owner: '', pri: '', q: '', mine: false, rows: [], subs: {} };
  var viewEl = null;

  async function load() {
    var r = await Promise.all([
      G.q(G.sb.from('tugasan').select('*').order('tarikh_akhir', { ascending: true, nullsFirst: false })),
      G.q(G.sb.from('tugasan_subtugas').select('tugasan_id,siap'))
    ]);
    S.rows = r[0];
    S.subs = {};
    r[1].forEach(function (s) {
      var o = S.subs[s.tugasan_id] || (S.subs[s.tugasan_id] = { n: 0, done: 0 });
      o.n++; if (s.siap) o.done++;
    });
  }

  function filtered() {
    var q = S.q.trim().toLowerCase();
    return S.rows.filter(function (t) {
      if (S.dept && t.dept !== S.dept) return false;
      if (S.owner && t.pemilik !== S.owner) return false;
      if (S.mine && t.pemilik !== G.uid) return false;
      if (S.pri && t.keutamaan !== S.pri) return false;
      if (q && (t.tajuk + ' ' + (t.huraian || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function nextDue(t) {
    var today = G.todayISO();
    var step = { harian: function (d) { return G.addDays(d, 1); }, mingguan: function (d) { return G.addDays(d, 7); }, bulanan: function (d) { return G.addMonths(d, 1); } }[t.berulang];
    var d = step(t.tarikh_akhir || today);
    var guard = 0;
    while (d < today && guard++ < 400) d = step(d);
    return d;
  }

  async function setStatus(t, status) {
    if (t.status === status) return;
    var patch = { status: status, selesai_pada: status === 'done' ? new Date().toISOString() : null };
    await G.q(G.sb.from('tugasan').update(patch).eq('id', t.id));
    if (status === 'done' && t.berulang) {
      var copy = await G.q(G.sb.from('tugasan').insert({
        tajuk: t.tajuk, huraian: t.huraian, dept: t.dept, pemilik: t.pemilik, keutamaan: t.keutamaan,
        status: 'todo', berulang: t.berulang, tarikh_akhir: nextDue(t)
      }).select().single());
      var subs = await G.q(G.sb.from('tugasan_subtugas').select('tajuk,susunan').eq('tugasan_id', t.id));
      if (subs.length) await G.q(G.sb.from('tugasan_subtugas').insert(subs.map(function (s) { return { tugasan_id: copy.id, tajuk: s.tajuk, susunan: s.susunan, siap: false }; })));
      G.toast('Tugasan berulang: yang seterusnya dibuat untuk ' + G.fmtDate(copy.tarikh_akhir));
    }
  }

  function card(t) {
    var today = G.todayISO();
    var late = t.tarikh_akhir && t.tarikh_akhir < today && t.status !== 'done';
    var sb = S.subs[t.id];
    var el = h('article', { class: 'tcard pri-' + t.keutamaan, draggable: 'true', tabindex: '0', role: 'button', 'aria-label': 'Buka tugasan ' + t.tajuk },
      h('div', { class: 'tcard-t', text: t.tajuk }),
      h('div', { class: 'tcard-m' }, G.deptChip(t.dept),
        t.keutamaan === 'tinggi' || t.keutamaan === 'segera' ? h('span', { class: 'chip pri-' + t.keutamaan, text: G.PRI[t.keutamaan] }) : null,
        t.berulang ? h('span', { class: 'chip', text: 'Ulang ' + t.berulang }) : null),
      h('div', { class: 'tcard-f' },
        t.tarikh_akhir ? h('span', { class: 'due' + (late ? ' late' : ''), text: G.fmtDate(t.tarikh_akhir) }) : h('span', { class: 'muted', text: 'Tiada tarikh' }),
        sb ? h('span', { class: 'muted', text: sb.done + '/' + sb.n }) : null,
        t.pemilik ? h('span', { class: 'avatar sm', title: G.nameOf(t.pemilik), text: G.initials(G.nameOf(t.pemilik)) }) : null));
    el.addEventListener('click', function () { openTask(t); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') openTask(t); });
    el.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('drag'); });
    el.addEventListener('dragend', function () { el.classList.remove('drag'); });
    return el;
  }

  function board(rows) {
    var cutoff = G.addDays(G.todayISO(), -14);
    return h('div', { class: 'board' }, COLS.map(function (st) {
      var items = rows.filter(function (t) { return t.status === st; });
      if (st === 'done') items = items.filter(function (t) { return !t.selesai_pada || G.dateOf(t.selesai_pada) >= cutoff; });
      var col = h('section', { class: 'col col-' + st, 'aria-label': G.STATUS_T[st] },
        h('header', null, h('h3', { text: G.STATUS_T[st] }), h('span', { class: 'count', text: String(items.length) })),
        h('div', { class: 'col-body' }, items.length ? items.map(card) : h('p', { class: 'muted empty', text: st === 'done' ? 'Tiada yang siap dalam 14 hari lepas.' : 'Kosong' })));
      col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', function () { col.classList.remove('over'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault(); col.classList.remove('over');
        var id = e.dataTransfer.getData('text/plain');
        var t = S.rows.filter(function (x) { return x.id === id; })[0];
        if (t) setStatus(t, st).then(refresh).catch(G.fail);
      });
      return col;
    }));
  }

  function listView(rows) {
    var sorted = rows.slice().sort(function (a, b) { return (a.tarikh_akhir || '9999').localeCompare(b.tarikh_akhir || '9999'); });
    var today = G.todayISO();
    return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Tugasan', 'Jabatan', 'Pemilik', 'Keutamaan', 'Status', 'Tarikh akhir'].map(function (c) { return h('th', { text: c }); }))),
      h('tbody', null, sorted.length ? sorted.map(function (t) {
        var late = t.tarikh_akhir && t.tarikh_akhir < today && t.status !== 'done';
        var tr = h('tr', { class: 'click', tabindex: '0' },
          h('td', { text: t.tajuk }), h('td', null, G.deptChip(t.dept)), h('td', { text: G.nameOf(t.pemilik) }),
          h('td', null, h('span', { class: 'chip pri-' + t.keutamaan, text: G.PRI[t.keutamaan] })),
          h('td', { text: G.STATUS_T[t.status] }),
          h('td', null, h('span', { class: 'due' + (late ? ' late' : ''), text: G.fmtDate(t.tarikh_akhir) })));
        tr.addEventListener('click', function () { openTask(t); });
        tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openTask(t); });
        return tr;
      }) : h('tr', null, h('td', { colspan: '6', class: 'muted', text: 'Tiada tugasan sepadan dengan tapisan.' })))));
  }

  function draw() {
    var rows = filtered();
    var depts = G.depts.filter(function (d) { return G.inDept(d.code); });
    var owners = [{ v: '', t: 'Semua pemilik' }].concat(G.profiles.filter(function (p) { return p.active; }).map(function (p) { return { v: p.id, t: p.full_name || p.email }; }));
    var search = h('input', { type: 'search', placeholder: 'Cari tugasan', value: S.q, 'aria-label': 'Cari tugasan' });
    search.addEventListener('input', G.debounce(function () { S.q = search.value; drawBody(); }, 200));
    function sel(opts, key) {
      var s = G.select(opts, S[key], { 'aria-label': 'Tapis' });
      s.addEventListener('change', function () { S[key] = s.value; drawBody(); });
      return s;
    }
    var mineBox = h('input', { type: 'checkbox', checked: S.mine, id: 'mineBox' });
    mineBox.addEventListener('change', function () { S.mine = mineBox.checked; drawBody(); });
    var vt = h('div', { class: 'seg' }, ['papan', 'senarai'].map(function (v) {
      return h('button', { type: 'button', class: S.view === v ? 'on' : '', text: v === 'papan' ? 'Papan' : 'Senarai', onclick: function () { S.view = v; draw(); } });
    }));
    G.clear(viewEl);
    viewEl.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', { text: 'Tugasan' }), h('p', { class: 'muted', text: 'Tugasan harian, mingguan dan bulanan setiap jabatan.' })),
        h('div', { class: 'row' }, vt, h('button', { class: 'btn gold', type: 'button', text: 'Tugasan baharu', onclick: function () { openTask(null); } }))),
      h('div', { class: 'filters' }, search,
        sel([{ v: '', t: 'Semua jabatan' }].concat(depts.map(function (d) { return { v: d.code, t: d.nama }; })), 'dept'),
        sel(owners, 'owner'),
        sel([{ v: '', t: 'Semua keutamaan' }].concat(Object.keys(G.PRI).map(function (k) { return { v: k, t: G.PRI[k] }; })), 'pri'),
        h('label', { class: 'check', for: 'mineBox' }, mineBox, ' Saya sahaja')),
      h('div', { id: 'tbody' })));
    drawBody();
  }
  function drawBody() {
    var b = document.getElementById('tbody');
    if (!b) return;
    G.clear(b);
    var rows = filtered();
    b.append(S.view === 'papan' ? board(rows) : listView(rows));
  }
  async function refresh() { await load(); draw(); }

  // ---------- Drawer tugasan ----------
  function openTask(t) {
    var isNew = !t;
    var d = G.drawer(isNew ? 'Tugasan baharu' : 'Tugasan', { wide: true, onClose: function () {} });
    var myDepts = G.depts.filter(function (x) { return G.inDept(x.code); });
    var tajuk = h('input', { type: 'text', required: true, maxlength: '200', value: t ? t.tajuk : '' });
    var huraian = h('textarea', { rows: '4', maxlength: '4000', text: t ? (t.huraian || '') : '' });
    var dept = G.select(myDepts.map(function (x) { return { v: x.code, t: x.nama }; }), t ? t.dept : (S.dept || myDepts[0].code));
    if (t && !G.inDept(t.dept)) dept.disabled = true;
    var owner = h('select');
    function fillOwners() {
      G.clear(owner);
      owner.append(h('option', { value: '', text: 'Belum ditetapkan' }));
      G.membersOf(dept.value).forEach(function (p) { owner.append(h('option', { value: p.id, text: p.full_name || p.email })); });
      owner.value = (t && t.pemilik && Array.prototype.some.call(owner.options, function (o) { return o.value === t.pemilik; })) ? t.pemilik : (isNew ? G.uid : '');
      if (isNew && !Array.prototype.some.call(owner.options, function (o) { return o.value === G.uid; })) owner.value = '';
    }
    dept.addEventListener('change', function () { t = t && Object.assign({}, t, { pemilik: null }); fillOwners(); });
    fillOwners();
    var pri = G.select(Object.keys(G.PRI).map(function (k) { return { v: k, t: G.PRI[k] }; }), t ? t.keutamaan : 'biasa');
    var status = G.select(COLS.map(function (k) { return { v: k, t: G.STATUS_T[k] }; }), t ? t.status : 'todo');
    var due = h('input', { type: 'date', value: t && t.tarikh_akhir ? t.tarikh_akhir : '' });
    var rep = G.select([{ v: '', t: 'Tidak berulang' }, { v: 'harian', t: 'Setiap hari' }, { v: 'mingguan', t: 'Setiap minggu' }, { v: 'bulanan', t: 'Setiap bulan' }], t ? (t.berulang || '') : '');
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var save = h('button', { class: 'btn gold', type: 'submit', text: isNew ? 'Cipta tugasan' : 'Simpan' });
    var form = h('form', { class: 'stack' },
      G.field('Tajuk', tajuk), G.field('Huraian', huraian),
      h('div', { class: 'grid2' }, G.field('Jabatan', dept), G.field('Pemilik', owner)),
      h('div', { class: 'grid3' }, G.field('Keutamaan', pri), G.field('Status', status), G.field('Tarikh akhir', due)),
      G.field('Ulangan', rep, 'Bila ditanda siap, tugasan seterusnya dicipta automatik.'),
      msg, h('div', { class: 'row' }, save,
        !isNew && (G.isManager() || t.created_by === G.uid)
          ? h('button', { class: 'btn danger', type: 'button', text: 'Padam', onclick: function (e) {
              if (!G.confirm('Padam tugasan ini beserta subtugas dan komen? Tindakan ini tidak boleh dibatalkan.')) return;
              G.busy(e.target, async function () { await G.q(G.sb.from('tugasan').delete().eq('id', t.id)); d.close(); G.toast('Tugasan dipadam'); await refresh(); });
            } }) : null));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(save, async function () {
        if (!tajuk.value.trim()) { msg.className = 'form-msg err'; msg.textContent = 'Tajuk diperlukan.'; return; }
        var payload = { tajuk: tajuk.value.trim(), huraian: huraian.value.trim() || null, dept: dept.value, pemilik: owner.value || null,
          keutamaan: pri.value, tarikh_akhir: due.value || null, berulang: rep.value || null };
        if (isNew) {
          payload.status = status.value;
          if (payload.status === 'done') payload.selesai_pada = new Date().toISOString();
          await G.q(G.sb.from('tugasan').insert(payload));
          G.toast('Tugasan dicipta'); d.close();
        } else {
          await G.q(G.sb.from('tugasan').update(payload).eq('id', t.id));
          var fresh = Object.assign({}, t, payload);
          await setStatus(fresh, status.value);
          G.toast('Disimpan'); d.close();
        }
        await refresh();
      });
    });
    d.body.append(form);
    if (!isNew) { var extra = h('div', { class: 'stack' }); d.body.append(extra); loadExtras(t, extra); }
    tajuk.focus();
  }

  async function loadExtras(t, box) {
    var r = await Promise.all([
      G.q(G.sb.from('tugasan_subtugas').select('*').eq('tugasan_id', t.id).order('susunan').order('created_at')),
      G.q(G.sb.from('tugasan_komen').select('*').eq('tugasan_id', t.id).order('created_at'))
    ]);
    var subs = r[0], komen = r[1];
    function drawExtras() {
      G.clear(box);
      var list = h('ul', { class: 'checks' }, subs.map(function (s) {
        var cb = h('input', { type: 'checkbox', checked: s.siap, 'aria-label': s.tajuk });
        cb.addEventListener('change', function () {
          G.q(G.sb.from('tugasan_subtugas').update({ siap: cb.checked }).eq('id', s.id)).then(function () { s.siap = cb.checked; updateCount(); }).catch(function (e) { cb.checked = !cb.checked; G.fail(e); });
        });
        return h('li', null, h('label', null, cb, ' ', h('span', { text: s.tajuk })),
          h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Buang subtugas', text: '×', onclick: function () {
            G.q(G.sb.from('tugasan_subtugas').delete().eq('id', s.id)).then(function () { subs = subs.filter(function (x) { return x.id !== s.id; }); drawExtras(); updateCount(); }).catch(G.fail);
          } }));
      }));
      var ns = h('input', { type: 'text', placeholder: 'Tambah subtugas', maxlength: '200', 'aria-label': 'Subtugas baharu' });
      var nsf = h('form', { class: 'inline' }, ns, h('button', { class: 'btn sm', type: 'submit', text: 'Tambah' }));
      nsf.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!ns.value.trim()) return;
        G.q(G.sb.from('tugasan_subtugas').insert({ tugasan_id: t.id, tajuk: ns.value.trim(), susunan: subs.length }).select().single())
          .then(function (row) { subs.push(row); drawExtras(); updateCount(); }).catch(G.fail);
      });
      var cl = h('ul', { class: 'comments' }, komen.length ? komen.map(function (k) {
        return h('li', null, h('div', { class: 'cmeta' }, h('strong', { text: G.nameOf(k.penulis) || 'Pengguna' }), h('span', { class: 'muted', text: ' ' + G.fmtDT(k.created_at) })), h('p', { text: k.isi }));
      }) : h('li', { class: 'muted', text: 'Belum ada komen.' }));
      var nk = h('textarea', { rows: '2', maxlength: '2000', placeholder: 'Tulis komen', 'aria-label': 'Komen baharu' });
      var nkf = h('form', { class: 'stack' }, nk, h('div', null, h('button', { class: 'btn sm', type: 'submit', text: 'Hantar komen' })));
      nkf.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!nk.value.trim()) return;
        G.q(G.sb.from('tugasan_komen').insert({ tugasan_id: t.id, isi: nk.value.trim() }).select().single())
          .then(function (row) { komen.push(row); drawExtras(); }).catch(G.fail);
      });
      box.append(h('hr'), h('h3', { text: 'Subtugas' }), list, nsf, h('hr'), h('h3', { text: 'Komen' }), cl, nkf);
    }
    function updateCount() {
      S.subs[t.id] = { n: subs.length, done: subs.filter(function (s) { return s.siap; }).length };
      if (!subs.length) delete S.subs[t.id];
      drawBody();
    }
    drawExtras();
  }

  G.openTaskById = async function (id) {
    var t = S.rows.filter(function (x) { return x.id === id; })[0];
    if (!t) { try { t = await G.q(G.sb.from('tugasan').select('*').eq('id', id).maybeSingle()); } catch (e) { return G.fail(e); } }
    if (t) openTask(t);
  };

  G.pages.tugasan = {
    render: async function (view, alive) {
      viewEl = view;
      await load();
      if (!alive()) return;
      draw();
    }
  };
})();
