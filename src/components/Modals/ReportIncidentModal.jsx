import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { IconAlert, IconClose } from '../../lib/icons.jsx';
import { roleBadgeLabel } from '../../lib/time.js';

export default function ReportIncidentModal() {
  const { user } = useAuth();
  const {
    reportTarget,
    setReportTarget,
    rooms,
    workstations,
    studentContext,
    selectedRoom,
    submitIncident,
  } = useLabData();
  const { toast } = useToast();

  const [chosenRoomId, setChosenRoomId] = useState('');
  const [chosenPcCode, setChosenPcCode] = useState('');
  const [remark, setRemark] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!reportTarget) return;
    const defaultRoom =
      reportTarget.roomId ||
      (user?.role === 'student'
        ? studentContext?.activeSession?.roomId || studentContext?.activeSchedule?.roomId || ''
        : selectedRoom !== 'all'
        ? selectedRoom
        : rooms[0]?.id || 'itlab1');

    const defaultPc =
      reportTarget.pcCode ||
      (user?.role === 'student' ? studentContext?.activeSession?.pcCode || '' : '');

    setChosenRoomId(defaultRoom);
    setChosenPcCode(defaultPc);
    setRemark('');
    setErrorMsg('');
  }, [reportTarget, user, studentContext, selectedRoom, rooms]);

  const availablePcsInRoom = useMemo(() => {
    if (!chosenRoomId) return workstations;
    return workstations.filter((w) => w.roomId === chosenRoomId);
  }, [workstations, chosenRoomId]);

  const selectedWorkstation = useMemo(
    () => workstations.find((w) => w.pcCode === chosenPcCode) || null,
    [workstations, chosenPcCode]
  );

  if (!reportTarget) return null;

  // TC-18: Check if selected PC already has an open incident ticket or is manually marked Out of Order
  const duplicateTicketId = selectedWorkstation?.activeTicketId || null;
  const isManualOutOfOrder = Boolean(selectedWorkstation?.manualOutOfOrder);
  const isReportBlocked = Boolean(duplicateTicketId || isManualOutOfOrder);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!chosenPcCode) {
      setErrorMsg('Please select the workstation experiencing the issue.');
      return;
    }
    if (duplicateTicketId) {
      setErrorMsg(`Already reported — pending IT review (Ticket ${duplicateTicketId}).`);
      return;
    }
    if (isManualOutOfOrder) {
      setErrorMsg(`${chosenPcCode} is already marked Out of Order by IT Administration.`);
      return;
    }
    if (remark.trim().length < 4) {
      setErrorMsg('Describe the problem noticed (at least 4 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitIncident({
        workstationId: chosenPcCode,
        remark: remark.trim(),
      });
      setReportTarget(null);
      toast(
        'warning',
        'Incident ticket filed',
        `${res.incident.id} opened for ${res.incident.pcCode} (${res.incident.roomCode}). Station is now locked as PENDING / REPORTED.`
      );
    } catch (err) {
      setErrorMsg(err.message);
      toast('danger', 'Unable to file incident', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const isStudentLockedToSession =
    user?.role === 'student' && Boolean(studentContext?.activeSession?.pcCode) && Boolean(reportTarget.pcCode);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setReportTarget(null);
      }}
    >
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-icon danger">
            <IconAlert />
          </div>
          <div className="modal-titles">
            <h3>Report Workstation Problem</h3>
            <p>
              Immediately transitions the PC to Pending / Reported (amber) and locks new
              student check-ins until IT resolution.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setReportTarget(null)}
          >
            <IconClose />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit} noValidate>
          <div className="identity-strip">
            Reporting as <strong>{user?.fullName}</strong> • {roleBadgeLabel(user?.role)}
            {user?.studentId ? ` • ${user.studentId}` : ''}
            {user?.section ? ` • ${user.section}` : ''}
          </div>

          {/* TC-18 Duplicate Ticket / Out of Order Banner */}
          {duplicateTicketId ? (
            <div className="conflict-alert" role="alert">
              <IconAlert />
              <div>
                <strong>Already reported — pending IT review</strong>
                <div className="font-normal mt-0.5">
                  {chosenPcCode} already has active ticket{' '}
                  <span className="font-mono font-bold">{duplicateTicketId}</span> (
                  {selectedWorkstation?.activeTicketStatus}). Duplicate open tickets on the
                  same PC are prevented.
                </div>
              </div>
            </div>
          ) : isManualOutOfOrder ? (
            <div className="conflict-alert" role="alert">
              <IconAlert />
              <div>
                <strong>Workstation is already Out of Order</strong>
                <div className="font-normal mt-0.5">
                  {chosenPcCode} has been flagged Out of Order by IT Administration pending
                  hardware repair.
                </div>
              </div>
            </div>
          ) : null}

          <div className="form-row">
            <div className="field">
              <label>
                Laboratory Room <span className="req">*</span>
              </label>
              <select
                value={chosenRoomId}
                disabled={user?.role === 'student'}
                onChange={(e) => {
                  const nextRoom = e.target.value;
                  setChosenRoomId(nextRoom);
                  const firstPc = workstations.find((w) => w.roomId === nextRoom);
                  setChosenPcCode(firstPc?.pcCode || '');
                }}
              >
                <option value="">Select laboratory room</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>
                Workstation (PC) <span className="req">*</span>
              </label>
              <select
                value={chosenPcCode}
                disabled={isStudentLockedToSession}
                onChange={(e) => setChosenPcCode(e.target.value)}
              >
                <option value="">Select workstation</option>
                {availablePcsInRoom.map((w) => (
                  <option key={w.pcCode} value={w.pcCode}>
                    {w.pcCode} ({w.derivedStatus.replace(/_/g, ' ').toUpperCase()}
                    {w.activeTicketId ? ` • ${w.activeTicketId}` : ''})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={`field ${errorMsg && !isReportBlocked ? 'has-error' : ''}`}>
            <label>
              Problem Description <span className="req">*</span>
            </label>
            <textarea
              rows={3}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="e.g., Mouse is missing, keyboard spacebar stuck, no display signal, network cable loose…"
            />
            {errorMsg && !isReportBlocked ? (
              <span className="field-error">{errorMsg}</span>
            ) : null}
          </div>

          <div className="modal-foot px-0 pb-0 mt-3">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setReportTarget(null)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-danger"
              disabled={submitting || isReportBlocked}
            >
              <IconAlert />
              <span>
                {duplicateTicketId
                  ? `Already Reported (${duplicateTicketId})`
                  : isManualOutOfOrder
                  ? 'Already Out of Order'
                  : submitting
                  ? 'Submitting…'
                  : 'Submit Incident Ticket'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
