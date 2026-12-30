package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel.ParcelStatus;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.UserRole;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service.ParcelEmailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.math.BigDecimal;
import java.util.List;
import java.util.Properties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

class ParcelEmailServiceTests {
    private ObjectProvider<JavaMailSender> senderProvider;
    private JavaMailSender sender;
    private ParcelEmailService emailService;
    private AppUser customer;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        senderProvider = mock(ObjectProvider.class);
        sender = mock(JavaMailSender.class);
        when(senderProvider.getIfAvailable()).thenReturn(sender);
        when(sender.createMimeMessage()).thenAnswer(invocation ->
                new MimeMessage(Session.getInstance(new Properties())));
        emailService = new ParcelEmailService(senderProvider, true, "shipora@example.test", "http://localhost:5500/");
        customer = new AppUser("<Customer>", "customer@example.test", "not-a-real-password", UserRole.CUSTOMER);
    }

    @Test
    void sendsBookingConfirmationAsHtmlToRegisteredCustomer() throws Exception {
        Parcel parcel = parcel(ParcelStatus.BOOKED);

        assertTrue(emailService.sendBookingEmail(parcel, customer.getName(), customer.getEmail()));

        var messageCaptor = org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(messageCaptor.capture());
        MimeMessage message = messageCaptor.getValue();
        assertTrue(message.getSubject().equals("Shipora - Your Parcel Booking is Confirmed!"));
        assertTrue(message.getAllRecipients()[0].toString().contains("customer@example.test"));
        String html = htmlContent(message);
        assertTrue(html.contains("&lt;Customer&gt;"));
        assertTrue(html.contains("Parcel weight"));
        assertTrue(html.contains("Pickup address"));
        assertTrue(html.contains("Delivery address"));
        assertTrue(html.contains("http://localhost:5500/tracking.html?tracking=ZP-EMAIL-TEST"));
        assertTrue(html.contains("Track Parcel"));
    }

    @Test
    void sendsStatusSpecificHtmlAndPreviousStatusForEachSupportedStatus() throws Exception {
        List<ParcelStatus> statuses = List.of(
                ParcelStatus.BOOKED,
                ParcelStatus.PICKED_UP,
                ParcelStatus.IN_TRANSIT,
                ParcelStatus.OUT_FOR_DELIVERY,
                ParcelStatus.DELIVERED,
                ParcelStatus.CANCELLED
        );
        List<String> messages = List.of(
                "Your parcel booking has been confirmed.",
                "Your parcel has been successfully picked up.",
                "Your parcel is currently in transit.",
                "Your parcel is out for delivery and will arrive soon.",
                "Your parcel has been successfully delivered!",
                "Your parcel booking has been cancelled."
        );
        var messageCaptor = org.mockito.ArgumentCaptor.forClass(MimeMessage.class);

        for (ParcelStatus status : statuses) {
            Parcel parcel = parcel(status);
            assertTrue(emailService.sendStatusEmail(
                    parcel, customer.getName(), customer.getEmail(), ParcelStatus.BOOKED));
        }
        verify(sender, org.mockito.Mockito.times(statuses.size())).send(messageCaptor.capture());
        for (int index = 0; index < statuses.size(); index++) {
            String html = htmlContent(messageCaptor.getAllValues().get(index));
            assertTrue(html.contains(messages.get(index)));
            assertTrue(html.contains("Previous status"));
            assertTrue(html.contains("Status update"));
            assertTrue(html.contains("Pickup address"));
            assertTrue(html.contains("Delivery address"));
            assertTrue(html.contains("Track Parcel"));
        }
    }

    @Test
    void smtpFailureReturnsFalseWithoutThrowing() {
        org.mockito.Mockito.doThrow(new MailSendException("SMTP unavailable"))
                .when(sender).send(any(MimeMessage.class));

        assertFalse(emailService.sendBookingEmail(
                parcel(ParcelStatus.BOOKED), customer.getName(), customer.getEmail()));
    }

    @Test
    void disabledEmailNotificationsDoNotContactSmtp() {
        emailService = new ParcelEmailService(senderProvider, false, "shipora@example.test", "http://localhost:5500");

        assertFalse(emailService.sendBookingEmail(
                parcel(ParcelStatus.BOOKED), customer.getName(), customer.getEmail()));

        verify(sender, never()).send(any(MimeMessage.class));
    }

    private Parcel parcel(ParcelStatus status) {
        Parcel parcel = new Parcel(
                "ZP-EMAIL-TEST",
                "Sender",
                "111-222",
                "Pickup address",
                "Recipient",
                "333-444",
                "Delivery address",
                new BigDecimal("2.500")
        );
        parcel.setStatus(status);
        return parcel;
    }

    private String htmlContent(MimeMessage message) throws Exception {
        return htmlContent(message.getContent());
    }

    private String htmlContent(Object content) throws Exception {
        if (content instanceof jakarta.mail.Multipart multipart) {
            StringBuilder result = new StringBuilder();
            for (int index = 0; index < multipart.getCount(); index++) {
                result.append(htmlContent(multipart.getBodyPart(index).getContent()));
            }
            return result.toString();
        }
        return content.toString();
    }
}
