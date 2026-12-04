import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLabData } from '../context/LabDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiFetch } from '../lib/api.js';
import { IconCheck, IconMonitor, IconPlus, IconSearch, IconUsers } from '../lib/icons.jsx';
import { roleBadgeLabel, statusDisplayLabel } from '../lib/time.js';

export default function AdminSettingsPage() {
  const {
    rooms,
    workstations,
    setWorkstationStatusOverride,
    fetchLiveState,
  } = useLabData();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState('labs');

  // FDD 1.2: Room & Workstation Configuration state
  const [configRoomId, setConfigRoomId] = useState('itlab1');
  const [roomForm, setRoomForm] = useState({
    name: '',
    specialty: '',
    building: '',
    isActive: true,
  });
  const [savingRoom, setSavingRoom] = useState(false);

  // FDD 1.3: Institutional User & Role Management state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [editingUser, setEditingUser] = useState(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [userForm, setUserForm] = useState({
    email: '',
    fullName: '',
    role: 'student',
    program: 'BSIT',
    section: '',
    studentId: '',
    assignedSections: '',
  });
  const [savingUser, setSavingUser] = useState(false);

  const selectedRoomObj = useMemo(
    () => rooms.find((r) => r.id === configRoomId) || rooms[0] || null,
    [rooms, configRoomId]
  );

  useEffect(() => {
    if (selectedRoomObj) {
      setRoomForm({
        name: selectedRoomObj.name || '',
        specialty: selectedRoomObj.specialty || '',
        building: selectedRoomObj.building || '',
        isActive: Boolean(selectedRoomObj.isActive),
      });
    }
  }, [selectedRoomObj]);

  const loadUsers = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/users');
      setUsers(res.users || []);
    } catch (err) {
      toast('danger', 'Failed to load users', err.message);
    }
  }, [toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const roomWorkstations = useMemo(
    () => workstations.filter((w) => w.roomId === (selectedRoomObj?.id || configRoomId)),
    [workstations, selectedRoomObj, configRoomId]
  );

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    if (!selectedRoomObj) return;
    setSavingRoom(true);
    try {
      await apiFetch(`/api/admin/rooms/${encodeURIComponent(selectedRoomObj.id)}`, {
        method: 'PUT',
        body: roomForm,
      });
      await fetchLiveState();
      toast('success', 'Laboratory updated', `${selectedRoomObj.code} configuration saved.`);
    } catch (err) {
      toast('danger', 'Room update failed', err.message);
    } finally {
      setSavingRoom(false);
    }
  };

  const handleStationOverride = async (st, statusOverride) => {
    try {
      await setWorkstationStatusOverride(st.pcCode, statusOverride);
      if (statusOverride === 'out_of_order') {
        toast(
          'danger',
          `${st.pcCode} marked Out of Order`,
          `${st.pcCode} is flagged OUT OF ORDER and locked from student check-ins.`
        );
      } else if (statusOverride === 'unavailable') {
        toast(
          'warning',
          `${st.pcCode} disabled`,
          `${st.pcCode} marked UNAVAILABLE and locked from student check-ins.`
        );
      } else {
        toast(
          'success',
          `${st.pcCode} restored`,
          `${st.pcCode} manual overrides cleared and returned to normal availability.`
        );
      }
    } catch (err) {
      toast('danger', 'Cannot update workstation', err.message);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return [u.email, u.fullName, u.studentId, u.section, u.program]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [users, userSearch, roleFilter]);

  const startCreateUser = () => {
    setEditingUser(null);
    setCreatingNew(true);
    setUserForm({
      email: '',
      fullName: '',
      role: 'student',
      program: 'BSIT',
      section: 'BSIT 3A',
      studentId: '',
      assignedSections: '',
    });
  };

  const startEditUser = (u) => {
    setCreatingNew(false);
    setEditingUser(u);
    setUserForm({
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      program: u.program || '',
      section: u.section || '',
      studentId: u.studentId || '',
      assignedSections: (u.assignedSections || []).join(', '),
    });
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      const payload = {
        email: userForm.email.trim(),
        fullName: userForm.fullName.trim(),
        role: userForm.role,
        program: userForm.program || null,
        section: userForm.section || null,
        studentId: userForm.studentId || null,
        assignedSections: userForm.assignedSections,
      };

      if (creatingNew) {
        const res = await apiFetch('/api/admin/users', {
          method: 'POST',
          body: payload,
        });
        toast('success', 'User provisioned', `${res.user.email} added as ${roleBadgeLabel(res.user.role)}.`);
      } else if (editingUser) {
        const res = await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PATCH',
          body: payload,
        });
        toast('success', 'Role updated', `${res.user.fullName} updated to ${roleBadgeLabel(res.user.role)}.`);
      }

      setCreatingNew(false);
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      toast('danger', 'User save failed', err.message);
    } finally {
      setSavingUser(false);
    }
  };

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <h2>IT Administrator System Settings</h2>
          <p>
            Configure the 9 CCS laboratories &amp; workstation availability (FDD 1.2) and
            manage institutional @my.cspc.edu.ph role assignments (FDD 1.3).
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('labs')}
            className={`btn ${activeTab === 'labs' ? 'btn-primary' : 'btn-outline'}`}
          >
            <IconMonitor />
            <span>9 Labs &amp; 72 PCs (FDD 1.2)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'}`}
          >
            <IconUsers />
            <span>Institutional Users &amp; RBAC (FDD 1.3)</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: FDD 1.2 LABS & WORKSTATION AVAILABILITY ==================== */}
      {activeTab === 'labs' ? (
        <div className="space-y-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setConfigRoomId(r.id)}
                className={`btn btn-sm ${
                  selectedRoomObj?.id === r.id ? 'btn-primary' : 'btn-outline'
                }`}
              >
                <span>{r.code}</span>
                <span className="font-mono text-[10.5px] opacity-85">
                  {r.counts.available}/{r.counts.total}
                </span>
              </button>
            ))}
          </div>

          {selectedRoomObj ? (
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3>Configure {selectedRoomObj.code} Metadata</h3>
                  <div className="sub">
                    Update room designation, building location, or operational status
                  </div>
                </div>
                <span
                  className={`chip ${
                    roomForm.isActive ? 'available' : 'unavailable'
                  }`}
                >
                  {roomForm.isActive ? 'OPERATIONAL' : 'OFFLINE'}
                </span>
              </div>

              <form onSubmit={handleSaveRoom}>
                <div className="form-row">
                  <div className="field">
                    <label>Display Name</label>
                    <input
                      type="text"
                      value={roomForm.name}
                      onChange={(e) =>
                        setRoomForm((f) => ({ ...f, name: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Laboratory Specialty</label>
                    <input
                      type="text"
                      value={roomForm.specialty}
                      onChange={(e) =>
                        setRoomForm((f) => ({ ...f, specialty: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Building / Floor</label>
                    <input
                      type="text"
                      value={roomForm.building}
                      onChange={(e) =>
                        setRoomForm((f) => ({ ...f, building: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roomForm.isActive}
                      onChange={(e) =>
                        setRoomForm((f) => ({ ...f, isActive: e.target.checked }))
                      }
                    />
                    <span>Allow student check-ins during scheduled classes in this room</span>
                  </label>

                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={savingRoom}
                  >
                    <IconCheck />
                    <span>{savingRoom ? 'Saving…' : 'Save Room Configuration'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          {/* TC-16: Workstation Availability Toggle Grid */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  Workstation Availability Controls — {selectedRoomObj?.name}
                </h3>
                <div className="sub">
                  Disable faulty unoccupied workstations so students cannot select them
                  (TC-16)
                </div>
              </div>
            </div>

            <div className="stations-grid">
              {roomWorkstations.map((st) => (
                <div key={st.id} className={`station-card st-${st.derivedStatus}`}>
                  <div className="station-top">
                    <span className="station-id">{st.pcCode}</span>
                    <span className="station-dot" />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {st.cpu} • {st.ram}
                  </div>
                  <span className="station-status">
                    {statusDisplayLabel(st.derivedStatus)}
                  </span>

                  <div className="flex flex-col gap-1.5 mt-1">
                    {st.session ? (
                      <button type="button" disabled className="btn btn-sm btn-outline w-full justify-center">
                        Occupied (In Use)
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!st.manualUnavailable && !st.manualOutOfOrder}
                          onClick={() => handleStationOverride(st, 'available')}
                          className={`btn btn-sm w-full justify-center ${
                            !st.manualUnavailable && !st.manualOutOfOrder
                              ? 'btn-primary'
                              : 'btn-outline'
                          }`}
                        >
                          Available
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={st.manualOutOfOrder}
                            onClick={() => handleStationOverride(st, 'out_of_order')}
                            className={`btn btn-sm flex-1 justify-center ${
                              st.manualOutOfOrder ? 'btn-danger' : 'btn-outline'
                            }`}
                          >
                            Out of Order
                          </button>
                          <button
                            type="button"
                            disabled={st.manualUnavailable}
                            onClick={() => handleStationOverride(st, 'unavailable')}
                            className={`btn btn-sm flex-1 justify-center ${
                              st.manualUnavailable ? 'btn-primary' : 'btn-outline'
                            }`}
                          >
                            Unavailable
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== TAB 2: FDD 1.3 INSTITUTIONAL USER ROLE MANAGEMENT ==================== */
        <div className="space-y-5">
          {creatingNew || editingUser ? (
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3>
                    {creatingNew
                      ? 'Pre-Provision Institutional @my.cspc.edu.ph Account'
                      : `Edit Role & Assignments — ${editingUser.fullName}`}
                  </h3>
                  <div className="sub">
                    Changes take effect immediately on the user&apos;s next API request
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveUser}>
                <div className="form-row">
                  <div className="field">
                    <label>
                      Institutional Email (@my.cspc.edu.ph) <span className="req">*</span>
                    </label>
                    <input
                      type="email"
                      value={userForm.email}
                      readOnly={!creatingNew}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, email: e.target.value }))
                      }
                      placeholder="username@my.cspc.edu.ph"
                    />
                  </div>
                  <div className="field">
                    <label>
                      Full Name <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      value={userForm.fullName}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, fullName: e.target.value }))
                      }
                      placeholder="e.g., Juan Dela Cruz"
                    />
                  </div>
                  <div className="field">
                    <label>
                      Institutional Role <span className="req">*</span>
                    </label>
                    <select
                      value={userForm.role}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, role: e.target.value }))
                      }
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher / Instructor</option>
                      <option value="programHead">Program Head</option>
                      <option value="admin">IT Administrator</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label>Degree Program</label>
                    <select
                      value={userForm.program}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, program: e.target.value }))
                      }
                    >
                      <option value="">None / General</option>
                      <option value="BSIT">BSIT</option>
                      <option value="BSIS">BSIS</option>
                      <option value="BLIS">BLIS</option>
                      <option value="BSCS">BSCS</option>
                    </select>
                  </div>

                  {userForm.role === 'student' ? (
                    <>
                      <div className="field">
                        <label>Student ID</label>
                        <input
                          type="text"
                          value={userForm.studentId}
                          onChange={(e) =>
                            setUserForm((f) => ({ ...f, studentId: e.target.value }))
                          }
                          placeholder="e.g., 2024-00125"
                        />
                      </div>
                      <div className="field">
                        <label>Enrolled Section</label>
                        <input
                          type="text"
                          value={userForm.section}
                          onChange={(e) =>
                            setUserForm((f) => ({ ...f, section: e.target.value }))
                          }
                          placeholder="e.g., BSIT 3A"
                        />
                      </div>
                    </>
                  ) : null}

                  {userForm.role === 'teacher' || userForm.role === 'programHead' ? (
                    <div className="field">
                      <label>Assigned Sections (comma-separated)</label>
                      <input
                        type="text"
                        value={userForm.assignedSections}
                        onChange={(e) =>
                          setUserForm((f) => ({
                            ...f,
                            assignedSections: e.target.value,
                          }))
                        }
                        placeholder="e.g., BSIT 3A, BSCS 3A"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setCreatingNew(false);
                      setEditingUser(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={savingUser}
                  >
                    {savingUser ? 'Saving…' : 'Save Account'}
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <div className="panel table-panel">
            <div className="panel-head">
              <div>
                <h3>Registered Institutional Accounts (@my.cspc.edu.ph)</h3>
                <div className="sub">
                  Manage role-based access control for Administrators, Program Heads,
                  Teachers, and Students
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={startCreateUser}
              >
                <IconPlus />
                <span>Add Institutional User</span>
              </button>
            </div>

            <div className="filter-bar">
              <div className="filter-search">
                <IconSearch />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by @my.cspc.edu.ph email, name, student ID, or section…"
                />
              </div>

              <select
                className="filter-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="all">All roles</option>
                <option value="admin">IT Admin</option>
                <option value="programHead">Program Head</option>
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
              </select>
            </div>

            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Full Name</th>
                    <th>Institutional Email</th>
                    <th>Role</th>
                    <th>Program</th>
                    <th>Student ID / Sections</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.fullName}</strong>
                      </td>
                      <td className="mono">{u.email}</td>
                      <td>
                        <span className={`role-badge ${u.role}`}>
                          {roleBadgeLabel(u.role)}
                        </span>
                      </td>
                      <td>{u.program || '—'}</td>
                      <td>
                        {u.role === 'student'
                          ? [u.studentId, u.section].filter(Boolean).join(' • ') || '—'
                          : (u.assignedSections || []).join(', ') || '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEditUser(u)}
                        >
                          Edit Role
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
