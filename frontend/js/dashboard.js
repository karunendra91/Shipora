(function () {
  'use strict';

  function initDashboard() {
    const listTarget = document.getElementById('parcel-list');
    const statsTarget = document.getElementById('parcel-stats');
    if (!listTarget || !statsTarget) return;
    ZipParcelApi.myParcels().then(function (response) {
      const parcels = ZipParcelParcel.extractParcelList(response);
      const counts = { total: parcels.length, booked: 0, transit: 0, delivered: 0 };
      parcels.forEach(function (parcel) {
        const status = String(ZipParcelUtils.parcelField(parcel, 'status') || '').toUpperCase();
        if (status === 'BOOKED') counts.booked += 1;
        if (['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(status)) counts.transit += 1;
        if (status === 'DELIVERED') counts.delivered += 1;
      });
      statsTarget.innerHTML = [
        ['Total parcels', counts.total, 'bi-box-seam'],
        ['Booked', counts.booked, 'bi-calendar-check'],
        ['In transit', counts.transit, 'bi-truck'],
        ['Delivered', counts.delivered, 'bi-house-check']
      ].map(function (stat) {
        return '<article class="stat-card"><div class="stat-top"><span>' + stat[0] + '</span><span class="stat-icon"><i class="bi ' + stat[2] + '"></i></span></div><strong>' + stat[1] + '</strong></article>';
      }).join('');
      if (!parcels.length) {
        ZipParcelUtils.showEmpty(listTarget, 'No parcels yet', 'Your parcel bookings will appear here once you create one.', '<a href="create-parcel.html" class="btn btn-primary btn-sm">Book your first parcel</a>');
        return;
      }
      listTarget.innerHTML = '<table class="table"><thead><tr><th>Tracking number</th><th>Recipient</th><th>Status</th><th>Booked</th><th></th></tr></thead><tbody>' + parcels.map(function (parcel) {
        const tracking = ZipParcelUtils.parcelField(parcel, 'trackingNumber') || ZipParcelUtils.parcelField(parcel, 'trackingId');
        const id = ZipParcelUtils.parcelField(parcel, 'id') || ZipParcelUtils.getValue(parcel, ['_id', 'bookingId']);
        const recipient = ZipParcelUtils.parcelField(parcel, 'recipientName');
        const lookup = tracking ? '?tracking=' + encodeURIComponent(tracking) : (id != null ? '?id=' + encodeURIComponent(id) : '');
        return '<tr><td><a class="tracking-link" href="parcel-details.html' + lookup + '">' + ZipParcelUtils.escapeHtml(tracking || (id == null ? '—' : 'Parcel ' + id)) + '</a></td><td>' + ZipParcelUtils.escapeHtml(recipient || '—') + '</td><td>' + ZipParcelUtils.statusBadge(ZipParcelUtils.parcelField(parcel, 'status')) + '</td><td>' + ZipParcelUtils.formatDate(ZipParcelUtils.parcelField(parcel, 'createdAt')) + '</td><td><a class="btn btn-light btn-sm" href="parcel-details.html' + lookup + '" aria-label="View parcel"><i class="bi bi-arrow-up-right"></i></a></td></tr>';
      }).join('') + '</tbody></table>';
    }).catch(function (error) {
      statsTarget.innerHTML = '';
      ZipParcelUtils.showAlert(listTarget, error.message);
    });
  }

  document.addEventListener('DOMContentLoaded', initDashboard);
})();
