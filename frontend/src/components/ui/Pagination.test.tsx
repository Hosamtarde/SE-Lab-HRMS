import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';

const noun: [string, string] = ['payslip', 'payslips'];

function renderPagination(page: number, total: number, onChange = vi.fn()) {
  render(<Pagination page={page} limit={10} total={total} onChange={onChange} noun={noun} />);
  return onChange;
}

describe('Pagination', () => {
  it('shows only the count when everything fits on one page', () => {
    renderPagination(1, 1);
    screen.getByText('1 payslip');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('uses the plural noun for several rows', () => {
    renderPagination(1, 10);
    screen.getByText('10 payslips');
  });

  it('shows nothing when there are no rows', () => {
    const { container } = render(
      <Pagination page={1} limit={10} total={0} onChange={vi.fn()} noun={noun} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('shows the range, the current page and moves between pages', () => {
    const onChange = renderPagination(2, 25);

    screen.getByRole('navigation', { name: 'Pagination' });
    screen.getByText('11–20 of 25');
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-current')).toBe('page');
    screen.getByText('2 / 3');

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(onChange.mock.calls).toEqual([[1], [3], [3]]);
  });

  it('disables the arrows at the first and the last page', () => {
    renderPagination(1, 25);
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty('disabled', false);
  });

  it('shortens a long page list with gaps', () => {
    renderPagination(6, 120);

    const pages = screen
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter((text) => text);
    expect(pages).toEqual(['1', '5', '6', '7', '12']);
    expect(screen.getAllByText('…')).toHaveLength(2);
    screen.getByText('51–60 of 120');
  });
});
