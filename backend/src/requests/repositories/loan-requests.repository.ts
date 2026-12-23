import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { LoanRequest } from '../entities/loan-request.entity';
import { Decision, ReviewableRequests, ReviewTarget } from '../requests.types';
import {
  findPendingRequests,
  findRequestForReview,
  updateStatusIfPending,
} from './review-queries';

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
export class LoanRequestsRepository implements ReviewableRequests<LoanRequest> {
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
      where: { loanId: identifiers[0].loanId as number },
    });
  }

  findByUser(userId: number): Promise<LoanRequest[]> {
    return this.requests.find({
      select: LOAN_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', loanId: 'DESC' },
    });
  }

  // The Pending requests with the name of their employee, newest first. A
  // managerId keeps only that manager's team; null keeps every employee.
  findPending(
    reviewerId: number,
    managerId: number | null,
  ): Promise<LoanRequest[]> {
    return findPendingRequests(this.requests, 'loan_id', reviewerId, managerId);
  }

  findForReview(id: number): Promise<ReviewTarget<LoanRequest> | null> {
    return findRequestForReview(this.requests, 'loan_id', id);
  }

  updateStatusIfPending(
    id: number,
    status: Decision,
    approvedBy: number,
  ): Promise<boolean> {
    return updateStatusIfPending(
      this.requests,
      'loan_id',
      id,
      status,
      approvedBy,
    );
  }
}
