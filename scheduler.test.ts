import test from 'node:test';
import assert from 'node:assert/strict';
import './scheduler.js';

const S = (globalThis as unknown as { ClinicScheduler: any }).ClinicScheduler;

// Deterministic reference clock: Friday, Dec 18, 2026 at 10:15 AM local time
const NOW = new Date(2026, 11, 18, 10, 15, 0, 0);
const TODAY = '18-12-26'; // Friday
const YESTERDAY = '17-12-26'; // Thursday (past)
const SATURDAY = '19-12-26'; // Saturday (open)
const SUNDAY = '20-12-26'; // Sunday (closed)
const MONDAY = '21-12-26'; // Monday (open)

function createBaseState() {
  return {
    doctors: S.DEFAULT_DOCTORS.slice(),
    appointments: [],
    nextBookingSeq: 1001
  };
}

test('1. preloads the exact 3 clinic doctors with specialties', () => {
  assert.equal(S.DEFAULT_DOCTORS.length, 3);
  assert.deepEqual(
    S.DEFAULT_DOCTORS.map((d: any) => [d.name, d.specialty]),
    [
      ['Ansh Rao', 'Cardiology'],
      ['Maharghya Samanta', 'Dermatology'],
      ['Debarshi', 'Pediatrics']
    ]
  );
});

test('2. generates 30-minute slots 9:00-12:30 and 2:00-4:30 with blocked 1:00-2:00 lunch break', () => {
  const slots = S.generateDailySlots();
  assert.equal(slots.length, 16);
  const bookable = slots.filter((sl: any) => !sl.isLunch);
  assert.deepEqual(
    bookable.map((sl: any) => sl.code),
    [
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
      '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'
    ]
  );
  assert.equal(bookable[bookable.length - 1].rangeLabel, '4:30 PM – 5:00 PM');
  const lunch = slots.filter((sl: any) => sl.isLunch);
  assert.deepEqual(lunch.map((sl: any) => sl.code), ['13:00', '13:30']);
});

test('3. parses dd-mm-yy dates strictly without timezone shift and rejects invalid dates', () => {
  const parsed = S.parseDDMMYY('18-12-26');
  assert.ok(parsed);
  assert.equal(parsed.day, 18);
  assert.equal(parsed.month, 12);
  assert.equal(parsed.year, 2026);
  assert.equal(parsed.iso, '2026-12-18');
  assert.equal(parsed.dayOfWeek, 5); // Friday
  assert.equal(S.isoToDDMMYY('2026-12-20'), '20-12-26');
  assert.equal(S.ddmmyyToISO('20-12-26'), '2026-12-20');
  assert.equal(S.isSunday('20-12-26'), true);
  assert.equal(S.isSunday('21-12-26'), false);

  const badDates = ['', '   ', '31-02-26', '2026-12-18', '18/12/26', '00-12-26', '-5-12-26', '99-99-99', 'invalid'];
  for (const d of badDates) {
    assert.equal(S.parseDDMMYY(d), null, `Expected null for invalid date "${d}"`);
  }
});

test('4. enforces Indian-only 10-digit mobile numbers (optional +91, starts with 6-9) and normalizes spaces/dashes', () => {
  for (const bad of ['', '   ', '0', '-5', '12.34', 'A', '12345', '@@@', 'X'.repeat(85)]) {
    assert.equal(S.validatePersonName(bad).valid, false);
  }
  // Reject non-Indian (+1, +44, US 415..., starts with 0-5, wrong length, negative, decimal)
  const badPhones = [
    '',
    '0',
    '0000000000',
    '-9876543210',
    '987.654.3210',
    '12345',
    '1234567890',
    '5551234567',
    '+1 415 555 0184',
    '+44 7700 900123',
    '(415) 555-0184',
    'abc9876543',
    '987654321099'
  ];
  for (const bad of badPhones) {
    assert.equal(S.validatePhone(bad).valid, false, `Expected non-Indian/invalid phone rejected: "${bad}"`);
  }

  const p1 = S.validatePhone('  +91 98765-43210  ');
  const p2 = S.validatePhone('98765 43210');
  const p3 = S.validatePhone('9876543210');
  assert.equal(p1.valid, true);
  assert.equal(p2.valid, true);
  assert.equal(p3.valid, true);
  assert.equal(p1.normalized, '9876543210');
  assert.equal(p2.normalized, '9876543210');
  assert.equal(p1.display, '+91 98765 43210');
});

test('5. blocks past dates, past slots today, Sundays, lunch break, doctor clash, and patient cross-doctor clash', () => {
  const state = createBaseState();
  const ansh = state.doctors[0].id;
  const maharghya = state.doctors[1].id;

  // Past date
  assert.equal(
    S.bookAppointment({ patientName: 'Riya Sen', phone: '9876543210', doctorId: ansh, date: YESTERDAY, slot: '11:00' }, state, { now: NOW }).ok,
    false
  );
  // Past time today (10:00 when NOW is 10:15)
  assert.equal(
    S.bookAppointment({ patientName: 'Riya Sen', phone: '9876543210', doctorId: ansh, date: TODAY, slot: '10:00' }, state, { now: NOW }).ok,
    false
  );
  // Sunday
  assert.equal(
    S.bookAppointment({ patientName: 'Riya Sen', phone: '9876543210', doctorId: ansh, date: SUNDAY, slot: '10:00' }, state, { now: NOW }).ok,
    false
  );
  // Lunch break
  assert.equal(
    S.bookAppointment({ patientName: 'Riya Sen', phone: '9876543210', doctorId: ansh, date: SATURDAY, slot: '13:00' }, state, { now: NOW }).ok,
    false
  );

  // Valid booking -> receives APT-1001
  const b1 = S.bookAppointment(
    { patientName: 'Riya Sen', phone: ' 98765-43210 ', doctorId: ansh, date: SATURDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(b1.ok, true);
  assert.equal(b1.appointment.bookingId, 'APT-1001');
  state.appointments = b1.appointments;
  state.nextBookingSeq = b1.nextBookingSeq;

  // Same doctor + date + slot -> rejected
  assert.equal(
    S.bookAppointment({ patientName: 'Aarav Das', phone: '9123456789', doctorId: ansh, date: SATURDAY, slot: '11:00' }, state, { now: NOW }).ok,
    false
  );

  // Same patient (trimmed & dashes ignored!) with DIFFERENT doctor at same date + slot -> rejected
  const clash = S.bookAppointment(
    { patientName: 'Riya Sen', phone: '9876543210', doctorId: maharghya, date: SATURDAY, slot: '11:00' },
    state,
    { now: NOW }
  );
  assert.equal(clash.ok, false);
  assert.match(clash.errors.phone, /clash/i);

  // Patient lookup by Booking ID AND by normalized phone
  const byId = S.findPatientAppointments('apt-1001', state.appointments);
  assert.equal(byId.valid, true);
  assert.equal(byId.matches.length, 1);

  const byPhone = S.findPatientAppointments('987-654-3210', state.appointments);
  assert.equal(byPhone.valid, true);
  assert.equal(byPhone.matches.length, 1);
  assert.equal(byPhone.matches[0].bookingId, 'APT-1001');
});

test('6. cancel frees slot immediately and reschedule enforces all rules', () => {
  const state = createBaseState();
  const ansh = state.doctors[0].id;
  const debarshi = state.doctors[2].id;

  const b1 = S.bookAppointment(
    { patientName: 'Kabir Bose', phone: '9001122334', doctorId: ansh, date: SATURDAY, slot: '09:30' },
    state,
    { now: NOW }
  );
  state.appointments = b1.appointments;
  state.nextBookingSeq = b1.nextBookingSeq;

  const b2 = S.bookAppointment(
    { patientName: 'Kabir Bose', phone: '900-112-2334', doctorId: debarshi, date: MONDAY, slot: '15:00' },
    state,
    { now: NOW }
  );
  state.appointments = b2.appointments;
  state.nextBookingSeq = b2.nextBookingSeq;

  // Reject rescheduling b1 onto MONDAY 15:00 (patient clash with b2)
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: ansh, date: MONDAY, slot: '15:00' }, state, { now: NOW }).ok,
    false
  );
  // Reject Sunday and lunch
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: ansh, date: SUNDAY, slot: '10:00' }, state, { now: NOW }).ok,
    false
  );
  assert.equal(
    S.rescheduleAppointment(b1.appointment.id, { doctorId: ansh, date: MONDAY, slot: '13:30' }, state, { now: NOW }).ok,
    false
  );

  // Valid reschedule frees old slot
  const moved = S.rescheduleAppointment(
    b1.appointment.id,
    { doctorId: ansh, date: MONDAY, slot: '16:00' },
    state,
    { now: NOW }
  );
  assert.equal(moved.ok, true);
  state.appointments = moved.appointments;
  assert.equal(
    S.getSlotBoard(ansh, SATURDAY, state.appointments, NOW).slots.find((s: any) => s.code === '09:30').status,
    'free'
  );
  assert.equal(
    S.getSlotBoard(ansh, MONDAY, state.appointments, NOW).slots.find((s: any) => s.code === '16:00').status,
    'booked'
  );

  // Cancel frees MONDAY 16:00 immediately
  const cancelled = S.cancelAppointment(b1.appointment.id, state);
  assert.equal(cancelled.ok, true);
  state.appointments = cancelled.appointments;
  assert.equal(
    S.getSlotBoard(ansh, MONDAY, state.appointments, NOW).slots.find((s: any) => s.code === '16:00').status,
    'free'
  );
});

test('7. summary counts today vs upcoming and storage persists cleanly without re-seeding', () => {
  const appointments = [
    { id: 'APT-1001', bookingId: 'APT-1001', patientName: 'P1', phone: '9876500001', normalizedPhone: '9876500001', doctorId: 'doc-ansh-rao', date: TODAY, slot: '09:00' },
    { id: 'APT-1002', bookingId: 'APT-1002', patientName: 'P2', phone: '9876500002', normalizedPhone: '9876500002', doctorId: 'doc-ansh-rao', date: TODAY, slot: '14:00' },
    { id: 'APT-1003', bookingId: 'APT-1003', patientName: 'P3', phone: '9876500003', normalizedPhone: '9876500003', doctorId: 'doc-debarshi', date: SATURDAY, slot: '10:00' }
  ];
  const summary = S.getSummaryMetrics(appointments, NOW);
  assert.equal(summary.todayTotal, 2);
  assert.equal(summary.upcomingTotal, 2);

  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, v); }
  };

  // Fresh load seeds valid Indian demo appointments across all 3 doctors
  const fresh = S.loadPersistedState(mockStorage, NOW);
  assert.equal(fresh.doctors.length, 3);
  assert.ok(fresh.appointments.length >= 4);
  for (const appt of fresh.appointments) {
    assert.match(appt.normalizedPhone, /^[6-9]\d{9}$/);
    assert.match(appt.phone, /^\+91 [6-9]\d{4} \d{5}$/);
  }

  // Clearing all appointments persists [] without re-seeding
  S.savePersistedState(mockStorage, {
    appointments: [],
    nextBookingSeq: 1006,
    theme: 'dark'
  });
  const reloadedEmpty = S.loadPersistedState(mockStorage, NOW);
  assert.equal(reloadedEmpty.appointments.length, 0);
  assert.equal(reloadedEmpty.nextBookingSeq, 1006);
  assert.equal(reloadedEmpty.theme, 'dark');
});
