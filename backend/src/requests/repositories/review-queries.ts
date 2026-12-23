import { ObjectLiteral, Repository } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { Decision, ReviewTarget } from '../requests.types';

// Queries shared by the three request repositories. The three tables have the
// same user_id, request_status and approved_by columns; only the id column
// differs. Only the entity of employee_profiles is used, never its module.

// Pending requests with the first and last name of their employee, newest
// first. The requests of the reviewer are never listed. With a managerId, only
// the requests of the employees that manager manages.
export function findPendingRequests<T extends ObjectLiteral>(
  requests: Repository<T>,
  idColumn: string,
  reviewerId: number,
  managerId: number | null,
): Promise<T[]> {
  const query = requests
    .createQueryBuilder('request')
    .innerJoin('request.user', 'user')
    .addSelect(['user.userId', 'user.firstName', 'user.lastName'])
    .where('request.request_status = :pending', {
      pending: RequestStatus.Pending,
    })
    .andWhere('request.user_id <> :reviewerId', { reviewerId })
    .orderBy('request.created_at', 'DESC')
    .addOrderBy(`request.${idColumn}`, 'DESC');
  if (managerId !== null) {
    query
      .innerJoin(
        EmployeeProfile,
        'profile',
        'profile.user_id = request.user_id',
      )
      .andWhere('profile.manager_id = :managerId', { managerId });
  }
  return query.getMany();
}

// One request with the manager of its employee, or null when the id is unknown.
export async function findRequestForReview<T extends ObjectLiteral>(
  requests: Repository<T>,
  idColumn: string,
  id: number,
): Promise<ReviewTarget<T> | null> {
  const { entities, raw } = await requests
    .createQueryBuilder('request')
    .leftJoin(EmployeeProfile, 'profile', 'profile.user_id = request.user_id')
    .addSelect('profile.manager_id', 'managerId')
    .where(`request.${idColumn} = :id`, { id })
    .getRawAndEntities<{ managerId: number | null }>();
  if (entities.length === 0) {
    return null;
  }
  const managerId = raw[0].managerId;
  return {
    request: entities[0],
    managerId: managerId === null ? null : Number(managerId),
  };
}

// BR-11: one conditional UPDATE, so a request is processed only once even
// when two reviewers send their decision at the same moment. Returns false
// when no row was changed because the request is no longer Pending.
export async function updateStatusIfPending<T extends ObjectLiteral>(
  requests: Repository<T>,
  idColumn: string,
  id: number,
  status: Decision,
  approvedBy: number,
): Promise<boolean> {
  const result = await requests
    .createQueryBuilder()
    .update()
    .set({
      requestStatus: status,
      approvedBy,
    } as unknown as QueryDeepPartialEntity<T>)
    .where(`${idColumn} = :id`, { id })
    .andWhere('request_status = :pending', { pending: RequestStatus.Pending })
    .execute();
  return result.affected === 1;
}
