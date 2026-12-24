import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

function Harness({ onConfirm = () => {}, loading = false, error = null as string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <ConfirmDialog
        open={open}
        title="Deactivate employee"
        message="Sara Ahmad will no longer be able to sign in."
        confirmLabel="Deactivate"
        loading={loading}
        error={error}
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

function open() {
  const trigger = screen.getByRole('button', { name: 'Open' });
  trigger.focus();
  fireEvent.click(trigger);
  return screen.getByRole('dialog');
}

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a modal dialog labelled by its title and described by its message', () => {
    render(<Harness />);
    const dialog = open();

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Deactivate employee' })).toBe(dialog);
    const description = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent).toBe('Sara Ahmad will no longer be able to sign in.');
    within(dialog).getByRole('heading', { name: 'Deactivate employee' });
  });

  it('focuses Cancel, closes with Escape and returns the focus', () => {
    render(<Harness />);
    const dialog = open();
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }));

    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open' }));
  });

  it('keeps Tab inside the dialog', () => {
    render(<Harness />);
    const dialog = open();
    const close = within(dialog).getByRole('button', { name: 'Close' });
    const confirm = within(dialog).getByRole('button', { name: 'Deactivate' });

    confirm.focus();
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirm);
  });

  it('closes from the Close button and from the backdrop', () => {
    render(<Harness />);
    fireEvent.click(within(open()).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    const dialog = open();
    fireEvent.click(dialog.previousElementSibling as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('calls onConfirm from the confirm button', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    const dialog = open();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows the loading state and ignores Escape while loading', () => {
    render(<Harness loading />);
    const dialog = open();

    const confirm = within(dialog).getByRole('button', { name: 'Deactivate' });
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect((confirm as HTMLButtonElement).disabled).toBe(true);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    screen.getByRole('dialog');
  });

  it('shows an error inside the dialog', () => {
    render(<Harness error="Employee is already deactivated" />);
    const dialog = open();

    within(within(dialog).getByRole('alert')).getByText('Employee is already deactivated');
  });
});

describe('ConfirmDialog tone', () => {
  it('uses a primary confirm button for a non-destructive action', () => {
    render(
      <ConfirmDialog
        open
        title="Mark this payslip as paid?"
        message="The employee is notified."
        confirmLabel="Mark as paid"
        tone="primary"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByRole('button', { name: 'Mark as paid' }).className).toContain(
      'bg-brand-700',
    );
  });
});
