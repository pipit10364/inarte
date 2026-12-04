// ============================================================
// target.js — TARGET TAHUNAN & BULANAN (halaman Wellness)
//
// Alur: user menulis semua target sekaligus → Nara memecahnya jadi kartu target
// (/api/goals, op "parse") → user melengkapi → pratinjau setahun + cek beban per bulan
// → disetujui → target bulanan TERKUNCI. Hitungan angka dikerjakan kode di sini, bukan AI.
// Mengubah target membuat VERSI BARU; versi lama tersimpan di "Perjalanan".
//
// Data: inarte_goals = { v:1, goals:[...], extras:{'YYYY-MM':[{id,title,done}]}, reviews:{}, updatedAt }
//   goal: { id,title,area,kind:'count'|'milestone',unit,target,baseline,year,startMonth,endMonth,why,
//           smart:{s,m,a,r,t},rhythm,status:'active'|'done'|'archived',version,createdAt,
//           months:[{m,plan,milestone,done}] (12), log:[{id,date,amount,note}], history:[...] }
// ============================================================
(function () {
  'use strict';

  const KEY = 'inarte_goals';
  const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const MON3 = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const AREAS = [
    { id: 'karier',    label: 'Karier / KPI', tone: 'sky' },
    { id: 'keuangan',  label: 'Keuangan',     tone: 'amber' },
    { id: 'kesehatan', label: 'Kesehatan',    tone: 'moss' },
    { id: 'belajar',   label: 'Belajar',      tone: 'dusk' },
    { id: 'relasi',    label: 'Relasi',       tone: 'rose' },
    { id: 'pribadi',   label: 'Pribadi',      tone: 'clay' },
  ];
  const HINTS = {
    karier: 'mis. naik jabatan, capai KPI, lulus sertifikasi',
    keuangan: 'mis. dana darurat, lunasi cicilan, nabung',
    kesehatan: 'mis. rutin olahraga, tidur teratur',
    belajar: 'mis. baca buku, belajar bahasa, ikut kursus',
    relasi: 'mis. lebih sering kumpul keluarga',
    pribadi: 'mis. hobi baru, perjalanan, proyek pribadi',
  };
  const RHYTHMS = [
    { id: 'rata', label: 'Rata' },
    { id: 'bertahap', label: 'Bertahap' },
    { id: 'awal', label: 'Awal berat' },
  ];

  // ── util ──
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const areaOf = id => AREAS.find(a => a.id === id) || AREAS[5];
  const T = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; };
  const parseDay = s => { const p = String(s).split('-'); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; };
  const dayKey = () => (window.inarteDateKey ? inarteDateKey(new Date()) : new Date().toISOString().slice(0, 10));
  const nf = n => (Math.round(n * 100) / 100).toLocaleString('id-ID');
  function fmtVal(g, n) {
    if (g.unit === 'Rp') return 'Rp' + nf(n);
    return nf(n) + (g.unit ? ' ' + g.unit : '');
  }
  function defaultYear() { const t = T(); return t.m >= 9 ? t.y + 1 : t.y; }
  function startMonthFor(year) { const t = T(); return year === t.y ? t.m : 0; }
  const toast = m => { if (typeof showToast === 'function') showToast(m); };

  // ── data ──
  function read() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = { v: 1, goals: [], extras: {}, reviews: {}, updatedAt: 0 };
    if (!Array.isArray(d.goals)) d.goals = [];
    if (!d.extras || typeof d.extras !== 'object') d.extras = {};
    if (!d.reviews || typeof d.reviews !== 'object') d.reviews = {};
    return d;
  }
  function write(d) {
    d.updatedAt = Date.now();
    sv(KEY, d);
    if (window.InarteSync && InarteSync.pushGoals) InarteSync.pushGoals();
  }
  const findGoal = (d, id) => d.goals.find(g => g.id === id);

  // ═════════ HITUNGAN (kode, bukan AI) ═════════
  // Bagi `total` ke bulan startM..endM dengan ritme tertentu. Jumlah hasil SELALU = total.
  function distribute(total, startM, endM, rhythm) {
    const n = endM - startM + 1;
    if (n <= 0 || !(total > 0)) return [];
    let step = 1;
    if (total >= 100000 && total % 1000 === 0) step = 1000;
    if (total >= 1000000 && total % 10000 === 0) step = 10000;
    const units = Math.round(total / step);
    const w = [];
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0;
      w.push(rhythm === 'bertahap' ? 0.6 + 0.8 * f : rhythm === 'awal' ? 1.4 - 0.8 * f : 1);
    }
    const sum = w.reduce((a, b) => a + b, 0);
    const raw = w.map(x => units * x / sum);
    const base = raw.map(Math.floor);
    let left = units - base.reduce((a, b) => a + b, 0);
    raw.map((x, i) => ({ i, fr: x - Math.floor(x) })).sort((a, b) => (b.fr - a.fr) || (rhythm === 'awal' ? a.i - b.i : b.i - a.i)).forEach(o => { if (left > 0) { base[o.i]++; left--; } });
    return base.map(u => u * step);
  }

  function emptyMonths() { return Array.from({ length: 12 }, (_, m) => ({ m, plan: 0, milestone: '', done: false })); }

  function buildMonths(w, startM, endM) {
    const months = emptyMonths();
    if (w.kind === 'count') {
      distribute(w.target, startM, endM, w.rhythm).forEach((v, i) => { months[startM + i].plan = v; });
    } else {
      (w.steps || []).forEach(s => { if (s.month >= startM && s.month <= endM && s.text) { months[s.month].milestone = s.text; months[s.month].plan = 1; } });
    }
    return months;
  }

  function actualIn(g, m) {
    if (g.kind === 'milestone') return g.months[m].milestone && g.months[m].done ? 1 : 0;
    return g.log.reduce((s, l) => { const p = parseDay(l.date); return s + (p.y === g.year && p.m === m ? l.amount : 0); }, 0);
  }
  const totalPlan = g => g.months.reduce((s, x) => s + (x.plan || 0), 0);
  const totalActual = g => g.months.reduce((s, _, m) => s + actualIn(g, m), 0);
  function totalGoal(g) { return g.kind === 'count' ? g.target : totalPlan(g); }
  function pct(g) { const t = totalGoal(g); return t > 0 ? Math.min(100, Math.round(totalActual(g) / t * 100)) : 0; }
  function series(g) {
    let p = 0, a = 0; const planCum = [], actCum = [];
    for (let m = 0; m < 12; m++) { p += g.months[m].plan || 0; a += actualIn(g, m); planCum.push(p); actCum.push(a); }
    return { planCum, actCum };
  }
  // 'belum' | 'sesuai' | 'tertinggal' | 'selesai'
  function pace(g) {
    const t = T();
    if (g.status === 'done' || pct(g) >= 100) return 'selesai';
    if (g.year > t.y || (g.year === t.y && t.m < g.startMonth)) return 'belum';
    if (g.year < t.y) return 'tertinggal';
    const last = t.m - 1; // bulan yang sudah lewat
    if (last < g.startMonth) return 'sesuai';
    const s = series(g);
    return s.actCum[last] < s.planCum[last] * 0.7 ? 'tertinggal' : 'sesuai';
  }

  // ═════════ KOMPONEN VISUAL ═════════
  function ring(p, size, tone) {
    const r = (size - 8) / 2, c = 2 * Math.PI * r, off = c * (1 - p / 100);
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(128,128,128,.2)" stroke-width="6"/>` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tn)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` +
      `<text x="50%" y="53%" text-anchor="middle" dominant-baseline="middle" font-size="${size * 0.27}" font-weight="700" fill="var(--text)" font-family="DM Sans,sans-serif">${p}%</text></svg>`;
  }
  function spark(g) {
    const s = series(g), W = 84, H = 28, max = Math.max(1, s.planCum[11], s.actCum[11]);
    const t = T(), upto = g.year === t.y ? t.m : g.year < t.y ? 11 : -1;
    const x = m => 2 + m * (W - 4) / 11, y = v => H - 3 - v / max * (H - 8);
    const plan = s.planCum.map((v, m) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const act = s.actCum.slice(0, upto + 1).map((v, m) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${plan}" fill="none" stroke="var(--tn)" stroke-width="1.5" stroke-dasharray="3 3" opacity=".6"/>` +
      (upto >= 0 ? `<polyline points="${act}" fill="none" stroke="var(--tn)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : '') + '</svg>';
  }
  function chart(g) {
    const s = series(g), W = 340, H = 170, L = 8, R = 8, Tp = 12, B = 24;
    const max = Math.max(1, s.planCum[11], s.actCum[11], totalGoal(g));
    const x = m => L + m * (W - L - R) / 11, y = v => Tp + (H - Tp - B) * (1 - v / max);
    const t = T(), upto = g.year === t.y ? t.m : g.year < t.y ? 11 : -1;
    const plan = s.planCum.map((v, m) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const act = s.actCum.slice(0, upto + 1).map((v, m) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="tg-chart-svg" role="img" aria-label="Grafik rencana dan progres">`;
    [0, .5, 1].forEach(f => { const yy = y(max * f); svg += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--border)" stroke-width="1"/>`; });
    if (upto >= 0 && upto <= 11) svg += `<line x1="${x(upto)}" x2="${x(upto)}" y1="${Tp}" y2="${H - B}" stroke="var(--tn)" stroke-width="1" stroke-dasharray="2 3" opacity=".5"/>`;
    svg += `<polyline points="${plan}" fill="none" stroke="var(--tn)" stroke-width="2" stroke-dasharray="5 4" opacity=".65"/>`;
    if (upto >= 0) {
      svg += `<polyline points="${act}" fill="none" stroke="var(--tn)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      s.actCum.slice(0, upto + 1).forEach((v, m) => { svg += `<circle cx="${x(m)}" cy="${y(v)}" r="3.2" fill="var(--tn)"/>`; });
    }
    MON3.forEach((mm, m) => { svg += `<text x="${x(m)}" y="${H - 7}" text-anchor="middle" font-size="9.5" fill="var(--text3)" font-family="DM Sans,sans-serif">${mm.slice(0, 3)}</text>`; });
    return svg + '</svg>';
  }

  // ═════════ SECTION UTAMA ═════════
  function paceChip(g) {
    const p = pace(g);
    if (p === 'selesai') return '<span class="tg-pace done">Selesai</span>';
    if (p === 'belum') return `<span class="tg-pace soon">Mulai ${MONTHS[g.startMonth]} ${g.year}</span>`;
    if (p === 'tertinggal') return '<span class="tg-pace late">Agak tertinggal</span>';
    return '<span class="tg-pace ok">Sesuai rencana</span>';
  }
  function progressText(g) {
    if (g.kind === 'count') return `${fmtVal(g, totalActual(g))} dari ${fmtVal(g, g.target)}`;
    const steps = g.months.filter(x => x.milestone).length, done = g.months.filter(x => x.milestone && x.done).length;
    return `${done} dari ${steps} langkah`;
  }

  function monthRows(d) {
    const t = T(), key = `${t.y}-${String(t.m + 1).padStart(2, '0')}`;
    const rows = [];
    d.goals.filter(g => g.status === 'active' && g.year === t.y && t.m >= g.startMonth && t.m <= g.endMonth).forEach(g => {
      const mo = g.months[t.m];
      if (g.kind === 'count') {
        if (!(mo.plan > 0)) return;
        const act = actualIn(g, t.m), p = Math.min(100, Math.round(act / mo.plan * 100));
        rows.push(`<div class="tg-row tone-${areaOf(g.area).tone}" onclick="TG.openDetail('${g.id}')">
          <div class="tg-lock" title="Target turunan — tidak bisa diubah kecuali target tahunannya berubah"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg></div>
          <div class="tg-row-main"><div class="tg-row-title">${esc(g.title)}</div>
            <div class="tg-row-sub">${fmtVal(g, act)} / ${fmtVal(g, mo.plan)} bulan ini</div>
            <div class="tg-bar"><i style="width:${p}%"></i></div></div>
          <button class="tg-mini-btn" onclick="event.stopPropagation();TG.openDetail('${g.id}',true)">Catat</button></div>`);
      } else if (mo.milestone) {
        rows.push(`<div class="tg-row tone-${areaOf(g.area).tone}">
          <div class="tg-lock"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg></div>
          <div class="tg-row-main" onclick="TG.openDetail('${g.id}')"><div class="tg-row-title">${esc(mo.milestone)}</div><div class="tg-row-sub">${esc(g.title)}</div></div>
          <button class="tg-check ${mo.done ? 'on' : ''}" onclick="TG.toggleStep('${g.id}',${t.m})" aria-label="Tandai selesai">${mo.done ? '✓' : ''}</button></div>`);
      }
    });
    const ex = d.extras[key] || [];
    ex.forEach(e => rows.push(`<div class="tg-row tg-extra">
      <button class="tg-check ${e.done ? 'on' : ''}" onclick="TG.toggleExtra('${e.id}')" aria-label="Tandai selesai">${e.done ? '✓' : ''}</button>
      <div class="tg-row-main"><div class="tg-row-title ${e.done ? 'strike' : ''}">${esc(e.title)}</div><div class="tg-row-sub">target pribadiku</div></div>
      <button class="tg-x" onclick="TG.delExtra('${e.id}')" aria-label="Hapus">✕</button></div>`));
    return rows;
  }

  function renderSection() {
    const host = $('tg-sec'); if (!host) return;
    const d = read(), t = T();
    const active = d.goals.filter(g => g.status === 'active');
    const past = d.goals.filter(g => g.status !== 'active');
    const years = Array.from(new Set(active.map(g => g.year))).sort();
    let html = `<div class="tg-head"><div><div class="tg-title">Target</div><div class="tg-sub">${years.length ? years.join(' · ') : 'Tahunan & bulanan'}</div></div>
      <button class="tg-add-btn" onclick="TG.openNew()">+ Target</button></div>`;

    if (!d.goals.length) {
      html += `<div class="tg-empty tone-sage"><div class="tg-empty-art" data-nara="happy"></div>
        <div class="tg-empty-txt"><b>Apa yang ingin kamu capai tahun ini?</b>
        <span>Tulis semuanya dulu, campur tema juga boleh. Nanti Nara bantu pecah jadi target bulanan.</span></div>
        <button class="tg-btn primary" onclick="TG.openNew()">Tulis target tahunanku</button></div>`;
    } else {
      html += `<div class="tg-grid">` + active.map(g => {
        const tone = areaOf(g.area).tone;
        return `<div class="tg-card tone-${tone}" onclick="TG.openDetail('${g.id}')">
          <div class="tg-ring">${ring(pct(g), 62)}</div>
          <div class="tg-card-main"><div class="tg-card-area">${esc(areaOf(g.area).label)}</div>
            <div class="tg-card-title">${esc(g.title)}</div>
            <div class="tg-card-sub">${esc(progressText(g))}</div>
            <div class="tg-card-foot">${paceChip(g)}<span class="tg-spark">${spark(g)}</span></div></div></div>`;
      }).join('') + `</div>`;
      if (!active.length) html += '<div class="tg-note">Belum ada target aktif. Tambah target baru atau lihat perjalanan di bawah.</div>';
    }

    // target bulan ini
    const rows = monthRows(d);
    html += `<div class="tg-sec-lbl">Target ${MONTHS[t.m]}</div><div class="tg-month">`;
    html += rows.length ? rows.join('') : `<div class="tg-note">${active.some(g => g.year === t.y) ? 'Belum ada target bulan ini.' : 'Target tahunan yang kamu buat akan muncul di sini sesuai bulannya.'}</div>`;
    html += `<div class="tg-extra-add"><input id="tg-extra-inp" maxlength="80" placeholder="Tambah target bulananku sendiri..." onkeydown="if(event.key==='Enter')TG.addExtra()"/><button class="tg-plus" onclick="TG.addExtra()" aria-label="Tambah">+</button></div></div>`;

    if (past.length) {
      html += `<button class="tg-arch-toggle" onclick="TG.toggleArch()">Perjalanan & arsip (${past.length}) <span>${window.__tgArch ? '▴' : '▾'}</span></button>`;
      if (window.__tgArch) html += `<div class="tg-arch">` + past.map(g => `<div class="tg-arch-item tone-${areaOf(g.area).tone}" onclick="TG.openDetail('${g.id}')">
        <div><b>${esc(g.title)}</b><span>${g.status === 'done' ? 'Selesai' : 'Diarsipkan'} · ${esc(progressText(g))}</span></div><em>${g.year}</em></div>`).join('') + `</div>`;
    }
    if (window.AIC && AIC.isOn('target')) html += `<button class="tg-stop" onclick="AIC.stop('target')">${AIC.featureLabel('target')}</button>`;
    host.innerHTML = html;
    if (window.InarteNara) InarteNara.upgrade(host);
  }

  window.buildTargetSection = renderSection;

  // ═════════ AKSI BULANAN ═════════
  function monthKey() { const t = T(); return `${t.y}-${String(t.m + 1).padStart(2, '0')}`; }
  function addExtra() {
    const inp = $('tg-extra-inp'); const title = (inp.value || '').trim();
    if (!title) return;
    const d = read(), k = monthKey();
    (d.extras[k] = d.extras[k] || []).push({ id: uid('e_'), title: title.slice(0, 80), done: false });
    write(d); renderSection(); toast('Target ditambahkan');
  }
  function toggleExtra(id) { const d = read(), k = monthKey(); const e = (d.extras[k] || []).find(x => x.id === id); if (e) { e.done = !e.done; write(d); renderSection(); } }
  function delExtra(id) { const d = read(), k = monthKey(); d.extras[k] = (d.extras[k] || []).filter(x => x.id !== id); write(d); renderSection(); }
  function toggleStep(id, m) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    g.months[m].done = !g.months[m].done;
    afterProgress(d, g); renderSection(); if ($('sheet-tg-detail') && $('sheet-tg-detail').classList.contains('open')) renderDetail(id);
  }
  function afterProgress(d, g) {
    if (g.status === 'active' && pct(g) >= 100) { g.status = 'done'; g.doneAt = Date.now(); toast('Target tercapai! Kerja keras yang luar biasa (◕‿◕✿)'); }
    else if (g.status === 'done' && pct(g) < 100) { g.status = 'active'; delete g.doneAt; }
    write(d);
  }

  // ═════════ WIZARD TARGET BARU ═════════
  let NEW = null;
  function freshNew() { return { step: 1, year: defaultYear(), text: '', goals: [], busy: false, err: '', care: '', open: 0, hint: null, steps_loading: false, note: '' }; }
  function blankGoal() { return { title: '', area: 'pribadi', kind: 'count', unit: '', target: 0, baseline: null, endMonth: 11, why: '', note: '', smart: {}, questions: [], rhythm: 'rata', steps: [] }; }
  function fromApi(g) {
    return { title: g.title, area: g.area, kind: g.kind, unit: g.unit || '', target: g.target || 0, baseline: g.baseline, endMonth: g.deadlineMonth ? g.deadlineMonth - 1 : 11,
             why: g.why || '', note: g.note || '', smart: g.smart || {}, questions: g.questions || [], rhythm: 'rata', steps: [] };
  }
  function startNew() { NEW = freshNew(); renderNew(); openSheet('tg-new'); }
  function startManual() { NEW = freshNew(); window.TG.addManual(); }
  // Peringatan Nara (data bisa dipakai Gemini) tampil dulu sampai user setuju; ada jalur manual tanpa AI.
  function openNew() {
    if (window.AIC) AIC.gate('target', startNew, { manual: startManual });
    else startNew();
  }
  const examples = ['Lulus sertifikasi di Juni', 'Nabung 20 juta', 'Baca 12 buku', 'Lari 10K', 'Capai KPI penjualan kuartal 4'];

  function stepper() {
    const labels = ['Tulis', 'Lengkapi', 'Pratinjau'];
    return `<div class="tg-steps">${labels.map((l, i) => `<span class="${NEW.step === i + 1 ? 'on' : NEW.step > i + 1 ? 'done' : ''}">${i + 1}. ${l}</span>`).join('')}</div>`;
  }
  function bubble(txt) { return `<div class="tg-nara"><span class="tg-nara-face" data-nara="happy"></span><div class="tg-nara-bub">${txt}</div></div>`; }

  function renderNew() {
    const body = $('tg-new-body'); if (!body) return;
    const N = NEW;
    let html = stepper();
    if (N.care) {
      html += bubble(esc(N.care)) + `<button class="tg-btn" onclick="TG.closeSheets()">Tutup</button>`;
    } else if (N.step === 1) {
      const yr = new Date().getFullYear();
      html += bubble('Tulis semua yang ingin kamu capai tahun ini, <b>campur tema juga boleh</b>. Nanti aku pecah jadi target bulanan dan kita rapikan bareng.');
      html += `<div class="tg-year"><span>Tahun target</span>${[yr, yr + 1].map(y => `<button class="tg-chip ${N.year === y ? 'on' : ''}" onclick="TG.setYear(${y})">${y}</button>`).join('')}</div>`;
      html += `<textarea id="tg-text" class="tg-ta" maxlength="1500" placeholder="Contoh: lulus sertifikasi AWS di Juni, nabung 20 juta, baca 12 buku, lari 10K..." oninput="TG.setText(this.value)">${esc(N.text)}</textarea>`;
      html += `<div class="tg-ex">${examples.map(e => `<button class="tg-chip" onclick="TG.addExample(${JSON.stringify(e).replace(/"/g, '&quot;')})">+ ${esc(e)}</button>`).join('')}</div>`;
      html += `<div class="tg-think"><button class="tg-link" onclick="TG.toggleThink()">${N.hint === 'open' ? 'Tutup bantuan' : 'Bantu aku mikir'}</button>`;
      if (N.hint === 'open') html += `<div class="tg-think-body"><div class="tg-note">Ketuk bidang yang ingin kamu isi. Tulis satu-dua kalimat saja.</div>${AREAS.map(a => `<button class="tg-chip" onclick="TG.addArea('${a.id}')">${esc(a.label)}</button>`).join('')}</div>`;
      html += `</div>`;
      if (N.err) html += `<div class="tg-err">${esc(N.err)}</div>`;
      html += `<div class="tg-actions"><button class="tg-btn primary" ${N.busy ? 'disabled' : ''} onclick="TG.parse()">${N.busy ? 'Nara lagi membaca...' : 'Pecahkan, Nara!'}</button>
        <button class="tg-link" onclick="TG.addManual()">atau tambah manual</button></div>
        <div class="tg-fine">Tulisanmu diproses AI (Gemini). Hindari data rahasia perusahaan atau pribadi yang sensitif.</div>`;
    } else if (N.step === 2) {
      html += bubble(N.goals.length > 1 ? `Aku menemukan <b>${N.goals.length} target</b>. Lengkapi bagian yang masih kosong ya, satu per satu.` : 'Ini targetmu. Lengkapi bagian yang masih kosong ya.');
      html += N.goals.map((g, i) => goalEditor(g, i)).join('');
      html += `<button class="tg-link" onclick="TG.addManual()">+ Target lain</button>`;
      if (N.err) html += `<div class="tg-err">${esc(N.err)}</div>`;
      html += `<div class="tg-actions"><button class="tg-btn" onclick="TG.back()">← Ubah tulisan</button><button class="tg-btn primary" ${N.busy ? 'disabled' : ''} onclick="TG.toPreview()">${N.busy ? 'Menyusun...' : 'Lanjut ke pratinjau'}</button></div>`;
    } else {
      html += previewHtml();
    }
    body.innerHTML = html;
    if (window.InarteNara) InarteNara.upgrade(body);
  }

  function missingList(g) {
    const m = [];
    if (!g.title.trim()) m.push('judul');
    if (g.kind === 'count' && !(g.target > 0)) m.push('ukuran (angka target)');
    return m;
  }

  function goalEditor(g, i) {
    const open = NEW.open === i, a = areaOf(g.area);
    const miss = missingList(g);
    let h = `<div class="tg-gc tone-${a.tone} ${open ? 'open' : ''}">
      <div class="tg-gc-head" onclick="TG.toggle(${i})"><div class="tg-gc-t">${esc(g.title || 'Target tanpa judul')}</div>
        <span class="tg-area">${esc(a.label)}</span>${miss.length ? `<span class="tg-miss">${miss.length} kurang</span>` : '<span class="tg-okk">siap</span>'}
        <button class="tg-x" onclick="event.stopPropagation();TG.remove(${i})" aria-label="Hapus">✕</button></div>`;
    if (open) {
      h += `<div class="tg-gc-body">
        <div class="tg-f"><label>Targetnya apa?</label><input class="tg-inp" value="${esc(g.title)}" maxlength="100" oninput="TG.set(${i},'title',this.value)"/></div>
        <div class="tg-f"><label>Bidang</label><div class="tg-chips">${AREAS.map(x => `<button class="tg-chip ${g.area === x.id ? 'on' : ''}" onclick="TG.set(${i},'area','${x.id}');TG.render()">${esc(x.label)}</button>`).join('')}</div></div>
        <div class="tg-f"><label>Cara mengukurnya</label><div class="tg-chips">
          <button class="tg-chip ${g.kind === 'count' ? 'on' : ''}" onclick="TG.set(${i},'kind','count');TG.render()">Ada angkanya</button>
          <button class="tg-chip ${g.kind === 'milestone' ? 'on' : ''}" onclick="TG.set(${i},'kind','milestone');TG.render()">Berupa tahapan</button></div></div>`;
      if (g.kind === 'count') {
        h += `<div class="tg-f tg-two"><div><label>Angka target</label><input class="tg-inp" inputmode="decimal" value="${g.target || ''}" placeholder="mis. 12" oninput="TG.set(${i},'target',this.value)"/></div>
          <div><label>Satuan</label><input class="tg-inp" value="${esc(g.unit)}" maxlength="16" placeholder="buku / Rp / km" oninput="TG.set(${i},'unit',this.value)"/></div></div>
          <div class="tg-f"><label>Sekarang kamu di angka berapa? <i>(opsional)</i></label><input class="tg-inp" inputmode="decimal" value="${g.baseline == null ? '' : g.baseline}" placeholder="kondisi awal" oninput="TG.set(${i},'baseline',this.value)"/></div>`;
      }
      const start = startMonthFor(NEW.year);
      h += `<div class="tg-f"><label>Selesai paling lambat</label><select class="tg-inp" onchange="TG.set(${i},'endMonth',this.value)">${MONTHS.map((mm, m) => m < start ? '' : `<option value="${m}" ${g.endMonth === m ? 'selected' : ''}>${mm} ${NEW.year}</option>`).join('')}</select></div>
        <div class="tg-f"><label>Kenapa ini penting buatmu? <i>(opsional)</i></label><input class="tg-inp" value="${esc(g.why)}" maxlength="160" oninput="TG.set(${i},'why',this.value)"/></div>`;
      if (g.note) h += `<div class="tg-nara-note">${esc(g.note)}</div>`;
      (g.questions || []).forEach((q, qi) => {
        h += `<div class="tg-q"><div class="tg-q-t">${esc(q.text)}</div><div class="tg-chips">${(q.options || []).map((o, oi) => `<button class="tg-chip" onclick="TG.answer(${i},${qi},${oi})">${esc(o)}</button>`).join('')}</div></div>`;
      });
      h += `</div>`;
    }
    return h + `</div>`;
  }

  function normalize(g) {
    g.target = Number(String(g.target).replace(',', '.')) || 0;
    if (g.baseline === '' || g.baseline == null || isNaN(Number(g.baseline))) g.baseline = null; else g.baseline = Number(g.baseline);
    g.title = (g.title || '').trim();
    g.unit = (g.unit || '').trim();
    if (g.kind === 'count' && !g.unit) g.unit = 'kali';
    return g;
  }

  // ── jawaban pertanyaan Nara ──
  function applyAnswer(g, key, text) {
    const num = parseFloat(String(text).replace(/\./g, '').replace(',', '.').replace(/[^0-9.\-]/g, ''));
    if (key === 'target' && num > 0) { g.target = num; g.kind = 'count'; }
    else if (key === 'baseline' && !isNaN(num)) g.baseline = num;
    else if (key === 'unit') g.unit = String(text).slice(0, 16);
    else if (key === 'why') g.why = String(text).slice(0, 160);
    else if (key === 'deadline') { const mi = MONTHS.findIndex(m => m.toLowerCase().startsWith(String(text).toLowerCase().slice(0, 3))); if (mi >= 0) g.endMonth = Math.max(mi, startMonthFor(NEW.year)); }
  }

  async function postGoals(payload) {
    const r = await fetch('/api/goals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (!j.ok && !j.goals)) { const e = new Error(j.error || 'gagal'); e.status = r.status; throw e; }
    return j;
  }

  async function parseText() {
    if (window.AIC && !AIC.isOn('target')) { AIC.gate('target', parseText, { manual: function () { window.TG.addManual(); } }); return; }
    const N = NEW, text = (N.text || '').trim();
    if (text.length < 3) { N.err = 'Tulis dulu targetmu ya, satu kalimat pun cukup.'; renderNew(); return; }
    N.busy = true; N.err = ''; renderNew();
    try {
      const j = await postGoals({ op: 'parse', text, year: N.year });
      if (j.safety || j.blocked) { N.care = j.message || 'Aku di sini untukmu.'; }
      else {
        N.goals = (j.goals || []).map(fromApi);
        if (!N.goals.length) N.err = 'Nara belum menemukan target di tulisanmu. Coba tulis lebih konkret, atau tambah manual.';
        else { N.step = 2; N.open = 0; }
      }
    } catch (e) {
      N.err = e.status === 429 ? 'Terlalu banyak permintaan. Coba lagi sebentar ya, atau tambah manual.' : 'Nara lagi sibuk. Coba lagi sebentar, atau tambah target manual.';
    }
    N.busy = false; renderNew();
  }

  // ── pratinjau ──
  function templateSteps(g, startM, endM) {
    const n = endM - startM;
    const out = [{ month: startM, text: 'Mulai: ' + g.title }];
    if (n >= 2) out.push({ month: startM + Math.floor(n / 2), text: 'Setengah jalan: ' + g.title });
    if (n >= 1) out.push({ month: endM, text: 'Selesai: ' + g.title });
    return out;
  }
  async function toPreview() {
    const N = NEW;
    N.goals.forEach(normalize);
    for (let i = 0; i < N.goals.length; i++) {
      const g = N.goals[i], miss = missingList(g);
      if (miss.length) { N.open = i; N.err = `"${g.title || 'Target tanpa judul'}" masih kurang: ${miss.join(', ')}.`; renderNew(); return; }
    }
    N.err = ''; N.busy = true; renderNew();
    const start = startMonthFor(N.year);
    await Promise.all(N.goals.map(async g => {
      if (g.endMonth < start) g.endMonth = start;
      if (g.kind !== 'milestone') return;
      const useAI = !window.AIC || AIC.isOn('target');
      const sig = `${g.title}|${g.why}|${g.endMonth}|${start}`;
      if (g.steps && g.steps.length && g._sig === sig) return;
      try {
        if (!useAI) throw new Error('manual');
        const j = await postGoals({ op: 'milestones', goal: { title: g.title, why: g.why, baseline: g.baseline == null ? '' : String(g.baseline) }, startMonth: start + 1, endMonth: g.endMonth + 1 });
        g.steps = (j.steps || []).map(s => ({ month: s.month - 1, text: s.text }));
      } catch (e) { g.steps = []; }
      if (!g.steps.length) g.steps = templateSteps(g, start, g.endMonth);
      g._sig = sig;
    }));
    N.busy = false; N.step = 3; renderNew();
  }

  function loadMap(goals, start) {
    const loads = Array(12).fill(0), cnt = Array(12).fill(0);
    goals.forEach(g => {
      const n = g.endMonth - start + 1;
      for (let i = 0; i < n; i++) {
        const m = start + i;
        if (g.kind === 'count') {
          const f = n > 1 ? i / (n - 1) : 0;
          loads[m] += g.rhythm === 'bertahap' ? 0.6 + 0.8 * f : g.rhythm === 'awal' ? 1.4 - 0.8 * f : 1; // rata-rata bobot = 1
          cnt[m]++;
        } else if ((g.steps || []).some(s => s.month === m && s.text)) { loads[m] += 1; cnt[m]++; }
      }
    });
    return { loads, cnt };
  }
  function heatLevel(load, cnt) { return load >= 3.2 || (cnt >= 2 && load / cnt >= 1.35) ? 'hi' : load >= 2.2 ? 'mid' : 'lo'; }

  function previewHtml() {
    const N = NEW, start = startMonthFor(N.year);
    let h = bubble('Ini rencana setahunmu. Ubah ritmenya kalau terasa terlalu berat di bulan tertentu. <b>Setelah disetujui, target bulanan terkunci.</b>');
    h += N.goals.map((g, i) => {
      const a = areaOf(g.area), mo = buildMonths(g, start, g.endMonth);
      const max = Math.max(1, ...mo.map(x => x.plan));
      let inner = `<div class="tg-pv-top"><b>${esc(g.title)}</b><span class="tg-area">${esc(a.label)}</span></div>`;
      if (g.kind === 'count') {
        inner += `<div class="tg-pv-sub">Total ${fmtVal(g, g.target)} sampai ${MONTHS[g.endMonth]} ${N.year}</div>
          <div class="tg-rh">${RHYTHMS.map(r => `<button class="tg-chip ${g.rhythm === r.id ? 'on' : ''}" onclick="TG.rhythm(${i},'${r.id}')">${r.label}</button>`).join('')}</div>
          <div class="tg-bars">${mo.map((x, m) => `<div class="tg-bcol"><i style="height:${x.plan ? Math.max(8, Math.round(x.plan / max * 100)) : 0}%"></i><span>${MON3[m].slice(0, 1)}</span></div>`).join('')}</div>
          <div class="tg-pv-list">${mo.filter(x => x.plan > 0).map(x => `<span>${MON3[x.m]}: ${fmtVal(g, x.plan)}</span>`).join('')}</div>`;
      } else {
        inner += `<div class="tg-pv-sub">Langkah per bulan (bisa kamu ubah)</div><div class="tg-steps-list">` +
          mo.filter(x => x.milestone).map(x => `<div class="tg-step"><b>${MON3[x.m]}</b><input class="tg-inp" value="${esc(x.milestone)}" maxlength="90" oninput="TG.stepText(${i},${x.m},this.value)"/></div>`).join('') + `</div>`;
      }
      return `<div class="tg-pv tone-${a.tone}">${inner}</div>`;
    }).join('');
    const { loads, cnt } = loadMap(N.goals, start);
    const lv = loads.map((l, m) => (m < start ? 'na' : cnt[m] ? heatLevel(l, cnt[m]) : 'na'));
    const heavy = lv.map((l, m) => l === 'hi' ? MONTHS[m] : null).filter(Boolean);
    h += `<div class="tg-heat-wrap"><div class="tg-sec-lbl" style="margin-top:6px">Beban per bulan</div><div class="tg-heat">${lv.map((l, m) => `<div class="tg-hcell ${l}"><span>${MON3[m].slice(0, 1)}</span></div>`).join('')}</div>
      <div class="tg-heat-note">${heavy.length ? `<b>${heavy.slice(0, 3).join(', ')}</b> terlihat padat karena beberapa target besar menumpuk. Coba ubah ritme salah satu target.` : 'Bebanmu terlihat seimbang sepanjang tahun ✨'}</div></div>`;
    h += `<div class="tg-actions"><button class="tg-btn" onclick="TG.setStep(2)">← Kembali</button><button class="tg-btn primary" onclick="TG.approve()">Setujui & kunci</button></div>`;
    return h;
  }

  function approve() {
    const N = NEW, d = read(), start = startMonthFor(N.year);
    N.goals.forEach(w => {
      normalize(w);
      const months = buildMonths(w, start, w.endMonth);
      d.goals.push({
        id: uid('g_'), title: w.title, area: w.area, kind: w.kind, unit: w.kind === 'count' ? w.unit : '', target: w.kind === 'count' ? w.target : 0,
        baseline: w.baseline, year: N.year, startMonth: start, endMonth: w.endMonth, why: w.why,
        smart: smartOf(w, N.year), rhythm: w.rhythm, status: 'active', version: 1, createdAt: Date.now(),
        months, log: [], history: [],
      });
    });
    write(d);
    const n = N.goals.length;
    closeSheet(); NEW = null; const nb = $('tg-new-body'); if (nb) nb.innerHTML = ''; renderSection();
    toast(`${n} target dikunci! Semangat, aku temani ya (◕‿◕✿)`);
  }
  function smartOf(w, year) {
    return {
      s: w.title,
      m: w.kind === 'count' ? `${nf(w.target)} ${w.unit}` : `${(w.steps || []).filter(s => s.text).length} langkah`,
      a: w.baseline != null ? `Kondisi awal: ${nf(w.baseline)} ${w.unit}`.trim() : '',
      r: w.why || '', t: `Sampai ${MONTHS[w.endMonth]} ${year}`,
    };
  }

  // ═════════ DETAIL TARGET ═════════
  function renderDetail(id, focusLog) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    const a = areaOf(g.area), t = T();
    $('tg-detail-title').textContent = g.title;
    const body = $('tg-detail-body');
    const sm = g.smart || {};
    let h = `<div class="tg-det tone-${a.tone}">
      <div class="tg-det-top"><div class="tg-ring">${ring(pct(g), 74)}</div><div class="tg-det-info">
        <span class="tg-area">${esc(a.label)}</span> ${paceChip(g)}
        <div class="tg-det-prog">${esc(progressText(g))}</div>
        <div class="tg-det-sub">${g.status === 'active' ? `Versi ${g.version} · sampai ${MONTHS[g.endMonth]} ${g.year}` : g.status === 'done' ? 'Selesai' : 'Diarsipkan' + (g.archiveReason ? ' — ' + esc(g.archiveReason) : '')}</div>${g.status === 'active' ? `<button class="tg-edit-btn" onclick="TG.editOpen('${g.id}')">✎ Ubah target</button>` : ''}</div></div>
      <div class="tg-chart">${chart(g)}<div class="tg-legend"><span><i class="plan"></i>Rencana</span><span><i class="act"></i>Progresmu</span></div></div>
      ${(sm.s || sm.m || sm.a || sm.r || sm.t) ? `<div class="tg-smart">${[['S', 'Spesifik', sm.s], ['M', 'Terukur', sm.m], ['A', 'Awal', sm.a], ['R', 'Alasan', sm.r], ['T', 'Waktu', sm.t]].filter(x => x[2]).map(x => `<div><b>${x[0]}</b><span>${esc(x[2])}</span></div>`).join('')}</div>` : ''}
    </div>`;

    h += `<div class="tg-sec-lbl">Per bulan <small>🔒 turunan target, tidak bisa diubah</small></div><div class="tg-mt">`;
    g.months.forEach((mo, m) => {
      if (m < g.startMonth || m > g.endMonth || !(mo.plan > 0)) return;
      const cur = g.year === t.y && m === t.m, past = g.year < t.y || (g.year === t.y && m < t.m);
      const act = actualIn(g, m);
      if (g.kind === 'milestone') {
        h += `<div class="tg-mt-row ${cur ? 'cur' : ''}"><b>${MON3[m]}</b><span class="tg-mt-main">${esc(mo.milestone)}</span>
          ${g.status === 'active' || g.status === 'done' ? `<button class="tg-check ${mo.done ? 'on' : ''}" onclick="TG.toggleStep('${g.id}',${m})">${mo.done ? '✓' : ''}</button>` : ''}</div>`;
      } else {
        const ok = act >= mo.plan;
        h += `<div class="tg-mt-row ${cur ? 'cur' : ''}"><b>${MON3[m]}</b><span class="tg-mt-main">${fmtVal(g, act)} / ${fmtVal(g, mo.plan)}</span><span class="tg-mt-st ${ok ? 'ok' : past ? 'miss' : ''}">${ok ? '✓' : past ? 'kurang' : cur ? 'berjalan' : ''}</span></div>`;
      }
    });
    h += `</div>`;

    if (g.status === 'active' && g.kind === 'count') {
      h += `<div class="tg-sec-lbl">Catat progres</div><div class="tg-log-form">
        <input id="tg-log-amt" class="tg-inp" inputmode="decimal" placeholder="Jumlah (${esc(g.unit)})"/>
        <input id="tg-log-note" class="tg-inp" maxlength="80" placeholder="Catatan (opsional)"/>
        <button class="tg-btn primary" onclick="TG.addLog('${g.id}')">Catat</button></div>`;
    }
    if (g.kind === 'count' && g.log.length) {
      const logs = g.log.slice().reverse(), all = window.__tgLogAll === g.id, shown = all ? logs : logs.slice(0, 6);
      h += `<div class="tg-sec-lbl">Progres yang dicatat <small>ketuk ✎ untuk memperbaiki</small></div><div class="tg-log">` +
        shown.map(l => `<div class="tg-log-row"><span>${esc(l.date.slice(8))} ${MON3[+l.date.slice(5, 7) - 1]} · ${esc(l.note || 'progres')}</span><b>+${fmtVal(g, l.amount)}</b>` +
          (g.status === 'active' ? `<button class="tg-x" onclick="TG.logEdit('${g.id}','${l.id}')" aria-label="Edit progres">✎</button><button class="tg-x" onclick="TG.delLog('${g.id}','${l.id}')" aria-label="Hapus">✕</button>` : '') + `</div>`).join('') +
        (logs.length > 6 ? `<button class="tg-link" onclick="TG.toggleLogs('${g.id}')">${all ? 'Tampilkan lebih sedikit' : `Lihat semua (${logs.length})`}</button>` : '') + `</div>`;
    }

    if (g.history.length) {
      h += `<div class="tg-sec-lbl">Perjalanan</div><div class="tg-hist">` + g.history.slice().reverse().map(x => `<div class="tg-hist-item"><div class="tg-hist-v">Versi ${x.version}</div>
        <div class="tg-hist-t">${esc(x.summary)}</div><div class="tg-hist-m">${esc(x.when)}${x.reason ? ' · ' + esc(x.reason) : ''}</div></div>`).join('') +
        `<div class="tg-hist-nara">Menyesuaikan target itu bukan gagal. Itu tanda kamu mengenal dirimu lebih baik.</div></div>`;
    }

    h += `<div class="tg-actions">`;
    if (g.status === 'active') h += `<button class="tg-btn" onclick="TG.editOpen('${g.id}')">Ubah target</button><button class="tg-btn danger" onclick="TG.archiveOpen('${g.id}')">Arsipkan</button>`;
    h += `</div><div id="tg-detail-extra"></div>`;
    body.innerHTML = h;
    if (focusLog) setTimeout(() => { const el = $('tg-log-amt'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 400);
  }

  function openDetail(id, focusLog) { renderDetail(id, focusLog); openSheet('tg-detail'); }

  function addLog(id) {
    const amt = parseFloat(String($('tg-log-amt').value).replace(/\./g, '').replace(',', '.'));
    if (!(amt > 0)) { toast('Isi jumlahnya dulu ya'); return; }
    const d = read(), g = findGoal(d, id); if (!g) return;
    g.log.push({ id: uid('l_'), date: dayKey(), amount: amt, note: ($('tg-log-note').value || '').trim().slice(0, 80) });
    afterProgress(d, g); renderSection(); renderDetail(id);
    if (g.status === 'active') toast('Progres tercatat! (◕‿◕✿)');
  }
  function delLog(id, lid) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    g.log = g.log.filter(l => l.id !== lid); afterProgress(d, g); renderSection(); renderDetail(id);
  }

  // ── edit progres yang sudah dicatat ──
  function logEdit(id, lid) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    const l = g.log.find(x => x.id === lid); if (!l) return;
    $('tg-detail-extra').innerHTML = `<div class="tg-edit tone-${areaOf(g.area).tone}"><div class="tg-edit-t">Perbaiki progres</div>
      <div class="tg-f"><label>Jumlah (${esc(g.unit)})</label><input id="tg-le-amt" class="tg-inp" inputmode="decimal" value="${l.amount}"/></div>
      <div class="tg-f"><label>Tanggal</label><input id="tg-le-date" class="tg-inp" type="date" value="${esc(l.date)}"/></div>
      <div class="tg-f"><label>Catatan</label><input id="tg-le-note" class="tg-inp" maxlength="80" value="${esc(l.note || '')}"/></div>
      <div class="tg-actions"><button class="tg-btn" onclick="TG.openDetail('${id}')">Batal</button><button class="tg-btn primary" onclick="TG.logSave('${id}','${lid}')">Simpan perbaikan</button></div></div>`;
    $('tg-detail-extra').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function logSave(id, lid) {
    const amt = parseFloat(String($('tg-le-amt').value).replace(/\./g, '').replace(',', '.'));
    const date = $('tg-le-date').value;
    if (!(amt > 0)) { toast('Isi jumlahnya dulu ya'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Pilih tanggalnya dulu ya'); return; }
    const d = read(), g = findGoal(d, id); if (!g) return;
    const l = g.log.find(x => x.id === lid); if (!l) return;
    l.amount = amt; l.date = date; l.note = ($('tg-le-note').value || '').trim().slice(0, 80);
    afterProgress(d, g); renderSection(); renderDetail(id); toast('Progres diperbaiki');
  }

  // ── ubah target = VERSI BARU (atau koreksi salah ketik tanpa versi baru) ──
  function editOpen(id) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    const start = Math.max(g.startMonth, g.year === T().y ? T().m : g.startMonth);
    const defFix = g.history.length === 0 && (g.log.length === 0 || Date.now() - (g.createdAt || 0) < 3 * 86400000);
    $('tg-detail-extra').innerHTML = `<div class="tg-edit tone-${areaOf(g.area).tone}"><div class="tg-edit-t">Ubah target</div>
      <div class="tg-f"><label>Jenis perubahan</label><div class="tg-chips" id="tg-e-mode">
        <button class="tg-chip ${defFix ? 'on' : ''}" data-m="fix" onclick="TG.pickEditMode(this)">Koreksi salah ketik</button>
        <button class="tg-chip ${defFix ? '' : 'on'}" data-m="change" onclick="TG.pickEditMode(this)">Perubahan rencana</button></div></div>
      <div class="tg-note" id="tg-e-modenote">${defFix ? 'Koreksi: langsung diperbaiki, tidak dicatat sebagai versi baru di Perjalanan.' : 'Perubahan rencana: jadi versi baru. Bulan yang sudah lewat tidak berubah dan versi lama tersimpan di Perjalanan.'}</div>
      <div class="tg-f"><label>Targetnya apa?</label><input id="tg-e-title" class="tg-inp" maxlength="100" value="${esc(g.title)}"/></div>
      ${g.kind === 'count' ? `<div class="tg-f"><label>Angka target (${esc(g.unit)})</label><input id="tg-e-target" class="tg-inp" inputmode="decimal" value="${g.target}"/></div>
        <div class="tg-f"><label>Ritme sisa bulan</label><div class="tg-chips" id="tg-e-rh">${RHYTHMS.map(r => `<button class="tg-chip ${g.rhythm === r.id ? 'on' : ''}" data-r="${r.id}" onclick="TG.pickEditRhythm(this)">${r.label}</button>`).join('')}</div></div>` : ''}
      <div class="tg-f"><label>Selesai paling lambat</label><select id="tg-e-end" class="tg-inp">${MONTHS.map((mm, m) => m < start ? '' : `<option value="${m}" ${g.endMonth === m ? 'selected' : ''}>${mm} ${g.year}</option>`).join('')}</select></div>
      <div class="tg-f"><label>Kenapa berubah? <i>(opsional)</i></label><input id="tg-e-reason" class="tg-inp" maxlength="120" placeholder="mis. jadwal kerja berubah"/></div>
      <div class="tg-actions"><button class="tg-btn" onclick="TG.openDetail('${g.id}')">Batal</button><button class="tg-btn primary" onclick="TG.editSave('${g.id}')">Simpan</button></div></div>`;
    $('tg-detail-extra').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function pickEditMode(btn) {
    document.querySelectorAll('#tg-e-mode .tg-chip').forEach(b => b.classList.remove('on')); btn.classList.add('on');
    const n = $('tg-e-modenote');
    if (n) n.textContent = btn.dataset.m === 'fix' ? 'Koreksi: langsung diperbaiki, tidak dicatat sebagai versi baru di Perjalanan.' : 'Perubahan rencana: jadi versi baru. Bulan yang sudah lewat tidak berubah dan versi lama tersimpan di Perjalanan.';
  }
  function pickEditRhythm(btn) { document.querySelectorAll('#tg-e-rh .tg-chip').forEach(b => b.classList.remove('on')); btn.classList.add('on'); }

  function editSave(id) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    const t = T();
    const title = ($('tg-e-title').value || '').trim() || g.title;
    const endMonth = +$('tg-e-end').value;
    const reason = ($('tg-e-reason').value || '').trim();
    const rhEl = document.querySelector('#tg-e-rh .tg-chip.on');
    const rhythm = rhEl ? rhEl.dataset.r : g.rhythm;
    let newTarget = g.target;
    if (g.kind === 'count') {
      newTarget = Number(String($('tg-e-target').value).replace(',', '.')) || 0;
      if (!(newTarget > 0)) { toast('Isi angka targetnya dulu ya'); return; }
    }
    const modeEl = document.querySelector('#tg-e-mode .tg-chip.on');
    const isFix = !!modeEl && modeEl.dataset.m === 'fix';
    if (isFix) {
      // KOREKSI salah ketik: perbaiki langsung, tanpa versi baru. Rencana dihitung ulang dari awal.
      if (endMonth < g.startMonth) { toast('Bulan selesai tidak boleh sebelum bulan mulai'); return; }
      g.title = title; g.endMonth = endMonth; g.rhythm = rhythm;
      if (g.kind === 'count') {
        g.target = newTarget;
        for (let m = 0; m < 12; m++) g.months[m].plan = 0;
        distribute(newTarget, g.startMonth, endMonth, rhythm).forEach((v, i) => { g.months[g.startMonth + i].plan = v; });
      } else {
        for (let m = endMonth + 1; m < 12; m++) { g.months[m].milestone = ''; g.months[m].plan = 0; g.months[m].done = false; }
      }
      g.smart = Object.assign({}, g.smart, { s: title, m: g.kind === 'count' ? `${nf(g.target)} ${g.unit}` : g.smart.m, t: `Sampai ${MONTHS[endMonth]} ${g.year}` });
      afterProgress(d, g); write(d);
      renderSection(); renderDetail(id); toast('Koreksi tersimpan');
      return;
    }
    const from = g.year === t.y ? Math.max(g.startMonth, t.m) : g.year > t.y ? g.startMonth : g.endMonth + 1;
    if (g.year < t.y) { toast('Target tahun lalu tidak bisa diubah'); return; }
    if (endMonth < from) { toast('Bulan selesai harus dari bulan ini atau sesudahnya'); return; }

    const achieved = totalActual(g);
    const changes = [];
    if (title !== g.title) changes.push(`judul "${g.title}" → "${title}"`);
    if (g.kind === 'count' && newTarget !== g.target) changes.push(`target ${nf(g.target)} → ${nf(newTarget)} ${g.unit}`);
    if (endMonth !== g.endMonth) changes.push(`selesai ${MONTHS[g.endMonth]} → ${MONTHS[endMonth]}`);
    if (rhythm !== g.rhythm) changes.push(`ritme ${g.rhythm} → ${rhythm}`);
    if (!changes.length) { toast('Belum ada yang berubah'); return; }

    g.history.push({
      version: g.version, at: Date.now(), reason,
      when: `${t.d} ${MON3[t.m]} ${t.y}`,
      summary: `${changes.join(', ')}. Progres saat itu: ${progressText(g)}.`,
      snapshot: { title: g.title, target: g.target, endMonth: g.endMonth, rhythm: g.rhythm, months: JSON.parse(JSON.stringify(g.months)) },
    });
    g.version++; g.title = title; g.endMonth = endMonth; g.rhythm = rhythm;
    if (g.kind === 'count') {
      g.target = newTarget;
      // bulan lalu mengikuti kenyataan; sisa target dibagi ke bulan yang tersisa
      for (let m = g.startMonth; m < from; m++) g.months[m].plan = actualIn(g, m);
      for (let m = from; m < 12; m++) g.months[m].plan = 0;
      // yang sudah tercapai SEBELUM bulan ini mengurangi sisa; progres bulan ini tetap dihitung terhadap rencana bulan ini
      let before = 0; for (let m = g.startMonth; m < from; m++) before += actualIn(g, m);
      const remaining = Math.max(0, newTarget - before);
      distribute(remaining, from, endMonth, rhythm).forEach((v, i) => { g.months[from + i].plan = v; });
    } else {
      for (let m = endMonth + 1; m < 12; m++) { g.months[m].milestone = ''; g.months[m].plan = 0; g.months[m].done = false; }
    }
    g.smart = Object.assign({}, g.smart, { s: title, m: g.kind === 'count' ? `${nf(g.target)} ${g.unit}` : g.smart.m, t: `Sampai ${MONTHS[endMonth]} ${g.year}` });
    afterProgress(d, g); write(d);
    renderSection(); renderDetail(id); toast(`Target diperbarui (versi ${g.version})`);
  }

  function archiveOpen(id) {
    $('tg-detail-extra').innerHTML = `<div class="tg-edit"><div class="tg-edit-t">Arsipkan target ini?</div>
      <div class="tg-note">Targetnya tidak dihapus. Perjalanan dan progresnya tetap tersimpan.</div>
      <div class="tg-f"><label>Alasan <i>(opsional)</i></label><input id="tg-arch-reason" class="tg-inp" maxlength="120" placeholder="mis. prioritas berubah"/></div>
      <div class="tg-actions"><button class="tg-btn" onclick="TG.openDetail('${id}')">Batal</button><button class="tg-btn danger" onclick="TG.archiveSave('${id}')">Arsipkan</button></div></div>`;
    $('tg-detail-extra').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function archiveSave(id) {
    const d = read(), g = findGoal(d, id); if (!g) return;
    g.status = 'archived'; g.archivedAt = Date.now(); g.archiveReason = ($('tg-arch-reason').value || '').trim();
    write(d); closeSheet(); renderSection(); toast('Target diarsipkan. Perjalananmu tetap tersimpan.');
  }

  // ═════════ API PUBLIK UNTUK HTML ═════════
  window.TG = {
    openNew, openDetail, addExtra, toggleExtra, delExtra, toggleStep, addLog, delLog, editOpen, editSave, archiveOpen, archiveSave, pickEditRhythm,
    render: renderNew,
    closeSheets: function () { closeSheet(); },
    toggleArch: function () { window.__tgArch = !window.__tgArch; renderSection(); },
    setYear: function (y) { NEW.year = y; renderNew(); },
    setText: function (v) { NEW.text = v; },
    addExample: function (e) { NEW.text = (NEW.text ? NEW.text.replace(/[\s,]+$/, '') + ', ' : '') + e.toLowerCase(); renderNew(); },
    toggleThink: function () { NEW.hint = NEW.hint === 'open' ? null : 'open'; renderNew(); },
    addArea: function (id) { const a = areaOf(id); NEW.text = (NEW.text ? NEW.text.trimEnd() + '\n' : '') + a.label.split(' / ')[0] + ': '; renderNew(); const ta = $('tg-text'); if (ta) { ta.focus(); ta.placeholder = HINTS[id]; } },
    parse: parseText,
    addManual: function () { if (!NEW) NEW = freshNew(); NEW.goals.push(blankGoal()); NEW.step = 2; NEW.open = NEW.goals.length - 1; NEW.err = ''; renderNew(); if (!$('sheet-tg-new').classList.contains('open')) openSheet('tg-new'); },
    back: function () { NEW.step = 1; renderNew(); },
    setStep: function (s) { NEW.step = s; renderNew(); },
    toggle: function (i) { NEW.open = NEW.open === i ? -1 : i; renderNew(); },
    remove: function (i) { NEW.goals.splice(i, 1); NEW.open = Math.min(NEW.open, NEW.goals.length - 1); if (!NEW.goals.length) NEW.step = 1; renderNew(); },
    set: function (i, k, v) { const g = NEW.goals[i]; if (!g) return; if (k === 'endMonth') g.endMonth = +v; else g[k] = v; if (k === 'title') { const el = document.querySelectorAll('.tg-gc-t')[i]; if (el) el.textContent = v || 'Target tanpa judul'; } },
    answer: function (i, qi, oi) { const g = NEW.goals[i]; const q = g.questions[qi]; applyAnswer(g, q.key, q.options[oi]); g.questions.splice(qi, 1); renderNew(); },
    rhythm: function (i, r) { NEW.goals[i].rhythm = r; renderNew(); },
    stepText: function (i, m, v) { const g = NEW.goals[i]; const s = g.steps.find(x => x.month === m); if (s) s.text = v.slice(0, 90); },
    approve, toPreview, logEdit, logSave, pickEditMode,
    toggleLogs: function (id) { window.__tgLogAll = window.__tgLogAll === id ? null : id; renderDetail(id); },
    _read: read, _distribute: distribute, _series: series, _pct: pct, _pace: pace,
  };

  // render saat siap & setelah data sinkron masuk
  function start() { renderSection(); }
  window.addEventListener('inarte-sync-ready', renderSection);
  window.addEventListener('inarte-ai-change', renderSection);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 50); }); else setTimeout(start, 50);
})();
