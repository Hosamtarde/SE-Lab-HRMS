import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { User } from '../../employees/entities/user.entity';

@Entity('loan_requests')
export class LoanRequest {
  @PrimaryGeneratedColumn({ name: 'loan_id', type: 'int' })
  loanId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // DECIMAL values are returned as strings by the MySQL driver.
  @Column({ name: 'loan_amount', type: 'decimal', precision: 10, scale: 2 })
  loanAmount: string;

  @Column({ name: 'reason', type: 'text', nullable: true })
  reason: string | null;

  @Column({
    name: 'request_status',
    type: 'varchar',
    length: 20,
    default: RequestStatus.Pending,
  })
  requestStatus: RequestStatus;

  // Empty until the request is processed.
  @Column({ name: 'approved_by', type: 'int', nullable: true })
  approvedBy: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;
}
