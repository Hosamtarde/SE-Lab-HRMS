import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../employees/entities/user.entity';
import { workingHoursTransformer } from '../working-hours';

@Entity('attendance_records')
// BR-06: at most one record per user and day.
@Index(['userId', 'attendanceDate'], { unique: true })
export class AttendanceRecord {
  @PrimaryGeneratedColumn({ name: 'attendance_id', type: 'int' })
  attendanceId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'attendance_date', type: 'date' })
  attendanceDate: string;

  @Column({ name: 'check_in_time', type: 'time', nullable: true })
  checkInTime: string | null;

  @Column({ name: 'check_out_time', type: 'time', nullable: true })
  checkOutTime: string | null;

  // BR-08: set by the system on check-out. The MySQL driver returns DECIMAL
  // values as strings; the transformer reads them as numbers.
  @Column({
    name: 'working_hours',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: workingHoursTransformer,
  })
  workingHours: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;
}
