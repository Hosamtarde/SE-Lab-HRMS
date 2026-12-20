import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Department } from './department.entity';
import { User } from './user.entity';

@Entity('employee_profiles')
export class EmployeeProfile {
  @PrimaryGeneratedColumn({ name: 'profile_id', type: 'int' })
  profileId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  // The one-to-one relation makes user_id unique.
  @OneToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'department_id', type: 'int' })
  departmentId: number;

  @ManyToOne(() => Department, { nullable: false })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Column({ name: 'manager_id', type: 'int' })
  managerId: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'manager_id' })
  manager: User;

  @Column({ name: 'position', type: 'varchar', length: 50, nullable: true })
  position: string | null;

  @Column({ name: 'hire_date', type: 'date', nullable: true })
  hireDate: string | null;
}
