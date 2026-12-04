import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { IconSearch } from '../lib/icons.jsx';
import { fmtDateTime, incidentChipClass } from '../lib/time.js';

export default function UsagePage() {
  const { user, isTeacherLike } = useAuth();
  const { usageSessions, incidents, setIncidentModalTarget } = useLabData();
  const [searchParams] = useSearchParams();

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) setQueryText(qParam);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return usageSessions;
    return usageSessions.filter((h) => {
      const haystack = [
        h.pcCode,
        h.roomCode,
        h.roomName,
        h.studentId,
        h.studentName,
        h.section,
        h.teacherName,
        h.scheduleId,
        h.incidentId,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [usageSessions, queryText]);

  const openLinkedTicket = (incidentId) => {
    if (!incidentId) return;
    const found = incidents.find((i) => i.id === incidentId);
    if (found) setIncidentModalTarget(found);
  };

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>
            {user?.role === 'student'
              ? 'My Usage History'
              : 'PC Usage & Equipment Accountability Logs'}
          </h2>
          <p>
            {user?.role === 'student'
              ? 'Your private laboratory check-in/check-out records (strictly scoped to your student account).'
              : isTeacherLike
              ? 'Permanent workstation usage history for students in your assigned sections and schedules.'
              : 'Complete equipment accountability audit trail across all 9 CCS laboratories — permanently retained.'}
          </p>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="filter-bar">
          <div className="filter-search">
            <IconSearch />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                user?.role === 'student'
                  ? 'Search your history by PC code (PC-15), lab room, schedule, or ticket ID…'
                  : 'Global audit search: Student ID (2024-00125), PC-15, PC-17, INC-10, INC-11, or section…'
              }
            />
          </div>
          {queryText ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setQueryText('')}
            >
              Clear filter
            </button>
          ) : null}
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PC</th>
                <th>Laboratory</th>
                <th>Student</th>
                <th>Section</th>
                <th>Instructor</th>
                <th>Schedule</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Linked Ticket</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length ? (
                filtered.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">
                      <strong>{h.pcCode}</strong>
                    </td>
                    <td>
                      <strong>{h.roomCode}</strong>
                    </td>
                    <td>
                      {h.studentName}
                      <span className="cell-sub">{h.studentId}</span>
                    </td>
                    <td>{h.section}</td>
                    <td>{h.teacherName}</td>
                    <td>
                      {h.scheduleId ? (
                        <>
                          <span className="mono font-bold">{h.scheduleId}</span>
                          {h.scheduledDay ? (
                            <span className="cell-sub">
                              {h.scheduledDay} {h.scheduledTimeRange || ''}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="muted-cell">—</span>
                      )}
                    </td>
                    <td className="mono">{fmtDateTime(h.checkInAt)}</td>
                    <td>
                      {h.checkOutAt ? (
                        <span className="mono">
                          {fmtDateTime(h.checkOutAt)}
                          {h.forceCheckedOutByName ? (
                            <span className="cell-sub">
                              Forced by {h.forceCheckedOutByName}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="chip occupied">In lab</span>
                      )}
                    </td>
                    <td>
                      {h.incidentId ? (
                        <button
                          type="button"
                          onClick={() => openLinkedTicket(h.incidentId)}
                          className="bg-transparent border-0 p-0"
                        >
                          <span className={`chip ${incidentChipClass(h.incidentStatus)}`}>
                            {h.incidentId}
                          </span>
                        </button>
                      ) : (
                        <span className="muted-cell">None</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="empty-row">
                  <td colSpan={9}>No usage history records match your search.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
