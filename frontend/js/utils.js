(function () {
  'use strict';

  const STATUS_LABELS = {
    BOOKED: 'Booked',
    PICKED_UP: 'Picked up',
    IN_TRANSIT: 'In transit',
    OUT_FOR_DELIVERY: 'Out for delivery',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
    });
  }

  function getValue(object, names) {
    if (!object || typeof object !== 'object') return undefined;
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(object, name) && object[name] != null) return object[name];
    }
    return undefined;
  }

  function parcelField(parcel, field) {
    const aliases = {
      id: ZipParcelConfig.RESPONSE_FIELDS.id,
      trackingNumber: ZipParcelConfig.RESPONSE_FIELDS.trackingNumber,
      status: ZipParcelConfig.RESPONSE_FIELDS.status,
      recipientName: ['recipientName'],
      recipientAddress: ['recipientAddress'],
      recipientPhone: ['recipientPhone'],
      senderName: ['senderName'],
      senderAddress: ['senderAddress'],
      senderPhone: ['senderPhone'],
      createdAt: ['createdAt', 'creationDate', 'createdDate'],
      weightKg: ['weightKg'],
      trackingId: ['trackingId'],
      parcel: ['parcelId', 'parcel'],
      pickupAddress: ['pickupAddressId'],
      deliveryAddress: ['deliveryAddressId']
    };
    return getValue(parcel, aliases[field] || [field]);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
  }

  function statusLabel(status) {
    const normalized = String(status || '').toUpperCase();
    return STATUS_LABELS[normalized] || (normalized ? normalized.replace(/_/g, ' ').toLowerCase().replace(/^\w/, function (c) { return c.toUpperCase(); }) : 'Unknown');
  }

  function statusBadge(status) {
    const normalized = String(status || '').toLowerCase();
    return '<span class="status-badge status-' + escapeHtml(normalized) + '">' + escapeHtml(statusLabel(status)) + '</span>';
  }

  function initials(name) {
    return String(name || 'Shipora').trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase();
  }

  function showToast(message, type, title) {
    const container = document.getElementById('toast-container');
    if (!container || !window.bootstrap) return;
    container.querySelectorAll('.toast').forEach(function (existing) {
      const instance = bootstrap.Toast.getInstance(existing);
      if (instance) instance.dispose();
      existing.remove();
    });

    const variant = type === 'warning' ? 'warning' : (type === 'error' ? 'error' : 'success');
    const toast = document.createElement('div');
    toast.className = 'toast align-items-center border-0 toast-' + variant + ' ' +
      (variant === 'warning' ? 'bg-warning text-dark' : (variant === 'error' ? 'bg-danger text-white' : 'bg-success text-white'));
    toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', variant === 'error' ? 'assertive' : 'polite');
    toast.setAttribute('aria-atomic', 'true');

    const body = document.createElement('div');
    body.className = 'toast-body';
    const icon = document.createElement('i');
    icon.className = 'toast-icon bi ' + (variant === 'success' ? 'bi-check-circle-fill' :
      (variant === 'warning' ? 'bi-exclamation-triangle-fill' : 'bi-exclamation-circle-fill'));
    icon.setAttribute('aria-hidden', 'true');
    const content = document.createElement('span');
    content.className = 'toast-message';
    if (title) {
      const heading = document.createElement('strong');
      heading.className = 'd-block';
      heading.textContent = title;
      content.appendChild(heading);
    }
    const text = document.createElement('span');
    text.textContent = message;
    content.appendChild(text);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn-close ms-auto' + (variant === 'warning' ? '' : ' btn-close-white');
    close.setAttribute('data-bs-dismiss', 'toast');
    close.setAttribute('aria-label', 'Close');
    body.appendChild(icon);
    body.appendChild(content);
    body.appendChild(close);
    toast.appendChild(body);
    container.appendChild(toast);
    const instance = bootstrap.Toast.getOrCreateInstance(toast, { delay: 5000 });
    toast.addEventListener('hidden.bs.toast', function () { toast.remove(); });
    instance.show();
  }

  function showOperationToast(response, operation) {
    const isBooking = operation === 'booking';
    const title = isBooking ? 'Parcel booked successfully' : 'Parcel status updated';
    const message = response && typeof response.message === 'string' && response.message.trim()
      ? response.message
      : '';
    if (response && typeof response === 'object' && response.emailSent === true) {
      showToast(isBooking
        ? 'Parcel booked successfully! A confirmation email has been sent to your registered email address.'
        : (message || 'The parcel status was updated and the customer email was sent.'), 'success', title);
    } else if (response && typeof response === 'object' && response.emailSent === false) {
      showToast(isBooking
        ? 'Your parcel has been booked successfully, but we could not send the confirmation email.'
        : (message || 'The parcel status was updated, but the customer email could not be sent.'),
      'warning', isBooking
        ? 'Booking succeeded, but email was not sent'
        : 'Status updated, but email was not sent');
    } else {
      showToast(isBooking ? 'Parcel booking completed successfully.' : 'Parcel status updated successfully.', 'success', title);
    }
  }

  function setButtonLoading(button, loading, text) {
    if (!button) return;
    const label = button.querySelector('.button-label');
    if (loading) {
      button.dataset.originalLabel = label ? label.innerHTML : button.innerHTML;
      button.disabled = true;
      if (label) label.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>' + escapeHtml(text || 'Please wait');
    } else {
      button.disabled = false;
      if (label && button.dataset.originalLabel) label.innerHTML = button.dataset.originalLabel;
      delete button.dataset.originalLabel;
    }
  }

  function showAlert(target, message, type) {
    if (!target) return;
    target.innerHTML = '<div class="alert alert-' + (type || 'danger') + '" role="alert">' + escapeHtml(message) + '</div>';
  }

  function showEmpty(target, title, message, action) {
    if (!target) return;
    target.innerHTML = '<div class="empty-state"><i class="bi bi-inbox"></i><h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(message) + '</p>' + (action || '') + '</div>';
  }

  function setYear() {
    document.querySelectorAll('[data-year]').forEach(function (item) { item.textContent = new Date().getFullYear(); });
  }

  window.ZipParcelUtils = {
    escapeHtml: escapeHtml,
    getValue: getValue,
    parcelField: parcelField,
    formatDate: formatDate,
    statusLabel: statusLabel,
    statusBadge: statusBadge,
    initials: initials,
    showToast: showToast,
    showOperationToast: showOperationToast,
    setButtonLoading: setButtonLoading,
    showAlert: showAlert,
    showEmpty: showEmpty,
    setYear: setYear
  };
  document.addEventListener('DOMContentLoaded', setYear);
})();
