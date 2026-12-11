(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  var STATUS = ['Belum hubungi', 'Tunggu balasan', 'Follow-up', 'Kena call', 'Positif', 'Confirm', 'Selesai', 'KIV', 'Ditolak', 'Nombor invalid'];
  var ACTIVE = ['Belum hubungi', 'Tunggu balasan', 'Follow-up', 'Kena call', 'Positif'];
  var SORTS = { kemas: 'Kemas kini terbaru', followup: 'Follow-up terdekat', nama: 'Nama A-Z' };
  var PAGE = 50;
  var S = { rows: [], q: '', status: '', owner: '', kawasan: '', overdue: false, dibuang: false, sort: 'kemas', shown: PAGE };
  var viewEl = null;

  function cls(st) { return 'st st-' + String(st).toLowerCase().replace(/\s+/g, '-'); }
  function statusChip(st) { return h('span', { class: cls(st), text: st }); }
  function esc(s) { return String(s || '').toLowerCase(); }
  function myFirst() { return (G.me.full_name || '').split(' ')[0] || null; }

  async function load() {
    S.rows = await G.q(G.sb.from('suloh_surau').select('*').order('kemas_kini_terakhir', { ascending: false, nullsFirst: false }));
  }

  function filtered() {
    var today = G.todayISO();
    var q = esc(S.q.trim());
    var rows = S.rows.filter(function (r) {
      if (!S.dibuang && r.dibuang_pada) return false;
      if (S.dibuang && !r.dibuang_pada) return false;
      if (S.status && r.status !== S.status) return false;
      if (S.owner && (r.pemilik || '') !== S.owner) return false;
      if (S.kawasan && (r.kawasan || '') !== S.kawasan) return false;
      if (S.overdue && !(r.follow_up && r.follow_up <= today && ACTIVE.indexOf(r.status) >= 0)) return false;
      if (q && (esc(r.nama) + ' ' + esc(r.kawasan) + ' ' + esc(r.pic) + ' ' + esc(r.no_tel) + ' ' + esc(r.catatan)).indexOf(q) < 0) return false;
      return true;
    });
    rows.sort(function (a, b) {
      if (S.sort === 'nama') return esc(a.nama).localeCompare(esc(b.nama));
      if (S.sort === 'followup') return (a.follow_up || '9999').localeCompare(b.follow_up || '9999');
      return (b.kemas_kini_terakhir || '').localeCompare(a.kemas_kini_terakhir || '');
    });
    return rows;
  }

  function counts() {
    var c = {};
    S.rows.forEach(function (r) { if (!r.dibuang_pada) c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }

  function draw() {
    var c = counts();
    var total = S.rows.filter(function (r) { return !r.dibuang_pada; }).length;
    var owners = {}, areas = {};
    S.rows.forEach(function (r) { if (r.pemilik) owners[r.pemilik] = 1; if (r.kawasan) areas[r.kawasan] = 1; });
    var today = G.todayISO();
    var overdueN = S.rows.filter(function (r) { return !r.dibuang_pada && r.follow_up && r.follow_up <= today && ACTIVE.indexOf(r.status) >= 0; }).length;

    var pills = h('div', { class: 'pills' },
      h('button', { type: 'button', class: 'pill' + (!S.status ? ' on' : ''), onclick: function () { S.status = ''; S.shown = PAGE; draw(); } }, 'Semua ', h('b', { text: String(total) })),
      STATUS.map(function (st) {
        return h('button', { type: 'button', class: 'pill ' + cls(st) + (S.status === st ? ' on' : ''), onclick: function () { S.status = S.status === st ? '' : st; S.shown = PAGE; draw(); } }, st + ' ', h('b', { text: String(c[st] || 0) }));
      }));

    var search = h('input', { type: 'search', placeholder: 'Cari nama, kawasan, PIC, no telefon', value: S.q, 'aria-label': 'Cari' });
    search.addEventListener('input', G.debounce(function () { S.q = search.value; S.shown = PAGE; drawList(); }, 200));
    function sel(opts, key) {
      var s = G.select(opts, S[key], { 'aria-label': 'Tapis' });
      s.addEventListener('change', function () { S[key] = s.value; S.shown = PAGE; drawList(); });
      return s;
    }
    var od = h('input', { type: 'checkbox', checked: S.overdue, id: 'odBox' });
    od.addEventListener('change', function () { S.overdue = od.checked; S.shown = PAGE; drawList(); });
    var db = h('input', { type: 'checkbox', checked: S.dibuang, id: 'dbBox' });
    db.addEventListener('change', function () { S.dibuang = db.checked; S.shown = PAGE; drawList(); });

    G.clear(viewEl);
    viewEl.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', { text: 'CRM SuLoh' }), h('p', { class: 'muted', text: 'Senarai masjid dan surau, status approach dan sejarah follow-up.' })),
        h('div', { class: 'row' }, h('button', { class: 'btn gold', type: 'button', text: 'Surau baharu', onclick: openNew }))),
      pills,
      h('div', { class: 'filters' }, search,
        sel([{ v: '', t: 'Semua pemilik' }].concat(Object.keys(owners).sort().map(function (o) { return { v: o, t: o }; })), 'owner'),
        sel([{ v: '', t: 'Semua kawasan' }].concat(Object.keys(areas).sort().map(function (o) { return { v: o, t: o }; })), 'kawasan'),
        sel(Object.keys(SORTS).map(function (k) { return { v: k, t: SORTS[k] }; }), 'sort'),
        h('label', { class: 'check', for: 'odBox' }, od, ' Follow-up tertunggak (' + overdueN + ')'),
        h('label', { class: 'check', for: 'dbBox' }, db, ' Tunjuk yang dibuang')),
      h('div', { id: 'slist' })));
    drawList();
  }

  function drawList() {
    var box = document.getElementById('slist');
    if (!box) return;
    G.clear(box);
    var rows = filtered();
    var today = G.todayISO();
    var part = rows.slice(0, S.shown);
    box.append(h('p', { class: 'muted small', text: rows.length + ' rekod' }));
    box.append(h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Nama', 'Kawasan', 'Status', 'Fasa', 'PIC / Telefon', 'Follow-up', 'Pemilik'].map(function (x) { return h('th', { text: x }); }))),
      h('tbody', null, part.length ? part.map(function (r) {
        var late = r.follow_up && r.follow_up <= today && ACTIVE.indexOf(r.status) >= 0;
        var tr = h('tr', { class: 'click' + (r.dibuang_pada ? ' removed' : ''), tabindex: '0' },
          h('td', null, h('strong', { text: r.nama })),
          h('td', { text: r.kawasan || '' }),
          h('td', null, statusChip(r.status)),
          h('td', { text: r.fasa === null || r.fasa === undefined ? '' : String(r.fasa) }),
          h('td', null, r.pic ? h('div', { text: r.pic }) : null, h('small', { class: 'muted', text: r.no_tel || '' })),
          h('td', null, h('span', { class: 'due' + (late ? ' late' : ''), text: G.fmtDate(r.follow_up) })),
          h('td', { text: r.pemilik || '' }));
        tr.addEventListener('click', function () { openDetail(r); });
        tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openDetail(r); });
        return tr;
      }) : h('tr', null, h('td', { colspan: '7', class: 'muted', text: 'Tiada rekod sepadan.' }))))));
    if (rows.length > S.shown) box.append(h('button', { class: 'btn block', type: 'button', text: 'Tunjuk lagi (' + (rows.length - S.shown) + ')', onclick: function () { S.shown += PAGE; drawList(); } }));
  }

  async function refresh() { await load(); draw(); }

  async function addLog(surauId, jenis, teks) {
    return G.q(G.sb.from('suloh_log').insert({ legacy_id: 'new-' + G.randId(), surau_id: surauId, tarikh: new Date().toISOString(), jenis: jenis, teks: teks, oleh: myFirst() }).select().single());
  }

  // ---------- Surau baharu ----------
  function openNew() {
    var d = G.drawer('Surau baharu');
    var nama = h('input', { type: 'text', required: true, maxlength: '200' });
    var kawasan = h('input', { type: 'text', maxlength: '100' });
    var pic = h('input', { type: 'text', maxlength: '100' });
    var tel = h('input', { type: 'text', maxlength: '40', inputmode: 'tel' });
    var catatan = h('textarea', { rows: '3', maxlength: '2000' });
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var save = h('button', { class: 'btn gold', type: 'submit', text: 'Tambah' });
    var form = h('form', { class: 'stack' }, G.field('Nama masjid / surau', nama), G.field('Kawasan', kawasan),
      h('div', { class: 'grid2' }, G.field('PIC', pic), G.field('No telefon', tel)), G.field('Catatan', catatan), msg, save);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(save, async function () {
        if (!nama.value.trim()) { msg.className = 'form-msg err'; msg.textContent = 'Nama diperlukan.'; return; }
        var dup = S.rows.filter(function (r) { return esc(r.nama).trim() === esc(nama.value).trim(); })[0];
        if (dup && !G.confirm('Nama yang sama sudah ada dalam senarai (' + dup.nama + '). Tambah juga?')) return;
        var today = G.todayISO();
        var row = await G.q(G.sb.from('suloh_surau').insert({
          legacy_id: 'new-' + G.randId(), nama: nama.value.trim(), kawasan_asal: kawasan.value.trim() || null, kawasan: kawasan.value.trim() || null,
          pic: pic.value.trim() || null, no_tel: tel.value.trim() || null, catatan: catatan.value.trim() || null,
          pemilik: myFirst(), status: 'Belum hubungi', fasa: 0, tindakan: 'Hubungi kali pertama', follow_up: today,
          tarikh_approach: null, kemas_kini_terakhir: new Date().toISOString(), sumber: 'GNG Hub'
        }).select().single());
        await addLog(row.id, 'Status', 'Ditambah (Belum hubungi)');
        d.close(); G.toast('Ditambah'); await refresh();
      });
    });
    d.body.append(form); nama.focus();
  }

  // ---------- Butiran ----------
  function openDetail(r) {
    var d = G.drawer(r.nama, { wide: true });
    var box = h('div', { class: 'stack' });
    d.body.append(box);
    renderDetail(d, box, r);
  }

  async function renderDetail(d, box, r) {
    G.clear(box);
    var logs = await G.q(G.sb.from('suloh_log').select('*').eq('surau_id', r.id).order('tarikh', { ascending: false, nullsFirst: false }));

    var nama = h('input', { type: 'text', required: true, maxlength: '200', value: r.nama });
    var kawasan = h('input', { type: 'text', maxlength: '100', value: r.kawasan || '' });
    var pemilik = h('input', { type: 'text', maxlength: '60', value: r.pemilik || '' });
    var pic = h('input', { type: 'text', maxlength: '100', value: r.pic || '' });
    var tel = h('input', { type: 'text', maxlength: '40', inputmode: 'tel', value: r.no_tel || '' });
    var status = G.select(STATUS.map(function (s) { return { v: s, t: s }; }), r.status);
    var fasa = G.select([{ v: '', t: '-' }].concat([0, 1, 2, 3, 4, 5].map(function (n) { return { v: String(n), t: 'Fasa ' + n }; })), r.fasa === null || r.fasa === undefined ? '' : String(r.fasa));
    var fu = h('input', { type: 'date', value: r.follow_up || '' });
    var tindakan = h('input', { type: 'text', maxlength: '200', value: r.tindakan || '' });
    var kk = G.select([{ v: '', t: 'Belum' }, { v: 'Ya', t: 'Kertas kerja sudah dihantar' }], r.kk || '');
    var sebab = h('input', { type: 'text', maxlength: '200', value: r.sebab_tolak || '' });
    var tp = h('input', { type: 'date', value: r.tarikh_program || '' });
    var catatan = h('textarea', { rows: '3', maxlength: '2000', text: r.catatan || '' });
    var nota = h('input', { type: 'text', maxlength: '300', placeholder: 'Nota perubahan status (pilihan)' });
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var save = h('button', { class: 'btn gold', type: 'submit', text: 'Simpan perubahan' });

    var wa = G.waNumber(r.no_tel);
    var contact = h('div', { class: 'row' },
      statusChip(r.status), r.dibuang_pada ? h('span', { class: 'chip', text: 'Dibuang ' + G.fmtDate(r.dibuang_pada) }) : null,
      G.digits(r.no_tel) ? h('a', { class: 'btn sm', href: 'tel:+' + (G.waNumber(r.no_tel) || G.digits(r.no_tel)), text: 'Telefon' }) : null,
      wa ? h('a', { class: 'btn sm', href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' }) : null);

    var form = h('form', { class: 'stack' },
      contact,
      G.field('Nama', nama),
      h('div', { class: 'grid2' }, G.field('Kawasan', kawasan), G.field('Pemilik', pemilik)),
      h('div', { class: 'grid2' }, G.field('PIC', pic), G.field('No telefon', tel)),
      h('div', { class: 'grid3' }, G.field('Status', status), G.field('Fasa', fasa), G.field('Follow-up', fu)),
      G.field('Nota status', nota),
      G.field('Tindakan seterusnya', tindakan),
      h('div', { class: 'grid2' }, G.field('Kertas kerja', kk), G.field('Tarikh program', tp)),
      G.field('Sebab ditolak', sebab), G.field('Catatan', catatan), msg, save);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(save, async function () {
        if (!nama.value.trim()) { msg.className = 'form-msg err'; msg.textContent = 'Nama diperlukan.'; return; }
        var patch = {
          nama: nama.value.trim(), kawasan: kawasan.value.trim() || null, pemilik: pemilik.value.trim() || null, pic: pic.value.trim() || null,
          no_tel: tel.value.trim() || null, status: status.value, fasa: fasa.value === '' ? null : Number(fasa.value), follow_up: fu.value || null,
          tindakan: tindakan.value.trim() || null, kk: kk.value || null, sebab_tolak: sebab.value.trim() || null,
          tarikh_program: tp.value || null, catatan: catatan.value.trim() || null, kemas_kini_terakhir: new Date().toISOString()
        };
        var row = await G.q(G.sb.from('suloh_surau').update(patch).eq('id', r.id).select().single());
        if (status.value !== r.status) {
          var t = 'Status → ' + status.value + (status.value === 'Confirm' && tp.value ? ' · program ' + tp.value : '') + (nota.value.trim() ? '\n' + nota.value.trim() : '');
          await addLog(r.id, 'Status', t);
        }
        Object.assign(r, row);
        G.toast('Disimpan');
        await refresh();
        d.setTitle(r.nama);
        await renderDetail(d, box, r);
      });
    });

    // Log
    var ltext = h('textarea', { rows: '2', maxlength: '2000', placeholder: 'Catat perbualan atau tindakan', 'aria-label': 'Catatan log baharu' });
    var ljenis = G.select([{ v: 'Log', t: 'Catatan' }, { v: 'Follow-up', t: 'Follow-up' }], 'Log');
    var lf = h('form', { class: 'stack' }, h('div', { class: 'grid2' }, G.field('Jenis', ljenis), h('div')), ltext, h('div', null, h('button', { class: 'btn sm', type: 'submit', text: 'Tambah log' })));
    lf.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!ltext.value.trim()) return;
      var b = lf.querySelector('button');
      G.busy(b, async function () {
        await addLog(r.id, ljenis.value, ltext.value.trim());
        await G.q(G.sb.from('suloh_surau').update({ kemas_kini_terakhir: new Date().toISOString() }).eq('id', r.id));
        await renderDetail(d, box, r);
        refresh().catch(G.fail);
      });
    });
    var tl = h('ol', { class: 'timeline' }, logs.length ? logs.map(function (l) {
      return h('li', { class: 'jenis-' + l.jenis.toLowerCase() },
        h('div', { class: 'cmeta' }, h('span', { class: 'chip', text: l.jenis }), h('span', { class: 'muted', text: ' ' + (l.tarikh ? G.fmtDT(l.tarikh) : 'Tiada tarikh') + (l.oleh ? ' · ' + l.oleh : '') })),
        h('p', { class: 'pre', text: l.teks || '' }));
    }) : h('li', { class: 'muted', text: 'Belum ada log.' }));

    // Buang / pulih
    var danger;
    if (r.dibuang_pada) {
      danger = h('button', { class: 'btn', type: 'button', text: 'Pulihkan ke senarai', onclick: function (e) {
        G.busy(e.target, async function () {
          var row = await G.q(G.sb.from('suloh_surau').update({ dibuang_pada: null, kemas_kini_terakhir: new Date().toISOString() }).eq('id', r.id).select().single());
          await addLog(r.id, 'Dipulihkan', 'Dipulihkan ke senarai');
          Object.assign(r, row); G.toast('Dipulihkan'); await refresh(); await renderDetail(d, box, r);
        });
      } });
    } else {
      var why = G.select(['Tiada respon langsung', 'Lain-lain', 'Masjid / surau tidak wujud', 'Duplikasi'].map(function (x) { return { v: x, t: x }; }), 'Lain-lain');
      var wn = h('input', { type: 'text', maxlength: '300', placeholder: 'Nota (pilihan)' });
      var wb = h('button', { class: 'btn danger', type: 'button', text: 'Buang dari senarai', onclick: function (e) {
        if (!G.confirm('Buang "' + r.nama + '" dari senarai aktif? Rekod dan log kekal dan boleh dipulihkan.')) return;
        G.busy(e.target, async function () {
          var row = await G.q(G.sb.from('suloh_surau').update({ dibuang_pada: G.todayISO(), kemas_kini_terakhir: new Date().toISOString() }).eq('id', r.id).select().single());
          await addLog(r.id, 'Dibuang', 'Dibuang dari senarai: ' + why.value + (wn.value.trim() ? '\n' + wn.value.trim() : ''));
          Object.assign(r, row); G.toast('Dibuang dari senarai'); await refresh(); await renderDetail(d, box, r);
        });
      } });
      danger = h('div', { class: 'stack' }, h('div', { class: 'grid2' }, G.field('Sebab', why), G.field('Nota', wn)), h('div', null, wb));
    }

    G.clear(box);
    box.append(form, h('hr'), h('h3', { text: 'Sejarah' }), lf, tl, h('hr'), h('h3', { text: r.dibuang_pada ? 'Rekod dibuang' : 'Buang rekod' }), danger);
  }

  G.pages.suloh = {
    render: async function (view, alive) {
      viewEl = view;
      await load();
      if (!alive()) return;
      draw();
    }
  };
})();
