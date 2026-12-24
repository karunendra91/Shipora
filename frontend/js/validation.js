(function () {
  'use strict';

  function clearErrors(form) {
    form.querySelectorAll('.is-invalid').forEach(function (field) {
      field.classList.remove('is-invalid');
      const feedback = field.parentElement.querySelector('.invalid-feedback') || field.nextElementSibling;
      if (feedback && feedback.classList.contains('invalid-feedback')) feedback.textContent = '';
    });
    form.querySelectorAll('[data-field-error]').forEach(function (node) { node.remove(); });
  }

  function setFieldError(form, fieldName, message) {
    const field = form.elements.namedItem(fieldName);
    if (!field || !message) return false;
    field.classList.add('is-invalid');
    let feedback = field.parentElement.querySelector('.invalid-feedback');
    if (!feedback && field.nextElementSibling && field.nextElementSibling.classList.contains('invalid-feedback')) feedback = field.nextElementSibling;
    if (!feedback) {
      feedback = document.createElement('div');
      feedback.className = 'invalid-feedback d-block';
      feedback.dataset.fieldError = 'true';
      field.insertAdjacentElement('afterend', feedback);
    }
    feedback.textContent = message;
    return true;
  }

  function applyBackendErrors(form, details) {
    const errors = details && (details.errors || details.fieldErrors || details.violations);
    if (!errors) return false;
    let applied = false;
    if (Array.isArray(errors)) {
      errors.forEach(function (item) {
        const key = item.field || item.propertyPath || item.name;
        const message = item.defaultMessage || item.message || item.error;
        if (key && setFieldError(form, key, message)) applied = true;
      });
    } else if (typeof errors === 'object') {
      Object.keys(errors).forEach(function (key) {
        const value = errors[key];
        const message = Array.isArray(value) ? value.join(', ') : (typeof value === 'string' ? value : value && value.message);
        if (setFieldError(form, key, message)) applied = true;
      });
    }
    return applied;
  }

  function validateForm(form) {
    clearErrors(form);
    let valid = true;
    Array.from(form.elements).forEach(function (field) {
      if (!field.name || field.disabled || field.type === 'button' || field.type === 'submit') return;
      const value = String(field.value || '').trim();
      let message = '';
      if (field.required && !value) message = 'This field is required.';
      else if (field.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) message = 'Enter a valid email address.';
      else if (field.type === 'tel' && value && !/^[+()\d\s-]{7,20}$/.test(value)) message = 'Enter a valid phone number.';
      else if (field.type === 'number' && value && (!Number.isFinite(Number(value)) || Number(value) <= 0)) message = 'Enter a number greater than zero.';
      else if (field.minLength > 0 && value.length < field.minLength) message = 'Use at least ' + field.minLength + ' characters.';
      if (message) {
        setFieldError(form, field.name, message);
        valid = false;
      }
    });
    return valid;
  }

  window.ZipParcelValidation = { clearErrors: clearErrors, setFieldError: setFieldError, applyBackendErrors: applyBackendErrors, validateForm: validateForm };
})();
