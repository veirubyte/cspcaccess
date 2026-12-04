import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import {
  IconAlert,
  IconCalendar,
  IconClock,
  IconClose,
  IconDashboard,
  IconHistory,
  IconMonitor,
  IconPin,
  IconSettings,
  IconUsers,
} from '../../lib/icons.jsx';

export default function Sidebar({ mobileOpen, onCloseMobile }) {
  const { user, isTeacherLike } = useAuth();
  const {
    rooms,
    summary,
    selectedRoom,
    setSelectedRoom,
    studentContext,
    teacherContext,
  } = useLabData();

  const activeRoomObj = rooms.find((r) => r.id === selectedRoom) || null;
  const capSource = activeRoomObj ? activeRoomObj.counts : summary;
  const pct =
    capSource && capSource.total > 0
      ? Math.round((capSource.occupied / capSource.total) * 100)
      : 0;

  const activeStudentSchedule = studentContext?.activeSchedule || null;
  const teacherActive = teacherContext?.activeSchedule || null;
  const teacherUpcoming = teacherContext?.upcomingSchedule || null;

  return (
    <>
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <IconMonitor />
          </div>
          <div className="brand-text">
            <span className="brand-title">CSPC A.C.C.E.S.S.</span>
            <span className="brand-sub">CCS Computer Laboratory Hub</span>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close"
            aria-label="Close navigation"
            onClick={onCloseMobile}
          >
            <IconClose />
          </button>
        </div>

        {/* Student Locked Room Card */}
        {user?.role === 'student' ? (
          <div className="room-card">
            <div className="room-label">
              <IconPin />
              <span>ASSIGNED LABORATORY</span>
            </div>
            <select
              className="room-select"
              value={activeStudentSchedule?.roomId || ''}
              disabled
              aria-label="Assigned laboratory room"
            >
              {activeStudentSchedule ? (
                <option value={activeStudentSchedule.roomId}>
                  {activeStudentSchedule.roomName}
                </option>
              ) : (
                <option value="">Locked — Outside Scheduled Hours</option>
              )}
            </select>
            <div className="mt-1.5">
              {activeStudentSchedule ? (
                <span className="room-locked-tag">
                  {activeStudentSchedule.roomCode} (ACTIVE)
                </span>
              ) : (
                <span
                  className="room-locked-tag"
                  style={{
                    color: 'var(--warning)',
                    background: 'var(--warning-bg)',
                    borderColor: 'var(--warning)',
                  }}
                >
                  NO ACTIVE SCHEDULE
                </span>
              )}
            </div>
          </div>
        ) : null}

        {/* Teacher / Program Head Auto-Driven Current Schedule Card */}
        {isTeacherLike ? (
          <div className="room-card">
            <div className="room-label">
              <IconCalendar />
              <span>CURRENT SCHEDULE</span>
            </div>
            {teacherActive ? (
              <div className="sidebar-schedule-block active">
                <div className="sidebar-schedule-badge">ACTIVE NOW</div>
                <div className="sidebar-schedule-subject">{teacherActive.subject}</div>
                <div className="sidebar-schedule-row">
                  <IconUsers />
                  <span>{teacherActive.section}</span>
                </div>
                <div className="sidebar-schedule-row">
                  <IconMonitor />
                  <span>{teacherActive.roomName}</span>
                </div>
                <div className="sidebar-schedule-row">
                  <IconClock />
                  <span>
                    {teacherActive.dayOfWeek} • {teacherActive.timeRange}
                  </span>
                </div>
                <div className="sidebar-schedule-id">{teacherActive.id}</div>
              </div>
            ) : (
              <div className="sidebar-schedule-block inactive">
                <span className="sidebar-schedule-none">
                  No active laboratory schedule
                </span>
                {teacherUpcoming ? (
                  <div className="sidebar-schedule-upcoming">
                    <strong className="text-[var(--text)]">Next: </strong>
                    {teacherUpcoming.dayOfWeek} • {teacherUpcoming.timeRange}
                    <br />
                    <span className="text-[10.5px] opacity-90">
                      {teacherUpcoming.section} • {teacherUpcoming.roomCode}
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {/* 9-Laboratory Instant Switcher (Admin, Program Head, Teacher) */}
        {user?.role !== 'student' ? (
          <div className="room-card" style={{ marginTop: isTeacherLike ? 0 : undefined }}>
            <div className="room-label">
              <IconPin />
              <span>ACTIVE ROOM (9 CCS LABS)</span>
            </div>
            <select
              className="room-select"
              aria-label="Select laboratory room"
              value={selectedRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
            >
              <option value="all">All 9 CCS Laboratories (72 PCs)</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <nav className="nav-scroll">
          <span className="nav-heading">Overview</span>
          <ul className="nav-list">
            <li>
              <NavLink
                to="/dashboard"
                onClick={onCloseMobile}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <IconDashboard />
                <span>Dashboard</span>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/stations"
                onClick={onCloseMobile}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <IconMonitor />
                <span>PC Stations</span>
                <span className="badge-count">
                  {summary.available}/{summary.total}
                </span>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/tickets"
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `nav-item ${summary.openIncidents > 0 ? 'alert-badge' : ''} ${
                    isActive ? 'active' : ''
                  }`
                }
              >
                <IconAlert />
                <span>
                  {user?.role === 'student' ? 'My Incident Reports' : 'Incident Reports'}
                </span>
                <span className="badge-count">{summary.openIncidents}</span>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/usage"
                onClick={onCloseMobile}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <IconHistory />
                <span>
                  {user?.role === 'student' ? 'My Usage History' : 'PC Usage History'}
                </span>
              </NavLink>
            </li>
            {user?.role !== 'student' ? (
              <li>
                <NavLink
                  to="/students"
                  onClick={onCloseMobile}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <IconUsers />
                  <span>Checked-In Students</span>
                </NavLink>
              </li>
            ) : null}
          </ul>

          <span className="nav-heading">Manage</span>
          <ul className="nav-list">
            <li>
              <NavLink
                to={user?.role === 'programHead' ? '/schedules/manage' : '/schedules'}
                onClick={onCloseMobile}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <IconCalendar />
                <span>
                  {user?.role === 'programHead' ? 'Manage Schedules' : 'Class Schedules'}
                </span>
              </NavLink>
            </li>
            {user?.role === 'admin' ? (
              <li>
                <NavLink
                  to="/admin/settings"
                  onClick={onCloseMobile}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <IconSettings />
                  <span>System Settings</span>
                </NavLink>
              </li>
            ) : null}
          </ul>
        </nav>

        <div className="capacity-widget">
          <div className="capacity-head">
            <span>{activeRoomObj ? `${activeRoomObj.code} Capacity` : 'Total Lab Capacity'}</span>
            <span className="capacity-pct">{pct}%</span>
          </div>
          <div className="capacity-track">
            <div className="capacity-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="capacity-note">
            {capSource.occupied} occupied • {capSource.available} available •{' '}
            {(capSource.pending || 0) +
              (capSource.maintenance || 0) +
              (capSource.out_of_order || 0)}{' '}
            need attention
          </p>
        </div>

        <div className="sidebar-foot">
          <div className="session-note">
            <span className="dot" />
            <span>Live sync • 1.5s real-time polling</span>
          </div>
        </div>
      </aside>

      <div
        className={`sidebar-backdrop ${mobileOpen ? 'show' : ''}`}
        onClick={onCloseMobile}
      />
    </>
  );
}
