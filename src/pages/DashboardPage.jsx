import React from 'react';
import { useNavigate } from 'react-router-dom';
import StatusDonut from '../components/Charts/StatusDonut.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconClose,
  IconInfo,
  IconLogout,
  IconMonitor,
  IconPlus,
  IconUsers,
  IconWrench,
} from '../lib/icons.jsx';
import {
  fmtDateTime,
  fmtTime,
  incidentChipClass,
  minutesElapsed,
  statusDisplayLabel,
} from '../lib/time.js';

export default function DashboardPage() {
  const { user, isTeacherLike } = useAuth();
  const {
    summary,
    rooms,
    selectedRoom,
    setSelectedRoom,
    schedules,
    incidents,
    usageSessions,
    studentContext,
    teacherContext,
    checkOut,
    setReportTarget,
    setIncidentModalTarget,
  } = useLabData();
  const { toast } = useToast();
  const navigate = useNavigate();

  const activeRoomFilterObj =
    selectedRoom !== 'all' ? rooms.find((r) => r.id === selectedRoom) : null;
  const kpiCounts = activeRoomFilterObj ? activeRoomFilterObj.counts : summary;

  // ==================== ADMIN OVERVIEW ====================
  if (user?.role === 'admin') {
    const recentIncidents = incidents.slice(0, 5);
    const recentUsage = usageSessions.slice(0, 6);

    return (
      <div className="view-enter">
        <div className="view-head">
          <div>
            <h2>
              Dashboard Overview
              {activeRoomFilterObj ? ` — ${activeRoomFilterObj.code}` : ''}
            </h2>
            <p>
              Real-time snapshot of laboratory occupancy, schedules, incident tickets,
              and workstation status across{' '}
              {activeRoomFilterObj ? activeRoomFilterObj.name : 'all 9 CCS laboratories'}.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {activeRoomFilterObj ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedRoom('all')}
              >
                Show All 9 Labs (72 PCs)
              </button>
            ) : null}
            <span className="live-pulse">
              <span className="dot" />
              <span>Synced every 1.5s</span>
            </span>
          </div>
        </div>

        <div className="stat-grid stat-grid-3">
          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon gray">
                <IconMonitor />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.total}</div>
            <div className="stat-label">Total PCs</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon green">
                <IconCheck />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.available}</div>
            <div className="stat-label">Available PCs</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon blue">
                <IconUsers />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.occupied}</div>
            <div className="stat-label">Occupied PCs</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon amber">
                <IconAlert />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.pending}</div>
            <div className="stat-label">Pending / Reported</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon orange">
                <IconWrench />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.maintenance}</div>
            <div className="stat-label">Under Maintenance</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon red">
                <IconAlert />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.out_of_order || 0}</div>
            <div className="stat-label">Out of Order PCs</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon gray">
                <IconClose />
              </div>
            </div>
            <div className="stat-value">{kpiCounts.unavailable}</div>
            <div className="stat-label">Unavailable PCs</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon cyan">
                <IconUsers />
              </div>
            </div>
            <div className="stat-value">{summary.activeStudents}</div>
            <div className="stat-label">Active students (all labs)</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon red">
                <IconAlert />
              </div>
            </div>
            <div className="stat-value">{summary.openIncidents}</div>
            <div className="stat-label">Open incident tickets</div>
          </div>
        </div>

        <div className="panel-grid">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h3>PC status breakdown</h3>
                <div className="sub">
                  {activeRoomFilterObj ? activeRoomFilterObj.name : 'All 9 CCS rooms, live'}
                </div>
              </div>
            </div>
            <StatusDonut counts={kpiCounts} />
          </div>

          <div className="panel table-panel">
            <div className="panel-head">
              <div>
                <h3>Recent incident reports</h3>
                <div className="sub">Click any ticket to verify, repair, or resolve</div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => navigate('/tickets')}
              >
                View all
              </button>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Incident</th>
                    <th>PC</th>
                    <th>Reporter</th>
                    <th>Status</th>
                    <th>Reported</th>
                  </tr>
                </thead>
                <tbody>
                  {recentIncidents.length ? (
                    recentIncidents.map((inc) => (
                      <tr
                        key={inc.id}
                        className="cursor-pointer"
                        onClick={() => setIncidentModalTarget(inc)}
                      >
                        <td className="mono font-bold">{inc.id}</td>
                        <td className="mono">
                          {inc.pcCode}
                          <span className="cell-sub">{inc.roomCode}</span>
                        </td>
                        <td>{inc.reporterName}</td>
                        <td>
                          <span className={`chip ${incidentChipClass(inc.status)}`}>
                            {inc.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="mono">{fmtTime(inc.createdAt)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr className="empty-row">
                      <td colSpan={5}>No incidents reported yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="panel table-panel">
          <div className="panel-head">
            <div>
              <h3>Recent PC usage</h3>
              <div className="sub">Most recent check-ins and check-outs across the 9 labs</div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/usage')}
            >
              View all
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>PC</th>
                  <th>Student</th>
                  <th>Section</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Incident</th>
                </tr>
              </thead>
              <tbody>
                {recentUsage.length ? (
                  recentUsage.map((h) => (
                    <tr key={h.id}>
                      <td className="mono">
                        <strong>{h.pcCode}</strong>
                        <span className="cell-sub">{h.roomCode}</span>
                      </td>
                      <td>
                        {h.studentName}
                        <span className="cell-sub">{h.studentId}</span>
                      </td>
                      <td>{h.section}</td>
                      <td className="mono">{fmtDateTime(h.checkInAt)}</td>
                      <td className="mono">
                        {h.checkOutAt ? (
                          fmtDateTime(h.checkOutAt)
                        ) : (
                          <span className="chip occupied">In lab</span>
                        )}
                      </td>
                      <td>
                        {h.incidentId ? (
                          <span className={`chip ${incidentChipClass(h.incidentStatus)}`}>
                            {h.incidentId}
                          </span>
                        ) : (
                          <span className="muted-cell">None</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="empty-row">
                    <td colSpan={6}>No usage sessions recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== TEACHER & PROGRAM HEAD OVERVIEW ====================
  if (isTeacherLike) {
    const mySchedules = schedules.filter((s) => Number(s.teacherId) === user.id);
    const monitoredSections = teacherContext?.monitoredSections || user.assignedSections || [];
    const activeStudentsInSections = usageSessions.filter(
      (s) => s.status === 'IN_LAB'
    ).length;
    const openClassIncidents = incidents.filter(
      (i) => i.status !== 'RESOLVED' && i.status !== 'DISMISSED'
    ).length;

    // Proper Unicode bullet separator `•` in JSX (fixing the static prototype's raw `&bull;` bug!)
    const headerSub =
      user.role === 'programHead'
        ? `${user.program} Program Head: ${
            monitoredSections.length ? monitoredSections.join(', ') : user.program
          } • Active faculty & program monitoring`
        : `Assigned Sections: ${
            monitoredSections.length ? monitoredSections.join(', ') : 'None'
          } • Active teacher monitoring`;

    return (
      <div className="view-enter">
        <div className="view-head">
          <div>
            <h2>Class &amp; Laboratory Monitoring</h2>
            <p>{headerSub}</p>
          </div>
          <span className="live-pulse">
            <span className="dot" />
            <span>Live-synced (1.5s)</span>
          </span>
        </div>

        <div className="stat-grid stat-grid-3">
          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon blue">
                <IconUsers />
              </div>
            </div>
            <div className="stat-value">{activeStudentsInSections}</div>
            <div className="stat-label">My students in lab now</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon amber">
                <IconAlert />
              </div>
            </div>
            <div className="stat-value">{openClassIncidents}</div>
            <div className="stat-label">Open incidents in my queue</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon gray">
                <IconCalendar />
              </div>
            </div>
            <div className="stat-value">{mySchedules.length}</div>
            <div className="stat-label">Assigned teaching schedules</div>
          </div>
        </div>

        <div className="panel table-panel mb-4">
          <div className="panel-head">
            <div>
              <h3>My Assigned Laboratory Schedules</h3>
              <div className="sub">Rooms and class hours designated to your teaching load</div>
            </div>
            {user.role === 'programHead' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/schedules/manage')}
              >
                Manage {user.program} Schedules
              </button>
            ) : null}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Schedule ID</th>
                  <th>Class / Section</th>
                  <th>Laboratory Room</th>
                  <th>Day</th>
                  <th>Scheduled Time</th>
                  <th>Current Status</th>
                </tr>
              </thead>
              <tbody>
                {mySchedules.length ? (
                  mySchedules.map((s) => (
                    <tr key={s.id}>
                      <td className="mono">
                        <strong>{s.id}</strong>
                        <span className="cell-sub">{s.subject}</span>
                      </td>
                      <td>
                        <strong>{s.section}</strong>
                      </td>
                      <td>{s.roomName}</td>
                      <td>{s.dayOfWeek}</td>
                      <td className="mono">{s.timeRange}</td>
                      <td>
                        {s.isActiveNow ? (
                          <span className="chip active-schedule">ACTIVE NOW</span>
                        ) : (
                          <span className="chip upcoming-schedule">Scheduled</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="empty-row">
                    <td colSpan={6}>No laboratory schedules assigned to you yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel table-panel mb-4">
          <div className="panel-head">
            <div>
              <h3>My students — live &amp; recent sessions</h3>
              <div className="sub">Attendance and workstation accountability for your classes</div>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Section</th>
                  <th>PC</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {usageSessions.slice(0, 10).length ? (
                  usageSessions.slice(0, 10).map((h) => (
                    <tr key={h.id}>
                      <td>
                        {h.studentName}
                        <span className="cell-sub">{h.studentId}</span>
                      </td>
                      <td>{h.section}</td>
                      <td className="mono">
                        {h.pcCode}
                        <span className="cell-sub">{h.roomCode}</span>
                      </td>
                      <td className="mono">{fmtDateTime(h.checkInAt)}</td>
                      <td className="mono">
                        {h.checkOutAt ? fmtDateTime(h.checkOutAt) : '—'}
                      </td>
                      <td>
                        {h.checkOutAt ? (
                          <span className="chip resolved">Checked out</span>
                        ) : (
                          <span className="chip occupied">In lab</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="empty-row">
                    <td colSpan={6}>No student sessions recorded for your sections yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* TC-20: Teacher Incident Queue with Student Name, Status, & Admin Repair Notes */}
        <div className="panel table-panel">
          <div className="panel-head">
            <div>
              <h3>Incidents in my class &amp; laboratory rooms</h3>
              <div className="sub">
                Live incident status and IT technician repair notes for your sections
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setReportTarget({ pcCode: '', roomId: '' })}
            >
              <IconPlus />
              <span>Report PC Issue</span>
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Student / Reporter</th>
                  <th>PC</th>
                  <th>Problem Remark</th>
                  <th>Status</th>
                  <th>IT Repair / Resolution Note</th>
                </tr>
              </thead>
              <tbody>
                {incidents.length ? (
                  incidents.slice(0, 10).map((inc) => (
                    <tr
                      key={inc.id}
                      className="cursor-pointer"
                      onClick={() => setIncidentModalTarget(inc)}
                    >
                      <td className="mono">
                        <strong>{inc.id}</strong>
                        <span className="cell-sub">{inc.scheduleId || '—'}</span>
                      </td>
                      <td>
                        {inc.reporterName}
                        <span className="cell-sub">{inc.section}</span>
                      </td>
                      <td className="mono">
                        {inc.pcCode}
                        <span className="cell-sub">{inc.roomCode}</span>
                      </td>
                      <td>{inc.remark}</td>
                      <td>
                        <span className={`chip ${incidentChipClass(inc.status)}`}>
                          {inc.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="muted-cell">
                        {inc.resolutionNote || inc.adminNote || '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="empty-row">
                    <td colSpan={6}>No incidents reported in your sections.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== STUDENT OVERVIEW ====================
  const activeSchedule = studentContext?.activeSchedule || null;
  const upcomingSchedule = studentContext?.upcomingSchedule || null;
  const activeSession = studentContext?.activeSession || null;

  const handleStudentCheckout = async () => {
    try {
      const res = await checkOut();
      toast(
        'success',
        'Checked out',
        `${res.session.pcCode} session ended and saved to your usage history.`
      );
    } catch (err) {
      toast('danger', 'Check-out failed', err.message);
    }
  };

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>Welcome back, {user?.fullName}</h2>
          <p>
            Check into an available workstation during your scheduled laboratory class,
            or manage your active PC session below.
          </p>
        </div>
        <span className="live-pulse">
          <span className="dot" />
          <span>
            {user?.studentId} • {user?.section}
          </span>
        </span>
      </div>

      {/* TC-09 / TC-10 Student Schedule Gate Banner */}
      {activeSchedule ? (
        <div className="schedule-banner active">
          <div className="schedule-banner-icon">
            <IconCheck />
          </div>
          <div className="schedule-banner-text">
            <strong>Active Laboratory Schedule: {activeSchedule.roomName}</strong>
            <p>
              Your class has an active laboratory schedule right now. You are authorized
              to select any AVAILABLE workstation in {activeSchedule.roomName}.
            </p>
            <div className="schedule-meta-pills">
              <span className="schedule-meta-pill">
                <strong>Class:</strong> {activeSchedule.section}
              </span>
              <span className="schedule-meta-pill">
                <strong>Subject:</strong> {activeSchedule.subject}
              </span>
              <span className="schedule-meta-pill">
                <strong>Instructor:</strong> {activeSchedule.teacherName}
              </span>
              <span className="schedule-meta-pill">
                <strong>Window:</strong> {activeSchedule.dayOfWeek},{' '}
                {activeSchedule.timeRange}
              </span>
              <span className="schedule-meta-pill font-mono">
                {activeSchedule.id}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="schedule-banner inactive">
          <div className="schedule-banner-icon">
            <IconInfo />
          </div>
          <div className="schedule-banner-text">
            <strong>No active laboratory schedule for your class at this time</strong>
            <p>
              Students in <strong>{user?.section || 'your section'}</strong> may only
              check into laboratory workstations during authorized class hours.
              Workstation selection is currently locked.
            </p>
            {upcomingSchedule ? (
              <div className="mt-1.5 text-xs font-semibold text-[var(--text)]">
                Next scheduled period: {upcomingSchedule.dayOfWeek},{' '}
                {upcomingSchedule.timeRange} in {upcomingSchedule.roomName} (Instructor:{' '}
                {upcomingSchedule.teacherName})
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Active Session Card */}
      {activeSession ? (
        <div className="session-card has-session">
          <div className="session-active-head">
            <div>
              <div className="session-pc-name">{activeSession.pcCode}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {activeSession.roomName} • Schedule: {activeSession.scheduleId || '—'}
              </div>
            </div>
            <span className={`chip ${activeSession.derivedStatus || 'occupied'}`}>
              {statusDisplayLabel(activeSession.derivedStatus || 'occupied')}
            </span>
          </div>

          <div className="session-meta-grid">
            <div className="session-meta-item">
              <span>Checked in</span>
              <strong>{fmtTime(activeSession.checkInAt)}</strong>
            </div>
            <div className="session-meta-item">
              <span>Time in lab</span>
              <strong>{minutesElapsed(activeSession.checkInAt)} min</strong>
            </div>
            <div className="session-meta-item">
              <span>Class / Section</span>
              <strong>{activeSession.section}</strong>
            </div>
            <div className="session-meta-item">
              <span>Instructor</span>
              <strong>{activeSession.teacherName}</strong>
            </div>
          </div>

          <div className="session-actions">
            <button
              type="button"
              className="btn btn-outline"
              disabled={Boolean(activeSession.activeTicketId)}
              onClick={() =>
                setReportTarget({
                  pcCode: activeSession.pcCode,
                  roomId: activeSession.roomId,
                })
              }
            >
              <IconPlus />
              <span>
                {activeSession.activeTicketId
                  ? `Already reported — pending IT review (${activeSession.activeTicketId})`
                  : 'Report a Problem'}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleStudentCheckout}
            >
              <IconLogout />
              <span>Check Out</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="session-card">
          <div className="session-empty">
            {activeSchedule ? (
              <>
                <p>
                  You are not currently checked into a workstation. Your class is active
                  in <strong>{activeSchedule.roomName}</strong>. Select an available PC to
                  begin your session.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate('/stations')}
                >
                  <IconMonitor />
                  <span>Select a PC in {activeSchedule.roomCode}</span>
                </button>
              </>
            ) : (
              <>
                <p>
                  Workstation check-in is restricted to scheduled laboratory periods.
                  Please wait until your scheduled laboratory period begins.
                </p>
                <button type="button" className="btn btn-outline" disabled>
                  <IconMonitor />
                  <span>Check-In Locked (No Active Schedule)</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Student Personal Usage History (TC-22 strictly /api/usage/me) */}
      <div className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>My usage history</h3>
            <div className="sub">
              Your private past laboratory sessions and linked equipment reports
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/usage')}
          >
            Full history
          </button>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PC</th>
                <th>Laboratory</th>
                <th>Schedule</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Incident</th>
              </tr>
            </thead>
            <tbody>
              {usageSessions.length ? (
                usageSessions.map((h) => (
                  <tr key={h.id}>
                    <td className="mono font-bold">{h.pcCode}</td>
                    <td>{h.roomCode}</td>
                    <td className="mono">{h.scheduleId || '—'}</td>
                    <td className="mono">{fmtDateTime(h.checkInAt)}</td>
                    <td className="mono">
                      {h.checkOutAt ? (
                        fmtDateTime(h.checkOutAt)
                      ) : (
                        <span className="chip occupied">In lab</span>
                      )}
                    </td>
                    <td>
                      {h.incidentId ? (
                        <span className={`chip ${incidentChipClass(h.incidentStatus)}`}>
                          {h.incidentId}
                        </span>
                      ) : (
                        <span className="muted-cell">None</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="empty-row">
                  <td colSpan={6}>No past sessions recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
