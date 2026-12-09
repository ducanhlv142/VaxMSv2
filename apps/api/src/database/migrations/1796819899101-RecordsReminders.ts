import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecordsReminders1796819899101 implements MigrationInterface {
  name = 'RecordsReminders1796819899101';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`notification_log\` (\`key\` varchar(191) NOT NULL, \`user_id\` varchar(36) NOT NULL, \`kind\` varchar(32) NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_2318594e750647311b24da4ae5\` (\`user_id\`), PRIMARY KEY (\`key\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` ADD \`paid_at\` datetime(3) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` ADD \`source\` varchar(10) NOT NULL DEFAULT 'center'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` ADD \`place\` varchar(255) NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_17092f7ddaf58cf198bbf4341d\` ON \`appointments\` (\`paid_at\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_17092f7ddaf58cf198bbf4341d\` ON \`appointments\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` DROP COLUMN \`place\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`vaccination_records\` DROP COLUMN \`source\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`appointments\` DROP COLUMN \`paid_at\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_2318594e750647311b24da4ae5\` ON \`notification_log\``,
    );
    await queryRunner.query(`DROP TABLE \`notification_log\``);
  }
}
