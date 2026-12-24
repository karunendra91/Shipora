(function () {
  'use strict';

  const TRACKING_STEPS = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

  function extractParcelList(data) {
    if (Array.isArray(data)) return data;
    const list = ZipParcelUtils.getValue(data, ZipParcelConfig.RESPONSE_FIELDS.parcels);
    if (Array.isArray(list)) return list;
    throw new Error('The backend parcel list response did not contain an array. Check the response envelope and RESPONSE_FIELDS.parcels in js/config.js.');
  }

  function renderProgress(status) {
    const normalized = String(status || '').toUpperCase();
    if (normalized === 'CANCELLED') return '<div class="cancelled-banner"><i class="bi bi-x-circle-fill me-2"></i>This parcel has been cancelled.</div>';
    const current = TRACKING_STEPS.indexOf(normalized);
    return '<div class="progress-track" aria-label="Parcel delivery progress">' + TRACKING_STEPS.map(function (step, index) {
      const complete = current >= index;
      const currentStep = current === index;
      return '<div class="progress-step' + (complete ? ' complete' : '') + (currentStep ? ' current' : '') + '"><span class="progress-dot">' + (complete && !currentStep ? '<i class="bi bi-check-lg"></i>' : (index + 1)) + '</span><small>' + ZipParcelUtils.escapeHtml(ZipParcelUtils.statusLabel(step)) + '</small></div>';
    }).join('') + '</div>';
  }

  function renderDetails(parcel) {
    if (!parcel || typeof parcel !== 'object') throw new Error('The backend returned an unexpected parcel response.');
    if (parcel.tracking) {
      const tracking = parcel.tracking;
      const history = Array.isArray(parcel.history) ? parcel.history : [];
      return '<section class="panel"><div class="parcel-summary"><div><span class="eyebrow mb-0">TRACKING NUMBER</span><div class="tracking-number">' + ZipParcelUtils.escapeHtml(tracking.trackingId || 'Not provided') + '</div></div>' + ZipParcelUtils.statusBadge(tracking.status) + '</div>' +
        (history.length ? '<div class="parcel-detail-grid">' + history.map(function (item) {
          return '<div class="detail-item"><span>' + ZipParcelUtils.escapeHtml(ZipParcelUtils.formatDate(item.createdAt)) + '</span><strong>' + ZipParcelUtils.escapeHtml(item.description || ZipParcelUtils.statusLabel(item.status)) + '</strong></div>';
        }).join('') + '</div>' : '') + '</section>';
    }
    const tracking = ZipParcelUtils.parcelField(parcel, 'trackingNumber');
    const status = ZipParcelUtils.parcelField(parcel, 'status');
    const details = [
      ['Sender', ZipParcelUtils.parcelField(parcel, 'senderName')],
      ['Pickup address', ZipParcelUtils.parcelField(parcel, 'senderAddress')],
      ['Sender phone', ZipParcelUtils.parcelField(parcel, 'senderPhone')],
      ['Recipient', ZipParcelUtils.parcelField(parcel, 'recipientName')],
      ['Delivery address', ZipParcelUtils.parcelField(parcel, 'recipientAddress')],
      ['Recipient phone', ZipParcelUtils.parcelField(parcel, 'recipientPhone')],
      ['Weight', ZipParcelUtils.parcelField(parcel, 'weightKg') == null ? null : ZipParcelUtils.parcelField(parcel, 'weightKg') + ' kg'],
      ['Created', ZipParcelUtils.formatDate(ZipParcelUtils.parcelField(parcel, 'createdAt'))]
    ];
    const id = ZipParcelUtils.parcelField(parcel, 'id');
    return '<section class="panel"><div class="parcel-summary"><div><span class="eyebrow mb-0">TRACKING NUMBER</span><div class="tracking-number">' + ZipParcelUtils.escapeHtml(tracking || 'Not provided') + (tracking ? ' <button class="btn btn-light btn-sm" type="button" data-copy="' + ZipParcelUtils.escapeHtml(tracking) + '" aria-label="Copy tracking number"><i class="bi bi-copy"></i></button>' : '') + '</div></div>' + ZipParcelUtils.statusBadge(status) + '</div>' +
      renderProgress(status) + '<div class="parcel-detail-grid">' + details.map(function (item) {
        return '<div class="detail-item"><span>' + ZipParcelUtils.escapeHtml(item[0]) + '</span><strong>' + ZipParcelUtils.escapeHtml(item[1] == null || item[1] === '' ? '—' : item[1]) + '</strong></div>';
      }).join('') + (id == null ? '' : '<div class="detail-item"><span>Parcel ID</span><strong>' + ZipParcelUtils.escapeHtml(id) + '</strong></div>') + '</div></section>';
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
      loadParcel(initialType, initialValue);
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const value = document.getElementById('lookup-value').value.trim();
      if (value) loadParcel(document.getElementById('lookup-type').value, value);
    });

    async function loadParcel(type, value) {
      const button = form.querySelector('[type="submit"]');
      ZipParcelUtils.setButtonLoading(button, true, 'Searching');
      result.innerHTML = '<div class="panel"><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></div>';
      try {
        const parcel = await lookup(type, value);
        result.innerHTML = renderDetails(parcel);
        const copy = result.querySelector('[data-copy]');
        if (copy) copy.addEventListener('click', async function () {
          try { await navigator.clipboard.writeText(copy.dataset.copy); ZipParcelUtils.showToast('Tracking number copied.', 'success'); }
          catch (error) { ZipParcelUtils.showToast('Could not access the clipboard. Copy the tracking number manually.', 'error'); }
        });
      } catch (error) {
        ZipParcelUtils.showAlert(result, error.message);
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
    renderProgress: renderProgress,
    initLookup: initLookup
  };
  document.addEventListener('DOMContentLoaded', function () {
    initLookup();
    initCreateForm();
  });
})();
