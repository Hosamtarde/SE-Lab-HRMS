import { RequestStatus } from '../../common/enums/request-status.enum';
import { Role } from '../../common/enums/role.enum';

// The people and the story of the demo data. All names are invented. Only the
// three users of the core seed can log in; every other person gets a random
// password that nobody knows.

export type SeedUserPrefix = 'SEED_ADMIN' | 'SEED_MANAGER' | 'SEED_EMPLOYEE';

export interface DemoPerson {
  key: string;
  // Set for the three users of the core seed: their email comes from
  // <prefix>_EMAIL and they already exist.
  seedPrefix?: SeedUserPrefix;
  firstName: string;
  lastName: string;
  role: Role;
  department: string;
  position: string;
  // The key of the person's manager. The HR Admin is their own manager.
  managerKey: string;
  hiredMonthsAgo: number;
  active: boolean;
  // Whether the payslip of the last full month is already paid.
  lastMonthPaid: boolean;
  // A working day (counted back from today) on which the person checked in
  // but never checked out.
  missingCheckOutDaysAgo?: number;
}

export const DEMO_EMAIL_DOMAIN = 'hrms.local';

// Basic salary of each job title.
export const BASIC_SALARIES: Record<string, number> = {
  'HR Administrator': 6500,
  'HR Specialist': 3600,
  'HR Officer': 3200,
  'IT Manager': 5200,
  'Senior Software Developer': 5200,
  'Software Developer': 4000,
  'Frontend Developer': 4000,
  'QA Engineer': 3800,
  'Systems Administrator': 4200,
  'Finance Manager': 5800,
  'Financial Analyst': 4100,
  Accountant: 3700,
  'Sales Manager': 5600,
  'Account Executive': 3400,
  'Sales Coordinator': 3100,
  'Sales Representative': 3000,
};

// Managers come before the people they manage.
export const DEMO_PEOPLE: readonly DemoPerson[] = [
  {
    key: 'admin',
    seedPrefix: 'SEED_ADMIN',
    firstName: 'System',
    lastName: 'Admin',
    role: Role.HRAdmin,
    department: 'Human Resources',
    position: 'HR Administrator',
    managerKey: 'admin',
    hiredMonthsAgo: 36,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'manager',
    seedPrefix: 'SEED_MANAGER',
    firstName: 'Team',
    lastName: 'Manager',
    role: Role.Manager,
    department: 'Information Technology',
    position: 'IT Manager',
    managerKey: 'admin',
    hiredMonthsAgo: 34,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'employee',
    seedPrefix: 'SEED_EMPLOYEE',
    firstName: 'Team',
    lastName: 'Employee',
    role: Role.Employee,
    department: 'Information Technology',
    position: 'Software Developer',
    managerKey: 'manager',
    hiredMonthsAgo: 33,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'yousef',
    firstName: 'Yousef',
    lastName: 'Hamdan',
    role: Role.Manager,
    department: 'Finance',
    position: 'Finance Manager',
    managerKey: 'admin',
    hiredMonthsAgo: 30,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'khaled',
    firstName: 'Khaled',
    lastName: 'Mansour',
    role: Role.Manager,
    department: 'Sales',
    position: 'Sales Manager',
    managerKey: 'admin',
    hiredMonthsAgo: 28,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'lina',
    firstName: 'Lina',
    lastName: 'Haddad',
    role: Role.Employee,
    department: 'Human Resources',
    position: 'HR Specialist',
    managerKey: 'admin',
    hiredMonthsAgo: 22,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'daniel',
    firstName: 'Daniel',
    lastName: 'Brooks',
    role: Role.Employee,
    department: 'Human Resources',
    position: 'HR Officer',
    managerKey: 'admin',
    hiredMonthsAgo: 9,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'omar',
    firstName: 'Omar',
    lastName: 'Khalil',
    role: Role.Employee,
    department: 'Information Technology',
    position: 'Senior Software Developer',
    managerKey: 'manager',
    hiredMonthsAgo: 26,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'sara',
    firstName: 'Sara',
    lastName: 'Nasser',
    role: Role.Employee,
    department: 'Information Technology',
    position: 'QA Engineer',
    managerKey: 'manager',
    hiredMonthsAgo: 18,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'james',
    firstName: 'James',
    lastName: 'Carter',
    role: Role.Employee,
    department: 'Information Technology',
    position: 'Systems Administrator',
    managerKey: 'manager',
    hiredMonthsAgo: 15,
    active: true,
    lastMonthPaid: false,
    missingCheckOutDaysAgo: 9,
  },
  {
    key: 'rania',
    firstName: 'Rania',
    lastName: 'Odeh',
    role: Role.Employee,
    department: 'Information Technology',
    position: 'Frontend Developer',
    managerKey: 'manager',
    hiredMonthsAgo: 7,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'maya',
    firstName: 'Maya',
    lastName: 'Saleh',
    role: Role.Employee,
    department: 'Finance',
    position: 'Accountant',
    managerKey: 'yousef',
    hiredMonthsAgo: 20,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'emily',
    firstName: 'Emily',
    lastName: 'Turner',
    role: Role.Employee,
    department: 'Finance',
    position: 'Financial Analyst',
    managerKey: 'yousef',
    hiredMonthsAgo: 11,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'nour',
    firstName: 'Nour',
    lastName: 'Awad',
    role: Role.Employee,
    department: 'Sales',
    position: 'Sales Representative',
    managerKey: 'khaled',
    hiredMonthsAgo: 14,
    active: true,
    lastMonthPaid: true,
  },
  {
    key: 'michael',
    firstName: 'Michael',
    lastName: 'Reed',
    role: Role.Employee,
    department: 'Sales',
    position: 'Account Executive',
    managerKey: 'khaled',
    hiredMonthsAgo: 12,
    active: true,
    lastMonthPaid: false,
  },
  {
    key: 'hala',
    firstName: 'Hala',
    lastName: 'Qasem',
    role: Role.Employee,
    department: 'Sales',
    position: 'Sales Coordinator',
    managerKey: 'khaled',
    hiredMonthsAgo: 8,
    active: true,
    lastMonthPaid: true,
    missingCheckOutDaysAgo: 12,
  },
  {
    key: 'tariq',
    firstName: 'Tariq',
    lastName: 'Zaid',
    role: Role.Employee,
    department: 'Sales',
    position: 'Sales Representative',
    managerKey: 'khaled',
    hiredMonthsAgo: 24,
    active: false,
    lastMonthPaid: false,
  },
];

export const demoEmailOf = (person: DemoPerson): string =>
  `${person.firstName}.${person.lastName}@${DEMO_EMAIL_DOMAIN}`.toLowerCase();

// Who records a decision: the person's own manager, or the HR Admin.
export type DeciderKey = 'manager' | 'admin';

interface DemoRequestBase {
  personKey: string;
  // The reason is the natural key of a demo request: one person never has two
  // requests of the same type with the same reason.
  reason: string;
  // Working days before today (negative) on which the request was submitted.
  createdDay: number;
  createdTime: string;
  decision?: {
    status: RequestStatus.Approved | RequestStatus.Rejected;
    by: DeciderKey;
    day: number;
    time: string;
    // Whether the employee already read the notification of the decision.
    read: boolean;
  };
}

export interface DemoLeaveScript extends DemoRequestBase {
  type: 'leave';
  leaveType: string;
  // Working days from today: negative in the past, positive in the future.
  startDay: number;
  endDay: number;
}

export interface DemoLoanScript extends DemoRequestBase {
  type: 'loan';
  loanAmount: number;
}

export interface DemoPermissionScript extends DemoRequestBase {
  type: 'permission';
  day: number;
  startTime: string;
  endTime: string;
}

export type DemoRequestScript =
  DemoLeaveScript | DemoLoanScript | DemoPermissionScript;

const approved = (
  by: DeciderKey,
  day: number,
  time: string,
  read: boolean,
): DemoRequestBase['decision'] => ({
  status: RequestStatus.Approved,
  by,
  day,
  time,
  read,
});

const rejected = (
  by: DeciderKey,
  day: number,
  time: string,
  read: boolean,
): DemoRequestBase['decision'] => ({
  status: RequestStatus.Rejected,
  by,
  day,
  time,
  read,
});

// 25 requests: 10 Pending, 11 Approved and 4 Rejected.
export const DEMO_REQUESTS: readonly DemoRequestScript[] = [
  // The demo employee.
  {
    type: 'leave',
    personKey: 'employee',
    leaveType: 'Annual',
    startDay: 8,
    endDay: 10,
    reason: 'Family wedding out of town',
    createdDay: -1,
    createdTime: '09:12:40',
  },
  {
    type: 'loan',
    personKey: 'employee',
    loanAmount: 1200,
    reason: 'New laptop for evening courses',
    createdDay: -4,
    createdTime: '10:05:12',
    decision: approved('manager', -2, '11:20:05', false),
  },
  {
    type: 'permission',
    personKey: 'employee',
    day: -1,
    startTime: '14:00:00',
    endTime: '16:00:00',
    reason: 'Dentist appointment',
    createdDay: -4,
    createdTime: '08:47:33',
    decision: approved('manager', -3, '09:30:18', false),
  },
  {
    type: 'leave',
    personKey: 'employee',
    leaveType: 'Sick',
    startDay: -11,
    endDay: -11,
    reason: 'Flu with high fever',
    createdDay: -11,
    createdTime: '07:41:09',
    decision: approved('manager', -11, '08:55:47', true),
  },
  {
    type: 'loan',
    personKey: 'employee',
    loanAmount: 5000,
    reason: 'Car down payment',
    createdDay: -20,
    createdTime: '13:16:51',
    decision: rejected('manager', -18, '12:02:30', true),
  },
  // The demo manager's team.
  {
    type: 'leave',
    personKey: 'omar',
    leaveType: 'Annual',
    startDay: 14,
    endDay: 18,
    reason: 'Winter holiday with family',
    createdDay: -2,
    createdTime: '11:34:02',
  },
  {
    type: 'loan',
    personKey: 'omar',
    loanAmount: 2500,
    reason: 'Home repairs after a water leak',
    createdDay: -15,
    createdTime: '09:58:27',
    decision: approved('manager', -14, '10:41:13', true),
  },
  {
    type: 'permission',
    personKey: 'sara',
    day: 1,
    startTime: '09:00:00',
    endTime: '10:30:00',
    reason: 'Medical check-up',
    createdDay: -1,
    createdTime: '15:22:48',
  },
  {
    type: 'leave',
    personKey: 'sara',
    leaveType: 'Annual',
    startDay: -4,
    endDay: -3,
    reason: 'Moving to a new apartment',
    createdDay: -12,
    createdTime: '10:17:36',
    decision: approved('manager', -11, '13:05:59', true),
  },
  {
    type: 'permission',
    personKey: 'james',
    day: -2,
    startTime: '08:00:00',
    endTime: '10:00:00',
    reason: 'Car service appointment',
    createdDay: -4,
    createdTime: '14:08:21',
    decision: approved('manager', -3, '09:12:44', true),
  },
  {
    type: 'loan',
    personKey: 'james',
    loanAmount: 800,
    reason: 'Medical bills',
    createdDay: -3,
    createdTime: '12:46:10',
  },
  {
    type: 'leave',
    personKey: 'rania',
    leaveType: 'Annual',
    startDay: 5,
    endDay: 6,
    reason: 'Short trip with friends',
    createdDay: -6,
    createdTime: '09:03:55',
    decision: rejected('manager', -5, '10:28:31', false),
  },
  {
    type: 'permission',
    personKey: 'rania',
    day: 3,
    startTime: '13:00:00',
    endTime: '15:00:00',
    reason: 'University exam',
    createdDay: -1,
    createdTime: '10:39:14',
  },
  // The demo manager, decided by the HR Admin.
  {
    type: 'leave',
    personKey: 'manager',
    leaveType: 'Annual',
    startDay: 21,
    endDay: 25,
    reason: 'End of year family holiday',
    createdDay: -2,
    createdTime: '16:02:07',
  },
  {
    type: 'loan',
    personKey: 'manager',
    loanAmount: 3000,
    reason: 'School fees for the new term',
    createdDay: -25,
    createdTime: '10:44:50',
    decision: approved('admin', -24, '09:18:26', true),
  },
  // Human Resources.
  {
    type: 'leave',
    personKey: 'daniel',
    leaveType: 'Annual',
    startDay: 10,
    endDay: 12,
    reason: 'Visiting family abroad',
    createdDay: -1,
    createdTime: '11:51:38',
  },
  // Finance.
  {
    type: 'loan',
    personKey: 'yousef',
    loanAmount: 4000,
    reason: 'Apartment rent deposit',
    createdDay: -2,
    createdTime: '13:27:19',
  },
  {
    type: 'leave',
    personKey: 'maya',
    leaveType: 'Annual',
    startDay: -9,
    endDay: -8,
    reason: "Sister's wedding",
    createdDay: -16,
    createdTime: '08:36:42',
    decision: approved('manager', -15, '12:14:08', true),
  },
  {
    type: 'permission',
    personKey: 'maya',
    day: 2,
    startTime: '11:00:00',
    endTime: '12:00:00',
    reason: 'Appointment at a government office',
    createdDay: -1,
    createdTime: '09:45:23',
  },
  {
    type: 'loan',
    personKey: 'emily',
    loanAmount: 1500,
    reason: 'Personal expenses',
    createdDay: -10,
    createdTime: '14:33:05',
    decision: rejected('manager', -9, '11:07:52', true),
  },
  // Sales.
  {
    type: 'permission',
    personKey: 'khaled',
    day: -3,
    startTime: '08:00:00',
    endTime: '09:30:00',
    reason: 'Vehicle registration renewal',
    createdDay: -5,
    createdTime: '15:48:16',
    decision: approved('admin', -4, '10:22:37', true),
  },
  {
    type: 'leave',
    personKey: 'nour',
    leaveType: 'Sick',
    startDay: -7,
    endDay: -7,
    reason: 'Severe migraine',
    createdDay: -7,
    createdTime: '07:52:11',
    decision: approved('manager', -7, '09:04:29', true),
  },
  {
    type: 'leave',
    personKey: 'nour',
    leaveType: 'Annual',
    startDay: 7,
    endDay: 8,
    reason: "Brother's graduation",
    createdDay: -3,
    createdTime: '10:11:57',
  },
  {
    type: 'loan',
    personKey: 'michael',
    loanAmount: 2000,
    reason: 'Tuition fees',
    createdDay: -13,
    createdTime: '09:26:34',
    decision: approved('manager', -12, '14:51:03', true),
  },
  {
    type: 'permission',
    personKey: 'hala',
    day: -1,
    startTime: '14:30:00',
    endTime: '16:00:00',
    reason: 'Personal errand',
    createdDay: -3,
    createdTime: '12:19:45',
    decision: rejected('manager', -2, '13:37:20', false),
  },
];
