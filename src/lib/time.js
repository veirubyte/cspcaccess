export const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const TIMETABLE_SLOTS = [
  { label: '07:00–09:00', start: 420, end: 540 },
  { label: '09:00–11:00', start: 540, end: 660 },
  { label: '11:00–13:00', start: 660, end: 780 },
  { label: '13:00–15:00', start: 780, end: 900 },
  { label: '15:00–17:00', start: 900, end: 1020 },
  { label: '17:00–19:00', start: 1020, end: 1140 },
  { label: '19:00–22:00', start: 1140, end: 1320 },
  { label: '22:00–23:59', start: 1320, end: 1439 },
];

export function timeToMinutes(str) {
  if (!str) return -1;
  const match = /^(\d{1,2}):(\d{2})/.exec(String(str).trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesTo12h(totalMin) {
  if (totalMin < 0) return '—';
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

export function formatTimeRange(startStr, endStr) {
  const s = timeToMinutes(startStr);
  const e = timeToMinutes(endStr);
  if (s < 0 || e < 0) return '—';
  return `${minutesTo12h(s)} – ${minutesTo12h(e)}`;
}

export function fmtTime(isoOrDate) {
  if (!isoOrDate) return '—';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function fmtDateTime(isoOrDate) {
  if (!isoOrDate) return '—';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  return `${datePart} ${fmtTime(d)}`;
}

export function minutesElapsed(isoOrDate) {
  if (!isoOrDate) return 0;
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
}

export function statusDisplayLabel(status) {
  switch (status) {
    case 'available':
      return 'Available';
    case 'occupied':
      return 'Occupied';
    case 'pending':
      return 'Pending / Reported';
    case 'maintenance':
    case 'UNDER_MAINTENANCE':
      return 'Under Maintenance';
    case 'out_of_order':
    case 'OUT_OF_ORDER':
      return 'Out of Order';
    case 'unavailable':
      return 'Unavailable';
    default:
      return String(status || '').replace(/_/g, ' ');
  }
}

export function incidentChipClass(status) {
  switch (status) {
    case 'PENDING':
      return 'pending';
    case 'VERIFIED':
      return 'verified';
    case 'UNDER_MAINTENANCE':
      return 'maintenance';
    case 'OUT_OF_ORDER':
      return 'out_of_order';
    case 'RESOLVED':
      return 'resolved';
    case 'DISMISSED':
      return 'dismissed';
    default:
      return 'pending';
  }
}

export function roleBadgeLabel(role) {
  switch (role) {
    case 'admin':
      return 'IT Admin';
    case 'programHead':
      return 'Program Head';
    case 'teacher':
      return 'Teacher';
    case 'student':
      return 'Student';
    default:
      return role;
  }
}

export function roleAvatarGradient(role) {
  switch (role) {
    case 'admin':
      return 'linear-gradient(145deg, var(--blue-500), var(--blue-700))';
    case 'programHead':
      return 'linear-gradient(145deg, #7057d9, #4932a8)';
    case 'teacher':
      return 'linear-gradient(145deg, #e0a52c, #b4720a)';
    case 'student':
      return 'linear-gradient(145deg, #3fcf85, #0f8a4b)';
    default:
      return 'linear-gradient(145deg, var(--blue-500), var(--blue-700))';
  }
}
