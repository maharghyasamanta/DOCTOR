(function (root) {
  'use strict';

  var STORAGE_KEYS = {
    appointments: 'meridian_clinic_v1_appointments',
    doctors: 'meridian_clinic_v1_doctors',
    theme: 'meridian_clinic_v1_theme',
    seeded: 'meridian_clinic_v1_seeded'
  };

  var SCHEDULE_CONFIG = {
    startHour: 9,
    endHour: 17,
    lunchStartHour: 13,
    lunchEndHour: 14,
    slotMinutes: 30,
    minYear: 2000,
    maxYear: 2100
  };

  var DEFAULT_DOCTORS = [
    {
      id: 'doc-maya-lin',
      name: 'Dr. Maya Lin',
      specialty: 'General Medicine'
    },
    {
      id: 'doc-arjun-patel',
      name: 'Dr. Arjun Patel',
      specialty: 'Cardiology'
    },
    {
      id: 'doc-elena-vance',
      name: 'Dr. Elena Vance',
      specialty: 'Dermatology'
    },
    {
      id: 'doc-samuel-okafor',
      name: 'Dr. Samuel Okafor',
      specialty: 'Pediatrics'
    }
  ];

  function pad2(num) {
    return num < 10 ? '0' + String(num) : String(num);
  }

  function minutesToSlotCode(totalMinutes) {
    var hours = Math.floor(totalMinutes / 60);
    var mins = totalMinutes % 60;
    return pad2(hours) + ':' + pad2(mins);
  }

  function slotCodeToMinutes(slotCode) {
    if (typeof slotCode !== 'string') {
      return null;
    }
    var match = /^(\d{2}):(\d{2})$/.exec(slotCode.trim());
    if (!match) {
      return null;
    }
    var hours = Number(match[1]);
    var mins = Number(match[2]);
    if (!Number.isInteger(hours) || !Number.isInteger(mins)) {
      return null;
    }
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) {
      return null;
    }
    return hours * 60 + mins;
  }

  function formatMinutes12Hour(totalMinutes) {
    var hours24 = Math.floor(totalMinutes / 60);
    var mins = totalMinutes % 60;
    var period = hours24 >= 12 ? 'PM' : 'AM';
    var hours12 = hours24 % 12;
    if (hours12 === 0) {
      hours12 = 12;
    }
    return String(hours12) + ':' + pad2(mins) + ' ' + period;
  }

  function formatSlotLabel(slotCode) {
    var startMin = slotCodeToMinutes(slotCode);
    if (startMin === null) {
      return '';
    }
    var endMin = startMin + SCHEDULE_CONFIG.slotMinutes;
    return formatMinutes12Hour(startMin) + ' – ' + formatMinutes12Hour(endMin);
  }

  function formatSlotStart(slotCode) {
    var startMin = slotCodeToMinutes(slotCode);
    if (startMin === null) {
      return '';
    }
    return formatMinutes12Hour(startMin);
  }

  function generateDailySlots() {
    var slots = [];
    var startMin = SCHEDULE_CONFIG.startHour * 60;
    var endMin = SCHEDULE_CONFIG.endHour * 60;
    var lunchStartMin = SCHEDULE_CONFIG.lunchStartHour * 60;
    var lunchEndMin = SCHEDULE_CONFIG.lunchEndHour * 60;
    var step = SCHEDULE_CONFIG.slotMinutes;

    for (var m = startMin; m < endMin; m += step) {
      var code = minutesToSlotCode(m);
      var isLunch = m >= lunchStartMin && m < lunchEndMin;
      slots.push({
        code: code,
        startMinutes: m,
        endMinutes: m + step,
        startLabel: formatMinutes12Hour(m),
        endLabel: formatMinutes12Hour(m + step),
        rangeLabel: formatMinutes12Hour(m) + ' – ' + formatMinutes12Hour(m + step),
        isLunch: isLunch,
        period: m < lunchStartMin ? 'morning' : (isLunch ? 'lunch' : 'afternoon')
      });
    }
    return slots;
  }

  var ALL_SLOTS = generateDailySlots();
  var BOOKABLE_SLOTS = ALL_SLOTS.filter(function (slot) {
    return !slot.isLunch;
  });
  var SLOT_MAP = {};
  ALL_SLOTS.forEach(function (slot) {
    SLOT_MAP[slot.code] = slot;
  });

  function formatDateISO(dateObj) {
    return (
      String(dateObj.getFullYear()) +
      '-' +
      pad2(dateObj.getMonth() + 1) +
      '-' +
      pad2(dateObj.getDate())
    );
  }

  function parseISODate(dateStr) {
    if (typeof dateStr !== 'string') {
      return null;
    }
    var trimmed = dateStr.trim();
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) {
      return null;
    }
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      year < SCHEDULE_CONFIG.minYear ||
      year > SCHEDULE_CONFIG.maxYear ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31
    ) {
      return null;
    }

    var localDate = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
      localDate.getFullYear() !== year ||
      localDate.getMonth() !== month - 1 ||
      localDate.getDate() !== day
    ) {
      return null;
    }
    return localDate;
  }

  function isSunday(dateStr) {
    var parsed = parseISODate(dateStr);
    if (!parsed) {
      return false;
    }
    return parsed.getDay() === 0;
  }

  function addDaysISO(dateStr, deltaDays) {
    var parsed = parseISODate(dateStr);
    if (!parsed || !Number.isInteger(deltaDays)) {
      return null;
    }
    var shifted = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate() + deltaDays,
      0,
      0,
      0,
      0
    );
    if (
      shifted.getFullYear() < SCHEDULE_CONFIG.minYear ||
      shifted.getFullYear() > SCHEDULE_CONFIG.maxYear
    ) {
      return null;
    }
    return formatDateISO(shifted);
  }

  function getNextOpenDateISO(fromDateStr) {
    var parsed = parseISODate(fromDateStr);
    if (!parsed) {
      return null;
    }
    if (parsed.getDay() === 0) {
      return addDaysISO(fromDateStr, 1);
    }
    return formatDateISO(parsed);
  }

  function getSlotStartTimestamp(dateStr, slotCode) {
    var parsed = parseISODate(dateStr);
    var mins = slotCodeToMinutes(slotCode);
    if (!parsed || mins === null) {
      return null;
    }
    var hours = Math.floor(mins / 60);
    var minutes = mins % 60;
    return new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
      hours,
      minutes,
      0,
      0
    ).getTime();
  }

  function isDateInPast(dateStr, now) {
    var ref = now instanceof Date ? now : new Date();
    var parsed = parseISODate(dateStr);
    if (!parsed) {
      return false;
    }
    var todayStart = new Date(
      ref.getFullYear(),
      ref.getMonth(),
      ref.getDate(),
      0,
      0,
      0,
      0
    );
    return parsed.getTime() < todayStart.getTime();
  }

  function isSlotInPast(dateStr, slotCode, now) {
    var ref = now instanceof Date ? now : new Date();
    var slotTs = getSlotStartTimestamp(dateStr, slotCode);
    if (slotTs === null) {
      return false;
    }
    return slotTs <= ref.getTime();
  }

  function formatReadableDate(dateStr) {
    var parsed = parseISODate(dateStr);
    if (!parsed) {
      return dateStr || '';
    }
    var weekdays = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday'
    ];
    var months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ];
    return (
      weekdays[parsed.getDay()] +
      ', ' +
      months[parsed.getMonth()] +
      ' ' +
      String(parsed.getDate()) +
      ', ' +
      String(parsed.getFullYear())
    );
  }

  function normalizeWhitespace(value) {
    if (typeof value !== 'string') {
      return '';
    }
    return value.trim().replace(/\s+/g, ' ');
  }

  function validatePersonName(rawName, fieldLabel) {
    var label = fieldLabel || 'Patient name';
    var cleaned = normalizeWhitespace(rawName);
    if (!cleaned) {
      return { valid: false, value: '', error: label + ' is required.' };
    }
    if (cleaned.length < 2) {
      return {
        valid: false,
        value: cleaned,
        error: label + ' must be at least 2 characters.'
      };
    }
    if (cleaned.length > 80) {
      return {
        valid: false,
        value: cleaned,
        error: label + ' must be 80 characters or fewer.'
      };
    }
    if (!/^[A-Za-z][A-Za-z .'-]*$/.test(cleaned)) {
      return {
        valid: false,
        value: cleaned,
        error:
          label +
          ' should contain letters only (spaces, hyphens, periods, and apostrophes allowed).'
      };
    }
    var letterCount = (cleaned.match(/[A-Za-z]/g) || []).length;
    if (letterCount < 2) {
      return {
        valid: false,
        value: cleaned,
        error: label + ' must contain at least 2 letters.'
      };
    }
    return { valid: true, value: cleaned, error: '' };
  }

  function validateSpecialty(rawSpecialty) {
    var cleaned = normalizeWhitespace(rawSpecialty);
    if (!cleaned) {
      return { valid: false, value: '', error: 'Specialty is required.' };
    }
    if (cleaned.length < 2 || cleaned.length > 60) {
      return {
        valid: false,
        value: cleaned,
        error: 'Specialty must be between 2 and 60 characters.'
      };
    }
    if (!/^[A-Za-z][A-Za-z &\/'-]*$/.test(cleaned)) {
      return {
        valid: false,
        value: cleaned,
        error: 'Specialty must contain valid letters and standard separators only.'
      };
    }
    return { valid: true, value: cleaned, error: '' };
  }

  function normalizePhone(rawPhone) {
    if (typeof rawPhone !== 'string') {
      return '';
    }
    return rawPhone.replace(/\D/g, '');
  }

  function validatePhone(rawPhone) {
    var trimmed = typeof rawPhone === 'string' ? rawPhone.trim() : '';
    if (!trimmed) {
      return {
        valid: false,
        display: '',
        normalized: '',
        error: 'Phone number is required.'
      };
    }
    if (trimmed.length > 25) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error: 'Phone number is too long (maximum 15 digits).'
      };
    }
    if (/^-/.test(trimmed)) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error: 'Phone number cannot be negative.'
      };
    }
    if (/[.]/.test(trimmed)) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error: 'Phone number cannot contain decimals.'
      };
    }
    if (!/^\+?[0-9\s()-]+$/.test(trimmed)) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error:
          'Phone number may only contain digits, spaces, hyphens, parentheses, and an optional leading +.'
      };
    }

    var digits = normalizePhone(trimmed);
    if (digits.length < 7 || digits.length > 15) {
      return {
        valid: false,
        display: trimmed,
        normalized: digits,
        error: 'Phone number must contain between 7 and 15 digits.'
      };
    }
    if (/^0+$/.test(digits)) {
      return {
        valid: false,
        display: trimmed,
        normalized: digits,
        error: 'Phone number cannot be all zeros.'
      };
    }

    return {
      valid: true,
      display: formatPhoneDisplay(trimmed, digits),
      normalized: digits,
      error: ''
    };
  }

  function formatPhoneDisplay(rawInput, digits) {
    if (rawInput.charAt(0) === '+') {
      return rawInput.replace(/\s+/g, ' ').trim();
    }
    if (digits.length === 10) {
      return (
        '(' +
        digits.slice(0, 3) +
        ') ' +
        digits.slice(3, 6) +
        '-' +
        digits.slice(6)
      );
    }
    return rawInput.replace(/\s+/g, ' ').trim();
  }

  function findDoctorById(doctors, doctorId) {
    if (!Array.isArray(doctors)) {
      return null;
    }
    for (var i = 0; i < doctors.length; i += 1) {
      if (doctors[i].id === doctorId) {
        return doctors[i];
      }
    }
    return null;
  }

  function validateBookingRequest(request, state, options) {
    var opts = options || {};
    var now = opts.now instanceof Date ? opts.now : new Date();
    var excludeId = opts.excludeAppointmentId || null;
    var doctors = Array.isArray(state && state.doctors) ? state.doctors : [];
    var appointments = Array.isArray(state && state.appointments)
      ? state.appointments
      : [];

    var errors = {};

    var nameCheck = validatePersonName(request.patientName, 'Patient name');
    if (!nameCheck.valid) {
      errors.patientName = nameCheck.error;
    }

    var phoneCheck = validatePhone(request.phone);
    if (!phoneCheck.valid) {
      errors.phone = phoneCheck.error;
    }

    var doctor = findDoctorById(doctors, request.doctorId);
    if (!doctor) {
      errors.doctorId = 'Please select a valid doctor.';
    }

    var dateStr = typeof request.date === 'string' ? request.date.trim() : '';
    var parsedDate = parseISODate(dateStr);
    if (!parsedDate) {
      errors.date = 'Please choose a valid appointment date (YYYY-MM-DD).';
    } else if (isDateInPast(dateStr, now)) {
      errors.date = 'Appointments cannot be booked on past dates.';
    } else if (isSunday(dateStr)) {
      errors.date =
        'The clinic is closed on Sundays. Please choose Monday through Saturday.';
    }

    var slotCode = typeof request.slot === 'string' ? request.slot.trim() : '';
    var slotInfo = SLOT_MAP[slotCode] || null;
    if (!slotCode) {
      errors.slot = 'Please select a 30-minute time slot.';
    } else if (!slotInfo) {
      errors.slot =
        'Selected time slot is invalid. Clinic hours are 9:00 AM to 5:00 PM in 30-minute intervals.';
    } else if (slotInfo.isLunch) {
      errors.slot =
        '1:00 PM – 2:00 PM is the clinic lunch break and cannot be booked.';
    } else if (parsedDate && !errors.date && isSlotInPast(dateStr, slotCode, now)) {
      errors.slot =
        'This time slot has already passed. Please select an upcoming slot.';
    }

    if (
      !errors.doctorId &&
      !errors.date &&
      !errors.slot &&
      !errors.phone
    ) {
      for (var i = 0; i < appointments.length; i += 1) {
        var existing = appointments[i];
        if (excludeId && existing.id === excludeId) {
          continue;
        }
        if (existing.date !== dateStr || existing.slot !== slotCode) {
          continue;
        }
        if (existing.doctorId === doctor.id) {
          errors.slot =
            slotInfo.startLabel +
            ' on ' +
            formatReadableDate(dateStr) +
            ' is already booked for ' +
            doctor.name +
            '.';
          break;
        }
      }

      if (!errors.slot) {
        for (var j = 0; j < appointments.length; j += 1) {
          var appt = appointments[j];
          if (excludeId && appt.id === excludeId) {
            continue;
          }
          if (
            appt.normalizedPhone === phoneCheck.normalized &&
            appt.date === dateStr &&
            appt.slot === slotCode
          ) {
            var conflictDoc = findDoctorById(doctors, appt.doctorId);
            var conflictDocName = conflictDoc ? conflictDoc.name : 'another doctor';
            errors.phone =
              'This patient already has an appointment at ' +
              slotInfo.startLabel +
              ' on ' +
              formatReadableDate(dateStr) +
              ' with ' +
              conflictDocName +
              '. A patient cannot hold two appointments at the same date and time.';
            break;
          }
        }
      }
    }

    var errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      return {
        valid: false,
        errors: errors,
        firstError: errors[errorKeys[0]]
      };
    }

    return {
      valid: true,
      errors: {},
      firstError: '',
      sanitized: {
        patientName: nameCheck.value,
        phone: phoneCheck.display,
        normalizedPhone: phoneCheck.normalized,
        doctorId: doctor.id,
        date: dateStr,
        slot: slotCode
      }
    };
  }

  function createAppointmentId(now) {
    var ts = (now instanceof Date ? now : new Date()).getTime();
    var rand = Math.floor(Math.random() * 100000);
    return 'apt-' + String(ts) + '-' + String(rand);
  }

  function bookAppointment(request, state, options) {
    var opts = options || {};
    var now = opts.now instanceof Date ? opts.now : new Date();
    var validation = validateBookingRequest(request, state, { now: now });
    if (!validation.valid) {
      return {
        ok: false,
        errors: validation.errors,
        error: validation.firstError,
        appointments: state.appointments
      };
    }

    var newAppt = {
      id: createAppointmentId(now),
      patientName: validation.sanitized.patientName,
      phone: validation.sanitized.phone,
      normalizedPhone: validation.sanitized.normalizedPhone,
      doctorId: validation.sanitized.doctorId,
      date: validation.sanitized.date,
      slot: validation.sanitized.slot,
      createdAt: now.toISOString()
    };

    var updated = state.appointments.concat([newAppt]);
    return {
      ok: true,
      appointment: newAppt,
      appointments: sortAppointments(updated),
      errors: {},
      error: ''
    };
  }

  function cancelAppointment(appointmentId, state) {
    var appointments = Array.isArray(state && state.appointments)
      ? state.appointments
      : [];
    var removed = null;
    var remaining = [];

    for (var i = 0; i < appointments.length; i += 1) {
      if (appointments[i].id === appointmentId) {
        removed = appointments[i];
      } else {
        remaining.push(appointments[i]);
      }
    }

    if (!removed) {
      return {
        ok: false,
        error: 'Appointment could not be found.',
        appointments: appointments,
        removed: null
      };
    }

    return {
      ok: true,
      error: '',
      appointments: remaining,
      removed: removed
    };
  }

  function rescheduleAppointment(appointmentId, changes, state, options) {
    var opts = options || {};
    var now = opts.now instanceof Date ? opts.now : new Date();
    var appointments = Array.isArray(state && state.appointments)
      ? state.appointments
      : [];

    var target = null;
    for (var i = 0; i < appointments.length; i += 1) {
      if (appointments[i].id === appointmentId) {
        target = appointments[i];
        break;
      }
    }

    if (!target) {
      return {
        ok: false,
        error: 'Appointment to reschedule was not found.',
        errors: { general: 'Appointment to reschedule was not found.' },
        appointments: appointments
      };
    }

    var nextDoctorId = changes.doctorId || target.doctorId;
    var nextDate = typeof changes.date === 'string' ? changes.date.trim() : target.date;
    var nextSlot = typeof changes.slot === 'string' ? changes.slot.trim() : target.slot;

    if (
      nextDoctorId === target.doctorId &&
      nextDate === target.date &&
      nextSlot === target.slot
    ) {
      return {
        ok: false,
        error: 'Please choose a different doctor, date, or time slot to reschedule.',
        errors: {
          slot: 'Please choose a different doctor, date, or time slot to reschedule.'
        },
        appointments: appointments
      };
    }

    var validation = validateBookingRequest(
      {
        patientName: target.patientName,
        phone: target.phone,
        doctorId: nextDoctorId,
        date: nextDate,
        slot: nextSlot
      },
      state,
      {
        now: now,
        excludeAppointmentId: target.id
      }
    );

    if (!validation.valid) {
      return {
        ok: false,
        error: validation.firstError,
        errors: validation.errors,
        appointments: appointments
      };
    }

    var updatedAppt = {
      id: target.id,
      patientName: target.patientName,
      phone: target.phone,
      normalizedPhone: target.normalizedPhone,
      doctorId: validation.sanitized.doctorId,
      date: validation.sanitized.date,
      slot: validation.sanitized.slot,
      createdAt: target.createdAt,
      rescheduledAt: now.toISOString()
    };

    var updatedList = appointments.map(function (item) {
      return item.id === target.id ? updatedAppt : item;
    });

    return {
      ok: true,
      appointment: updatedAppt,
      appointments: sortAppointments(updatedList),
      errors: {},
      error: ''
    };
  }

  function addDoctor(rawDoctor, doctors) {
    var list = Array.isArray(doctors) ? doctors : [];
    var nameCheck = validatePersonName(rawDoctor && rawDoctor.name, 'Doctor name');
    var specialtyCheck = validateSpecialty(rawDoctor && rawDoctor.specialty);
    var errors = {};

    if (!nameCheck.valid) {
      errors.name = nameCheck.error;
    }
    if (!specialtyCheck.valid) {
      errors.specialty = specialtyCheck.error;
    }

    var displayName = nameCheck.value;
    if (nameCheck.valid && !/^Dr\.?\s/i.test(displayName)) {
      displayName = 'Dr. ' + displayName;
    }

    if (nameCheck.valid) {
      var lowerName = displayName.toLowerCase();
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].name.toLowerCase() === lowerName) {
          errors.name = 'A doctor with this name already exists in the roster.';
          break;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      var firstKey = Object.keys(errors)[0];
      return {
        ok: false,
        errors: errors,
        error: errors[firstKey],
        doctors: list
      };
    }

    var slug = displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    var newDoc = {
      id: 'doc-' + slug + '-' + String(Date.now()).slice(-4),
      name: displayName,
      specialty: specialtyCheck.value
    };

    return {
      ok: true,
      doctor: newDoc,
      doctors: list.concat([newDoc]),
      errors: {},
      error: ''
    };
  }

  function sortAppointments(appointments) {
    return appointments.slice().sort(function (a, b) {
      if (a.date !== b.date) {
        return a.date < b.date ? -1 : 1;
      }
      if (a.slot !== b.slot) {
        return a.slot < b.slot ? -1 : 1;
      }
      return a.patientName.localeCompare(b.patientName);
    });
  }

  function getSlotBoard(doctorId, dateStr, appointments, now, options) {
    var ref = now instanceof Date ? now : new Date();
    var opts = options || {};
    var excludeId = opts.excludeAppointmentId || null;
    var parsed = parseISODate(dateStr);
    var closedSunday = Boolean(parsed && isSunday(dateStr));
    var pastDate = Boolean(parsed && isDateInPast(dateStr, ref));
    var list = Array.isArray(appointments) ? appointments : [];

    var bookedBySlot = {};
    for (var i = 0; i < list.length; i += 1) {
      var appt = list[i];
      if (excludeId && appt.id === excludeId) {
        continue;
      }
      if (appt.doctorId === doctorId && appt.date === dateStr) {
        bookedBySlot[appt.slot] = appt;
      }
    }

    var freeCount = 0;
    var bookedCount = 0;
    var pastCount = 0;

    var entries = ALL_SLOTS.map(function (slot) {
      var booking = bookedBySlot[slot.code] || null;
      var status = 'free';

      if (slot.isLunch) {
        status = 'lunch';
      } else if (closedSunday) {
        status = 'closed';
      } else if (booking) {
        status = 'booked';
        bookedCount += 1;
      } else if (pastDate || isSlotInPast(dateStr, slot.code, ref)) {
        status = 'past';
        pastCount += 1;
      } else {
        status = 'free';
        freeCount += 1;
      }

      return {
        code: slot.code,
        startLabel: slot.startLabel,
        endLabel: slot.endLabel,
        rangeLabel: slot.rangeLabel,
        period: slot.period,
        isLunch: slot.isLunch,
        status: status,
        bookable: status === 'free',
        appointment: booking
      };
    });

    return {
      date: dateStr,
      validDate: Boolean(parsed),
      isSunday: closedSunday,
      isPastDate: pastDate,
      freeCount: freeCount,
      bookedCount: bookedCount,
      pastCount: pastCount,
      totalBookableCapacity: BOOKABLE_SLOTS.length,
      slots: entries
    };
  }

  function getAppointmentStatus(appointment, now) {
    var ref = now instanceof Date ? now : new Date();
    var todayISO = formatDateISO(ref);
    var slotTs = getSlotStartTimestamp(appointment.date, appointment.slot);
    var isPast = slotTs !== null && slotTs <= ref.getTime();
    if (isPast) {
      return appointment.date === todayISO ? 'completed-today' : 'past';
    }
    if (appointment.date === todayISO) {
      return 'today-upcoming';
    }
    return 'upcoming';
  }

  function getSummaryMetrics(appointments, now) {
    var ref = now instanceof Date ? now : new Date();
    var todayISO = formatDateISO(ref);
    var list = Array.isArray(appointments) ? appointments : [];
    var todayTotal = 0;
    var upcomingTotal = 0;
    var pastTotal = 0;

    for (var i = 0; i < list.length; i += 1) {
      var appt = list[i];
      if (appt.date === todayISO) {
        todayTotal += 1;
      }
      var slotTs = getSlotStartTimestamp(appt.date, appt.slot);
      if (slotTs !== null && slotTs > ref.getTime()) {
        upcomingTotal += 1;
      } else {
        pastTotal += 1;
      }
    }

    return {
      todayISO: todayISO,
      todayTotal: todayTotal,
      upcomingTotal: upcomingTotal,
      pastTotal: pastTotal,
      allTotal: list.length
    };
  }

  function buildSeedAppointments(doctors, now) {
    var ref = now instanceof Date ? now : new Date();
    var todayISO = formatDateISO(ref);
    var list = Array.isArray(doctors) && doctors.length >= 3 ? doctors : DEFAULT_DOCTORS;
    var seeded = [];

    var todayAvailable = [];
    if (!isSunday(todayISO)) {
      BOOKABLE_SLOTS.forEach(function (slot) {
        if (!isSlotInPast(todayISO, slot.code, ref)) {
          todayAvailable.push(slot.code);
        }
      });
    }

    var nextDayISO = addDaysISO(todayISO, 1);
    if (nextDayISO && isSunday(nextDayISO)) {
      nextDayISO = addDaysISO(nextDayISO, 1);
    }

    if (todayAvailable.length >= 2) {
      seeded.push({
        id: 'seed-1',
        patientName: 'Claire Bennett',
        phone: '(415) 555-0142',
        normalizedPhone: '4155550142',
        doctorId: list[0].id,
        date: todayISO,
        slot: todayAvailable[0],
        createdAt: ref.toISOString()
      });
      seeded.push({
        id: 'seed-2',
        patientName: 'Marcus Reid',
        phone: '(415) 555-0198',
        normalizedPhone: '4155550198',
        doctorId: list[1].id,
        date: todayISO,
        slot: todayAvailable[1],
        createdAt: ref.toISOString()
      });
    } else if (todayAvailable.length === 1) {
      seeded.push({
        id: 'seed-1',
        patientName: 'Claire Bennett',
        phone: '(415) 555-0142',
        normalizedPhone: '4155550142',
        doctorId: list[0].id,
        date: todayISO,
        slot: todayAvailable[0],
        createdAt: ref.toISOString()
      });
    }

    if (nextDayISO) {
      seeded.push({
        id: 'seed-3',
        patientName: 'Nadia Al-Mansoor',
        phone: '(415) 555-0174',
        normalizedPhone: '4155550174',
        doctorId: list[0].id,
        date: nextDayISO,
        slot: '10:00',
        createdAt: ref.toISOString()
      });
      seeded.push({
        id: 'seed-4',
        patientName: 'David Park',
        phone: '(415) 555-0163',
        normalizedPhone: '4155550163',
        doctorId: list[2].id,
        date: nextDayISO,
        slot: '14:30',
        createdAt: ref.toISOString()
      });
    }

    return sortAppointments(seeded);
  }

  function safeStorageGet(storage, key) {
    try {
      if (!storage || typeof storage.getItem !== 'function') {
        return null;
      }
      return storage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function safeStorageSet(storage, key, value) {
    try {
      if (!storage || typeof storage.setItem !== 'function') {
        return false;
      }
      storage.setItem(key, value);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function sanitizeStoredDoctors(raw) {
    if (!Array.isArray(raw) || raw.length < 3) {
      return DEFAULT_DOCTORS.slice();
    }
    var valid = [];
    for (var i = 0; i < raw.length; i += 1) {
      var item = raw[i];
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.specialty === 'string' &&
        item.id.trim() &&
        item.name.trim() &&
        item.specialty.trim()
      ) {
        valid.push({
          id: item.id.trim(),
          name: item.name.trim(),
          specialty: item.specialty.trim()
        });
      }
    }
    return valid.length >= 3 ? valid : DEFAULT_DOCTORS.slice();
  }

  function sanitizeStoredAppointments(raw, doctors) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var valid = [];
    for (var i = 0; i < raw.length; i += 1) {
      var item = raw[i];
      if (!item || typeof item !== 'object') {
        continue;
      }
      var hasDoc = Boolean(findDoctorById(doctors, item.doctorId));
      var parsedDate = parseISODate(item.date);
      var slotInfo = SLOT_MAP[item.slot];
      var digits = normalizePhone(item.normalizedPhone || item.phone || '');
      if (
        typeof item.id === 'string' &&
        typeof item.patientName === 'string' &&
        item.patientName.trim() &&
        digits.length >= 7 &&
        hasDoc &&
        parsedDate &&
        slotInfo &&
        !slotInfo.isLunch
      ) {
        valid.push({
          id: item.id,
          patientName: normalizeWhitespace(item.patientName),
          phone: item.phone || digits,
          normalizedPhone: digits,
          doctorId: item.doctorId,
          date: item.date,
          slot: item.slot,
          createdAt: item.createdAt || new Date().toISOString(),
          rescheduledAt: item.rescheduledAt || undefined
        });
      }
    }
    return sortAppointments(valid);
  }

  function loadPersistedState(storage, now) {
    var ref = now instanceof Date ? now : new Date();
    var doctors = DEFAULT_DOCTORS.slice();
    var rawDoctors = safeStorageGet(storage, STORAGE_KEYS.doctors);
    if (rawDoctors) {
      try {
        doctors = sanitizeStoredDoctors(JSON.parse(rawDoctors));
      } catch (_err) {
        doctors = DEFAULT_DOCTORS.slice();
      }
    }

    var appointments = [];
    var rawAppointments = safeStorageGet(storage, STORAGE_KEYS.appointments);
    var alreadySeeded = safeStorageGet(storage, STORAGE_KEYS.seeded);

    if (rawAppointments !== null) {
      try {
        appointments = sanitizeStoredAppointments(
          JSON.parse(rawAppointments),
          doctors
        );
      } catch (_err) {
        appointments = [];
      }
    } else if (!alreadySeeded) {
      appointments = buildSeedAppointments(doctors, ref);
      safeStorageSet(storage, STORAGE_KEYS.doctors, JSON.stringify(doctors));
      safeStorageSet(
        storage,
        STORAGE_KEYS.appointments,
        JSON.stringify(appointments)
      );
      safeStorageSet(storage, STORAGE_KEYS.seeded, '1');
    }

    var savedTheme = safeStorageGet(storage, STORAGE_KEYS.theme);
    var theme = savedTheme === 'dark' ? 'dark' : 'light';

    return {
      doctors: doctors,
      appointments: appointments,
      theme: theme
    };
  }

  function savePersistedState(storage, state) {
    var okDocs = safeStorageSet(
      storage,
      STORAGE_KEYS.doctors,
      JSON.stringify(state.doctors)
    );
    var okAppts = safeStorageSet(
      storage,
      STORAGE_KEYS.appointments,
      JSON.stringify(state.appointments)
    );
    safeStorageSet(storage, STORAGE_KEYS.seeded, '1');
    if (state.theme) {
      safeStorageSet(storage, STORAGE_KEYS.theme, state.theme);
    }
    return okDocs && okAppts;
  }

  function getDefaultOpenDate(now) {
    var ref = now instanceof Date ? now : new Date();
    var todayISO = formatDateISO(ref);
    if (!isSunday(todayISO)) {
      var hasOpenSlotToday = BOOKABLE_SLOTS.some(function (slot) {
        return !isSlotInPast(todayISO, slot.code, ref);
      });
      if (hasOpenSlotToday) {
        return todayISO;
      }
    }
    var tomorrow = addDaysISO(todayISO, 1);
    return getNextOpenDateISO(tomorrow);
  }

  var api = {
    STORAGE_KEYS: STORAGE_KEYS,
    SCHEDULE_CONFIG: SCHEDULE_CONFIG,
    DEFAULT_DOCTORS: DEFAULT_DOCTORS,
    ALL_SLOTS: ALL_SLOTS,
    BOOKABLE_SLOTS: BOOKABLE_SLOTS,
    generateDailySlots: generateDailySlots,
    formatMinutes12Hour: formatMinutes12Hour,
    formatSlotLabel: formatSlotLabel,
    formatSlotStart: formatSlotStart,
    formatDateISO: formatDateISO,
    formatReadableDate: formatReadableDate,
    parseISODate: parseISODate,
    isSunday: isSunday,
    addDaysISO: addDaysISO,
    getNextOpenDateISO: getNextOpenDateISO,
    getDefaultOpenDate: getDefaultOpenDate,
    getSlotStartTimestamp: getSlotStartTimestamp,
    isDateInPast: isDateInPast,
    isSlotInPast: isSlotInPast,
    validatePersonName: validatePersonName,
    validateSpecialty: validateSpecialty,
    normalizePhone: normalizePhone,
    validatePhone: validatePhone,
    findDoctorById: findDoctorById,
    validateBookingRequest: validateBookingRequest,
    bookAppointment: bookAppointment,
    cancelAppointment: cancelAppointment,
    rescheduleAppointment: rescheduleAppointment,
    addDoctor: addDoctor,
    sortAppointments: sortAppointments,
    getSlotBoard: getSlotBoard,
    getAppointmentStatus: getAppointmentStatus,
    getSummaryMetrics: getSummaryMetrics,
    buildSeedAppointments: buildSeedAppointments,
    loadPersistedState: loadPersistedState,
    savePersistedState: savePersistedState
  };

  root.ClinicScheduler = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
