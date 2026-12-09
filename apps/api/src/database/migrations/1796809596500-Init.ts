import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1796809596500 implements MigrationInterface {
  name = 'Init1796809596500';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`audit_logs\` (\`id\` bigint NOT NULL AUTO_INCREMENT, \`actor_id\` varchar(36) NULL, \`action\` varchar(64) NOT NULL, \`target_type\` varchar(32) NOT NULL, \`target_id\` varchar(64) NOT NULL, \`data\` json NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_177183f29f438c488b5e8510cd\` (\`actor_id\`), INDEX \`IDX_a358c00ae08bdea24880372d7a\` (\`target_type\`, \`target_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`auth_sessions\` (\`id\` varchar(128) NOT NULL, \`user_id\` varchar(64) NOT NULL, \`created_at\` datetime(3) NOT NULL, \`expires_at\` datetime(3) NOT NULL, \`last_active_at\` datetime(3) NOT NULL, \`mfa\` json NULL, \`metadata\` json NULL, INDEX \`IDX_50ccaa6440288a06f0ba693ccc\` (\`user_id\`), INDEX \`IDX_a4a11809dcf8cdd5fcceec774e\` (\`expires_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`email_tokens\` (\`id\` varchar(128) NOT NULL, \`purpose\` varchar(32) NOT NULL, \`user_id\` varchar(64) NOT NULL, \`email\` varchar(255) NOT NULL, \`fingerprint\` varchar(128) NULL, \`created_at\` datetime(3) NOT NULL, \`expires_at\` datetime(3) NOT NULL, INDEX \`IDX_0d750a4fa811d331a4bd011674\` (\`expires_at\`), INDEX \`IDX_521a04356be22826b6d5013cb2\` (\`user_id\`, \`purpose\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`users\` (\`id\` varchar(36) NOT NULL, \`email\` varchar(255) NOT NULL, \`email_verified\` tinyint NOT NULL DEFAULT 0, \`password_hash\` varchar(255) NULL, \`google_sub\` varchar(64) NULL, \`full_name\` varchar(120) NOT NULL, \`phone\` varchar(20) NULL, \`role\` varchar(20) NOT NULL DEFAULT 'customer', \`status\` varchar(20) NOT NULL DEFAULT 'active', \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_97672ac88f789774dd47f7c8be\` (\`email\`), UNIQUE INDEX \`IDX_68b61ba0fb359b93b517cf1073\` (\`google_sub\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`patients\` (\`id\` varchar(36) NOT NULL, \`owner_id\` varchar(36) NOT NULL, \`relationship\` varchar(20) NOT NULL, \`full_name\` varchar(120) NOT NULL, \`date_of_birth\` date NULL, \`gender\` varchar(10) NULL, \`phone\` varchar(20) NULL, \`address\` varchar(255) NULL, \`medical_notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`deleted_at\` datetime(6) NULL, INDEX \`IDX_c21f99779b1137da803564e3a6\` (\`owner_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`patients\` ADD CONSTRAINT \`FK_c21f99779b1137da803564e3a6b\` FOREIGN KEY (\`owner_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`patients\` DROP FOREIGN KEY \`FK_c21f99779b1137da803564e3a6b\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_c21f99779b1137da803564e3a6\` ON \`patients\``,
    );
    await queryRunner.query(`DROP TABLE \`patients\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_68b61ba0fb359b93b517cf1073\` ON \`users\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_97672ac88f789774dd47f7c8be\` ON \`users\``,
    );
    await queryRunner.query(`DROP TABLE \`users\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_521a04356be22826b6d5013cb2\` ON \`email_tokens\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_0d750a4fa811d331a4bd011674\` ON \`email_tokens\``,
    );
    await queryRunner.query(`DROP TABLE \`email_tokens\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_a4a11809dcf8cdd5fcceec774e\` ON \`auth_sessions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_50ccaa6440288a06f0ba693ccc\` ON \`auth_sessions\``,
    );
    await queryRunner.query(`DROP TABLE \`auth_sessions\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_a358c00ae08bdea24880372d7a\` ON \`audit_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_177183f29f438c488b5e8510cd\` ON \`audit_logs\``,
    );
    await queryRunner.query(`DROP TABLE \`audit_logs\``);
  }
}
