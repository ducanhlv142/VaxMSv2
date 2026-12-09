import { MigrationInterface, QueryRunner } from 'typeorm';

export class Booking1796810326371 implements MigrationInterface {
  name = 'Booking1796810326371';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`vaccine_categories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`name\` varchar(120) NOT NULL, \`slug\` varchar(140) NOT NULL, \`description\` text NULL, UNIQUE INDEX \`IDX_c501d59c60d392d1fe1c494ede\` (\`slug\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`vaccines\` (\`id\` varchar(36) NOT NULL, \`category_id\` int NULL, \`name\` varchar(160) NOT NULL, \`slug\` varchar(180) NOT NULL, \`manufacturer\` varchar(120) NULL, \`origin\` varchar(60) NULL, \`prevents\` varchar(255) NULL, \`description\` text NULL, \`image_url\` varchar(500) NULL, \`price\` int UNSIGNED NOT NULL, \`min_age_months\` int UNSIGNED NULL, \`max_age_months\` int UNSIGNED NULL, \`status\` varchar(20) NOT NULL DEFAULT 'active', \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`IDX_9e682026e6a8ae1e44058743e1\` (\`category_id\`), UNIQUE INDEX \`IDX_2bd33e47bdbe58d692fc5da405\` (\`slug\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`vaccine_doses\` (\`id\` int NOT NULL AUTO_INCREMENT, \`vaccine_id\` varchar(36) NOT NULL, \`dose_number\` tinyint UNSIGNED NOT NULL, \`label\` varchar(120) NULL, \`min_days_after_previous\` int UNSIGNED NOT NULL DEFAULT '0', \`recommended_days_after_previous\` int UNSIGNED NULL, UNIQUE INDEX \`IDX_5076277b49a249a6bfd976394d\` (\`vaccine_id\`, \`dose_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`centers\` (\`id\` varchar(36) NOT NULL, \`name\` varchar(160) NOT NULL, \`address\` varchar(255) NOT NULL, \`phone\` varchar(20) NULL, \`active\` tinyint NOT NULL DEFAULT 1, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`inventory_lots\` (\`id\` varchar(36) NOT NULL, \`vaccine_id\` varchar(36) NOT NULL, \`center_id\` varchar(36) NOT NULL, \`lot_number\` varchar(60) NOT NULL, \`expiry_date\` date NOT NULL, \`received_quantity\` int UNSIGNED NOT NULL, \`quantity\` int UNSIGNED NOT NULL, \`received_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`IDX_52a06d20995bc085d2dc07efc5\` (\`center_id\`), INDEX \`IDX_8e659f839ad7b556c0e9c2bed3\` (\`expiry_date\`), UNIQUE INDEX \`IDX_c53db98f6a2658b12b2224ce19\` (\`vaccine_id\`, \`center_id\`, \`lot_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`slots\` (\`id\` varchar(36) NOT NULL, \`center_id\` varchar(36) NOT NULL, \`date\` date NOT NULL, \`start_time\` time NOT NULL, \`end_time\` time NOT NULL, \`capacity\` int UNSIGNED NOT NULL, \`booked_count\` int UNSIGNED NOT NULL DEFAULT '0', \`status\` varchar(10) NOT NULL DEFAULT 'open', INDEX \`IDX_d665438f7738c1becb11b6fd33\` (\`date\`), UNIQUE INDEX \`IDX_ba2834f6952fbf300d4e10d86c\` (\`center_id\`, \`date\`, \`start_time\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`appointments\` (\`id\` varchar(36) NOT NULL, \`code\` varchar(16) NOT NULL, \`patient_id\` varchar(36) NOT NULL, \`booked_by_id\` varchar(36) NOT NULL, \`vaccine_id\` varchar(36) NOT NULL, \`dose_number\` tinyint UNSIGNED NOT NULL DEFAULT '1', \`slot_id\` varchar(36) NOT NULL, \`status\` varchar(20) NOT NULL, \`payment_method\` varchar(20) NOT NULL, \`payment_status\` varchar(20) NOT NULL DEFAULT 'unpaid', \`price\` int UNSIGNED NOT NULL, \`payment_deadline\` datetime(3) NULL, \`reschedule_count\` tinyint UNSIGNED NOT NULL DEFAULT '0', \`cancel_reason\` varchar(255) NULL, \`cancelled_at\` datetime(3) NULL, \`checked_in_at\` datetime(3) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_d838dde2371446d33c990332cb\` (\`code\`), INDEX \`IDX_0f7fcbce73442dd5911f463742\` (\`booked_by_id\`), INDEX \`IDX_b1ccdd43ac8ccbb787c68a64a1\` (\`slot_id\`), INDEX \`IDX_23e2baa7666ac06edfae6d2bde\` (\`status\`, \`payment_deadline\`), INDEX \`IDX_88bf49b1d470ba522af76cdfe4\` (\`patient_id\`, \`vaccine_id\`, \`dose_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`payment_transactions\` (\`id\` varchar(36) NOT NULL, \`txn_ref\` varchar(64) NOT NULL, \`appointment_id\` varchar(36) NOT NULL, \`provider\` varchar(10) NOT NULL, \`mode\` varchar(12) NOT NULL, \`amount\` int UNSIGNED NOT NULL, \`status\` varchar(12) NOT NULL DEFAULT 'pending', \`provider_transaction_id\` varchar(64) NULL, \`result_code\` varchar(16) NULL, \`raw_result\` json NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`completed_at\` datetime(3) NULL, UNIQUE INDEX \`IDX_17e93eb6ef433708652f52a055\` (\`txn_ref\`), INDEX \`IDX_05a4b63bf442d0e823454910da\` (\`appointment_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`vaccination_records\` (\`id\` varchar(36) NOT NULL, \`patient_id\` varchar(36) NOT NULL, \`vaccine_id\` varchar(36) NOT NULL, \`dose_number\` tinyint UNSIGNED NOT NULL, \`administered_at\` datetime(3) NOT NULL, \`appointment_id\` varchar(36) NULL, \`lot_id\` varchar(36) NULL, \`center_id\` varchar(36) NULL, \`administered_by_id\` varchar(36) NULL, \`notes\` varchar(500) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_40d6bd0fe6c23376223dbc4a86\` (\`appointment_id\`), INDEX \`IDX_80958f343b54319d305e3dde35\` (\`patient_id\`, \`vaccine_id\`, \`dose_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccines\` ADD CONSTRAINT \`FK_9e682026e6a8ae1e44058743e12\` FOREIGN KEY (\`category_id\`) REFERENCES \`vaccine_categories\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccine_doses\` ADD CONSTRAINT \`FK_c81596eaa5e7d86ab6480ded8d0\` FOREIGN KEY (\`vaccine_id\`) REFERENCES \`vaccines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`inventory_lots\` ADD CONSTRAINT \`FK_5fbc6a451e56ee1e7df0d963292\` FOREIGN KEY (\`vaccine_id\`) REFERENCES \`vaccines\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`inventory_lots\` ADD CONSTRAINT \`FK_52a06d20995bc085d2dc07efc50\` FOREIGN KEY (\`center_id\`) REFERENCES \`centers\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`slots\` ADD CONSTRAINT \`FK_7e6b3dd2616d2323dffaf95e663\` FOREIGN KEY (\`center_id\`) REFERENCES \`centers\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` ADD CONSTRAINT \`FK_3330f054416745deaa2cc130700\` FOREIGN KEY (\`patient_id\`) REFERENCES \`patients\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` ADD CONSTRAINT \`FK_0f7fcbce73442dd5911f463742c\` FOREIGN KEY (\`booked_by_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` ADD CONSTRAINT \`FK_40f324445297aeeeb895d922311\` FOREIGN KEY (\`vaccine_id\`) REFERENCES \`vaccines\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` ADD CONSTRAINT \`FK_b1ccdd43ac8ccbb787c68a64a13\` FOREIGN KEY (\`slot_id\`) REFERENCES \`slots\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`payment_transactions\` ADD CONSTRAINT \`FK_05a4b63bf442d0e823454910da9\` FOREIGN KEY (\`appointment_id\`) REFERENCES \`appointments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` ADD CONSTRAINT \`FK_806fe52c11be3375dd7b1296a89\` FOREIGN KEY (\`patient_id\`) REFERENCES \`patients\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` ADD CONSTRAINT \`FK_2a5d7dc1a015ede8b5be0ec2063\` FOREIGN KEY (\`vaccine_id\`) REFERENCES \`vaccines\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` ADD CONSTRAINT \`FK_d3f2650316b8f24abe11b00bdd6\` FOREIGN KEY (\`lot_id\`) REFERENCES \`inventory_lots\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` DROP FOREIGN KEY \`FK_d3f2650316b8f24abe11b00bdd6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` DROP FOREIGN KEY \`FK_2a5d7dc1a015ede8b5be0ec2063\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` DROP FOREIGN KEY \`FK_806fe52c11be3375dd7b1296a89\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`payment_transactions\` DROP FOREIGN KEY \`FK_05a4b63bf442d0e823454910da9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` DROP FOREIGN KEY \`FK_b1ccdd43ac8ccbb787c68a64a13\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` DROP FOREIGN KEY \`FK_40f324445297aeeeb895d922311\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` DROP FOREIGN KEY \`FK_0f7fcbce73442dd5911f463742c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` DROP FOREIGN KEY \`FK_3330f054416745deaa2cc130700\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`slots\` DROP FOREIGN KEY \`FK_7e6b3dd2616d2323dffaf95e663\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`inventory_lots\` DROP FOREIGN KEY \`FK_52a06d20995bc085d2dc07efc50\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`inventory_lots\` DROP FOREIGN KEY \`FK_5fbc6a451e56ee1e7df0d963292\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccine_doses\` DROP FOREIGN KEY \`FK_c81596eaa5e7d86ab6480ded8d0\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccines\` DROP FOREIGN KEY \`FK_9e682026e6a8ae1e44058743e12\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_80958f343b54319d305e3dde35\` ON \`vaccination_records\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_40d6bd0fe6c23376223dbc4a86\` ON \`vaccination_records\``,
    );
    await queryRunner.query(`DROP TABLE \`vaccination_records\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_05a4b63bf442d0e823454910da\` ON \`payment_transactions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_17e93eb6ef433708652f52a055\` ON \`payment_transactions\``,
    );
    await queryRunner.query(`DROP TABLE \`payment_transactions\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_88bf49b1d470ba522af76cdfe4\` ON \`appointments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_23e2baa7666ac06edfae6d2bde\` ON \`appointments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_b1ccdd43ac8ccbb787c68a64a1\` ON \`appointments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_0f7fcbce73442dd5911f463742\` ON \`appointments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_d838dde2371446d33c990332cb\` ON \`appointments\``,
    );
    await queryRunner.query(`DROP TABLE \`appointments\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_ba2834f6952fbf300d4e10d86c\` ON \`slots\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_d665438f7738c1becb11b6fd33\` ON \`slots\``,
    );
    await queryRunner.query(`DROP TABLE \`slots\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_c53db98f6a2658b12b2224ce19\` ON \`inventory_lots\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_8e659f839ad7b556c0e9c2bed3\` ON \`inventory_lots\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_52a06d20995bc085d2dc07efc5\` ON \`inventory_lots\``,
    );
    await queryRunner.query(`DROP TABLE \`inventory_lots\``);
    await queryRunner.query(`DROP TABLE \`centers\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_5076277b49a249a6bfd976394d\` ON \`vaccine_doses\``,
    );
    await queryRunner.query(`DROP TABLE \`vaccine_doses\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_2bd33e47bdbe58d692fc5da405\` ON \`vaccines\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_9e682026e6a8ae1e44058743e1\` ON \`vaccines\``,
    );
    await queryRunner.query(`DROP TABLE \`vaccines\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_c501d59c60d392d1fe1c494ede\` ON \`vaccine_categories\``,
    );
    await queryRunner.query(`DROP TABLE \`vaccine_categories\``);
  }
}
