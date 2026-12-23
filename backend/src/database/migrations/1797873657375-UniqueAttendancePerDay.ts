import { MigrationInterface, QueryRunner } from 'typeorm';

// BR-06: one attendance record per user and day. The foreign key on user_id
// uses this index, so it is dropped and added again in one ALTER TABLE; two
// separate statements fail with "needed in a foreign key constraint".
export class UniqueAttendancePerDay1797873657375 implements MigrationInterface {
  name = 'UniqueAttendancePerDay1797873657375';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`attendance_records\` DROP INDEX \`IDX_ea65ccd7b401c87400170af2d8\`, ADD UNIQUE INDEX \`IDX_ea65ccd7b401c87400170af2d8\` (\`user_id\`, \`attendance_date\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`attendance_records\` DROP INDEX \`IDX_ea65ccd7b401c87400170af2d8\`, ADD INDEX \`IDX_ea65ccd7b401c87400170af2d8\` (\`user_id\`, \`attendance_date\`)`,
    );
  }
}
