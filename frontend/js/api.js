(function () {
  'use strict';

  class ApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.name = 'ApiError';
      this.status = status || 0;
      this.details = details || null;
    }
  }

  function errorMessage(status, backendMessage) {
    if (backendMessage) return backendMessage;
    const messages = {
      400: 'The request could not be completed. Check the information and try again.',
      401: 'Your session has expired or is invalid. Please sign in again.',
      403: 'You do not have permission to perform this action.',
      404: 'The requested parcel or page could not be found.',
      409: 'This request conflicts with the current parcel state.',
      500: 'The server encountered an error. Please try again later.'
    };
    return messages[status] || (status ? 'The request failed (HTTP ' + status + ').' : 'Could not connect to the backend. Check that the server is running.');
  }

  async function request(path, options) {
    const settings = options || {};
    const headers = new Headers(settings.headers || {});
    const token = sessionStorage.getItem(ZipParcelConfig.TOKEN_STORAGE_KEY);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    if (settings.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const controller = new AbortController();
    const timeout = window.setTimeout(function () { controller.abort(); }, ZipParcelConfig.API_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(ZipParcelConfig.API_BASE_URL.replace(/\/$/, '') + path, {
        method: settings.method || 'GET',
        headers: headers,
        body: settings.body,
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === 'AbortError') throw new ApiError('The request timed out. Please try again.', 0);
      throw new ApiError('Could not connect to ' + ZipParcelConfig.API_BASE_URL + '. Confirm the backend is running and CORS allows this page origin.', 0);
    } finally {
      window.clearTimeout(timeout);
    }

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    const raw = await response.text();
    if (raw) {
      if (contentType.includes('application/json')) {
        try { data = JSON.parse(raw); } catch (error) { throw new ApiError('The backend returned malformed JSON.', response.status); }
      } else {
        data = raw;
      }
    }

    if (!response.ok) {
      const backendMessage = data && typeof data === 'object'
        ? ZipParcelUtils.getValue(data, ['message', 'error', 'detail', 'title'])
        : (typeof data === 'string' ? data : '');
      if (response.status === 401) {
        sessionStorage.removeItem(ZipParcelConfig.TOKEN_STORAGE_KEY);
        sessionStorage.removeItem(ZipParcelConfig.USER_STORAGE_KEY);
        if (document.body && document.body.dataset.page) window.location.assign('login.html?reason=expired');
      }
      throw new ApiError(errorMessage(response.status, backendMessage), response.status, data);
    }
    if (data && typeof data === 'object' && data.success === true && Object.prototype.hasOwnProperty.call(data, 'data')) {
      return data.data;
    }
    return data;
  }

  window.ZipParcelApi = {
    ApiError: ApiError,
    request: request,
    login: function (payload) { return request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }); },
    register: function (payload) { return request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }); },
    myParcels: function (page) { return request('/api/parcels/my?page=' + encodeURIComponent(page || 0) + '&size=' + ZipParcelConfig.PARCEL_PAGE_SIZE + '&sort=createdAt,desc'); },
    createParcel: function (payload) { return request('/api/parcels', { method: 'POST', body: JSON.stringify(payload) }); },
    parcelById: function (id) { return request('/api/parcels/' + encodeURIComponent(id)); },
    parcelByTracking: function (trackingNumber) { return request('/api/parcels/tracking/' + encodeURIComponent(trackingNumber)); },
    allParcels: function (page) { return request('/api/parcels?page=' + encodeURIComponent(page || 0) + '&size=' + ZipParcelConfig.PARCEL_PAGE_SIZE + '&sort=createdAt,desc'); },
    assignedParcels: function (page) { return request('/api/parcels/assigned?page=' + encodeURIComponent(page || 0) + '&size=' + ZipParcelConfig.PARCEL_PAGE_SIZE + '&sort=createdAt,desc'); },
    updateStatus: function (id, status) {
      return request('/api/parcels/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: JSON.stringify({ status: status }) });
    },
    listAgents: function (search) {
      var query = '/api/admin/agents';
      if (search) query += '?search=' + encodeURIComponent(search);
      return request(query);
    },
    createAgent: function (payload) { return request('/api/admin/agents', { method: 'POST', body: JSON.stringify(payload) }); },
    updateAgent: function (id, payload) { return request('/api/admin/agents/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(payload) }); },
    agentParcels: function (id, page) { return request('/api/admin/agents/' + encodeURIComponent(id) + '/parcels?page=' + encodeURIComponent(page || 0) + '&size=' + ZipParcelConfig.PARCEL_PAGE_SIZE + '&sort=createdAt,desc'); },
    assignParcel: function (parcelId, agentId) { return request('/api/admin/parcels/' + encodeURIComponent(parcelId) + '/assignment', { method: 'PUT', body: JSON.stringify({ agentId: agentId }) }); }
  };
})();
