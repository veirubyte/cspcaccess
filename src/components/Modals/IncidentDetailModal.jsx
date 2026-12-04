import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { IconAlert, IconClose } from '../../lib/icons.jsx';
import { fmtDateTime, incidentChipClass } from '../../lib/time.js';

export default function IncidentDetailModal() {
  const { user } = useAuth();
  const { incidentModalTarget, setIncidentModalTarget, updateIncidentStatus } =
    useLabData();
  const { toast } = useToast();

  const [adminNote, setAdminNote] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolutionError, setResolutionError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!incidentModalTarget) return;
    setAdminNote(incidentModalTarget.adminNote || '');
    setResolutionNote(incidentModalTarget.resolutionNote || '');
    setResolutionError('');
  }, [incidentModalTarget]);

  if (!incidentModalTarget) return null;

  const inc = incidentModalTarget;
  const isClosed = inc.status === 'RESOLVED' || inc.status === 'DISMISSED';
  const canEdit = user?.role === 'admin' && !isClosed;

  const runTransition = async (nextStatus) => {
    setResolutionError('');
    if (nextStatus === 'RESOLVED' && resolutionNote.trim().length < 4) {
      setResolutionError(
        'Describe the technician resolution before returning the workstation to service.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateIncidentStatus(inc.id, {
        status: nextStatus,
        adminNote,
        resolutionNote,
      });
      setIncidentModalTarget(null);

      if (nextStatus === 'RESOLVED') {
        toast(
          'success',
          'Incident resolved',
          `${inc.id} resolved — ${inc.pcCode} is now ${res.workstation.derived_status.toUpperCase()}.`
        );
      } else if (nextStatus === 'UNDER_MAINTENANCE') {
        toast(
          'warning',
          'Placed under maintenance',
          `${inc.pcCode} transitioned to UNDER MAINTENANCE with technician notes.`
        );
      } else if (nextStatus === 'OUT_OF_ORDER') {
        toast(
          'danger',
          'Marked Out of Order',
          `${inc.pcCode} flagged OUT OF ORDER and locked pending hardware replacement.`
        );
      } else {
        toast('info', 'Ticket updated', `${inc.id} marked as ${nextStatus}.`);
      }
    } catch (err) {
      toast('danger', 'Update failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIncidentModalTarget(null);
      }}
    >
      <div className="modal modal-lg" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-icon danger">
            <IconAlert />
          </div>
          <div className="modal-titles">
            <h3>Incident {inc.id}</h3>
            <p>
              {inc.pcCode} • {inc.roomName} • Reported {fmtDateTime(inc.createdAt)}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setIncidentModalTarget(null)}
          >
            <IconClose />
          </button>
        </div>

        <div className="modal-body">
          <div className="detail-grid">
            <div className="detail-item">
              <span>Reported By</span>
              <strong>{inc.reporterName}</strong>
            </div>
            <div className="detail-item">
              <span>Student ID / Role</span>
              <strong>
                {inc.studentId !== '—' ? inc.studentId : inc.reporterRole}
              </strong>
            </div>
            <div className="detail-item">
              <span>Section / Instructor</span>
              <strong>
                {inc.section} ({inc.teacherName})
              </strong>
            </div>
            <div className="detail-item">
              <span>Laboratory &amp; PC</span>
              <strong>
                {inc.roomCode} • {inc.pcCode}
              </strong>
            </div>
            <div className="detail-item">
              <span>Schedule Context</span>
              <strong>
                {inc.scheduleId
                  ? `${inc.scheduleId}${
                      inc.scheduledDay ? ` (${inc.scheduledDay} ${inc.scheduledTimeRange || ''})` : ''
                    }`
                  : '—'}
              </strong>
            </div>
            <div className="detail-item">
              <span>Current Status</span>
              <span className={`chip ${incidentChipClass(inc.status)}`}>
                {inc.status.replace(/_/g, ' ')}
              </span>
            </div>
          </div>

          <div className="detail-section-title">Problem Description</div>
          <p className="text-xs m-0 mb-3.5 bg-[var(--surface-alt)] p-3 rounded-lg border border-[var(--border)]">
            {inc.remark}
          </p>

          {canEdit ? (
            <>
              <div className="field mt-3">
                <label>Technician / Administrator Repair Notes</label>
                <textarea
                  rows={2}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="e.g., Technician dispatched, inspecting HDMI port / spare mouse requested…"
                />
              </div>
              <div className={`field ${resolutionError ? 'has-error' : ''}`}>
                <label>
                  Resolution Summary <span className="req">*</span>{' '}
                  <span className="text-[11px] font-normal text-[var(--text-muted)]">
                    (required when marking Resolved)
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="e.g., Replaced optical mouse with new unit; workstation tested and returned to service."
                />
                {resolutionError ? (
                  <span className="field-error">{resolutionError}</span>
                ) : null}
              </div>
            </>
          ) : inc.adminNote || inc.resolutionNote ? (
            <>
              <div className="detail-section-title">IT Administrator &amp; Repair Notes</div>
              {inc.adminNote ? (
                <p className="text-xs m-0 mb-1.5">
                  <strong>Repair Note:</strong> {inc.adminNote}
                </p>
              ) : null}
              {inc.resolutionNote ? (
                <p className="text-xs m-0 mb-1.5">
                  <strong>Resolution:</strong> {inc.resolutionNote}
                </p>
              ) : null}
              {inc.resolvedByName ? (
                <p className="text-[11px] text-[var(--text-muted)] m-0">
                  Updated by {inc.resolvedByName} • {fmtDateTime(inc.updatedAt)}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setIncidentModalTarget(null)}
            disabled={submitting}
          >
            Close
          </button>

          {canEdit ? (
            <>
              {inc.status === 'PENDING' ? (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={() => runTransition('VERIFIED')}
                >
                  Verify
                </button>
              ) : null}

              {inc.status !== 'UNDER_MAINTENANCE' ? (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={() => runTransition('UNDER_MAINTENANCE')}
                >
                  Place Under Maintenance
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={() => runTransition('UNDER_MAINTENANCE')}
                >
                  Save Repair Note
                </button>
              )}

              {inc.status !== 'OUT_OF_ORDER' ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={submitting}
                  onClick={() => runTransition('OUT_OF_ORDER')}
                >
                  Mark Out of Order
                </button>
              ) : null}

              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => runTransition('DISMISSED')}
              >
                Dismiss
              </button>

              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => runTransition('RESOLVED')}
              >
                Resolve &amp; Unlock PC
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
