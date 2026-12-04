import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { IconPlus, IconSearch } from '../lib/icons.jsx';
import { DAYS_OF_WEEK, TIMETABLE_SLOTS, timeToMinutes } from '../lib/time.js';

export default function SchedulesPage() {
  const { user } = useAuth();
  const {
    rooms,
    schedules,
    serverTime,
    selectedRoom,
    setScheduleModalTarget,
    deleteSchedule,
  } = useLabData();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [roomFilter, setRoomFilter] = useState('all');
  const [dayFilter, setDayFilter] = useState('all');
  const [matrixRoom, setMatrixRoom] = useState(
    selectedRoom !== 'all' ? selectedRoom : 'itlab1'
  );

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) setQueryText(qParam);
  }, [searchParams]);

  useEffect(() => {
    if (selectedRoom && selectedRoom !== 'all') {
      setMatrixRoom(selectedRoom);
    }
  }, [selectedRoom]);

  const isStudent = user?.role === 'student';
  const isProgramHead = user?.role === 'programHead';
  const isTeacher = user?.role === 'teacher';

  // Role-scoped schedules for the list table
  const tableSchedules = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return schedules.filter((s) => {
      if (isTeacher && Number(s.teacherId) !== user.id) return false;
      if (isProgramHead && s.program !== user.program) return false;
      if (isStudent && s.section.toLowerCase() !== String(user.section || '').toLowerCase()) {
        return false;
      }

      const matchesRoom = roomFilter === 'all' || s.roomId === roomFilter;
      const matchesDay = dayFilter === 'all' || s.dayOfWeek === dayFilter;
      if (!matchesRoom || !matchesDay) return false;

      if (!q) return true;
      return [
        s.id,
        s.section,
        s.program,
        s.courseCode,
        s.courseTitle,
        s.teacherName,
        s.roomName,
        s.dayOfWeek,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [schedules, isTeacher, isProgramHead, isStudent, user, roomFilter, dayFilter, queryText]);

  // Dynamic Weekly Timetable Matrix — sourced 100% from GET /api/schedules (zero hardcoded override!)
  const matrixSchedules = useMemo(() => {
    if (isStudent) {
      return schedules.filter(
        (s) => s.section.toLowerCase() === String(user?.section || '').toLowerCase()
      );
    }
    if (isTeacher) {
      return schedules.filter(
        (s) => Number(s.teacherId) === user.id && (matrixRoom === 'all' || s.roomId === matrixRoom)
      );
    }
    if (isProgramHead) {
      return schedules.filter(
        (s) =>
          s.program === user.program &&
          (matrixRoom === 'all' || s.roomId === matrixRoom)
      );
    }
    return schedules.filter((s) => matrixRoom === 'all' || s.roomId === matrixRoom);
  }, [schedules, isStudent, isTeacher, isProgramHead, user, matrixRoom]);

  const handleDelete = async (schedule) => {
    if (!window.confirm(`Delete schedule ${schedule.id} (${schedule.section} • ${schedule.subject})?`)) {
      return;
    }
    try {
      await deleteSchedule(schedule.id);
      toast('success', 'Schedule deleted', `${schedule.id} removed from master schedule.`);
    } catch (err) {
      toast('danger', 'Delete failed', err.message);
    }
  };

  const heading = isStudent
    ? `My Weekly Laboratory Timetable (${user?.section || ''})`
    : isTeacher
    ? 'My Assigned Laboratory Timetable'
    : isProgramHead
    ? `${user?.program} Program Master Schedules`
    : 'Laboratory Schedules & Room Assignment';

  const subheading = isStudent
    ? 'Live laboratory schedule allocations for your class section from PostgreSQL.'
    : isTeacher
    ? 'Read-only view of laboratory schedules assigned to you.'
    : isProgramHead
    ? `Create, update, and conflict-check laboratory schedules within the ${user?.program} degree program.`
    : 'Master laboratory allocations connecting Class/Section, Instructor, Day, Time, and all 9 CCS Labs.';

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>{heading}</h2>
          <p>{subheading}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="live-pulse">
            <span className="dot" />
            <span>{serverTime?.displayTime || 'PHT Clock'}</span>
          </span>

          {/* TC-04: Only Program Head sees Add Master Schedule button */}
          {isProgramHead ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setScheduleModalTarget({ mode: 'create', schedule: null })}
            >
              <IconPlus />
              <span>Add Master Schedule</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Configured Laboratory Schedules Table */}
      <div className="panel table-panel mb-5">
        <div className="panel-head">
          <div>
            <h3>
              {isStudent
                ? `Scheduled Laboratory Classes for ${user?.section}`
                : 'Configured Laboratory Schedules'}
            </h3>
            <div className="sub">
              CLASS/SECTION → INSTRUCTOR → DAY → TIME → CCS LABORATORY ROOM
            </div>
          </div>
        </div>

        {!isStudent ? (
          <div className="filter-bar">
            <div className="filter-search">
              <IconSearch />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search by Schedule ID (SCH-001), section, subject, instructor, or room…"
              />
            </div>

            <select
              className="filter-select"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
            >
              <option value="all">All 9 CCS laboratories</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
            >
              <option value="all">All days</option>
              {DAYS_OF_WEEK.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Schedule ID</th>
                <th>Class / Section</th>
                <th>Program</th>
                <th>Instructor</th>
                <th>Laboratory Room</th>
                <th>Day</th>
                <th>Scheduled Time</th>
                <th>Status</th>
                {isProgramHead ? (
                  <th style={{ textAlign: 'right' }}>Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {tableSchedules.length ? (
                tableSchedules.map((s) => (
                  <tr key={s.id}>
                    <td className="mono">
                      <strong>{s.id}</strong>
                      <span className="cell-sub">{s.subject}</span>
                    </td>
                    <td>
                      <strong>{s.section}</strong>
                    </td>
                    <td>{s.program}</td>
                    <td>{s.teacherName}</td>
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
                    {isProgramHead ? (
                      <td style={{ textAlign: 'right' }}>
                        {s.canManage ? (
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                setScheduleModalTarget({ mode: 'edit', schedule: s })
                              }
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm text-[var(--danger)]"
                              onClick={() => handleDelete(s)}
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <span className="muted-cell">Read-only</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr className="empty-row">
                  <td colSpan={isProgramHead ? 9 : 8}>
                    No laboratory schedules match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dynamic Weekly Laboratory Timetable Matrix */}
      <div className="panel overflow-x-auto">
        <div className="panel-head">
          <div>
            <h3>Weekly Laboratory Timetable Matrix</h3>
            <div className="sub">
              {isStudent
                ? `Dynamic timetable for ${user?.section} across all assigned CCS laboratories`
                : 'Allocated class time slots across the week'}
            </div>
          </div>

          {!isStudent ? (
            <select
              className="filter-select"
              value={matrixRoom}
              onChange={(e) => setMatrixRoom(e.target.value)}
              aria-label="Select laboratory room for timetable matrix"
            >
              <option value="all">All 9 CCS Laboratories</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="schedule-grid" style={{ minWidth: 760 }}>
          <div className="schedule-cell head">Time</div>
          {DAYS_OF_WEEK.map((d) => (
            <div key={d} className="schedule-cell head">
              {d.slice(0, 3)}
            </div>
          ))}

          {TIMETABLE_SLOTS.map((slot) => (
            <React.Fragment key={slot.label}>
              <div className="schedule-cell time">{slot.label}</div>
              {DAYS_OF_WEEK.map((day) => {
                const matching = matrixSchedules.filter((s) => {
                  if (s.dayOfWeek !== day) return false;
                  const sStart = timeToMinutes(s.startTime);
                  const sEnd = timeToMinutes(s.endTime);
                  return slot.start < sEnd && slot.end > sStart;
                });

                return (
                  <div key={`${slot.label}-${day}`} className="schedule-cell">
                    {matching.map((m) => (
                      <div key={m.id} className="class-block">
                        <strong>{m.section}</strong>
                        <br />
                        <span className="text-[9.5px] opacity-90">{m.subject}</span>
                        <br />
                        <small>{m.teacherName}</small>
                        <br />
                        <small>{m.roomCode}</small>
                        <br />
                        <span className="text-[9.5px] opacity-85 font-mono">
                          {m.timeRange}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
