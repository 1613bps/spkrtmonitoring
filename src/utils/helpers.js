export const STORAGE_KEYS = {
  USER: 'spkrt1613_user',
  LOGGED_IN: 'spkrt1613_logged_in',
  SAVED_CREDS: 'spkrt1613_saved_creds',
  SAMPLE_META: 'spkrt1613_sample_meta'
};

export const STEPPERS = [
  { id: 'bayi', key: 'Bayi 0-2 Th', label: 'Bayi 0–2 tahun' },
  { id: 'balita', key: 'Balita 3-5 Th (PAUD/TK)', label: 'Balita 3–5 th (PAUD/TK)' },
  { id: 'sd', key: 'Anak SD', label: 'Anak SD' },
  { id: 'smpSma', key: 'Anak SMP/SMA', label: 'Anak SMP/SMA' },
  { id: 'kuliah', key: 'Kuliah (Diploma/S1 ke atas)', label: 'Kuliah (D1/S1+)' },
  { id: 'perempuan10', key: 'Perempuan >10 Th', label: 'Perempuan >10 th' },
  { id: 'lakiDewasa', key: 'Laki-laki Dewasa 15-59 Th', label: 'Laki-laki 15–59 th' },
  { id: 'lansia', key: 'Lansia 60+ Th', label: 'Lansia 60+ th' }
];

export const norm = (v) => String(v || '').trim().toLowerCase();
export const normText = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
export const normCode = (v) => String(v || '').trim().replace(/^0+/, '').toLowerCase();

export const normProbeStatus = (v) => {
  const s = String(v || '').trim().toLowerCase();
  return s === 'ada' || s === 'dicentang' || s === 'ya' || s === '1' ? 'Ada' : 'Tidak Ada';
};

export const toNum = (v) => {
  const n = Number(String(v || '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
};

export const isYa = (v) => {
  const s = norm(v);
  return s === 'ya' || s === 'iya' || s === 'true' || s === '1' || s === 'ada';
};

export const nowDateLabel = () =>
  new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

export const formatShortDate = (raw) => {
  if (!raw) return '-';
  const d = new Date(String(raw).replace(' ', 'T'));
  return isNaN(d.getTime())
    ? String(raw)
    : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

export const getInitials = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'PM';
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[1][0]).toUpperCase();
};

export function parseRowTime(row, idKey) {
  const rawTs = String((row && row['Timestamp']) || '').trim();
  const parsed = Date.parse(rawTs.replace(' ', 'T'));
  if (!isNaN(parsed)) return parsed;
  const digits = String((idKey && row && row[idKey]) || (row && row['ID Log']) || '').replace(/\D/g, '');
  return digits ? Number(digits.slice(0, 14)) : 0;
}

export function getLatestProfilRow(profilRows, idSampel) {
  const id = String(idSampel || '').trim();
  const rows = (profilRows || [])
    .filter((p) => String(p['ID Sampel'] || '').trim() === id)
    .sort((a, b) => parseRowTime(b, 'ID Profil') - parseRowTime(a, 'ID Profil'));
  return rows[0] || null;
}

export function isHrKomoditasRow(c) {
  return (
    /HR|LK/i.test(String(c['Kelompok Kuesioner'] || '')) ||
    /\b(HR|HRP|LK)\b/i.test(String(c['Jenis Kuesioner'] || ''))
  );
}

function isCompactKomoditasRow(c) {
  return c && ('Kode Ada' in c || 'Kode Tidak Ada' in c);
}

function expandCompactRow(r) {
  const splitCodes = (val) =>
    String(val || '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
  const adaCodes = splitCodes(r['Kode Ada']);
  const tidakAdaCodes = splitCodes(r['Kode Tidak Ada']);
  const base = {
    Timestamp: r['Timestamp'] || '',
    'ID Sampel': r['ID Sampel'] || '',
    'Kelompok Kuesioner': r['Kelompok Kuesioner'] || ''
  };
  return [
    ...adaCodes.map((k) => ({ ...base, 'Kode Komoditas': k, 'Status Probing': 'Ada' })),
    ...tidakAdaCodes.map((k) => ({ ...base, 'Kode Komoditas': k, 'Status Probing': 'Tidak Ada' }))
  ];
}

export function getLatestKomoditasGroupRows(komoditasRows, idSampel, groupType) {
  const id = normText(idSampel);
  const rows = (komoditasRows || [])
    .filter((c) => normText(c['ID Sampel']) === id)
    .filter((c) => (groupType === 'hr' ? isHrKomoditasRow(c) : !isHrKomoditasRow(c)))
    .sort((a, b) => parseRowTime(b, 'ID Log') - parseRowTime(a, 'ID Log'));
  if (!rows.length) return [];

  // Format baru: 1 baris per kelompok dengan Kode Ada & Kode Tidak Ada dipisah ';'
  if (isCompactKomoditasRow(rows[0])) {
    return expandCompactRow(rows[0]);
  }

  // Format lama (backward-compatible): 1 baris per komoditas
  const getBatchKey = (r) => {
    const ts = String(r['Timestamp'] || '').trim();
    if (ts) return ts;
    const m = String(r['ID Log'] || '').match(/^(PRB-\d{14})/);
    return m ? m[1] : String(r['ID Log'] || '');
  };
  const latestBatchKey = getBatchKey(rows[0]);
  return rows.filter((r) => getBatchKey(r) === latestBatchKey);
}

export function buildSampleStatusMaps(komoditasRows, idSampel) {
  const id = normText(idSampel);
  const rows = (komoditasRows || [])
    .filter((c) => normText(c['ID Sampel']) === id)
    .sort((a, b) => parseRowTime(b, 'ID Log') - parseRowTime(a, 'ID Log'));
  const byExact = {};
  const byNorm = {};
  const byCode = {};
  const byItem = {};
  rows.forEach((rawRow) => {
    const expanded = isCompactKomoditasRow(rawRow) ? expandCompactRow(rawRow) : [rawRow];
    expanded.forEach((c) => {
      const st = normProbeStatus(c['Status Probing']);
      const kodeRaw = String(c['Kode Komoditas'] || '').trim();
      const kodeClean = normCode(kodeRaw);
      const itemRaw = String(c['Item Rekomendasi'] || '').trim();
      const itemClean = normText(itemRaw);
      if (kodeRaw && itemRaw && !(`${kodeRaw}|${itemRaw}` in byExact)) byExact[`${kodeRaw}|${itemRaw}`] = st;
      if (kodeClean && itemClean && !(`${kodeClean}|${itemClean}` in byNorm)) byNorm[`${kodeClean}|${itemClean}`] = st;
      if (kodeClean && !(kodeClean in byCode)) byCode[kodeClean] = st;
      if (itemClean && !(itemClean in byItem)) byItem[itemClean] = st;
    });
  });
  return { byExact, byNorm, byCode, byItem };
}

export function resolveSavedStatus(maps, kode, item) {
  const kodeRaw = String(kode || '').trim();
  const kodeClean = normCode(kodeRaw);
  const itemRaw = String(item || '').trim();
  const itemClean = normText(itemRaw);
  if (kodeRaw && itemRaw && maps.byExact[`${kodeRaw}|${itemRaw}`]) return maps.byExact[`${kodeRaw}|${itemRaw}`];
  if (kodeClean && itemClean && maps.byNorm[`${kodeClean}|${itemClean}`]) return maps.byNorm[`${kodeClean}|${itemClean}`];
  if (kodeClean && maps.byCode[kodeClean]) return maps.byCode[kodeClean];
  if (itemClean && maps.byItem[itemClean]) return maps.byItem[itemClean];
  return 'Tidak Ada';
}

export function getSampleMeta(idSampel) {
  try {
    const map = JSON.parse(localStorage.getItem(STORAGE_KEYS.SAMPLE_META) || '{}');
    return map[idSampel] || {};
  } catch {
    return {};
  }
}

export function setSampleMeta(idSampel, patch) {
  try {
    const map = JSON.parse(localStorage.getItem(STORAGE_KEYS.SAMPLE_META) || '{}');
    map[idSampel] = { ...(map[idSampel] || {}), ...patch };
    localStorage.setItem(STORAGE_KEYS.SAMPLE_META, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function computeSampleSummary(appData, idSampel, profilObj) {
  const id = String(idSampel || '').trim();
  const m = getSampleMeta(id);
  const blLatest = getLatestKomoditasGroupRows(appData.komoditas, id, 'bl');
  const hrLatest = getLatestKomoditasGroupRows(appData.komoditas, id, 'hr');
  const blAda = blLatest.filter((c) => normProbeStatus(c['Status Probing']) === 'Ada').length;
  const hrAda = hrLatest.filter((c) => normProbeStatus(c['Status Probing']) === 'Ada').length;
  const blDate = blLatest.length ? formatShortDate(blLatest[0]['Timestamp']) : m.blDate || '-';
  const hrDate = hrLatest.length ? formatShortDate(hrLatest[0]['Timestamp']) : m.hrDate || '-';
  const latestProfil = profilObj || getLatestProfilRow(appData.profil, id);
  const profileTs =
    latestProfil && latestProfil['Timestamp']
      ? formatShortDate(latestProfil['Timestamp'])
      : m.profileDate || '-';
  return {
    profileTs,
    blText: blLatest.length ? `${blAda}/${blLatest.length} ada • ${blDate}` : '-',
    hrText: hrLatest.length ? `${hrAda}/${hrLatest.length} ada • ${hrDate}` : '-'
  };
}

export function compressImageFile(file, maxSide = 1280, quality = 0.78) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSide) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else if (height >= width && height > maxSide) {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(e.target.result);
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function getPmlBinaan(appData, currentUser) {
  const myName = norm(currentUser?.nama);
  const mySobat = String(currentUser?.sobatId || '').trim();
  const myAlloc = (appData.alokasi || []).filter((a) => {
    const pmlMatch = myName && norm(a['PML']) === myName;
    const sobatMatch = mySobat && String(a['SOBAT ID PML'] || '').trim() === mySobat;
    return pmlMatch || sobatMatch;
  });
  const sourceAlloc = myAlloc.length ? myAlloc : appData.alokasi || [];

  const pplMap = new Map();
  sourceAlloc.forEach((a) => {
    const pplName = String(a['PPL'] || '').trim();
    if (!pplName) return;
    const key = norm(pplName);
    if (!pplMap.has(key)) {
      pplMap.set(key, { name: pplName, wilayahKeys: new Set(), wilayahLabels: new Set() });
    }
    const entry = pplMap.get(key);
    const wKey = `${norm(a['Kecamatan'])}|${norm(a['Desa / Kelurahan / Nagari'])}|${norm(a['Nama SLS'])}`;
    entry.wilayahKeys.add(wKey);
    entry.wilayahLabels.add(`${a['Nama SLS'] || ''} (${a['Desa / Kelurahan / Nagari'] || ''})`);
  });

  return [...pplMap.values()].map((p) => ({
    ...p,
    samples: (appData.sampel || []).filter((s) =>
      p.wilayahKeys.has(`${norm(s['Kecamatan'])}|${norm(s['Desa / Kelurahan / Nagari'])}|${norm(s['Nama SLS'])}`)
    )
  }));
}

export function pickField(obj, keys, fallback = '-') {
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (obj && obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
      return String(obj[k]).trim();
    }
  }
  return fallback;
}

export function getUniqueSamplesForPpl(rows) {
  const bySample = new Map();
  [...(rows || [])]
    .sort((a, b) => parseRowTime(b, 'ID Profil') - parseRowTime(a, 'ID Profil'))
    .forEach((p) => {
      const sid = String(p['ID Sampel'] || '').trim() || String(p['ID Profil'] || '').trim();
      if (sid && !bySample.has(sid)) bySample.set(sid, p);
    });
  return [...bySample.entries()].sort((a, b) => a[0].localeCompare(b[0], 'id'));
}
