import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRequestTables1797776724646 implements MigrationInterface {
  name = 'CreateRequestTables1797776724646';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`loan_requests\` (\`loan_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`loan_amount\` decimal(10,2) NOT NULL, \`reason\` text NULL, \`request_status\` varchar(20) NOT NULL DEFAULT 'Pending', \`approved_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY (\`loan_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`leave_requests\` (\`leave_request_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`leave_type\` varchar(30) NOT NULL, \`start_date\` date NOT NULL, \`end_date\` date NOT NULL, \`reason\` text NULL, \`request_status\` varchar(20) NOT NULL DEFAULT 'Pending', \`approved_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY (\`leave_request_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`permission_requests\` (\`permission_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`permission_date\` date NOT NULL, \`start_time\` time NOT NULL, \`end_time\` time NOT NULL, \`reason\` text NULL, \`request_status\` varchar(20) NOT NULL DEFAULT 'Pending', \`approved_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY (\`permission_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`notifications\` (\`notification_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`title\` varchar(150) NOT NULL, \`message\` varchar(255) NOT NULL, \`notification_type\` varchar(30) NULL, \`is_read\` tinyint NOT NULL DEFAULT 0, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY (\`notification_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`attendance_records\` (\`attendance_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`attendance_date\` date NOT NULL, \`check_in_time\` time NULL, \`check_out_time\` time NULL, \`working_hours\` decimal(5,2) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_ea65ccd7b401c87400170af2d8\` (\`user_id\`, \`attendance_date\`), PRIMARY KEY (\`attendance_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`loan_requests\` ADD CONSTRAINT \`FK_44f7d94fb7533e13d9f0ea01ed1\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`loan_requests\` ADD CONSTRAINT \`FK_ed7cdbee9e9573d6b1f3d829315\` FOREIGN KEY (\`approved_by\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`leave_requests\` ADD CONSTRAINT \`FK_6d320737541c7c4d2a6f0f9d911\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`leave_requests\` ADD CONSTRAINT \`FK_fe3e6c3fea2c56aaaad8cedbc20\` FOREIGN KEY (\`approved_by\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`permission_requests\` ADD CONSTRAINT \`FK_770970b4609bd7e58cd63cac52e\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`permission_requests\` ADD CONSTRAINT \`FK_a88dace3cb4d53dc84c27cebefd\` FOREIGN KEY (\`approved_by\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`notifications\` ADD CONSTRAINT \`FK_9a8a82462cab47c73d25f49261f\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`attendance_records\` ADD CONSTRAINT \`FK_10e9fc7100cb48ace47a91ee1ce\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`attendance_records\` DROP FOREIGN KEY \`FK_10e9fc7100cb48ace47a91ee1ce\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`notifications\` DROP FOREIGN KEY \`FK_9a8a82462cab47c73d25f49261f\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`permission_requests\` DROP FOREIGN KEY \`FK_a88dace3cb4d53dc84c27cebefd\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`permission_requests\` DROP FOREIGN KEY \`FK_770970b4609bd7e58cd63cac52e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`leave_requests\` DROP FOREIGN KEY \`FK_fe3e6c3fea2c56aaaad8cedbc20\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`leave_requests\` DROP FOREIGN KEY \`FK_6d320737541c7c4d2a6f0f9d911\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`loan_requests\` DROP FOREIGN KEY \`FK_ed7cdbee9e9573d6b1f3d829315\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`loan_requests\` DROP FOREIGN KEY \`FK_44f7d94fb7533e13d9f0ea01ed1\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_ea65ccd7b401c87400170af2d8\` ON \`attendance_records\``,
    );
    await queryRunner.query(`DROP TABLE \`attendance_records\``);
    await queryRunner.query(`DROP TABLE \`notifications\``);
    await queryRunner.query(`DROP TABLE \`permission_requests\``);
    await queryRunner.query(`DROP TABLE \`leave_requests\``);
    await queryRunner.query(`DROP TABLE \`loan_requests\``);
  }
}
