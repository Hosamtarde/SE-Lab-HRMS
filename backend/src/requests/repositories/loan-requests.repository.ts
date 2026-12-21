import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { LoanRequest } from '../entities/loan-request.entity';

export interface NewLoanRequest {
  loanAmount: number;
  reason: string;
}

const LOAN_SELECT = {
  loanId: true,
  userId: true,
  loanAmount: true,
  reason: true,
  requestStatus: true,
  createdAt: true,
};

@Injectable()
export class LoanRequestsRepository {
  constructor(
    @InjectRepository(LoanRequest)
    private readonly requests: Repository<LoanRequest>,
  ) {}

  // BR-10: always saved as Pending, with no approver.
  async create(userId: number, values: NewLoanRequest): Promise<LoanRequest> {
    const { identifiers } = await this.requests.insert({
      userId,
      // DECIMAL(10,2) is written as text so the value is stored exactly.
      loanAmount: values.loanAmount.toFixed(2),
      reason: values.reason,
      requestStatus: RequestStatus.Pending,
      approvedBy: null,
    });
    return this.requests.findOneOrFail({
      select: LOAN_SELECT,
      where: { loanId: identifiers[0].loanId },
    });
  }

  findByUser(userId: number): Promise<LoanRequest[]> {
    return this.requests.find({
      select: LOAN_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', loanId: 'DESC' },
    });
  }
}
