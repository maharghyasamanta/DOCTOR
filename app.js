(function () {
  'use strict';

  var S = window.ClinicScheduler;
  if (!S) {
    return;
  }

  var persisted = S.loadPersistedState(window.localStorage, new Date());

  var state = {
    doctors: persisted.doctors,
    appointments: persisted.appointments,
    theme: persisted.theme,
    selectedDoctorId: persisted.doctors[0] ? persisted.doctors[0].id : '',
    selectedDate: S.getDefaultOpenDate(new Date()),
    selectedSlot: '',
    filterSearch: '',
    filterDoctorId: 'all',
    filterScope: 'all',
    pendingCancelId: null,
    activeRescheduleId: null
  };

  var dom = {
    html: document.documentElement,
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    clockDisplay: document.getElementById('current-clock-display'),
    statusBanner: document.getElementById('status-banner'),
    statusBannerText: document.getElementById('status-banner-text'),
    statusBannerClose: document.getElementById('status-banner-close'),

    kpiTodayCount: document.getElementById('kpi-today-count'),
    kpiTodayDate: document.getElementById('kpi-today-date'),
    kpiUpcomingCount: document.getElementById('kpi-upcoming-count'),
    kpiOpenSlots: document.getElementById('kpi-open-slots'),
    kpiOpenSlotsNote: document.getElementById('kpi-open-slots-note'),
    kpiDoctorCount: document.getElementById('kpi-doctor-count'),

    doctorRosterList: document.getElementById('doctor-roster-list'),
    openAddDoctorBtn: document.getElementById('open-add-doctor-btn'),
    prevDayBtn: document.getElementById('prev-day-btn'),
    nextDayBtn: document.getElementById('next-day-btn'),
    todayBtn: document.getElementById('today-btn'),
    boardDateInput: document.getElementById('board-date-input'),
    boardDateReadable: document.getElementById('board-date-readable'),
    boardAvailabilityMeta: document.getElementById('board-availability-meta'),
    slotBoardContainer: document.getElementById('slot-board-container'),

    bookingForm: document.getElementById('booking-form'),
    bookingFormAlert: document.getElementById('booking-form-alert'),
    patientNameInput: document.getElementById('patient-name'),
    patientPhoneInput: document.getElementById('patient-phone'),
    bookingDoctorSelect: document.getElementById('booking-doctor'),
    bookingDateInput: document.getElementById('booking-date'),
    bookingSlotSelect: document.getElementById('booking-slot'),
    bookResetBtn: document.getElementById('book-reset-btn'),

    fieldErrors: {
      patientName: document.getElementById('patient-name-error'),
      phone: document.getElementById('patient-phone-error'),
      doctorId: document.getElementById('booking-doctor-error'),
      date: document.getElementById('booking-date-error'),
      slot: document.getElementById('booking-slot-error')
    },

    appointmentsCountSummary: document.getElementById('appointments-count-summary'),
    loadSampleBtn: document.getElementById('load-sample-btn'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    appointmentSearch: document.getElementById('appointment-search'),
    filterDoctorSelect: document.getElementById('filter-doctor-select'),
    scopeButtons: document.querySelectorAll('.seg-btn'),
    appointmentsTableWrap: document.getElementById('appointments-table-wrap'),
    appointmentsTbody: document.getElementById('appointments-tbody'),
    appointmentsEmpty: document.getElementById('appointments-empty'),
    emptyStateTitle: document.getElementById('empty-state-title'),
    emptyStateDesc: document.getElementById('empty-state-desc'),
    emptyResetFiltersBtn: document.getElementById('empty-reset-filters-btn'),
    emptyFocusBookingBtn: document.getElementById('empty-focus-booking-btn'),

    rescheduleDialog: document.getElementById('reschedule-dialog'),
    rescheduleForm: document.getElementById('reschedule-form'),
    rescheduleCurrentSummary: document.getElementById('reschedule-current-summary'),
    rescheduleAlert: document.getElementById('reschedule-alert'),
    rescheduleIdInput: document.getElementById('reschedule-id'),
    rescheduleDoctorSelect: document.getElementById('reschedule-doctor'),
    rescheduleDateInput: document.getElementById('reschedule-date'),
    rescheduleSlotSelect: document.getElementById('reschedule-slot'),

    cancelDialog: document.getElementById('cancel-dialog'),
    cancelSummaryBox: document.getElementById('cancel-summary-box'),
    confirmCancelBtn: document.getElementById('confirm-cancel-btn'),

    addDoctorDialog: document.getElementById('add-doctor-dialog'),
    addDoctorForm: document.getElementById('add-doctor-form'),
    addDoctorAlert: document.getElementById('add-doctor-alert'),
    newDoctorNameInput: document.getElementById('new-doctor-name'),
    newDoctorSpecialtyInput: document.getElementById('new-doctor-specialty'),

    clearAllDialog: document.getElementById('clear-all-dialog'),
    confirmClearAllBtn: document.getElementById('confirm-clear-all-btn')
  };

  var bannerTimer = null;

  function persist() {
    S.savePersistedState(window.localStorage, {
      doctors: state.doctors,
      appointments: state.appointments,
      theme: state.theme
    });
  }

  function applyTheme(theme) {
    dom.html.classList.add('theme-switching');
    state.theme = theme === 'dark' ? 'dark' : 'light';
    dom.html.setAttribute('data-theme', state.theme);
    var isDark = state.theme === 'dark';
    dom.themeToggleBtn.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    dom.themeToggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    dom.themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? 'Switch to light theme' : 'Switch to dark theme'
    );
    window.requestAnimationFrame(function () {
      dom.html.classList.remove('theme-switching');
    });
  }

  function showStatusBanner(message, isError) {
    if (bannerTimer) {
      window.clearTimeout(bannerTimer);
      bannerTimer = null;
    }
    dom.statusBannerText.textContent = message;
    dom.statusBanner.classList.toggle('is-error', Boolean(isError));
    dom.statusBanner.hidden = false;
    bannerTimer = window.setTimeout(function () {
      dom.statusBanner.hidden = true;
    }, 6500);
  }

  function updateClockDisplay() {
    var now = new Date();
    var todayISO = S.formatDateISO(now);
    var mins = now.getHours() * 60 + now.getMinutes();
    dom.clockDisplay.textContent =
      S.formatReadableDate(todayISO) + ' · ' + S.formatMinutes12Hour(mins);
  }

  function clearBookingErrors() {
    dom.bookingFormAlert.hidden = true;
    dom.bookingFormAlert.textContent = '';

    var inputs = {
      patientName: dom.patientNameInput,
      phone: dom.patientPhoneInput,
      doctorId: dom.bookingDoctorSelect,
      date: dom.bookingDateInput,
      slot: dom.bookingSlotSelect
    };

    Object.keys(dom.fieldErrors).forEach(function (key) {
      dom.fieldErrors[key].textContent = '';
      if (inputs[key]) {
        inputs[key].removeAttribute('aria-invalid');
      }
    });
  }

  function renderBookingErrors(errors, fallbackError) {
    clearBookingErrors();
    var inputs = {
      patientName: dom.patientNameInput,
      phone: dom.patientPhoneInput,
      doctorId: dom.bookingDoctorSelect,
      date: dom.bookingDateInput,
      slot: dom.bookingSlotSelect
    };

    var keys = Object.keys(errors || {});
    keys.forEach(function (key) {
      if (dom.fieldErrors[key]) {
        dom.fieldErrors[key].textContent = errors[key];
      }
      if (inputs[key]) {
        inputs[key].setAttribute('aria-invalid', 'true');
      }
    });

    var alertMsg = fallbackError || (keys.length ? errors[keys[0]] : '');
    if (alertMsg) {
      dom.bookingFormAlert.textContent = alertMsg;
      dom.bookingFormAlert.hidden = false;
    }

    if (keys.length && inputs[keys[0]]) {
      inputs[keys[0]].focus();
    }
  }

  function populateDoctorSelect(selectEl, selectedId, includeAllOption) {
    selectEl.textContent = '';
    if (includeAllOption) {
      var allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = 'All Doctors';
      selectEl.appendChild(allOpt);
    }

    state.doctors.forEach(function (doc) {
      var opt = document.createElement('option');
      opt.value = doc.id;
      opt.textContent = doc.name + ' — ' + doc.specialty;
      selectEl.appendChild(opt);
    });

    if (selectedId) {
      selectEl.value = selectedId;
    }
  }

  function renderDoctorRoster() {
    dom.doctorRosterList.textContent = '';
    var now = new Date();
    var todayISO = S.formatDateISO(now);

    state.doctors.forEach(function (doc) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'doctor-btn';
      var isActive = doc.id === state.selectedDoctorId;
      if (isActive) {
        btn.classList.add('is-active');
      }
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      btn.dataset.doctorId = doc.id;

      var todayCount = 0;
      for (var i = 0; i < state.appointments.length; i += 1) {
        if (
          state.appointments[i].doctorId === doc.id &&
          state.appointments[i].date === todayISO
        ) {
          todayCount += 1;
        }
      }

      var nameEl = document.createElement('span');
      nameEl.className = 'doctor-btn-name';
      nameEl.textContent = doc.name;

      var specEl = document.createElement('span');
      specEl.className = 'doctor-btn-specialty tabular';
      specEl.textContent =
        doc.specialty + ' · ' + String(todayCount) + ' today';

      btn.appendChild(nameEl);
      btn.appendChild(specEl);

      btn.addEventListener('click', function () {
        state.selectedDoctorId = doc.id;
        state.selectedSlot = '';
        clearBookingErrors();
        renderAll();
      });

      dom.doctorRosterList.appendChild(btn);
    });
  }

  function populateSlotSelect(selectEl, doctorId, dateStr, selectedSlotCode, excludeAppointmentId) {
    var now = new Date();
    var board = S.getSlotBoard(doctorId, dateStr, state.appointments, now, {
      excludeAppointmentId: excludeAppointmentId || null
    });

    selectEl.textContent = '';

    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = board.isSunday
      ? 'Clinic closed on Sundays'
      : 'Select a 30-min slot';
    selectEl.appendChild(placeholder);

    board.slots.forEach(function (slot) {
      var opt = document.createElement('option');
      opt.value = slot.code;

      if (slot.isLunch) {
        opt.textContent = slot.rangeLabel + ' (Lunch Break — Unavailable)';
        opt.disabled = true;
      } else if (slot.status === 'closed') {
        opt.textContent = slot.rangeLabel + ' (Closed — Sunday)';
        opt.disabled = true;
      } else if (slot.status === 'booked') {
        opt.textContent = slot.rangeLabel + ' (Booked)';
      } else if (slot.status === 'past') {
        opt.textContent = slot.rangeLabel + ' (Past)';
      } else {
        opt.textContent = slot.rangeLabel + ' (Free)';
      }
      selectEl.appendChild(opt);
    });

    if (selectedSlotCode) {
      var match = board.slots.some(function (s) {
        return s.code === selectedSlotCode && !s.isLunch;
      });
      selectEl.value = match ? selectedSlotCode : '';
    } else {
      selectEl.value = '';
    }
  }

  function renderSlotBoard() {
    var now = new Date();
    var board = S.getSlotBoard(
      state.selectedDoctorId,
      state.selectedDate,
      state.appointments,
      now
    );
    var activeDoctor = S.findDoctorById(state.doctors, state.selectedDoctorId);

    dom.boardDateInput.value = state.selectedDate;
    dom.bookingDateInput.value = state.selectedDate;
    dom.boardDateReadable.textContent = S.formatReadableDate(state.selectedDate);

    if (!board.validDate) {
      dom.boardAvailabilityMeta.textContent = 'Choose a valid date';
      dom.kpiOpenSlots.textContent = '0 / 14';
      dom.kpiOpenSlotsNote.textContent = 'Invalid date selected';
    } else if (board.isSunday) {
      dom.boardAvailabilityMeta.textContent = 'Clinic closed on Sundays';
      dom.kpiOpenSlots.textContent = 'Closed';
      dom.kpiOpenSlotsNote.textContent = 'Sunday · Clinic closed';
    } else {
      dom.boardAvailabilityMeta.textContent =
        String(board.freeCount) +
        ' free · ' +
        String(board.bookedCount) +
        ' booked · ' +
        (activeDoctor ? activeDoctor.name : '');
      dom.kpiOpenSlots.textContent =
        String(board.freeCount) + ' / ' + String(board.totalBookableCapacity);
      dom.kpiOpenSlotsNote.textContent =
        (activeDoctor ? activeDoctor.name : 'Active doctor') +
        ' on ' +
        state.selectedDate;
    }

    if (state.selectedSlot) {
      var selectedStillFree = board.slots.some(function (s) {
        return s.code === state.selectedSlot && s.bookable;
      });
      if (!selectedStillFree) {
        state.selectedSlot = '';
      }
    }

    dom.slotBoardContainer.textContent = '';

    if (board.isSunday) {
      var closedCard = document.createElement('div');
      closedCard.className = 'sunday-closed-card';

      var closedTitle = document.createElement('h3');
      closedTitle.className = 'sunday-closed-title';
      closedTitle.textContent = 'Clinic Closed on Sundays';

      var closedCopy = document.createElement('p');
      closedCopy.className = 'sunday-closed-copy';
      closedCopy.textContent =
        'Appointments cannot be scheduled on Sundays. Regular clinic hours resume Monday at 9:00 AM.';

      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'btn btn-primary btn-sm';
      jumpBtn.textContent = 'Jump to Monday';
      jumpBtn.addEventListener('click', function () {
        var nextMonday = S.addDaysISO(state.selectedDate, 1);
        if (nextMonday) {
          state.selectedDate = nextMonday;
          state.selectedSlot = '';
          clearBookingErrors();
          renderAll();
        }
      });

      closedCard.appendChild(closedTitle);
      closedCard.appendChild(closedCopy);
      closedCard.appendChild(jumpBtn);
      dom.slotBoardContainer.appendChild(closedCard);
      return;
    }

    var morningSlots = board.slots.filter(function (s) {
      return s.period === 'morning';
    });
    var afternoonSlots = board.slots.filter(function (s) {
      return s.period === 'afternoon';
    });

    dom.slotBoardContainer.appendChild(
      createSlotGroup('Morning Session · 9:00 AM – 1:00 PM', morningSlots)
    );

    var lunchBar = document.createElement('div');
    lunchBar.className = 'lunch-break-bar';
    lunchBar.setAttribute('aria-label', 'Lunch break 1:00 PM to 2:00 PM unavailable');

    var lunchTime = document.createElement('span');
    lunchTime.className = 'lunch-break-time';
    lunchTime.textContent = '1:00 PM – 2:00 PM';

    var lunchNote = document.createElement('span');
    lunchNote.textContent = 'Clinic Lunch Break · Not Bookable';

    lunchBar.appendChild(lunchTime);
    lunchBar.appendChild(lunchNote);
    dom.slotBoardContainer.appendChild(lunchBar);

    dom.slotBoardContainer.appendChild(
      createSlotGroup('Afternoon Session · 2:00 PM – 5:00 PM', afternoonSlots)
    );
  }

  function createSlotGroup(headingText, slots) {
    var wrapper = document.createElement('div');

    var heading = document.createElement('h3');
    heading.className = 'slot-group-heading';
    heading.textContent = headingText;
    wrapper.appendChild(heading);

    var grid = document.createElement('div');
    grid.className = 'slot-grid';

    slots.forEach(function (slot) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-tile';
      btn.dataset.slotCode = slot.code;

      var isSelected = slot.bookable && state.selectedSlot === slot.code;

      if (isSelected) {
        btn.classList.add('slot-selected');
      } else if (slot.status === 'booked') {
        btn.classList.add('slot-booked');
        btn.disabled = true;
      } else if (slot.status === 'past') {
        btn.classList.add('slot-past');
        btn.disabled = true;
      } else {
        btn.classList.add('slot-free');
      }

      var timeEl = document.createElement('span');
      timeEl.className = 'slot-time';
      var startPeriod = slot.startLabel.slice(-2);
      var endPeriod = slot.endLabel.slice(-2);
      if (startPeriod === endPeriod) {
        timeEl.textContent =
          slot.startLabel.slice(0, -3) + ' – ' + slot.endLabel;
      } else {
        timeEl.textContent = slot.startLabel + ' – ' + slot.endLabel;
      }

      var statusEl = document.createElement('span');
      statusEl.className = 'slot-status';

      if (isSelected) {
        statusEl.textContent = 'Selected';
        btn.setAttribute('aria-pressed', 'true');
        btn.setAttribute('aria-label', slot.rangeLabel + ' selected for booking');
      } else if (slot.status === 'booked') {
        var who = slot.appointment ? slot.appointment.patientName : 'Reserved';
        statusEl.textContent = 'Booked · ' + who;
        btn.setAttribute('aria-label', slot.rangeLabel + ' booked by ' + who);
      } else if (slot.status === 'past') {
        statusEl.textContent = 'Past';
        btn.setAttribute('aria-label', slot.rangeLabel + ' in the past');
      } else {
        statusEl.textContent = 'Free';
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', 'Select free slot ' + slot.rangeLabel);
      }

      if (slot.bookable) {
        btn.addEventListener('click', function () {
          state.selectedSlot = slot.code;
          dom.bookingSlotSelect.value = slot.code;
          dom.fieldErrors.slot.textContent = '';
          dom.bookingSlotSelect.removeAttribute('aria-invalid');
          renderSlotBoard();
          dom.patientNameInput.focus();
        });
      }

      btn.appendChild(timeEl);
      btn.appendChild(statusEl);
      grid.appendChild(btn);
    });

    wrapper.appendChild(grid);
    return wrapper;
  }

  function renderSummaryKPIs() {
    var now = new Date();
    var metrics = S.getSummaryMetrics(state.appointments, now);
    dom.kpiTodayCount.textContent = String(metrics.todayTotal);
    dom.kpiTodayDate.textContent = S.formatReadableDate(metrics.todayISO);
    dom.kpiUpcomingCount.textContent = String(metrics.upcomingTotal);
    dom.kpiDoctorCount.textContent = String(state.doctors.length);
  }

  function getFilteredAppointments() {
    var now = new Date();
    var todayISO = S.formatDateISO(now);
    var query = state.filterSearch.trim().toLowerCase();
    var queryDigits = S.normalizePhone(query);

    return state.appointments.filter(function (appt) {
      if (state.filterDoctorId !== 'all' && appt.doctorId !== state.filterDoctorId) {
        return false;
      }

      var slotTs = S.getSlotStartTimestamp(appt.date, appt.slot);
      var isUpcoming = slotTs !== null && slotTs > now.getTime();
      var isToday = appt.date === todayISO;

      if (state.filterScope === 'today' && !isToday) {
        return false;
      }
      if (state.filterScope === 'upcoming' && !isUpcoming) {
        return false;
      }
      if (state.filterScope === 'past' && isUpcoming) {
        return false;
      }

      if (query) {
        var nameMatch = appt.patientName.toLowerCase().indexOf(query) !== -1;
        var phoneMatch =
          appt.phone.toLowerCase().indexOf(query) !== -1 ||
          (queryDigits.length > 0 && appt.normalizedPhone.indexOf(queryDigits) !== -1);
        if (!nameMatch && !phoneMatch) {
          return false;
        }
      }

      return true;
    });
  }

  function renderAppointmentsTable() {
    var now = new Date();
    var filtered = getFilteredAppointments();
    var hasActiveFilters =
      state.filterSearch.trim() !== '' ||
      state.filterDoctorId !== 'all' ||
      state.filterScope !== 'all';

    dom.appointmentsCountSummary.textContent =
      'Showing ' +
      String(filtered.length) +
      ' of ' +
      String(state.appointments.length) +
      ' scheduled appointment' +
      (state.appointments.length === 1 ? '' : 's') +
      '.';

    dom.clearAllBtn.disabled = state.appointments.length === 0;
    dom.appointmentsTbody.textContent = '';

    if (filtered.length === 0) {
      dom.appointmentsTableWrap.hidden = true;
      dom.appointmentsEmpty.hidden = false;
      if (hasActiveFilters && state.appointments.length > 0) {
        dom.emptyStateTitle.textContent = 'No appointments match your filters';
        dom.emptyStateDesc.textContent =
          'Try clearing your search term or switching back to All appointments.';
        dom.emptyResetFiltersBtn.hidden = false;
      } else {
        dom.emptyStateTitle.textContent = 'No scheduled appointments yet';
        dom.emptyStateDesc.textContent =
          'Choose a doctor, date, and free 30-minute slot above to schedule a visit.';
        dom.emptyResetFiltersBtn.hidden = true;
      }
      return;
    }

    dom.appointmentsTableWrap.hidden = false;
    dom.appointmentsEmpty.hidden = true;

    filtered.forEach(function (appt) {
      var doc = S.findDoctorById(state.doctors, appt.doctorId);
      var statusKey = S.getAppointmentStatus(appt, now);

      var tr = document.createElement('tr');
      tr.dataset.appointmentId = appt.id;

      // Date & Time
      var tdDateTime = document.createElement('td');
      var dateSpan = document.createElement('span');
      dateSpan.className = 'cell-primary tabular';
      dateSpan.textContent = S.formatReadableDate(appt.date);
      var timeSpan = document.createElement('span');
      timeSpan.className = 'cell-secondary tabular';
      timeSpan.textContent = S.formatSlotLabel(appt.slot);
      tdDateTime.appendChild(dateSpan);
      tdDateTime.appendChild(timeSpan);

      // Patient
      var tdPatient = document.createElement('td');
      var patientName = document.createElement('span');
      patientName.className = 'cell-primary';
      patientName.textContent = appt.patientName;
      var patientPhone = document.createElement('span');
      patientPhone.className = 'cell-secondary tabular';
      patientPhone.textContent = appt.phone;
      tdPatient.appendChild(patientName);
      tdPatient.appendChild(patientPhone);

      // Doctor
      var tdDoctor = document.createElement('td');
      var docName = document.createElement('span');
      docName.className = 'cell-primary';
      docName.textContent = doc ? doc.name : 'Unknown Doctor';
      var docSpec = document.createElement('span');
      docSpec.className = 'cell-secondary';
      docSpec.textContent = doc ? doc.specialty : '';
      tdDoctor.appendChild(docName);
      tdDoctor.appendChild(docSpec);

      // Status (clean semantic text, no pills)
      var tdStatus = document.createElement('td');
      var statusSpan = document.createElement('span');
      statusSpan.className = 'status-text';
      if (statusKey === 'today-upcoming') {
        statusSpan.classList.add('status-today');
        statusSpan.textContent = 'Today · Upcoming';
      } else if (statusKey === 'completed-today') {
        statusSpan.classList.add('status-past');
        statusSpan.textContent = 'Today · Past';
      } else if (statusKey === 'upcoming') {
        statusSpan.classList.add('status-upcoming');
        statusSpan.textContent = 'Upcoming';
      } else {
        statusSpan.classList.add('status-past');
        statusSpan.textContent = 'Past';
      }
      tdStatus.appendChild(statusSpan);

      // Actions
      var tdActions = document.createElement('td');
      tdActions.className = 'col-actions';
      var actionsWrap = document.createElement('div');
      actionsWrap.className = 'row-actions';

      var rescheduleBtn = document.createElement('button');
      rescheduleBtn.type = 'button';
      rescheduleBtn.className = 'btn btn-secondary btn-sm';
      rescheduleBtn.textContent = 'Reschedule';
      rescheduleBtn.setAttribute(
        'aria-label',
        'Reschedule appointment for ' +
          appt.patientName +
          ' on ' +
          appt.date +
          ' at ' +
          S.formatSlotStart(appt.slot)
      );
      rescheduleBtn.addEventListener('click', function () {
        openRescheduleDialog(appt.id);
      });

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-danger-outline btn-sm';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.setAttribute(
        'aria-label',
        'Cancel appointment for ' +
          appt.patientName +
          ' on ' +
          appt.date +
          ' at ' +
          S.formatSlotStart(appt.slot)
      );
      cancelBtn.addEventListener('click', function () {
        openCancelDialog(appt.id);
      });

      actionsWrap.appendChild(rescheduleBtn);
      actionsWrap.appendChild(cancelBtn);
      tdActions.appendChild(actionsWrap);

      tr.appendChild(tdDateTime);
      tr.appendChild(tdPatient);
      tr.appendChild(tdDoctor);
      tr.appendChild(tdStatus);
      tr.appendChild(tdActions);

      dom.appointmentsTbody.appendChild(tr);
    });
  }

  function renderAll() {
    updateClockDisplay();
    populateDoctorSelect(dom.bookingDoctorSelect, state.selectedDoctorId, false);
    populateDoctorSelect(dom.filterDoctorSelect, state.filterDoctorId, true);
    renderDoctorRoster();
    renderSummaryKPIs();
    renderSlotBoard();
    populateSlotSelect(
      dom.bookingSlotSelect,
      state.selectedDoctorId,
      state.selectedDate,
      state.selectedSlot,
      null
    );
    renderAppointmentsTable();
  }

  function renderBookingSummaryBox(container, appt) {
    container.textContent = '';
    var doc = S.findDoctorById(state.doctors, appt.doctorId);

    var line1 = document.createElement('div');
    var strongName = document.createElement('strong');
    strongName.textContent = appt.patientName;
    line1.appendChild(strongName);
    line1.appendChild(document.createTextNode(' · ' + appt.phone));

    var line2 = document.createElement('div');
    line2.textContent =
      (doc ? doc.name + ' (' + doc.specialty + ')' : 'Doctor') +
      ' · ' +
      S.formatReadableDate(appt.date) +
      ' · ' +
      S.formatSlotLabel(appt.slot);

    container.appendChild(line1);
    container.appendChild(line2);
  }

  function openRescheduleDialog(appointmentId) {
    var target = null;
    for (var i = 0; i < state.appointments.length; i += 1) {
      if (state.appointments[i].id === appointmentId) {
        target = state.appointments[i];
        break;
      }
    }
    if (!target) {
      return;
    }

    state.activeRescheduleId = target.id;
    dom.rescheduleIdInput.value = target.id;
    dom.rescheduleAlert.hidden = true;
    dom.rescheduleAlert.textContent = '';

    renderBookingSummaryBox(dom.rescheduleCurrentSummary, target);
    populateDoctorSelect(dom.rescheduleDoctorSelect, target.doctorId, false);

    var initialDate = S.isDateInPast(target.date, new Date()) || S.isSunday(target.date)
      ? S.getDefaultOpenDate(new Date())
      : target.date;
    dom.rescheduleDateInput.value = initialDate;

    populateSlotSelect(
      dom.rescheduleSlotSelect,
      target.doctorId,
      initialDate,
      initialDate === target.date ? target.slot : '',
      target.id
    );

    if (typeof dom.rescheduleDialog.showModal === 'function') {
      dom.rescheduleDialog.showModal();
    } else {
      dom.rescheduleDialog.setAttribute('open', 'open');
    }
  }

  function openCancelDialog(appointmentId) {
    var target = null;
    for (var i = 0; i < state.appointments.length; i += 1) {
      if (state.appointments[i].id === appointmentId) {
        target = state.appointments[i];
        break;
      }
    }
    if (!target) {
      return;
    }

    state.pendingCancelId = target.id;
    renderBookingSummaryBox(dom.cancelSummaryBox, target);

    if (typeof dom.cancelDialog.showModal === 'function') {
      dom.cancelDialog.showModal();
    } else {
      dom.cancelDialog.setAttribute('open', 'open');
    }
  }

  function closeDialogById(dialogId) {
    var dlg = document.getElementById(dialogId);
    if (!dlg) {
      return;
    }
    if (typeof dlg.close === 'function' && dlg.open) {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
    }
  }

  // Event Bindings
  dom.themeToggleBtn.addEventListener('click', function () {
    var nextTheme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    persist();
  });

  dom.statusBannerClose.addEventListener('click', function () {
    dom.statusBanner.hidden = true;
  });

  dom.boardDateInput.addEventListener('change', function () {
    if (dom.boardDateInput.value) {
      state.selectedDate = dom.boardDateInput.value;
      state.selectedSlot = '';
      clearBookingErrors();
      renderAll();
    }
  });

  dom.prevDayBtn.addEventListener('click', function () {
    var prev = S.addDaysISO(state.selectedDate, -1);
    if (prev) {
      state.selectedDate = prev;
      state.selectedSlot = '';
      clearBookingErrors();
      renderAll();
    }
  });

  dom.nextDayBtn.addEventListener('click', function () {
    var next = S.addDaysISO(state.selectedDate, 1);
    if (next) {
      state.selectedDate = next;
      state.selectedSlot = '';
      clearBookingErrors();
      renderAll();
    }
  });

  dom.todayBtn.addEventListener('click', function () {
    state.selectedDate = S.formatDateISO(new Date());
    state.selectedSlot = '';
    clearBookingErrors();
    renderAll();
  });

  dom.bookingDoctorSelect.addEventListener('change', function () {
    state.selectedDoctorId = dom.bookingDoctorSelect.value;
    state.selectedSlot = '';
    clearBookingErrors();
    renderAll();
  });

  dom.bookingDateInput.addEventListener('change', function () {
    state.selectedDate = dom.bookingDateInput.value;
    state.selectedSlot = '';
    clearBookingErrors();
    renderAll();
  });

  dom.bookingSlotSelect.addEventListener('change', function () {
    state.selectedSlot = dom.bookingSlotSelect.value;
    dom.fieldErrors.slot.textContent = '';
    dom.bookingSlotSelect.removeAttribute('aria-invalid');
    renderSlotBoard();
  });

  dom.bookingForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var now = new Date();
    var request = {
      patientName: dom.patientNameInput.value,
      phone: dom.patientPhoneInput.value,
      doctorId: dom.bookingDoctorSelect.value,
      date: dom.bookingDateInput.value,
      slot: dom.bookingSlotSelect.value
    };

    var result = S.bookAppointment(request, state, { now: now });
    if (!result.ok) {
      renderBookingErrors(result.errors, result.error);
      return;
    }

    state.appointments = result.appointments;
    state.selectedDoctorId = result.appointment.doctorId;
    state.selectedDate = result.appointment.date;
    state.selectedSlot = '';
    persist();

    dom.patientNameInput.value = '';
    dom.patientPhoneInput.value = '';
    clearBookingErrors();
    renderAll();

    var doc = S.findDoctorById(state.doctors, result.appointment.doctorId);
    showStatusBanner(
      'Booked ' +
        result.appointment.patientName +
        ' with ' +
        (doc ? doc.name : 'doctor') +
        ' on ' +
        S.formatReadableDate(result.appointment.date) +
        ' at ' +
        S.formatSlotStart(result.appointment.slot) +
        '.',
      false
    );
  });

  dom.bookResetBtn.addEventListener('click', function (event) {
    event.preventDefault();
    dom.patientNameInput.value = '';
    dom.patientPhoneInput.value = '';
    state.selectedSlot = '';
    clearBookingErrors();
    renderAll();
    dom.patientNameInput.focus();
  });

  // Filters
  dom.appointmentSearch.addEventListener('input', function () {
    state.filterSearch = dom.appointmentSearch.value;
    renderAppointmentsTable();
  });

  dom.filterDoctorSelect.addEventListener('change', function () {
    state.filterDoctorId = dom.filterDoctorSelect.value;
    renderAppointmentsTable();
  });

  Array.prototype.forEach.call(dom.scopeButtons, function (btn) {
    btn.addEventListener('click', function () {
      state.filterScope = btn.dataset.scope || 'all';
      Array.prototype.forEach.call(dom.scopeButtons, function (other) {
        other.classList.toggle('is-active', other === btn);
      });
      renderAppointmentsTable();
    });
  });

  dom.emptyResetFiltersBtn.addEventListener('click', function () {
    state.filterSearch = '';
    state.filterDoctorId = 'all';
    state.filterScope = 'all';
    dom.appointmentSearch.value = '';
    dom.filterDoctorSelect.value = 'all';
    Array.prototype.forEach.call(dom.scopeButtons, function (btn) {
      btn.classList.toggle('is-active', btn.dataset.scope === 'all');
    });
    renderAppointmentsTable();
  });

  dom.emptyFocusBookingBtn.addEventListener('click', function () {
    dom.patientNameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    dom.patientNameInput.focus();
  });

  // Reschedule Dialog Handlers
  function refreshRescheduleSlots() {
    populateSlotSelect(
      dom.rescheduleSlotSelect,
      dom.rescheduleDoctorSelect.value,
      dom.rescheduleDateInput.value,
      dom.rescheduleSlotSelect.value,
      state.activeRescheduleId
    );
  }

  dom.rescheduleDoctorSelect.addEventListener('change', refreshRescheduleSlots);
  dom.rescheduleDateInput.addEventListener('change', refreshRescheduleSlots);

  dom.rescheduleForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var result = S.rescheduleAppointment(
      dom.rescheduleIdInput.value,
      {
        doctorId: dom.rescheduleDoctorSelect.value,
        date: dom.rescheduleDateInput.value,
        slot: dom.rescheduleSlotSelect.value
      },
      state,
      { now: new Date() }
    );

    if (!result.ok) {
      dom.rescheduleAlert.textContent = result.error;
      dom.rescheduleAlert.hidden = false;
      return;
    }

    state.appointments = result.appointments;
    state.selectedDoctorId = result.appointment.doctorId;
    state.selectedDate = result.appointment.date;
    state.selectedSlot = '';
    state.activeRescheduleId = null;
    persist();
    closeDialogById('reschedule-dialog');
    renderAll();

    var doc = S.findDoctorById(state.doctors, result.appointment.doctorId);
    showStatusBanner(
      'Rescheduled ' +
        result.appointment.patientName +
        ' to ' +
        (doc ? doc.name : 'doctor') +
        ' on ' +
        S.formatReadableDate(result.appointment.date) +
        ' at ' +
        S.formatSlotStart(result.appointment.slot) +
        '.',
      false
    );
  });

  // Cancel Dialog Handler
  dom.confirmCancelBtn.addEventListener('click', function () {
    if (!state.pendingCancelId) {
      return;
    }
    var result = S.cancelAppointment(state.pendingCancelId, state);
    state.pendingCancelId = null;
    closeDialogById('cancel-dialog');

    if (!result.ok) {
      showStatusBanner(result.error, true);
      return;
    }

    state.appointments = result.appointments;
    persist();
    renderAll();

    showStatusBanner(
      'Cancelled appointment for ' +
        result.removed.patientName +
        ' on ' +
        S.formatReadableDate(result.removed.date) +
        ' at ' +
        S.formatSlotStart(result.removed.slot) +
        '. Slot is now free.',
      false
    );
  });

  // Add Doctor Dialog
  dom.openAddDoctorBtn.addEventListener('click', function () {
    dom.addDoctorAlert.hidden = true;
    dom.addDoctorAlert.textContent = '';
    dom.newDoctorNameInput.value = '';
    dom.newDoctorSpecialtyInput.value = '';
    if (typeof dom.addDoctorDialog.showModal === 'function') {
      dom.addDoctorDialog.showModal();
    } else {
      dom.addDoctorDialog.setAttribute('open', 'open');
    }
    dom.newDoctorNameInput.focus();
  });

  dom.addDoctorForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var result = S.addDoctor(
      {
        name: dom.newDoctorNameInput.value,
        specialty: dom.newDoctorSpecialtyInput.value
      },
      state.doctors
    );

    if (!result.ok) {
      dom.addDoctorAlert.textContent = result.error;
      dom.addDoctorAlert.hidden = false;
      return;
    }

    state.doctors = result.doctors;
    state.selectedDoctorId = result.doctor.id;
    state.selectedSlot = '';
    persist();
    closeDialogById('add-doctor-dialog');
    renderAll();
    showStatusBanner(
      'Added ' + result.doctor.name + ' (' + result.doctor.specialty + ') to clinic roster.',
      false
    );
  });

  // Sample Data & Clear All
  dom.loadSampleBtn.addEventListener('click', function () {
    var samples = S.buildSeedAppointments(state.doctors, new Date());
    var addedCount = 0;
    samples.forEach(function (sample) {
      var res = S.bookAppointment(
        {
          patientName: sample.patientName,
          phone: sample.phone,
          doctorId: sample.doctorId,
          date: sample.date,
          slot: sample.slot
        },
        state,
        { now: new Date() }
      );
      if (res.ok) {
        state.appointments = res.appointments;
        addedCount += 1;
      }
    });
    persist();
    renderAll();
    if (addedCount > 0) {
      showStatusBanner(
        'Loaded ' + String(addedCount) + ' sample upcoming appointment' + (addedCount === 1 ? '' : 's') + '.',
        false
      );
    } else {
      showStatusBanner('Sample slots are already occupied.', false);
    }
  });

  dom.clearAllBtn.addEventListener('click', function () {
    if (state.appointments.length === 0) {
      return;
    }
    if (typeof dom.clearAllDialog.showModal === 'function') {
      dom.clearAllDialog.showModal();
    } else {
      dom.clearAllDialog.setAttribute('open', 'open');
    }
  });

  dom.confirmClearAllBtn.addEventListener('click', function () {
    state.appointments = [];
    state.selectedSlot = '';
    persist();
    closeDialogById('clear-all-dialog');
    renderAll();
    showStatusBanner('Cleared all scheduled appointments.', false);
  });

  // Generic Dialog Close Buttons
  var closeButtons = document.querySelectorAll('[data-close-dialog]');
  Array.prototype.forEach.call(closeButtons, function (btn) {
    btn.addEventListener('click', function () {
      closeDialogById(btn.getAttribute('data-close-dialog'));
    });
  });

  // Initialize
  applyTheme(state.theme);
  renderAll();
  window.setInterval(function () {
    updateClockDisplay();
    renderSummaryKPIs();
    renderSlotBoard();
    renderAppointmentsTable();
  }, 30000);
})();
