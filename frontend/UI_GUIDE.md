# BestHR UI guide

The rules for every screen in the frontend. Read this before you add or change a page.

## Rules

1. Build new pages only from the components below. Do not write a new button, input or card
   with its own classes.
2. No hardcoded colors. Use the tokens (`bg-brand-700`, `text-ink-600`, `border-danger-border`).
   Never write a hex value, `rgb()` or a Tailwind default palette color in a component.
3. No blue. The brand is teal; the default Tailwind palette is switched off in `src/index.css`, so
   classes such as `bg-blue-500` do not exist.
4. Every page that loads data shows a loading state, an empty state and an error state.
5. Keep text contrast at WCAG AA: body text uses `text-ink-900`, secondary text `text-ink-600`.
   On the canvas background use `text-ink-600` or darker. White text goes on `bg-brand-700` or darker.
6. Keep the keyboard focus visible. The global `:focus-visible` outline is set in `src/index.css`;
   do not remove it with `outline-none` unless the element shows a focus ring of its own (Input and Select do).
7. Check every page at 1440px and at 360px width. Nothing may scroll sideways.
8. Nothing on screen is a dead control. A card, link or button either works or leads to an existing
   route the role can open; a control for something outside the five functions is left out.

## Stack

Tailwind CSS v4 (Vite plugin), IBM Plex Sans (weights 400, 500, 600, 700), `lucide-react` icons,
and `cn()` from `src/lib/cn.ts` to join class names (`clsx` + `tailwind-merge`).

## Tokens (`src/index.css`, `@theme`)

| Group | Tokens | Use |
|---|---|---|
| Brand | `brand-50` … `brand-950` (teal) | Primary buttons (`brand-700`), active links, highlights |
| Neutrals | `ink-0` … `ink-900` | Text, borders, light backgrounds |
| Canvas | `canvas` | Page background |
| Status | `success`, `warning`, `danger`, `info`, each with `-bg` and `-border` | Messages, badges, field errors |
| Accent | `accent`, `accent-soft` (amber) | Rare highlights only |
| Text | `text-xs` 13, `sm` 14, `base` 15, `md` 16, `lg` 18, `xl` 22, `2xl` 28, `3xl` 36 px | |
| Radius | `rounded-control` 10px, `rounded-surface` 16px, `rounded-dialog` 20px | Controls, panels, dialogs |
| Shadow | `shadow-sm`, `shadow-card`, `shadow-card-hover`, `shadow-md`, `shadow-lg` | |
| Motion | `animate-fade-in`, `animate-scale-in` (menus, dialogs), `animate-rise` (messages), `animate-shimmer` (skeletons), `animate-ping-soft` (unread badge) | Always behind `motion-safe:` or stopped by the reduced-motion rule |

## UI kit (`src/components/ui`)

Import from `../components/ui`.

| Component | When to use |
|---|---|
| `Button` | Every action. `variant`: `primary` (the main action, one per form), `secondary` (other actions), `ghost` and `subtle` (quiet actions), `dangerOutline` (destructive actions such as Reject), `danger` (only the confirm button of a destructive `ConfirmDialog`). `size`: `sm`, `md` (40px), `lg`. `loading` shows a spinner and disables the button. `icon` and `iconEnd` take a lucide icon. |
| `IconButton` | A square button with only an icon. `label` becomes its `aria-label` and tooltip. |
| `ButtonLink` | Navigation that looks like a button (for example "Back to dashboard"). |
| `Field` | Wraps one control. Gives it the label, an optional `hint` and the inline `error`, and links them with `id`, `aria-describedby` and `aria-invalid`. Do not set the `id` yourself. |
| `Input` | Text, email, password, date and number fields. `leading` puts an icon inside the field. |
| `Textarea` | Longer text such as the reason of a request. |
| `Select` | A native `<select>`; pass `<option>` elements as children. The first option is the placeholder with `value=""`. |
| `Badge` | Short labels such as a role or a status. `tone`: `neutral`, `brand`, `success`, `warning`, `danger`, `info`. `dot` adds the status dot used in tables. |
| `Avatar`, `PersonCell` | Initials of a person; `PersonCell` adds the name and a subtitle in the first column of a table. |
| `DataTable` | Every list of records. Brand-tinted header, zebra rows with a brand hover; below 768px it becomes a card list. `Column.mobile` places a column in the card: `primary`, `aside`, `meta`, `footer` or `hidden`. The `primary` column is the row header. `rowHref` and `rowLabel` make each row a link to its details. A column with `sort` gets a sortable header button when the table receives `sort` and `onSort`. |
| `Pagination` | The footer of a list: the count ("5 payslips") when everything fits on one page, otherwise the range, the page numbers and the previous and next buttons. Ten rows per page. |
| `SearchInput`, `FilterBar` | The search field (with a clear button) and the row of filters above a list. |
| `BackLink`, `DetailHero`, `DetailGrid`, `ActionBar` | A details page: the link back to the list, the header card with the person and the key amounts, the two-column body, and the actions at the end. |
| `Modal` | A dialog with a form, such as editing a payslip (`title`, `description`, `footer`). Escape closes it and Tab stays inside it. |
| `Popover`, `MenuItem`, `MenuDivider` | Dropdown menus. Arrow keys, Home and End move between items, Escape closes and returns focus. `fixed` keeps a row menu visible inside a scrolling table. |
| `HeroBanner`, `heroSolid`, `heroOutline` | The greeting banner at the top of the dashboard and its two button styles. |
| `StatCard`, `StatCardSkeleton` | A number card. With `to` it is a link with a hover lift. |
| `SegmentedBar`, `RankedBars` | Plain CSS bars for existing numbers, with a text label for screen readers. No chart library. |
| `WorkdayRibbon` | The check-in and check-out times of a day on a time line. |
| `Notice` | The success message after a form or an action (`role="status"`). |
| `Skeleton`, `SkeletonRows` | Loading placeholders in the shape of the content. |
| `Spinner` | Small loading indicator inside another component. |
| `Panel` | A white card with an optional `title`, `description`, `actions` and `footer`. `flush` removes the padding for a table or list. Group form sections and page blocks in panels. |
| `EmptyState` | A list or page with nothing to show yet (icon, title, description, optional action). |
| `ErrorState` | A page or panel that could not be loaded or opened (`role="alert"`, optional `onRetry`). |
| `ConfirmDialog` | A modal that confirms an action (`title`, `message`, `confirmLabel`, `loading`, `error`, `onConfirm`, `onCancel`); `tone` is `danger` (default, destructive actions) or `primary` (for example Mark as paid). Escape closes it, Tab stays inside it, and focus returns to the button that opened it. Show the server error through `error`. |

Other shared pieces:

- `Loading` (`src/components/Loading.tsx`): the standard "Loading..." line with a spinner (`role="status"`).
- `ErrorMessage` (`src/components/ErrorMessage.tsx`): an inline server error inside a form or panel.
- `PageHeader` (`src/components/layout/PageHeader.tsx`): the page title (`h1`), an optional
  description, actions and section tabs (`SectionTabs`, `src/components/layout/SectionTabs.tsx`).
  Every page starts with it.

## Loading, empty and error states

| Situation | Show |
|---|---|
| Data is loading | `SkeletonRows` in a list panel, `StatCardSkeleton` for cards, `Loading` for a small inline wait |
| The list is empty | `EmptyState` inside the panel |
| The whole page or panel failed | `ErrorState` (with `onRetry` when a reload makes sense) |
| A form submit failed | `ErrorMessage` above the form fields |
| A field is invalid | the `error` prop of `Field` |
| A form or action succeeded | `Notice` |

## Layout and navigation

- `Layout` (`src/components/Layout.tsx`) is the frame for every page except the landing page and login: the top bar and
  the content area (max width 1440px, 32px side padding, 16px on small screens).
- There is no sidebar. The top bar is a sticky glass bar, 60px high: the BestHR logo on the left,
  the role-based links next to it, and on the right the notification bell and the account menu.
  Below 1024px the links move into the menu button. Escape closes every dropdown.
- The bell (`NotificationBell`) shows the unread count and opens the latest notifications, where one
  can be marked as read; "View all notifications" opens `/notifications`. The account menu
  (`AccountMenu`) shows the initials, name, email and role, and signs out.
- The links come from one file, `src/app/nav.ts`:

  ```ts
  { label: 'Employees', to: '/employees', icon: Users, minRole: 'HR Admin' }
  ```

  `minRole` uses the role hierarchy (Employee < Manager < HR Admin), so a link with
  `minRole: 'Manager'` is shown to Managers and HR Admins. `maxRole` hides a link from higher
  roles, and `activeFor` marks the link active for a whole section: "Payroll" (`/payroll`) is for
  the HR Admin only, and "My payslips" (`/payroll/me`, `maxRole: 'Manager'`) for Employees and
  Managers, active on every `/payroll` page they can open. The account menu also links to
  "My payslips". To add a page, add its route in `App.tsx` and its link in `nav.ts`; do not edit
  the top bar.
- Pages that need a role use `ProtectedRoute`; a role that is too low sees the 403 page
  (`ForbiddenPage`). Unknown paths show the 404 page (`NotFoundPage`).

## Payroll and team attendance pages

- Payroll (HR Admin): `PayrollRunsPage` (`/payroll`, totals per month in `StatCard`s and a
  table), `PayrollRunWizardPage` (`/payroll/run`, three steps: month and employees, amounts,
  confirm), `PayrollRunDetailPage` (`/payroll/runs/:month`) and `AllPayslipsPage`
  (`/payroll/payslips`, month and department filters and a search). The three sections are tabs of
  the page header: Payroll runs, Payslips, My payslips.
- `MyPayslipsPage` (`/payroll/me`, every role) and `PayslipPage` (`/payroll/payslips/:id`): the
  HR Admin can edit an Unpaid payslip in a `Modal` and mark it as paid with a `primary`
  `ConfirmDialog`; a Paid payslip shows no actions. Amounts are shown with `formatMoney`
  (`src/lib/money.ts`) and the status with a `Badge` with a dot (Paid `success`, Unpaid
  `warning`).
- Team attendance: a `Panel` with the id `team-attendance` below the personal card of
  `AttendancePage`, for Managers and HR Admins only, with a day input, an employee select, and a
  `DataTable`. The attendance cards of the Manager and HR Admin dashboards link to
  `/attendance#team-attendance`.

## Forms

- Use `Panel`s for the sections and a two-column grid inside them:
  `<div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">`.
- Validate on submit, show errors with `Field`, and keep the backend's messages for server errors.
- Put the primary `Button` at the end of the form, aligned right, with `loading` while saving. A
  secondary Cancel link back to the list goes before it.

## Entrance screens

- "/" is the public landing page (`src/pages/LandingPage.tsx`) for signed-out visitors and the home
  page inside `Layout` for signed-in users. `SessionGate` (`src/app/SessionGate.tsx`) makes the choice.
  The landing page is not in the app navigation.
- Landing sections in order: header, hero with the hand-drawn name (`NameArt`), what it covers,
  inside the system (four blocks), also included (three cards), roles, frequently asked questions,
  call-to-action band, footer. White and `brand-50` alternate; only the call-to-action band is
  solid `brand-700`. The copy describes only the five functions of the system and its three roles.
- Login is a single centred card (`AuthLayout`) over the light network line art (`Network`). The
  password field is `PasswordInput`, which adds the show/hide button.
- Shared pieces live in `src/components/auth`: `AuthLayout`, `Logo`, `NameArt`, `Network`, `PasswordInput`.
- Line art colors come from tokens through `stroke-*` and `fill-*` classes. Animations use
  `motion-safe:` and stop under reduced motion.
