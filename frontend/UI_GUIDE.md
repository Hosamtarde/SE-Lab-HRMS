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
7. Check every page at 1280px and at 360px width. Nothing may scroll sideways.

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

## UI kit (`src/components/ui`)

Import from `../components/ui`.

| Component | When to use |
|---|---|
| `Button` | Every action. `variant`: `primary` (the main action, one per form), `secondary` (other actions), `dangerOutline` (destructive or leaving actions such as Logout, Reject), `danger` (only the confirm button of a destructive `ConfirmDialog`). `loading` shows a spinner and disables the button. `icon` takes a lucide icon. |
| `ButtonLink` | Navigation that looks like a button (for example "Back to dashboard"). |
| `Field` | Wraps one control. Gives it the label, an optional `hint` and the inline `error`, and links them with `id`, `aria-describedby` and `aria-invalid`. Do not set the `id` yourself. |
| `Input` | Text, email, password, date and number fields. `leading` puts an icon inside the field. |
| `Select` | A native `<select>`; pass `<option>` elements as children. The first option is the placeholder with `value=""`. |
| `Badge` | Short labels such as a role or a status. `tone`: `neutral`, `brand`, `success`, `warning`, `danger`, `info`. |
| `Spinner` | Small loading indicator inside another component. |
| `Panel` | A white card with an optional `title`, `description` and `actions`. Group form sections and page blocks in panels. |
| `EmptyState` | A list or page with nothing to show yet (icon, title, description, optional action). |
| `ErrorState` | A page or panel that could not be loaded or opened (`role="alert"`, optional `onRetry`). |
| `ConfirmDialog` | A modal that confirms a destructive action (`title`, `message`, `confirmLabel`, `loading`, `error`, `onConfirm`, `onCancel`). Escape closes it, Tab stays inside it, and focus returns to the button that opened it. Show the server error through `error`. |

Other shared pieces:

- `Loading` (`src/components/Loading.tsx`): the standard "Loading..." line with a spinner (`role="status"`).
- `ErrorMessage` (`src/components/ErrorMessage.tsx`): an inline server error inside a form or panel.
- `PageHeader` (`src/components/layout/PageHeader.tsx`): the page title (`h1`) and optional actions.
  Every page starts with it.

## Loading, empty and error states

| Situation | Show |
|---|---|
| Data is loading | `Loading` |
| The list is empty | `EmptyState` inside the panel |
| The whole page or panel failed | `ErrorState` (with `onRetry` when a reload makes sense) |
| A form submit failed | `ErrorMessage` above the form fields |
| A field is invalid | the `error` prop of `Field` |
| A form succeeded | a success message with `role="status"` (see `AddEmployeePage`) |

## Layout and navigation

- `Layout` (`src/components/Layout.tsx`) is the frame for every page except the landing page and login: the top bar and
  the content area (max width 1440px, 32px side padding, 16px on small screens).
- Top bar: logo on the left, navigation links in the center, notification slot and user menu on
  the right. Below 768px the links move into the menu button.
- The links come from one file, `src/app/nav.ts`:

  ```ts
  { label: 'Add employee', to: '/employees/new', minRole: 'HR Admin' }
  ```

  `minRole` uses the role hierarchy (Employee < Manager < HR Admin), so a link with
  `minRole: 'Manager'` is shown to Managers and HR Admins. To add a page, add its route in
  `App.tsx` and its link in `nav.ts`; do not edit the top bar.
- Pages that need a role use `ProtectedRoute`; a role that is too low sees the 403 page
  (`ForbiddenPage`). Unknown paths show the 404 page (`NotFoundPage`).

## Forms

- Use `Panel`s for the sections and a two-column grid inside them:
  `<div className="grid gap-4 sm:grid-cols-2">`.
- Validate on submit, show errors with `Field`, and keep the backend's messages for server errors.
- Put the primary `Button` at the end of the form, aligned right, with `loading` while saving.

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
