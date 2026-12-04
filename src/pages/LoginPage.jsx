import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { IconAlert, IconCheck, IconMonitor } from '../lib/icons.jsx';
import { roleAvatarGradient, roleBadgeLabel } from '../lib/time.js';

export default function LoginPage() {
  const { user, loading, authConfig, loginWithGoogle, loginWithDemo } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [errorBanner, setErrorBanner] = useState('');
  const [busyEmail, setBusyEmail] = useState('');
  const [testEmailInput, setTestEmailInput] = useState('');

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleGoogleSuccess = async (credentialResponse) => {
    setErrorBanner('');
    try {
      const signedIn = await loginWithGoogle(credentialResponse.credential);
      toast(
        'success',
        'Institutional login verified',
        `Welcome, ${signedIn.fullName} (${roleBadgeLabel(signedIn.role)}).`
      );
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleDemoSignIn = async (email) => {
    setErrorBanner('');
    setBusyEmail(email);
    try {
      const signedIn = await loginWithDemo(email);
      toast(
        'success',
        'Signed in',
        `Authenticated as ${signedIn.fullName} (${roleBadgeLabel(signedIn.role)}).`
      );
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErrorBanner(err.message);
    } finally {
      setBusyEmail('');
    }
  };

  const handleManualEmailTest = async (e) => {
    e.preventDefault();
    if (!testEmailInput.trim()) return;
    await handleDemoSignIn(testEmailInput.trim());
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="brand-mark">
            <IconMonitor />
          </div>
          <div>
            <div className="font-extrabold text-sm tracking-tight">CSPC A.C.C.E.S.S.</div>
            <div className="text-xs text-[var(--text-muted)]">
              CCS Computer Laboratory Hub
            </div>
          </div>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
            </svg>
          )}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-xl bg-[var(--surface)] border border-[var(--border)] rounded-[18px] shadow-[var(--shadow-lg)] p-7 sm:p-9">
          <div className="flex items-center gap-3.5 mb-5">
            <div className="brand-mark" style={{ width: 46, height: 46, borderRadius: 13 }}>
              <IconMonitor />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold m-0 tracking-tight">
                CSPC A.C.C.E.S.S.
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] m-0">
                Automated Computer Center, Equipment, Schedule, and Support System
              </p>
            </div>
          </div>

          <div className="identity-strip mb-5">
            <IconCheck style={{ width: 16, height: 16, color: 'var(--success)' }} />
            <span>
              Institutional Single Sign-On — strictly restricted to{' '}
              <strong className="font-mono">@my.cspc.edu.ph</strong> Google Workspace
              accounts.
            </span>
          </div>

          {/* TC-02 Domain Rejection Alert */}
          {errorBanner ? (
            <div className="conflict-alert mb-5" role="alert">
              <IconAlert />
              <span>{errorBanner}</span>
            </div>
          ) : null}

          {/* Primary Google OAuth 2.0 Sign-In */}
          <div className="bg-[var(--surface-alt)] border border-[var(--border)] rounded-xl p-5 flex flex-col items-center text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
              Institutional Google OAuth 2.0 Sign-In
            </div>

            {authConfig.googleClientId ? (
              <div className="my-1">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() =>
                    setErrorBanner('Google OAuth sign-in was cancelled or failed.')
                  }
                  hosted_domain="my.cspc.edu.ph"
                  shape="rectangular"
                  theme={isDark ? 'filled_black' : 'outline'}
                  size="large"
                  text="signin_with"
                />
              </div>
            ) : (
              <div className="text-xs text-[var(--text-secondary)] max-w-md py-2">
                Configure <code className="font-mono">GOOGLE_CLIENT_ID</code> (and{' '}
                <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code>) in your
                environment to enable the live Google OAuth button.
              </div>
            )}

            <p className="text-[11.5px] text-[var(--text-muted)] mt-3 mb-0">
              Personal <code className="font-mono">@gmail.com</code> or external accounts
              are automatically rejected on the backend (HTTP 403).
            </p>
          </div>

          {/* Optional Live Defense Presentation Mode */}
          {authConfig.demoLoginEnabled ? (
            <div className="mt-6 pt-6 border-t border-[var(--border)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--blue-600)]">
                  Live Defense Presentation Mode (4 Institutional Personas)
                </span>
                <span className="chip active-schedule">DEMO ENABLED</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                {(authConfig.demoPersonas || []).map((p) => (
                  <button
                    key={p.email}
                    type="button"
                    disabled={Boolean(busyEmail)}
                    onClick={() => handleDemoSignIn(p.email)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] hover:border-[var(--blue-500)] transition text-left"
                  >
                    <div
                      className="avatar"
                      style={{ background: roleAvatarGradient(p.role) }}
                    >
                      {p.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{p.fullName}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                        {p.email}
                      </div>
                      <div className="mt-1">
                        <span className={`role-badge ${p.role}`}>
                          {roleBadgeLabel(p.role)}
                          {p.program ? ` • ${p.program}` : ''}
                          {p.section ? ` • ${p.section}` : ''}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Domain Guard Tester for TC-02 */}
              <form onSubmit={handleManualEmailTest} className="flex gap-2 items-center">
                <input
                  type="email"
                  value={testEmailInput}
                  onChange={(e) => setTestEmailInput(e.target.value)}
                  placeholder="Test domain guard (e.g., test.outsider@gmail.com)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-alt)]"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setTestEmailInput('test.outsider@gmail.com')}
                >
                  Fill Outsider
                </button>
                <button type="submit" className="btn btn-outline btn-sm">
                  Verify Domain
                </button>
              </form>
            </div>
          ) : null}
        </div>
      </div>

      <footer className="app-footer">
        <span className="app-footer-brand">&copy; 2026 CSPC A.C.C.E.S.S.</span>
        <span>College of Computer Studies • Computer Laboratory Hub</span>
      </footer>
    </div>
  );
}
