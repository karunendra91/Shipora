(function () {
  'use strict';

  const TRACKING_STEPS = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const TRACKING_POLL_INTERVAL = 10000;
  // Approximate remaining transit hours from the latest backend milestone; tune these values for carrier SLAs.
  const ETA_ESTIMATE_HOURS = Object.freeze({
    BOOKED: 72,
    PICKED_UP: 48,
    IN_TRANSIT: 24,
    OUT_FOR_DELIVERY: 6
  });
  let activeLookup = null;
  let currentParcel = null;
  let lookupVersion = 0;
  let pollTimer = null;
  let pollInFlight = false;
  let etaTimer = null;
  let activeEtaDeadline = null;

  function extractParcelList(data) {
    if (Array.isArray(data)) return data;
    const list = ZipParcelUtils.getValue(data, ZipParcelConfig.RESPONSE_FIELDS.parcels);
    if (Array.isArray(list)) return list;
    throw new Error('The backend parcel list response did not contain an array. Check the response envelope and RESPONSE_FIELDS.parcels in js/config.js.');
  }

  function normalizedStatus(status) {
    return String(status || '').toUpperCase();
  }

  function statusMessage(status) {
    const messages = {
      BOOKED: 'Your parcel booking is confirmed.',
      PICKED_UP: 'Your parcel has been picked up.',
      IN_TRANSIT: 'Your parcel is moving towards the destination.',
      OUT_FOR_DELIVERY: 'Your parcel is out for delivery and will arrive soon.',
      DELIVERED: 'Your parcel has been successfully delivered.',
      CANCELLED: 'This parcel has been cancelled.'
    };
    return messages[normalizedStatus(status)] || 'We are showing the latest status provided by the carrier.';
  }

  function renderScene(status) {
    const scenes = {
      BOOKED: '<svg class="tracking-art art-box" viewBox="0 0 220 140" role="img" aria-label="Parcel box"><ellipse cx="110" cy="122" rx="50" ry="8" fill="#bfd7f2"/><path d="m66 50 44-23 44 23-44 24z" fill="#f3bd72"/><path d="M66 50v48l44 24V74z" fill="#d9934e"/><path d="M154 50v48l-44 24V74z" fill="#e7a75d"/><path d="m88 39 44 23-22 12-44-24z" fill="#ffd797"/><path d="M108 74v47" stroke="#fff0d5" stroke-width="5"/><path d="m66 50 44 24 44-24" fill="none" stroke="#c9823c" stroke-width="2"/></svg>',
      PICKED_UP: '<svg class="tracking-art art-scooter" viewBox="0 0 240 140" role="img" aria-label="Delivery agent riding a scooter with a parcel"><ellipse cx="119" cy="122" rx="73" ry="7" fill="#bfd7f2"/><circle class="art-wheel" cx="73" cy="105" r="15" fill="#fff" stroke="#173b63" stroke-width="7"/><circle class="art-wheel" cx="169" cy="105" r="15" fill="#fff" stroke="#173b63" stroke-width="7"/><path d="M73 105h39l23-26h25l9 26h-33l-19-20-18 20" fill="none" stroke="#2563eb" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"/><path d="m159 79 11-22h17l8 7" fill="none" stroke="#173b63" stroke-linecap="round" stroke-width="5"/><circle cx="128" cy="32" r="13" fill="#f5be91"/><path d="M114 31a14 14 0 0 1 27-4h-24" fill="#2563eb"/><path d="m123 47 20 9 10 23-24 2-17-20z" fill="#f59e0b"/><path d="m126 51-18 20-18 5" fill="none" stroke="#f5be91" stroke-linecap="round" stroke-width="7"/><rect x="91" y="65" width="21" height="19" rx="3" fill="#d9934e" stroke="#fff" stroke-width="2"/><path d="m94 69 14 0m-7-3v13" stroke="#fff0d5" stroke-width="2"/></svg>',
      IN_TRANSIT: '<svg class="tracking-art art-truck" viewBox="0 0 240 140" role="img" aria-label="Parcel delivery truck"><ellipse cx="118" cy="121" rx="83" ry="8" fill="#bfd7f2"/><path d="M36 50h112v57H36z" rx="8" fill="#2563eb"/><path d="M148 68h34l22 24v15h-56z" fill="#173b63"/><path d="M161 75h17l15 16h-32z" fill="#d9edff"/><rect x="54" y="64" width="58" height="30" rx="3" fill="#e9f3ff"/><path d="m83 64 29 15-29 15z" fill="#d6e8ff"/><circle cx="70" cy="108" r="15" fill="#fff" stroke="#173b63" stroke-width="7"/><circle cx="176" cy="108" r="15" fill="#fff" stroke="#173b63" stroke-width="7"/><path d="M40 107h16m130 0h17" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/></svg>',
      OUT_FOR_DELIVERY: '<svg class="tracking-art art-scooter art-scooter-home" viewBox="0 0 240 140" role="img" aria-label="Delivery agent riding towards a home"><ellipse cx="112" cy="122" rx="83" ry="7" fill="#bfd7f2"/><path d="m174 55 27-22 27 22v47h-54z" fill="#d9edff" stroke="#2563eb" stroke-linejoin="round" stroke-width="4"/><path d="M168 56 201 29l33 27" fill="none" stroke="#173b63" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><rect x="195" y="72" width="14" height="30" rx="3" fill="#f59e0b"/><circle class="art-wheel" cx="56" cy="105" r="14" fill="#fff" stroke="#173b63" stroke-width="7"/><circle class="art-wheel" cx="145" cy="105" r="14" fill="#fff" stroke="#173b63" stroke-width="7"/><path d="M56 105h36l21-24h25l8 24h-27l-17-19-17 19" fill="none" stroke="#2563eb" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"/><circle cx="111" cy="36" r="12" fill="#f5be91"/><path d="M98 35a14 14 0 0 1 26-4h-23" fill="#2563eb"/><path d="m106 49 18 7 9 24-23 2-15-20z" fill="#f59e0b"/><rect x="89" y="67" width="19" height="17" rx="3" fill="#d9934e" stroke="#fff" stroke-width="2"/></svg>',
      DELIVERED: '<svg class="tracking-art art-delivered" viewBox="0 0 220 140" role="img" aria-label="Parcel delivered to a house"><ellipse cx="108" cy="123" rx="67" ry="7" fill="#c7e9d4"/><path d="m48 68 61-48 61 48v49H48z" fill="#e6f4ff" stroke="#2563eb" stroke-linejoin="round" stroke-width="4"/><path d="M38 68 109 13l71 55" fill="none" stroke="#173b63" stroke-linecap="round" stroke-linejoin="round" stroke-width="7"/><rect x="93" y="82" width="32" height="35" rx="3" fill="#d9934e"/><path d="m93 83 16 9 16-9m-16 9v25" fill="none" stroke="#ffdfa9" stroke-width="3"/><circle cx="166" cy="42" r="22" fill="#16a34a"/><path d="m155 42 8 8 15-17" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/></svg>',
      CANCELLED: '<svg class="tracking-art art-cancelled" viewBox="0 0 220 140" role="img" aria-label="Cancelled parcel"><ellipse cx="105" cy="122" rx="50" ry="7" fill="#f1c7ce"/><path d="m60 53 45-23 45 23-45 24z" fill="#f1c2a1"/><path d="M60 53v45l45 24V77z" fill="#dc9872"/><path d="M150 53v45l-45 24V77z" fill="#e6aa83"/><path d="m82 43 45 23-22 11-45-24z" fill="#ffdec6"/><circle cx="164" cy="48" r="21" fill="#dc2626"/><path d="m157 41 14 14m0-14-14 14" stroke="#fff" stroke-linecap="round" stroke-width="4"/></svg>'
    };
    return scenes[normalizedStatus(status)] || '<div class="tracking-art art-unknown" aria-hidden="true"><i class="bi bi-box-seam"></i></div>';
  }

  function renderStageIcon(status) {
    const icons = {
      BOOKED: '<i class="bi bi-box-seam-fill" aria-hidden="true"></i>',
      PICKED_UP: '<i class="bi bi-bicycle" aria-hidden="true"></i>',
      IN_TRANSIT: '<i class="bi bi-truck" aria-hidden="true"></i>',
      OUT_FOR_DELIVERY: '<i class="bi bi-house-door" aria-hidden="true"></i>',
      DELIVERED: '<i class="bi bi-check-lg" aria-hidden="true"></i>'
    };
    return icons[status] || '<i class="bi bi-circle" aria-hidden="true"></i>';
  }

  function renderVehicle(status) {
    if (status === 'PICKED_UP' || status === 'OUT_FOR_DELIVERY') {
      return '<svg viewBox="0 0 48 32" aria-hidden="true"><circle cx="11" cy="23" r="5" fill="#fff" stroke="currentColor" stroke-width="3"/><circle cx="37" cy="23" r="5" fill="#fff" stroke="currentColor" stroke-width="3"/><path d="M11 23h10l7-10h8l4 10H28l-6-8-5 8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><circle cx="27" cy="6" r="4" fill="#f5be91"/><path d="m23 11 8 3 3 7H23l-5-6z" fill="#f59e0b"/></svg>';
    }
    if (status === 'IN_TRANSIT') return '<i class="bi bi-truck" aria-hidden="true"></i>';
    return '<i class="bi bi-box-seam-fill" aria-hidden="true"></i>';
  }

  function renderJourney(status) {
    const normalized = normalizedStatus(status);
    const current = TRACKING_STEPS.indexOf(normalized);
    const cancelled = normalized === 'CANCELLED';
    const completedThrough = cancelled ? 0 : current;
    const visualIndex = Math.max(completedThrough, 0);
    const vehicleX = 10 + visualIndex * 20;
    const progress = visualIndex * 25;
    const steps = TRACKING_STEPS.map(function (step, index) {
      const complete = completedThrough >= index;
      const currentStep = current === index;
      const marker = currentStep
        ? renderStageIcon(step)
        : (complete ? '<i class="bi bi-check-lg" aria-hidden="true"></i>' : String(index + 1));
      return '<li class="journey-step' + (complete ? ' is-complete' : '') + (currentStep ? ' is-current' : '') + '" aria-current="' + (currentStep ? 'step' : 'false') + '">' +
        '<span class="journey-step-icon">' + marker + '</span><span class="journey-step-label">' + ZipParcelUtils.escapeHtml(ZipParcelUtils.statusLabel(step)) + '</span></li>';
    }).join('');
    const vehicle = current >= 0 && current < TRACKING_STEPS.length - 1
      ? '<span class="journey-vehicle" aria-label="' + ZipParcelUtils.escapeHtml(ZipParcelUtils.statusLabel(normalized)) + '">' + renderVehicle(normalized) + '</span>'
      : '';
    const journeyLabel = cancelled
      ? 'Parcel journey, cancelled after booking'
      : 'Parcel journey progress';
    return '<ol class="delivery-journey' + (cancelled ? ' is-cancelled' : '') + '" aria-label="' + journeyLabel + '" style="--journey-progress:' + progress + '%;--journey-progress-height:' + (visualIndex * 72) + 'px;--journey-current-x:' + vehicleX + '%;--journey-current-y:' + (visualIndex * 72) + 'px">' +
      '<li class="journey-rail" aria-hidden="true"><span class="journey-rail-progress"></span></li>' + steps + vehicle + '</ol>';
  }

  function formatDateTime(value) {
    if (!value) return 'Not available';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    }).format(date);
  }

  function estimateDelivery(parcel) {
    const status = normalizedStatus(ZipParcelUtils.parcelField(parcel, 'status'));
    const hours = ETA_ESTIMATE_HOURS[status];
    if (hours == null) return null;
    const createdAt = ZipParcelUtils.parcelField(parcel, 'createdAt');
    const updatedAt = ZipParcelUtils.getValue(parcel, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']);
    const baseTime = status === 'BOOKED' ? createdAt : (updatedAt || createdAt);
    if (!baseTime) return null;
    const timestamp = new Date(baseTime).getTime();
    return Number.isNaN(timestamp) ? null : new Date(timestamp + hours * 60 * 60 * 1000);
  }

  function renderEtaCard(parcel) {
    const status = normalizedStatus(ZipParcelUtils.parcelField(parcel, 'status'));
    const delivered = status === 'DELIVERED';
    const cancelled = status === 'CANCELLED';
    const eta = estimateDelivery(parcel);
    const updatedAt = ZipParcelUtils.getValue(parcel, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']);
    const safeStatus = TRACKING_STEPS.indexOf(status) >= 0 || cancelled
      ? status.toLowerCase().replace(/_/g, '-')
      : 'unknown';
    const dateText = eta
      ? new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(eta)
      : (delivered ? (updatedAt ? new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(updatedAt)) : 'Completed') :
        (cancelled ? 'Not applicable' : 'Unavailable'));
    const timeText = eta
      ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(eta)
      : (delivered && updatedAt ? 'Status updated at ' + new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(updatedAt)) :
        (cancelled ? 'Shipment cancelled' : 'Unavailable'));
    const dateLabel = delivered ? 'Delivery date' : 'Estimated date';
    const timeLabel = delivered ? 'Delivered at' : 'Estimated time';
    let illustration = renderVehicle(status);
    if (delivered) illustration = '<i class="bi bi-check-circle-fill" aria-hidden="true"></i>';
    if (cancelled) illustration = '<i class="bi bi-x-circle-fill" aria-hidden="true"></i>';
    const countdown = delivered || cancelled || !eta
      ? ''
      : '<div class="eta-countdown" data-eta-countdown aria-label="Estimated time remaining" aria-live="off"><div><strong data-eta-days>0</strong><span>Days</span></div><div><strong data-eta-hours>00</strong><span>Hours</span></div><div><strong data-eta-minutes>00</strong><span>Minutes</span></div><div><strong data-eta-seconds>00</strong><span>Seconds</span></div></div>';
    const outcome = delivered
      ? '<p class="eta-outcome eta-outcome-delivered" role="status"><i class="bi bi-check-circle-fill" aria-hidden="true"></i> Delivered successfully.</p>'
      : (cancelled
        ? '<p class="eta-outcome eta-outcome-cancelled" role="status"><i class="bi bi-x-circle-fill" aria-hidden="true"></i> No delivery estimate for a cancelled parcel.</p>'
        : (!eta ? '<p class="eta-outcome" role="status">An estimate will appear when booking timestamps are available.</p>' : '<p class="eta-delay" data-eta-delay hidden role="status">The estimated delivery time has passed. We are waiting for the next carrier update.</p>'));
    return '<section class="eta-card eta-status-' + safeStatus + '" aria-label="Estimated delivery">' +
      '<div class="eta-card-heading"><span class="eta-vehicle eta-vehicle-' + safeStatus + '">' + illustration + '</span><div class="eta-card-copy">' +
        '<span class="eyebrow mb-1">ESTIMATED DELIVERY · NOT GUARANTEED</span><h2>Estimated delivery</h2><p>Approximate timing based on the latest parcel status and booking timestamps.</p>' +
        '<span class="eta-status"><i class="bi bi-circle-fill" aria-hidden="true"></i>' + ZipParcelUtils.escapeHtml(ZipParcelUtils.statusLabel(status)) + '</span></div></div>' +
      '<div class="eta-card-time"><div class="eta-date-time"><div><span>' + dateLabel + '</span><strong data-eta-date>' + ZipParcelUtils.escapeHtml(dateText) + '</strong></div>' +
        '<div><span>' + timeLabel + '</span><strong data-eta-time>' + ZipParcelUtils.escapeHtml(timeText) + '</strong></div></div>' +
        (countdown ? '<div class="eta-countdown-wrap"><span class="eta-countdown-label">Time remaining</span>' + countdown + '</div>' : '') + outcome +
      '</div></section>';
  }

  function clearEtaTimer(resetDeadline) {
    if (etaTimer) window.clearInterval(etaTimer);
    etaTimer = null;
    if (resetDeadline) activeEtaDeadline = null;
  }

  function updateEtaCountdown(deadline) {
    const countdown = document.querySelector('[data-eta-countdown]');
    if (!countdown) return false;
    const milliseconds = deadline - Date.now();
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const values = {
      days: Math.floor(totalSeconds / 86400),
      hours: Math.floor((totalSeconds % 86400) / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60
    };
    Object.keys(values).forEach(function (unit) {
      const field = countdown.querySelector('[data-eta-' + unit + ']');
      if (field) field.textContent = unit === 'days' ? String(values[unit]) : String(values[unit]).padStart(2, '0');
    });
    const delay = document.querySelector('[data-eta-delay]');
    if (delay) delay.hidden = milliseconds > 0;
    countdown.setAttribute('aria-label', milliseconds > 0
      ? 'Estimated time remaining: ' + values.days + ' days, ' + values.hours + ' hours, ' + values.minutes + ' minutes'
      : 'Estimated delivery time has passed');
    return milliseconds > 0;
  }

  function startEtaCountdown(parcel) {
    const status = normalizedStatus(ZipParcelUtils.parcelField(parcel, 'status'));
    const eta = estimateDelivery(parcel);
    if (status === 'DELIVERED' || status === 'CANCELLED' || !eta) {
      clearEtaTimer(true);
      return;
    }
    const deadline = eta.getTime();
    if (activeEtaDeadline !== deadline) clearEtaTimer(false);
    activeEtaDeadline = deadline;
    if (updateEtaCountdown(deadline) && !etaTimer) {
      etaTimer = window.setInterval(function () {
        if (!updateEtaCountdown(deadline)) clearEtaTimer(false);
      }, 1000);
    }
  }

  function renderDetails(parcel, statusChanged) {
    if (!parcel || typeof parcel !== 'object') throw new Error('The backend returned an unexpected parcel response.');
    const nestedTracking = parcel.tracking && typeof parcel.tracking === 'object' ? parcel.tracking : null;
    const source = nestedTracking ? Object.assign({}, nestedTracking, parcel) : parcel;
    const tracking = ZipParcelUtils.parcelField(source, 'trackingNumber') ||
      ZipParcelUtils.getValue(nestedTracking, ['trackingId', 'trackingNumber']);
    const status = ZipParcelUtils.parcelField(source, 'status') || ZipParcelUtils.getValue(nestedTracking, ['status']);
    const normalized = normalizedStatus(status);
    const knownStatus = TRACKING_STEPS.indexOf(normalized) >= 0 || normalized === 'CANCELLED';
    const safeStatus = knownStatus ? normalized.toLowerCase().replace(/_/g, '-') : 'unknown';
    const createdAt = ZipParcelUtils.parcelField(source, 'createdAt');
    const updatedAt = ZipParcelUtils.getValue(source, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']);
    const details = [
      ['Sender', ZipParcelUtils.parcelField(source, 'senderName')],
      ['Sender phone', ZipParcelUtils.parcelField(source, 'senderPhone')],
      ['Pickup address', ZipParcelUtils.parcelField(source, 'senderAddress')],
      ['Recipient', ZipParcelUtils.parcelField(source, 'recipientName')],
      ['Recipient phone', ZipParcelUtils.parcelField(source, 'recipientPhone')],
      ['Delivery address', ZipParcelUtils.parcelField(source, 'recipientAddress')],
      ['Parcel weight', ZipParcelUtils.parcelField(source, 'weightKg') == null ? null : ZipParcelUtils.parcelField(source, 'weightKg') + ' kg'],
      ['Booking date', createdAt == null ? null : formatDateTime(createdAt)],
      ['Last status update', updatedAt == null ? null : formatDateTime(updatedAt)]
    ];
    const id = ZipParcelUtils.parcelField(source, 'id');
    const history = Array.isArray(parcel.history) ? parcel.history : [];
    const cancellation = normalized === 'CANCELLED'
      ? '<div class="tracking-cancellation"><span class="tracking-cancel-icon"><i class="bi bi-x-lg" aria-hidden="true"></i></span><div><strong>Shipment cancelled</strong><p class="mb-0">This parcel is no longer moving through the delivery network.</p></div></div>'
      : '';
    const confetti = normalized === 'DELIVERED'
      ? '<span class="delivery-confetti" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'
      : '';
    const currentLabel = knownStatus ? ZipParcelUtils.statusLabel(normalized) : ZipParcelUtils.statusLabel(status);
    return '<div class="tracking-result">' +
      '<section class="tracking-showcase tracking-status-' + safeStatus + (normalized === 'DELIVERED' ? ' is-delivered' : '') + (statusChanged ? ' tracking-status-changed' : '') + '" aria-live="polite">' +
        '<div class="tracking-showcase-copy"><span class="eyebrow mb-2">CURRENT SHIPMENT STATUS</span><h2 class="tracking-status-title">' + ZipParcelUtils.escapeHtml(currentLabel) + '</h2>' +
          '<p class="tracking-status-message">' + ZipParcelUtils.escapeHtml(statusMessage(status)) + '</p>' +
          '<div class="tracking-number-line"><span>Tracking number</span><strong>' + ZipParcelUtils.escapeHtml(tracking || 'Not provided') + '</strong>' +
          (tracking ? '<button class="btn btn-light btn-sm" type="button" data-copy="' + ZipParcelUtils.escapeHtml(tracking) + '" aria-label="Copy tracking number"><i class="bi bi-copy"></i></button>' : '') + '</div>' +
        '</div><div class="tracking-scene">' + renderScene(knownStatus ? normalized : '') + confetti + '</div>' +
      '</section>' +
      '<div class="eta-card-slot">' + renderEtaCard(source) + '</div>' +
      cancellation +
      '<section class="panel journey-panel"><div class="tracking-section-heading"><div><span class="eyebrow mb-1">DELIVERY JOURNEY</span><h2>Every step, clearly tracked</h2><span class="tracking-sync"><i class="bi bi-arrow-repeat" aria-hidden="true"></i> Live updates every 10 seconds</span></div><span class="status-badge">' + ZipParcelUtils.escapeHtml(currentLabel) + '</span></div>' +
        renderJourney(knownStatus ? normalized : '') +
      '</section>' +
      '<section class="panel tracking-details-panel"><div class="tracking-section-heading"><div><span class="eyebrow mb-1">PARCEL DETAILS</span><h2>Shipment information</h2></div></div>' +
        '<div class="parcel-detail-grid">' + details.map(function (item) {
          const updateAttribute = item[0] === 'Last status update' ? ' data-last-status-update' : '';
          return '<div class="detail-item"><span>' + ZipParcelUtils.escapeHtml(item[0]) + '</span><strong' + updateAttribute + '>' + ZipParcelUtils.escapeHtml(item[1] == null || item[1] === '' ? 'Not provided' : item[1]) + '</strong></div>';
        }).join('') + (id == null ? '' : '<div class="detail-item"><span>Parcel ID</span><strong>' + ZipParcelUtils.escapeHtml(id) + '</strong></div>') + '</div>' +
        (history.length ? '<div class="tracking-history"><h3>Status history</h3>' + history.map(function (item) {
          return '<div class="tracking-history-item"><time>' + ZipParcelUtils.escapeHtml(formatDateTime(item.createdAt)) + '</time><strong>' + ZipParcelUtils.escapeHtml(item.description || ZipParcelUtils.statusLabel(item.status)) + '</strong></div>';
        }).join('') + '</div>' : '') +
      '</section></div>';
  }

  async function lookup(type, value) {
    if (type === 'tracking') {
      const publicData = await ZipParcelApi.parcelByTracking(value);
      return publicData;
    }
    const booking = await ZipParcelApi.parcelById(value);
    return booking && booking.booking ? booking.booking : booking;
  }

  function initLookup() {
    const form = document.getElementById('parcel-lookup-form');
    if (!form) return;
    const result = document.getElementById('parcel-result');
    const params = new URLSearchParams(location.search);
    const initialType = params.has('id') ? 'id' : 'tracking';
    const initialValue = params.get(initialType);
    if (initialValue) {
      form.elements.namedItem('lookup-type').value = initialType;
      document.getElementById('lookup-value').value = initialValue;
      loadParcel(initialType, initialValue, false);
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const value = document.getElementById('lookup-value').value.trim();
      if (value) loadParcel(document.getElementById('lookup-type').value, value, true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && currentParcel && activeLookup) scheduleRefresh(0);
      if (document.visibilityState === 'visible' && currentParcel) startEtaCountdown(currentParcel);
      else {
        clearRefresh();
        clearEtaTimer(false);
      }
    });

    function clearRefresh() {
      if (pollTimer) window.clearTimeout(pollTimer);
      pollTimer = null;
    }

    function scheduleRefresh(delay) {
      clearRefresh();
      if (!activeLookup || !currentParcel || document.visibilityState !== 'visible') return;
      const status = normalizedStatus(ZipParcelUtils.parcelField(currentParcel, 'status'));
      if (status === 'DELIVERED' || status === 'CANCELLED') return;
      pollTimer = window.setTimeout(refreshParcel, delay == null ? TRACKING_POLL_INTERVAL : delay);
    }

    function updateVehiclePosition(previousStatus, nextStatus) {
      const vehicle = result.querySelector('.journey-vehicle');
      const journey = result.querySelector('.delivery-journey');
      const previousIndex = TRACKING_STEPS.indexOf(normalizedStatus(previousStatus));
      const nextIndex = TRACKING_STEPS.indexOf(normalizedStatus(nextStatus));
      if (!vehicle || !journey || previousIndex < 0 || nextIndex < 0 || nextIndex >= TRACKING_STEPS.length - 1) return;
      const mobile = window.matchMedia('(max-width: 575.98px)').matches;
      vehicle.style.transition = 'none';
      if (mobile) {
        vehicle.style.left = '18px';
        vehicle.style.top = (previousIndex * 72) + 'px';
      } else {
        vehicle.style.left = (10 + previousIndex * 20) + '%';
        vehicle.style.top = '1px';
      }
      vehicle.getBoundingClientRect();
      vehicle.style.transition = '';
      window.requestAnimationFrame(function () {
        if (mobile) vehicle.style.top = (nextIndex * 72) + 'px';
        else vehicle.style.left = (10 + nextIndex * 20) + '%';
      });
    }

    function bindCopyButton() {
      const copy = result.querySelector('[data-copy]');
      if (!copy) return;
      copy.addEventListener('click', async function () {
        try {
          await navigator.clipboard.writeText(copy.dataset.copy);
          ZipParcelUtils.showToast('Tracking number copied.', 'success');
        } catch (error) {
          ZipParcelUtils.showToast('Could not access the clipboard. Copy the tracking number manually.', 'error');
        }
      });
    }

    async function refreshParcel() {
      if (pollInFlight || !activeLookup || !currentParcel || document.visibilityState !== 'visible') return;
      pollInFlight = true;
      const lookupToRefresh = activeLookup;
      const version = lookupVersion;
      try {
        const updated = await lookup(lookupToRefresh.type, lookupToRefresh.value);
        if (version !== lookupVersion || lookupToRefresh !== activeLookup) return;
        const oldStatus = ZipParcelUtils.parcelField(currentParcel, 'status') || ZipParcelUtils.getValue(currentParcel.tracking, ['status']);
        const newStatus = ZipParcelUtils.parcelField(updated, 'status') || ZipParcelUtils.getValue(updated && updated.tracking, ['status']);
        const oldUpdatedAt = ZipParcelUtils.getValue(currentParcel, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']);
        const newUpdatedAt = ZipParcelUtils.getValue(updated, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']);
        const statusChanged = normalizedStatus(oldStatus) !== normalizedStatus(newStatus);
        const timestampChanged = oldUpdatedAt !== newUpdatedAt;
        currentParcel = updated;
        const lastUpdated = result.querySelector('[data-last-status-update]');
        if (!statusChanged) {
          if (lastUpdated) lastUpdated.textContent = newStatus == null ? 'Not available' : formatDateTime(ZipParcelUtils.getValue(updated, ['updatedAt', 'lastUpdatedAt', 'statusUpdatedAt']));
          if (timestampChanged) {
            const etaSlot = result.querySelector('.eta-card-slot');
            if (etaSlot) etaSlot.innerHTML = renderEtaCard(updated);
            startEtaCountdown(updated);
          }
          const warning = result.querySelector('.tracking-refresh-error');
          if (warning) warning.remove();
        } else {
          result.innerHTML = renderDetails(updated, true);
          updateVehiclePosition(oldStatus, newStatus);
          bindCopyButton();
          startEtaCountdown(updated);
        }
      } catch (error) {
        if (version !== lookupVersion) return;
        if (error instanceof ZipParcelApi.ApiError && error.status === 404) {
          currentParcel = null;
          clearRefresh();
          clearEtaTimer(true);
          ZipParcelUtils.showAlert(result, error.message);
          return;
        }
        let warning = result.querySelector('.tracking-refresh-error');
        if (!warning) {
          warning = document.createElement('div');
          warning.className = 'alert alert-warning tracking-refresh-error mb-0';
          warning.setAttribute('role', 'status');
          result.prepend(warning);
        }
        warning.textContent = 'Could not refresh parcel status. Showing the latest available information. ' + error.message;
      } finally {
        pollInFlight = false;
        scheduleRefresh();
      }
    }

    async function loadParcel(type, value, updateAddress) {
      clearRefresh();
      clearEtaTimer(true);
      lookupVersion += 1;
      const version = lookupVersion;
      activeLookup = { type: type, value: value };
      currentParcel = null;
      if (updateAddress) {
        const parameter = type === 'id' ? 'id' : 'tracking';
        history.replaceState(null, '', location.pathname + '?' + parameter + '=' + encodeURIComponent(value));
      }
      const button = form.querySelector('[type="submit"]');
      ZipParcelUtils.setButtonLoading(button, true, 'Searching');
      result.innerHTML = '<div class="panel"><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></div>';
      try {
        const parcel = await lookup(type, value);
        if (version !== lookupVersion) return;
        currentParcel = parcel;
        result.innerHTML = renderDetails(parcel);
        bindCopyButton();
        startEtaCountdown(parcel);
        scheduleRefresh();
      } catch (error) {
        if (version !== lookupVersion) return;
        ZipParcelUtils.showAlert(result, error.message);
        activeLookup = null;
        clearEtaTimer(true);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    }
  }

  function initCreateForm() {
    const form = document.getElementById('create-parcel-form');
    if (!form) return;
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const alertTarget = document.getElementById('form-alert');
      alertTarget.innerHTML = '';
      if (!ZipParcelValidation.validateForm(form)) return;
      const button = form.querySelector('[type="submit"]');
      let bookingSucceeded = false;
      const payload = {
        senderName: form.elements.senderName.value.trim(),
        senderPhone: form.elements.senderPhone.value.trim(),
        senderAddress: form.elements.senderAddress.value.trim(),
        recipientName: form.elements.recipientName.value.trim(),
        recipientPhone: form.elements.recipientPhone.value.trim(),
        recipientAddress: form.elements.recipientAddress.value.trim(),
        weightKg: Number(form.elements.weightKg.value)
      };
      ZipParcelUtils.setButtonLoading(button, true, 'Booking parcel');
      try {
        const created = await ZipParcelApi.createParcel(payload);
        bookingSucceeded = true;
        ZipParcelUtils.showOperationToast(created, 'booking');
        const booking = created && created.booking ? created.booking : created;
        const tracking = booking && typeof booking === 'object'
          ? (ZipParcelUtils.parcelField(booking, 'trackingNumber') || ZipParcelUtils.parcelField(booking, 'trackingId'))
          : null;
        const id = booking && typeof booking === 'object'
          ? (ZipParcelUtils.parcelField(booking, 'id') || ZipParcelUtils.getValue(booking, ['_id']))
          : null;
        window.setTimeout(function () {
          window.location.assign(tracking ? 'parcel-details.html?tracking=' + encodeURIComponent(tracking) :
            (id != null ? 'parcel-details.html?id=' + encodeURIComponent(id) : 'dashboard.html'));
        }, 3000);
      } catch (error) {
        const applied = error instanceof ZipParcelApi.ApiError && ZipParcelValidation.applyBackendErrors(form, error.details);
        if (!applied) ZipParcelUtils.showAlert(alertTarget, error.message);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
        if (bookingSucceeded) button.disabled = true;
      }
    });
  }

  window.ZipParcelParcel = {
    extractParcelList: extractParcelList,
    renderDetails: renderDetails,
    renderProgress: renderJourney,
    renderJourney: renderJourney,
    initLookup: initLookup
  };
  document.addEventListener('DOMContentLoaded', function () {
    initLookup();
    initCreateForm();
  });
})();
