# Shipora

Shipora is a parcel delivery management system with a Spring Boot REST API and a static HTML/CSS/JavaScript frontend.

It supports customer parcel booking and tracking, delivery-agent parcel operations, and administrator parcel assignment and agent management.

## Technology

- **Backend:** Java 21, Spring Boot 4.1.3, Spring Security, Spring Data JPA, JWT
- **Database:** MySQL
- **Frontend:** HTML5, CSS3, Bootstrap 5, Bootstrap Icons, vanilla JavaScript
- **Build/test:** Maven Wrapper
- **API documentation:** SpringDoc OpenAPI/Swagger UI

## Project structure

```text
Shipora/
|-- frontend/
|   |-- *.html                 Public, customer, agent, and admin pages
|   |-- css/                   Shared and responsive styling
|   |-- js/config.js           API origin and frontend storage settings
|   |-- js/api.js              REST API and authentication helpers
|   `-- js/                    Page, authentication, and validation logic
`-- zip-parcel-spring-boot-backend/
    |-- src/main/java/...      Controllers, services, entities, security, and DTOs
    |-- src/main/resources/    Application configuration
    `-- src/test/java/...      Backend tests
```

## Requirements

- Java 21
- Maven Wrapper included in the backend project
- MySQL 8 or a compatible MySQL server
- A browser
- Python 3 or another static HTTP server for the frontend

## Database setup

Create the MySQL database:

```sql
CREATE DATABASE zip_parcel;
```

The backend uses JPA with `spring.jpa.hibernate.ddl-auto=update`, so it creates and updates the application tables when it starts.

Default local database settings are:

```text
URL:      jdbc:mysql://localhost:3306/zip_parcel?sslMode=DISABLED
Username: root
Password: root
```

Override these values with the environment variables described below.

## Configuration

The backend can be run with the provided defaults for local development, but a private JWT secret and external mail credentials should be supplied through environment variables.

### Windows PowerShell

```powershell
$env:DB_URL = "jdbc:mysql://localhost:3306/zip_parcel?sslMode=DISABLED"
$env:DB_USERNAME = "root"
$env:DB_PASSWORD = "your-mysql-password"
$env:JWT_SECRET = "replace-with-a-long-random-secret-key"

# Optional SMTP configuration
$env:MAIL_HOST = "smtp.gmail.com"
$env:MAIL_PORT = "587"
$env:MAIL_USERNAME = "your-email@example.com"
$env:MAIL_PASSWORD = "your-app-password"
```

Environment variables in `application.properties`:

| Variable | Purpose | Default |
|---|---|---|
| `DB_URL` | MySQL JDBC URL | Local `zip_parcel` database |
| `DB_USERNAME` | Database username | `root` |
| `DB_PASSWORD` | Database password | `root` |
| `JWT_SECRET` | JWT signing secret | Development-only placeholder |
| `MAIL_HOST` | SMTP server | `smtp.gmail.com` |
| `MAIL_PORT` | SMTP port | `587` |
| `MAIL_USERNAME` | SMTP username | Empty |
| `MAIL_PASSWORD` | SMTP password/app password | Empty |

The JWT secret should contain enough entropy for a production deployment. The application currently uses JWT access tokens with a one-hour lifetime.

The frontend API origin is configured in [frontend/js/config.js](/E:/PROJECT/Shipora/frontend/js/config.js):

```javascript
API_BASE_URL: (window.ZIP_PARCEL_API_BASE_URL || '').replace(/\/$/, '')
```

The default API origin is `http://localhost:1010` for local development. For a deployed frontend, set `window.ZIP_PARCEL_API_BASE_URL` to the public backend origin before `js/config.js` loads. Keep the frontend origin in the backend CORS configuration (`CORS_ALLOWED_ORIGINS`).

## Run the application

### 1. Start MySQL

Ensure MySQL is running and the `zip_parcel` database exists.

### 2. Start the backend

From the project root:

```powershell
Set-Location .\zip-parcel-spring-boot-backend
.\mvnw.cmd spring-boot:run
```

The API runs at `http://localhost:1010`.

Useful backend URLs:

- Swagger UI: `http://localhost:1010/swagger-ui.html`
- OpenAPI JSON: `http://localhost:1010/v3/api-docs`
- Health endpoint: `http://localhost:1010/actuator/health`

### 3. Start the frontend

Open a second PowerShell terminal:

```powershell
Set-Location .\frontend
python -m http.server 5500
```

Open `http://localhost:5500/index.html`.

The backend currently permits frontend origins on ports `5500` and `5501`, for both `localhost` and `127.0.0.1`.

## Authentication and roles

The API uses bearer JWT authentication. On successful login or registration, the frontend stores the token and user data in browser `sessionStorage` and sends:

```text
Authorization: Bearer <token>
```

Supported roles:

| Role | Main responsibilities |
|---|---|
| `CUSTOMER` | Register, log in, book parcels, view owned parcels, and track owned parcels |
| `DELIVERY_AGENT` | View assigned parcels and advance valid parcel statuses |
| `ADMIN` | Create/update agents, view parcels, assign agents, and update statuses |

Public registration accepts `CUSTOMER` or `ADMIN` roles. Delivery agents are created by an administrator through `POST /api/admin/agents`.

Frontend role checks control navigation, but Spring Security remains the authorization boundary.

## Parcel workflow

A parcel starts in `BOOKED` status. Valid transitions are:

```text
BOOKED -> PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED
                     \-> CANCELLED
```

`CANCELLED` and `DELIVERED` are terminal states. Agents may update only parcels assigned to them. Administrators may update any parcel.

The service generates a unique tracking number with the `ZP` prefix. Booking and status changes attempt to send an email notification when SMTP is configured.

## Main REST endpoints

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| `POST` | `/api/auth/register` | Public |
| `POST` | `/api/auth/login` | Public |

### Parcels

| Method | Endpoint | Access |
|---|---|---|
| `POST` | `/api/parcels` | Customer/Admin |
| `GET` | `/api/parcels/my?page=0&size=20&sort=createdAt,desc` | Customer |
| `GET` | `/api/parcels/assigned?page=0&size=20&sort=createdAt,desc` | Delivery agent |
| `GET` | `/api/parcels` | Customer, agent, or admin |
| `GET` | `/api/parcels/{parcelId}` | Role-aware parcel lookup |
| `GET` | `/api/parcels/tracking/{trackingNumber}` | Role-aware tracking lookup |
| `PATCH` | `/api/parcels/{parcelId}/status` | Assigned agent or admin |

Example status request:

```json
{
  "status": "PICKED_UP"
}
```

### Agent and assignment administration

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/admin/agents?search=name-or-email` | Admin |
| `POST` | `/api/admin/agents` | Admin |
| `PATCH` | `/api/admin/agents/{id}` | Admin |
| `GET` | `/api/admin/agents/{id}/parcels` | Admin |
| `PUT` | `/api/admin/parcels/{parcelId}/assignment` | Admin |

Example assignment request:

```json
{
  "agentId": 12
}
```

## Frontend pages

| Page | Purpose |
|---|---|
| `index.html` | Public landing page |
| `login.html`, `register.html` | Authentication |
| `dashboard.html` | Customer parcel overview |
| `create-parcel.html` | Customer booking form |
| `parcel-details.html` | Parcel details and role-aware lookup |
| `tracking.html` | Public-facing tracking page layout |
| `operations.html` | Delivery-agent assigned parcels |
| `admin-operations.html` | Agent management and parcel assignment |

## Tests

Run the backend test suite:

```powershell
cd .\zip-parcel-spring-boot-backend
.\mvnw.cmd test
```

Test reports are written under `target/surefire-reports/`.

## Troubleshooting

- **Frontend cannot call the API:** confirm the backend is on port `1010` and `API_BASE_URL` matches it.
- **CORS errors:** serve the frontend from an allowed origin such as `http://localhost:5500`.
- **Database connection failure:** verify MySQL is running, the database exists, and `DB_*` variables are correct.
- **401 Unauthorized:** sign in again; JWTs expire after one hour.
- **403 Forbidden:** the account role or parcel assignment is not allowed for the operation.
- **Email not sent:** set valid SMTP environment variables. Mail configuration failures do not prevent parcel creation or status updates.
- **Port already in use:** stop the existing process or change `server.port` in `application.properties`.
