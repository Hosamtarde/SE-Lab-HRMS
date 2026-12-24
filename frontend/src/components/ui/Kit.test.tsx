import { fireEvent, render, screen } from '@testing-library/react';
import { Bell, Send } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Avatar, PersonCell } from './Avatar';
import { Badge } from './Badge';
import { Button, ButtonLink, IconButton } from './Button';
import { Field } from './Field';
import { Notice } from './Notice';
import { Panel } from './Panel';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from './States';
import { Textarea } from './Textarea';
import { WorkdayRibbon } from './WorkdayRibbon';

describe('Button', () => {
  it('shows an icon at the end and keeps the label', () => {
    render(
      <Button variant="ghost" iconEnd={Send}>
        Send
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Send' });
    expect(button.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  it('renders a link with the same look', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/requests" variant="subtle" size="sm" iconEnd={Send}>
          Requests
        </ButtonLink>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Requests' }).getAttribute('href')).toBe('/requests');
  });
});

describe('IconButton', () => {
  it('is named by its label in both styles and sizes', () => {
    const onClick = vi.fn();
    render(
      <>
        <IconButton icon={Bell} label="Alerts" onClick={onClick} />
        <IconButton icon={Bell} label="Small" variant="secondary" size="sm" />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Alerts' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Small' }).getAttribute('title')).toBe('Small');
  });
});

describe('Avatar and PersonCell', () => {
  it('shows the initials and hides them from assistive technology', () => {
    render(<Avatar firstName=" sara" lastName="ahmad" size="lg" />);

    const avatar = screen.getByText('SA');
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows one initial without a last name', () => {
    render(<Avatar firstName="Omar" />);

    screen.getByText('O');
  });

  it('shows the name, the initials of the first and last word and the subtitle', () => {
    render(<PersonCell name="Sara Al Ahmad" subtitle="Accountant" />);

    screen.getByText('SA');
    screen.getByText('Sara Al Ahmad');
    screen.getByText('Accountant');
  });

  it('shows no subtitle when there is none', () => {
    const { container } = render(<PersonCell name="Omar" subtitle={null} />);

    expect(container.textContent).toBe('OOmar');
  });
});

describe('Badge', () => {
  it('shows a status dot when asked', () => {
    const { container } = render(
      <Badge tone="success" dot>
        Active
      </Badge>,
    );

    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
    screen.getByText('Active');
  });
});

describe('Panel', () => {
  it('shows the footer and drops the body padding when flush', () => {
    render(
      <Panel id="list" title="List" flush bodyClassName="body" footer="2 items">
        Rows
      </Panel>,
    );

    const panel = screen.getByRole('heading', { name: 'List' }).closest('section')!;
    expect(panel.id).toBe('list');
    expect(screen.getByText('Rows').className).toBe('body');
    screen.getByText('2 items');
  });
});

describe('Textarea', () => {
  it('is linked to its label and marked invalid with an error', () => {
    render(
      <Field label="Reason" error="Reason is required.">
        <Textarea />
      </Field>,
    );

    const textarea = screen.getByLabelText('Reason');
    expect(textarea.tagName.toLowerCase()).toBe('textarea');
    expect(textarea.getAttribute('rows')).toBe('4');
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(textarea.className).toContain('border-danger');
  });
});

describe('Notice', () => {
  it('announces the message politely', () => {
    render(<Notice message="Saved." />);

    expect(screen.getByRole('status').textContent).toBe('Saved.');
  });
});

describe('States', () => {
  it('shows skeleton rows with a loading label', () => {
    render(<SkeletonRows rows={2} />);

    screen.getByRole('status');
    screen.getByText('Loading...');
  });

  it('hides a single skeleton block', () => {
    const { container } = render(<Skeleton className="h-4" />);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders compact empty and error states', () => {
    render(
      <>
        <EmptyState compact icon={Bell} title="Nothing here" />
        <ErrorState compact title="Failed" />
      </>,
    );

    screen.getByRole('heading', { name: 'Nothing here' });
    screen.getByRole('alert');
  });
});

describe('WorkdayRibbon', () => {
  const at = (hours: number, minutes: number) => new Date(2026, 11, 23, hours, minutes);

  it('fills the worked part of a finished day', () => {
    const { container } = render(
      <WorkdayRibbon checkIn="08:00:00" checkOut="12:00:00" now={at(17, 0)} />,
    );

    screen.getByRole('img', { name: 'Worked from 08:00 to 12:00' });
    const fill = container.querySelector<HTMLElement>('[role="img"] > div > div')!;
    expect(fill.style.left).toBe('0%');
    expect(fill.style.width).toBe('50%');
    expect(screen.getByRole('img').parentElement!.textContent).toBe('8910111213141516');
  });

  it('marks the current time while checked in and widens the day when needed', () => {
    const { container } = render(<WorkdayRibbon checkIn="06:30:00" checkOut={null} now={at(17, 30)} />);

    screen.getByRole('img', { name: 'Working since 06:30' });
    expect(container.querySelector('[aria-hidden="true"].rounded-full')).not.toBeNull();
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getByText('18')).toBeTruthy();
  });

  it('keeps the marker at the check-in when the clock is behind it', () => {
    const { container } = render(<WorkdayRibbon checkIn="10:00:00" checkOut={null} now={at(9, 0)} />);

    const marker = container.querySelector<HTMLElement>('span.ring-2')!;
    expect(marker.style.left).toBe('calc(25% - 8px)');
  });
});
