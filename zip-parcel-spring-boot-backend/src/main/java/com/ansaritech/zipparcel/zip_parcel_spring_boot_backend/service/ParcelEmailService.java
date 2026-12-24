package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.service;

import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.AppUser;
import com.ansaritech.zipparcel.zip_parcel_spring_boot_backend.entity.Parcel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class ParcelEmailService {
    private static final Logger log = LoggerFactory.getLogger(ParcelEmailService.class);
    private final ObjectProvider<JavaMailSender> mailSender;

    public ParcelEmailService(ObjectProvider<JavaMailSender> mailSender) {
        this.mailSender = mailSender;
    }

    public boolean sendBookingEmail(Parcel parcel, AppUser customer) {
        return send(customer.getEmail(), "Parcel booked: " + parcel.getTrackingNumber(),
                "Hello " + customer.getName() + ",\n\nYour parcel has been booked.\n"
                        + details(parcel) + "\nYou can use the tracking number above to follow its progress.");
    }

    public boolean sendStatusEmail(Parcel parcel, AppUser customer) {
        return send(customer.getEmail(), "Parcel update: " + parcel.getTrackingNumber(),
                "Hello " + customer.getName() + ",\n\nThe status of your parcel has changed.\n"
                        + details(parcel));
    }

    private boolean send(String recipient, String subject, String body) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            log.warn("Email not sent to {} because mail is not configured", recipient);
            return false;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setTo(recipient);
            message.setSubject(subject);
            message.setText(body);
            sender.send(message);
            return true;
        } catch (RuntimeException exception) {
            log.error("Could not send parcel notification email to {}", recipient, exception);
            return false;
        }
    }

    private String details(Parcel parcel) {
        return "Tracking number: " + parcel.getTrackingNumber() + "\n"
                + "Parcel ID: " + parcel.getId() + "\n"
                + "Sender: " + parcel.getSenderName() + "\n"
                + "Recipient: " + parcel.getRecipientName() + "\n"
                + "Weight: " + parcel.getWeightKg() + " kg\n"
                + "Status: " + parcel.getStatus();
    }
}
