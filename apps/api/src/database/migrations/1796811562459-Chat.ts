import { MigrationInterface, QueryRunner } from 'typeorm';

export class Chat1796811562459 implements MigrationInterface {
  name = 'Chat1796811562459';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`conversations\` (\`id\` varchar(36) NOT NULL, \`customer_id\` varchar(36) NOT NULL, \`assigned_staff_id\` varchar(36) NULL, \`status\` varchar(10) NOT NULL DEFAULT 'open', \`last_message_at\` datetime(3) NULL, \`customer_read_at\` datetime(3) NULL, \`staff_read_at\` datetime(3) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_c9f0434c15cacf894e996f6908\` (\`customer_id\`), INDEX \`IDX_4f436adfe4339c2dce3a9f9bb5\` (\`status\`, \`last_message_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`chat_messages\` (\`id\` bigint NOT NULL AUTO_INCREMENT, \`conversation_id\` varchar(36) NOT NULL, \`sender_id\` varchar(36) NOT NULL, \`sender_side\` varchar(10) NOT NULL, \`body\` text NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_6b713229dabb850d4b7b664464\` (\`conversation_id\`, \`id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` ADD CONSTRAINT \`FK_c9f0434c15cacf894e996f69088\` FOREIGN KEY (\`customer_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` ADD CONSTRAINT \`FK_0a2ed55d1eafc3a117a9076f6bf\` FOREIGN KEY (\`assigned_staff_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`chat_messages\` ADD CONSTRAINT \`FK_3d623662d4ee1219b23cf61e649\` FOREIGN KEY (\`conversation_id\`) REFERENCES \`conversations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`chat_messages\` ADD CONSTRAINT \`FK_9e5fc47ecb06d4d7b84633b1718\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`chat_messages\` DROP FOREIGN KEY \`FK_9e5fc47ecb06d4d7b84633b1718\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`chat_messages\` DROP FOREIGN KEY \`FK_3d623662d4ee1219b23cf61e649\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` DROP FOREIGN KEY \`FK_0a2ed55d1eafc3a117a9076f6bf\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` DROP FOREIGN KEY \`FK_c9f0434c15cacf894e996f69088\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_6b713229dabb850d4b7b664464\` ON \`chat_messages\``,
    );
    await queryRunner.query(`DROP TABLE \`chat_messages\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_4f436adfe4339c2dce3a9f9bb5\` ON \`conversations\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_c9f0434c15cacf894e996f6908\` ON \`conversations\``,
    );
    await queryRunner.query(`DROP TABLE \`conversations\``);
  }
}
