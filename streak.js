// ============================================================
// streak.js — SATU sumber streak untuk semua halaman INARTE
// (Hari Ini, Wellness, Keuangan, Progres)
// Dimuat setelah sync.js. Menyediakan: hitungan streak (dengan hari istirahat),
// daftar tier badge, dan refresh otomatis widget streak.
// ============================================================
(function () {
  const FREEZE_MAX = 2; // hari istirahat yang boleh menjembatani hari kosong

  // Tier badge — urut naik. Satu-satunya daftar; today/progress/sidebar semua ikut ini.
  const TIERS = [
    {days:1,    badge:'🌱', title:'Tunas',      color:'moss'},
    {days:3,    badge:'🌿', title:'Tumbuh',     color:'moss'},
    {days:7,    badge:'🌳', title:'Berakar',    color:'moss'},
    {days:14,   badge:'✨', title:'Bersinar',   color:'amber'},
    {days:21,   badge:'🔥', title:'Membara',    color:'clay'},
    {days:30,   badge:'⚡', title:'Bertenaga',  color:'amber'},
    {days:50,   badge:'💎', title:'Permata',    color:'sky'},
    {days:100,  badge:'🏆', title:'Juara',      color:'amber'},
    {days:200,  badge:'🌟', title:'Bintang',    color:'amber'},
    {days:365,  badge:'👑', title:'Mahkota',    color:'gold'},
    {days:500,  badge:'🔱', title:'Legendaris', color:'gold'},
    {days:750,  badge:'🌌', title:'Kosmik',     color:'gold'},
    {days:1000, badge:'✴️', title:'Abadi',      color:'gold'},
  ];

  // Kunci tanggal LOKAL (YYYY-MM-DD), bukan UTC — supaya jam 00.00–07.00 WIB tidak masih dianggap kemarin
  function dk(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function readJSON(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }

  function isDayActive(dateStr) {
    const logs = readJSON('inarte_logs') || {};
    if (logs[dateStr] && logs[dateStr].logged) return true;
    const day = readJSON('inarte_day_' + dateStr);
    if (day && (day.water > 0 || day.mood || (day.meals && day.meals.length) || (day.habits && day.habits.length) || (day.moves && day.moves.length))) return true;
    const w = readJSON('inarte_wellness_' + dateStr);
    if (w && (w.sleepHrs || (w.emotions && w.emotions.length) || w.journalText)) return true;
    return false;
  }

  // Streak sampai hari ini. Hari ini belum diisi → tidak memutus, hanya dilewati.
  // Hari kosong dijembatani hari istirahat HANYA kalau setelahnya masih ada hari aktif.
  function calc() {
    const today = dk(new Date());
    const d = new Date();
    let streak = 0, freezeUsed = 0, pending = 0;
    while (streak < 2000) {
      const k = dk(d);
      if (isDayActive(k)) { streak++; freezeUsed += pending; pending = 0; }
      else if (k !== today) { if (++pending > FREEZE_MAX) break; }
      d.setDate(d.getDate() - 1);
    }
    return { streak, freezeUsed };
  }

  function tierFor(days) {
    let cur = null;
    for (const t of TIERS) { if (days >= t.days) cur = t; else break; }
    return cur;
  }

  // Update semua widget streak yang ada di halaman ini
  function refresh() {
    try {
      const r = calc();
      const t = tierFor(r.streak);
      const bi = document.getElementById('ds-streak-badge');
      const ni = document.getElementById('ds-streak-num');
      if (bi) bi.textContent = t ? t.badge : '🌱';
      if (ni) ni.textContent = r.streak;
      window.dispatchEvent(new CustomEvent('inarte-streak-updated', { detail: r }));
      return r;
    } catch (e) { console.warn('streak refresh:', e); }
  }

  window.InarteStreak = { calc, tiers: TIERS, tierFor, refresh, isDayActive, FREEZE_MAX };
  window.inarteCalcStreak = calc; // kompatibel dengan kode lama

  // Refresh otomatis: saat halaman siap, data sync masuk, balik ke tab/halaman (termasuk cache back/forward),
  // dan saat data tersimpan dari tab lain.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh); else refresh();
  window.addEventListener('inarte-sync-ready', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  window.addEventListener('storage', function (e) { if (!e.key || /^inarte_(logs|day_|wellness_)/.test(e.key)) refresh(); });
})();
