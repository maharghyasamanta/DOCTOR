(function (root) {
  'use strict';

  var STORAGE_KEYS = {
    appointments: 'meridian_clinic_v3_appointments',
    nextBookingSeq: 'meridian_clinic_v3_next_seq',
    seeded: 'meridian_clinic_v3_seeded',
    theme: 'meridian_clinic_v3_theme'
  };

  var SCHEDULE_CONFIG = {
    startHour: 9,
    endHour: 17,
    lunchStartHour: 13,
    lunchEndHour: 14,
    slotMinutes: 30,
    centuryBase: 2000
  };

  var DEFAULT_DOCTORS = [
    {
      id: 'doc-ansh-rao',
      name: 'Ansh Rao',
      specialty: 'Cardiology'
    },
    {
      id: 'doc-maharghya-samanta',
      name: 'Maharghya Samanta',
      specialty: 'Dermatology'
    },
    {
      id: 'doc-debarshi',
      name: 'Debarshi',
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

  // Strict timezone-safe dd-mm-yy date builders (never uses Date.parse or UTC string parsing)
  function formatDateDDMMYY(dateObj) {
    var day = pad2(dateObj.getDate());
    var month = pad2(dateObj.getMonth() + 1);
    var yy = pad2(dateObj.getFullYear() % 100);
    return day + '-' + month + '-' + yy;
  }

  function parseDDMMYY(dateStr) {
    if (typeof dateStr !== 'string') {
      return null;
    }
    var trimmed = dateStr.trim();
    var match = /^(\d{2})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) {
      return null;
    }
    var day = Number(match[1]);
    var month = Number(match[2]);
    var yy = Number(match[3]);
    var year = SCHEDULE_CONFIG.centuryBase + yy;

    if (
      !Number.isInteger(day) ||
      !Number.isInteger(month) ||
      !Number.isInteger(yy) ||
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

    return {
      day: day,
      month: month,
      year: year,
      ddmmyy: pad2(day) + '-' + pad2(month) + '-' + pad2(yy),
      iso: String(year) + '-' + pad2(month) + '-' + pad2(day),
      sortKey: year * 10000 + month * 100 + day,
      dayOfWeek: localDate.getDay(),
      localDate: localDate
    };
  }

  function isoToDDMMYY(isoStr) {
    if (typeof isoStr !== 'string') {
      return null;
    }
    var trimmed = isoStr.trim();
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) {
      return null;
    }
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (year < 2000 || year > 2099) {
      return null;
    }
    var ddmmyy = pad2(day) + '-' + pad2(month) + '-' + pad2(year % 100);
    var verified = parseDDMMYY(ddmmyy);
    return verified ? verified.ddmmyy : null;
  }

  function ddmmyyToISO(ddmmyyStr) {
    var parsed = parseDDMMYY(ddmmyyStr);
    return parsed ? parsed.iso : '';
  }

  function isSunday(ddmmyyStr) {
    var parsed = parseDDMMYY(ddmmyyStr);
    if (!parsed) {
      return false;
    }
    return parsed.dayOfWeek === 0;
  }

  function addDaysDDMMYY(ddmmyyStr, deltaDays) {
    var parsed = parseDDMMYY(ddmmyyStr);
    if (!parsed || !Number.isInteger(deltaDays)) {
      return null;
    }
    var shifted = new Date(
      parsed.year,
      parsed.month - 1,
      parsed.day + deltaDays,
      0,
      0,
      0,
      0
    );
    if (shifted.getFullYear() < 2000 || shifted.getFullYear() > 2099) {
      return null;
    }
    return formatDateDDMMYY(shifted);
  }

  function getNextOpenDateDDMMYY(fromDDMMYY) {
    var parsed = parseDDMMYY(fromDDMMYY);
    if (!parsed) {
      return null;
    }
    if (parsed.dayOfWeek === 0) {
      return addDaysDDMMYY(parsed.ddmmyy, 1);
    }
    return parsed.ddmmyy;
  }

  function getSlotStartTimestamp(ddmmyyStr, slotCode) {
    var parsed = parseDDMMYY(ddmmyyStr);
    var mins = slotCodeToMinutes(slotCode);
    if (!parsed || mins === null) {
      return null;
    }
    var hours = Math.floor(mins / 60);
    var minutes = mins % 60;
    return new Date(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      hours,
      minutes,
      0,
      0
    ).getTime();
  }

  function isDateInPast(ddmmyyStr, now) {
    var ref = now instanceof Date ? now : new Date();
    var parsed = parseDDMMYY(ddmmyyStr);
    if (!parsed) {
      return false;
    }
    var todayKey =
      ref.getFullYear() * 10000 + (ref.getMonth() + 1) * 100 + ref.getDate();
    return parsed.sortKey < todayKey;
  }

  function isSlotInPast(ddmmyyStr, slotCode, now) {
    var ref = now instanceof Date ? now : new Date();
    var slotTs = getSlotStartTimestamp(ddmmyyStr, slotCode);
    if (slotTs === null) {
      return false;
    }
    return slotTs <= ref.getTime();
  }

  function formatReadableDate(ddmmyyStr) {
    var parsed = parseDDMMYY(ddmmyyStr);
    if (!parsed) {
      return ddmmyyStr || '';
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
    return weekdays[parsed.dayOfWeek] + ', ' + parsed.ddmmyy;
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

  // Normalize Indian mobile numbers by trimming spaces, ignoring dashes/spaces, and stripping optional +91/91 prefix
  function normalizePhone(rawPhone) {
    if (typeof rawPhone !== 'string') {
      return '';
    }
    var cleaned = rawPhone.trim().replace(/[-\s]+/g, '');
    if (cleaned.indexOf('+91') === 0) {
      return cleaned.slice(3);
    }
    if (/^91\d{10}$/.test(cleaned)) {
      return cleaned.slice(2);
    }
    return cleaned;
  }

  function formatIndianPhoneDisplay(tenDigits) {
    return '+91 ' + tenDigits.slice(0, 5) + ' ' + tenDigits.slice(5);
  }

  function validatePhone(rawPhone) {
    var trimmed = typeof rawPhone === 'string' ? rawPhone.trim() : '';
    if (!trimmed) {
      return {
        valid: false,
        display: '',
        normalized: '',
        error: 'Indian mobile number is required.'
      };
    }
    if (trimmed.length > 20) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error: 'Enter a valid 10-digit Indian mobile number (optional +91).'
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
    if (!/^\+?[0-9\s-]+$/.test(trimmed)) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error:
          'Only digits, spaces, dashes, and an optional +91 prefix are allowed.'
      };
    }

    var compact = trimmed.replace(/[-\s]+/g, '');
    if (compact.charAt(0) === '+' && compact.indexOf('+91') !== 0) {
      return {
        valid: false,
        display: trimmed,
        normalized: '',
        error: 'Only Indian mobile numbers (+91) are supported.'
      };
    }

    var localDigits = normalizePhone(trimmed);
    if (!/^\d{10}$/.test(localDigits)) {
      return {
        valid: false,
        display: trimmed,
        normalized: localDigits,
        error: 'Enter a valid 10-digit Indian mobile number (optional +91).'
      };
    }
    if (!/^[6-9]\d{9}$/.test(localDigits)) {
      return {
        valid: false,
        display: trimmed,
        normalized: localDigits,
        error: 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.'
      };
    }

    return {
      valid: true,
      display: formatIndianPhoneDisplay(localDigits),
      normalized: localDigits,
      error: ''
    };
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
    var parsedDate = parseDDMMYY(dateStr);
    if (!parsedDate) {
      errors.date = 'Please enter a valid date in dd-mm-yy format (e.g. 19-12-26).';
    } else if (isDateInPast(parsedDate.ddmmyy, now)) {
      errors.date = 'Appointments cannot be booked on past dates.';
    } else if (parsedDate.dayOfWeek === 0) {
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
        '1:00 PM – 2:00 PM is the Lunch Break and cannot be booked.';
    } else if (
      parsedDate &&
      !errors.date &&
      isSlotInPast(parsedDate.ddmmyy, slotCode, now)
    ) {
      errors.slot =
        'This time slot has already passed. Please select an upcoming slot.';
    }

    if (!errors.doctorId && !errors.date && !errors.slot && !errors.phone) {
      for (var i = 0; i < appointments.length; i += 1) {
        var existing = appointments[i];
        if (excludeId && existing.id === excludeId) {
          continue;
        }
        if (existing.date !== parsedDate.ddmmyy || existing.slot !== slotCode) {
          continue;
        }
        if (existing.doctorId === doctor.id) {
          errors.slot =
            slotInfo.startLabel +
            ' on ' +
            parsedDate.ddmmyy +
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
            appt.date === parsedDate.ddmmyy &&
            appt.slot === slotCode
          ) {
            var conflictDoc = findDoctorById(doctors, appt.doctorId);
            var conflictDocName = conflictDoc ? conflictDoc.name : 'another doctor';
            errors.phone =
              'Patient clash: this phone number already has a booking at ' +
              slotInfo.startLabel +
              ' on ' +
              parsedDate.ddmmyy +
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
        date: parsedDate.ddmmyy,
        slot: slotCode
      }
    };
  }

  function formatBookingId(seqNum) {
    return 'APT-' + String(seqNum);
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
        appointments: state.appointments,
        nextBookingSeq: state.nextBookingSeq || 1001
      };
    }

    var seq =
      Number.isInteger(state.nextBookingSeq) && state.nextBookingSeq >= 1001
        ? state.nextBookingSeq
        : 1001;
    var bookingId = formatBookingId(seq);

    var newAppt = {
      id: bookingId,
      bookingId: bookingId,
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
      nextBookingSeq: seq + 1,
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
      bookingId: target.bookingId || target.id,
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

  function findPatientAppointments(rawQuery, appointments) {
    var trimmed = typeof rawQuery === 'string' ? rawQuery.trim() : '';
    if (!trimmed || !Array.isArray(appointments)) {
      return { valid: false, error: 'Enter your phone number or Booking ID (e.g. APT-1001).', matches: [] };
    }

    var upper = trimmed.toUpperCase();
    if (/^APT-\d+$/.test(upper)) {
      var idMatches = appointments.filter(function (appt) {
        return (appt.bookingId || appt.id).toUpperCase() === upper;
      });
      return { valid: true, error: '', mode: 'bookingId', matches: idMatches };
    }

    var phoneCheck = validatePhone(trimmed);
    if (!phoneCheck.valid) {
      return {
        valid: false,
        error: 'Enter a valid Booking ID (e.g. APT-1001) or 10-digit Indian mobile number (+91 optional).',
        matches: []
      };
    }

    var phoneMatches = appointments.filter(function (appt) {
      return appt.normalizedPhone === phoneCheck.normalized;
    });
    return { valid: true, error: '', mode: 'phone', matches: phoneMatches };
  }

  function sortAppointments(appointments) {
    return appointments.slice().sort(function (a, b) {
      var pa = parseDDMMYY(a.date);
      var pb = parseDDMMYY(b.date);
      var ka = pa ? pa.sortKey : 0;
      var kb = pb ? pb.sortKey : 0;
      if (ka !== kb) {
        return ka - kb;
      }
      if (a.slot !== b.slot) {
        return a.slot < b.slot ? -1 : 1;
      }
      return a.patientName.localeCompare(b.patientName);
    });
  }

  function getSlotBoard(doctorId, ddmmyyStr, appointments, now, options) {
    var ref = now instanceof Date ? now : new Date();
    var opts = options || {};
    var excludeId = opts.excludeAppointmentId || null;
    var parsed = parseDDMMYY(ddmmyyStr);
    var closedSunday = Boolean(parsed && parsed.dayOfWeek === 0);
    var pastDate = Boolean(parsed && isDateInPast(parsed.ddmmyy, ref));
    var list = Array.isArray(appointments) ? appointments : [];

    var bookedBySlot = {};
    if (parsed) {
      for (var i = 0; i < list.length; i += 1) {
        var appt = list[i];
        if (excludeId && appt.id === excludeId) {
          continue;
        }
        if (appt.doctorId === doctorId && appt.date === parsed.ddmmyy) {
          bookedBySlot[appt.slot] = appt;
        }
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
      } else if (!parsed) {
        status = 'invalid';
      } else if (closedSunday) {
        status = 'closed';
      } else if (booking) {
        status = 'booked';
        bookedCount += 1;
      } else if (pastDate || isSlotInPast(parsed.ddmmyy, slot.code, ref)) {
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
      date: parsed ? parsed.ddmmyy : ddmmyyStr,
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
    var todayDDMMYY = formatDateDDMMYY(ref);
    var slotTs = getSlotStartTimestamp(appointment.date, appointment.slot);
    var isPast = slotTs !== null && slotTs <= ref.getTime();
    if (isPast) {
      return appointment.date === todayDDMMYY ? 'completed-today' : 'past';
    }
    if (appointment.date === todayDDMMYY) {
      return 'today-upcoming';
    }
    return 'upcoming';
  }

  function getSummaryMetrics(appointments, now) {
    var ref = now instanceof Date ? now : new Date();
    var todayDDMMYY = formatDateDDMMYY(ref);
    var list = Array.isArray(appointments) ? appointments : [];
    var todayTotal = 0;
    var upcomingTotal = 0;
    var pastTotal = 0;

    for (var i = 0; i < list.length; i += 1) {
      var appt = list[i];
      if (appt.date === todayDDMMYY) {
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
      todayDDMMYY: todayDDMMYY,
      todayTotal: todayTotal,
      upcomingTotal: upcomingTotal,
      pastTotal: pastTotal,
      allTotal: list.length
    };
  }

  function getDefaultOpenDate(now) {
    var ref = now instanceof Date ? now : new Date();
    var todayDDMMYY = formatDateDDMMYY(ref);
    if (!isSunday(todayDDMMYY)) {
      var hasOpenSlotToday = BOOKABLE_SLOTS.some(function (slot) {
        return !isSlotInPast(todayDDMMYY, slot.code, ref);
      });
      if (hasOpenSlotToday) {
        return todayDDMMYY;
      }
    }
    var tomorrow = addDaysDDMMYY(todayDDMMYY, 1);
    return getNextOpenDateDDMMYY(tomorrow);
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

  function buildDemoAppointments(doctors, now) {
    var ref = now instanceof Date ? now : new Date();
    var primaryDate = getDefaultOpenDate(ref);
    var nextDay = addDaysDDMMYY(primaryDate, 1);
    if (nextDay && isSunday(nextDay)) {
      nextDay = addDaysDDMMYY(nextDay, 1);
    }

    var openPrimarySlots = BOOKABLE_SLOTS.filter(function (slot) {
      return !isSlotInPast(primaryDate, slot.code, ref);
    }).map(function (slot) {
      return slot.code;
    });

    var slotA = openPrimarySlots[0] || '09:30';
    var slotB = openPrimarySlots[2] || openPrimarySlots[1] || '11:00';
    var slotC = openPrimarySlots[1] || openPrimarySlots[0] || '10:00';
    var slotD = openPrimarySlots[openPrimarySlots.length > 4 ? 4 : 0] || '14:30';

    var demoSpecs = [
      {
        bookingId: 'APT-1001',
        patientName: 'Riya Sen',
        digits: '9876543210',
        doctorId: doctors[0].id,
        date: primaryDate,
        slot: slotA
      },
      {
        bookingId: 'APT-1002',
        patientName: 'Aarav Sharma',
        digits: '9123456789',
        doctorId: doctors[0].id,
        date: primaryDate,
        slot: slotB
      },
      {
        bookingId: 'APT-1003',
        patientName: 'Priya Nair',
        digits: '9830124567',
        doctorId: doctors[1].id,
        date: primaryDate,
        slot: slotC
      },
      {
        bookingId: 'APT-1004',
        patientName: 'Vikram Verma',
        digits: '8777019283',
        doctorId: doctors[2].id,
        date: primaryDate,
        slot: slotD
      }
    ];

    if (nextDay) {
      demoSpecs.push({
        bookingId: 'APT-1005',
        patientName: 'Ananya Mukherjee',
        digits: '7003284190',
        doctorId: doctors[1].id,
        date: nextDay,
        slot: '10:30'
      });
    }

    var seenDocSlot = {};
    var seeded = [];
    demoSpecs.forEach(function (spec) {
      var key = spec.doctorId + '|' + spec.date + '|' + spec.slot;
      if (seenDocSlot[key]) {
        return;
      }
      seenDocSlot[key] = true;
      seeded.push({
        id: spec.bookingId,
        bookingId: spec.bookingId,
        patientName: spec.patientName,
        phone: formatIndianPhoneDisplay(spec.digits),
        normalizedPhone: spec.digits,
        doctorId: spec.doctorId,
        date: spec.date,
        slot: spec.slot,
        createdAt: ref.toISOString()
      });
    });

    return sortAppointments(seeded);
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
      var parsedDate = parseDDMMYY(item.date);
      var slotInfo = SLOT_MAP[item.slot];
      var phoneCheck = validatePhone(item.normalizedPhone || item.phone || '');
      if (
        typeof item.id === 'string' &&
        typeof item.patientName === 'string' &&
        item.patientName.trim() &&
        phoneCheck.valid &&
        hasDoc &&
        parsedDate &&
        slotInfo &&
        !slotInfo.isLunch
      ) {
        valid.push({
          id: item.id,
          bookingId: item.bookingId || item.id,
          patientName: normalizeWhitespace(item.patientName),
          phone: phoneCheck.display,
          normalizedPhone: phoneCheck.normalized,
          doctorId: item.doctorId,
          date: parsedDate.ddmmyy,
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
      appointments = buildDemoAppointments(doctors, ref);
      safeStorageSet(storage, STORAGE_KEYS.appointments, JSON.stringify(appointments));
      safeStorageSet(storage, STORAGE_KEYS.seeded, '1');
    }

    var rawSeq = safeStorageGet(storage, STORAGE_KEYS.nextBookingSeq);
    var parsedSeq = rawSeq ? Number(rawSeq) : 1001;
    var nextBookingSeq =
      Number.isInteger(parsedSeq) && parsedSeq >= 1001 ? parsedSeq : 1001;

    appointments.forEach(function (appt) {
      var m = /^APT-(\d+)$/i.exec(appt.bookingId || appt.id || '');
      if (m) {
        var num = Number(m[1]);
        if (Number.isInteger(num) && num >= nextBookingSeq) {
          nextBookingSeq = num + 1;
        }
      }
    });

    if (!alreadySeeded) {
      safeStorageSet(storage, STORAGE_KEYS.nextBookingSeq, String(nextBookingSeq));
    }

    var savedTheme = safeStorageGet(storage, STORAGE_KEYS.theme);
    var theme = savedTheme === 'dark' ? 'dark' : 'light';

    return {
      doctors: doctors,
      appointments: appointments,
      nextBookingSeq: nextBookingSeq,
      theme: theme
    };
  }

  function savePersistedState(storage, state) {
    var okAppts = safeStorageSet(
      storage,
      STORAGE_KEYS.appointments,
      JSON.stringify(state.appointments || [])
    );
    safeStorageSet(
      storage,
      STORAGE_KEYS.nextBookingSeq,
      String(state.nextBookingSeq || 1001)
    );
    safeStorageSet(storage, STORAGE_KEYS.seeded, '1');
    if (state.theme) {
      safeStorageSet(storage, STORAGE_KEYS.theme, state.theme);
    }
    return okAppts;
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
    formatDateDDMMYY: formatDateDDMMYY,
    parseDDMMYY: parseDDMMYY,
    isoToDDMMYY: isoToDDMMYY,
    ddmmyyToISO: ddmmyyToISO,
    formatReadableDate: formatReadableDate,
    isSunday: isSunday,
    addDaysDDMMYY: addDaysDDMMYY,
    getNextOpenDateDDMMYY: getNextOpenDateDDMMYY,
    getDefaultOpenDate: getDefaultOpenDate,
    getSlotStartTimestamp: getSlotStartTimestamp,
    isDateInPast: isDateInPast,
    isSlotInPast: isSlotInPast,
    validatePersonName: validatePersonName,
    normalizePhone: normalizePhone,
    formatIndianPhoneDisplay: formatIndianPhoneDisplay,
    validatePhone: validatePhone,
    findDoctorById: findDoctorById,
    validateBookingRequest: validateBookingRequest,
    bookAppointment: bookAppointment,
    cancelAppointment: cancelAppointment,
    rescheduleAppointment: rescheduleAppointment,
    findPatientAppointments: findPatientAppointments,
    sortAppointments: sortAppointments,
    getSlotBoard: getSlotBoard,
    getAppointmentStatus: getAppointmentStatus,
    getSummaryMetrics: getSummaryMetrics,
    buildDemoAppointments: buildDemoAppointments,
    loadPersistedState: loadPersistedState,
    savePersistedState: savePersistedState
  };

  root.ClinicScheduler = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
