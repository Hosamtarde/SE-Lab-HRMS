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
import { moneyTransformer } from '../money';
import { PaymentStatus } from '../payment-status.enum';

// BR-16: one payslip per employee and month.
@Entity('payrolls')
@Index(['userId', 'salaryMonth'], { unique: true })
export class Payroll {
  @PrimaryGeneratedColumn({ name: 'payroll_id', type: 'int' })
  payrollId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // The first day of the month, YYYY-MM-01.
  @Column({ name: 'salary_month', type: 'date' })
  salaryMonth: string;

  @Column({
    name: 'basic_salary',
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: moneyTransformer,
  })
  basicSalary: number;

  @Column({
    name: 'bonuses',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: moneyTransformer,
  })
  bonuses: number;

  @Column({
    name: 'deductions',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: moneyTransformer,
  })
  deductions: number;

  // BR-15: calculated by the server, never sent by a client.
  @Column({
    name: 'net_salary',
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: moneyTransformer,
  })
  netSalary: number;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    length: 10,
    default: PaymentStatus.Unpaid,
  })
  paymentStatus: PaymentStatus;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'generated_at', type: 'datetime' })
  generatedAt: Date;
}
