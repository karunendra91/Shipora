package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel.ParcelStatus;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StreamUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class ParcelEmailService {
    private static final Logger log = LoggerFactory.getLogger(ParcelEmailService.class);
    private static final DateTimeFormatter DATE_FORMAT =
            DateTimeFormatter.ofPattern("MMM d, yyyy h:mm a z").withZone(ZoneId.systemDefault());

    private final ObjectProvider<JavaMailSender> mailSender;
    private final boolean enabled;
    private final String senderAddress;
    private final String frontendBaseUrl;

    public ParcelEmailService(
            ObjectProvider<JavaMailSender> mailSender,
            @Value("${app.mail.enabled:false}") boolean enabled,
            @Value("${spring.mail.username:}") String senderAddress,
            @Value("${app.frontend.base-url:http://localhost:5500}") String frontendBaseUrl
    ) {
        this.mailSender = mailSender;
        this.enabled = enabled;
        this.senderAddress = senderAddress;
        this.frontendBaseUrl = frontendBaseUrl;
    }

    public boolean sendBookingEmail(Parcel parcel, String customerName, String customerEmail) {
        Map<String, String> values = commonValues(parcel, customerName);
        values.put("{{STATUS_MESSAGE}}", "Your parcel booking has been confirmed.");
        values.put("{{DETAILS_LABEL}}", "Booking details");
        values.put("{{EVENT_DETAILS}}", rows(
                row("Booking date", formatDate(parcel.getCreatedAt())),
                row("Initial status", label(parcel.getStatus()))
        ));
        values.put("{{PARCEL_DETAILS}}", parcelDetails(parcel));
        return send(
                parcel,
                customerEmail,
                "Shipora - Your Parcel Booking is Confirmed!",
                "templates/email/booking-confirmation.html",
                values,
                "booking confirmation"
        );
    }

    public boolean sendStatusEmail(
            Parcel parcel,
            String customerName,
            String customerEmail,
            ParcelStatus previousStatus
    ) {
        ParcelStatus status = parcel.getStatus();
        Map<String, String> values = commonValues(parcel, customerName);
        values.put("{{STATUS_MESSAGE}}", statusMessage(status));
        values.put("{{DETAILS_LABEL}}", "Delivery details");
        values.put("{{EVENT_DETAILS}}", rows(
                row("Previous status", label(previousStatus)),
                row("Status update", formatDate(parcel.getUpdatedAt()))
        ));
        values.put("{{PARCEL_DETAILS}}", parcelDetails(parcel));
        return send(
                parcel,
                customerEmail,
                "Shipora - Parcel status update: " + parcel.getTrackingNumber(),
                "templates/email/status-" + status.name().toLowerCase().replace('_', '-') + ".html",
                values,
                "status update"
        );
    }

    private boolean send(
            Parcel parcel,
            String customerEmail,
            String subject,
            String templatePath,
            Map<String, String> values,
            String notificationType
    ) {
        if (!enabled) {
            log.debug("Email notifications are disabled; skipping {} for parcel {}", notificationType, parcel.getId());
            return false;
        }
        if (!StringUtils.hasText(customerEmail)) {
            log.warn("Could not send {} for parcel {} because the registered customer has no email address",
                    notificationType, parcel.getId());
            return false;
        }

        try {
            JavaMailSender sender = mailSender.getIfAvailable();
            if (sender == null) {
                log.warn("Could not send {} for parcel {} because JavaMailSender is unavailable",
                        notificationType, parcel.getId());
                return false;
            }
            String html = renderTemplate(templatePath, values);
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            if (StringUtils.hasText(senderAddress)) {
                helper.setFrom(senderAddress, "Shipora");
            }
            helper.setTo(customerEmail);
            helper.setSubject(subject);
            helper.setText(html, true);
            sender.send(message);
            return true;
        } catch (IOException | MessagingException | RuntimeException exception) {
            log.error("Failed to prepare or send {} for parcel {}", notificationType, parcel.getId(), exception);
            return false;
        }
    }

    private Map<String, String> commonValues(Parcel parcel, String customerName) {
        Map<String, String> values = new LinkedHashMap<>();
        values.put("{{CUSTOMER_NAME}}", escape(customerName));
        values.put("{{TRACKING_NUMBER}}", escape(parcel.getTrackingNumber()));
        values.put("{{STATUS}}", escape(label(parcel.getStatus())));
        values.put("{{TIMELINE}}", timeline(parcel.getStatus()));
        values.put("{{TRACKING_URL}}", escape(UriComponentsBuilder.fromUriString(frontendBaseUrl.replaceAll("/+$", ""))
                .path("/tracking.html")
                .queryParam("tracking", parcel.getTrackingNumber())
                .build()
                .encode()
                .toUriString()));
        return values;
    }

    private String renderTemplate(String templatePath, Map<String, String> values) throws IOException {
        String html;
        try (var input = new ClassPathResource(templatePath).getInputStream()) {
            html = StreamUtils.copyToString(input, StandardCharsets.UTF_8);
        }
        for (Map.Entry<String, String> value : values.entrySet()) {
            html = html.replace(value.getKey(), value.getValue());
        }
        return html;
    }

    private String parcelDetails(Parcel parcel) {
        return rows(
                row("Parcel ID", parcel.getId()),
                row("Sender", parcel.getSenderName()),
                row("Sender phone", parcel.getSenderPhone()),
                row("Pickup address", parcel.getSenderAddress()),
                row("Recipient", parcel.getRecipientName()),
                row("Recipient phone", parcel.getRecipientPhone()),
                row("Delivery address", parcel.getRecipientAddress()),
                row("Parcel weight", parcel.getWeightKg() + " kg")
        );
    }

    private String rows(String... rows) {
        return String.join("", rows);
    }

    private String row(String label, Object value) {
        return "<tr><td style=\"padding:9px 12px;color:#526174;border-bottom:1px solid #e8eef5;\">"
                + escape(label)
                + "</td><td style=\"padding:9px 12px;color:#173b63;font-weight:600;border-bottom:1px solid #e8eef5;\">"
                + escape(value)
                + "</td></tr>";
    }

    private String timeline(ParcelStatus status) {
        ParcelStatus[] steps = {
                ParcelStatus.BOOKED,
                ParcelStatus.PICKED_UP,
                ParcelStatus.IN_TRANSIT,
                ParcelStatus.OUT_FOR_DELIVERY,
                ParcelStatus.DELIVERED
        };
        StringBuilder html = new StringBuilder("<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"><tr>");
        int currentStep = status == ParcelStatus.CANCELLED ? -1 : status.ordinal();
        for (ParcelStatus step : steps) {
            int index = step.ordinal();
            String color = index < currentStep ? "#16a36a" : (index == currentStep ? "#2563eb" : "#cbd5e1");
            html.append("<td align=\"center\" style=\"width:20%;padding:8px 2px;color:")
                    .append(color)
                    .append(";font:600 11px Arial,sans-serif;\"><span style=\"display:block;width:12px;height:12px;margin:0 auto 6px;border-radius:50%;background:")
                    .append(color)
                    .append(";\"></span>")
                    .append(escape(label(step)))
                    .append("</td>");
        }
        return html.append("</tr></table>").toString();
    }

    private String statusMessage(ParcelStatus status) {
        return switch (status) {
            case BOOKED -> "Your parcel booking has been confirmed.";
            case PICKED_UP -> "Your parcel has been successfully picked up.";
            case IN_TRANSIT -> "Your parcel is currently in transit.";
            case OUT_FOR_DELIVERY -> "Your parcel is out for delivery and will arrive soon.";
            case DELIVERED -> "Your parcel has been successfully delivered!";
            case CANCELLED -> "Your parcel booking has been cancelled.";
        };
    }

    private String label(ParcelStatus status) {
        if (status == null) return "Unknown";
        String[] parts = status.name().toLowerCase().split("_");
        StringBuilder label = new StringBuilder();
        for (String part : parts) {
            if (!label.isEmpty()) label.append(' ');
            label.append(Character.toUpperCase(part.charAt(0))).append(part.substring(1));
        }
        return label.toString();
    }

    private String formatDate(java.time.Instant instant) {
        return instant == null ? "Not available" : DATE_FORMAT.format(instant);
    }

    private String escape(Object value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value.toString());
    }
}
