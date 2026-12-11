(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  var ACTIVE = ['Belum hubungi', 'Tunggu balasan', 'Follow-up', 'Kena call', 'Positif'];

  function greet() {
    var hr = Number(new Date().toLocaleTimeString('en-GB', { timeZone: G.TZ, hour: '2-digit', hour12: false }));
    if (hr < 12) return 'Selamat pagi';
    if (hr < 15) return 'Selamat tengah hari';
    if (hr < 19) return 'Selamat petang';
    return 'Selamat malam';
  }
  function stat(label, value, tone, href) {
    var c = h('a', { class: 'stat ' + (tone || ''), href: href || '#/tugasan' }, h('span', { class: 'stat-n', text: String(value) }), h('span', { class: 'stat-l', text: label }));
    return c;
  }

  G.pages.ringkasan = {
    render: async function (view, alive) {
      var today = G.todayISO();
      var in14 = G.addDays(today, 14);
      var jobs = [
        G.q(G.sb.from('tugasan').select('id,tajuk,dept,pemilik,keutamaan,status,tarikh_akhir').neq('status', 'done')),
        G.q(G.sb.from('acara').select('id,tajuk,mula,tamat,sepanjang_hari,lokasi,jenis,dept')
          .gte('mula', G.allDayToISO(today)).lt('mula', G.allDayToISO(in14)).order('mula'))
      ];
      var hasSuloh = G.inDept('SULOH');
      if (hasSuloh) jobs.push(G.q(G.sb.from('suloh_surau').select('id,nama,status,follow_up,pemilik,dibuang_pada').is('dibuang_pada', null)));
      var r = await Promise.all(jobs);
      if (!alive()) return;
      var tugasan = r[0], acara = r[1], surau = hasSuloh ? r[2] : null;

      var mine = tugasan.filter(function (t) { return t.pemilik === G.uid; });
      var overdue = tugasan.filter(function (t) { return t.tarikh_akhir && t.tarikh_akhir < today; });
      var dueToday = tugasan.filter(function (t) { return t.tarikh_akhir === today; });
      var myOverdue = mine.filter(function (t) { return t.tarikh_akhir && t.tarikh_akhir < today; });

      var top = h('header', { class: 'page-head' },
        h('div', null, h('h1', { text: greet() + ', ' + ((G.me.full_name || '').split(' ')[0] || 'selamat datang') }),
          h('p', { class: 'muted', text: G.dayName(today) + ', ' + G.fmtDate(today) })));

      var stats = h('div', { class: 'stats' },
        stat('Tugasan saya', mine.length, '', '#/tugasan'),
        stat('Tertunggak (saya)', myOverdue.length, myOverdue.length ? 'bad' : '', '#/tugasan'),
        stat('Tarikh akhir hari ini', dueToday.length, dueToday.length ? 'warn' : '', '#/tugasan'),
        stat('Acara 14 hari', acara.length, '', '#/kalendar'));

      // Tugasan saya
      var mineSorted = mine.slice().sort(function (a, b) { return (a.tarikh_akhir || '9999').localeCompare(b.tarikh_akhir || '9999'); }).slice(0, 8);
      var mineCard = h('section', { class: 'card pad' }, h('h2', { text: 'Tugasan saya' }),
        mineSorted.length ? h('ul', { class: 'list' }, mineSorted.map(function (t) {
          var late = t.tarikh_akhir && t.tarikh_akhir < today;
          return h('li', null,
            h('a', { href: '#/tugasan', onclick: function () { setTimeout(function () { if (G.openTaskById) G.openTaskById(t.id); }, 50); }, text: t.tajuk }),
            h('span', { class: 'meta' }, G.deptChip(t.dept), t.tarikh_akhir ? h('span', { class: 'due' + (late ? ' late' : ''), text: G.fmtDate(t.tarikh_akhir) }) : null));
        })) : h('p', { class: 'muted', text: 'Tiada tugasan yang ditetapkan kepada anda.' }));

      // Acara akan datang
      var evCard = h('section', { class: 'card pad' }, h('h2', { text: 'Acara akan datang' }),
        acara.length ? h('ul', { class: 'list' }, acara.slice(0, 8).map(function (a) {
          return h('li', null, h('a', { href: '#/kalendar', text: a.tajuk }),
            h('span', { class: 'meta' }, h('span', { class: 'due', text: G.fmtDate(G.dateOf(a.mula)) + (a.sepanjang_hari ? '' : ' ' + G.fmtTime(a.mula)) }), G.deptChip(a.dept)));
        })) : h('p', { class: 'muted', text: 'Tiada acara dalam 14 hari akan datang.' }));

      var grid = h('div', { class: 'grid2' }, mineCard, evCard);
      var extra = [];

      // Tertunggak ikut jabatan (semua yang boleh dilihat)
      var byDept = {};
      G.myDepts.forEach(function (c) { byDept[c] = { open: 0, late: 0 }; });
      tugasan.forEach(function (t) {
        if (!byDept[t.dept]) byDept[t.dept] = { open: 0, late: 0 };
        byDept[t.dept].open++;
        if (t.tarikh_akhir && t.tarikh_akhir < today) byDept[t.dept].late++;
      });
      var maxOpen = Math.max(1, Math.max.apply(null, Object.keys(byDept).map(function (k) { return byDept[k].open; })));
      var deptCard = h('section', { class: 'card pad' }, h('h2', { text: 'Tugasan terbuka ikut jabatan' }),
        h('div', { class: 'bars' }, Object.keys(byDept).map(function (c) {
          var d = byDept[c];
          var fill = h('span', { class: 'bar-fill' });
          fill.style.width = Math.round((d.open / maxOpen) * 100) + '%';
          return h('div', { class: 'bar-row' }, h('span', { class: 'bar-l', text: G.deptName(c) }), h('span', { class: 'bar' }, fill),
            h('span', { class: 'bar-n', text: d.open + (d.late ? ' (' + d.late + ' tertunggak)' : '') }));
        })));
      extra.push(deptCard);

      // CRM SuLoh ringkas
      if (surau) {
        var cnt = {};
        surau.forEach(function (s) { cnt[s.status] = (cnt[s.status] || 0) + 1; });
        var fu = surau.filter(function (s) { return s.follow_up && s.follow_up <= today && ACTIVE.indexOf(s.status) >= 0; });
        var order = ['Belum hubungi', 'Tunggu balasan', 'Follow-up', 'Kena call', 'Positif', 'Confirm', 'Selesai', 'KIV', 'Ditolak', 'Nombor invalid'];
        var maxC = Math.max(1, Math.max.apply(null, order.map(function (k) { return cnt[k] || 0; })));
        extra.push(h('section', { class: 'card pad' },
          h('div', { class: 'card-head' }, h('h2', { text: 'CRM SuLoh' }), h('a', { class: 'btn sm', href: '#/suloh', text: 'Buka CRM' })),
          h('p', { class: 'muted', text: surau.length + ' surau/masjid dalam senarai. ' + fu.length + ' perlu follow-up hari ini atau tertunggak.' }),
          h('div', { class: 'bars' }, order.map(function (k) {
            var fill = h('span', { class: 'bar-fill st-' + k.toLowerCase().replace(/\s+/g, '-') });
            fill.style.width = Math.round(((cnt[k] || 0) / maxC) * 100) + '%';
            return h('div', { class: 'bar-row' }, h('span', { class: 'bar-l', text: k }), h('span', { class: 'bar' }, fill), h('span', { class: 'bar-n', text: String(cnt[k] || 0) }));
          }))));
      }

      G.clear(view);
      view.append(h('div', { class: 'page' }, top, stats, grid, h('div', { class: 'grid2' }, extra)));
    }
  };
})();
