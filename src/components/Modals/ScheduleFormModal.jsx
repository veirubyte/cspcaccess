import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLabData } from '../../context/LabDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { IconAlert, IconCalendar, IconClose } from '../../lib/icons.jsx';
import { DAYS_OF_WEEK, formatTimeRange, timeToMinutes } from '../../lib/time.js';

export default function ScheduleFormModal() {
  const { user } = useAuth();
  const {
    scheduleModalTarget,
    setScheduleModalTarget,
    rooms,
    schedules,
    instructors,
    createSchedule,
    updateSchedule,
  } = useLabData();
  const { toast } = useToast();

  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [section, setSection] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverConflictError, setServerConflictError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const editSchedule = scheduleModalTarget?.schedule || null;
  const assignedProgram = user?.program || 'BSIT';

  useEffect(() => {
    if (!scheduleModalTarget) return;
    setFieldErrors({});
    setServerConflictError('');

    if (editSchedule) {
      setCourseCode(editSchedule.courseCode || '');
      setCourseTitle(editSchedule.courseTitle || '');
      setSection(editSchedule.section || '');
      setTeacherId(String(editSchedule.teacherId || ''));
      setRoomId(editSchedule.roomId || '');
      setDayOfWeek(editSchedule.dayOfWeek || '');
      setStartTime(editSchedule.startTime || '');
      setEndTime(editSchedule.endTime || '');
    } else {
      setCourseCode('');
      setCourseTitle('');
      setSection(`${assignedProgram} 3A`);
      setTeacherId(String(user?.id || instructors[0]?.id || ''));
      setRoomId('');
      setDayOfWeek('');
      setStartTime('');
      setEndTime('');
    }
  }, [scheduleModalTarget, editSchedule, assignedProgram, user, instructors]);

  // Client-side live conflict preview using strict inequality (DEF-01 / TC-07: back-to-back allowed!)
  const liveConflicts = useMemo(() => {
    if (!dayOfWeek || !startTime || !endTime) return [];
    const newStart = timeToMinutes(startTime);
    const newEnd = timeToMinutes(endTime);
    if (newStart < 0 || newEnd <= newStart) return [];

    return schedules.filter((s) => {
      if (editSchedule && s.id === editSchedule.id) return false;
      if (s.dayOfWeek !== dayOfWeek) return false;
      const existingStart = timeToMinutes(s.startTime);
      const existingEnd = timeToMinutes(s.endTime);

      // Strict inequality: 08:00–12:00 followed by 12:00–15:00 produces FALSE (no conflict)
      if (!(newStart < existingEnd && newEnd > existingStart)) return false;

      const roomClash = roomId && s.roomId === roomId;
      const teacherClash = teacherId && Number(s.teacherId) === Number(teacherId);
      const sectionClash =
        section.trim() && s.section.toLowerCase() === section.trim().toLowerCase();

      return Boolean(roomClash || teacherClash || sectionClash);
    });
  }, [schedules, editSchedule, dayOfWeek, startTime, endTime, roomId, teacherId, section]);

  if (!scheduleModalTarget) return null;

  const validateForm = () => {
    const errs = {};
    const cleanSection = section.trim().replace(/\s+/g, ' ').toUpperCase();

    if (!courseCode.trim()) errs.courseCode = 'Course code is required (e.g., IT 311).';
    if (!courseTitle.trim()) errs.courseTitle = 'Course title is required.';

    if (!cleanSection || !/^(BSIT|BSIS|BLIS|BSCS)\s+[A-Z0-9]+$/i.test(cleanSection)) {
      errs.section = 'Enter a valid section (e.g., BSIT 3A).';
    } else if (!cleanSection.startsWith(`${assignedProgram} `)) {
      errs.section = `Section must belong to your ${assignedProgram} degree program.`;
    }

    if (!teacherId) errs.teacherId = 'Select an assigned instructor.';
    if (!roomId) errs.roomId = 'Select a laboratory room.';
    if (!dayOfWeek) errs.dayOfWeek = 'Select a scheduled day.';

    const sMin = timeToMinutes(startTime);
    const eMin = timeToMinutes(endTime);

    if (!startTime || sMin < 0) {
      errs.startTime = 'Start time is required.';
    }
    if (!endTime || eMin < 0) {
      errs.endTime = 'End time is required.';
    } else if (sMin >= 0 && eMin === sMin) {
      // TC-08 / DEF-03: Reject identical start and end times with inline field highlighting
      errs.endTime =
        'Start time and end time cannot be identical (e.g., 5:00 PM to 5:00 PM). End time must be later than start time.';
    } else if (sMin >= 0 && eMin < sMin) {
      errs.endTime = 'End time must be strictly after start time.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerConflictError('');

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const payload = {
        courseCode: courseCode.trim(),
        courseTitle: courseTitle.trim(),
        section: section.trim().replace(/\s+/g, ' ').toUpperCase(),
        teacherId: Number(teacherId),
        roomId,
        dayOfWeek,
        startTime,
        endTime,
      };

      if (editSchedule) {
        const res = await updateSchedule(editSchedule.id, payload);
        setScheduleModalTarget(null);
        toast('success', 'Schedule updated', `${res.schedule.id} saved without conflicts.`);
      } else {
        const res = await createSchedule(payload);
        setScheduleModalTarget(null);
        toast('success', 'Schedule created', `${res.schedule.id} added to ${assignedProgram} master schedule.`);
      }
    } catch (err) {
      if (err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      if (err.status === 409) {
        setServerConflictError(err.message);
      }
      toast('danger', err.status === 409 ? 'Schedule conflict' : 'Validation error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setScheduleModalTarget(null);
      }}
    >
      <div className="modal modal-lg" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-icon">
            <IconCalendar />
          </div>
          <div className="modal-titles">
            <h3>
              {editSchedule ? `Edit Schedule ${editSchedule.id}` : 'Add Master Laboratory Schedule'}
            </h3>
            <p>
              Establish allocation: Class/Section → Instructor → Day → Time → CCS Laboratory Room
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setScheduleModalTarget(null)}
          >
            <IconClose />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit} noValidate>
          {/* TC-06 Conflict Alert Banner */}
          {serverConflictError || liveConflicts.length > 0 ? (
            <div className="conflict-alert" role="alert">
              <IconAlert />
              <div>
                {serverConflictError ? (
                  <span>{serverConflictError}</span>
                ) : (
                  <span>
                    Conflict detected:{' '}
                    {liveConflicts
                      .map(
                        (c) =>
                          `${c.roomName} / ${c.section} (${c.teacherName}) is already scheduled on ${c.dayOfWeek} from ${formatTimeRange(
                            c.startTime,
                            c.endTime
                          )} (${c.id})`
                      )
                      .join('; ')}
                    .
                  </span>
                )}
              </div>
            </div>
          ) : null}

          <div className="form-row">
            <div className={`field ${fieldErrors.courseCode ? 'has-error' : ''}`}>
              <label>
                Course Code <span className="req">*</span>
              </label>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="e.g., IT 311"
              />
              {fieldErrors.courseCode ? (
                <span className="field-error">{fieldErrors.courseCode}</span>
              ) : null}
            </div>

            <div className={`field ${fieldErrors.courseTitle ? 'has-error' : ''}`}>
              <label>
                Subject / Course Title <span className="req">*</span>
              </label>
              <input
                type="text"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="e.g., Systems Integration & Architecture"
              />
              {fieldErrors.courseTitle ? (
                <span className="field-error">{fieldErrors.courseTitle}</span>
              ) : null}
            </div>
          </div>

          <div className="form-row">
            <div className="field" style={{ maxWidth: 130 }}>
              <label>Program</label>
              <input type="text" value={assignedProgram} readOnly />
            </div>

            <div className={`field ${fieldErrors.section ? 'has-error' : ''}`}>
              <label>
                Class / Section <span className="req">*</span>
              </label>
              <input
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder={`e.g., ${assignedProgram} 3A`}
              />
              {fieldErrors.section ? (
                <span className="field-error">{fieldErrors.section}</span>
              ) : null}
            </div>

            <div className={`field ${fieldErrors.teacherId ? 'has-error' : ''}`}>
              <label>
                Assigned Instructor <span className="req">*</span>
              </label>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
              >
                <option value="">Select instructor</option>
                {instructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.fullName} ({inst.email})
                  </option>
                ))}
              </select>
              {fieldErrors.teacherId ? (
                <span className="field-error">{fieldErrors.teacherId}</span>
              ) : null}
            </div>
          </div>

          <div className="form-row">
            <div className={`field ${fieldErrors.roomId ? 'has-error' : ''}`}>
              <label>
                Laboratory Room (9 CCS Labs) <span className="req">*</span>
              </label>
              <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">Select laboratory room</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <span className="hint">
                Students from this section can only check into PCs in this room during class.
              </span>
              {fieldErrors.roomId ? (
                <span className="field-error">{fieldErrors.roomId}</span>
              ) : null}
            </div>

            <div className={`field ${fieldErrors.dayOfWeek ? 'has-error' : ''}`}>
              <label>
                Scheduled Day <span className="req">*</span>
              </label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
              >
                <option value="">Select day</option>
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {fieldErrors.dayOfWeek ? (
                <span className="field-error">{fieldErrors.dayOfWeek}</span>
              ) : null}
            </div>
          </div>

          <div className="form-row mb-0">
            <div className={`field ${fieldErrors.startTime ? 'has-error' : ''}`}>
              <label>
                Start Time <span className="req">*</span>
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              {fieldErrors.startTime ? (
                <span className="field-error">{fieldErrors.startTime}</span>
              ) : null}
            </div>

            <div className={`field ${fieldErrors.endTime ? 'has-error' : ''}`}>
              <label>
                End Time <span className="req">*</span>
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
              {fieldErrors.endTime ? (
                <span className="field-error">{fieldErrors.endTime}</span>
              ) : (
                <span className="hint">
                  Back-to-back slots (e.g., 08:00–12:00 then 12:00–15:00) are supported.
                </span>
              )}
            </div>
          </div>

          <div className="modal-foot px-0 pb-0 mt-3">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setScheduleModalTarget(null)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <span>
                {submitting
                  ? 'Saving…'
                  : editSchedule
                  ? 'Save Schedule Changes'
                  : 'Save Master Schedule'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
