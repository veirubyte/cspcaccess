import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLabData } from '../context/LabDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { IconSearch } from '../lib/icons.jsx';
import { fmtTime } from '../lib/time.js';

export default function StudentsPage() {
  const { user, isTeacherLike } = useAuth();
  const { checkedInStudents, forceCheckout } = useLabData();
  const { toast } = useToast();

  const [queryText, setQueryText] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, dir: 1 });

  const toggleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key ? { key, dir: prev.dir * -1 } : { key, dir: 1 }
    );
  };

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = checkedInStudents.filter((s) => {
      if (!q) return true;
      return [s.studentId, s.studentName, s.section, s.teacherName, s.pcCode, s.roomName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    if (sortConfig.key) {
      return [...list].sort((a, b) => {
        const av = String(a[sortConfig.key] || '');
        const bv = String(b[sortConfig.key] || '');
        return av.localeCompare(bv) * sortConfig.dir;
      });
    }
    return list;
  }, [checkedInStudents, queryText, sortConfig]);

  const handleForceCheckout = async (st) => {
    try {
      await forceCheckout(st.pcCode);
      toast(
        'success',
        'Student checked out',
        `${st.studentName} checked out of ${st.pcCode} by IT Administrator.`
      );
    } catch (err) {
      toast('danger', 'Force check-out failed', err.message);
    }
  };

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>Checked-In Students</h2>
          <p>
            {isTeacherLike
              ? 'Students from your monitored sections currently checked into laboratory workstations.'
              : 'Live student roster currently signed into workstations across all 9 CCS laboratories.'}
          </p>
        </div>
        <span className="live-pulse">
          <span className="dot" />
          <span>{checkedInStudents.length} active in lab</span>
        </span>
      </div>

      <div className="panel table-panel">
        <div className="filter-bar">
          <div className="filter-search">
            <IconSearch />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search by Student ID, name, section, or PC code…"
            />
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="sortable" onClick={() => toggleSort('studentId')}>
                  Student ID
                </th>
                <th className="sortable" onClick={() => toggleSort('studentName')}>
                  Name
                </th>
                <th className="sortable" onClick={() => toggleSort('section')}>
                  Section
                </th>
                <th>Instructor</th>
                <th className="sortable" onClick={() => toggleSort('pcCode')}>
                  PC / Laboratory
                </th>
                <th>Time-In</th>
                {user?.role === 'admin' ? (
                  <th style={{ textAlign: 'right' }}>Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {filtered.length ? (
                filtered.map((s) => (
                  <tr key={s.sessionId}>
                    <td className="mono">{s.studentId}</td>
                    <td>
                      <strong>{s.studentName}</strong>
                    </td>
                    <td>{s.section}</td>
                    <td>{s.teacherName}</td>
                    <td className="mono">
                      <strong>{s.pcCode}</strong>
                      <span className="cell-sub">{s.roomCode}</span>
                    </td>
                    <td className="mono">{fmtTime(s.checkInAt)}</td>
                    {user?.role === 'admin' ? (
                      <td className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleForceCheckout(s)}
                        >
                          Force Check-Out
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr className="empty-row">
                  <td colSpan={user?.role === 'admin' ? 7 : 6}>
                    No students currently checked in.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
