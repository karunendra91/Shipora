# Parcel email notifications

Shipora reuses `ParcelEmailService` and Spring Boot's `JavaMailSender`. Booking notifications go to the email address of the authenticated parcel creator; status notifications go to that same registered customer, never the assigned delivery agent. A notification failure is logged and reported through `emailSent` and `message` without changing the parcel operation result.

## Local Gmail SMTP setup

1. Enable 2-Step Verification on the Gmail account and create a Google App Password for Shipora. Do not use the account's normal password.
2. Set these environment variables in the same terminal that starts the backend:

   ```powershell
   $env:MAIL_ENABLED = "true"
   $env:MAIL_USERNAME = "your-google-account@gmail.com"
   $env:MAIL_PASSWORD = Read-Host "Gmail App Password"
   $env:FRONTEND_BASE_URL = "http://localhost:5500"
   ```

   The password prompt does not echo the value. Keep credentials out of source control and application configuration files. To disable notifications, set `MAIL_ENABLED` to `false`.
3. Start the frontend at the configured base URL and start the backend from `zip-parcel-spring-boot-backend`:

   ```powershell
   .\mvnw.cmd spring-boot:run
   ```

`MAIL_HOST` and `MAIL_PORT` can optionally override the defaults (`smtp.gmail.com:587`). SMTP uses authenticated STARTTLS and bounded connection/read/write timeouts. `FRONTEND_BASE_URL` is the frontend origin; the notification links point to `tracking.html?tracking=<tracking-number>`.

## Workflow checks

- Run the focused backend tests: `.\mvnw.cmd "-Dtest=ParcelEmailServiceTests,ParcelServiceTests" test`.
- With a configured Gmail App Password, book a parcel as a customer and verify `emailSent: true`, the booking confirmation, parcel information, and tracking link in the registered customer's inbox.
- Update the same parcel through the delivery-agent status API to `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, and `DELIVERED`; each successful transition sends a message with the prior/new status and update time. An admin status update uses the same service and notification path.
- Repeat an already-applied status request: the API rejects the unchanged transition and no second email is sent.
- To check SMTP-failure handling, temporarily use an invalid App Password. A successful parcel operation must still return with `emailSent: false`; restore the valid credential afterward.
