import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import type { Payslip, PayrollRun } from '../api/payroll';
import { AuthProvider, type Role } from '../auth/AuthContext';
import { Where } from './Where';

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
export const never = () => new Promise<Response>(() => {});

export type Reply = () => Response | Promise<Response>;

export const PAYSLIP: Payslip = {
  payrollId: 41,
  userId: 3,
  employeeName: 'Sara Ahmad',
  position: 'Software Developer',
  departmentId: 2,
  departmentName: 'Information Technology',
  salaryMonth: '2026-11',
  basicSalary: 4500,
  bonuses: 250.1,
  deductions: 120.2,
  netSalary: 4629.9,
  paymentStatus: 'Unpaid',
  paidAt: null,
  generatedAt: '2026-11-28T09:00:00.000Z',
};

export const OMAR_SLIP: Payslip = {
  ...PAYSLIP,
  payrollId: 42,
  userId: 7,
  employeeName: 'Omar Khalil',
  position: 'Sales Agent',
  departmentId: 4,
  departmentName: 'Sales',
  basicSalary: 3000.1,
  bonuses: 0,
  deductions: 0,
  netSalary: 3000.1,
  paymentStatus: 'Paid',
  paidAt: '2026-11-30T10:00:00.000Z',
};

export const OCTOBER: Payslip = {
  ...PAYSLIP,
  payrollId: 30,
  salaryMonth: '2026-10',
  basicSalary: 4500,
  bonuses: 0,
  deductions: 0,
  netSalary: 4500,
  paymentStatus: 'Paid',
  paidAt: '2026-10-30T10:00:00.000Z',
};

export const RUNS: PayrollRun[] = [
  {
    salaryMonth: '2026-11',
    employees: 2,
    paid: 1,
    basicSalary: 7500.1,
    bonuses: 250.1,
    deductions: 120.2,
    netSalary: 7630,
  },
  {
    salaryMonth: '2026-10',
    employees: 1,
    paid: 1,
    basicSalary: 4500,
    bonuses: 0,
    deductions: 0,
    netSalary: 4500,
  },
];

export const fetchMock = vi.fn<typeof fetch>();

export function mockApi(replies: Record<string, Reply>) {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    return replies[`${init?.method ?? 'GET'} ${url}`]();
  });
  vi.stubGlobal('fetch', fetchMock);
}

export const callsTo = (method: string, url: string) =>
  fetchMock.mock.calls.filter(
    ([callUrl, init]) => (init?.method ?? 'GET') === method && callUrl === url,
  );

export const bodyOf = (method: string, url: string, index = 0) =>
  JSON.parse(String(callsTo(method, url)[index][1]?.body)) as unknown;

export function renderRoute(role: Role, path: string, routes: Record<string, ReactElement>) {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 3,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role,
    }),
  );
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {Object.entries(routes).map(([routePath, element]) => (
            <Route key={routePath} path={routePath} element={element} />
          ))}
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}
