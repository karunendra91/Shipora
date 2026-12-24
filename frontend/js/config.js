/* Edit API_BASE_URL when the Spring Boot backend runs on another host or port. */
window.ZipParcelConfig = Object.freeze({
  API_BASE_URL: 'http://localhost:1010',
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
