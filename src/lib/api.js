export class ApiClientError extends Error {
  constructor(message, status, payload = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = payload.code || null;
    this.fieldErrors = payload.fieldErrors || null;
    this.conflicts = payload.conflicts || null;
    this.activeTicketId = payload.activeTicketId || null;
    this.upcomingSchedule = payload.upcomingSchedule || null;
  }
}

export async function apiFetch(path, options = {}) {
  const { body, headers, ...rest } = options;

  const init = {
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers || {}),
    },
    ...rest,
  };

  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const response = await fetch(path, init);
  let payload = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    throw new ApiClientError(
      payload.error || `Request failed (${response.status})`,
      response.status,
      payload
    );
  }

  return payload;
}
