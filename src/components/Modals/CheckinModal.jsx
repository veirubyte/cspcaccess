import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { IconCheck, IconClose, IconMonitor } from '../../lib/icons.jsx';

export default function CheckinModal() {
  const { user } = useAuth();
  const { checkinTarget, setCheckinTarget, studentContext, checkIn } = useLabData();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  if (!checkinTarget) return null;

  const activeSchedule = studentContext?.activeSchedule || null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await checkIn(checkinTarget.pcCode || checkinTarget.id);
      setCheckinTarget(null);
      toast(
        'success',
        'Checked in successfully',
        `You are now checked into ${res.session.pcCode} under ${res.session.scheduleId || 'your active schedule'}.`
      );
    } catch (err) {
      setCheckinTarget(null);
      toast('danger', 'Check-in blocked', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCheckinTarget(null);
      }}
    >
      <div className="modal modal-sm" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-icon">
            <IconMonitor />
          </div>
          <div className="modal-titles">
            <h3>Use {checkinTarget.pcCode}?</h3>
            <p>{checkinTarget.roomName}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setCheckinTarget(null)}
          >
            <IconClose />
          </button>
        </div>

        <div className="modal-body">
          <div className="identity-strip">
            Checking in as <strong>{user?.fullName}</strong> ({user?.email})
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span>Student ID</span>
              <strong>{user?.studentId || '—'}</strong>
            </div>
            <div className="detail-item">
              <span>Section</span>
              <strong>{user?.section || '—'}</strong>
            </div>
            <div className="detail-item">
              <span>Assigned Instructor</span>
              <strong>{activeSchedule?.teacherName || '—'}</strong>
            </div>
            <div className="detail-item">
              <span>Schedule ID</span>
              <strong className="font-mono">{activeSchedule?.id || '—'}</strong>
            </div>
            <div className="detail-item">
              <span>Laboratory Room</span>
              <strong>{checkinTarget.roomCode}</strong>
            </div>
            <div className="detail-item">
              <span>Scheduled Window</span>
              <strong>
                {activeSchedule
                  ? `${activeSchedule.dayOfWeek}, ${activeSchedule.timeRange}`
                  : '—'}
              </strong>
            </div>
          </div>

          <p className="text-xs text-[var(--text-secondary)] m-0">
            Confirming will record your check-in timestamp in PostgreSQL, associate your
            attendance with {checkinTarget.pcCode} and schedule {activeSchedule?.id}, and
            update the workstation status to OCCUPIED.
          </p>
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setCheckinTarget(null)}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={submitting}
          >
            <IconCheck />
            <span>{submitting ? 'Checking in…' : 'Confirm & check in'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
