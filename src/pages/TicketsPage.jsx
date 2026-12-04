import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { IconPlus, IconSearch } from '../lib/icons.jsx';
import { fmtDateTime, incidentChipClass } from '../lib/time.js';

export default function TicketsPage() {
  const { user, isTeacherLike } = useAuth();
  const {
    incidents,
    studentContext,
    setReportTarget,
    setIncidentModalTarget,
  } = useLabData();
  const [searchParams] = useSearchParams();

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState({ key: null, dir: 1 });

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) setQueryText(qParam);
  }, [searchParams]);

  const toggleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key ? { key, dir: prev.dir * -1 } : { key, dir: 1 }
    );
  };

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = incidents.filter((inc) => {
      const matchesStatus = statusFilter === 'ALL' || inc.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const haystack = [
        inc.id,
        inc.pcCode,
        inc.roomCode,
        inc.roomName,
        inc.reporterName,
        inc.studentId,
        inc.section,
        inc.teacherName,
        inc.remark,
        inc.adminNote,
        inc.resolutionNote,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortConfig.key) {
      return [...list].sort((a, b) => {
        const av = String(a[sortConfig.key] || '');
        const bv = String(b[sortConfig.key] || '');
        return av.localeCompare(bv) * sortConfig.dir;
      });
    }
    return list;
  }, [incidents, queryText, statusFilter, sortConfig]);

  const canOpenReportButton =
    isTeacherLike ||
    user?.role === 'admin' ||
    (user?.role === 'student' &&
      (Boolean(studentContext?.activeSession) || Boolean(studentContext?.activeSchedule)));

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>
            {user?.role === 'student' ? 'My Incident Reports' : 'Incident Reports'}
          </h2>
          <p>
            {user?.role === 'admin'
              ? 'Verify, place under maintenance with technician notes, or resolve reported PC issues across all 9 CCS labs.'
              : isTeacherLike
              ? 'Monitor student and faculty trouble tickets in your classes alongside IT technician repair notes.'
              : 'Hardware or software problems you have reported during laboratory sessions.'}
          </p>
        </div>

        {/* TC-17: Student AND Teacher/ProgramHead incident reporting */}
        {canOpenReportButton ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              setReportTarget({
                pcCode: studentContext?.activeSession?.pcCode || '',
                roomId:
                  studentContext?.activeSession?.roomId ||
                  studentContext?.activeSchedule?.roomId ||
                  '',
              })
            }
          >
            <IconPlus />
            <span>Report a Problem</span>
          </button>
        ) : null}
      </div>

      <div className="panel table-panel">
        <div className="filter-bar">
          <div className="filter-search">
            <IconSearch />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search by Ticket ID (INC-10, INC-11), PC-15, Student ID (2024-00125), or remark…"
            />
          </div>

          <select
            className="filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="UNDER_MAINTENANCE">Under maintenance</option>
            <option value="OUT_OF_ORDER">Out of order</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="sortable" onClick={() => toggleSort('id')}>
                  Incident
                </th>
                <th className="sortable" onClick={() => toggleSort('pcCode')}>
                  PC / Lab
                </th>
                <th>Reporter</th>
                <th>Section / Instructor</th>
                <th>Problem Remark</th>
                <th className="sortable" onClick={() => toggleSort('status')}>
                  Status
                </th>
                <th style={{ textAlign: 'right' }}>
                  {user?.role === 'admin' ? 'Admin Actions' : 'IT Repair / Resolution Note'}
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length ? (
                filtered.map((inc) => (
                  <tr key={inc.id}>
                    <td className="mono">
                      <strong>{inc.id}</strong>
                      <span className="cell-sub">{fmtDateTime(inc.createdAt)}</span>
                    </td>
                    <td className="mono">
                      <strong>{inc.pcCode}</strong>
                      <span className="cell-sub">{inc.roomCode}</span>
                    </td>
                    <td>
                      {inc.reporterName}
                      <span className="cell-sub">
                        {inc.studentId !== '—' ? inc.studentId : inc.reporterRole}
                      </span>
                    </td>
                    <td>
                      {inc.section}
                      <span className="cell-sub">
                        {inc.teacherName}
                        {inc.scheduleId ? ` • ${inc.scheduleId}` : ''}
                      </span>
                    </td>
                    <td style={{ maxWidth: 230 }}>{inc.remark}</td>
                    <td>
                      <span className={`chip ${incidentChipClass(inc.status)}`}>
                        {inc.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {user?.role === 'admin' ? (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setIncidentModalTarget(inc)}
                          >
                            {inc.status === 'RESOLVED' || inc.status === 'DISMISSED'
                              ? 'View'
                              : 'Manage'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-right"
                          onClick={() => setIncidentModalTarget(inc)}
                        >
                          <span className="muted-cell">
                            {inc.resolutionNote || inc.adminNote || 'View details'}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="empty-row">
                  <td colSpan={7}>No incident tickets match your current filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
