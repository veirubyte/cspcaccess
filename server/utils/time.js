const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

let mockDateOverride = null;

export function setMockNowForTests(dateOrIso) {
  if (!dateOrIso) {
    mockDateOverride = null;
    return;
  }
  mockDateOverride = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
}

export function getRawNow() {
  return mockDateOverride ? new Date(mockDateOverride.getTime()) : new Date();
}

export function getInstitutionalNow(atDate) {
  const raw = atDate || getRawNow();
  const timeZone = process.env.APP_TIMEZONE || 'Asia/Manila';

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(raw);

  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }

  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  const pad2 = (n) => String(n).padStart(2, '0');

  const dayOfWeek = DAYS_OF_WEEK.includes(map.weekday) ? map.weekday : DAYS_OF_WEEK[raw.getDay()];
  const timeHHMM = `${pad2(hour)}:${pad2(minute)}`;
  const timeHHMMSS = `${timeHHMM}:${pad2(second)}`;
  const minutes = hour * 60 + minute;

  return {
    dayOfWeek,
    dayIndex: DAYS_OF_WEEK.indexOf(dayOfWeek),
    timeHHMM,
    timeHHMMSS,
    minutes,
    timeZone,
    isoString: raw.toISOString(),
    displayTime: `${dayOfWeek}, ${minutesToTime12(minutes)}`,
  };
}

export function isValidClockTime(value) {
  if (typeof value !== 'string') return false;
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value.trim());
}

export function normalizeClockTime(value) {
  if (!value) return '';
  const trimmed = String(value).trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(trimmed);
  return match ? `${match[1]}:${match[2]}` : trimmed;
}

export function timeToMinutes(value) {
  if (!value) return -1;
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value).trim());
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function minutesToTime12(totalMinutes) {
  if (totalMinutes < 0) return '—';
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimeRange12(startStr, endStr) {
  return `${minutesToTime12(timeToMinutes(startStr))} – ${minutesToTime12(timeToMinutes(endStr))}`;
}

export function isScheduleActiveNow(schedule, nowInfo = getInstitutionalNow()) {
  if (!schedule || schedule.day_of_week !== nowInfo.dayOfWeek) return false;
  const startMin = timeToMinutes(schedule.start_time);
  const endMin = timeToMinutes(schedule.end_time);
  return nowInfo.minutes >= startMin && nowInfo.minutes < endMin;
}

export function findUpcomingSchedule(schedules, nowInfo = getInstitutionalNow()) {
  if (!Array.isArray(schedules) || schedules.length === 0) return null;

  const sorted = [...schedules].sort((a, b) => {
    const dayA = DAYS_OF_WEEK.indexOf(a.day_of_week);
    const dayB = DAYS_OF_WEEK.indexOf(b.day_of_week);
    let offsetA = (dayA - nowInfo.dayIndex + 7) % 7;
    let offsetB = (dayB - nowInfo.dayIndex + 7) % 7;
    const startA = timeToMinutes(a.start_time);
    const startB = timeToMinutes(b.start_time);

    if (offsetA === 0 && startA <= nowInfo.minutes) offsetA = 7;
    if (offsetB === 0 && startB <= nowInfo.minutes) offsetB = 7;
    if (offsetA !== offsetB) return offsetA - offsetB;
    return startA - startB;
  });

  return sorted[0] || null;
}

export { DAYS_OF_WEEK };
