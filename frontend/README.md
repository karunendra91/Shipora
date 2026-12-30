# Shipora Frontend

A static, responsive parcel delivery frontend for the Spring Boot API. It uses HTML5, CSS3, Bootstrap 5, Bootstrap Icons, and vanilla JavaScript.

Page layouts adapt from 320px mobile screens through desktop widths. Workspace navigation becomes a touch-friendly menu on tablets and smaller screens, while data tables remain horizontally scrollable when their columns need more room.

## Run

1. Start the Spring Boot backend on `http://localhost:1010`.
2. Serve this folder over HTTP, for example:
   ```powershell
   python -m http.server 5500
   ```
3. Open `http://localhost:5500/index.html`.

## Configuration

The API origin is set in `js/config.js`:

```js
API_BASE_URL: 'http://localhost:1010'
```

## Authentication

Login and registration use:

- `POST /api/auth/login`
- `POST /api/auth/register`

The access token from `accessToken` is stored in `sessionStorage` and attached as `Authorization: Bearer <token>`. This storage is not a XSS-safe security boundary. Browser session storage can be read by scripts running on the same origin. Frontend role checks improve navigation but the backend remains the security boundary.

## API integration

- Customer parcels: `GET /api/parcels/my`, `POST /api/parcels`
- Shared lookup: `GET /api/parcels/{id}`, `GET /api/parcels/tracking/{trackingNumber}`
- Shared/admin list: `GET /api/parcels`
- Agent assignments: `GET /api/parcels/assigned`, `PATCH /api/parcels/{id}/status`
- Agents: `GET/POST /api/admin/agents`, `PATCH /api/admin/agents/{id}`, `GET /api/admin/agents/{id}/parcels`
- Assignment: `PUT /api/admin/parcels/{parcelId}/assignment`

The customer tracking pages poll the existing parcel lookup every 10 seconds while visible. Their approximate delivery countdown is calculated from `createdAt`, `updatedAt`, and the current status in `js/parcel.js`; the configurable hour estimates are not guaranteed delivery times.

Pages:

- Public landing and login/registration: `index.html`, `login.html`, `register.html`
- Customer: `dashboard.html`, `create-parcel.html`, `parcel-details.html`, `tracking.html`
- Delivery agent: `operations.html`
- Administrator: `admin-operations.html`
