(function () {
  'use strict';

  function decodeJwt(token) {
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(part), function (char) {
        return '%' + ('00' + char.charCodeAt(0).toString(16)).slice(-2);
      }).join('')));
    } catch (error) {
      return null;
    }
  }

  function roleFrom(value) {
    if (!value) return '';
    if (Array.isArray(value)) return roleFrom(value[0]);
    if (typeof value === 'object') return roleFrom(value.authority || value.name || value.role);
    const text = String(value).toUpperCase();
    const match = text.match(/ADMIN|DELIVERY_AGENT|AGENT|CUSTOMER/);
    if (match && match[0] === 'AGENT') return 'DELIVERY_AGENT';
    return match ? match[0] : '';
  }

  function parseLoginResponse(data) {
    const fields = ZipParcelConfig.RESPONSE_FIELDS;
    const token = ZipParcelUtils.getValue(data, fields.token);
    if (typeof token !== 'string' || !token.trim()) {
      throw new Error('The login response did not contain a recognized JWT field. Check RESPONSE_FIELDS.token in js/config.js against the backend response.');
    }
    const user = ZipParcelUtils.getValue(data, fields.user) || data || {};
    const claims = decodeJwt(token) || {};
    const role = roleFrom(ZipParcelUtils.getValue(data, fields.role)) ||
      roleFrom(ZipParcelUtils.getValue(user, fields.role)) ||
      roleFrom(ZipParcelUtils.getValue(claims, fields.role)) ||
      roleFrom(ZipParcelUtils.getValue(claims, ['scope']));
    if (!role) {
      throw new Error('The login response and JWT did not include a recognized role. Configure RESPONSE_FIELDS.role in js/config.js to match the backend.');
    }
    return {
      token: token,
      user: {
        role: role,
        name: ZipParcelUtils.getValue(user, ['name', 'fullName', 'username']) ||
          ZipParcelUtils.getValue(data, ['name', 'fullName', 'username']) ||
          ZipParcelUtils.getValue(claims, ['name', 'fullName', 'preferred_username', 'sub']) || 'ZipParcel user',
        email: ZipParcelUtils.getValue(user, ['email']) || ZipParcelUtils.getValue(data, ['email']) || ZipParcelUtils.getValue(claims, ['email']) || ''
      }
    };
  }

  function session() {
    const token = sessionStorage.getItem(ZipParcelConfig.TOKEN_STORAGE_KEY);
    let user = null;
    try { user = JSON.parse(sessionStorage.getItem(ZipParcelConfig.USER_STORAGE_KEY) || 'null'); } catch (error) { user = null; }
    return token ? { token: token, user: user || {} } : null;
  }

  function landingPage(role) {
    if (role === 'ADMIN') return 'admin-operations.html';
    if (role === 'DELIVERY_AGENT') return 'operations.html';
    return 'dashboard.html';
  }

  function logout() {
    sessionStorage.removeItem(ZipParcelConfig.TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(ZipParcelConfig.USER_STORAGE_KEY);
    window.location.assign('login.html');
  }

  function injectShell(user, page) {
    const root = document.getElementById('app-shell');
    if (!root) return;
    const role = user.role || 'CUSTOMER';
    const name = user.name || 'ZipParcel user';
    const links = role === 'CUSTOMER'
      ? [['dashboard.html', 'bi-grid-1x2', 'My parcels'], ['create-parcel.html', 'bi-plus-square', 'Book a parcel'], ['tracking.html', 'bi-geo-alt', 'Track a parcel']]
      : [['operations.html', 'bi-box-seam', 'Parcel operations']];
    if (role === 'ADMIN') links[0][0] = 'admin-operations.html';
    const nav = links.map(function (item) {
      const current = page === item[0].replace('.html', '') || (page === 'admin-operations' && item[0] === 'admin-operations.html') || (page === 'operations' && item[0] === 'operations.html');
      return '<a class="sidebar-link' + (current ? ' active' : '') + '" href="' + item[0] + '"><i class="bi ' + item[1] + '"></i><span>' + item[2] + '</span></a>';
    }).join('');
    root.innerHTML = '<aside class="app-shell"><div class="sidebar-inner"><div class="sidebar-brand"><a class="brand brand-light" href="' + landingPage(role) + '"><span class="brand-mark"><i class="bi bi-box-seam-fill"></i></span> Shipora</a></div><div class="sidebar-label">WORKSPACE</div><nav class="sidebar-nav">' + nav + '</nav><button id="mobile-nav-toggle" class="mobile-nav-toggle d-lg-none" type="button" aria-label="Toggle navigation" aria-controls="mobile-nav-menu" aria-expanded="false"><i class="bi bi-list"></i></button><div id="mobile-nav-menu" class="mobile-nav-menu d-lg-none"><nav class="sidebar-nav" aria-label="Workspace navigation">' + nav + '</nav><div class="sidebar-bottom"><button class="sidebar-logout" data-logout><i class="bi bi-box-arrow-right"></i>Sign out</button></div></div><div class="sidebar-bottom"><div class="user-chip"><span class="user-avatar">' + ZipParcelUtils.escapeHtml(ZipParcelUtils.initials(name)) + '</span><span class="user-meta"><strong>' + ZipParcelUtils.escapeHtml(name) + '</strong><small>' + ZipParcelUtils.escapeHtml(role.replace(/_/g, ' ')) + '</small></span></div><button class="sidebar-logout" data-logout><i class="bi bi-box-arrow-right"></i>Sign out</button></div></div></aside>';
    root.querySelectorAll('[data-logout]').forEach(function (button) { button.addEventListener('click', logout); });
    const toggle = document.getElementById('mobile-nav-toggle');
    const menu = document.getElementById('mobile-nav-menu');
    function closeMobileNav() {
      menu.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.querySelector('i').className = 'bi bi-list';
    }
    toggle.addEventListener('click', function () {
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('i').className = 'bi ' + (open ? 'bi-x-lg' : 'bi-list');
    });
    menu.querySelectorAll('a').forEach(function (link) { link.addEventListener('click', closeMobileNav); });
    document.addEventListener('click', function (event) {
      if (menu.classList.contains('open') && !menu.contains(event.target) && !toggle.contains(event.target)) closeMobileNav();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menu.classList.contains('open')) {
        closeMobileNav();
        toggle.focus();
      }
    });
  }

  function guardPage() {
    const page = document.body.dataset.page;
    if (!page) return null;
    if (page === 'tracking') return session();
    const current = session();
    if (!current) {
      window.location.replace('login.html');
      return null;
    }
    const role = current.user.role;
    const required = page === 'dashboard' || page === 'create-parcel' ? ['CUSTOMER'] :
      (page === 'operations' ? ['DELIVERY_AGENT', 'ADMIN'] : (page === 'admin-operations' ? ['ADMIN'] : ['CUSTOMER', 'DELIVERY_AGENT', 'ADMIN']));
    if (!required.includes(role)) {
      window.location.replace(landingPage(role));
      return null;
    }
    if (page === 'operations' && role === 'ADMIN') {
      window.location.replace('admin-operations.html');
      return null;
    }
    injectShell(current.user, page);
    return current;
  }

  function initLogin() {
    const form = document.getElementById('login-form');
    if (!form) return;
    const current = session();
    if (current) { window.location.replace(landingPage(current.user.role)); return; }
    if (new URLSearchParams(location.search).get('reason') === 'expired') {
      ZipParcelUtils.showAlert(document.getElementById('page-alert'), 'Your session expired. Please sign in again.');
    }
    const toggle = document.querySelector('.password-toggle');
    if (toggle) toggle.addEventListener('click', function () {
      const field = form.elements.password;
      const show = field.type === 'password';
      field.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.innerHTML = '<i class="bi ' + (show ? 'bi-eye-slash' : 'bi-eye') + '"></i>';
    });
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const button = form.querySelector('[type="submit"]');
      ZipParcelValidation.clearErrors(form);
      const email = form.elements.email.value.trim();
      const password = form.elements.password.value;
      let valid = true;
      if (!email) { ZipParcelValidation.setFieldError(form, 'email', 'Enter your email address.'); valid = false; }
      if (!password) { ZipParcelValidation.setFieldError(form, 'password', 'Enter your password.'); valid = false; }
      if (!valid) return;
      ZipParcelUtils.setButtonLoading(button, true, 'Signing in');
      try {
        const result = await ZipParcelApi.login({ email: email, password: password });
        const parsed = parseLoginResponse(result);
        sessionStorage.setItem(ZipParcelConfig.TOKEN_STORAGE_KEY, parsed.token);
        sessionStorage.setItem(ZipParcelConfig.USER_STORAGE_KEY, JSON.stringify(parsed.user));
        window.location.assign(landingPage(parsed.user.role));
      } catch (error) {
        ZipParcelUtils.showAlert(document.getElementById('page-alert'), error.message);
        if (error instanceof ZipParcelApi.ApiError) ZipParcelValidation.applyBackendErrors(form, error.details);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });
  }

  function initRegister() {
    const form = document.getElementById('register-form');
    if (!form) return;
    if (session()) { window.location.replace(landingPage(session().user.role)); return; }
    const password = form.elements.password;
    const existingToggle = password && password.previousElementSibling;
    const toggleHost = password && password.parentElement;
    if (password && toggleHost && !toggleHost.querySelector('.password-toggle')) {
      password.insertAdjacentHTML('afterend', '<button class="btn btn-outline-secondary password-toggle" type="button" aria-label="Show password"><i class="bi bi-eye"></i></button>');
      const toggle = toggleHost.querySelector('.password-toggle');
      toggle.addEventListener('click', function () {
        const show = password.type === 'password';
        password.type = show ? 'text' : 'password';
        toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        toggle.innerHTML = '<i class="bi ' + (show ? 'bi-eye-slash' : 'bi-eye') + '"></i>';
      });
    }
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!ZipParcelValidation.validateForm(form)) return;
      const button = form.querySelector('[type="submit"]');
      ZipParcelUtils.setButtonLoading(button, true, 'Creating account');
      const payload = {
        name: form.elements.name.value.trim(),
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
        role: form.elements.role.value
      };
      try {
        await ZipParcelApi.register(payload);
        ZipParcelUtils.showAlert(document.getElementById('page-alert'), 'Your account was created. Sign in to continue.', 'success');
        window.setTimeout(function () { window.location.assign('login.html'); }, 1200);
      } catch (error) {
        ZipParcelUtils.showAlert(document.getElementById('page-alert'), error.message);
        if (error instanceof ZipParcelApi.ApiError) ZipParcelValidation.applyBackendErrors(form, error.details);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });
  }

  window.ZipParcelAuth = { session: session, logout: logout, landingPage: landingPage, parseLoginResponse: parseLoginResponse };
  document.addEventListener('DOMContentLoaded', function () {
    initLogin();
    initRegister();
    window.ZipParcelCurrentSession = guardPage();
  });
})();
