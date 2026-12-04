import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { IconAlert, IconClose, IconMonitor } from '../../lib/icons.jsx';
import {
  fmtDateTime,
  fmtTime,
  incidentChipClass,
  statusDisplayLabel,
} from '../../lib/time.js';

export default function StationDetailModal() {
  const { user, isTeacherLike } = useAuth();
  const {
    stationDetailTarget,
    setStationDetailTarget,
    workstations,
    forceCheckout,
    setWorkstationStatusOverride,
    setReportTarget,
    setIncidentModalTarget,
    incidents,
  } = useLabData();
  const { toast } = useToast();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  const liveStation = stationDetailTarget
    ? workstations.find(
        (w) =>
          w.id === stationDetailTarget.id || w.pcCode === stationDetailTarget.pcCode
      ) || stationDetailTarget
    : null;

  useEffect(() => {
    if (!stationDetailTarget) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    apiFetch(`/api/workstations/${encodeURIComponent(stationDetailTarget.pcCode)}/detail`)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stationDetailTarget]);

  if (!liveStation) return null;

  const handleForceCheckout = async () => {
    try {
      await forceCheckout(liveStation.pcCode);
      setStationDetailTarget(null);
      toast(
        'success',
        'Student force checked out',
        `${liveStation.pcCode} session ended by IT Administrator and archived.`
      );
    } catch (err) {
      toast('danger', 'Force check-out failed', err.message);
    }
  };

  const handleSetOverride = async (statusOverride) => {
    try {
      await setWorkstationStatusOverride(liveStation.pcCode, statusOverride);
      setStationDetailTarget(null);
      if (statusOverride === 'out_of_order') {
        toast(
          'danger',
          'Marked Out of Order',
          `${liveStation.pcCode} marked OUT OF ORDER and locked from student selection.`
        );
      } else if (statusOverride === 'unavailable') {
        toast(
          'warning',
          'Workstation disabled',
          `${liveStation.pcCode} marked UNAVAILABLE and locked from student selection.`
        );
      } else {
        toast(
          'success',
          'Workstation restored',
          `${liveStation.pcCode} restored to service.`
        );
      }
    } catch (err) {
      toast('danger', 'Status change blocked', err.message);
    }
  };

  const handleReportIssue = () => {
    const target = { pcCode: liveStation.pcCode, roomId: liveStation.roomId };
    setStationDetailTarget(null);
    setReportTarget(target);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setStationDetailTarget(null);
      }}
    >
      <div className="modal modal-lg" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-icon">
            <IconMonitor />
          </div>
          <div className="modal-titles">
            <h3>Station {liveStation.pcCode}</h3>
            <p>{liveStation.roomName}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setStationDetailTarget(null)}
          >
            <IconClose />
          </button>
        </div>

        <div className="modal-body">
          <div className="detail-grid">
            <div className="detail-item">
              <span>Live Status</span>
              <span className={`chip ${liveStation.derivedStatus}`}>
                {statusDisplayLabel(liveStation.derivedStatus)}
              </span>
            </div>
            <div className="detail-item">
              <span>Laboratory Room</span>
              <strong>{liveStation.roomCode}</strong>
            </div>
            <div className="detail-item">
              <span>Processor</span>
              <strong>{liveStation.cpu}</strong>
            </div>
            <div className="detail-item">
              <span>Memory &amp; OS</span>
              <strong>
                {liveStation.ram} • {liveStation.os}
              </strong>
            </div>
          </div>

          {liveStation.activeTicketId ? (
            <div className="conflict-alert mb-3">
              <IconAlert />
              <div className="flex-1">
                <strong>
                  Active Open Ticket: {liveStation.activeTicketId} (
                  {liveStation.activeTicketStatus})
                </strong>
                {liveStation.activeTicketRemark ? (
                  <div className="font-normal mt-0.5">{liveStation.activeTicketRemark}</div>
                ) : null}
              </div>
              {user?.role === 'admin' ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const fullInc = incidents.find(
                      (i) => i.id === liveStation.activeTicketId
                    );
                    setStationDetailTarget(null);
                    if (fullInc) setIncidentModalTarget(fullInc);
                  }}
                >
                  Manage Ticket
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="detail-section-title">Current Session &amp; Schedule Context</div>
          {liveStation.session ? (
            <div className="mini-row">
              <div className="mini-main">
                <strong>
                  {liveStation.session.studentName} — {liveStation.session.studentId}
                </strong>
                <span>
                  Class: {liveStation.session.section} • Instructor:{' '}
                  {liveStation.session.teacherName} • Schedule:{' '}
                  {liveStation.session.scheduleId || '—'} • In since{' '}
                  {fmtTime(liveStation.session.checkInAt)}
                </span>
              </div>
              <span className="chip occupied">OCCUPIED</span>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] m-0">
              This workstation is currently unoccupied.
            </p>
          )}

          <div className="detail-section-title">Related Incident Tickets</div>
          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading station audit records…</p>
          ) : detail?.incidents?.length ? (
            <div className="mini-list">
              {detail.incidents.map((inc) => (
                <div key={inc.id} className="mini-row">
                  <div className="mini-main">
                    <strong>
                      {inc.id} — {inc.remark}
                    </strong>
                    <span>
                      Reported by {inc.reporterName} ({inc.reporterSection}) •{' '}
                      {fmtDateTime(inc.createdAt)}
                      {inc.adminNote ? ` • Repair note: ${inc.adminNote}` : ''}
                    </span>
                  </div>
                  <span className={`chip ${incidentChipClass(inc.status)}`}>
                    {inc.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] m-0">
              No incident tickets recorded for this PC.
            </p>
          )}

          <div className="detail-section-title">Recent Usage Sessions</div>
          {detail?.history?.length ? (
            <div className="mini-list">
              {detail.history.map((h) => (
                <div key={h.id} className="mini-row">
                  <div className="mini-main">
                    <strong>
                      {h.studentName} ({h.studentId})
                    </strong>
                    <span>
                      {h.section} • Schedule: {h.scheduleId || '—'} •{' '}
                      {fmtDateTime(h.checkInAt)} →{' '}
                      {h.checkOutAt ? fmtTime(h.checkOutAt) : 'In lab'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] m-0">
              No historical sessions recorded for this PC yet.
            </p>
          )}
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setStationDetailTarget(null)}
          >
            Close
          </button>

          {/* Teacher / Program Head / Admin can report issue directly from station detail (TC-17, TC-18) */}
          {(isTeacherLike || user?.role === 'admin') &&
          !liveStation.activeTicketId &&
          !liveStation.manualOutOfOrder ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleReportIssue}
            >
              <IconAlert />
              <span>Report Issue on {liveStation.pcCode}</span>
            </button>
          ) : null}

          {user?.role === 'admin' ? (
            liveStation.session ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleForceCheckout}
              >
                Force Check-Out
              </button>
            ) : (
              <>
                {liveStation.manualOutOfOrder || liveStation.manualUnavailable ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleSetOverride('available')}
                  >
                    Restore to Available
                  </button>
                ) : null}
                {!liveStation.manualOutOfOrder ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleSetOverride('out_of_order')}
                  >
                    Mark Out of Order
                  </button>
                ) : null}
                {!liveStation.manualUnavailable ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleSetOverride('unavailable')}
                  >
                    Mark Unavailable
                  </button>
                ) : null}
              </>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
