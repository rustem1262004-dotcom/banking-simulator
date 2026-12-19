package com.bank.bankingsimulator;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@org.springframework.scheduling.annotation.EnableScheduling
@SpringBootApplication
public class BankingSimulatorApplication {

	public static void main(String[] args) {
		SpringApplication.run(BankingSimulatorApplication.class, args);
	}

}
