import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from '../layout/PageHeader';
import { ActionBar, BackLink, DetailGrid, DetailHero } from './Detail';
import { FilterBar, SearchInput } from './Filters';
import { Modal } from './Modal';
import { DescriptionList } from './Panel';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Edit payslip"
        description="The net is recalculated."
        footer={<button type="button">Save</button>}
      >
        <input aria-label="Bonuses" />
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('is a labelled dialog that focuses its first control and closes with Escape', () => {
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Edit payslip' });
    within(dialog).getByText('The net is recalculated.');
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }));
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Tab inside the dialog', () => {
    render(<ModalHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog');
    const close = within(dialog).getByRole('button', { name: 'Close' });
    const save = within(dialog).getByRole('button', { name: 'Save' });

    save.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);

    within(dialog).getByLabelText('Bonuses').focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Bonuses'));
    fireEvent.keyDown(dialog, { key: 'a' });
    screen.getByRole('dialog');
  });

  it('closes from the backdrop and from the Close button', () => {
    render(<ModalHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    fireEvent.click(document.querySelector('[aria-hidden="true"].absolute') as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['sm', 'lg'] as const)('renders the %s size without a footer or body', (size) => {
    render(<Modal open size={size} onClose={() => {}} title="Small" />);

    expect(screen.getByRole('dialog').className).toContain(
      size === 'sm' ? 'max-w-md' : 'max-w-3xl',
    );
  });
});

describe('SearchInput', () => {
  it('reports the text after a pause and clears at once', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { rerender } = render(
      <SearchInput value="" onChange={onChange} placeholder="Search employees" />,
    );
    const input = screen.getByRole('searchbox', { name: 'Search employees' });

    fireEvent.change(input, { target: { value: 'sa' } });
    expect(onChange).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(onChange).toHaveBeenCalledWith('sa');

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange).toHaveBeenLastCalledWith('');

    rerender(<SearchInput value="omar" onChange={onChange} placeholder="Search employees" />);
    expect((input as HTMLInputElement).value).toBe('omar');
    vi.useRealTimers();
  });
});

describe('layout parts', () => {
  it('renders a filter bar, a description list and an action bar', () => {
    render(
      <>
        <FilterBar className="extra">
          <span>Filters</span>
        </FilterBar>
        <DescriptionList items={[{ label: 'Month', value: 'November 2026' }]} />
        <ActionBar>
          <button type="button">Edit</button>
        </ActionBar>
      </>,
    );

    expect(screen.getByText('Filters').parentElement?.className).toContain('extra');
    expect(screen.getByText('Month').tagName).toBe('DT');
    expect(screen.getByText('November 2026').tagName).toBe('DD');
    screen.getByRole('button', { name: 'Edit' });
  });

  it.each([
    [2, 'sm:grid-cols-2'],
    [3, 'sm:grid-cols-3'],
    [4, 'sm:grid-cols-4'],
  ])('shows a hero with %s stats', (count, columns) => {
    const stats = ['Basic salary', 'Bonuses', 'Deductions', 'Net'].slice(0, count).map((label) => ({
      label,
      value: '₪1.00',
    }));
    render(
      <DetailHero
        name="Sara Ahmad"
        eyebrow="Issued 28 Nov 2026"
        position="Developer"
        department="Sales"
        badge={<span>Paid</span>}
        stats={stats}
      />,
    );

    screen.getByRole('heading', { level: 1, name: 'Sara Ahmad' });
    screen.getByText('Developer · Sales');
    screen.getByText('SA');
    expect(screen.getByText('Basic salary').closest('dl')?.className).toContain(columns);
  });

  it('shows a dash without a position or department and no stats', () => {
    render(<DetailHero name="Omar" badge={null} stats={[]} />);

    screen.getByText('—');
    expect(document.querySelector('dl')).toBeNull();
  });

  it('lays out a main and a side column and links back', () => {
    render(
      <MemoryRouter>
        <BackLink to="/payroll/me" label="My payslips" />
        <DetailGrid main={<p>Main</p>} side={<p>Side</p>} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'My payslips' }).getAttribute('href')).toBe(
      '/payroll/me',
    );
    expect(screen.getByText('Side').closest('aside')).not.toBeNull();
  });

  it('shows a page description and section tabs with the current one marked', () => {
    render(
      <MemoryRouter initialEntries={['/payroll/payslips']}>
        <PageHeader
          title="Payroll"
          description="Every payslip"
          tabs={[
            { label: 'Payroll runs', to: '/payroll' },
            { label: 'Payslips', to: '/payroll/payslips' },
          ]}
        />
      </MemoryRouter>,
    );

    screen.getByText('Every payslip');
    const tabs = screen.getByRole('navigation', { name: 'Payroll' });
    expect(within(tabs).getByRole('link', { name: 'Payslips' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(
      within(tabs).getByRole('link', { name: 'Payroll runs' }).hasAttribute('aria-current'),
    ).toBe(false);
  });
});
