import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';

const LabDataContext = createContext(null);

export const POLL_INTERVAL_MS = 1500;

export function LabDataProvider({ children }) {
  const { user } = useAuth();

  const [stateSnapshot, setStateSnapshot] = useState({
    serverTime: null,
    summary: {
      total: 72,
      available: 0,
      occupied: 0,
      pending: 0,
      maintenance: 0,
      out_of_order: 0,
      unavailable: 0,
      activeStudents: 0,
      openIncidents: 0,
    },
    rooms: [],
    workstations: [],
    checkedInStudents: [],
    studentContext: null,
    teacherContext: null,
  });

  const [schedules, setSchedules] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [usageSessions, setUsageSessions] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState('itlab1');
  const [initialLoaded, setInitialLoaded] = useState(false);

  // Shared Modal State across pages & topbar
  const [checkinTarget, setCheckinTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [stationDetailTarget, setStationDetailTarget] = useState(null);
  const [incidentModalTarget, setIncidentModalTarget] = useState(null);
  const [scheduleModalTarget, setScheduleModalTarget] = useState(null);

  const inFlightStateRef = useRef(false);
  const pollCounterRef = useRef(0);

  const fetchLiveState = useCallback(async () => {
    if (!user || inFlightStateRef.current) return null;
    inFlightStateRef.current = true;
    try {
      const data = await apiFetch('/api/state');
      setStateSnapshot(data);
      return data;
    } catch {
      return null;
    } finally {
      inFlightStateRef.current = false;
    }
  }, [user]);

  const fetchSchedules = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch('/api/schedules');
      setSchedules(data.schedules || []);
      setInstructors(data.instructors || []);
    } catch {}
  }, [user]);

  const fetchIncidents = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch('/api/incidents');
      setIncidents(data.incidents || []);
    } catch {}
  }, [user]);

  const fetchUsage = useCallback(async () => {
    if (!user) return;
    try {
      const endpoint = user.role === 'student' ? '/api/usage/me' : '/api/usage';
      const data = await apiFetch(endpoint);
      setUsageSessions(data.sessions || []);
    } catch {}
  }, [user]);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    await Promise.all([
      fetchLiveState(),
      fetchSchedules(),
      fetchIncidents(),
      fetchUsage(),
    ]);
    setInitialLoaded(true);
  }, [user, fetchLiveState, fetchSchedules, fetchIncidents, fetchUsage]);

  // Initial load & 1.5s live polling loop (TC-15 / DEF-02)
  useEffect(() => {
    if (!user) {
      setInitialLoaded(false);
      return undefined;
    }

    refreshAll();

    const intervalId = setInterval(() => {
      pollCounterRef.current += 1;
      fetchLiveState();
      // Refresh incidents, schedules, and usage logs alongside polling so multi-window tables stay synced
      if (pollCounterRef.current % 2 === 0) {
        fetchIncidents();
        fetchUsage();
      }
      if (pollCounterRef.current % 4 === 0) {
        fetchSchedules();
      }
    }, POLL_INTERVAL_MS);

    const onFocus = () => {
      fetchLiveState();
      fetchIncidents();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refreshAll, fetchLiveState, fetchIncidents, fetchUsage, fetchSchedules]);

  // Helper to optimistically patch a workstation's derived_status in local snapshot
  const applyOptimisticWorkstationPatch = useCallback((workstationKey, patchFn) => {
    setStateSnapshot((prev) => {
      const nextWorkstations = prev.workstations.map((w) => {
        if (w.id === workstationKey || w.pcCode === workstationKey) {
          return patchFn(w);
        }
        return w;
      });

      const summary = {
        ...prev.summary,
        available: 0,
        occupied: 0,
        pending: 0,
        maintenance: 0,
        out_of_order: 0,
        unavailable: 0,
        activeStudents: 0,
      };
      const roomCounts = new Map();
      for (const w of nextWorkstations) {
        if (summary[w.derivedStatus] !== undefined) summary[w.derivedStatus] += 1;
        if (w.session) summary.activeStudents += 1;
        if (!roomCounts.has(w.roomId)) {
          roomCounts.set(w.roomId, {
            total: 0,
            available: 0,
            occupied: 0,
            pending: 0,
            maintenance: 0,
            out_of_order: 0,
            unavailable: 0,
          });
        }
        const rc = roomCounts.get(w.roomId);
        rc.total += 1;
        if (rc[w.derivedStatus] !== undefined) rc[w.derivedStatus] += 1;
      }

      const nextRooms = prev.rooms.map((r) =>
        roomCounts.has(r.id) ? { ...r, counts: roomCounts.get(r.id) } : r
      );

      return {
        ...prev,
        summary,
        rooms: nextRooms,
        workstations: nextWorkstations,
      };
    });
  }, []);

  // Mutation Actions with Optimistic UI Updates
  const checkIn = useCallback(
    async (workstationIdOrCode) => {
      applyOptimisticWorkstationPatch(workstationIdOrCode, (w) => ({
        ...w,
        derivedStatus: 'occupied',
        session: {
          userId: user.id,
          studentId: user.studentId || '—',
          studentName: user.fullName,
          section: user.section || '—',
          checkInAt: new Date().toISOString(),
        },
      }));

      try {
        const res = await apiFetch('/api/sessions/checkin', {
          method: 'POST',
          body: { workstationId: workstationIdOrCode },
        });
        await Promise.all([fetchLiveState(), fetchUsage()]);
        return res;
      } catch (err) {
        await fetchLiveState();
        throw err;
      }
    },
    [user, applyOptimisticWorkstationPatch, fetchLiveState, fetchUsage]
  );

  const checkOut = useCallback(async () => {
    const activePc = stateSnapshot.studentContext?.activeSession?.pcCode;
    if (activePc) {
      applyOptimisticWorkstationPatch(activePc, (w) => ({
        ...w,
        derivedStatus: w.manualOutOfOrder
          ? 'out_of_order'
          : w.manualUnavailable
          ? 'unavailable'
          : w.activeTicketStatus === 'OUT_OF_ORDER'
          ? 'out_of_order'
          : w.activeTicketStatus === 'UNDER_MAINTENANCE'
          ? 'maintenance'
          : w.activeTicketId
          ? 'pending'
          : 'available',
        session: null,
      }));
    }

    try {
      const res = await apiFetch('/api/sessions/checkout', { method: 'POST' });
      await Promise.all([fetchLiveState(), fetchUsage()]);
      return res;
    } catch (err) {
      await fetchLiveState();
      throw err;
    }
  }, [stateSnapshot.studentContext, applyOptimisticWorkstationPatch, fetchLiveState, fetchUsage]);

  const forceCheckout = useCallback(
    async (targetIdOrCode) => {
      applyOptimisticWorkstationPatch(targetIdOrCode, (w) => ({
        ...w,
        derivedStatus: w.manualOutOfOrder
          ? 'out_of_order'
          : w.manualUnavailable
          ? 'unavailable'
          : w.activeTicketStatus === 'OUT_OF_ORDER'
          ? 'out_of_order'
          : w.activeTicketStatus === 'UNDER_MAINTENANCE'
          ? 'maintenance'
          : w.activeTicketId
          ? 'pending'
          : 'available',
        session: null,
      }));

      try {
        const res = await apiFetch(
          `/api/admin/sessions/${encodeURIComponent(targetIdOrCode)}/force-checkout`,
          { method: 'POST' }
        );
        await Promise.all([fetchLiveState(), fetchUsage()]);
        return res;
      } catch (err) {
        await fetchLiveState();
        throw err;
      }
    },
    [applyOptimisticWorkstationPatch, fetchLiveState, fetchUsage]
  );

  const setWorkstationStatusOverride = useCallback(
    async (workstationIdOrCode, statusOverride) => {
      applyOptimisticWorkstationPatch(workstationIdOrCode, (w) => {
        const nextUnavailable = statusOverride === 'unavailable';
        const nextOutOfOrder = statusOverride === 'out_of_order';
        return {
          ...w,
          manualUnavailable: nextUnavailable,
          manualOutOfOrder: nextOutOfOrder,
          derivedStatus: nextOutOfOrder
            ? 'out_of_order'
            : nextUnavailable
            ? 'unavailable'
            : w.activeTicketStatus === 'OUT_OF_ORDER'
            ? 'out_of_order'
            : w.activeTicketStatus === 'UNDER_MAINTENANCE'
            ? 'maintenance'
            : w.activeTicketId
            ? 'pending'
            : 'available',
        };
      });

      try {
        const res = await apiFetch(
          `/api/admin/workstations/${encodeURIComponent(workstationIdOrCode)}/availability`,
          {
            method: 'PATCH',
            body: { statusOverride },
          }
        );
        await fetchLiveState();
        return res;
      } catch (err) {
        await fetchLiveState();
        throw err;
      }
    },
    [applyOptimisticWorkstationPatch, fetchLiveState]
  );

  const toggleWorkstationAvailability = useCallback(
    async (workstationIdOrCode, manualUnavailable) => {
      const target = stateSnapshot.workstations.find(
        (w) => w.id === workstationIdOrCode || w.pcCode === workstationIdOrCode
      );
      const nextUnavailable =
        typeof manualUnavailable === 'boolean'
          ? manualUnavailable
          : !(target?.manualUnavailable ?? false);
      return setWorkstationStatusOverride(
        workstationIdOrCode,
        nextUnavailable ? 'unavailable' : 'available'
      );
    },
    [stateSnapshot.workstations, setWorkstationStatusOverride]
  );

  const submitIncident = useCallback(
    async ({ workstationId, remark }) => {
      applyOptimisticWorkstationPatch(workstationId, (w) => ({
        ...w,
        derivedStatus: w.manualOutOfOrder
          ? 'out_of_order'
          : w.manualUnavailable
          ? 'unavailable'
          : 'pending',
        activeTicketStatus: 'PENDING',
      }));

      try {
        const res = await apiFetch('/api/incidents', {
          method: 'POST',
          body: { workstationId, remark },
        });
        await Promise.all([fetchLiveState(), fetchIncidents(), fetchUsage()]);
        return res;
      } catch (err) {
        await fetchLiveState();
        throw err;
      }
    },
    [applyOptimisticWorkstationPatch, fetchLiveState, fetchIncidents, fetchUsage]
  );

  const updateIncidentStatus = useCallback(
    async (ticketId, payload) => {
      const res = await apiFetch(`/api/admin/incidents/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        body: payload,
      });
      await Promise.all([fetchLiveState(), fetchIncidents(), fetchUsage()]);
      return res;
    },
    [fetchLiveState, fetchIncidents, fetchUsage]
  );

  const createSchedule = useCallback(
    async (payload) => {
      const res = await apiFetch('/api/schedules', {
        method: 'POST',
        body: payload,
      });
      await Promise.all([fetchSchedules(), fetchLiveState()]);
      return res;
    },
    [fetchSchedules, fetchLiveState]
  );

  const updateSchedule = useCallback(
    async (id, payload) => {
      const res = await apiFetch(`/api/schedules/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
      await Promise.all([fetchSchedules(), fetchLiveState()]);
      return res;
    },
    [fetchSchedules, fetchLiveState]
  );

  const deleteSchedule = useCallback(
    async (id) => {
      const res = await apiFetch(`/api/schedules/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await Promise.all([fetchSchedules(), fetchLiveState()]);
      return res;
    },
    [fetchSchedules, fetchLiveState]
  );

  return (
    <LabDataContext.Provider
      value={{
        ...stateSnapshot,
        schedules,
        instructors,
        incidents,
        usageSessions,
        selectedRoom,
        setSelectedRoom,
        initialLoaded,
        refreshAll,
        fetchLiveState,
        fetchSchedules,
        fetchIncidents,
        fetchUsage,
        checkIn,
        checkOut,
        forceCheckout,
        setWorkstationStatusOverride,
        toggleWorkstationAvailability,
        submitIncident,
        updateIncidentStatus,
        createSchedule,
        updateSchedule,
        deleteSchedule,
        // Modal triggers
        checkinTarget,
        setCheckinTarget,
        reportTarget,
        setReportTarget,
        stationDetailTarget,
        setStationDetailTarget,
        incidentModalTarget,
        setIncidentModalTarget,
        scheduleModalTarget,
        setScheduleModalTarget,
      }}
    >
      {children}
    </LabDataContext.Provider>
  );
}

export function useLabData() {
  return useContext(LabDataContext);
}
