import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { STORAGE_KEYS } from '../utils/helpers';

export default function LoginView({ onLoginSuccess, setLoading }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      const creds = JSON.parse(localStorage.getItem(STORAGE_KEYS.SAVED_CREDS) || '{}');
      if (creds.email) setEmail(creds.email);
      if (creds.password) setPassword(creds.password);
    } catch {
      // ignore
    }
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    const cleanPass = password.trim();
    if (!cleanEmail || !cleanPass) {
      setError('Email dan password wajib diisi.');
      return;
    }

    setSubmitting(true);
    setLoading(true, 'Memverifikasi akun...');
    try {
      const res = await api.login(cleanEmail, cleanPass);
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
      localStorage.setItem(STORAGE_KEYS.LOGGED_IN, '1');
      localStorage.setItem(STORAGE_KEYS.SAVED_CREDS, JSON.stringify({ email: cleanEmail, password: cleanPass }));
      setLoading(false);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message || 'Gagal login.');
      setLoading(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand" style={{ marginBottom: 16 }}>
          <div className="brand-dot">1613</div>
          <div className="brand-text">
            <h1>Monitoring SPKRT 1613</h1>
            <p>BPS Kabupaten Musi Rawas Utara</p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <label>Email Petugas <span className="req">*</span></label>
          <input
            type="email"
            autoComplete="username"
            placeholder="nama@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <label>Password <span className="req">*</span></label>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Masukkan password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Memproses...' : 'Masuk Aplikasi'}
          </button>
        </form>
        {error && <div className="err">{error}</div>}
      </div>
    </div>
  );
}
