import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import app from '../server/app.js';
import { closeDb } from '../server/db.js';
import { setGoogleTokenVerifierForTests } from '../server/routes/auth.js';
import { setMockNowForTests } from '../server/utils/time.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-cspc-access-jwt-secret';
process.env.ENABLE_DEMO_LOGIN = 'true';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
delete process.env.DATABASE_URL; // Uses embedded PostgreSQL (PGlite) with real schema.sql + seed.sql

const adminAgent = request.agent(app);
const progHeadAgent = request.agent(app);
const teacherAgent = request.agent(app);
const studentAgent = request.agent(app);
const secondStudentAgent = request.agent(app);

before(async () => {
  setGoogleTokenVerifierForTests(async (token) => {
    const parsed = JSON.parse(token);
    return parsed;
  });
});

after(async () => {
  setMockNowForTests(null);
  setGoogleTokenVerifierForTests(null);
  await closeDb();
});

test('TC-01 & TC-02: Google OAuth 2.0 allows @my.cspc.edu.ph and rejects outsider domains with 403', async () => {
  // TC-02: Reject outsider @gmail.com via Google OAuth
  const outsiderRes = await request(app)
    .post('/api/auth/google')
    .send({
      credential: JSON.stringify({
        email: 'test.outsider@gmail.com',
        email_verified: true,
        name: 'Outsider User',
      }),
    });
  assert.equal(outsiderRes.status, 403);
  assert.equal(
    outsiderRes.body.error,
    'Access denied. Please use your @my.cspc.edu.ph institutional account.'
  );

  // Also verify Demo Login still rejects non-@my.cspc.edu.ph
  const demoOutsiderRes = await request(app)
    .post('/api/auth/demo')
    .send({ email: 'test.outsider@gmail.com' });
  assert.equal(demoOutsiderRes.status, 403);
  assert.equal(
    demoOutsiderRes.body.error,
    'Access denied. Please use your @my.cspc.edu.ph institutional account.'
  );

  // TC-01: Authenticate all 4 institutional roles via Google OAuth / HTTP-only JWT cookie
  const adminLogin = await adminAgent.post('/api/auth/google').send({
    credential: JSON.stringify({
      email: 'arivera@my.cspc.edu.ph',
      email_verified: true,
      name: 'Alex Rivera',
    }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.body.user.role, 'admin');

  const phLogin = await progHeadAgent
    .post('/api/auth/demo')
    .send({ email: 'proghead.bsit@my.cspc.edu.ph' });
  assert.equal(phLogin.status, 200);
  assert.equal(phLogin.body.user.role, 'programHead');
  assert.equal(phLogin.body.user.program, 'BSIT');

  const teacherLogin = await teacherAgent
    .post('/api/auth/demo')
    .send({ email: 'delacruz@my.cspc.edu.ph' });
  assert.equal(teacherLogin.status, 200);
  assert.equal(teacherLogin.body.user.role, 'teacher');

  const studentLogin = await studentAgent
    .post('/api/auth/demo')
    .send({ email: 'judelacruz@my.cspc.edu.ph' });
  assert.equal(studentLogin.status, 200);
  assert.equal(studentLogin.body.user.role, 'student');
  assert.equal(studentLogin.body.user.studentId, '2024-00125');

  const student2Login = await secondStudentAgent
    .post('/api/auth/demo')
    .send({ email: 'areyes@my.cspc.edu.ph' });
  assert.equal(student2Login.status, 200);
});

test('TC-03 & TC-04: RBAC blocks Students & Teachers from Admin and Schedule Write APIs', async () => {
  // Student blocked from /api/admin/users
  const stuAdmin = await studentAgent.get('/api/admin/users');
  assert.equal(stuAdmin.status, 403);

  // Student blocked from schedule write
  const stuSch = await studentAgent.post('/api/schedules').send({});
  assert.equal(stuSch.status, 403);

  // TC-04: Teacher can GET schedules but receives 403 on POST/PUT/DELETE /api/schedules
  const teacherGet = await teacherAgent.get('/api/schedules');
  assert.equal(teacherGet.status, 200);
  assert.ok(teacherGet.body.schedules.length >= 4);

  const teacherPost = await teacherAgent.post('/api/schedules').send({
    courseCode: 'IT 999',
    courseTitle: 'Unauthorized Attempt',
    section: 'BSIT 3A',
    roomId: 'itlab1',
    teacherId: 3,
    dayOfWeek: 'Monday',
    startTime: '08:00',
    endTime: '10:00',
  });
  assert.equal(teacherPost.status, 403);
});

test('TC-05, TC-06, TC-07 (DEF-01), TC-08 (DEF-03): Program Head CRUD, identical time rejection, conflict detection, and back-to-back support', async () => {
  const schData = await progHeadAgent.get('/api/schedules');
  const delaCruz = schData.body.instructors.find(
    (i) => i.email === 'delacruz@my.cspc.edu.ph'
  );
  const mariaSantos = schData.body.instructors.find(
    (i) => i.email === 'proghead.bsit@my.cspc.edu.ph'
  );

  // TC-08 / DEF-03: Reject identical start and end times (17:00 to 17:00 / 5:00 PM to 5:00 PM)
  const sameTimeRes = await progHeadAgent.post('/api/schedules').send({
    courseCode: 'IT 350',
    courseTitle: 'Identical Time Test',
    section: 'BSIT 3A',
    roomId: 'openlab',
    teacherId: mariaSantos.id,
    dayOfWeek: 'Monday',
    startTime: '17:00',
    endTime: '17:00',
  });
  assert.equal(sameTimeRes.status, 400);
  assert.ok(sameTimeRes.body.fieldErrors?.endTime);

  // TC-06: Reject overlapping room/teacher/section with HTTP 409 (SCH-001 is Sunday 07:00–12:00 in naslab)
  const overlapRes = await progHeadAgent.post('/api/schedules').send({
    courseCode: 'IT 351',
    courseTitle: 'Overlapping Lab',
    section: 'BSIT 3B',
    roomId: 'naslab',
    teacherId: mariaSantos.id,
    dayOfWeek: 'Sunday',
    startTime: '10:00',
    endTime: '13:00',
  });
  assert.equal(overlapRes.status, 409);
  assert.match(overlapRes.body.error, /SCH-001/);

  // TC-07 / DEF-01: Allow exact back-to-back schedule (SCH-001 ends 12:00 -> new starts 12:00–15:00 in naslab!)
  const backToBackRes = await progHeadAgent.post('/api/schedules').send({
    courseCode: 'IT 352',
    courseTitle: 'Back-to-Back Multimedia Lab',
    section: 'BSIT 3B',
    roomId: 'naslab',
    teacherId: mariaSantos.id,
    dayOfWeek: 'Sunday',
    startTime: '12:00',
    endTime: '15:00',
  });
  assert.equal(backToBackRes.status, 201);
  const createdId = backToBackRes.body.schedule.id;

  // Update schedule (TC-05)
  const updateRes = await progHeadAgent.put(`/api/schedules/${createdId}`).send({
    courseCode: 'IT 352',
    courseTitle: 'Back-to-Back Multimedia Lab Updated',
    section: 'BSIT 3B',
    roomId: 'naslab',
    teacherId: delaCruz.id,
    dayOfWeek: 'Sunday',
    startTime: '12:00',
    endTime: '15:00',
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.body.schedule.courseTitle, 'Back-to-Back Multimedia Lab Updated');

  // Delete schedule (TC-05)
  const delRes = await progHeadAgent.delete(`/api/schedules/${createdId}`);
  assert.equal(delRes.status, 200);
});

test('TC-09 to TC-13: Schedule-gated PC check-in, off-hours lock, wrong-room lock, occupied guard, check-out, and Admin force check-out', async () => {
  // TC-10: Off-schedule time (Monday 10:00 AM Manila — BSIT 3A has no Monday schedule)
  setMockNowForTests('2026-10-12T10:00:00+08:00');
  const offHoursRes = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-18' });
  assert.equal(offHoursRes.status, 403);
  assert.equal(
    offHoursRes.body.error,
    'No active laboratory schedule for your class at this time.'
  );
  assert.ok(offHoursRes.body.upcomingSchedule);

  // TC-09: Active schedule time for BSIT 3A (Sunday 09:30 AM Manila -> SCH-001 in naslab: PC-17..PC-24)
  setMockNowForTests('2026-10-11T09:30:00+08:00');

  // Block wrong room (PC-01 is in itlab1, not naslab)
  const wrongRoomRes = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-01' });
  assert.equal(wrongRoomRes.status, 403);

  // Block maintenance PC (PC-17 has INC-11 UNDER_MAINTENANCE)
  const maintPcRes = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-17' });
  assert.equal(maintPcRes.status, 409);

  // TC-11: Valid check-in on available PC-18 in naslab
  const okCheckin = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-18' });
  assert.equal(okCheckin.status, 201);
  assert.equal(okCheckin.body.session.pcCode, 'PC-18');
  assert.equal(okCheckin.body.workstation.derived_status, 'occupied');

  // TC-12: Second BSIT 3A student cannot check into already-occupied PC-18
  const occupiedGuardRes = await secondStudentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-18' });
  assert.equal(occupiedGuardRes.status, 409);

  // TC-13: Student checks out -> archives record & frees PC-18
  const checkoutRes = await studentAgent.post('/api/sessions/checkout');
  assert.equal(checkoutRes.status, 200);
  assert.equal(checkoutRes.body.session.status, 'CHECKED_OUT');
  assert.equal(checkoutRes.body.workstation.derived_status, 'available');

  // Admin force check-out test on second student
  const secondCheckin = await secondStudentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-19' });
  assert.equal(secondCheckin.status, 201);

  const forceRes = await adminAgent.post('/api/admin/sessions/PC-19/force-checkout');
  assert.equal(forceRes.status, 200);
  assert.equal(forceRes.body.session.status, 'CHECKED_OUT');
  assert.equal(forceRes.body.workstation.derived_status, 'available');
});

test('TC-14, TC-15, TC-16 (Row 3.6): 9 CCS Labs (72 PCs) live state snapshot including Out of Order & Admin override controls', async () => {
  const stateRes = await adminAgent.get('/api/state');
  assert.equal(stateRes.status, 200);
  assert.equal(stateRes.body.rooms.length, 9);
  assert.equal(stateRes.body.workstations.length, 72);
  assert.ok(stateRes.body.summary.out_of_order >= 1);

  const pc08 = stateRes.body.workstations.find((w) => w.pcCode === 'PC-08');
  assert.equal(pc08?.derivedStatus, 'out_of_order');
  assert.equal(pc08?.activeTicketId, 'INC-12');

  // Row 3.6: Admin marks unoccupied PC-20 Out of Order -> blocks student check-in & redundant tickets
  const outOfOrderRes = await adminAgent
    .patch('/api/admin/workstations/PC-20/availability')
    .send({ statusOverride: 'out_of_order' });
  assert.equal(outOfOrderRes.status, 200);
  assert.equal(outOfOrderRes.body.workstation.derived_status, 'out_of_order');

  setMockNowForTests('2026-10-11T09:45:00+08:00');
  const blockedOutCheckin = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-20' });
  assert.equal(blockedOutCheckin.status, 409);
  assert.match(blockedOutCheckin.body.error, /OUT OF ORDER/);

  const blockedReport = await studentAgent.post('/api/incidents').send({
    workstationId: 'PC-20',
    remark: 'PC already flagged out of order.',
  });
  assert.equal(blockedReport.status, 409);

  // TC-16: Admin disables unoccupied PC-20 -> becomes unavailable & blocks student check-in
  const disableRes = await adminAgent
    .patch('/api/admin/workstations/PC-20/availability')
    .send({ manualUnavailable: true });
  assert.equal(disableRes.status, 200);
  assert.equal(disableRes.body.workstation.derived_status, 'unavailable');

  const blockedCheckin = await studentAgent
    .post('/api/sessions/checkin')
    .send({ workstationId: 'PC-20' });
  assert.equal(blockedCheckin.status, 409);

  // Restore PC-20 back to available
  const enableRes = await adminAgent
    .patch('/api/admin/workstations/PC-20/availability')
    .send({ statusOverride: 'available' });
  assert.equal(enableRes.status, 200);
  assert.equal(enableRes.body.workstation.derived_status, 'available');
});

test('TC-17, TC-18, TC-19, TC-20: Student & Teacher incident reporting, duplicate prevention, repair lifecycle, and teacher queue', async () => {
  setMockNowForTests('2026-10-11T10:00:00+08:00');

  // TC-17: Teacher submits incident ticket on PC-21 -> auto-locks to pending
  const teacherTicketRes = await teacherAgent.post('/api/incidents').send({
    workstationId: 'PC-21',
    remark: 'Ethernet RJ45 clip broken; intermittent LAN drop.',
  });
  assert.equal(teacherTicketRes.status, 201);
  assert.equal(teacherTicketRes.body.workstation.derived_status, 'pending');
  const newTicketId = teacherTicketRes.body.incident.id;

  // TC-18: Duplicate ticket attempt on PC-21 is rejected with 409 & activeTicketId
  const dupRes = await studentAgent.post('/api/incidents').send({
    workstationId: 'PC-21',
    remark: 'Trying to report the same PC twice.',
  });
  assert.equal(dupRes.status, 409);
  assert.match(dupRes.body.error, /Already reported — pending IT review/);
  assert.equal(dupRes.body.activeTicketId, newTicketId);

  // TC-19: IT Admin moves ticket through VERIFIED -> UNDER_MAINTENANCE -> OUT_OF_ORDER -> RESOLVED
  const verifyRes = await adminAgent
    .patch(`/api/admin/incidents/${newTicketId}`)
    .send({ status: 'VERIFIED', adminNote: 'Confirmed broken RJ45 latch.' });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.workstation.derived_status, 'pending');

  const maintRes = await adminAgent
    .patch(`/api/admin/incidents/${newTicketId}`)
    .send({
      status: 'UNDER_MAINTENANCE',
      adminNote: 'Technician crimping new Cat6 patch cord.',
    });
  assert.equal(maintRes.status, 200);
  assert.equal(maintRes.body.workstation.derived_status, 'maintenance');

  const outRes = await adminAgent
    .patch(`/api/admin/incidents/${newTicketId}`)
    .send({
      status: 'OUT_OF_ORDER',
      adminNote: 'Onboard NIC failed; marked Out of Order awaiting PCIe NIC.',
    });
  assert.equal(outRes.status, 200);
  assert.equal(outRes.body.workstation.derived_status, 'out_of_order');

  // Duplicate ticket still blocked while OUT_OF_ORDER
  const dupOutRes = await studentAgent.post('/api/incidents').send({
    workstationId: 'PC-21',
    remark: 'Still not working.',
  });
  assert.equal(dupOutRes.status, 409);

  // TC-20: Teacher queue shows the ticket and technician repair note
  const teacherQueue = await teacherAgent.get('/api/incidents');
  assert.equal(teacherQueue.status, 200);
  const foundInQueue = teacherQueue.body.incidents.find((i) => i.id === newTicketId);
  assert.ok(foundInQueue);
  assert.equal(foundInQueue.adminNote, 'Onboard NIC failed; marked Out of Order awaiting PCIe NIC.');

  // Resolve -> unlocks PC-21 back to available
  const resolveRes = await adminAgent
    .patch(`/api/admin/incidents/${newTicketId}`)
    .send({
      status: 'RESOLVED',
      resolutionNote: 'Replaced Cat6 patch cable and verified 1Gbps link.',
    });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.body.workstation.derived_status, 'available');
});

test('TC-21, TC-22, FDD 1.2 & FDD 1.3: Global audit search, student log privacy, and Admin Settings APIs', async () => {
  // TC-21: Admin global audit search by Student ID 2024-00125, PC-15, and INC-10
  const searchByStudent = await adminAgent.get('/api/usage?q=2024-00125');
  assert.equal(searchByStudent.status, 200);
  assert.ok(
    searchByStudent.body.sessions.some(
      (s) => s.studentId === '2024-00125' && s.pcCode === 'PC-15' && s.incidentId === 'INC-10'
    )
  );

  const searchTicket = await adminAgent.get('/api/incidents?q=INC-11');
  assert.equal(searchTicket.status, 200);
  assert.equal(searchTicket.body.incidents[0]?.id, 'INC-11');
  assert.equal(searchTicket.body.incidents[0]?.pcCode, 'PC-17');

  // TC-22: Student cannot access /api/usage (403) and /api/usage/me strictly returns only own user_id rows
  const forbiddenAllUsage = await studentAgent.get('/api/usage');
  assert.equal(forbiddenAllUsage.status, 403);

  const myUsage = await studentAgent.get('/api/usage/me');
  assert.equal(myUsage.status, 200);
  assert.ok(myUsage.body.sessions.length >= 1);
  assert.ok(
    myUsage.body.sessions.every((s) => s.studentEmail === 'judelacruz@my.cspc.edu.ph')
  );

  // FDD 1.2 & FDD 1.3: Admin updates room metadata & manages institutional user role
  const roomUpdate = await adminAgent.put('/api/admin/rooms/openlab').send({
    name: 'Open Lab — General Access Lab',
    specialty: 'General Access & Open Research Lab',
    building: 'CCS Annex 1F',
    isActive: true,
  });
  assert.equal(roomUpdate.status, 200);

  const newUserRes = await adminAgent.post('/api/admin/users').send({
    email: 'newfaculty@my.cspc.edu.ph',
    fullName: 'Prof. Elena Cruz',
    role: 'teacher',
    program: 'BSCS',
    assignedSections: ['BSCS 2A'],
  });
  assert.equal(newUserRes.status, 201);
  assert.equal(newUserRes.body.user.role, 'teacher');
});
