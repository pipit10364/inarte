// ============================================================
// ai-consent.js — peringatan Nara sebelum memakai fitur AI + tombol "sudahi"
// Fitur yang mengirim tulisan ke Gemini: 'target' (target dengan Nara), 'grammar' (bantuan English di jurnal).
// Persetujuan disimpan per fitur di dalam inarte_goals.ai (ikut tersinkron antar perangkat).
// MENGHENTIKAN fitur hanya mematikan AI-nya: target & jurnal yang sudah ada TIDAK dihapus.
// ============================================================
(function () {
  'use strict';

  const KEY = 'inarte_goals';
  // Ganti ke 'paid' jika memakai Gemini API berbayar, LALU naikkan NOTICE_V agar semua pengguna ditanya ulang.
  const AI_TIER = 'free';
  const NOTICE_V = 1;

  const FEATURES = {
    target:  { name: 'target dengan Nara', intro: 'Aku bantu menyusun target dari tulisanmu.', stopLabel: 'Sudahi pakai Nara untuk target' },
    grammar: { name: 'bantuan grammar',    intro: 'Aku bantu mengecek tulisan jurnalmu.',      stopLabel: 'Sudahi pakai grammar' },
  };

  const $ = id => document.getElementById(id);
  const toast = m => { if (typeof showToast === 'function') showToast(m); };

  function readBlob() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = { v: 1, goals: [], extras: {}, reviews: {}, updatedAt: 0 };
    if (!d.ai || typeof d.ai !== 'object') d.ai = {};
    return d;
  }
  function writeBlob(d) {
    d.updatedAt = Date.now();
    sv(KEY, d);
    if (window.InarteSync && InarteSync.pushGoals) InarteSync.pushGoals();
  }
  function state(f) { return (readBlob().ai[f]) || {}; }
  function isOn(f) { const s = state(f); return s.on === true && s.v === NOTICE_V; }
  function patch(f, obj) { const d = readBlob(); d.ai[f] = Object.assign({}, d.ai[f] || {}, obj); writeBlob(d); }
  function changed(f) { window.dispatchEvent(new CustomEvent('inarte-ai-change', { detail: { feature: f, on: isOn(f) } })); }

  function tierNote() {
    return AI_TIER === 'paid' ? 'Diproses AI (Gemini).' : 'Diproses AI (Gemini versi gratis). Hindari hal yang sangat pribadi atau rahasia.';
  }

  function points() {
    if (AI_TIER === 'paid') return [
      'Fitur ini memakai AI <b>Gemini dari Google</b>. Tulisanmu dikirim ke sana hanya saat kamu menekan tombolnya.',
      'Pada layanan berbayar, Google menyatakan data ini <b>tidak dipakai untuk melatih model mereka</b>.',
      'Tetap sebaiknya jangan menulis rahasia pekerjaan atau data orang lain.',
      'Kamu bisa berhenti kapan saja. <b>Target dan jurnalmu tetap tersimpan</b> di akunmu.',
      'Tulisan yang sudah terkirim tidak bisa kutarik kembali dari Google.',
    ];
    return [
      'Fitur ini memakai AI <b>Gemini dari Google, versi gratis</b>. Tulisanmu dikirim ke sana saat kamu menekan tombolnya.',
      'Di versi gratis, Google <b>bisa memakai tulisan itu untuk memperbaiki produk mereka</b>, dan sebagian bisa dibaca peninjau manusia.',
      'Jadi sebaiknya jangan tulis hal yang sangat pribadi, rahasia pekerjaan, atau data orang lain.',
      'Kamu bisa berhenti kapan saja. <b>Target dan jurnalmu tetap tersimpan</b> di akunmu.',
      'Tulisan yang sudah terkirim tidak bisa kutarik kembali dari Google.',
    ];
  }

  let PENDING = null;
  function renderNotice() {
    const body = $('ai-notice-body'); if (!body || !PENDING) return;
    const F = FEATURES[PENDING.f];
    body.innerHTML =
      `<div class="tg-nara"><span class="tg-nara-face" data-nara="soft"></span><div class="tg-nara-bub">Sebelum mulai, aku mau jujur dulu ya. ${F.intro}</div></div>` +
      `<ul class="ai-points">${points().map(p => `<li>${p}</li>`).join('')}</ul>` +
      `<div class="tg-actions ai-actions"><button class="tg-btn primary" onclick="AIC.accept()">Mengerti, lanjut</button>` +
      (PENDING.opts.manual ? `<button class="tg-btn" onclick="AIC.manual()">Tambah manual tanpa AI</button>` : '') +
      `<button class="tg-link" onclick="AIC.decline()">Tidak dulu</button></div>`;
    if (window.InarteNara) InarteNara.upgrade(body);
  }

  window.AIC = {
    isOn, state, patch, tierNote,
    featureLabel: f => FEATURES[f].stopLabel,
    // Jalankan onYes() bila sudah disetujui; kalau belum, tampilkan peringatan Nara dulu.
    gate: function (f, onYes, opts) {
      if (isOn(f)) { onYes(); return; }
      PENDING = { f, onYes, opts: opts || {} };
      renderNotice(); openSheet('ai-notice');
    },
    accept: function () {
      if (!PENDING) return;
      const { f, onYes } = PENDING; PENDING = null;
      patch(f, { on: true, v: NOTICE_V, at: Date.now(), tier: AI_TIER });
      closeSheet(true); changed(f);
      setTimeout(onYes, 60);
    },
    manual: function () {
      if (!PENDING) return;
      const cb = PENDING.opts.manual; PENDING = null; closeSheet(true);
      setTimeout(cb, 60);
    },
    decline: function () { PENDING = null; closeSheet(); },
    // "Sudahi": hanya mematikan AI. Data target & jurnal TIDAK dihapus.
    stop: function (f) {
      const F = FEATURES[f];
      if (!confirm(`Berhenti memakai ${F.name}?\n\nTarget dan jurnal yang sudah ada tetap tersimpan. Tulisan yang sudah terkirim ke Gemini tidak bisa ditarik kembali.`)) return;
      patch(f, { on: false, stoppedAt: Date.now() });
      changed(f); toast('Sudah berhenti. Datamu tetap aman.');
    },
  };
})();
