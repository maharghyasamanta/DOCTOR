(function () {
  'use strict';

  var S = window.ClinicScheduler;
  if (!S) {
    return;
  }

  var initNow = new Date();
  var persisted = S.loadPersistedState(window.localStorage, initNow);
  var defaultDoctorId = persisted.doctors[0] ? persisted.doctors[0].id : '';
  var defaultOpenDate = S.getDefaultOpenDate(initNow);

  function getInitialViewFromQuery() {
    try {
      var params = new URLSearchParams(window.location.search);
      var v = (params.get('view') || '').toLowerCase();
      if (v === 'patient' || v === 'hospital') {
        return v;
      }
    } catch (_err) {
      // Ignore query errors on restricted file:// environments
    }
    return 'landing';
  }

  var state = {
    activeView: getInitialViewFromQuery(),
    doctors: persisted.doctors,
    appointments: persisted.appointments,
    nextBookingSeq: persisted.nextBookingSeq,
    theme: persisted.theme,

    patient: {
      doctorId: defaultDoctorId,
      dateText: defaultOpenDate,
      selectedSlot: '',
      lookupQuery: '',
      hasSearched: false
    },

    hospital: {
      doctorId: defaultDoctorId,
      dateText: defaultOpenDate,
      selectedSlot: '',
      search: '',
      filterDoctorId: 'all',
      filterScope: 'all'
    },

    pendingCancelId: null,
    activeRescheduleId: null
  };

  var dom = {
    html: document.documentElement,
    brandHomeBtn: document.getElementById('brand-home-btn'),
    navButtons: document.querySelectorAll('[data-nav-view]'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    statusBanner: document.getElementById('status-banner'),
    statusBannerText: document.getElementById('status-banner-text'),
    statusBannerClose: document.getElementById('status-banner-close'),

    views: {
      landing: document.getElementById('view-landing'),
      patient: document.getElementById('view-patient'),
      hospital: document.getElementById('view-hospital')
    },

    // Landing
    landingClock: document.getElementById('landing-clock-display'),
    enterPatientBtn: document.getElementById('enter-patient-view-btn'),
    enterHospitalBtn: document.getElementById('enter-hospital-view-btn'),
    landingDoctorsDateNote: document.getElementById('landing-doctors-date-note'),
    landingDoctorList: document.getElementById('landing-doctor-list'),

    // Patient View
    patientClock: document.getElementById('patient-clock-display'),
    patientDoctorsOverview: document.getElementById('patient-doctors-overview'),
    patientBoardDoctor: document.getElementById('patient-board-doctor'),
    patientBoardDateText: document.getElementById('patient-board-date-text'),
    patientBoardDatePicker: document.getElementById('patient-board-date-picker'),
    patientPrevDayBtn: document.getElementById('patient-prev-day-btn'),
    patientNextDayBtn: document.getElementById('patient-next-day-btn'),
    patientTodayBtn: document.getElementById('patient-today-btn'),
    patientDateReadable: document.getElementById('patient-board-date-readable'),
    patientAvailabilityMeta: document.getElementById('patient-board-availability-meta'),
    patientSlotBoard: document.getElementById('patient-slot-board'),

    patientBookingForm: document.getElementById('patient-booking-form'),
    patientBookingAlert: document.getElementById('patient-booking-alert'),
    patientBookName: document.getElementById('patient-book-name'),
    patientBookPhone: document.getElementById('patient-book-phone'),
    patientBookDoctor: document.getElementById('patient-book-doctor'),
    patientBookDateText: document.getElementById('patient-book-date-text'),
    patientBookDatePicker: document.getElementById('patient-book-date-picker'),
    patientBookSlot: document.getElementById('patient-book-slot'),
    patientBookResetBtn: document.getElementById('patient-book-reset-btn'),
    patientFieldErrors: {
      patientName: document.getElementById('patient-book-name-error'),
      phone: document.getElementById('patient-book-phone-error'),
      doctorId: document.getElementById('patient-book-doctor-error'),
      date: document.getElementById('patient-book-date-error'),
      slot: document.getElementById('patient-book-slot-error')
    },

    patientLookupForm: document.getElementById('patient-lookup-form'),
    patientLookupInput: document.getElementById('patient-lookup-input'),
    patientLookupClearBtn: document.getElementById('patient-lookup-clear-btn'),
    patientLookupError: document.getElementById('patient-lookup-error'),
    patientLookupResults: document.getElementById('patient-lookup-results'),

    // Hospital View
    hospitalClock: document.getElementById('hospital-clock-display'),
    kpiTodayCount: document.getElementById('kpi-today-count'),
    kpiTodayDate: document.getElementById('kpi-today-date'),
    kpiUpcomingCount: document.getElementById('kpi-upcoming-count'),
    kpiOpenSlots: document.getElementById('kpi-open-slots'),
    kpiOpenSlotsNote: document.getElementById('kpi-open-slots-note'),
    kpiDoctorCount: document.getElementById('kpi-doctor-count'),

    hospitalDoctorsOverview: document.getElementById('hospital-doctors-overview'),
    hospitalBoardDoctor: document.getElementById('hospital-board-doctor'),
    hospitalBoardDateText: document.getElementById('hospital-board-date-text'),
    hospitalBoardDatePicker: document.getElementById('hospital-board-date-picker'),
    hospitalPrevDayBtn: document.getElementById('hospital-prev-day-btn'),
    hospitalNextDayBtn: document.getElementById('hospital-next-day-btn'),
    hospitalTodayBtn: document.getElementById('hospital-today-btn'),
    hospitalDateReadable: document.getElementById('hospital-board-date-readable'),
    hospitalAvailabilityMeta: document.getElementById('hospital-board-availability-meta'),
    hospitalSlotBoard: document.getElementById('hospital-slot-board'),

    hospitalBookingForm: document.getElementById('hospital-booking-form'),
    hospitalBookingAlert: document.getElementById('hospital-booking-alert'),
    hospitalBookName: document.getElementById('hospital-book-name'),
    hospitalBookPhone: document.getElementById('hospital-book-phone'),
    hospitalBookDoctor: document.getElementById('hospital-book-doctor'),
    hospitalBookDateText: document.getElementById('hospital-book-date-text'),
    hospitalBookDatePicker: document.getElementById('hospital-book-date-picker'),
    hospitalBookSlot: document.getElementById('hospital-book-slot'),
    hospitalBookResetBtn: document.getElementById('hospital-book-reset-btn'),
    hospitalFieldErrors: {
      patientName: document.getElementById('hospital-book-name-error'),
      phone: document.getElementById('hospital-book-phone-error'),
      doctorId: document.getElementById('hospital-book-doctor-error'),
      date: document.getElementById('hospital-book-date-error'),
      slot: document.getElementById('hospital-book-slot-error')
    },

    hospitalAppointmentsSummary: document.getElementById('hospital-appointments-count-summary'),
    hospitalClearAllBtn: document.getElementById('hospital-clear-all-btn'),
    hospitalSearchInput: document.getElementById('hospital-search-input'),
    hospitalFilterDoctor: document.getElementById('hospital-filter-doctor'),
    hospitalScopeButtons: document.querySelectorAll('#view-hospital .seg-btn'),
    hospitalTableWrap: document.getElementById('hospital-table-wrap'),
    hospitalAppointmentsTbody: document.getElementById('hospital-appointments-tbody'),
    hospitalEmpty: document.getElementById('hospital-appointments-empty'),
    hospitalEmptyTitle: document.getElementById('hospital-empty-title'),
    hospitalEmptyDesc: document.getElementById('hospital-empty-desc'),
    hospitalEmptyResetBtn: document.getElementById('hospital-empty-reset-filters-btn'),
    hospitalLoadDemoBtn: document.getElementById('hospital-load-demo-btn'),

    // Dialogs
    notSelectableDialog: document.getElementById('not-selectable-dialog'),
    notSelectableOkBtn: document.getElementById('not-selectable-ok-btn'),

    rescheduleDialog: document.getElementById('reschedule-dialog'),
    rescheduleForm: document.getElementById('reschedule-form'),
    rescheduleCurrentSummary: document.getElementById('reschedule-current-summary'),
    rescheduleAlert: document.getElementById('reschedule-alert'),
    rescheduleIdInput: document.getElementById('reschedule-id'),
    rescheduleDoctorSelect: document.getElementById('reschedule-doctor'),
    rescheduleDateText: document.getElementById('reschedule-date-text'),
    rescheduleDatePicker: document.getElementById('reschedule-date-picker'),
    rescheduleSlotSelect: document.getElementById('reschedule-slot'),

    cancelDialog: document.getElementById('cancel-dialog'),
    cancelSummaryBox: document.getElementById('cancel-summary-box'),
    confirmCancelBtn: document.getElementById('confirm-cancel-btn'),

    clearAllDialog: document.getElementById('clear-all-dialog'),
    confirmClearAllBtn: document.getElementById('confirm-clear-all-btn')
  };

  var bannerTimer = null;

  function persist() {
    S.savePersistedState(window.localStorage, {
      appointments: state.appointments,
      nextBookingSeq: state.nextBookingSeq,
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
    }, 8000);
  }

  function openDialog(dlg) {
    if (!dlg) {
      return;
    }
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) {
        dlg.showModal();
      }
    } else {
      dlg.setAttribute('open', 'open');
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

  function showNotSelectablePopup() {
    openDialog(dom.notSelectableDialog);
    dom.notSelectableOkBtn.focus();
  }

  function setActiveView(viewName) {
    var target =
      viewName === 'patient' || viewName === 'hospital' ? viewName : 'landing';
    state.activeView = target;

    Object.keys(dom.views).forEach(function (key) {
      dom.views[key].hidden = key !== target;
    });

    Array.prototype.forEach.call(dom.navButtons, function (btn) {
      if (btn.classList.contains('nav-link')) {
        var isActive = btn.getAttribute('data-nav-view') === target;
        btn.classList.toggle('is-active', isActive);
        if (isActive) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      }
    });

    renderAll();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateClockDisplays() {
    var now = new Date();
    var todayDDMMYY = S.formatDateDDMMYY(now);
    var mins = now.getHours() * 60 + now.getMinutes();
    var label =
      S.formatReadableDate(todayDDMMYY) + ' · ' + S.formatMinutes12Hour(mins);
    dom.landingClock.textContent = label;
    dom.patientClock.textContent = label;
    dom.hospitalClock.textContent = label;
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

  function renderLandingDoctors() {
    var now = new Date();
    var openDate = S.getDefaultOpenDate(now);
    var todayDDMMYY = S.formatDateDDMMYY(now);
    var dayLabel = openDate === todayDDMMYY ? 'Today' : S.formatReadableDate(openDate);

    if (dom.landingDoctorsDateNote) {
      dom.landingDoctorsDateNote.textContent =
        'Live availability for ' + dayLabel + ' (' + openDate + ')';
    }

    dom.landingDoctorList.textContent = '';
    state.doctors.forEach(function (doc) {
      var board = S.getSlotBoard(doc.id, openDate, state.appointments, now);

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'landing-doctor-item';
      card.dataset.doctorId = doc.id;
      card.setAttribute(
        'aria-label',
        doc.name + ', ' + doc.specialty + ', ' + board.freeCount + ' free slots on ' + openDate
      );

      var nameEl = document.createElement('span');
      nameEl.className = 'landing-doctor-name';
      nameEl.textContent = doc.name;

      var specEl = document.createElement('span');
      specEl.className = 'landing-doctor-spec';
      specEl.textContent = doc.specialty;

      var availEl = document.createElement('span');
      availEl.className = 'landing-doctor-avail tabular';
      if (board.isSunday) {
        availEl.classList.add('is-closed');
        availEl.textContent = 'Sunday Closed';
      } else {
        var countsSpan = document.createElement('span');
        countsSpan.textContent =
          String(board.freeCount) +
          ' free · ' +
          String(board.bookedCount) +
          ' booked';

        var ctaSpan = document.createElement('span');
        ctaSpan.className = 'landing-doctor-cta';
        ctaSpan.textContent = 'Book Slot';

        availEl.appendChild(countsSpan);
        availEl.appendChild(ctaSpan);
      }

      card.addEventListener('click', function () {
        state.patient.doctorId = doc.id;
        state.patient.dateText = openDate;
        state.patient.selectedSlot = '';
        setActiveView('patient');
      });

      card.appendChild(nameEl);
      card.appendChild(specEl);
      card.appendChild(availEl);
      dom.landingDoctorList.appendChild(card);
    });
  }

  function renderDoctorsOverview(viewKey) {
    var els = getViewElements(viewKey);
    var vState = els.viewState;
    var container = els.doctorsOverview;
    if (!container) {
      return;
    }

    var now = new Date();
    container.textContent = '';

    state.doctors.forEach(function (doc) {
      var board = S.getSlotBoard(doc.id, vState.dateText, state.appointments, now);
      var isSelected = doc.id === vState.doctorId;

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'doc-avail-card' + (isSelected ? ' is-selected' : '');
      card.dataset.doctorId = doc.id;
      card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

      var nameEl = document.createElement('span');
      nameEl.className = 'doc-avail-name';
      nameEl.textContent = doc.name;

      var specEl = document.createElement('span');
      specEl.className = 'doc-avail-spec';
      specEl.textContent = doc.specialty;

      var statsEl = document.createElement('span');
      statsEl.className = 'doc-avail-stats tabular';
      if (!board.validDate) {
        statsEl.classList.add('is-closed');
        statsEl.textContent = 'Invalid date';
      } else if (board.isSunday) {
        statsEl.classList.add('is-closed');
        statsEl.textContent = 'Sunday Closed';
      } else {
        statsEl.textContent =
          String(board.freeCount) +
          ' free · ' +
          String(board.bookedCount) +
          ' booked';
      }

      card.addEventListener('click', function () {
        vState.doctorId = doc.id;
        vState.selectedSlot = '';
        clearFormErrors(viewKey);
        renderAll();
      });

      card.appendChild(nameEl);
      card.appendChild(specEl);
      card.appendChild(statsEl);
      container.appendChild(card);
    });
  }

  function getViewElements(viewKey) {
    if (viewKey === 'patient') {
      return {
        viewState: state.patient,
        doctorsOverview: dom.patientDoctorsOverview,
        boardDoctor: dom.patientBoardDoctor,
        boardDateText: dom.patientBoardDateText,
        boardDatePicker: dom.patientBoardDatePicker,
        dateReadable: dom.patientDateReadable,
        availabilityMeta: dom.patientAvailabilityMeta,
        slotBoard: dom.patientSlotBoard,
        bookForm: dom.patientBookingForm,
        bookAlert: dom.patientBookingAlert,
        bookName: dom.patientBookName,
        bookPhone: dom.patientBookPhone,
        bookDoctor: dom.patientBookDoctor,
        bookDateText: dom.patientBookDateText,
        bookDatePicker: dom.patientBookDatePicker,
        bookSlot: dom.patientBookSlot,
        fieldErrors: dom.patientFieldErrors
      };
    }
    return {
      viewState: state.hospital,
      doctorsOverview: dom.hospitalDoctorsOverview,
      boardDoctor: dom.hospitalBoardDoctor,
      boardDateText: dom.hospitalBoardDateText,
      boardDatePicker: dom.hospitalBoardDatePicker,
      dateReadable: dom.hospitalDateReadable,
      availabilityMeta: dom.hospitalAvailabilityMeta,
      slotBoard: dom.hospitalSlotBoard,
      bookForm: dom.hospitalBookingForm,
      bookAlert: dom.hospitalBookingAlert,
      bookName: dom.hospitalBookName,
      bookPhone: dom.hospitalBookPhone,
      bookDoctor: dom.hospitalBookDoctor,
      bookDateText: dom.hospitalBookDateText,
      bookDatePicker: dom.hospitalBookDatePicker,
      bookSlot: dom.hospitalBookSlot,
      fieldErrors: dom.hospitalFieldErrors
    };
  }

  function clearFormErrors(viewKey) {
    var els = getViewElements(viewKey);
    els.bookAlert.hidden = true;
    els.bookAlert.textContent = '';

    var inputs = {
      patientName: els.bookName,
      phone: els.bookPhone,
      doctorId: els.bookDoctor,
      date: els.bookDateText,
      slot: els.bookSlot
    };

    Object.keys(els.fieldErrors).forEach(function (key) {
      els.fieldErrors[key].textContent = '';
      if (inputs[key]) {
        inputs[key].removeAttribute('aria-invalid');
      }
    });
  }

  function renderFormErrors(viewKey, errors, fallbackError) {
    clearFormErrors(viewKey);
    var els = getViewElements(viewKey);
    var inputs = {
      patientName: els.bookName,
      phone: els.bookPhone,
      doctorId: els.bookDoctor,
      date: els.bookDateText,
      slot: els.bookSlot
    };

    var keys = Object.keys(errors || {});
    keys.forEach(function (key) {
      if (els.fieldErrors[key]) {
        els.fieldErrors[key].textContent = errors[key];
      }
      if (inputs[key]) {
        inputs[key].setAttribute('aria-invalid', 'true');
      }
    });

    var alertMsg = fallbackError || (keys.length ? errors[keys[0]] : '');
    if (alertMsg) {
      els.bookAlert.textContent = alertMsg;
      els.bookAlert.hidden = false;
    }

    if (keys.length && inputs[keys[0]]) {
      inputs[keys[0]].focus();
    }
  }

  function populateSlotSelect(selectEl, doctorId, dateDDMMYY, selectedSlotCode, excludeId) {
    var now = new Date();
    var board = S.getSlotBoard(doctorId, dateDDMMYY, state.appointments, now, {
      excludeAppointmentId: excludeId || null
    });

    selectEl.textContent = '';

    var placeholder = document.createElement('option');
    placeholder.value = '';
    if (!board.validDate) {
      placeholder.textContent = 'Enter a valid dd-mm-yy date';
    } else if (board.isSunday) {
      placeholder.textContent = 'Sunday Closed — Unavailable';
    } else {
      placeholder.textContent = 'Select a 30-min slot';
    }
    selectEl.appendChild(placeholder);

    board.slots.forEach(function (slot) {
      var opt = document.createElement('option');
      opt.value = slot.code;

      if (slot.isLunch) {
        opt.textContent = '1:00 PM – 2:00 PM (Lunch Break — Unavailable)';
        opt.disabled = true;
        // Only insert one Lunch Break separator option (on 13:00)
        if (slot.code === '13:30') {
          return;
        }
      } else if (slot.status === 'closed') {
        opt.textContent = slot.rangeLabel + ' (Sunday Closed)';
        opt.disabled = true;
      } else if (slot.status === 'invalid') {
        opt.textContent = slot.rangeLabel;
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
      var exists = board.slots.some(function (s) {
        return s.code === selectedSlotCode && !s.isLunch;
      });
      selectEl.value = exists ? selectedSlotCode : '';
    } else {
      selectEl.value = '';
    }
  }

  function formatCompactTileTime(slot) {
    var startPeriod = slot.startLabel.slice(-2);
    var endPeriod = slot.endLabel.slice(-2);
    if (startPeriod === endPeriod) {
      return slot.startLabel.slice(0, -3) + ' – ' + slot.endLabel;
    }
    return slot.startLabel + ' – ' + slot.endLabel;
  }

  function renderSlotBoardForView(viewKey) {
    var els = getViewElements(viewKey);
    var vState = els.viewState;
    var now = new Date();
    renderDoctorsOverview(viewKey);
    var board = S.getSlotBoard(vState.doctorId, vState.dateText, state.appointments, now);
    var activeDoctor = S.findDoctorById(state.doctors, vState.doctorId);

    // Sync doctor dropdowns and dual date inputs cleanly
    populateDoctorSelect(els.boardDoctor, vState.doctorId, false);
    populateDoctorSelect(els.bookDoctor, vState.doctorId, false);

    if (document.activeElement !== els.boardDateText) {
      els.boardDateText.value = vState.dateText;
    }
    if (document.activeElement !== els.bookDateText) {
      els.bookDateText.value = vState.dateText;
    }
    var isoDate = S.ddmmyyToISO(vState.dateText);
    els.boardDatePicker.value = isoDate;
    els.bookDatePicker.value = isoDate;

    if (!board.validDate) {
      els.dateReadable.textContent = 'Invalid date (' + (vState.dateText || 'empty') + ')';
      els.availabilityMeta.textContent = 'Enter a valid dd-mm-yy date (e.g. 19-12-26)';
      if (viewKey === 'hospital') {
        dom.kpiOpenSlots.textContent = '0 / 14';
        dom.kpiOpenSlotsNote.textContent = 'Invalid date selected';
      }
    } else if (board.isSunday) {
      els.dateReadable.textContent = S.formatReadableDate(board.date);
      els.availabilityMeta.textContent = 'Sunday Closed';
      if (viewKey === 'hospital') {
        dom.kpiOpenSlots.textContent = 'Closed';
        dom.kpiOpenSlotsNote.textContent = 'Sunday Closed';
      }
    } else {
      els.dateReadable.textContent = S.formatReadableDate(board.date);
      els.availabilityMeta.textContent =
        String(board.freeCount) +
        ' free · ' +
        String(board.bookedCount) +
        ' booked · ' +
        (activeDoctor ? activeDoctor.name : '');
      if (viewKey === 'hospital') {
        dom.kpiOpenSlots.textContent =
          String(board.freeCount) + ' / ' + String(board.totalBookableCapacity);
        dom.kpiOpenSlotsNote.textContent =
          (activeDoctor ? activeDoctor.name : 'Doctor') + ' on ' + board.date;
      }
    }

    if (vState.selectedSlot) {
      var stillBookable = board.slots.some(function (s) {
        return s.code === vState.selectedSlot && s.bookable;
      });
      if (!stillBookable) {
        vState.selectedSlot = '';
      }
    }

    populateSlotSelect(
      els.bookSlot,
      vState.doctorId,
      vState.dateText,
      vState.selectedSlot,
      null
    );

    els.slotBoard.textContent = '';

    if (!board.validDate) {
      var invalidCard = document.createElement('div');
      invalidCard.className = 'sunday-closed-card';

      var invTitle = document.createElement('h3');
      invTitle.className = 'sunday-closed-title';
      invTitle.textContent = 'Enter a Valid Date (dd-mm-yy)';

      var invCopy = document.createElement('p');
      invCopy.className = 'sunday-closed-copy';
      invCopy.textContent =
        'Use the dd-mm-yy format (for example, 19-12-26) or choose a date from the calendar picker to view available slots.';

      invalidCard.appendChild(invTitle);
      invalidCard.appendChild(invCopy);
      els.slotBoard.appendChild(invalidCard);
      return;
    }

    if (board.isSunday) {
      var closedCard = document.createElement('div');
      closedCard.className = 'sunday-closed-card';

      var closedTitle = document.createElement('h3');
      closedTitle.className = 'sunday-closed-title';
      closedTitle.textContent = 'Sunday Closed';

      var closedCopy = document.createElement('p');
      closedCopy.className = 'sunday-closed-copy';
      closedCopy.textContent =
        'The clinic is closed on Sundays and no appointments can be booked. Clinic hours resume Monday at 9:00 AM.';

      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'btn btn-primary btn-sm';
      jumpBtn.textContent = 'Jump to Monday';
      jumpBtn.addEventListener('click', function () {
        var nextMon = S.addDaysDDMMYY(board.date, 1);
        if (nextMon) {
          vState.dateText = nextMon;
          vState.selectedSlot = '';
          clearFormErrors(viewKey);
          renderAll();
        }
      });

      closedCard.appendChild(closedTitle);
      closedCard.appendChild(closedCopy);
      closedCard.appendChild(jumpBtn);
      els.slotBoard.appendChild(closedCard);
      return;
    }

    var morningSlots = board.slots.filter(function (s) {
      return s.period === 'morning';
    });
    var afternoonSlots = board.slots.filter(function (s) {
      return s.period === 'afternoon';
    });

    els.slotBoard.appendChild(
      createSlotGroup(viewKey, 'Morning Session · 9:00 AM – 1:00 PM', morningSlots)
    );

    // One visible, disabled, non-clickable orange Lunch Break block spanning 1:00 PM - 2:00 PM
    var lunchBar = document.createElement('div');
    lunchBar.className = 'lunch-break-bar';
    lunchBar.setAttribute('role', 'note');
    lunchBar.setAttribute('aria-disabled', 'true');
    lunchBar.setAttribute('aria-label', 'Lunch Break — Unavailable, 1:00 PM to 2:00 PM');

    var lunchTime = document.createElement('span');
    lunchTime.className = 'lunch-break-time';
    lunchTime.textContent = '1:00 PM – 2:00 PM';

    var lunchLabel = document.createElement('span');
    lunchLabel.textContent = 'Lunch Break — Unavailable';

    lunchBar.appendChild(lunchTime);
    lunchBar.appendChild(lunchLabel);
    els.slotBoard.appendChild(lunchBar);

    els.slotBoard.appendChild(
      createSlotGroup(viewKey, 'Afternoon Session · 2:00 PM – 5:00 PM', afternoonSlots)
    );
  }

  function createSlotGroup(viewKey, headingText, slots) {
    var els = getViewElements(viewKey);
    var vState = els.viewState;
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
      btn.dataset.slotStatus = slot.status;

      var isSelected = slot.bookable && vState.selectedSlot === slot.code;

      var timeEl = document.createElement('span');
      timeEl.className = 'slot-time';
      timeEl.textContent = formatCompactTileTime(slot);

      var statusEl = document.createElement('span');
      statusEl.className = 'slot-status';

      if (isSelected) {
        btn.classList.add('slot-selected');
        statusEl.textContent = 'Selected';
        btn.setAttribute('aria-pressed', 'true');
        btn.setAttribute('aria-label', slot.rangeLabel + ' Selected');
      } else if (slot.status === 'booked') {
        btn.classList.add('slot-booked');
        btn.disabled = true;
        if (viewKey === 'hospital') {
          var who = slot.appointment ? slot.appointment.patientName : 'Reserved';
          statusEl.textContent = 'Booked · ' + who;
          btn.setAttribute('aria-label', slot.rangeLabel + ' Booked by ' + who);
        } else {
          // Strict patient privacy in Patient View: show ONLY "Booked"
          statusEl.textContent = 'Booked';
          btn.setAttribute('aria-label', slot.rangeLabel + ' Booked');
        }
      } else if (slot.status === 'past') {
        btn.classList.add('slot-past');
        btn.setAttribute('aria-disabled', 'true');
        statusEl.textContent = 'Past';
        btn.setAttribute('aria-label', slot.rangeLabel + ' Past, not selectable');
        btn.addEventListener('click', function () {
          showNotSelectablePopup();
        });
      } else {
        btn.classList.add('slot-free');
        statusEl.textContent = 'Free';
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', slot.rangeLabel + ' Free');
      }

      if (slot.bookable) {
        btn.addEventListener('click', function () {
          vState.selectedSlot = slot.code;
          els.bookSlot.value = slot.code;
          els.fieldErrors.slot.textContent = '';
          els.bookSlot.removeAttribute('aria-invalid');
          renderSlotBoardForView(viewKey);
          els.bookName.focus();
        });
      }

      btn.appendChild(timeEl);
      btn.appendChild(statusEl);
      grid.appendChild(btn);
    });

    wrapper.appendChild(grid);
    return wrapper;
  }

  function createAppointmentRow(appt, now, includePatientColumn) {
    var doc = S.findDoctorById(state.doctors, appt.doctorId);
    var statusKey = S.getAppointmentStatus(appt, now);
    var tr = document.createElement('tr');
    tr.dataset.appointmentId = appt.id;

    // Booking ID
    var tdId = document.createElement('td');
    var idSpan = document.createElement('span');
    idSpan.className = 'booking-id-code tabular';
    idSpan.textContent = appt.bookingId || appt.id;
    tdId.appendChild(idSpan);
    tr.appendChild(tdId);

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
    tr.appendChild(tdDateTime);

    if (includePatientColumn) {
      var tdPatient = document.createElement('td');
      var patientName = document.createElement('span');
      patientName.className = 'cell-primary';
      patientName.textContent = appt.patientName;
      var patientPhone = document.createElement('span');
      patientPhone.className = 'cell-secondary tabular';
      patientPhone.textContent = appt.phone;
      tdPatient.appendChild(patientName);
      tdPatient.appendChild(patientPhone);
      tr.appendChild(tdPatient);
    }

    // Doctor
    var tdDoctor = document.createElement('td');
    var docName = document.createElement('span');
    docName.className = 'cell-primary';
    docName.textContent = doc ? doc.name : 'Doctor';
    var docSpec = document.createElement('span');
    docSpec.className = 'cell-secondary';
    docSpec.textContent = doc ? doc.specialty : '';
    tdDoctor.appendChild(docName);
    tdDoctor.appendChild(docSpec);
    tr.appendChild(tdDoctor);

    // Status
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
    tr.appendChild(tdStatus);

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
      'Reschedule ' + (appt.bookingId || appt.id) + ' for ' + appt.patientName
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
      'Cancel ' + (appt.bookingId || appt.id) + ' for ' + appt.patientName
    );
    cancelBtn.addEventListener('click', function () {
      openCancelDialog(appt.id);
    });

    actionsWrap.appendChild(rescheduleBtn);
    actionsWrap.appendChild(cancelBtn);
    tdActions.appendChild(actionsWrap);
    tr.appendChild(tdActions);

    return tr;
  }

  function renderPatientLookup() {
    dom.patientLookupResults.textContent = '';

    if (!state.patient.hasSearched) {
      dom.patientLookupError.hidden = true;
      var hint = document.createElement('div');
      hint.className = 'lookup-hint-box';
      hint.textContent =
        'Enter your 10-digit Indian mobile number (e.g. +91 98765 43210) or Booking ID (e.g. APT-1001) above to view, cancel, or reschedule your appointments.';
      dom.patientLookupResults.appendChild(hint);
      return;
    }

    var res = S.findPatientAppointments(
      state.patient.lookupQuery,
      state.appointments
    );

    if (!res.valid) {
      dom.patientLookupError.textContent = res.error;
      dom.patientLookupError.hidden = false;
      return;
    }

    dom.patientLookupError.hidden = true;

    if (res.matches.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'lookup-hint-box';
      empty.textContent =
        'No appointments found for "' + state.patient.lookupQuery + '".';
      dom.patientLookupResults.appendChild(empty);
      return;
    }

    var wrap = document.createElement('div');
    wrap.className = 'table-wrap';

    var table = document.createElement('table');
    table.className = 'appointments-table';

    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    ['Booking ID', 'Date & Time', 'Patient', 'Doctor', 'Status', 'Actions'].forEach(
      function (title, idx) {
        var th = document.createElement('th');
        th.scope = 'col';
        if (idx === 5) {
          th.className = 'col-actions';
        }
        th.textContent = title;
        headRow.appendChild(th);
      }
    );
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var now = new Date();
    res.matches.forEach(function (appt) {
      tbody.appendChild(createAppointmentRow(appt, now, true));
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.patientLookupResults.appendChild(wrap);
  }

  function renderHospitalKPIs() {
    var now = new Date();
    var metrics = S.getSummaryMetrics(state.appointments, now);
    dom.kpiTodayCount.textContent = String(metrics.todayTotal);
    dom.kpiTodayDate.textContent = S.formatReadableDate(metrics.todayDDMMYY);
    dom.kpiUpcomingCount.textContent = String(metrics.upcomingTotal);
    dom.kpiDoctorCount.textContent = String(state.doctors.length);
  }

  function getFilteredHospitalAppointments() {
    var now = new Date();
    var todayDDMMYY = S.formatDateDDMMYY(now);
    var query = state.hospital.search.trim().toLowerCase();
    var queryNormalizedPhone = S.normalizePhone(query).replace(/\D/g, '');

    return state.appointments.filter(function (appt) {
      if (
        state.hospital.filterDoctorId !== 'all' &&
        appt.doctorId !== state.hospital.filterDoctorId
      ) {
        return false;
      }

      var slotTs = S.getSlotStartTimestamp(appt.date, appt.slot);
      var isUpcoming = slotTs !== null && slotTs > now.getTime();
      var isToday = appt.date === todayDDMMYY;

      if (state.hospital.filterScope === 'today' && !isToday) {
        return false;
      }
      if (state.hospital.filterScope === 'upcoming' && !isUpcoming) {
        return false;
      }
      if (state.hospital.filterScope === 'past' && isUpcoming) {
        return false;
      }

      if (query) {
        var nameMatch = appt.patientName.toLowerCase().indexOf(query) !== -1;
        var idMatch = (appt.bookingId || appt.id).toLowerCase().indexOf(query) !== -1;
        var phoneMatch =
          appt.phone.toLowerCase().indexOf(query) !== -1 ||
          (queryNormalizedPhone.length > 0 &&
            appt.normalizedPhone.indexOf(queryNormalizedPhone) !== -1);
        if (!nameMatch && !idMatch && !phoneMatch) {
          return false;
        }
      }

      return true;
    });
  }

  function renderHospitalAppointmentsTable() {
    var now = new Date();
    populateDoctorSelect(
      dom.hospitalFilterDoctor,
      state.hospital.filterDoctorId,
      true
    );

    var filtered = getFilteredHospitalAppointments();
    var hasActiveFilters =
      state.hospital.search.trim() !== '' ||
      state.hospital.filterDoctorId !== 'all' ||
      state.hospital.filterScope !== 'all';

    dom.hospitalAppointmentsSummary.textContent =
      'Showing ' +
      String(filtered.length) +
      ' of ' +
      String(state.appointments.length) +
      ' scheduled appointment' +
      (state.appointments.length === 1 ? '' : 's') +
      '.';

    dom.hospitalClearAllBtn.disabled = state.appointments.length === 0;
    dom.hospitalAppointmentsTbody.textContent = '';

    if (filtered.length === 0) {
      dom.hospitalTableWrap.hidden = true;
      dom.hospitalEmpty.hidden = false;
      if (hasActiveFilters && state.appointments.length > 0) {
        dom.hospitalEmptyTitle.textContent = 'No appointments match your search or filters';
        dom.hospitalEmptyDesc.textContent =
          'Try clearing your search or switching back to All appointments.';
        dom.hospitalEmptyResetBtn.hidden = false;
        dom.hospitalLoadDemoBtn.hidden = true;
      } else {
        dom.hospitalEmptyTitle.textContent = 'No scheduled appointments yet';
        dom.hospitalEmptyDesc.textContent =
          'Book a free slot above or restore sample Indian demo patients.';
        dom.hospitalEmptyResetBtn.hidden = true;
        dom.hospitalLoadDemoBtn.hidden = false;
      }
      return;
    }

    dom.hospitalTableWrap.hidden = false;
    dom.hospitalEmpty.hidden = true;

    filtered.forEach(function (appt) {
      dom.hospitalAppointmentsTbody.appendChild(
        createAppointmentRow(appt, now, true)
      );
    });
  }

  function renderAll() {
    updateClockDisplays();
    renderLandingDoctors();
    renderSlotBoardForView('patient');
    renderPatientLookup();
    renderHospitalKPIs();
    renderSlotBoardForView('hospital');
    renderHospitalAppointmentsTable();
  }

  function renderBookingSummaryBox(container, appt) {
    container.textContent = '';
    var doc = S.findDoctorById(state.doctors, appt.doctorId);

    var line1 = document.createElement('div');
    var strongId = document.createElement('strong');
    strongId.textContent = (appt.bookingId || appt.id) + ' · ' + appt.patientName;
    line1.appendChild(strongId);
    line1.appendChild(document.createTextNode(' (' + appt.phone + ')'));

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

    var initialDate =
      S.isDateInPast(target.date, new Date()) || S.isSunday(target.date)
        ? S.getDefaultOpenDate(new Date())
        : target.date;
    dom.rescheduleDateText.value = initialDate;
    dom.rescheduleDatePicker.value = S.ddmmyyToISO(initialDate);

    populateSlotSelect(
      dom.rescheduleSlotSelect,
      target.doctorId,
      initialDate,
      initialDate === target.date ? target.slot : '',
      target.id
    );

    openDialog(dom.rescheduleDialog);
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
    openDialog(dom.cancelDialog);
  }

  function bindViewWorkspace(viewKey) {
    var els = getViewElements(viewKey);
    var vState = els.viewState;
    var prevBtn =
      viewKey === 'patient' ? dom.patientPrevDayBtn : dom.hospitalPrevDayBtn;
    var nextBtn =
      viewKey === 'patient' ? dom.patientNextDayBtn : dom.hospitalNextDayBtn;
    var todayBtn =
      viewKey === 'patient' ? dom.patientTodayBtn : dom.hospitalTodayBtn;
    var resetBtn =
      viewKey === 'patient' ? dom.patientBookResetBtn : dom.hospitalBookResetBtn;

    function applyDateChange(newDDMMYY) {
      vState.dateText = newDDMMYY;
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderAll();
    }

    els.boardDoctor.addEventListener('change', function () {
      vState.doctorId = els.boardDoctor.value;
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderAll();
    });

    els.bookDoctor.addEventListener('change', function () {
      vState.doctorId = els.bookDoctor.value;
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderAll();
    });

    els.boardDateText.addEventListener('input', function () {
      vState.dateText = els.boardDateText.value.trim();
      els.bookDateText.value = vState.dateText;
      var iso = S.ddmmyyToISO(vState.dateText);
      els.boardDatePicker.value = iso;
      els.bookDatePicker.value = iso;
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderSlotBoardForView(viewKey);
    });

    els.bookDateText.addEventListener('input', function () {
      vState.dateText = els.bookDateText.value.trim();
      els.boardDateText.value = vState.dateText;
      var iso = S.ddmmyyToISO(vState.dateText);
      els.boardDatePicker.value = iso;
      els.bookDatePicker.value = iso;
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderSlotBoardForView(viewKey);
    });

    els.boardDatePicker.addEventListener('change', function () {
      var converted = S.isoToDDMMYY(els.boardDatePicker.value);
      if (converted) {
        applyDateChange(converted);
      }
    });

    els.bookDatePicker.addEventListener('change', function () {
      var converted = S.isoToDDMMYY(els.bookDatePicker.value);
      if (converted) {
        applyDateChange(converted);
      }
    });

    prevBtn.addEventListener('click', function () {
      var base = S.parseDDMMYY(vState.dateText)
        ? vState.dateText
        : S.formatDateDDMMYY(new Date());
      var prev = S.addDaysDDMMYY(base, -1);
      if (prev) {
        applyDateChange(prev);
      }
    });

    nextBtn.addEventListener('click', function () {
      var base = S.parseDDMMYY(vState.dateText)
        ? vState.dateText
        : S.formatDateDDMMYY(new Date());
      var next = S.addDaysDDMMYY(base, 1);
      if (next) {
        applyDateChange(next);
      }
    });

    todayBtn.addEventListener('click', function () {
      applyDateChange(S.formatDateDDMMYY(new Date()));
    });

    els.bookSlot.addEventListener('change', function () {
      vState.selectedSlot = els.bookSlot.value;
      els.fieldErrors.slot.textContent = '';
      els.bookSlot.removeAttribute('aria-invalid');
      renderSlotBoardForView(viewKey);
    });

    els.bookForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var now = new Date();
      var request = {
        patientName: els.bookName.value,
        phone: els.bookPhone.value,
        doctorId: els.bookDoctor.value,
        date: els.bookDateText.value,
        slot: els.bookSlot.value
      };

      var result = S.bookAppointment(request, state, { now: now });
      if (!result.ok) {
        renderFormErrors(viewKey, result.errors, result.error);
        return;
      }

      state.appointments = result.appointments;
      state.nextBookingSeq = result.nextBookingSeq;
      vState.doctorId = result.appointment.doctorId;
      vState.dateText = result.appointment.date;
      vState.selectedSlot = '';

      if (viewKey === 'patient') {
        state.patient.lookupQuery = result.appointment.bookingId;
        state.patient.hasSearched = true;
        dom.patientLookupInput.value = result.appointment.bookingId;
      }

      persist();

      els.bookName.value = '';
      els.bookPhone.value = '';
      clearFormErrors(viewKey);
      renderAll();

      var doc = S.findDoctorById(state.doctors, result.appointment.doctorId);
      showStatusBanner(
        'Confirmed ' +
          result.appointment.bookingId +
          ' for ' +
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

    resetBtn.addEventListener('click', function (event) {
      event.preventDefault();
      els.bookName.value = '';
      els.bookPhone.value = '';
      vState.selectedSlot = '';
      clearFormErrors(viewKey);
      renderAll();
      els.bookName.focus();
    });
  }

  // Bind Navigation & Global Controls
  dom.brandHomeBtn.addEventListener('click', function () {
    setActiveView('landing');
  });

  Array.prototype.forEach.call(dom.navButtons, function (btn) {
    btn.addEventListener('click', function () {
      setActiveView(btn.getAttribute('data-nav-view'));
    });
  });

  dom.enterPatientBtn.addEventListener('click', function () {
    setActiveView('patient');
  });

  dom.enterHospitalBtn.addEventListener('click', function () {
    setActiveView('hospital');
  });

  dom.themeToggleBtn.addEventListener('click', function () {
    var nextTheme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    persist();
  });

  dom.statusBannerClose.addEventListener('click', function () {
    dom.statusBanner.hidden = true;
  });

  // Bind Patient & Hospital Workspaces
  bindViewWorkspace('patient');
  bindViewWorkspace('hospital');

  // Patient Lookup Handlers
  dom.patientLookupForm.addEventListener('submit', function (event) {
    event.preventDefault();
    state.patient.lookupQuery = dom.patientLookupInput.value.trim();
    state.patient.hasSearched = true;
    renderPatientLookup();
  });

  dom.patientLookupClearBtn.addEventListener('click', function () {
    state.patient.lookupQuery = '';
    state.patient.hasSearched = false;
    dom.patientLookupInput.value = '';
    dom.patientLookupError.hidden = true;
    renderPatientLookup();
    dom.patientLookupInput.focus();
  });

  // Hospital Filters & Clear All
  dom.hospitalSearchInput.addEventListener('input', function () {
    state.hospital.search = dom.hospitalSearchInput.value;
    renderHospitalAppointmentsTable();
  });

  dom.hospitalFilterDoctor.addEventListener('change', function () {
    state.hospital.filterDoctorId = dom.hospitalFilterDoctor.value;
    renderHospitalAppointmentsTable();
  });

  Array.prototype.forEach.call(dom.hospitalScopeButtons, function (btn) {
    btn.addEventListener('click', function () {
      state.hospital.filterScope = btn.getAttribute('data-scope') || 'all';
      Array.prototype.forEach.call(dom.hospitalScopeButtons, function (other) {
        other.classList.toggle('is-active', other === btn);
      });
      renderHospitalAppointmentsTable();
    });
  });

  dom.hospitalEmptyResetBtn.addEventListener('click', function () {
    state.hospital.search = '';
    state.hospital.filterDoctorId = 'all';
    state.hospital.filterScope = 'all';
    dom.hospitalSearchInput.value = '';
    dom.hospitalFilterDoctor.value = 'all';
    Array.prototype.forEach.call(dom.hospitalScopeButtons, function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-scope') === 'all');
    });
    renderHospitalAppointmentsTable();
  });

  dom.hospitalLoadDemoBtn.addEventListener('click', function () {
    var now = new Date();
    state.appointments = S.buildDemoAppointments(state.doctors, now);
    state.nextBookingSeq = 1006;
    state.patient.dateText = S.getDefaultOpenDate(now);
    state.hospital.dateText = S.getDefaultOpenDate(now);
    persist();
    renderAll();
    showStatusBanner('Loaded sample Indian demo patients across all 3 clinic doctors.', false);
  });

  dom.hospitalClearAllBtn.addEventListener('click', function () {
    if (state.appointments.length === 0) {
      return;
    }
    openDialog(dom.clearAllDialog);
  });

  dom.confirmClearAllBtn.addEventListener('click', function () {
    state.appointments = [];
    state.patient.selectedSlot = '';
    state.hospital.selectedSlot = '';
    persist();
    closeDialogById('clear-all-dialog');
    renderAll();
    showStatusBanner('Cleared all scheduled appointments.', false);
  });

  // Reschedule Dialog Handlers
  function refreshRescheduleSlots() {
    populateSlotSelect(
      dom.rescheduleSlotSelect,
      dom.rescheduleDoctorSelect.value,
      dom.rescheduleDateText.value.trim(),
      dom.rescheduleSlotSelect.value,
      state.activeRescheduleId
    );
  }

  dom.rescheduleDoctorSelect.addEventListener('change', refreshRescheduleSlots);

  dom.rescheduleDateText.addEventListener('input', function () {
    dom.rescheduleDatePicker.value = S.ddmmyyToISO(
      dom.rescheduleDateText.value.trim()
    );
    refreshRescheduleSlots();
  });

  dom.rescheduleDatePicker.addEventListener('change', function () {
    var converted = S.isoToDDMMYY(dom.rescheduleDatePicker.value);
    if (converted) {
      dom.rescheduleDateText.value = converted;
      refreshRescheduleSlots();
    }
  });

  dom.rescheduleForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var result = S.rescheduleAppointment(
      dom.rescheduleIdInput.value,
      {
        doctorId: dom.rescheduleDoctorSelect.value,
        date: dom.rescheduleDateText.value,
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
    state.activeRescheduleId = null;
    if (state.activeView === 'patient') {
      state.patient.doctorId = result.appointment.doctorId;
      state.patient.dateText = result.appointment.date;
      state.patient.selectedSlot = '';
    } else if (state.activeView === 'hospital') {
      state.hospital.doctorId = result.appointment.doctorId;
      state.hospital.dateText = result.appointment.date;
      state.hospital.selectedSlot = '';
    }
    persist();
    closeDialogById('reschedule-dialog');
    renderAll();

    var doc = S.findDoctorById(state.doctors, result.appointment.doctorId);
    showStatusBanner(
      'Rescheduled ' +
        result.appointment.bookingId +
        ' (' +
        result.appointment.patientName +
        ') to ' +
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
      'Cancelled ' +
        (result.removed.bookingId || result.removed.id) +
        ' for ' +
        result.removed.patientName +
        ' on ' +
        S.formatReadableDate(result.removed.date) +
        ' at ' +
        S.formatSlotStart(result.removed.slot) +
        '. Slot is now Free.',
      false
    );
  });

  // Generic Close Dialog Buttons
  var closeBtns = document.querySelectorAll('[data-close-dialog]');
  Array.prototype.forEach.call(closeBtns, function (btn) {
    btn.addEventListener('click', function () {
      closeDialogById(btn.getAttribute('data-close-dialog'));
    });
  });

  // Initialize App
  applyTheme(state.theme);
  setActiveView(state.activeView);

  window.setInterval(function () {
    updateClockDisplays();
    renderLandingDoctors();
    renderHospitalKPIs();
    renderSlotBoardForView('patient');
    renderSlotBoardForView('hospital');
    renderPatientLookup();
    renderHospitalAppointmentsTable();
  }, 30000);
})();
