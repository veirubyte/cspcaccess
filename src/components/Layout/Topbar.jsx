import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconCheck,
  IconLogout,
  IconMonitor,
  IconPlus,
  IconSearch,
} from '../../lib/icons.jsx';
import { fmtTime, roleAvatarGradient, roleBadgeLabel } from '../../lib/time.js';

const PAGE_TITLES = {
  '/dashboard': ['Dashboard Overview', 'CCS Computer Laboratory Hub'],
  '/stations': ['PC Stations Floor Plan', 'Live status across all 9 CCS laboratories'],
  '/tickets': ['Incident Reports', 'Direct PC trouble tickets & repair lifecycle'],
  '/usage': ['PC Usage & Audit Logs', 'Permanent workstation accountability records'],
  '/students': ['Checked-In Students', 'Live student attendance across CCS labs'],
  '/schedules': ['Class Schedules', 'Weekly laboratory timetable & room allocations'],
  '/schedules/manage': ['Manage Program Schedules', 'Program Head schedule CRUD & conflict guard'],
  '/admin/settings': ['System Settings', 'Laboratory configuration & institutional RBAC'],
};

export default function Topbar({ onOpenMobile }) {
  const { user, authConfig, isTeacherLike, loginWithDemo, logout } = useAuth();
  const {
    studentContext,
    incidents,
    checkOut,
    setReportTarget,
    setScheduleModalTarget,
  } = useLabData();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();

  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const [title, crumb] = PAGE_TITLES[location.pathname] || [
    'CSPC A.C.C.E.S.S.',
    'CCS Computer Laboratory Hub',
  ];

  // Keyboard shortcut `/` to focus global search
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Click outside dropdowns
  useEffect(() => {
    const onDocClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // TC-21: Global Audit Search routing
  const handleGlobalSearch = (e) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim();
    if (!q) return;

    if (/^INC-/i.test(q)) {
      navigate(`/tickets?q=${encodeURIComponent(q)}`);
    } else if (/^SCH-/i.test(q)) {
      navigate(`/schedules?q=${encodeURIComponent(q)}`);
    } else if (/^PC-/i.test(q)) {
      if (user?.role === 'student') {
        navigate(`/usage?q=${encodeURIComponent(q)}`);
      } else {
        navigate(`/usage?q=${encodeURIComponent(q)}`);
      }
    } else {
      navigate(`/usage?q=${encodeURIComponent(q)}`);
    }
  };

  const handleCheckout = async () => {
    try {
      const res = await checkOut();
      const wsStatus = res.workstation?.derived_status;
      toast(
        'success',
        'Checked out successfully',
        wsStatus === 'pending' || wsStatus === 'maintenance'
          ? `${res.session.pcCode} remains locked for IT inspection.`
          : `${res.session.pcCode} is now AVAILABLE and your session is archived.`
      );
    } catch (err) {
      toast('danger', 'Check-out failed', err.message);
    }
  };

  const handleSwitchPersona = async (personaEmail) => {
    setProfileOpen(false);
    try {
      const switched = await loginWithDemo(personaEmail);
      toast(
        'info',
        'Switched institutional persona',
        `Signed in as ${switched.fullName} (${roleBadgeLabel(switched.role)}).`
      );
      navigate('/dashboard');
    } catch (err) {
      toast('danger', 'Persona switch failed', err.message);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    toast('info', 'Signed out', 'Your institutional session has ended.');
    navigate('/login');
  };

  const activeSession = studentContext?.activeSession || null;
  const latestIncident = incidents[0] || null;

  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn menu-toggle"
        aria-label="Open navigation"
        onClick={onOpenMobile}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      <div className="page-heading">
        <h1>{title}</h1>
        <span className="crumbs">{crumb}</span>
      </div>

      <div className="search-wrap">
        <IconSearch />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleGlobalSearch}
          placeholder="Search student ID (2024-00125), PC-15, or INC-10…"
          aria-label="Global audit search"
        />
        <kbd className="search-kbd">/</kbd>
      </div>

      <div className="topbar-actions">
        {/* Student Quick Actions */}
        {user?.role === 'student' ? (
          activeSession ? (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setReportTarget({ pcCode: activeSession.pcCode, roomId: activeSession.roomId })}
              >
                <IconPlus />
                <span className="hidden sm:inline">Report a Problem</span>
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCheckout}>
                <IconLogout />
                <span className="hidden sm:inline">Check Out ({activeSession.pcCode})</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/stations')}
            >
              <IconMonitor />
              <span className="hidden sm:inline">Select a PC</span>
            </button>
          )
        ) : null}

        {/* Teacher & Program Head Quick Actions (TC-17) */}
        {isTeacherLike ? (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setReportTarget({ pcCode: '', roomId: '' })}
          >
            <IconAlert />
            <span className="hidden md:inline">Report PC Issue</span>
          </button>
        ) : null}

        {user?.role === 'programHead' ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setScheduleModalTarget({ mode: 'create', schedule: null })}
          >
            <IconPlus />
            <span className="hidden md:inline">Add Master Schedule</span>
          </button>
        ) : null}

        {user?.role === 'admin' ? (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/tickets')}
          >
            <IconAlert />
            <span className="hidden sm:inline">Manage Incidents</span>
          </button>
        ) : null}

        <div className="topbar-divider" />

        {/* Dark / Light Theme Toggle */}
        <button
          type="button"
          className="icon-btn"
          aria-label="Toggle dark mode"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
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

        {/* Notifications Dropdown */}
        <div className="notif-wrap" ref={notifRef}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Notifications"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
          >
            <IconBell />
          </button>
          {latestIncident && latestIncident.status !== 'RESOLVED' ? (
            <span className="notif-dot" />
          ) : null}
          {notifOpen ? (
            <div className="dropdown" style={{ minWidth: 290 }}>
              <div className="dropdown-label">Live Laboratory Activity</div>
              <div className="dropdown-item" style={{ cursor: 'default' }}>
                <div className="modal-icon" style={{ width: 28, height: 28, borderRadius: 8 }}>
                  <IconAlert />
                </div>
                <div className="dropdown-item-text">
                  <span className="text-xs">
                    {latestIncident
                      ? `${latestIncident.id} on ${latestIncident.pcCode} (${latestIncident.status})`
                      : 'No open incident tickets'}
                  </span>
                  <small>{latestIncident ? fmtTime(latestIncident.createdAt) : 'All clear'}</small>
                </div>
              </div>
              <div className="dropdown-item" style={{ cursor: 'default' }}>
                <div className="modal-icon" style={{ width: 28, height: 28, borderRadius: 8 }}>
                  <IconCalendar />
                </div>
                <div className="dropdown-item-text">
                  <span className="text-xs">PostgreSQL schedules synchronized</span>
                  <small>Asia/Manila institutional clock</small>
                </div>
              </div>
              <div className="dropdown-item" style={{ cursor: 'default' }}>
                <div className="modal-icon" style={{ width: 28, height: 28, borderRadius: 8 }}>
                  <IconCheck />
                </div>
                <div className="dropdown-item-text">
                  <span className="text-xs">9 CCS Labs (72 PCs) monitored live</span>
                  <small>1.5s polling active</small>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* User Profile & Optional Defense Persona Switcher */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            className="profile-btn"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
          >
            <div
              className="avatar"
              style={{ background: roleAvatarGradient(user?.role) }}
            >
              {user?.initials || 'CS'}
            </div>
            <div className="profile-info">
              <span className="profile-name">{user?.fullName}</span>
              <span className={`role-badge ${user?.role}`}>
                {roleBadgeLabel(user?.role)}
              </span>
            </div>
            <svg className="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {profileOpen ? (
            <div className="dropdown">
              <div className="px-2 py-1.5 border-b border-[var(--border)] mb-1">
                <div className="text-xs font-bold text-[var(--text)]">{user?.fullName}</div>
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  {user?.email}
                </div>
                {user?.studentId || user?.section || user?.program ? (
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    {[user?.studentId, user?.section || user?.program].filter(Boolean).join(' • ')}
                  </div>
                ) : null}
              </div>

              {authConfig.demoLoginEnabled && authConfig.demoPersonas?.length > 0 ? (
                <>
                  <div className="dropdown-label">Defense Mode • Switch Persona</div>
                  {authConfig.demoPersonas.map((p) => (
                    <button
                      key={p.email}
                      type="button"
                      className={`dropdown-item ${p.email === user?.email ? 'active' : ''}`}
                      onClick={() => handleSwitchPersona(p.email)}
                    >
                      <div
                        className="avatar mini-avatar"
                        style={{ background: roleAvatarGradient(p.role) }}
                      >
                        {p.initials}
                      </div>
                      <div className="dropdown-item-text">
                        <span>{p.fullName}</span>
                        <small>
                          {roleBadgeLabel(p.role)}
                          {p.program ? ` • ${p.program}` : ''}
                          {p.section ? ` • ${p.section}` : ''}
                        </small>
                      </div>
                    </button>
                  ))}
                  <div className="dropdown-divider" />
                </>
              ) : null}

              <button type="button" className="dropdown-item" onClick={handleLogout}>
                <IconLogout style={{ width: 17, height: 17, margin: '0 5px' }} />
                <span>Sign out</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
