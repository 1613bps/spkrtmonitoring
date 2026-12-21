const API_URL = import.meta.env.VITE_APPS_SCRIPT_URL || '';

async function callApi(action, body = {}) {
  if (!API_URL || API_URL.includes('YOUR_DEPLOYMENT_ID')) {
    throw new Error('VITE_APPS_SCRIPT_URL belum diatur. Isi file .env atau Environment Variable di Vercel.');
  }

  // Gunakan text/plain agar browser tidak mengirim preflight OPTIONS (CORS aman dengan Apps Script)
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...body })
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal menghubungi backend Apps Script.`);
  }

  const json = await res.json();
  if (!json || json.ok === false) {
    throw new Error((json && json.message) || 'Terjadi kesalahan pada server.');
  }
  return json;
}

export const api = {
  login: (email, password) => callApi('login', { email, password }),
  getInitialData: (user, forceRefresh = false) => callApi('getInitialData', { user, forceRefresh }),
  saveKunjungan: (payload) => callApi('saveKunjungan', { payload }),
  saveProfil: (payload) => callApi('saveProfil', { payload }),
  saveKomoditasBatch: (items, meta) => callApi('saveKomoditasBatch', { items, meta })
};
