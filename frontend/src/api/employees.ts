import type { Role } from '../auth/AuthContext';

// One row of GET /api/employees.
export interface EmployeeListItem {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: boolean;
  position: string | null;
  hireDate: string | null;
  departmentName: string;
  managerName: string;
}

// GET /api/employees/:id and the answer of PATCH /api/employees/:id.
export interface EmployeeDetails extends EmployeeListItem {
  departmentId: number;
  managerId: number;
}
