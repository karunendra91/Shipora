(function () {
  'use strict';

  let selectedParcelId = null;
  let selectedAgentId = null;

  function unwrapList(response) {
    if (Array.isArray(response)) return response;
    if (response && Array.isArray(response.content)) return response.content;
    return [];
  }

  async function loadAgents(search) {
    const target = document.getElementById('agent-list');
    target.innerHTML = '<div class="skeleton-line"></div>';
    try {
      const agents = await ZipParcelApi.listAgents(search);
      if (!agents.length) {
        ZipParcelUtils.showEmpty(target, 'No delivery agents', 'Create a delivery agent using the form above.');
        return;
      }
      target.innerHTML = '<table class="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + agents.map(function (agent) {
        const id = agent.id;
        return '<tr><td>' + ZipParcelUtils.escapeHtml(agent.name || '—') + '</td><td>' + ZipParcelUtils.escapeHtml(agent.email || '—') + '</td><td>' + ZipParcelUtils.escapeHtml(agent.phoneNumber || '—') + '</td><td>' + (agent.active ? '<span class="status-badge status-delivered">Active</span>' : '<span class="status-badge status-cancelled">Inactive</span>') + '</td><td><div class="operations-actions"><button class="btn btn-light btn-sm" type="button" data-edit-agent="' + id + '" data-name="' + ZipParcelUtils.escapeHtml(agent.name || '') + '" data-phone="' + ZipParcelUtils.escapeHtml(agent.phoneNumber || '') + '" data-active="' + !!agent.active + '">Edit</button><button class="btn btn-outline-primary btn-sm" type="button" data-agent-status="' + id + '" data-active="' + !agent.active + '">' + (agent.active ? 'Deactivate' : 'Activate') + '</button></div></td></tr>';
      }).join('') + '</tbody></table>';

      target.querySelectorAll('[data-edit-agent]').forEach(function (button) {
        button.addEventListener('click', function () {
          selectedAgentId = button.dataset.editAgent;
          document.getElementById('edit-agent-id').value = selectedAgentId;
          document.getElementById('edit-agent-name').value = button.dataset.name;
          document.getElementById('edit-agent-phone').value = button.dataset.phone;
          document.getElementById('edit-agent-active').checked = button.dataset.active === 'true';
          document.getElementById('edit-agent-alert').innerHTML = '';
          bootstrap.Modal.getOrCreateInstance(document.getElementById('edit-agent-modal')).show();
        });
      });
      target.querySelectorAll('[data-agent-status]').forEach(function (button) {
        button.addEventListener('click', async function () {
          try {
            await ZipParcelApi.updateAgent(button.dataset.agentStatus, { active: button.dataset.active === 'true' });
            ZipParcelUtils.showToast('Agent status updated.', 'success');
            await loadAgents(document.getElementById('agent-search').value.trim());
          } catch (error) {
            ZipParcelUtils.showAlert(target, error.message);
          }
        });
      });
    } catch (error) {
      ZipParcelUtils.showAlert(target, error.message);
    }
  }

  async function loadBookings() {
    const target = document.getElementById('operations-list');
    target.innerHTML = '<div class="skeleton-line"></div>';
    try {
      const response = await ZipParcelApi.allParcels(0);
      const bookings = unwrapList(response);
      const statsTarget = document.getElementById('admin-stats');
      if (statsTarget) {
        const counts = { total: bookings.length, pending: 0, transit: 0, delivered: 0 };
        bookings.forEach(function (booking) {
          const status = String(booking.status || '').toUpperCase();
          if (status === 'BOOKED' || status === 'PICKED_UP') counts.pending += 1;
          if (['IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(status)) counts.transit += 1;
          if (status === 'DELIVERED') counts.delivered += 1;
        });
        statsTarget.innerHTML = [
          ['Total parcels', counts.total, 'bi-box-seam'],
          ['Pending deliveries', counts.pending, 'bi-hourglass-split'],
          ['In transit', counts.transit, 'bi-truck'],
          ['Completed', counts.delivered, 'bi-house-check']
        ].map(function (stat) {
          return '<article class="stat-card"><div class="stat-top"><span>' + stat[0] + '</span><span class="stat-icon"><i class="bi ' + stat[2] + '"></i></span></div><strong>' + stat[1] + '</strong></article>';
        }).join('');
      }
      if (!bookings.length) {
        ZipParcelUtils.showEmpty(target, 'No parcels found', 'Bookings will appear here after customers create them.');
        return;
      }
      target.innerHTML = '<table class="table"><thead><tr><th>Tracking</th><th>Recipient</th><th>Status</th><th>Created</th><th>Assignment</th></tr></thead><tbody>' + bookings.map(function (booking) {
        const id = booking.id;
        return '<tr><td><a class="tracking-link" href="parcel-details.html?tracking=' + encodeURIComponent(booking.trackingNumber || '') + '">' + ZipParcelUtils.escapeHtml(booking.trackingNumber || id || '—') + '</a></td><td>' + ZipParcelUtils.escapeHtml(booking.recipientName || '—') + '</td><td>' + ZipParcelUtils.statusBadge(booking.status) + '</td><td>' + ZipParcelUtils.formatDate(booking.createdAt) + '</td><td><button class="btn btn-outline-primary btn-sm" type="button" data-assign="' + id + '">Assign / reassign</button></td></tr>';
      }).join('') + '</tbody></table>';
      target.querySelectorAll('[data-assign]').forEach(function (button) {
        button.addEventListener('click', async function () {
          selectedParcelId = button.dataset.assign;
          try {
            const agents = (await ZipParcelApi.listAgents()).filter(function (agent) { return agent.active === true; });
            document.getElementById('assign-agent').innerHTML = agents.length
              ? agents.map(function (agent) { return '<option value="' + agent.id + '">' + ZipParcelUtils.escapeHtml(agent.name + ' (' + agent.email + ')') + '</option>'; }).join('')
              : '<option value="">No active agents available</option>';
            document.getElementById('assign-alert').innerHTML = '';
            bootstrap.Modal.getOrCreateInstance(document.getElementById('assign-modal')).show();
          } catch (error) {
            ZipParcelUtils.showAlert(target, error.message);
          }
        });
      });
    } catch (error) {
      ZipParcelUtils.showAlert(target, error.message);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const agentForm = document.getElementById('agent-form');
    if (!agentForm) return;

    agentForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      document.getElementById('agent-alert').innerHTML = '';
      if (!ZipParcelValidation.validateForm(agentForm)) return;
      const button = agentForm.querySelector('[type="submit"]');
      ZipParcelUtils.setButtonLoading(button, true, 'Adding agent');
      try {
        await ZipParcelApi.createAgent({
          name: document.getElementById('agent-name').value.trim(),
          email: document.getElementById('agent-email').value.trim(),
          phoneNumber: document.getElementById('agent-phone').value.trim(),
          password: document.getElementById('agent-password').value
        });
        agentForm.reset();
        ZipParcelValidation.clearErrors(agentForm);
        ZipParcelUtils.showToast('Delivery agent created.', 'success');
        await loadAgents();
      } catch (error) {
        const applied = error instanceof ZipParcelApi.ApiError &&
          ZipParcelValidation.applyBackendErrors(agentForm, error.details);
        if (!applied) ZipParcelUtils.showAlert(document.getElementById('agent-alert'), error.message);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });

    const search = document.getElementById('agent-search');
    search.addEventListener('input', function () {
      window.clearTimeout(search._timer);
      search._timer = window.setTimeout(function () { loadAgents(search.value.trim()); }, 300);
    });
    document.getElementById('agent-search-clear').addEventListener('click', function () {
      search.value = '';
      loadAgents();
    });

    document.getElementById('confirm-edit-agent').addEventListener('click', async function () {
      const button = this;
      ZipParcelUtils.setButtonLoading(button, true, 'Saving');
      try {
        await ZipParcelApi.updateAgent(selectedAgentId, {
          name: document.getElementById('edit-agent-name').value.trim(),
          phoneNumber: document.getElementById('edit-agent-phone').value.trim(),
          active: document.getElementById('edit-agent-active').checked
        });
        bootstrap.Modal.getOrCreateInstance(document.getElementById('edit-agent-modal')).hide();
        ZipParcelUtils.showToast('Delivery agent updated.', 'success');
        await loadAgents(search.value.trim());
      } catch (error) {
        ZipParcelUtils.showAlert(document.getElementById('edit-agent-alert'), error.message);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });

    document.getElementById('confirm-assignment').addEventListener('click', async function () {
      const button = this;
      const agentId = document.getElementById('assign-agent').value;
      if (!agentId) {
        ZipParcelUtils.showAlert(document.getElementById('assign-alert'), 'Select an active delivery agent.');
        return;
      }
      ZipParcelUtils.setButtonLoading(button, true, 'Assigning');
      try {
        await ZipParcelApi.assignParcel(selectedParcelId, Number(agentId));
        bootstrap.Modal.getOrCreateInstance(document.getElementById('assign-modal')).hide();
        ZipParcelUtils.showToast('Parcel assigned successfully.', 'success');
        await loadBookings();
      } catch (error) {
        ZipParcelUtils.showAlert(document.getElementById('assign-alert'), error.message);
      } finally {
        ZipParcelUtils.setButtonLoading(button, false);
      }
    });

    loadAgents();
    loadBookings();
  });
})();
