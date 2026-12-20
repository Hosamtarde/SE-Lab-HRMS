import {
  Bell,
  ChevronDown,
  Clock,
  FileText,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { FOOTER_TEXT } from '../components/auth/AuthLayout';
import { Logo } from '../components/auth/Logo';
import { NameArt } from '../components/auth/NameArt';
import { Network } from '../components/auth/Network';
import { ButtonLink } from '../components/ui';

const facts = [
  { value: '5', label: 'Functions in one system' },
  { value: '3', label: 'Roles, each with its own access' },
  { value: '3', label: 'Request types: leave, loan and permission' },
];

const blocks: { title: string; text: string; points: string[]; icon: LucideIcon }[] = [
  {
    title: 'Employees and departments',
    text: 'A profile for every employee, linked to a department. HR Admins add employees and keep their details up to date.',
    points: [
      'Employee profiles and edits',
      'Departments and team managers',
      'Accounts created by the HR Admin',
      'Deactivation instead of deletion',
    ],
    icon: Users,
  },
  {
    title: 'Attendance',
    text: 'Employees check in when they start and check out when they finish. The system calculates the working hours for every day.',
    points: [
      'Check-in and check-out',
      'One check-in and one check-out per day',
      'Check-out only after check-in',
      'Working hours calculated automatically',
    ],
    icon: Clock,
  },
  {
    title: 'Leave, loan and permission requests',
    text: 'Employees submit a request and follow its status; the manager of their team approves or rejects it, and the employee is notified.',
    points: [
      'Leave, loan and permission requests',
      'Every new request starts as Pending',
      'Approval or rejection by the team manager',
      'A notification when a request is processed',
    ],
    icon: FileText,
  },
  {
    title: 'Dashboard by role',
    text: 'Each user opens a dashboard that matches their role: their own data, their team or the whole organization.',
    points: [
      'Own attendance and requests for employees',
      'Team data for managers',
      'Data for all employees for HR Admins',
      'Opens right after you log in',
    ],
    icon: LayoutDashboard,
  },
];

const more: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: 'Secure login',
    text: 'Sign in with your email and password. Only active accounts can log in.',
    icon: KeyRound,
  },
  {
    title: 'Role-based access',
    text: 'Employee, Manager and HR Admin, each higher role with everything the role below it has.',
    icon: ShieldCheck,
  },
  {
    title: 'Notifications',
    text: 'Employees are notified when a manager approves or rejects one of their requests.',
    icon: Bell,
  },
];

const roles = [
  {
    title: 'Employee',
    text: 'Checks in and out, submits leave, loan and permission requests and sees their own dashboard.',
  },
  {
    title: 'Manager',
    text: 'Everything an employee does, plus approving or rejecting team requests and seeing team data.',
  },
  {
    title: 'HR Admin',
    text: 'Everything a manager does, plus adding and managing employees and seeing data for everyone.',
  },
];

const faq = [
  {
    q: 'Who creates the accounts?',
    a: 'The HR Admin adds every employee and creates their account. There is no self sign-up.',
  },
  {
    q: 'What does each user see?',
    a: 'Employees see their own data. Managers also see their team, and HR Admins see everyone.',
  },
  {
    q: 'Who approves a request?',
    a: "A manager of the employee's team, and only while the request is still Pending.",
  },
  {
    q: 'How are working hours calculated?',
    a: 'The system calculates them from the check-in and check-out times of the day. Nobody types them in.',
  },
  {
    q: 'Can I check in more than once a day?',
    a: 'No. Each employee has one check-in and one check-out per day, and the check-out must come after the check-in.',
  },
  {
    q: 'What happens when an employee leaves?',
    a: 'Employees are never deleted. The HR Admin deactivates the account, and a deactivated account cannot log in.',
  },
];

const container = 'mx-auto w-full max-w-[1200px] px-5 sm:px-8';

// Decorative frame in the place of a screen capture: line art and the icon of the block.
function BlockArt({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div
      className="relative aspect-[10/7] w-full overflow-hidden rounded-surface border border-ink-200 bg-brand-50 shadow-md"
      aria-hidden="true"
    >
      <Network />
      <div className="absolute inset-0 grid place-items-center">
        <span className="grid size-24 place-items-center rounded-dialog border border-ink-200 bg-white shadow-card sm:size-28">
          <Icon className="size-12 text-brand-700 sm:size-14" strokeWidth={1.5} />
        </span>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-dvh bg-white text-ink-900">
      <header className="sticky top-0 z-30 border-b border-ink-200 bg-white/90 backdrop-blur">
        <div className={`${container} flex h-16 items-center justify-between gap-4`}>
          <Logo />
          <nav aria-label="Sections" className="hidden items-center gap-7 text-base font-medium text-ink-700 md:flex">
            <a href="#modules" className="rounded hover:text-brand-700">Inside the system</a>
            <a href="#roles" className="rounded hover:text-brand-700">By role</a>
            <a href="#faq" className="rounded hover:text-brand-700">Frequently asked questions</a>
          </nav>
          <div className="flex items-center gap-3 sm:gap-5">
            {isAuthenticated ? (
              <ButtonLink to="/">Open dashboard</ButtonLink>
            ) : (
              <ButtonLink to="/login">Sign in</ButtonLink>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <section className="overflow-hidden bg-brand-50">
          <div className={`${container} pt-12 text-center lg:pt-20`}>
            <p className="text-base font-semibold text-brand-700">An HR system for employees, managers and HR</p>
            <h1 className="mx-auto mt-3 max-w-3xl text-3xl leading-[1.3] font-bold tracking-tight text-balance text-ink-900 sm:text-5xl">
              Human resources management in one place.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-ink-600">
              Employees and departments, attendance, leave, loan and permission requests and a dashboard, for
              employees, managers and HR admins.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/login" size="lg">Sign in</ButtonLink>
            </div>
          </div>
          <div className="mt-10 flex justify-center lg:mt-14">
            <NameArt />
          </div>
        </section>

        <section className="border-y border-ink-200 bg-white py-12 sm:py-16">
          <div className={container}>
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">What it covers</h2>
            <dl className="mt-8 grid gap-8 text-center sm:grid-cols-3">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-5xl font-bold tabular-nums text-brand-700">{fact.value}</dt>
                  <dd className="mt-2 text-lg text-ink-700">{fact.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="modules" className="scroll-mt-16 bg-white py-14 sm:py-20">
          <div className={container}>
            <h2 className="mx-auto max-w-3xl text-center text-2xl font-bold tracking-tight text-balance sm:text-4xl">
              Your daily HR work on one platform
            </h2>
            <div className="mt-14 flex flex-col gap-20 sm:gap-28">
              {blocks.map((block, index) => (
                <div key={block.title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
                  <div className={index % 2 === 1 ? 'lg:order-2' : undefined}>
                    <h3 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{block.title}</h3>
                    <p className="mt-4 text-lg leading-8 text-ink-600">{block.text}</p>
                    <ul className="mt-6 border-t border-ink-200">
                      {block.points.map((point) => (
                        <li key={point} className="border-b border-ink-200 py-3 text-base font-medium text-ink-800">
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <BlockArt icon={block.icon} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-ink-200 bg-brand-50 py-14 sm:py-20">
          <div className={container}>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Also included</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {more.map(({ title, text, icon: Icon }) => (
                <div key={title} className="rounded-surface border border-ink-200 bg-white p-6">
                  <Icon className="size-8 text-brand-600" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mt-4 text-lg font-semibold text-ink-900">{title}</h3>
                  <p className="mt-2 text-base leading-7 text-ink-600">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="roles" className="scroll-mt-16 bg-white py-14 sm:py-20">
          <div className={container}>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">What each role gets</h2>
            <dl className="mt-8 grid gap-8 md:grid-cols-3">
              {roles.map((role) => (
                <div key={role.title} className="border-t-2 border-brand-600 pt-4">
                  <dt className="text-lg font-semibold text-ink-900">{role.title}</dt>
                  <dd className="mt-2 text-base leading-7 text-ink-700">{role.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="faq" className="scroll-mt-16 border-t border-ink-200 bg-brand-50 py-14 sm:py-20">
          <div className={`${container} max-w-[860px]`}>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Frequently asked questions</h2>
            <div className="mt-8 border-t border-ink-300">
              {faq.map((item) => (
                <details key={item.q} className="group border-b border-ink-300">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded py-5 text-lg font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <ChevronDown
                      className="size-5 shrink-0 text-ink-500 transition-transform group-open:rotate-180"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pb-5 text-base leading-7 text-ink-700">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-brand-700 py-12 text-white sm:py-14">
          <div className={`${container} flex flex-wrap items-center justify-between gap-6`}>
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Sign in to your account</h2>
              <p className="mt-2 text-base text-white/90">Accounts are created by the HR Admin.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink
                to="/login"
                size="lg"
                variant="secondary"
                className="border-transparent bg-white font-semibold text-brand-800 hover:bg-brand-50 focus-visible:outline-white"
              >
                Sign in
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-200 bg-white py-8">
        <div className={`${container} flex flex-wrap items-start justify-between gap-8`}>
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-base text-ink-700">
            <a href="#modules" className="rounded hover:text-brand-700">Inside the system</a>
            <a href="#roles" className="rounded hover:text-brand-700">By role</a>
            <Link to="/login" className="rounded hover:text-brand-700">Sign in</Link>
          </nav>
          <p className="w-full text-sm text-ink-600">{FOOTER_TEXT}</p>
        </div>
      </footer>
    </div>
  );
}
