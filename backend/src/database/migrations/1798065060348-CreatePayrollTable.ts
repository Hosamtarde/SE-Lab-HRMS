import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePayrollTable1798065060348 implements MigrationInterface {
  name = 'CreatePayrollTable1798065060348';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`payrolls\` (\`payroll_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`salary_month\` date NOT NULL, \`basic_salary\` decimal(12,2) NOT NULL, \`bonuses\` decimal(12,2) NOT NULL DEFAULT '0.00', \`deductions\` decimal(12,2) NOT NULL DEFAULT '0.00', \`net_salary\` decimal(12,2) NOT NULL, \`payment_status\` varchar(10) NOT NULL DEFAULT 'Unpaid', \`paid_at\` datetime NULL, \`generated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_8e89bc6acfb136b0decb499338\` (\`user_id\`, \`salary_month\`), PRIMARY KEY (\`payroll_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`payrolls\` ADD CONSTRAINT \`FK_1aa175252335f2fd3b10637d25d\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`payrolls\` DROP FOREIGN KEY \`FK_1aa175252335f2fd3b10637d25d\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_8e89bc6acfb136b0decb499338\` ON \`payrolls\``,
    );
    await queryRunner.query(`DROP TABLE \`payrolls\``);
  }
}
