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

// GET /api/employees/:id and the answer of PATCH /api/employees/:id
// and PATCH /api/employees/:id/assignment.
export interface EmployeeDetails extends EmployeeListItem {
  departmentId: number;
  managerId: number;
}

// One row of GET /api/departments.
export interface Department {
  departmentId: number;
  departmentName: string;
}

// One row of GET /api/employees/managers: active Managers and HR Admins.
export interface ManagerOption {
  userId: number;
  firstName: string;
  lastName: string;
  role: Role;
}

// The body of PATCH /api/employees/:id/assignment.
export interface EmployeeAssignment {
  departmentId: number;
  managerId: number;
}
