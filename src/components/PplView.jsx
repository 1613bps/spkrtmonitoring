import React, { useState } from 'react';
import { api } from '../api/client';
import {
  compressImageFile,
  computeSampleSummary,
  getLatestProfilRow,
  norm
} from '../utils/helpers';

export default function PplView({ tab, appData, currentUser, onOpenSample, onRefresh, toast, setLoading }) {
  const [subMode, setSubMode] = useState('form');
  const [idJadwal, setIdJadwal] = useState('');
  const [idSampel, setIdSampel] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [gpsStatus, setGpsStatus] = useState('Belum diambil.');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedJadwal = (appData.jadwal || []).find((j) => j['ID Jadwal'] === idJadwal);

  async function handleFoto(e) {
    const file = e.target.files?.[0];
    if (!file) { setFotoBase64(''); return; }
    const dataUrl = await compressImageFile(file, 960, 0.7);
    setFotoBase64(dataUrl);
  }

  function ambilLokasi() {
    if (!navigator.geolocation) { toast('GPS tidak didukung'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsStatus(`Terkunci (±${Math.round(pos.coords.accuracy)} m)`);
      },
      () => setGpsStatus('Izin GPS ditolak.')
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!lat || !fotoBase64) { toast('Lengkapi GPS dan foto.'); return; }
    setSaving(true);
    setLoading(true, 'Menyimpan kunjungan...');
    try {
      const res = await api.saveKunjungan({
        emailPetugas: currentUser.email,
        namaPetugas: currentUser.nama,
        role: currentUser.role,
        idSampel,
        idJadwal,
        fotoBase64,
        latitude: lat,
        longitude: lng,
        catatan: catatan.trim()
      });
      toast(`Tersimpan (${res.statusJadwal})`);
      setFotoBase64('');
      setCatatan('');
      await onRefresh();
      setSubMode('riwayat');
    } catch (err) {
      toast(err.message || 'Gagal menyimpan.');
    } finally {
      setSaving(false);
      setLoading(false);
    }
  }

  if (tab === 'dashboard') {
    const aktifList = (appData.jadwal || []).filter((j) => norm(j['Tampilkan']) === 'iya');
    const sampelRows = appData.sampel || [];
    return (
      <section>
        <div className="jadwal-stack">
          {aktifList.length === 0 ? (
            <div className="jadwal-hero">
              <div className="jadwal-hero-tag">Jadwal Aktif</div>
              <div className="jadwal-hero-work">Tidak ada jadwal aktif.</div>
            </div>
          ) : (
            aktifList.map((j, idx) => (
              <div className="jadwal-hero" key={j['ID Jadwal'] || idx}>
                <div className="jadwal-hero-top">
                  <span className="jadwal-hero-tag">Jadwal Aktif • {j['ID Jadwal'] || ''}</span>
                  <span className="badge badge-ok">{j['Periode'] || 'Triwulan I'}</span>
                </div>
                <div className="jadwal-hero-date">{j['Tanggal Mulai'] || ''} – {j['Tanggal Selesai'] || ''}</div>
                <div className="jadwal-hero-work">{j['Kerjaan'] || ''}</div>
                {j['Deskripsi'] && <div className="jadwal-hero-sub">{j['Deskripsi']}</div>}
              </div>
            ))
          )}
        </div>

        <div className="kpi-2">
          <div className="kpi"><div className="num">{sampelRows.length}</div><div className="lbl">Total Sampel</div></div>
          <div className="kpi"><div className="num">{(appData.kunjungan || []).length}</div><div className="lbl">Total Kunjungan</div></div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Daftar Sampel Tugas</h2>
            <span className="badge">{sampelRows.length} RT</span>
          </div>
          {sampelRows.map((s) => (
            <div className="sample-row-card" key={s['ID Sampel']} onClick={() => onOpenSample(s['ID Sampel'], false)}>
              <div className="sample-top">
                <span className="sample-id">{s['ID Sampel']}</span>
                <span className="badge">{s['Periode'] || 'TW I'}</span>
              </div>
              <div className="sample-name">{s['Nama Rumah Tangga'] || '-'}</div>
              <div className="sample-meta">{s['Nama SLS'] || ''} • {s['Desa / Kelurahan / Nagari'] || ''}</div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (tab === 'kunjungan') {
    return (
      <section>
        <div className="subtabs subtabs-2">
          <button type="button" className={`subtab ${subMode === 'form' ? 'active' : ''}`} onClick={() => setSubMode('form')}>Form Kunjungan</button>
          <button type="button" className={`subtab ${subMode === 'riwayat' ? 'active' : ''}`} onClick={() => setSubMode('riwayat')}>Riwayat Kunjungan</button>
        </div>

        {subMode === 'form' ? (
          <form className="card" onSubmit={handleSubmit}>
            <h2>Input Kunjungan Lapangan</h2>
            <label>ID Jadwal <span className="req">*</span></label>
            <select required value={idJadwal} onChange={(e) => setIdJadwal(e.target.value)}>
              <option value="">-- Pilih Jadwal --</option>
              {(appData.jadwal || []).map((j) => (
                <option key={j['ID Jadwal']} value={j['ID Jadwal']}>{j['ID Jadwal']} — {j['Kerjaan']}</option>
              ))}
            </select>
            {selectedJadwal && (
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>
                {selectedJadwal['Tanggal Mulai']} s.d. {selectedJadwal['Tanggal Selesai']} • {selectedJadwal['Periode']}
              </div>
            )}

            <label>Rumah Tangga Sampel <span className="req">*</span></label>
            <select required value={idSampel} onChange={(e) => setIdSampel(e.target.value)}>
              <option value="">-- Pilih Sampel --</option>
              {(appData.sampel || []).map((s) => (
                <option key={s['ID Sampel']} value={s['ID Sampel']}>{s['ID Sampel']} — {s['Nama Rumah Tangga'] || ''}</option>
              ))}
            </select>

            <label>Foto Bukti Kunjungan <span className="req">*</span></label>
            <div className="row-2" style={{ marginTop: 4 }}>
              <label className="btn btn-outline btn-sm" style={{ width: '100%', padding: '10px 8px', textTransform: 'none', letterSpacing: 0, cursor: 'pointer', margin: 0 }}>
                📷 Foto Langsung
                <input type="file" accept="image/*" capture="environment" onChange={handleFoto} style={{ display: 'none' }} />
              </label>
              <label className="btn btn-outline btn-sm" style={{ width: '100%', padding: '10px 8px', textTransform: 'none', letterSpacing: 0, cursor: 'pointer', margin: 0 }}>
                🖼 Upload Galeri
                <input type="file" accept="image/*" onChange={handleFoto} style={{ display: 'none' }} />
              </label>
            </div>
            {fotoBase64 ? (
              <div style={{ marginTop: 8 }}>
                <img src={fotoBase64} alt="Preview" style={{ width: '100%', maxHeight: 190, objectFit: 'cover', borderRadius: 10 }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--ok)', fontWeight: 600 }}>✓ Foto siap diupload</span>
                  <button type="button" className="btn btn-outline btn-sm" style={{ padding: '4px 8px', fontSize: 10.5 }} onClick={() => setFotoBase64('')}>Hapus</button>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5 }}>Belum ada foto dipilih.</div>
            )}

            <div className="gps-box">
              <label style={{ marginTop: 0 }}>Lokasi GPS <span className="req">*</span></label>
              <div className="row-2">
                <input type="text" readOnly required value={lat} placeholder="Latitude" />
                <input type="text" readOnly required value={lng} placeholder="Longitude" />
              </div>
              <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={ambilLokasi}>
                Ambil Lokasi Saat Ini
              </button>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5 }}>{gpsStatus}</div>
            </div>

            <label>Catatan / Kendala <span className="req">*</span></label>
            <textarea rows={2} required value={catatan} onChange={(e) => setCatatan(e.target.value)} />
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Kunjungan'}
            </button>
          </form>
        ) : (
          <div className="card">
            <h2>Riwayat Kunjungan</h2>
            {(appData.kunjungan || []).length === 0 ? (
              <div className="sample-meta">Belum ada riwayat.</div>
            ) : (
              (appData.kunjungan || []).map((k, i) => {
                const sid = String(k['ID Sampel'] || '').trim();
                const smp = (appData.sampel || []).find((s) => String(s['ID Sampel'] || '').trim() === sid) || {};
                const prf = getLatestProfilRow(appData.profil, sid);
                const namaKrt = (prf && prf['Nama Kepala Rumah Tangga']) || smp['Nama Rumah Tangga'] || '-';
                return (
                  <div className="sample-row-card" style={{ cursor: 'default' }} key={k['ID Log'] || i}>
                    <div className="sample-top">
                      <span className="sample-id">{sid}</span>
                      <span className="badge badge-ok">{k['Status Jadwal'] || ''}</span>
                    </div>
                    <div className="sample-name">{namaKrt}</div>
                    <div className="sample-meta">{k['Kerjaan'] || ''}</div>
                    <div className="sample-meta">
                      {k['Timestamp'] || ''}{' '}
                      {k['Link Foto'] && <a href={k['Link Foto']} target="_blank" rel="noopener noreferrer">• Foto</a>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    );
  }

  // profil list
  return (
    <section>
      <div className="card">
        <div className="card-head">
          <h2>Card Sampel Rumah Tangga</h2>
          <span className="badge">Klik untuk buka</span>
        </div>
        {(appData.sampel || []).map((s) => {
          const id = String(s['ID Sampel'] || '');
          const latest = getLatestProfilRow(appData.profil, id);
          const sum = computeSampleSummary(appData, id, latest);
          return (
            <div className="sample-row-card" key={id} onClick={() => onOpenSample(id, false)}>
              <div className="sample-top">
                <span className="sample-id">{id}</span>
                <span className={`badge ${latest ? 'badge-ok' : 'badge-warn'}`}>{latest ? 'Ada Data' : 'Baru'}</span>
              </div>
              <div className="sample-name">{(latest && latest['Nama Kepala Rumah Tangga']) || s['Nama Rumah Tangga'] || '-'}</div>
              <div className="sample-meta">{s['Nama SLS'] || ''}</div>
              <div className="meta-dates">
                <span className="badge badge-ok">Profile: {sum.profileTs}</span>
                <span className="badge">BL/BLp/S: {sum.blText}</span>
                <span className="badge badge-warn">HR/HRp/LK: {sum.hrText}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
