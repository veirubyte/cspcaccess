import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { IconAlert, IconCheck, IconClose, IconInfo } from '../lib/icons.jsx';
import { statusDisplayLabel } from '../lib/time.js';

export default function StationsPage() {
  const { user } = useAuth();
  const {
    rooms,
    workstations,
    selectedRoom,
    setSelectedRoom,
    studentContext,
    setCheckinTarget,
    setStationDetailTarget,
    setReportTarget,
  } = useLabData();
  const [statusFilter, setStatusFilter] = useState('all');

  const isStudent = user?.role === 'student';
  const activeSchedule = studentContext?.activeSchedule || null;
  const upcomingSchedule = studentContext?.upcomingSchedule || null;
  const myActiveSession = studentContext?.activeSession || null;

  // ==================== STUDENT FLOOR PLAN (SCHEDULE ENFORCED) ====================
  if (isStudent) {
    if (!activeSchedule) {
      return (
        <div className="view-enter">
          <div className="view-head">
            <div>
              <h2>Select a PC</h2>
              <p>Only AVAILABLE workstations in your assigned laboratory can be selected.</p>
            </div>
          </div>

          <div className="schedule-banner inactive">
            <div className="schedule-banner-icon">
              <IconInfo />
            </div>
            <div className="schedule-banner-text">
              <strong>No active laboratory schedule for your class at this time</strong>
              <p>
                Workstation access is locked. You can only view and select PCs when your
                section ({user?.section}) has an active laboratory schedule.
              </p>
            </div>
          </div>

          <div className="no-schedule-box">
            <div className="no-schedule-icon">
              <IconClose />
            </div>
            <h3>No active laboratory schedule for your class at this time</h3>
            <p>
              Students belonging to <strong>{user?.section}</strong> cannot browse or
              check into workstations outside authorized laboratory hours. Workstations in
              other CCS rooms are restricted.
            </p>
            {upcomingSchedule ? (
              <div className="mt-4">
                <span className="chip active-schedule">
                  Next Scheduled Period: {upcomingSchedule.dayOfWeek},{' '}
                  {upcomingSchedule.timeRange} • {upcomingSchedule.roomName} (
                  {upcomingSchedule.teacherName})
                </span>
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    const assignedStations = workstations.filter(
      (w) => w.roomId === activeSchedule.roomId
    );

    return (
      <div className="view-enter">
        <div className="view-head">
          <div>
            <h2>Select a PC — {activeSchedule.roomName}</h2>
            <p>
              Only AVAILABLE workstations in {activeSchedule.roomCode} can be selected
              under schedule {activeSchedule.id}.
            </p>
          </div>
        </div>

        <div className="schedule-banner active">
          <div className="schedule-banner-icon">
            <IconCheck />
          </div>
          <div className="schedule-banner-text">
            <strong>
              Class: {activeSchedule.section} • Instructor: {activeSchedule.teacherName}{' '}
              • Laboratory: {activeSchedule.roomName} • {activeSchedule.dayOfWeek},{' '}
              {activeSchedule.timeRange}
            </strong>
            <p>
              Displaying strictly the 8 workstations in your assigned laboratory room (
              {activeSchedule.roomCode}).
            </p>
          </div>
        </div>

        <div className="stations-toolbar">
          <div className="legend-inline">
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--success)' }} />
              <span className="name">Available</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--blue-500)' }} />
              <span className="name">Occupied</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--warning)' }} />
              <span className="name">Pending / Reported</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--orange)' }} />
              <span className="name">Under Maintenance</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--danger)' }} />
              <span className="name">Out of Order</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: 'var(--neutral)' }} />
              <span className="name">Unavailable</span>
            </div>
          </div>

          <select className="filter-select" value={activeSchedule.roomId} disabled>
            <option value={activeSchedule.roomId}>{activeSchedule.roomName}</option>
          </select>
        </div>

        <div className="stations-grid">
          {assignedStations.map((st) => {
            const isMine = myActiveSession?.pcCode === st.pcCode;
            const canUse = !myActiveSession && st.derivedStatus === 'available';

            return (
              <div key={st.id} className={`station-card st-${st.derivedStatus}`}>
                <div className="station-top">
                  <span className="station-id">{st.pcCode}</span>
                  <span className="station-dot" />
                </div>
                <div className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                  {st.roomCode}
                </div>
                <span className="station-status">
                  {isMine ? 'YOUR ACTIVE PC' : statusDisplayLabel(st.derivedStatus)}
                </span>

                {/* TC-18 Duplicate Prevention visibility */}
                {st.activeTicketId ? (
                  <div className="text-[10px] font-semibold text-[var(--warning)] leading-tight">
                    Already reported — pending IT review ({st.activeTicketId})
                  </div>
                ) : st.derivedStatus === 'out_of_order' ? (
                  <div className="text-[10px] font-semibold text-[var(--danger)] leading-tight">
                    Out of Order — awaiting hardware repair
                  </div>
                ) : null}

                <button
                  type="button"
                  className="btn btn-primary btn-sm use-pc-btn"
                  disabled={!canUse}
                  onClick={() => setCheckinTarget(st)}
                >
                  {isMine
                    ? 'Checked In'
                    : canUse
                    ? 'Use this PC'
                    : st.derivedStatus === 'out_of_order'
                    ? 'Out of Order'
                    : 'Not available'}
                </button>

                {!st.activeTicketId && !st.manualOutOfOrder ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm w-full justify-center text-[11px]"
                    onClick={() =>
                      setReportTarget({ pcCode: st.pcCode, roomId: st.roomId })
                    }
                  >
                    Report Issue
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== ADMIN / TEACHER / PROGRAM HEAD 9-LAB FLOOR PLAN ====================
  const visibleStations = workstations.filter((w) => {
    const matchesRoom = selectedRoom === 'all' || w.roomId === selectedRoom;
    const matchesStatus = statusFilter === 'all' || w.derivedStatus === statusFilter;
    return matchesRoom && matchesStatus;
  });

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>Live Laboratory Floor Plan (9 CCS Labs • 72 PCs)</h2>
          <p>
            Instant client-side room switching with 1.5-second live status synchronization.
            Click any workstation for audit details or actions.
          </p>
        </div>
        <span className="live-pulse">
          <span className="dot" />
          <span>1.5s live sync</span>
        </span>
      </div>

      {/* TC-14: Instant 9-Laboratory Pill Switcher */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        <button
          type="button"
          onClick={() => setSelectedRoom('all')}
          className={`btn btn-sm ${
            selectedRoom === 'all' ? 'btn-primary' : 'btn-outline'
          }`}
        >
          All 9 Labs (72)
        </button>
        {rooms.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedRoom(r.id)}
            className={`btn btn-sm ${
              selectedRoom === r.id ? 'btn-primary' : 'btn-outline'
            }`}
          >
            <span>{r.code}</span>
            <span className="font-mono text-[10.5px] opacity-85">
              {r.counts.available}/{r.counts.total}
            </span>
          </button>
        ))}
      </div>

      <div className="stations-toolbar">
        <div className="legend-inline">
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--success)' }} />
            <span className="name">Available</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--blue-500)' }} />
            <span className="name">Occupied</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--warning)' }} />
            <span className="name">Pending / Reported</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--orange)' }} />
            <span className="name">Under Maintenance</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--danger)' }} />
            <span className="name">Out of Order</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: 'var(--neutral)' }} />
            <span className="name">Unavailable</span>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          <select
            className="filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter workstations by status"
          >
            <option value="all">All statuses</option>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="pending">Pending / Reported</option>
            <option value="maintenance">Under Maintenance</option>
            <option value="out_of_order">Out of Order</option>
            <option value="unavailable">Unavailable</option>
          </select>

          <select
            className="filter-select"
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            aria-label="Filter workstations by laboratory room"
          >
            <option value="all">All 9 CCS Laboratories (72 PCs)</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="stations-grid">
        {visibleStations.map((st) => (
          <button
            key={st.id}
            type="button"
            className={`station-card clickable st-${st.derivedStatus}`}
            onClick={() => setStationDetailTarget(st)}
          >
            <div className="station-top">
              <span className="station-id">{st.pcCode}</span>
              <span className="station-dot" />
            </div>
            <div className="text-[10.5px] font-semibold text-[var(--text-muted)]">
              {st.roomCode}
            </div>
            <span className="station-user">
              {st.session?.studentName ? st.session.studentName : '—'}
            </span>
            <span className="station-status">
              {statusDisplayLabel(st.derivedStatus)}
            </span>
            {st.activeTicketId ? (
              <span className="text-[10px] font-mono font-bold text-[var(--warning)] flex items-center gap-1">
                <IconAlert style={{ width: 11, height: 11 }} />
                {st.activeTicketId}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}
