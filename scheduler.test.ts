import test from 'node:test';
import assert from 'node:assert/strict';
import './scheduler.js';

const S = (globalThis as unknown as { ClinicScheduler: any }).ClinicScheduler;

// Deterministic reference clock: Friday, Dec 18, 2026 at 10:15 AM local time
const NOW = new Date(2026, 11, 18, 10, 15, 0, 0);
const TODAY = '2026-12-18'; // Friday
const YESTERDAY = '2026-12-17'; // Thursday (past)
const SATURDAY = '2026-12-19'; // Saturday (future open)
const SUNDAY = '2026-12-20'; // Sunday (closed)
const MONDAY = '2026-12-21'; // Monday (future open)

function createBaseState() {
  return {
    doctors: S.DEFAULT_DOCTORS.slice(),
    appointments: []
  };
}

test('1. maintains at least 3 doctors with names and specialties', () => {
  assert.ok(S.DEFAULT_DOCTORS.length >= 3);
  for (const doc of S.DEFAULT_DOCTORS) {
    assert.ok(doc.id && doc.name && doc.specialty);
  }
});

test('2. generates exact 30-minute slots 9:00 AM to 5:00 PM with unbookable 1:00 PM - 2:00 PM lunch break', () => {
  const slots = S.generateDailySlots();
  assert.equal(slots.length, 16);
  assert.equal(slots[0].code, '09:00');
  assert.equal(slots[0].rangeLabel, '9:00 AM – 9:30 AM');
  assert.equal(slots[slots.length - 1].code, '16:30');
  assert.equal(slots[slots.length - 1].rangeLabel, '4:30 PM – 5:00 PM');

  const lunchSlots = slots.filter((sl: any) => sl.isLunch);
  assert.deepEqual(
    lunchSlots.map((sl: any) => sl.code),
    ['13:00', '13:30']
  );

  const bookable = slots.filter((sl: any) => !sl.isLunch);
  assert.equal(bookable.length, 14);
});

test('3. validates patient name and phone edge cases (empty, zero, negative, decimal, very large, invalid text)', () => {
  const badNames = ['', '   ', '0', '-42', '12.34', 'A', '12345', '@@@', 'A'.repeat(85)];
  for (const name of badNames) {
    const res = S.validatePersonName(name);
    assert.equal(res.valid, false, `Expected invalid name for "${name}"`);
  }
  assert.equal(S.validatePersonName("Mary-Jane O'Connor").valid, true);
  assert.equal(S.validatePersonName('  Dr. A. Smith  ').value, 'Dr. A. Smith');

  const badPhones = [
    '',
    '   ',
    '0',
    '0000000000',
    '000-000-0000',
    '-5551234567',
    '555.123.4567',
    '12345',
    'abc1234567',
    '12345678901234567890123456'
  ];
  for (const phone of badPhones) {
    const res = S.validatePhone(phone);
    assert.equal(res.valid, false, `Expected invalid phone for "${phone}"`);
  }

  const p1 = S.validatePhone('(555) 234-5678');
  const p2 = S.validatePhone('5552345678');
  assert.equal(p1.valid, true);
  assert.equal(p2.valid, true);
  assert.equal(p1.normalized, '5552345678');
  assert.equal(p2.normalized, '5552345678');
});

test('4. rejects past dates, past slots today, Sundays, invalid dates, and lunch break slots', () => {
  const state = createBaseState();
  const docId = state.doctors[0].id;

  // Past date
  const pastDateRes = S.bookAppointment(
    { patientName: 'Alice Wong', phone: '5551112222', doctorId: docId, date: YESTERDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(pastDateRes.ok, false);
  assert.match(pastDateRes.errors.date, /past/i);

  // Past slot today (10:00 AM when NOW is 10:15 AM)
  const pastSlotRes = S.bookAppointment(
    { patientName: 'Alice Wong', phone: '5551112222', doctorId: docId, date: TODAY, slot: '10:00' },
    state,
    { now: NOW }
  );
  assert.equal(pastSlotRes.ok, false);
  assert.match(pastSlotRes.errors.slot, /passed/i);

  // Sunday
  const sundayRes = S.bookAppointment(
    { patientName: 'Alice Wong', phone: '5551112222', doctorId: docId, date: SUNDAY, slot: '10:00' },
    state,
    { now: NOW }
  );
  assert.equal(sundayRes.ok, false);
  assert.match(sundayRes.errors.date, /Sunday/i);

  // Invalid calendar date (Feb 30)
  const badDateRes = S.bookAppointment(
    { patientName: 'Alice Wong', phone: '5551112222', doctorId: docId, date: '2026-02-30', slot: '10:00' },
    state,
    { now: NOW }
  );
  assert.equal(badDateRes.ok, false);

  // Lunch slots 13:00 and 13:30
  for (const lunchCode of ['13:00', '13:30']) {
    const lunchRes = S.bookAppointment(
      { patientName: 'Alice Wong', phone: '5551112222', doctorId: docId, date: SATURDAY, slot: lunchCode },
      state,
      { now: NOW }
    );
    assert.equal(lunchRes.ok, false);
    assert.match(lunchRes.errors.slot, /lunch/i);
  }
});

test('5. prevents double-booking a doctor slot AND prevents same patient (phone) booking two doctors at same date & time', () => {
  const state = createBaseState();
  const doc1 = state.doctors[0].id;
  const doc2 = state.doctors[1].id;

  const first = S.bookAppointment(
    { patientName: 'Priya Nair', phone: '(415) 890-1234', doctorId: doc1, date: SATURDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(first.ok, true);
  state.appointments = first.appointments;

  // Different patient, same doctor + date + slot -> blocked
  const docConflict = S.bookAppointment(
    { patientName: 'Tom Harris', phone: '415-333-4444', doctorId: doc1, date: SATURDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(docConflict.ok, false);
  assert.match(docConflict.errors.slot, /already booked/i);

  // Same patient (different phone format!), DIFFERENT doctor, same date + slot -> blocked
  const patientConflict = S.bookAppointment(
    { patientName: 'Priya Nair', phone: '4158901234', doctorId: doc2, date: SATURDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(patientConflict.ok, false);
  assert.match(patientConflict.errors.phone, /cannot hold two appointments/i);

  // Same patient, different slot same day -> allowed
  const secondSlot = S.bookAppointment(
    { patientName: 'Priya Nair', phone: '4158901234', doctorId: doc2, date: SATURDAY, slot: '11:30' },
    state,
    { now: NOW }
  );
  assert.equal(secondSlot.ok, true);
});

test('6. cancelling immediately frees slot and allows re-booking', () => {
  const state = createBaseState();
  const doc1 = state.doctors[0].id;

  const booked = S.bookAppointment(
    { patientName: 'Liam Chen', phone: '6505550199', doctorId: doc1, date: SATURDAY, slot: '14:00' },
    state,
    { now: NOW }
  );
  assert.equal(booked.ok, true);
  state.appointments = booked.appointments;

  const boardBefore = S.getSlotBoard(doc1, SATURDAY, state.appointments, NOW);
  const slotBefore = boardBefore.slots.find((s: any) => s.code === '14:00');
  assert.equal(slotBefore.status, 'booked');

  const cancelled = S.cancelAppointment(booked.appointment.id, state);
  assert.equal(cancelled.ok, true);
  state.appointments = cancelled.appointments;

  const boardAfter = S.getSlotBoard(doc1, SATURDAY, state.appointments, NOW);
  const slotAfter = boardAfter.slots.find((s: any) => s.code === '14:00');
  assert.equal(slotAfter.status, 'free');

  const rebooked = S.bookAppointment(
    { patientName: 'Rosa Diaz', phone: '6505550111', doctorId: doc1, date: SATURDAY, slot: '14:00' },
    state,
    { now: NOW }
  );
  assert.equal(rebooked.ok, true);
});

test('7. rescheduling enforces all booking rules and frees old slot immediately', () => {
  const state = createBaseState();
  const doc1 = state.doctors[0].id;
  const doc2 = state.doctors[1].id;

  const b1 = S.bookAppointment(
    { patientName: 'Jordan Lee', phone: '3105550101', doctorId: doc1, date: SATURDAY, slot: '09:00' },
    state,
    { now: NOW }
  );
  state.appointments = b1.appointments;

  const b2 = S.bookAppointment(
    { patientName: 'Jordan Lee', phone: '3105550101', doctorId: doc2, date: MONDAY, slot: '10:00' },
    state,
    { now: NOW }
  );
  state.appointments = b2.appointments;

  const b3 = S.bookAppointment(
    { patientName: 'Other Patient', phone: '3105550202', doctorId: doc1, date: MONDAY, slot: '15:00' },
    state,
    { now: NOW }
  );
  state.appointments = b3.appointments;

  // Reject unchanged slot
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: doc1, date: SATURDAY, slot: '09:00' }, state, { now: NOW }).ok,
    false
  );
  // Reject Sunday
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: doc1, date: SUNDAY, slot: '09:00' }, state, { now: NOW }).ok,
    false
  );
  // Reject lunch break
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: doc1, date: MONDAY, slot: '13:00' }, state, { now: NOW }).ok,
    false
  );
  // Reject doctor slot taken by b3
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: doc1, date: MONDAY, slot: '15:00' }, state, { now: NOW }).ok,
    false
  );
  // Reject patient cross-doctor conflict with b2 at MONDAY 10:00
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: doc1, date: MONDAY, slot: '10:00' }, state, { now: NOW }).ok,
    false
  );

  // Valid reschedule to MONDAY 16:00 with doc2
  const moved = S.rescheduleAppointment(
    b1.appointment.id,
    { doctorId: doc2, date: MONDAY, slot: '16:00' },
    state,
    { now: NOW }
  );
  assert.equal(moved.ok, true);
  state.appointments = moved.appointments;

  // Old slot SATURDAY 09:00 for doc1 is now free
  const oldBoard = S.getSlotBoard(doc1, SATURDAY, state.appointments, NOW);
  assert.equal(oldBoard.slots.find((s: any) => s.code === '09:00').status, 'free');
  // New slot MONDAY 16:00 for doc2 is booked
  const newBoard = S.getSlotBoard(doc2, MONDAY, state.appointments, NOW);
  assert.equal(newBoard.slots.find((s: any) => s.code === '16:00').status, 'booked');
});

test('8. summary accurately distinguishes total appointments today vs total upcoming', () => {
  const appointments = [
    // Past today (9:00 AM when NOW is 10:15 AM) -> counts in Today, NOT Upcoming
    { id: 'a1', patientName: 'P1', phone: '5551000001', normalizedPhone: '5551000001', doctorId: 'doc-maya-lin', date: TODAY, slot: '09:00' },
    // Later today (14:00) -> counts in BOTH Today and Upcoming
    { id: 'a2', patientName: 'P2', phone: '5551000002', normalizedPhone: '5551000002', doctorId: 'doc-maya-lin', date: TODAY, slot: '14:00' },
    // Future day -> counts in Upcoming ONLY
    { id: 'a3', patientName: 'P3', phone: '5551000003', normalizedPhone: '5551000003', doctorId: 'doc-arjun-patel', date: SATURDAY, slot: '09:30' },
    // Yesterday -> counts in neither
    { id: 'a4', patientName: 'P4', phone: '5551000004', normalizedPhone: '5551000004', doctorId: 'doc-arjun-patel', date: YESTERDAY, slot: '11:00' }
  ];

  const summary = S.getSummaryMetrics(appointments, NOW);
  assert.equal(summary.todayTotal, 2);
  assert.equal(summary.upcomingTotal, 2);
  assert.equal(summary.pastTotal, 2);
  assert.equal(summary.allTotal, 4);
});

test('9. persists data cleanly to storage and recovers safely from corrupted JSON', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    }
  };

  // First load seeds valid upcoming appointments
  const initial = S.loadPersistedState(mockStorage, NOW);
  assert.ok(initial.doctors.length >= 3);
  assert.ok(initial.appointments.length >= 2);

  // Save empty appointments (e.g. user cancelled all) -> must NOT re-seed on reload
  S.savePersistedState(mockStorage, {
    doctors: initial.doctors,
    appointments: [],
    theme: 'dark'
  });
  const reloadedEmpty = S.loadPersistedState(mockStorage, NOW);
  assert.equal(reloadedEmpty.appointments.length, 0);
  assert.equal(reloadedEmpty.theme, 'dark');

  // Corrupted JSON recovery
  mockStorage.setItem(S.STORAGE_KEYS.appointments, '{corrupted');
  const recovered = S.loadPersistedState(mockStorage, NOW);
  assert.deepEqual(recovered.appointments, []);
});
