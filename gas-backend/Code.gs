/**
 * SPKRT 1613 — Apps Script REST API Backend
 * Paste seluruh isi file ini ke Code.gs di Google Apps Script.
 * Deploy sebagai Web App:
 *   - Execute as: Me
 *   - Who has access: Anyone
 * Lalu salin URL /exec ke VITE_APPS_SCRIPT_URL di Vercel / .env
 */

const CONFIG = {
  SPREADSHEET_ID: '1w4Ux_C6PclxqyZEndSu9WCRYcBZtuDr7oEhqzHDTSco',
  PHOTO_FOLDER_ID: '157IqO1O10pY8cekK-8IJqNij-uPPrelA',
  PHOTO_FOLDER_NAME: 'Foto_Kunjungan_SPKRT_1613',
  SHEETS: {
    USER: 'User',
    ALOKASI: 'Alokasi',
    SAMPEL: 'Daftar Sampel',
    JADWAL: 'Jadwal',
    KUNJUNGAN: 'Form Kunjungan Petugas',
    PROFIL: 'Form Data Profile Sampel',
    REF_PROFIL: 'Referensi Data Profile',
    KOMODITAS: 'Form Rekap Komoditas Sampel'
  }
};

const KUNJUNGAN_HEADERS = [
  'ID Log',
  'Timestamp',
  'Email Petugas',
  'Nama Petugas',
  'Role',
  'Nama PPL yang Diawasi',
  'ID Sampel',
  'ID Jadwal',
  'Periode',
  'Kerjaan',
  'Target Mulai',
  'Target Selesai',
  'Status Jadwal',
  'Link Foto',
  'Latitude',
  'Longitude',
  'Catatan / Kendala'
];

const KOMODITAS_HEADERS = [
  'Timestamp',
  'Triwulan',
  'Email PPL',
  'ID Sampel',
  'ID Profil',
  'Kelompok Kuesioner',
  'Kode Ada',
  'Kode Tidak Ada',
  'Rasio Ada'
];

const SPKRT_CACHE_TTL_SEC = 600;
const SPKRT_REF_CACHE_TTL_SEC = 21600; // 6 jam untuk Referensi Data Profile
const SPKRT_CACHE_PREFIX = 'spkrt_init_';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'SPKRT 1613 API', status: 'running' });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();

    if (action === 'login') {
      return jsonResponse(loginUser(body.email, body.password));
    }
    if (action === 'getInitialData') {
      const data = getInitialData(body.user || {}, !!body.forceRefresh);
      return jsonResponse({ ok: true, data });
    }
    if (action === 'saveKunjungan') {
      return jsonResponse(saveKunjungan(body.payload || {}));
    }
    if (action === 'saveProfil') {
      return jsonResponse(saveProfil(body.payload || {}));
    }
    if (action === 'saveKomoditasBatch') {
      return jsonResponse(saveKomoditasBatch(body.items || [], body.meta || {}));
    }

    return jsonResponse({ ok: false, message: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, message: (err && err.message) || String(err) });
  }
}

function getSS() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

const SPKRT_DATA_VER_KEY = 'spkrt_data_ver';

function getDataVersion() {
  try {
    return CacheService.getScriptCache().get(SPKRT_DATA_VER_KEY) || '1';
  } catch (e) {
    return '1';
  }
}

function getCacheKeyForUser(user) {
  const role = String((user && user.role) || 'guest').trim().toUpperCase();
  const email = String((user && user.email) || 'all').trim().toLowerCase();
  const ver = getDataVersion();
  return role === 'ADMIN'
    ? `${SPKRT_CACHE_PREFIX}v${ver}_ADMIN`
    : `${SPKRT_CACHE_PREFIX}v${ver}_${role}_${email}`;
}

function invalidateInitialDataCache() {
  try {
    // Naikkan versi cache sehingga cache Admin, PML, dan PPL otomatis ikut ter-reset semua
    CacheService.getScriptCache().put(SPKRT_DATA_VER_KEY, String(Date.now()), SPKRT_CACHE_TTL_SEC * 6);
  } catch (e) {}
}

function normalizeProbeStatusStrict(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'ada' || s === 'dicentang' || s === 'ya' || s === '1') return 'Ada';
  return 'Tidak Ada';
}

function ensureHeaders(sh, expectedHeaders) {
  const lastCol = Math.max(sh.getLastColumn(), expectedHeaders.length);
  const current = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(h => String(h).trim());
  if (current.every(h => !h)) {
    sh.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    return expectedHeaders;
  }
  return current.filter(Boolean);
}

function getSheetObjects(sheetName) {
  const sh = getSS().getSheetByName(sheetName);
  if (!sh) return [];
  const data = sh.getDataRange().getDisplayValues();
  if (data.length < 2) return [];
  const headers = data[0].map(h => String(h).trim());
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    if (data[i].every(cell => cell === '' || cell === null)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = data[i][idx];
    });
    rows.push(obj);
  }
  return rows;
}

function parseSheetDate(val) {
  const raw = String(val || '').trim();
  if (!raw) return null;
  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
  const d = new Date(raw.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

function getStatusJadwal(visitDateStr, startStr, endStr) {
  const s = parseSheetDate(startStr);
  const e = parseSheetDate(endStr);
  const v = parseSheetDate(visitDateStr);
  if (!s || !e || !v) return 'Sesuai Jadwal';
  v.setHours(0, 0, 0, 0);
  s.setHours(0, 0, 0, 0);
  e.setHours(0, 0, 0, 0);
  if (v < s) return 'Lebih Awal';
  if (v > e) return 'Terlambat';
  return 'Tepat Waktu';
}

function loginUser(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  if (!cleanEmail || !cleanPass) {
    return { ok: false, message: 'Email dan password wajib diisi.' };
  }

  const users = getSheetObjects(CONFIG.SHEETS.USER);
  const found = users.find(u => String(u['Email'] || '').trim().toLowerCase() === cleanEmail);
  if (!found) {
    return { ok: false, message: 'Email tidak ditemukan di sheet User.' };
  }

  const savedPass = String(found['Password'] || '').trim();
  if (!savedPass) {
    return { ok: false, message: 'Password akun ini belum diatur di sheet User. Hubungi Admin.' };
  }
  if (savedPass !== cleanPass) {
    return { ok: false, message: 'Password salah.' };
  }

  return {
    ok: true,
    user: {
      sobatId: String(found['SOBAT ID'] || '').trim(),
      nama: String(found['Nama Lengkap'] || '').trim(),
      role: String(found['Role'] || 'PPL').trim(),
      email: String(found['Email'] || '').trim().toLowerCase()
    }
  };
}

function getOrCreatePhotoFolder() {
  if (CONFIG.PHOTO_FOLDER_ID) {
    return DriveApp.getFolderById(CONFIG.PHOTO_FOLDER_ID);
  }
  const folders = DriveApp.getFoldersByName(CONFIG.PHOTO_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CONFIG.PHOTO_FOLDER_NAME);
}

function savePhotoBase64(dataUrl, fileName) {
  if (!dataUrl || !dataUrl.includes(',')) return '';
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const blob = Utilities.newBlob(Utilities.base64Decode(parts[1]), mime, fileName);
  const folder = getOrCreatePhotoFolder();
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function getInitialData(user, forceRefresh) {
  const cache = CacheService.getScriptCache();
  const cacheKey = getCacheKeyForUser(user);

  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      try { return JSON.parse(cached); } catch (e) {}
    }
  }

  const alokasi = getSheetObjects(CONFIG.SHEETS.ALOKASI);
  const sampel = getSheetObjects(CONFIG.SHEETS.SAMPEL);
  const jadwal = getSheetObjects(CONFIG.SHEETS.JADWAL)
    .filter(j => String(j['Tampilkan'] || '').trim().toLowerCase() === 'iya');
  const kunjungan = getSheetObjects(CONFIG.SHEETS.KUNJUNGAN);
  const profil = getSheetObjects(CONFIG.SHEETS.PROFIL);
  const refCacheKey = SPKRT_CACHE_PREFIX + 'REF_PROFIL';
  let refProfil = [];
  const cachedRef = cache.get(refCacheKey);
  if (cachedRef && !forceRefresh) {
    try { refProfil = JSON.parse(cachedRef); } catch (e) { refProfil = []; }
  }
  if (!refProfil.length) {
    refProfil = getSheetObjects(CONFIG.SHEETS.REF_PROFIL);
    try {
      const refJson = JSON.stringify(refProfil);
      if (refJson.length < 95000) cache.put(refCacheKey, refJson, SPKRT_REF_CACHE_TTL_SEC);
    } catch (e) {}
  }
  const komoditas = getSheetObjects(CONFIG.SHEETS.KOMODITAS).map(c => ({
    ...c,
    'Status Probing': normalizeProbeStatusStrict(c['Status Probing'])
  }));

  const sobat = String(user.sobatId || '').trim();
  const role = String(user.role || '').trim().toUpperCase();
  const email = String(user.email || '').trim().toLowerCase();

  let myAlokasi = alokasi;
  if (role === 'PPL') {
    myAlokasi = alokasi.filter(a =>
      String(a['SOBAT ID PPL'] || '').trim() === sobat ||
      String(a['PPL'] || '').trim().toLowerCase() === String(user.nama || '').trim().toLowerCase()
    );
  } else if (role === 'PML') {
    myAlokasi = alokasi.filter(a =>
      String(a['SOBAT ID PML'] || '').trim() === sobat ||
      String(a['PML'] || '').trim().toLowerCase() === String(user.nama || '').trim().toLowerCase()
    );
  }

  const allowedWilayah = new Set(myAlokasi.map(a => String(a['ID Wilayah'] || '').trim()));
  const mySampel = role === 'ADMIN'
    ? sampel
    : sampel.filter(s => allowedWilayah.has(String(s['ID Wilayah'] || '').trim()));

  const mySampelIds = new Set(mySampel.map(s => String(s['ID Sampel'] || '').trim()));

  const myKunjungan = role === 'ADMIN'
    ? kunjungan
    : kunjungan.filter(k =>
        String(k['Email Petugas'] || '').trim().toLowerCase() === email ||
        mySampelIds.has(String(k['ID Sampel'] || '').trim())
      );

  const myProfil = role === 'ADMIN'
    ? profil
    : profil.filter(p =>
        String(p['Email PPL'] || '').trim().toLowerCase() === email ||
        mySampelIds.has(String(p['ID Sampel'] || '').trim())
      );

  const myKomoditas = role === 'ADMIN'
    ? komoditas
    : komoditas.filter(c =>
        String(c['Email PPL'] || '').trim().toLowerCase() === email ||
        mySampelIds.has(String(c['ID Sampel'] || '').trim())
      );

  const toTs = (row, idKey) => {
    const t = Date.parse(String(row['Timestamp'] || '').replace(' ', 'T'));
    if (!isNaN(t)) return t;
    const digits = String((idKey && row[idKey]) || '').replace(/\D/g, '');
    return digits ? Number(digits.slice(0, 14)) : 0;
  };

  myKunjungan.sort((a, b) => toTs(b, 'ID Log') - toTs(a, 'ID Log'));
  myProfil.sort((a, b) => toTs(b, 'ID Profil') - toTs(a, 'ID Profil'));
  myKomoditas.sort((a, b) => toTs(b, 'ID Log') - toTs(a, 'ID Log'));

  const result = {
    alokasi: myAlokasi,
    sampel: mySampel,
    jadwal,
    kunjungan: myKunjungan,
    profil: myProfil,
    refProfil,
    komoditas: myKomoditas,
    stats: {
      totalSampel: mySampel.length,
      totalKunjungan: myKunjungan.length,
      totalProfil: myProfil.length,
      totalKomoditas: myKomoditas.length
    }
  };

  try {
    const json = JSON.stringify(result);
    if (json.length < 95000) cache.put(cacheKey, json, SPKRT_CACHE_TTL_SEC);
  } catch (e) {}

  return result;
}

function saveKunjungan(payload) {
  if (!payload.idJadwal || !payload.idSampel || !payload.latitude || !payload.longitude || !payload.fotoBase64 || !payload.catatan) {
    throw new Error('Semua kolom kunjungan (termasuk GPS, Foto, dan Catatan) wajib diisi.');
  }

  const sh = getSS().getSheetByName(CONFIG.SHEETS.KUNJUNGAN);
  const headers = ensureHeaders(sh, KUNJUNGAN_HEADERS);
  const idLog = 'KJ-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMddHHmmss');
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const linkFoto = savePhotoBase64(payload.fotoBase64, `${idLog}_${payload.idSampel}.jpg`);
  const jadwalList = getSheetObjects(CONFIG.SHEETS.JADWAL);
  const jdw = jadwalList.find(j => String(j['ID Jadwal'] || '').trim() === String(payload.idJadwal || '').trim()) || {};
  const statusJadwal = getStatusJadwal(todayStr, jdw['Tanggal Mulai'], jdw['Tanggal Selesai']);

  const record = {
    'ID Log': idLog,
    'Timestamp': nowStr,
    'Email Petugas': payload.emailPetugas || '',
    'Nama Petugas': payload.namaPetugas || '',
    'Role': payload.role || '',
    'Nama PPL yang Diawasi': payload.namaPplDiawasi || payload.namaPetugas || '',
    'ID Sampel': payload.idSampel || '',
    'ID Jadwal': payload.idJadwal || '',
    'Periode': jdw['Periode'] || '',
    'Kerjaan': jdw['Kerjaan'] || '',
    'Target Mulai': jdw['Tanggal Mulai'] || '',
    'Target Selesai': jdw['Tanggal Selesai'] || '',
    'Status Jadwal': statusJadwal,
    'Link Foto': linkFoto,
    'Latitude': payload.latitude || '',
    'Longitude': payload.longitude || '',
    'Catatan / Kendala': payload.catatan || ''
  };

  const row = headers.map(h => (h in record ? record[h] : ''));
  sh.appendRow(row);
  invalidateInitialDataCache();
  try {
    CacheService.getScriptCache().remove(getCacheKeyForUser({ role: payload.role, email: payload.emailPetugas }));
  } catch (e) {}
  return { ok: true, idLog, statusJadwal, linkFoto };
}

function saveProfil(payload) {
  if (!payload.idSampel || !payload.namaKrt) {
    throw new Error('Sampel dan Nama Kepala Rumah Tangga wajib diisi.');
  }

  const sh = getSS().getSheetByName(CONFIG.SHEETS.PROFIL);
  const idProfil = 'PRF-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMddHHmmss');
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

  const row = [
    idProfil,
    payload.idSampel || '',
    payload.emailPpl || '',
    payload.namaPpl || '',
    payload.triwulan || 'Triwulan I',
    nowStr,
    payload.namaKrt || '',
    Number(payload.bayi || 0),
    Number(payload.balita || 0),
    Number(payload.sd || 0),
    Number(payload.smpSma || 0),
    Number(payload.kuliah || 0),
    Number(payload.perempuan10 || 0),
    Number(payload.lakiDewasa || 0),
    Number(payload.lansia || 0),
    payload.adaBekerja || 'Tidak',
    payload.buruh || 'Tidak',
    payload.pengusaha || 'Tidak',
    payload.artMakan || 'Tidak',
    payload.angkutanPribadi || 'Tidak',
    payload.angkutanUmum || 'Tidak',
    payload.pesanAngkutanOnline || 'Tidak',
    payload.statusTempatTinggal || 'Milik sendiri',
    payload.jenisLantai || 'Keramik/marmer/ubin',
    payload.atapBukanBeton || 'Tidak',
    payload.dindingBukanTembok || 'Tidak',
    payload.tanahHakMilik || 'Tidak',
    payload.bangunanCampuran || 'Tidak',
    payload.luas100 || 'Tidak',
    payload.airKemasan || 'Tidak',
    payload.leding || 'Tidak',
    payload.sumur || 'Tidak',
    payload.airHujan || 'Tidak',
    payload.airBeli || 'Tidak',
    payload.listrik || 'PLN prabayar (token)',
    payload.bahanBakar || 'LPG/gas kota',
    payload.asetMobil || 'Tidak',
    payload.asetMotor || 'Tidak',
    payload.asetPerahu || 'Tidak',
    payload.asetSepeda || 'Tidak',
    payload.asetAc || 'Tidak',
    payload.asetLemariEs || 'Tidak',
    payload.asetHp || 'Tidak',
    payload.asetTvBerbayar || 'Tidak',
    payload.asetInternet || 'Tidak',
    payload.asetLayananDigital || 'Tidak',
    payload.perjalananNonKerja || 'Tidak',
    payload.keluhanKesehatan || 'Tidak',
    payload.berobat || 'Tidak',
    payload.jaminanKesehatan || 'Pakai jaminan',
    payload.belanjaOnline || 'Tidak',
    payload.pembayaranDigital || 'Tidak'
  ];

  sh.appendRow(row);
  invalidateInitialDataCache();
  try {
    CacheService.getScriptCache().remove(getCacheKeyForUser({ role: 'PPL', email: payload.emailPpl }));
  } catch (e) {}
  return { ok: true, idProfil };
}

function saveKomoditasBatch(items, meta) {
  if (!items || !items.length) throw new Error('Daftar probing komoditas kosong.');
  const sh = getSS().getSheetByName(CONFIG.SHEETS.KOMODITAS);
  const headers = ensureHeaders(sh, KOMODITAS_HEADERS);

  const now = new Date();
  const tz = Session.getScriptTimeZone();
  const nowStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss');

  // Kelompokkan menjadi maksimal 2 baris per sampel:
  // 1 baris BL/BLp/S dan 1 baris HR/HRp/LK, kode dipisah titik koma (;)
  const groups = {};
  items.forEach(it => {
    const isHr = /HR|LK/i.test(String(it.kelompokKuesioner || '')) || /\b(HR|HRP|LK)\b/i.test(String(it.jenisKuesioner || ''));
    const kelompokClean = isHr
      ? 'Makanan, Minuman, Rokok, & Tembakau (HR / HRp / LK)'
      : 'Bukan Makanan & Sosio-Ekonomi (BL / BLp / S)';

    if (!groups[kelompokClean]) groups[kelompokClean] = { ada: [], tidakAda: [] };
    const code = String(it.kodeKomoditas || '').trim();
    if (!code) return;
    if (normalizeProbeStatusStrict(it.statusProbing) === 'Ada') {
      groups[kelompokClean].ada.push(code);
    } else {
      groups[kelompokClean].tidakAda.push(code);
    }
  });

  const rows = Object.keys(groups).map(kelompokClean => {
    const g = groups[kelompokClean];
    const total = g.ada.length + g.tidakAda.length;
    const record = {
      'Timestamp': nowStr,
      'Triwulan': (meta && meta.triwulan) || 'Triwulan I',
      'Email PPL': (meta && meta.emailPpl) || '',
      'ID Sampel': (meta && meta.idSampel) || '',
      'ID Profil': (meta && meta.idProfil) || '',
      'Kelompok Kuesioner': kelompokClean,
      'Kode Ada': g.ada.join(';'),
      'Kode Tidak Ada': g.tidakAda.join(';'),
      'Rasio Ada': `${g.ada.length}/${total}`
    };
    return headers.map(h => (h in record ? record[h] : ''));
  });

  const startRow = Math.max(sh.getLastRow() + 1, 2);
  sh.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);

  ['Kode Ada', 'Kode Tidak Ada', 'Rasio Ada'].forEach(colName => {
    const idx = headers.indexOf(colName) + 1;
    if (idx > 0) sh.getRange(startRow, idx, rows.length, 1).setNumberFormat('@');
  });

  invalidateInitialDataCache();
  try {
    CacheService.getScriptCache().remove(getCacheKeyForUser({ role: 'PPL', email: meta && meta.emailPpl }));
  } catch (e) {}
  return { ok: true, savedCount: items.length, savedRows: rows.length };
}
