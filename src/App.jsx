import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import AdminDashboard from './components/AdminDashboard';
import LoginView from './components/LoginView';
import PmlView from './components/PmlView';
import PplView from './components/PplView';
import ProfilEditor from './components/ProfilEditor';
import { STORAGE_KEYS, getInitials, norm } from './utils/helpers';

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
    loadData(user, hasCache, hasCache);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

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

          {!isAdmin && (
            <nav className="bottom-nav">
              {isPml ? (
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
          )}
        </div>
      )}
    </>
  );
}
