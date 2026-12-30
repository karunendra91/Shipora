/* Set window.ZIP_PARCEL_API_BASE_URL before this script loads to point a deployment at the public backend origin. */
window.ZipParcelConfig = Object.freeze({
  API_BASE_URL: (window.ZIP_PARCEL_API_BASE_URL || 'http://localhost:1010').replace(/\/$/, ''),
  API_TIMEOUT_MS: 15000,
  TOKEN_STORAGE_KEY: 'zipparcel.jwt',
  USER_STORAGE_KEY: 'zipparcel.user',
  PARCEL_PAGE_SIZE: 20,
  /* Response aliases are read-only compatibility fallbacks; request bodies stay exact. */
  RESPONSE_FIELDS: Object.freeze({
    token: ['token', 'jwt', 'accessToken', 'access_token'],
    user: ['user', 'account', 'principal'],
    role: ['role', 'userRole', 'authorities'],
    id: ['id', 'parcelId'],
    trackingNumber: ['trackingNumber', 'trackingNo', 'trackingId'],
    status: ['status', 'parcelStatus'],
    parcels: ['content', 'items', 'parcels', 'data', 'results'],
    totalPages: ['totalPages', 'pages'],
    pageNumber: ['number', 'page', 'pageNumber'],
    totalElements: ['totalElements', 'totalItems', 'count']
  })
});
