import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import AdminDashboard from './components/AdminDashboard';
import LoginView from './components/LoginView';
import PmlView from './components/PmlView';
import PplView from './components/PplView';
import ProfilEditor from './components/ProfilEditor';
import { STORAGE_KEYS, getInitials, norm } from './utils/helpers';
import { flushOfflineQueue, getQueueCount } from './utils/offlineQueue';

const ADMIN_NAV = [
  { tab: 'admin-overview', icon: '▦', label: 'Dashboard', title: 'Ringkasan Dashboard' },
  { tab: 'admin-hierarchy', icon: '👥', label: 'Alokasi PML & PPL', title: 'Alokasi PML & PPL' },
  { tab: 'admin-profil', icon: '📄', label: 'Data Profile Sampel', title: 'Data Profile Sampel' },
  { tab: 'admin-kunjungan', icon: '📋', label: 'Log Kunjungan', title: 'Log Kunjungan' }
];

const EMPTY_DATA = {
  alokasi: [],
  sampel: [],
  jadwal: [],
  kunjungan: [],
  profil: [],
  refProfil: [],
  komoditas: [],
  stats: {}
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const loggedIn = localStorage.getItem(STORAGE_KEYS.LOGGED_IN);
      const raw = localStorage.getItem(STORAGE_KEYS.USER);
      if (raw && loggedIn !== '0') return JSON.parse(raw);
    } catch {
      // ignore
    }
    return null;
  });

  const [appData, setAppData] = useState(EMPTY_DATA);
  const [tab, setTab] = useState('');
  const [editorState, setEditorState] = useState(null); // { sampleId, readOnly }
  const [loading, setLoadingState] = useState({ show: false, text: 'Memuat data...' });
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [pendingCount, setPendingCount] = useState(() => getQueueCount());
  const [toastMsg, setToastMsg] = useState('');

  const getDataCacheKey = (u) =>
    `spkrt1613_data_${String(u?.role || 'guest').toUpperCase()}_${String(u?.email || '').toLowerCase()}`;

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(window.__spkrtToastTimer);
    window.__spkrtToastTimer = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const setLoading = useCallback((show, text = 'Memuat data...') => {
    setLoadingState({ show, text });
  }, []);

  const role = String(user?.role || '').trim().toUpperCase();
  const isAdmin = role === 'ADMIN';
  const isPml = role === 'PML';

  useEffect(() => {
    if (!user) {
      document.body.className = '';
      return;
    }
    document.body.className = isAdmin ? 'role-admin' : 'role-mobile';
    setTab(isAdmin ? 'admin-overview' : isPml ? 'pml-dashboard' : 'dashboard');
  }, [user, isAdmin, isPml]);

  const loadData = useCallback(
    async (activeUser, forceRefresh = true, silent = false) => {
      const targetUser = activeUser || user;
      if (!targetUser) return;
      if (silent) setSyncing(true);
      else setLoading(true, 'Menyinkronkan data dari Spreadsheet...');
      try {
        const res = await api.getInitialData(targetUser, forceRefresh);
        const nextData = res.data || EMPTY_DATA;
        setAppData(nextData);
        try {
          localStorage.setItem(getDataCacheKey(targetUser), JSON.stringify(nextData));
        } catch {
          // ignore quota exceeded
        }
      } catch (err) {
        if (!silent) toast(err.message || 'Gagal memuat data.');
      } finally {
        if (silent) setSyncing(false);
        else setLoading(false);
      }
    },
    [user, setLoading, toast]
  );

  useEffect(() => {
    if (!user) return;
    let hasCache = false;
    try {
      const cachedRaw = localStorage.getItem(getDataCacheKey(user));
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed && typeof parsed === 'object') {
          setAppData(parsed);
          hasCache = true;
        }
      }
    } catch {
      // ignore
    }
    if (hasCache) setLoading(false);
    loadData(user, hasCache, hasCache);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFlushQueue = useCallback(async () => {
    const countBefore = getQueueCount();
    if (!countBefore || !navigator.onLine) return;
    setSyncing(true);
    try {
      const { sent, remaining } = await flushOfflineQueue(api);
      setPendingCount(remaining);
      if (sent > 0) {
        toast(`${sent} data offline berhasil disinkronkan!`);
        if (user) loadData(user, true, true);
      }
    } finally {
      setSyncing(false);
    }
  }, [user, toast, loadData]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      handleFlushQueue();
    };
    const onOffline = () => setIsOnline(false);
    const onQueueChange = () => setPendingCount(getQueueCount());

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('spkrt-queue-change', onQueueChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('spkrt-queue-change', onQueueChange);
    };
  }, [handleFlushQueue]);

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.setItem(STORAGE_KEYS.LOGGED_IN, '0');
    setUser(null);
    setAppData(EMPTY_DATA);
    setEditorState(null);
  }

  function handleOpenSample(sampleId, readOnly = false) {
    setEditorState({ sampleId, readOnly: readOnly || isPml });
  }

  const activeAdminNav = ADMIN_NAV.find((n) => n.tab === tab) || ADMIN_NAV[0];
  const aktifCount = (appData.jadwal || []).filter((j) => norm(j['Tampilkan']) === 'iya').length;
  const periode = (appData.jadwal?.[0] && appData.jadwal[0]['Periode']) || 'Triwulan I';

  return (
    <>
      {toastMsg && <div className="toast">{toastMsg}</div>}

      {loading.show && (
        <div className="loading-overlay">
          <div className="loading-box">
            <div className="spinner" />
            <div className="loading-text">{loading.text}</div>
          </div>
        </div>
      )}

      {!user ? (
        <LoginView
          onLoginSuccess={(u) => setUser(u)}
          setLoading={setLoading}
        />
      ) : (
        <div className="app-shell">
          {isAdmin && (
            <aside className="sidebar">
              <div>
                <div className="sidebar-top">
                  <div className="brand">
                    <div className="brand-dot">1613</div>
                    <div className="brand-text">
                      <h1>SPKRT 1613</h1>
                      <p>Dashboard Admin</p>
                    </div>
                  </div>
                </div>
                <nav className="nav-list">
                  {ADMIN_NAV.map((item) => (
                    <div
                      key={item.tab}
                      className={`nav-item ${tab === item.tab ? 'active' : ''}`}
                      onClick={() => {
                        setEditorState(null);
                        setTab(item.tab);
                      }}
                    >
                      <span className="nav-ico">{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </nav>
              </div>
              <div className="sidebar-footer">
                <div className="period-card">
                  <div className="period-label">Periode Berjalan</div>
                  <div className="period-value">{periode} · 2027</div>
                  <div className="period-sub">{aktifCount} jadwal aktif dipantau</div>
                </div>
              </div>
            </aside>
          )}

          <div className="main">
            <div className="topbar">
              <div style={{ minWidth: 0, flex: '1 1 auto', overflow: 'hidden' }}>
                <div className="topbar-title">
                  {isAdmin ? activeAdminNav.title : user.nama || 'SPKRT 1613'}
                </div>
                {!isAdmin && <div className="topbar-sub">{role} • {user.email}</div>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {isAdmin && (
                  <div className="admin-user-chip">
                    <span className="admin-user-avatar">{getInitials(user.nama)}</span>
                    <div>
                      <div className="admin-user-name">{user.nama}</div>
                      <div className="admin-user-role">Admin</div>
                    </div>
                  </div>
                )}
                <button className="btn btn-outline btn-sm" onClick={() => loadData(user, true, false)}>
                  {syncing ? '↻ Sync...' : '↻ Refresh'}
                </button>
                <button className="btn btn-danger-soft btn-sm" onClick={handleLogout}>⇥ Keluar</button>
              </div>
            </div>

            <div className="content">
              {(!isOnline || pendingCount > 0) && (
                <div
                  className="card"
                  style={{
                    background: isOnline ? 'var(--warn-soft)' : '#fde8e6',
                    borderColor: isOnline ? '#f3dfb8' : '#f6c9c5',
                    padding: '10px 13px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: isOnline ? 'var(--warn)' : 'var(--danger)' }}>
                    {!isOnline
                      ? '⚠ Sedang offline — data yang disimpan akan masuk antrean lokal.'
                      : `⏳ ${pendingCount} data menunggu sinkronisasi ke server.`}
                  </div>
                  {isOnline && pendingCount > 0 && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={handleFlushQueue}>
                      {syncing ? '↻ Mengirim...' : '↻ Kirim Ulang'}
                    </button>
                  )}
                </div>
              )}
              {editorState ? (
                <ProfilEditor
                  sampleId={editorState.sampleId}
                  readOnly={editorState.readOnly}
                  currentUser={user}
                  appData={appData}
                  onClose={() => setEditorState(null)}
                  onSaved={() => loadData(user, true)}
                  toast={toast}
                  setLoading={setLoading}
                />
              ) : isAdmin ? (
                <AdminDashboard tab={tab || 'admin-overview'} appData={appData} />
              ) : isPml ? (
                <PmlView
                  tab={tab || 'pml-dashboard'}
                  appData={appData}
                  currentUser={user}
                  onOpenSample={handleOpenSample}
                  onRefresh={() => loadData(user, true)}
                  toast={toast}
                  setLoading={setLoading}
                />
              ) : (
                <PplView
                  tab={tab || 'dashboard'}
                  appData={appData}
                  currentUser={user}
                  onOpenSample={handleOpenSample}
                  onRefresh={() => loadData(user, true)}
                  toast={toast}
                  setLoading={setLoading}
                />
              )}
            </div>
          </div>

          <nav className="bottom-nav">
            {isAdmin ? (
              <>
                <button type="button" className={`bnav-item ${tab === 'admin-overview' ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('admin-overview'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
                  <span>Dashboard</span>
                </button>
                <button type="button" className={`bnav-item ${tab === 'admin-hierarchy' ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('admin-hierarchy'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                  <span>Alokasi</span>
                </button>
                <button type="button" className={`bnav-item ${tab === 'admin-profil' ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('admin-profil'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>
                  <span>Profil</span>
                </button>
                <button type="button" className={`bnav-item ${tab === 'admin-kunjungan' ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('admin-kunjungan'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
                  <span>Log</span>
                </button>
              </>
            ) : isPml ? (
                <>
                  <button type="button" className={`bnav-item ${tab === 'pml-dashboard' && !editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('pml-dashboard'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>
                    <span>Beranda</span>
                  </button>
                  <button type="button" className={`bnav-item ${tab === 'pml-kunjungan' && !editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('pml-kunjungan'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
                    <span>Pengawasan</span>
                  </button>
                  <button type="button" className={`bnav-item ${tab === 'pml-profil' || editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('pml-profil'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></svg>
                    <span>Profil</span>
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className={`bnav-item ${tab === 'dashboard' && !editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('dashboard'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>
                    <span>Beranda</span>
                  </button>
                  <button type="button" className={`bnav-item ${tab === 'kunjungan' && !editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('kunjungan'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
                    <span>Kunjungan</span>
                  </button>
                  <button type="button" className={`bnav-item ${tab === 'profil' || editorState ? 'active' : ''}`} onClick={() => { setEditorState(null); setTab('profil'); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    <span>Profil</span>
                  </button>
                </>
              )}
          </nav>
        </div>
      )}
    </>
  );
}
