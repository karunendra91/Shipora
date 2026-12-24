(function () {
  'use strict';

  const STATUS_FLOW = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  let pageIndex = 0;
  let lastPageCount = null;
  let pendingParcel = null;
  let pendingStatus = null;

  function responseList(response) {
    if (Array.isArray(response)) return { items: response, meta: response };
    const fields = ZipParcelConfig.RESPONSE_FIELDS.parcels;
    let envelope = response;
    for (let depth = 0; depth < 3 && envelope && !Array.isArray(envelope); depth += 1) {
      const items = ZipParcelUtils.getValue(envelope, fields);
      if (Array.isArray(items)) return { items: items, meta: envelope };
      envelope = ZipParcelUtils.getValue(envelope, ['data', 'page', 'result']);
    }
    if (Array.isArray(envelope)) return { items: envelope, meta: response };
    throw new Error('The backend parcel listing did not include a recognizable parcel array. Check RESPONSE_FIELDS.parcels in js/config.js.');
  }

  function pageMeta(response, fallbackMeta) {
    const sources = [response, fallbackMeta];
    let totalPages;
    let currentPage;
    let totalElements;
    for (const source of sources) {
      if (!source || typeof source !== 'object') continue;
      totalPages = totalPages == null ? ZipParcelUtils.getValue(source, ZipParcelConfig.RESPONSE_FIELDS.totalPages) : totalPages;
      currentPage = currentPage == null ? ZipParcelUtils.getValue(source, ZipParcelConfig.RESPONSE_FIELDS.pageNumber) : currentPage;
      totalElements = totalElements == null ? ZipParcelUtils.getValue(source, ZipParcelConfig.RESPONSE_FIELDS.totalElements) : totalElements;
    }
    return {
      totalPages: Number.isFinite(Number(totalPages)) ? Number(totalPages) : null,
      currentPage: Number.isFinite(Number(currentPage)) ? Number(currentPage) : pageIndex,
      totalElements: Number.isFinite(Number(totalElements)) ? Number(totalElements) : null
    };
  }

  function nextStatuses(status) {
    const current = String(status || '').toUpperCase();
    const index = STATUS_FLOW.indexOf(current);
    if (index < 0 || current === 'delivered') return [];
    return [STATUS_FLOW[index + 1]].filter(Boolean);
  }

  function renderOperationsRows(parcels) {
    if (!parcels.length) {
      return '<div class="empty-state"><i class="bi bi-inbox"></i><h3>No parcels found</h3><p>There are no parcels to show for this page or search.</p></div>';
    }
    return '<table class="table"><thead><tr><th>Parcel</th><th>Recipient</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>' + parcels.map(function (parcel) {
      const booking = parcel;
      const id = ZipParcelUtils.parcelField(parcel, 'id');
      const tracking = ZipParcelUtils.parcelField(parcel, 'trackingNumber');
      const status = ZipParcelUtils.parcelField(parcel, 'status');
      const choices = nextStatuses(status);
      const key = id == null ? '' : String(id);
      const primary = tracking || (id == null ? 'Reference unavailable' : 'Parcel ' + id);
      const recipient = ZipParcelUtils.parcelField(parcel, 'recipientName');
      return '<tr><td><a class="tracking-link" href="parcel-details.html?' + (tracking ? 'tracking=' + encodeURIComponent(tracking) : 'id=' + encodeURIComponent(id)) + '">' + ZipParcelUtils.escapeHtml(primary) + '</a><div class="small text-secondary mt-1">' + (tracking && id != null ? 'ID: ' + ZipParcelUtils.escapeHtml(id) : '') + '</div></td><td>' + ZipParcelUtils.escapeHtml(recipient || '—') + '</td><td>' + ZipParcelUtils.statusBadge(status) + '</td><td>' + ZipParcelUtils.formatDate(ZipParcelUtils.parcelField(booking, 'createdAt')) + '</td><td><div class="operations-actions"><a class="btn btn-light btn-sm" href="parcel-details.html?' + (tracking ? 'tracking=' + encodeURIComponent(tracking) : 'id=' + encodeURIComponent(id)) + '">Details</a>' + (key && choices.length ? '<button class="btn btn-outline-primary btn-sm" type="button" data-update-id="' + ZipParcelUtils.escapeHtml(key) + '" data-current-status="' + ZipParcelUtils.escapeHtml(status) + '" data-tracking="' + ZipParcelUtils.escapeHtml(tracking || '') + '">Update</button>' : '') + '</div></td></tr>';
    }).join('') + '</tbody></table>';
  }

  function renderPagination(meta, itemCount) {
    const target = document.getElementById('operations-pagination');
    if (!target) return;
    let totalPages = meta.totalPages;
    if (totalPages == null) totalPages = itemCount >= ZipParcelConfig.PARCEL_PAGE_SIZE ? pageIndex + 2 : pageIndex + 1;
    lastPageCount = totalPages;
    const current = Math.max(0, meta.currentPage);
    if (totalPages <= 1) { target.innerHTML = ''; return; }
    target.innerHTML = '<ul class="pagination pagination-sm mb-0"><li class="page-item' + (current <= 0 ? ' disabled' : '') + '"><button class="page-link" type="button" data-page="' + (current - 1) + '" ' + (current <= 0 ? 'disabled' : '') + '>Previous</button></li><li class="page-item disabled"><span class="page-link">Page ' + (current + 1) + ' of ' + totalPages + '</span></li><li class="page-item' + (current >= totalPages - 1 ? ' disabled' : '') + '"><button class="page-link" type="button" data-page="' + (current + 1) + '" ' + (current >= totalPages - 1 ? 'disabled' : '') + '>Next</button></li></ul>';
    target.querySelectorAll('[data-page]').forEach(function (button) {
      button.addEventListener('click', function () { pageIndex = Number(button.dataset.page); loadPage(); });
    });
  }

  async function loadPage() {
    const target = document.getElementById('operations-list');
    if (!target) return;
    target.innerHTML = '<div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div>';
    try {
      const role = ZipParcelAuth.session() && ZipParcelAuth.session().user.role;
      const response = role === 'DELIVERY_AGENT'
        ? await ZipParcelApi.assignedParcels(pageIndex)
        : await ZipParcelApi.allParcels(pageIndex);
      const result = responseList(response);
      const meta = pageMeta(response, result.meta);
      if (meta.totalPages != null && pageIndex >= meta.totalPages && pageIndex > 0) {
        pageIndex = meta.totalPages - 1;
        return loadPage();
      }
      target.innerHTML = renderOperationsRows(result.items);
      renderPagination(meta, result.items.length);
      bindUpdateButtons();
    } catch (error) {
      target.innerHTML = '';
      ZipParcelUtils.showAlert(target, error.message);
      document.getElementById('operations-pagination').innerHTML = '';
    }
  }

  function bindUpdateButtons() {
    document.querySelectorAll('[data-update-id]').forEach(function (button) {
      button.addEventListener('click', function () {
        const status = button.dataset.currentStatus;
        const choices = nextStatuses(status);
        if (!choices.length) { ZipParcelUtils.showToast('No valid next status is available.', 'error'); return; }
        pendingParcel = button.dataset.updateId;
        pendingStatus = choices[0];
        const displayTracking = button.dataset.tracking;
        document.getElementById('status-modal-body').innerHTML = '<p>Current status: ' + ZipParcelUtils.statusBadge(status) + '</p><label for="next-status" class="form-label">New status</label><select class="form-select" id="next-status">' + choices.map(function (choice) { return '<option value="' + choice + '">' + ZipParcelUtils.escapeHtml(ZipParcelUtils.statusLabel(choice)) + '</option>'; }).join('') + '</select>' + (displayTracking ? '<p class="small text-secondary mt-3 mb-0">Tracking number: ' + ZipParcelUtils.escapeHtml(displayTracking) + '</p>' : '') + '<div id="status-update-alert" class="mt-3"></div>';
        document.getElementById('next-status').addEventListener('change', function (event) { pendingStatus = event.target.value; });
        bootstrap.Modal.getOrCreateInstance(document.getElementById('status-modal')).show();
      });
    });
  }

  async function confirmUpdate() {
    if (!pendingParcel || !pendingStatus) return;
    const button = document.getElementById('confirm-status');
    ZipParcelUtils.setButtonLoading(button, true, 'Updating');
    try {
      const updated = await ZipParcelApi.updateStatus(pendingParcel, pendingStatus);
      bootstrap.Modal.getOrCreateInstance(document.getElementById('status-modal')).hide();
      ZipParcelUtils.showOperationToast(updated, 'status');
      pendingParcel = null;
      pendingStatus = null;
      await loadPage();
    } catch (error) {
      const alert = document.getElementById('status-update-alert');
      if (alert) ZipParcelUtils.showAlert(alert, error.message);
      else ZipParcelUtils.showToast(error.message, 'error');
    } finally {
      ZipParcelUtils.setButtonLoading(button, false);
    }
  }

  function initSearch() {
    const form = document.getElementById('operations-search');
    const clear = document.getElementById('clear-search');
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const value = document.getElementById('search-value').value.trim();
      if (!value) return;
      const button = form.querySelector('[type="submit"]');
      ZipParcelUtils.setButtonLoading(button, true, 'Searching');
      const target = document.getElementById('operations-list');
      target.innerHTML = '<div class="skeleton-line"></div><div class="skeleton-line"></div>';
      document.getElementById('operations-pagination').innerHTML = '';
      try {
        const type = document.getElementById('search-type').value;
        const parcel = type === 'id' ? await ZipParcelApi.parcelById(value) : await ZipParcelApi.parcelByTracking(value);
        target.innerHTML = renderOperationsRows([parcel]);
        bindUpdateButtons();
      } catch (error) {
        target.innerHTML = '';
        ZipParcelUtils.showAlert(target, error.message);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });
    clear.addEventListener('click', function () {
      form.reset();
      pageIndex = 0;
      loadPage();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('operations-list')) return;
    document.getElementById('confirm-status').addEventListener('click', confirmUpdate);
    initSearch();
    loadPage();
  });
})();
