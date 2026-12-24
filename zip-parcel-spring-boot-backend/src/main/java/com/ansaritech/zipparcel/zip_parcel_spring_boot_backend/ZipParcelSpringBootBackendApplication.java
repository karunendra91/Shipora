
package com.ansaritech.zipparcel.zip_parcel_spring_boot_backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;

@SpringBootApplication
public class ZipParcelSpringBootBackendApplication {

	private final Environment env;

	public ZipParcelSpringBootBackendApplication(Environment env) {
		this.env = env;
	}

	public static void main(String[] args) {
		SpringApplication.run(ZipParcelSpringBootBackendApplication.class, args);
	}

	@EventListener(ApplicationReadyEvent.class)
	public void showMessage() {

		System.out.println("\n==================================");
		System.out.println("  PROJECT : " + env.getProperty("spring.application.name"));
		System.out.println("  PORT    : " + env.getProperty("local.server.port"));
		System.out.println("  STATUS  : RUNNING SUCCESSFULLY");
		System.out.println("==================================\n");


	}
}