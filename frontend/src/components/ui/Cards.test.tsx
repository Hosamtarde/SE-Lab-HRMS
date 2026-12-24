import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RankedBars, SegmentedBar } from './Bars';
import { HeroBanner, StatCard, StatCardSkeleton } from './Cards';

describe('HeroBanner', () => {
  it('shows the eyebrow, the title as the page heading, the summary and the actions', () => {
    render(
      <HeroBanner
        eyebrow="Wednesday"
        title="Good morning, Sara"
        summary="Two requests wait."
        actions={<button type="button">Review</button>}
      />,
    );

    screen.getByRole('heading', { level: 1, name: 'Good morning, Sara' });
    screen.getByText('Wednesday');
    screen.getByText('Two requests wait.');
    screen.getByRole('button', { name: 'Review' });
  });

  it('leaves out the eyebrow and the actions when not given', () => {
    const { container } = render(<HeroBanner title="Hello" summary="Nothing new." />);

    expect(container.querySelectorAll('p')).toHaveLength(1);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('StatCard', () => {
  it('is a link with the label, the value and the hint when it has a target', () => {
    render(
      <MemoryRouter>
        <StatCard label="Pending requests" value={1234} hint="Waiting for a decision" to="/requests/pending" />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /^Pending requests\s*1234\s*Waiting for a decision$/ });
    expect(link.getAttribute('href')).toBe('/requests/pending');
    within(link).getByText('1,234');
  });

  it('is a plain card with the suffix when it has no target', () => {
    render(<StatCard label="Present today" value={80} suffix="%" />);

    expect(screen.queryByRole('link')).toBeNull();
    screen.getByText('80%');
    screen.getByText('%');
  });

  it('renders a skeleton hidden from assistive technology', () => {
    const { container } = render(<StatCardSkeleton />);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('SegmentedBar', () => {
  it('describes every segment and draws only the non-empty ones', () => {
    render(
      <SegmentedBar
        label="Attendance today"
        segments={[
          { label: 'Checked in', value: 3, className: 'bg-brand-600' },
          { label: 'Checked out', value: 1, className: 'bg-brand-300' },
          { label: 'Not checked in', value: 0, className: 'bg-ink-300' },
        ]}
      />,
    );

    const bar = screen.getByRole('img', {
      name: 'Attendance today: Checked in 3, Checked out 1, Not checked in 0',
    });
    expect(bar.children).toHaveLength(2);
    expect((bar.children[0] as HTMLElement).style.width).toBe('75%');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Checked in3',
      'Checked out1',
      'Not checked in0',
    ]);
  });

  it('draws nothing when every value is zero', () => {
    render(<SegmentedBar label="Empty" segments={[{ label: 'A', value: 0, className: 'bg-ink-300' }]} />);

    expect(screen.getByRole('img', { name: 'Empty: A 0' }).children).toHaveLength(0);
  });
});

describe('RankedBars', () => {
  it('sizes each bar against the largest value', () => {
    const { container } = render(
      <RankedBars
        items={[
          { label: 'Leave', value: 4 },
          { label: 'Loan', value: 1 },
          { label: 'Permission', value: 0 },
        ]}
      />,
    );

    const widths = Array.from(container.querySelectorAll<HTMLElement>('[aria-hidden] > div')).map(
      (bar) => bar.style.width,
    );
    expect(widths).toEqual(['100%', '25%', '0%']);
    expect(screen.getAllByRole('listitem')[0].textContent).toBe('Leave4');
  });
});
