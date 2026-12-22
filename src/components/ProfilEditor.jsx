import React, { useMemo, useState } from 'react';
import { api } from '../api/client';
import {
  STEPPERS,
  buildSampleStatusMaps,
  computeSampleSummary,
  getLatestProfilRow,
  getSampleMeta,
  normProbeStatus,
  nowDateLabel,
  resolveSavedStatus,
  setSampleMeta
} from '../utils/helpers';

const isYes = (v) => String(v || '').toLowerCase() === 'ya';

function SwitchRow({ label, checked, onChange, disabled }) {
  return (
    <div className="switch-row">
      <span>{label}</span>
      <label className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
        <span className="slider" />
      </label>
    </div>
  );
}

export default function ProfilEditor({
  sampleId,
  readOnly,
  currentUser,
  appData,
  onClose,
  onSaved,
  toast,
  setLoading
}) {
  const sample = useMemo(
    () => (appData.sampel || []).find((s) => String(s['ID Sampel']) === String(sampleId)) || {},
    [appData.sampel, sampleId]
  );
  const latest = useMemo(() => getLatestProfilRow(appData.profil, sampleId), [appData.profil, sampleId]);
  const metaLocal = useMemo(() => getSampleMeta(sampleId), [sampleId]);
  const initialSummary = useMemo(
    () => computeSampleSummary(appData, sampleId, latest),
    [appData, sampleId, latest]
  );

  const [menu, setMenu] = useState('profile');
  const [activeProfilId, setActiveProfilId] = useState((latest && latest['ID Profil']) || '');
  const [lblProfile, setLblProfile] = useState(initialSummary.profileTs);
  const [lblBl, setLblBl] = useState(initialSummary.blText);
  const [lblHr, setLblHr] = useState(initialSummary.hrText);
  const [saving, setSaving] = useState(false);

  const p = latest || {};
  const [form, setForm] = useState({
    namaKrt: p['Nama Kepala Rumah Tangga'] || sample['Nama Rumah Tangga'] || '',
    sls: sample['Nama SLS'] || '',
    nks: metaLocal.nks || '',
    bayi: Number(p['Bayi 0-2 Th'] || 0),
    balita: Number(p['Balita 3-5 Th (PAUD/TK)'] || 0),
    sd: Number(p['Anak SD'] || 0),
    smpSma: Number(p['Anak SMP/SMA'] || 0),
    kuliah: Number(p['Kuliah (Diploma/S1 ke atas)'] || 0),
    perempuan10: Number(p['Perempuan >10 Th'] || 0),
    lakiDewasa: Number(p['Laki-laki Dewasa 15-59 Th'] || 0),
    lansia: Number(p['Lansia 60+ Th'] || 0),
    adaBekerja: isYes(p['Ada yang Bekerja']),
    buruh: isYes(p['Bekerja sebagai Buruh/Karyawan']),
    pengusaha: isYes(p['Bekerja sebagai Pengusaha']),
    artMakan: isYes(p['ART/Sopir/Satpam Makan di Rumah']),
    angkutanPribadi: isYes(p['Angkutan Pribadi']),
    angkutanUmum: isYes(p['Angkutan Umum/Ojek/Berbayar']),
    pesanAngkutanOnline: isYes(p['Pesan Angkutan via Internet']),
    statusTempatTinggal: p['Status Tempat Tinggal'] || 'Milik sendiri',
    jenisLantai: p['Jenis Lantai'] || 'Keramik/marmer/ubin',
    atapBukanBeton: isYes(p['Atap Bukan Beton/Genteng']),
    dindingBukanTembok: isYes(p['Dinding Bukan Tembok']),
    tanahHakMilik: isYes(p['Tanah Hak Milik/HGB/Hak Pakai']),
    bangunanCampuran: isYes(p['Bangunan Campuran (Ada Usaha)']),
    luas100: isYes(p['Luas >= 100 m2']),
    airKemasan: isYes(p['Air Minum Kemasan/Isi Ulang']),
    leding: isYes(p['Leding/PDAM']),
    sumur: isYes(p['Sumur/Sumur Bor/Mata Air']),
    airHujan: isYes(p['Air Hujan/Permukaan']),
    airBeli: isYes(p['Air Membeli/Langganan']),
    listrik: p['Listrik'] || 'PLN prabayar (token)',
    bahanBakar: p['Bahan Bakar Memasak'] || 'LPG/gas kota',
    asetMobil: isYes(p['Aset: Mobil']),
    asetMotor: isYes(p['Aset: Sepeda Motor']),
    asetPerahu: isYes(p['Aset: Perahu/Kapal Motor']),
    asetSepeda: isYes(p['Aset: Sepeda']),
    asetAc: isYes(p['Aset: AC']),
    asetLemariEs: isYes(p['Aset: Lemari Es']),
    asetHp: isYes(p['Aset: Telepon Seluler']),
    asetTvBerbayar: isYes(p['Aset: TV Berbayar']),
    asetInternet: isYes(p['Aset: Internet']),
    asetLayananDigital: isYes(p['Aset: Layanan Digital Berbayar']),
    perjalananNonKerja: isYes(p['Perjalanan Bukan Sekolah/Kerja']),
    keluhanKesehatan: isYes(p['Keluhan Kesehatan']),
    berobat: isYes(p['Berobat']),
    jaminanKesehatan: p['Jaminan Kesehatan'] || 'Pakai jaminan',
    belanjaOnline: isYes(p['Belanja Online']),
    pembayaranDigital: isYes(p['Pembayaran Digital'])
  });

  const buildProbingFromForm = (f) => {
    const active = new Set(['BASE']);
    if (f.bayi > 0) active.add('BAYI');
    if (f.balita > 0) active.add('BALITA');
    if (f.sd > 0) active.add('SD');
    if (f.smpSma > 0) active.add('SMP');
    if (f.kuliah > 0) active.add('KULIAH');
    if (f.perempuan10 > 0) active.add('PRP');
    if (f.lakiDewasa > 0) active.add('LKI');
    if (f.lansia > 0) active.add('LANSIA');
    if (f.buruh) active.add('BURUH');
    if (f.pengusaha) active.add('USAHA');
    if (f.artMakan) active.add('ART');
    if (f.asetMobil || f.asetMotor) active.add('MOBIL_MOTOR');
    if (f.asetAc) active.add('AC_KULKAS');
    if (f.asetInternet) active.add('INTERNET');
    if (f.asetLayananDigital) active.add('DIGITAL');
    if (f.keluhanKesehatan || f.berobat) active.add('KESEHATAN');
    if (f.belanjaOnline) active.add('BELANJA_ONLINE');
    if (f.pembayaranDigital) active.add('BAYAR_DIGITAL');

    const maps = buildSampleStatusMaps(appData.komoditas, sampleId);
    const all = (appData.refProfil || [])
      .filter((r) => active.has(String(r['Kode Pemicu'] || '').trim().toUpperCase()))
      .map((r) => {
        const kelompok = String(r['Kelompok Kuesioner'] || '').trim();
        const kode = String(r['Kode Komoditas'] || '').trim();
        const nama = String(r['Nama Komoditas / Pengeluaran'] || '').trim();
        const jenis = String(r['Jenis Kuesioner'] || 'BL').trim();
        return {
          kelompokKuesioner: kelompok,
          jenisKuesioner: jenis,
          kodePemicu: String(r['Kode Pemicu'] || 'BASE').trim(),
          kodeKomoditas: kode,
          itemRekomendasi: nama,
          prevStatus: resolveSavedStatus(maps, kode, nama)
        };
      });

    const isHr = (x) =>
      /HR|LK/i.test(x.kelompokKuesioner) || /\b(HR|HRP|LK)\b/i.test(x.jenisKuesioner);
    return {
      hr: all.filter(isHr),
      bl: all.filter((x) => !isHr(x))
    };
  };

  const [probing, setProbing] = useState(() => buildProbingFromForm(form));

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));
  const changeStep = (k, delta) => {
    if (readOnly) return;
    setForm((prev) => ({ ...prev, [k]: Math.max(0, (Number(prev[k]) || 0) + delta) }));
  };

  const buildPayload = () => {
    const yn = (b) => (b ? 'Ya' : 'Tidak');
    return {
      idSampel: sampleId,
      emailPpl: currentUser.email,
      namaPpl: currentUser.nama,
      triwulan: 'Triwulan I',
      namaKrt: form.namaKrt.trim(),
      sls: form.sls.trim(),
      nks: form.nks.trim(),
      bayi: form.bayi,
      balita: form.balita,
      sd: form.sd,
      smpSma: form.smpSma,
      kuliah: form.kuliah,
      perempuan10: form.perempuan10,
      lakiDewasa: form.lakiDewasa,
      lansia: form.lansia,
      adaBekerja: yn(form.adaBekerja),
      buruh: yn(form.buruh),
      pengusaha: yn(form.pengusaha),
      artMakan: yn(form.artMakan),
      angkutanPribadi: yn(form.angkutanPribadi),
      angkutanUmum: yn(form.angkutanUmum),
      pesanAngkutanOnline: yn(form.pesanAngkutanOnline),
      statusTempatTinggal: form.statusTempatTinggal,
      jenisLantai: form.jenisLantai,
      atapBukanBeton: yn(form.atapBukanBeton),
      dindingBukanTembok: yn(form.dindingBukanTembok),
      tanahHakMilik: yn(form.tanahHakMilik),
      bangunanCampuran: yn(form.bangunanCampuran),
      luas100: yn(form.luas100),
      airKemasan: yn(form.airKemasan),
      leding: yn(form.leding),
      sumur: yn(form.sumur),
      airHujan: yn(form.airHujan),
      airBeli: yn(form.airBeli),
      listrik: form.listrik,
      bahanBakar: form.bahanBakar,
      asetMobil: yn(form.asetMobil),
      asetMotor: yn(form.asetMotor),
      asetPerahu: yn(form.asetPerahu),
      asetSepeda: yn(form.asetSepeda),
      asetAc: yn(form.asetAc),
      asetLemariEs: yn(form.asetLemariEs),
      asetHp: yn(form.asetHp),
      asetTvBerbayar: yn(form.asetTvBerbayar),
      asetInternet: yn(form.asetInternet),
      asetLayananDigital: yn(form.asetLayananDigital),
      perjalananNonKerja: yn(form.perjalananNonKerja),
      keluhanKesehatan: yn(form.keluhanKesehatan),
      berobat: yn(form.berobat),
      jaminanKesehatan: form.jaminanKesehatan,
      belanjaOnline: yn(form.belanjaOnline),
      pembayaranDigital: yn(form.pembayaranDigital)
    };
  };

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (readOnly) return;
    setSaving(true);
    setLoading(true, 'Menyimpan profil responden...');
    try {
      const res = await api.saveProfil(buildPayload());
      setActiveProfilId(res.idProfil);
      const stamp = nowDateLabel();
      setSampleMeta(sampleId, { profileDate: stamp, nks: form.nks });
      setLblProfile(stamp);
      setProbing(buildProbingFromForm(form));
      toast(`Profile tersimpan (${stamp})`);
      await onSaved();
    } catch (err) {
      toast(err.message || 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
      setLoading(false);
    }
  }

  async function handleSaveProbing(e, group) {
    e.preventDefault();
    if (readOnly) return;
    const isBl = group === 'bl';
    const arr = isBl ? probing.bl : probing.hr;
    const items = arr.map((it) => ({ ...it, statusProbing: normProbeStatus(it.prevStatus) }));
    const adaCount = items.filter((x) => x.statusProbing === 'Ada').length;
    const countText = `${adaCount}/${items.length} ada`;

    setSaving(true);
    setLoading(true, 'Menyimpan probing komoditas...');
    try {
      const res = await api.saveKomoditasBatch(items, {
        triwulan: 'Triwulan I',
        emailPpl: currentUser.email,
        namaPpl: currentUser.nama,
        idSampel: sampleId,
        idProfil: activeProfilId,
        namaKrt: form.namaKrt.trim()
      });
      const stamp = nowDateLabel();
      setSampleMeta(
        sampleId,
        isBl ? { blDate: stamp, blCountText: countText } : { hrDate: stamp, hrCountText: countText }
      );
      if (isBl) setLblBl(`${countText} • ${stamp}`);
      else setLblHr(`${countText} • ${stamp}`);
      toast(`${res.savedCount} item tersimpan (${countText} • ${stamp})`);
      await onSaved();
    } catch (err) {
      toast(err.message || 'Gagal menyimpan probing.');
    } finally {
      setSaving(false);
      setLoading(false);
    }
  }

  const updateProbeStatus = (group, idx, val) => {
    if (readOnly) return;
    setProbing((prev) => {
      const copy = [...prev[group]];
      copy[idx] = { ...copy[idx], prevStatus: normProbeStatus(val) };
      return { ...prev, [group]: copy };
    });
  };

  const blAda = probing.bl.filter((x) => x.prevStatus === 'Ada').length;
  const hrAda = probing.hr.filter((x) => x.prevStatus === 'Ada').length;

  return (
    <div>
      <div className="card">
        <div className="card-head">
          <div>
            <div className="sample-id">
              {sampleId}
              {readOnly ? ' • READ-ONLY' : ''}
            </div>
            <h2>{form.namaKrt || sampleId}</h2>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Daftar Card
          </button>
        </div>
        <div className="subtabs subtabs-3">
          <button type="button" className={`subtab ${menu === 'profile' ? 'active' : ''}`} onClick={() => setMenu('profile')}>
            Profile
          </button>
          <button type="button" className={`subtab ${menu === 'bl' ? 'active' : ''}`} onClick={() => setMenu('bl')}>
            BL/BLp/S
          </button>
          <button type="button" className={`subtab ${menu === 'hr' ? 'active' : ''}`} onClick={() => setMenu('hr')}>
            HR/HRp/LK
          </button>
        </div>
        <div className="meta-dates">
          <span className="badge badge-ok">Profile: {lblProfile}</span>
          <span className="badge">BL/BLp/S: {lblBl}</span>
          <span className="badge badge-warn">HR/HRp/LK: {lblHr}</span>
        </div>
      </div>

      {menu === 'profile' && (
        <form className="pf-form" onSubmit={handleSaveProfile}>
          <div className="pf-field">
            <label>NAMA KEPALA RUMAH TANGGA <span className="req">*</span></label>
            <input
              type="text"
              placeholder="Nama"
              required
              disabled={readOnly}
              value={form.namaKrt}
              onChange={(e) => setField('namaKrt', e.target.value)}
            />
          </div>
          <div className="pf-field">
            <label>SLS / ALAMAT (RT, RW, DUSUN)</label>
            <input
              type="text"
              placeholder="RT 02/RW 01, Dusun ..."
              disabled={readOnly}
              value={form.sls}
              onChange={(e) => setField('sls', e.target.value)}
            />
          </div>
          <div className="pf-field">
            <label>NKS (OPSIONAL)</label>
            <input
              type="text"
              placeholder="0123"
              disabled={readOnly}
              value={form.nks}
              onChange={(e) => setField('nks', e.target.value)}
            />
          </div>

          <div className="section-title">ANGGOTA RUMAH TANGGA (BLOK IV)</div>
          <div className="group-card">
            {STEPPERS.map((s) => (
              <div className="stepper-row" key={s.id}>
                <span>{s.label}</span>
                <div className="stepper">
                  <button type="button" className="step-btn" disabled={readOnly} onClick={() => changeStep(s.id, -1)}>−</button>
                  <span className="step-val">{form[s.id]}</span>
                  <button type="button" className="step-btn" disabled={readOnly} onClick={() => changeStep(s.id, 1)}>+</button>
                </div>
              </div>
            ))}
          </div>

          <div className="section-title">PEKERJAAN DAN ART</div>
          <div className="group-card">
            <SwitchRow label="Ada yang bekerja" checked={form.adaBekerja} onChange={(v) => setField('adaBekerja', v)} disabled={readOnly} />
            <SwitchRow label="Bekerja sebagai buruh/karyawan" checked={form.buruh} onChange={(v) => setField('buruh', v)} disabled={readOnly} />
            <SwitchRow label="Bekerja sebagai pengusaha" checked={form.pengusaha} onChange={(v) => setField('pengusaha', v)} disabled={readOnly} />
            <SwitchRow label="ART/sopir/satpam makan di rumah (IV.3)" checked={form.artMakan} onChange={(v) => setField('artMakan', v)} disabled={readOnly} />
          </div>

          <div className="section-title">SARANA ANGKUTAN SEKOLAH/KERJA (KOLOM 10 DAN 14)</div>
          <div className="group-card">
            <SwitchRow label="Kendaraan pribadi" checked={form.angkutanPribadi} onChange={(v) => setField('angkutanPribadi', v)} disabled={readOnly} />
            <SwitchRow label="Kendaraan umum, ojek, atau berbayar" checked={form.angkutanUmum} onChange={(v) => setField('angkutanUmum', v)} disabled={readOnly} />
            <SwitchRow label="Pesan angkutan lewat internet" checked={form.pesanAngkutanOnline} onChange={(v) => setField('pesanAngkutanOnline', v)} disabled={readOnly} />
          </div>

          <div className="section-title">TEMPAT TINGGAL (BLOK V NO. 1-7)</div>
          <div className="group-card">
            <div className="pf-inner-block">
              <div className="sub-label">Status tempat tinggal</div>
              <div className="seg-group seg-3 pf-seg-joined">
                {['Milik sendiri', 'Kontrak/sewa', 'Dinas/bebas sewa'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`seg-btn ${form.statusTempatTinggal === val ? 'active' : ''}`}
                    disabled={readOnly}
                    onClick={() => setField('statusTempatTinggal', val)}
                  >
                    {val}
                  </button>
                ))}
              </div>
              <div className="sub-label" style={{ marginTop: 14 }}>Lantai</div>
              <div className="seg-group seg-2 pf-seg-joined">
                {['Keramik/marmer/ubin', 'Kayu/semen/bambu/tanah'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`seg-btn ${form.jenisLantai === val ? 'active' : ''}`}
                    disabled={readOnly}
                    onClick={() => setField('jenisLantai', val)}
                  >
                    {val}
                  </button>
                ))}
              </div>
              <div className="sub-label" style={{ marginTop: 14, marginBottom: 4 }}>Atap, dinding, lahan, dan luas</div>
            </div>
            <SwitchRow label="Atap bukan beton/genteng" checked={form.atapBukanBeton} onChange={(v) => setField('atapBukanBeton', v)} disabled={readOnly} />
            <SwitchRow label="Dinding bukan tembok" checked={form.dindingBukanTembok} onChange={(v) => setField('dindingBukanTembok', v)} disabled={readOnly} />
            <SwitchRow label="Tanah hak milik/HGB/hak pakai" checked={form.tanahHakMilik} onChange={(v) => setField('tanahHakMilik', v)} disabled={readOnly} />
            <SwitchRow label="Bangunan campuran (ada usaha)" checked={form.bangunanCampuran} onChange={(v) => setField('bangunanCampuran', v)} disabled={readOnly} />
            <SwitchRow label="Luas 100 m2 atau lebih" checked={form.luas100} onChange={(v) => setField('luas100', v)} disabled={readOnly} />
          </div>

          <div className="section-title">AIR (BLOK V NO. 8-9)</div>
          <div className="group-card">
            <SwitchRow label="Air minum kemasan/isi ulang" checked={form.airKemasan} onChange={(v) => setField('airKemasan', v)} disabled={readOnly} />
            <SwitchRow label="Leding/PDAM" checked={form.leding} onChange={(v) => setField('leding', v)} disabled={readOnly} />
            <SwitchRow label="Sumur/sumur bor/mata air" checked={form.sumur} onChange={(v) => setField('sumur', v)} disabled={readOnly} />
            <SwitchRow label="Air hujan/permukaan" checked={form.airHujan} onChange={(v) => setField('airHujan', v)} disabled={readOnly} />
            <SwitchRow label="Air didapat dengan membeli/langganan" checked={form.airBeli} onChange={(v) => setField('airBeli', v)} disabled={readOnly} />
          </div>

          <div className="section-title">LISTRIK DAN MASAK (BLOK V NO. 10-11)</div>
          <div className="group-card">
            <div className="pf-inner-block">
              <div className="sub-label">Listrik</div>
              <div className="choice-list">
                {['PLN prabayar (token)', 'PLN pascabayar', 'Non-PLN', 'Tanpa listrik'].map((val) => (
                  <div
                    key={val}
                    className={`choice-item ${form.listrik === val ? 'active' : ''}`}
                    onClick={() => !readOnly && setField('listrik', val)}
                  >
                    {val}
                  </div>
                ))}
              </div>
              <div className="sub-label" style={{ marginTop: 14 }}>Bahan bakar memasak</div>
              <div className="choice-list" style={{ marginBottom: 4 }}>
                {['Listrik', 'LPG/gas kota', 'Minyak tanah', 'Kayu/arang/briket'].map((val) => (
                  <div
                    key={val}
                    className={`choice-item ${form.bahanBakar === val ? 'active' : ''}`}
                    onClick={() => !readOnly && setField('bahanBakar', val)}
                  >
                    {val}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="section-title">BARANG DIMILIKI (BLOK V NO. 12)</div>
          <div className="group-card">
            <SwitchRow label="Mobil" checked={form.asetMobil} onChange={(v) => setField('asetMobil', v)} disabled={readOnly} />
            <SwitchRow label="Sepeda motor" checked={form.asetMotor} onChange={(v) => setField('asetMotor', v)} disabled={readOnly} />
            <SwitchRow label="Perahu/kapal motor" checked={form.asetPerahu} onChange={(v) => setField('asetPerahu', v)} disabled={readOnly} />
            <SwitchRow label="Sepeda" checked={form.asetSepeda} onChange={(v) => setField('asetSepeda', v)} disabled={readOnly} />
            <SwitchRow label="AC" checked={form.asetAc} onChange={(v) => setField('asetAc', v)} disabled={readOnly} />
            <SwitchRow label="Lemari es" checked={form.asetLemariEs} onChange={(v) => setField('asetLemariEs', v)} disabled={readOnly} />
            <SwitchRow label="Telepon seluler" checked={form.asetHp} onChange={(v) => setField('asetHp', v)} disabled={readOnly} />
            <SwitchRow label="TV berbayar" checked={form.asetTvBerbayar} onChange={(v) => setField('asetTvBerbayar', v)} disabled={readOnly} />
            <SwitchRow label="Internet" checked={form.asetInternet} onChange={(v) => setField('asetInternet', v)} disabled={readOnly} />
            <SwitchRow label="Layanan digital berbayar" checked={form.asetLayananDigital} onChange={(v) => setField('asetLayananDigital', v)} disabled={readOnly} />
          </div>

          <div className="section-title">KEJADIAN DALAM PERIODE SURVEI (BLOK V NO. 13-17)</div>
          <div className="group-card">
            <SwitchRow label="Perjalanan bukan sekolah/kerja" checked={form.perjalananNonKerja} onChange={(v) => setField('perjalananNonKerja', v)} disabled={readOnly} />
            <SwitchRow label="Keluhan kesehatan" checked={form.keluhanKesehatan} onChange={(v) => setField('keluhanKesehatan', v)} disabled={readOnly} />
            <SwitchRow label="Berobat" checked={form.berobat} onChange={(v) => setField('berobat', v)} disabled={readOnly} />
            <div className="pf-inner-block">
              <div className="sub-label">Jaminan kesehatan</div>
              <div className="seg-group seg-2 pf-seg-joined" style={{ marginBottom: 4 }}>
                {['Pakai jaminan', 'Tanpa jaminan'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`seg-btn ${form.jaminanKesehatan === val ? 'active' : ''}`}
                    disabled={readOnly}
                    onClick={() => setField('jaminanKesehatan', val)}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
            <SwitchRow label="Belanja online" checked={form.belanjaOnline} onChange={(v) => setField('belanjaOnline', v)} disabled={readOnly} />
            <SwitchRow label="Pembayaran digital" checked={form.pembayaranDigital} onChange={(v) => setField('pembayaranDigital', v)} disabled={readOnly} />
          </div>

          {!readOnly && (
            <button className="btn pf-submit-btn" type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan dan lihat probing'}
            </button>
          )}
        </form>
      )}

      {menu === 'bl' && (
        <form className="card" onSubmit={(e) => handleSaveProbing(e, 'bl')}>
          <div className="card-head">
            <h2>Kelompok Bukan Makanan &amp; Sosio-Ekonomi</h2>
            <span className="badge">{blAda}/{probing.bl.length} ada</span>
          </div>
          {probing.bl.length === 0 ? (
            <div className="sample-meta" style={{ padding: '10px 0' }}>Tidak ada saran komoditas.</div>
          ) : (
            probing.bl.map((it, i) => (
              <div className="probe-row" key={`${it.kodeKomoditas}-${i}`}>
                <div className="probe-title">
                  <span className="badge" style={{ marginRight: 6 }}>{it.jenisKuesioner}</span>
                  {it.kodeKomoditas ? `${it.kodeKomoditas} — ` : ''}{it.itemRekomendasi}
                </div>
                <div className="probe-pills">
                  <button
                    type="button"
                    className={`probe-pill ${it.prevStatus === 'Ada' ? 'active' : ''}`}
                    data-val="Ada"
                    disabled={readOnly}
                    onClick={() => updateProbeStatus('bl', i, 'Ada')}
                  >
                    Ada
                  </button>
                  <button
                    type="button"
                    className={`probe-pill ${it.prevStatus === 'Tidak Ada' ? 'active' : ''}`}
                    data-val="Tidak Ada"
                    disabled={readOnly}
                    onClick={() => updateProbeStatus('bl', i, 'Tidak Ada')}
                  >
                    Tidak Ada
                  </button>
                </div>
              </div>
            ))
          )}
          {!readOnly && (
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan BL/BLp/S (Sesuai Tanggal Edit)'}
            </button>
          )}
        </form>
      )}

      {menu === 'hr' && (
        <form className="card" onSubmit={(e) => handleSaveProbing(e, 'hr')}>
          <div className="card-head">
            <h2>Kelompok Makanan, Minuman, Rokok, &amp; Tembakau</h2>
            <span className="badge">{hrAda}/{probing.hr.length} ada</span>
          </div>
          {probing.hr.length === 0 ? (
            <div className="sample-meta" style={{ padding: '10px 0' }}>Tidak ada saran komoditas.</div>
          ) : (
            probing.hr.map((it, i) => (
              <div className="probe-row" key={`${it.kodeKomoditas}-${i}`}>
                <div className="probe-title">
                  <span className="badge" style={{ marginRight: 6 }}>{it.jenisKuesioner}</span>
                  {it.kodeKomoditas ? `${it.kodeKomoditas} — ` : ''}{it.itemRekomendasi}
                </div>
                <div className="probe-pills">
                  <button
                    type="button"
                    className={`probe-pill ${it.prevStatus === 'Ada' ? 'active' : ''}`}
                    data-val="Ada"
                    disabled={readOnly}
                    onClick={() => updateProbeStatus('hr', i, 'Ada')}
                  >
                    Ada
                  </button>
                  <button
                    type="button"
                    className={`probe-pill ${it.prevStatus === 'Tidak Ada' ? 'active' : ''}`}
                    data-val="Tidak Ada"
                    disabled={readOnly}
                    onClick={() => updateProbeStatus('hr', i, 'Tidak Ada')}
                  >
                    Tidak Ada
                  </button>
                </div>
              </div>
            ))
          )}
          {!readOnly && (
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan HR/HRp/LK (Sesuai Tanggal Edit)'}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
