import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCoreTables1797774084778 implements MigrationInterface {
  name = 'CreateCoreTables1797774084778';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`departments\` (\`department_id\` int NOT NULL AUTO_INCREMENT, \`department_name\` varchar(100) NOT NULL, UNIQUE INDEX \`IDX_7772b894808a76fe3ac670f380\` (\`department_name\`), PRIMARY KEY (\`department_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`users\` (\`user_id\` int NOT NULL AUTO_INCREMENT, \`first_name\` varchar(50) NOT NULL, \`last_name\` varchar(50) NOT NULL, \`email\` varchar(100) NOT NULL, \`password\` varchar(255) NOT NULL, \`role\` varchar(20) NOT NULL, \`status\` tinyint NOT NULL DEFAULT 1, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_97672ac88f789774dd47f7c8be\` (\`email\`), PRIMARY KEY (\`user_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`employee_profiles\` (\`profile_id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`department_id\` int NOT NULL, \`manager_id\` int NOT NULL, \`position\` varchar(50) NULL, \`hire_date\` date NULL, UNIQUE INDEX \`REL_986e309c16f09ce6cc47d674cf\` (\`user_id\`), PRIMARY KEY (\`profile_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` ADD CONSTRAINT \`FK_986e309c16f09ce6cc47d674cfe\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` ADD CONSTRAINT \`FK_460fcd97e0cdf808147c3d03721\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`department_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` ADD CONSTRAINT \`FK_40f87aa29ead9831ddac9e46ac8\` FOREIGN KEY (\`manager_id\`) REFERENCES \`users\`(\`user_id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` DROP FOREIGN KEY \`FK_40f87aa29ead9831ddac9e46ac8\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` DROP FOREIGN KEY \`FK_460fcd97e0cdf808147c3d03721\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`employee_profiles\` DROP FOREIGN KEY \`FK_986e309c16f09ce6cc47d674cfe\``,
    );
    await queryRunner.query(
      `DROP INDEX \`REL_986e309c16f09ce6cc47d674cf\` ON \`employee_profiles\``,
    );
    await queryRunner.query(`DROP TABLE \`employee_profiles\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_97672ac88f789774dd47f7c8be\` ON \`users\``,
    );
    await queryRunner.query(`DROP TABLE \`users\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_7772b894808a76fe3ac670f380\` ON \`departments\``,
    );
    await queryRunner.query(`DROP TABLE \`departments\``);
  }
}
