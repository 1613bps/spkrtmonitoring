import React, { useMemo, useState } from 'react';
import {
  formatShortDate,
  getInitials,
  getLatestKomoditasGroupRows,
  getUniqueSamplesForPpl,
  isYa,
  norm,
  normProbeStatus,
  nowDateLabel,
  pickField,
  toNum
} from '../utils/helpers';

export default function AdminDashboard({ tab, appData }) {
  const [searchPml, setSearchPml] = useState('');
  const [searchKj, setSearchKj] = useState('');
  const [logStatus, setLogStatus] = useState('all');
  const [selectedPpl, setSelectedPpl] = useState('');
  const [diffOnly, setDiffOnly] = useState(false);
  const [commodityDiffOnly, setCommodityDiffOnly] = useState(false);

  const sampelRows = appData.sampel || [];
  const kunjunganRows = appData.kunjungan || [];
  const alokasiRows = appData.alokasi || [];
  const profilRows = appData.profil || [];
  const jadwalRows = appData.jadwal || [];

  const uniqueStats = useMemo(() => {
    const pplSet = new Set();
    const pmlSet = new Set();
    alokasiRows.forEach((a) => {
      const ppl = String(a['SOBAT ID PPL'] || a['PPL'] || '').trim();
      const pml = String(a['SOBAT ID PML'] || a['PML'] || '').trim();
      if (ppl) pplSet.add(ppl);
      if (pml) pmlSet.add(pml);
    });
    return { ppl: pplSet.size, pml: pmlSet.size };
  }, [alokasiRows]);

  const pplOptions = useMemo(() => {
    const names = new Set();
    profilRows.forEach((p) => {
      const n = String(p['Nama PPL'] || '').trim();
      if (n) names.add(n);
    });
    alokasiRows.forEach((a) => {
      const n = String(a['PPL'] || '').trim();
      if (n) names.add(n);
    });
    return [...names].sort((a, b) => a.localeCompare(b, 'id'));
  }, [profilRows, alokasiRows]);

  const activePpl = useMemo(() => {
    if (selectedPpl) return selectedPpl;
    if (!pplOptions.length) return '';
    return pplOptions.find((n) => norm(n).includes('feri romadon')) || pplOptions[0];
  }, [selectedPpl, pplOptions]);

  const hierarchyEntries = useMemo(() => {
    const q = norm(searchPml);
    const map = {};
    alokasiRows.forEach((a) => {
      const pml = String(a['PML'] || 'Tanpa PML').trim();
      const ppl = String(a['PPL'] || 'Tanpa PPL').trim();
      if (q && !norm(pml).includes(q) && !norm(ppl).includes(q)) return;
      if (!map[pml]) map[pml] = new Set();
      map[pml].add(ppl);
    });
    return Object.entries(map).map(([pml, set]) => [pml, [...set]]);
  }, [alokasiRows, searchPml]);

  const filteredProfilSamples = useMemo(() => {
    const byPpl = activePpl
      ? profilRows.filter((p) => norm(p['Nama PPL']) === norm(activePpl))
      : profilRows;
    return getUniqueSamplesForPpl(byPpl);
  }, [profilRows, activePpl]);

  const pplRows = filteredProfilSamples.map(([, p]) => p);
  const n = pplRows.length;

  const avgSpecs = [
    { key: 'Bayi 0-2 Th', label: 'Rata-rata Bayi 0–2 tahun' },
    { key: 'Balita 3-5 Th (PAUD/TK)', label: 'Rata-rata Balita 3–5 th (PAUD/TK)' },
    { key: 'Anak SD', label: 'Rata-rata Anak SD' },
    { key: 'Anak SMP/SMA', label: 'Rata-rata Anak SMP/SMA' },
    { key: 'Kuliah (Diploma/S1 ke atas)', label: 'Rata-rata Kuliah (D1/S1+)' },
    { key: 'Perempuan >10 Th', label: 'Rata-rata Perempuan >10 th' },
    { key: 'Laki-laki Dewasa 15-59 Th', label: 'Rata-rata Laki-laki 15–59 th' },
    { key: 'Lansia 60+ Th', label: 'Rata-rata Lansia 60+ th' }
  ];

  const assetSpecs = [
    { key: 'Ada yang Bekerja', label: 'Ada yang Bekerja' },
    { key: 'Buruh/Karyawan', label: 'Buruh / Karyawan' },
    { key: 'Pengusaha', label: 'Pengusaha' },
    { key: 'ART/Sopir/Satpam Makan di Rumah', label: 'ART Makan di Rumah' },
    { key: 'Mobil', label: 'Memiliki Mobil' },
    { key: 'Sepeda Motor', label: 'Memiliki Motor' },
    { key: 'Internet', label: 'Akses Internet' },
    { key: 'Pembayaran Digital', label: 'Pembayaran Digital' }
  ];

  const totalPct = useMemo(() => {
    const targetTotal = sampelRows.length || 30;
    return jadwalRows.reduce((acc, j) => {
      const idJadwal = String(j['ID Jadwal'] || '').trim();
      const matched = kunjunganRows.filter((k) => String(k['ID Jadwal'] || '').trim() === idJadwal);
      const uniqueSampel = new Set(matched.map((k) => String(k['ID Sampel'] || '').trim()).filter(Boolean));
      const realisasi = uniqueSampel.size || matched.length;
      return acc + Math.min(100, Math.round((realisasi / Math.max(1, targetTotal)) * 100));
    }, 0);
  }, [jadwalRows, kunjunganRows, sampelRows.length]);

  const avgPct = jadwalRows.length ? Math.round(totalPct / jadwalRows.length) : 0;

  if (tab === 'admin-overview') {
    const targetTotal = sampelRows.length || 30;
    return (
      <section>
        <div className="adm-kpi-grid">
          <div className="adm-kpi-card">
            <div className="adm-kpi-top"><span>Total Sampel</span><span className="adm-kpi-ico">⌂</span></div>
            <div className="adm-kpi-foot"><span className="adm-kpi-num">{sampelRows.length}</span><span className="adm-kpi-unit">Rumah Tangga</span></div>
          </div>
          <div className="adm-kpi-card">
            <div className="adm-kpi-top"><span>Total Kunjungan</span><span className="adm-kpi-ico ok">✓</span></div>
            <div className="adm-kpi-foot"><span className="adm-kpi-num">{kunjunganRows.length}</span><span className="adm-kpi-unit ok">Log Tercatat</span></div>
          </div>
          <div className="adm-kpi-card">
            <div className="adm-kpi-top"><span>Total PPL</span><span className="adm-kpi-ico">✉</span></div>
            <div className="adm-kpi-foot"><span className="adm-kpi-num">{uniqueStats.ppl}</span><span className="adm-kpi-unit">Petugas Pencacah</span></div>
          </div>
          <div className="adm-kpi-card">
            <div className="adm-kpi-top"><span>Total PML</span><span className="adm-kpi-ico">◎</span></div>
            <div className="adm-kpi-foot"><span className="adm-kpi-num">{uniqueStats.pml}</span><span className="adm-kpi-unit">Pengawas Lapangan</span></div>
          </div>
        </div>

        <div className="adm-overview-grid">
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">
              <div><h2>Jadwal Survei</h2><p className="card-sub">Periode kunjungan lapangan dan pemutakhiran daftar sampel</p></div>
              <span className="badge">{jadwalRows.length} Jadwal</span>
            </div>
            {jadwalRows.length === 0 ? (
              <div className="sample-meta">Belum ada jadwal survei.</div>
            ) : (
              jadwalRows.map((j, i) => {
                const isAktif = norm(j['Tampilkan']) === 'iya';
                const tgl = [j['Tanggal Mulai'], j['Tanggal Selesai']].filter(Boolean).join(' – ') || '-';
                return (
                  <div className="jadwal-card-item" key={j['ID Jadwal'] || i}>
                    <div className="jadwal-item-top">
                      <div>
                        <span className="jadwal-code">{j['ID Jadwal'] || '-'}</span>
                        <span className={`badge ${isAktif ? 'badge-ok' : 'badge-muted'}`} style={{ marginLeft: 6 }}>
                          {isAktif ? '● AKTIF' : 'ARSIP'}
                        </span>
                      </div>
                      <span className="jadwal-meta">{j['Periode'] || 'Triwulan I'}</span>
                    </div>
                    <div className="jadwal-item-bot">
                      <span className="jadwal-title">{j['Kerjaan'] || '-'}</span>
                      <span className="jadwal-meta">📅 {tgl}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">
              <div><h2>Progress Kunjungan</h2><p className="card-sub">Realisasi sampel per jadwal survei</p></div>
              <span className="badge badge-ok">{avgPct}% rata-rata</span>
            </div>
            {jadwalRows.length === 0 ? (
              <div className="sample-meta">Belum ada data progress.</div>
            ) : (
              jadwalRows.map((j, i) => {
                const idJadwal = String(j['ID Jadwal'] || '').trim();
                const matched = kunjunganRows.filter((k) => String(k['ID Jadwal'] || '').trim() === idJadwal);
                const uniqueSampel = new Set(matched.map((k) => String(k['ID Sampel'] || '').trim()).filter(Boolean));
                const realisasi = uniqueSampel.size || matched.length;
                const pct = Math.min(100, Math.round((realisasi / Math.max(1, targetTotal)) * 100));
                return (
                  <div className="progress-card-item" key={idJadwal || i}>
                    <div className="progress-top">
                      <div>
                        <div className="progress-code">{idJadwal || '-'}</div>
                        <div className="progress-title">{j['Kerjaan'] || '-'}</div>
                      </div>
                      <div className="progress-frac">{realisasi}/{targetTotal} ({pct}%)</div>
                    </div>
                    <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
                    <div className="progress-foot">Total log kunjungan: {matched.length}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    );
  }

  if (tab === 'admin-hierarchy') {
    const pmlCount = !searchPml ? uniqueStats.pml : hierarchyEntries.length;
    const pplCount = !searchPml ? uniqueStats.ppl : hierarchyEntries.reduce((a, [, list]) => a + list.length, 0);
    return (
      <section>
        <div className="card">
          <div className="card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2>Hierarki PML &amp; PPL</h2>
              <span className="badge">{pmlCount} PML · {pplCount} PPL</span>
              <p className="card-sub" style={{ width: '100%' }}>
                Daftar pengawas lapangan (PML) beserta petugas pencacah (PPL) binaan
              </p>
            </div>
            <div className="search-input-wrap">
              <input
                type="text"
                placeholder="Cari PML/PPL..."
                value={searchPml}
                onChange={(e) => setSearchPml(e.target.value)}
              />
            </div>
          </div>
          <div className="pml-grid">
            {hierarchyEntries.length === 0 ? (
              <div className="sample-meta">Tidak ada data PML/PPL yang cocok.</div>
            ) : (
              hierarchyEntries.map(([pml, list]) => (
                <div className="pml-box" key={pml}>
                  <div className="pml-box-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span className="pml-avatar">{getInitials(pml)}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="pml-box-name">{pml}</div>
                        <div className="pml-box-role">Pengawas Lapangan</div>
                      </div>
                    </div>
                    <span className="badge badge-ok">{list.length} PPL</span>
                  </div>
                  <div className="ppl-list">
                    {list.map((name) => (
                      <div key={name}>◦ {name}</div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    );
  }

  if (tab === 'admin-profil') {
    const compareRows = [
      { label: 'Total ART (Blok IV)', type: 'num', get: (p) => STEPPERS_SUM(p) },
      { label: 'Bayi 0–2 Th', type: 'num', get: (p) => toNum(p['Bayi 0-2 Th']) },
      { label: 'Balita 3–5 Th', type: 'num', get: (p) => toNum(p['Balita 3-5 Th (PAUD/TK)']) },
      { label: 'Anak SD', type: 'num', get: (p) => toNum(p['Anak SD']) },
      { label: 'Anak SMP/SMA', type: 'num', get: (p) => toNum(p['Anak SMP/SMA']) },
      { label: 'Kuliah (D1/S1+)', type: 'num', get: (p) => toNum(p['Kuliah (Diploma/S1 ke atas)']) },
      { label: 'Perempuan >10 Th', type: 'num', get: (p) => toNum(p['Perempuan >10 Th']) },
      { label: 'Laki-laki 15–59 Th', type: 'num', get: (p) => toNum(p['Laki-laki Dewasa 15-59 Th']) },
      { label: 'Lansia 60+ Th', type: 'num', get: (p) => toNum(p['Lansia 60+ Th']) },
      { label: 'Ada yang Bekerja', type: 'bool', get: (p) => (isYa(p['Ada yang Bekerja']) ? 'Ya' : 'Tidak') },
      { label: 'Buruh / Karyawan', type: 'bool', get: (p) => (isYa(p['Buruh/Karyawan']) ? 'Ya' : 'Tidak') },
      { label: 'Pengusaha', type: 'bool', get: (p) => (isYa(p['Pengusaha']) ? 'Ya' : 'Tidak') },
      { label: 'Sumber Listrik', type: 'cat', get: (p) => pickField(p, ['Sumber Listrik', 'Listrik']) },
      { label: 'BBM Memasak', type: 'cat', get: (p) => pickField(p, ['BBM Memasak', 'Bahan Bakar Memasak']) },
      { label: 'Mobil', type: 'bool', get: (p) => (isYa(p['Mobil']) ? 'Ya' : 'Tidak') },
      { label: 'Sepeda Motor', type: 'bool', get: (p) => (isYa(p['Sepeda Motor']) ? 'Ya' : 'Tidak') },
      { label: 'Internet', type: 'bool', get: (p) => (isYa(p['Internet']) ? 'Ya' : 'Tidak') },
      { label: 'Pembayaran Digital', type: 'bool', get: (p) => (isYa(p['Pembayaran Digital']) ? 'Ya' : 'Tidak') }
    ];

    const commodityData = (() => {
      const freqBl = {};
      const freqHr = {};
      const maps = filteredProfilSamples.map(([sid, p]) => {
        const blRows = getLatestKomoditasGroupRows(appData.komoditas, sid, 'bl');
        const hrRows = getLatestKomoditasGroupRows(appData.komoditas, sid, 'hr');
        const blAda = [...new Set(blRows.filter((c) => normProbeStatus(c['Status Probing']) === 'Ada').map((c) => String(c['Item Rekomendasi'] || c['Kode Komoditas'] || '').trim()).filter(Boolean))];
        const hrAda = [...new Set(hrRows.filter((c) => normProbeStatus(c['Status Probing']) === 'Ada').map((c) => String(c['Item Rekomendasi'] || c['Kode Komoditas'] || '').trim()).filter(Boolean))];
        blAda.forEach((k) => { freqBl[k] = (freqBl[k] || 0) + 1; });
        hrAda.forEach((k) => { freqHr[k] = (freqHr[k] || 0) + 1; });
        return { sid, p, blRows, hrRows, blAda, hrAda };
      });
      const threshold = Math.ceil(filteredProfilSamples.length / 2);
      const commonBl = Object.entries(freqBl).filter(([, c]) => c >= threshold).map(([k]) => k);
      const commonHr = Object.entries(freqHr).filter(([, c]) => c >= threshold).map(([k]) => k);
      const rows = maps.map((m) => {
        const diffs = [
          ...m.blAda.filter((k) => !commonBl.includes(k)).map((k) => `BL +${k}`),
          ...commonBl.filter((k) => !m.blAda.includes(k)).map((k) => `BL -${k}`),
          ...m.hrAda.filter((k) => !commonHr.includes(k)).map((k) => `HR +${k}`),
          ...commonHr.filter((k) => !m.hrAda.includes(k)).map((k) => `HR -${k}`)
        ];
        return { ...m, diffs };
      });
      return {
        deviantCount: rows.filter((r) => r.diffs.length > 0).length,
        rows: commodityDiffOnly ? rows.filter((r) => r.diffs.length > 0) : rows
      };
    })();

    return (
      <section>
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Rata-Rata &amp; Rekap Form Profile Sampel (Input PPL)</h2>
              <p className="card-sub">
                {activePpl ? `Agregasi input terakhir per RT khusus PPL: ${activePpl}` : 'Agregasi input terakhir per RT (semua PPL)'}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select
                value={activePpl}
                onChange={(e) => setSelectedPpl(e.target.value)}
                style={{ width: 'auto', minWidth: 210, padding: '7px 10px', fontSize: 12, background: '#faf8f3' }}
              >
                <option value="">Semua PPL</option>
                {pplOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <span className="badge">{n} RT</span>
            </div>
          </div>

          <div className="sub-section-label">Rata-Rata Anggota Rumah Tangga</div>
          <div className="avg-grid">
            {avgSpecs.map((spec) => {
              const sum = pplRows.reduce((acc, r) => acc + toNum(r[spec.key]), 0);
              return (
                <div className="avg-card" key={spec.key}>
                  <div className="avg-val">{n ? (sum / n).toFixed(2) : '0.00'}</div>
                  <div className="avg-lbl">{spec.label}</div>
                </div>
              );
            })}
          </div>

          <div className="sub-section-label" style={{ marginTop: 18 }}>Ringkasan Karakteristik &amp; Aset (% Ya)</div>
          <div className="asset-grid">
            {assetSpecs.map((spec) => {
              const cnt = pplRows.filter((r) => isYa(r[spec.key])).length;
              const pct = n ? Math.round((cnt / n) * 100) : 0;
              const cls = pct >= 70 ? '' : ' mid';
              return (
                <div className="asset-card" key={spec.key}>
                  <div className="asset-top">
                    <span className={`asset-pct${cls}`}>{pct}%</span>
                    <span className="asset-cnt">{cnt}/{n}</span>
                  </div>
                  <div className="asset-track"><div className={`asset-fill${cls}`} style={{ width: `${pct}%` }} /></div>
                  <div className="asset-lbl">{spec.label}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Keterbandingan Antar Rumah Tangga (1 PPL)</h2>
              <p className="card-sub">Sel kuning menandakan beda dari mayoritas / rata-rata</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-outline btn-sm ${diffOnly ? 'active' : ''}`}
                onClick={() => setDiffOnly((v) => !v)}
              >
                {diffOnly ? 'Tampilkan Semua Baris' : 'Hanya Baris Beda'}
              </button>
              <span className="badge badge-ok">{filteredProfilSamples.length} RT</span>
            </div>
          </div>
          <div className="table-wrap">
            {filteredProfilSamples.length === 0 ? (
              <div style={{ padding: 14, fontSize: 12, color: 'var(--muted)' }}>Belum ada rumah tangga terisi untuk PPL ini.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Indikator</th>
                    {filteredProfilSamples.map(([sid, p]) => (
                      <th key={sid}>
                        <div>{sid}</div>
                        <div style={{ fontWeight: 500, color: 'var(--muted)' }}>{p['Nama Kepala Rumah Tangga'] || '-'}</div>
                      </th>
                    ))}
                    <th>Rata-rata / Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((spec) => {
                    const vals = filteredProfilSamples.map(([, p]) => spec.get(p));
                    const avgNum = spec.type === 'num' ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
                    let summary = '-';
                    let modeVal = null;
                    let diffCount = 0;
                    if (spec.type === 'num') {
                      summary = avgNum.toFixed(2);
                      if (vals.length > 1) diffCount = vals.filter((v) => Math.abs(v - avgNum) >= 1.5).length;
                    } else {
                      const freq = {};
                      vals.forEach((v) => { freq[v] = (freq[v] || 0) + 1; });
                      modeVal = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
                      summary = `Mayoritas: ${modeVal}`;
                      if (vals.length > 1) diffCount = vals.filter((v) => v !== modeVal).length;
                    }
                    if (diffOnly && diffCount === 0) return null;
                    return (
                      <tr key={spec.label}>
                        <td><strong>{spec.label}</strong></td>
                        {vals.map((v, idx) => {
                          const isDiff =
                            vals.length > 1 &&
                            (spec.type === 'num' ? Math.abs(v - avgNum) >= 1.5 : v !== modeVal);
                          return (
                            <td key={idx} className={isDiff ? 'dt-diff-cell' : ''}>
                              {v}
                            </td>
                          );
                        })}
                        <td><span className="badge badge-muted">{summary}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Perbandingan Komoditas BL/BLp/S &amp; HR/HRp/LK Antar RT</h2>
              <p className="card-sub">Realisasi probing komoditas antar RT milik PPL terpilih</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-outline btn-sm ${commodityDiffOnly ? 'active' : ''}`}
                onClick={() => setCommodityDiffOnly((v) => !v)}
              >
                {commodityDiffOnly ? 'Tampilkan Semua RT' : 'Hanya RT Menyimpang'}
              </button>
              <span className="badge">{commodityData.deviantCount}/{filteredProfilSamples.length} RT menyimpang</span>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID Sampel</th>
                  <th>Kepala RT</th>
                  <th>BL/BLp/S (Ada)</th>
                  <th>HR/HRp/LK (Ada)</th>
                  <th>Status</th>
                  <th>Komoditas Beda dari Mayoritas RT</th>
                </tr>
              </thead>
              <tbody>
                {commodityData.rows.length === 0 ? (
                  <tr><td colSpan={6}>Tidak ada data RT.</td></tr>
                ) : (
                  commodityData.rows.map((r) => {
                    const blPct = r.blRows.length ? Math.round((r.blAda.length / r.blRows.length) * 100) : 0;
                    const hrPct = r.hrRows.length ? Math.round((r.hrAda.length / r.hrRows.length) * 100) : 0;
                    return (
                      <tr key={r.sid}>
                        <td><strong>{r.sid}</strong></td>
                        <td>{r.p['Nama Kepala Rumah Tangga'] || '-'}</td>
                        <td><strong>{r.blAda.length}/{r.blRows.length}</strong> ({blPct}%)</td>
                        <td><strong>{r.hrAda.length}/{r.hrRows.length}</strong> ({hrPct}%)</td>
                        <td>
                          <span className={`badge ${r.diffs.length > 0 ? 'badge-warn' : 'badge-ok'}`}>
                            {r.diffs.length > 0 ? `${r.diffs.length} beda` : 'Konsisten'}
                          </span>
                        </td>
                        <td>
                          {r.diffs.length ? (
                            <div className="item-pill-list">
                              {r.diffs.slice(0, 8).map((d, i) => (
                                <span className="item-pill" key={i}>{d}</span>
                              ))}
                              {r.diffs.length > 8 && <span className="item-pill">+{r.diffs.length - 8} lagi</span>}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>Sama dengan mayoritas RT</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  // admin-kunjungan
  const total = kunjunganRows.length;
  const earlyCount = kunjunganRows.filter((k) => norm(k['Status Jadwal']).includes('lebih awal')).length;
  const onTimeCount = kunjunganRows.filter((k) => norm(k['Status Jadwal']).includes('tepat waktu')).length;
  const q = norm(searchKj);
  const filteredKj = kunjunganRows.filter((k) => {
    const st = norm(k['Status Jadwal']);
    if (logStatus === 'lebih awal' && !st.includes('lebih awal')) return false;
    if (logStatus === 'tepat waktu' && !st.includes('tepat waktu')) return false;
    if (q && !JSON.stringify(k).toLowerCase().includes(q)) return false;
    return true;
  });
  const latestTs = kunjunganRows[0] && kunjunganRows[0]['Timestamp'];

  return (
    <section>
      <div className="card">
        <div className="card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2>Semua Log Kunjungan</h2>
            <span className="badge">{total} Log Tercatat</span>
            <p className="card-sub" style={{ width: '100%' }}>
              Catatan aktivitas kunjungan lapangan petugas pencacah beserta bukti foto
            </p>
          </div>
          <div className="search-input-wrap">
            <input
              type="text"
              placeholder="Cari petugas atau sampel..."
              value={searchKj}
              onChange={(e) => setSearchKj(e.target.value)}
            />
          </div>
        </div>
        <div className="filter-chips">
          <button type="button" className={`chip-btn ${logStatus === 'all' ? 'active' : ''}`} onClick={() => setLogStatus('all')}>
            Semua ({total})
          </button>
          <button type="button" className={`chip-btn ${logStatus === 'lebih awal' ? 'active' : ''}`} onClick={() => setLogStatus('lebih awal')}>
            Lebih Awal ({earlyCount})
          </button>
          <button type="button" className={`chip-btn ${logStatus === 'tepat waktu' ? 'active' : ''}`} onClick={() => setLogStatus('tepat waktu')}>
            Tepat Waktu ({onTimeCount})
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Waktu</th><th>Petugas</th><th>Sampel</th><th>Kerjaan</th><th>Status</th><th>Foto</th></tr>
            </thead>
            <tbody>
              {filteredKj.length === 0 ? (
                <tr><td colSpan={6}>Belum ada log kunjungan.</td></tr>
              ) : (
                filteredKj.map((k, i) => {
                  const stRaw = k['Status Jadwal'] || 'Tepat Waktu';
                  const badgeCls = norm(stRaw).includes('tepat') ? 'badge-ok' : 'badge-warn';
                  return (
                    <tr key={k['ID Log'] || i}>
                      <td>{k['Timestamp'] || '-'}</td>
                      <td><strong>{k['Nama Petugas'] || '-'}</strong></td>
                      <td>{k['ID Sampel'] || '-'}</td>
                      <td>{k['Kerjaan'] || '-'}</td>
                      <td><span className={`badge ${badgeCls}`}>● {stRaw}</span></td>
                      <td>
                        {k['Link Foto'] ? (
                          <a className="foto-link-btn" href={k['Link Foto']} target="_blank" rel="noopener noreferrer">
                            🖼 Lihat Foto
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="table-foot">
          <span>Menampilkan {filteredKj.length} dari {total} kunjungan lapangan</span>
          <span>Sinkronisasi terakhir: {latestTs ? formatShortDate(latestTs) : nowDateLabel()}</span>
        </div>
      </div>
    </section>
  );
}

function STEPPERS_SUM(p) {
  return (
    toNum(p['Bayi 0-2 Th']) +
    toNum(p['Balita 3-5 Th (PAUD/TK)']) +
    toNum(p['Anak SD']) +
    toNum(p['Anak SMP/SMA']) +
    toNum(p['Kuliah (Diploma/S1 ke atas)']) +
    toNum(p['Perempuan >10 Th']) +
    toNum(p['Laki-laki Dewasa 15-59 Th']) +
    toNum(p['Lansia 60+ Th'])
  );
}
