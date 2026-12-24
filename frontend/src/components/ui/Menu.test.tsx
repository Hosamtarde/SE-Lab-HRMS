import { fireEvent, render, screen } from '@testing-library/react';
import { LogOut, Pencil } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { MenuDivider, MenuItem, Popover } from './Menu';

function renderMenu(onSelect = vi.fn()) {
  render(
    <>
      <button type="button">Outside</button>
      <Popover
        align="start"
        trigger={({ open, toggle, id }) => (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={toggle}>
            Actions
          </button>
        )}
      >
        {(close) => (
          <div role="menu">
            <MenuItem icon={Pencil} onSelect={close}>
              Edit
            </MenuItem>
            <MenuItem onSelect={close}>Copy</MenuItem>
            <MenuDivider />
            <MenuItem
              icon={LogOut}
              tone="danger"
              onSelect={() => {
                onSelect();
                close();
              }}
            >
              Remove
            </MenuItem>
          </div>
        )}
      </Popover>
    </>,
  );
  return screen.getByRole('button', { name: 'Actions' });
}

const item = (name: string) => screen.getByRole('menuitem', { name });

describe('Popover menu', () => {
  it('opens, focuses the first item and links the panel to the trigger', () => {
    const trigger = renderMenu();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(trigger.getAttribute('aria-controls')!)).not.toBeNull();
    expect(document.activeElement).toBe(item('Edit'));
    screen.getByRole('separator');
  });

  it('moves the focus with the arrow keys, Home and End', () => {
    renderMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const menu = screen.getByRole('menu');

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('Copy'));
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(item('Remove'));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('Edit'));
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(item('Remove'));
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(item('Edit'));
    fireEvent.keyDown(menu, { key: 'a' });
    expect(document.activeElement).toBe(item('Edit'));
  });

  it('closes on Escape and gives the focus back to the trigger', () => {
    const trigger = renderMenu();
    fireEvent.click(trigger);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('ignores other keys on the document while open', () => {
    renderMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));

    fireEvent.keyDown(document, { key: 'Enter' });

    screen.getByRole('menu');
  });

  it('closes on a click outside and stays open on a click inside', () => {
    const trigger = renderMenu();
    fireEvent.click(trigger);

    fireEvent.pointerDown(item('Copy'));
    screen.getByRole('menu');

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('runs the action of an item and closes', () => {
    const onSelect = vi.fn();
    renderMenu(onSelect);
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));

    fireEvent.click(item('Remove'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
describe('Popover with fixed placement', () => {
  function renderFixed(rect: Partial<DOMRect>) {
    render(
      <Popover
        fixed
        trigger={({ open, toggle }) => (
          <button type="button" aria-expanded={open} onClick={toggle}>
            Row actions
          </button>
        )}
      >
        {(close) => (
          <div role="menu">
            <MenuItem onSelect={close}>Edit</MenuItem>
          </div>
        )}
      </Popover>,
    );
    const trigger = screen.getByRole('button', { name: 'Row actions' });
    vi.spyOn(trigger.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 0,
      right: 0,
      ...rect,
    } as DOMRect);
    fireEvent.click(trigger);
    return screen.getByRole('menu').parentElement as HTMLElement;
  }

  it('opens below the trigger, kept on screen outside a scrolling table', () => {
    const panel = renderFixed({ top: 100, bottom: 132, right: 900 });

    expect(panel.style.position).toBe('fixed');
    expect(panel.style.top).toBe('138px');
    expect(panel.style.right).toBe('124px');
    expect(panel.className).not.toContain('absolute');
  });

  it('opens above the trigger near the bottom of the screen', () => {
    const panel = renderFixed({ top: 700, bottom: 732, right: 1024 });

    expect(panel.style.bottom).toBe('74px');
    expect(panel.style.top).toBe('');
  });

  it('follows the trigger when the page scrolls or the window is resized', () => {
    const panel = renderFixed({ top: 100, bottom: 132, right: 900 });
    const anchor = screen.getByRole('button', { name: 'Row actions' }).parentElement as HTMLElement;

    vi.mocked(anchor.getBoundingClientRect).mockReturnValue({
      top: 640,
      bottom: 672,
      right: 900,
    } as DOMRect);
    fireEvent.scroll(window);
    expect(panel.style.top).toBe('');
    expect(panel.style.bottom).toBe('134px');

    vi.mocked(anchor.getBoundingClientRect).mockReturnValue({
      top: 40,
      bottom: 72,
      right: 1000,
    } as DOMRect);
    fireEvent(window, new Event('resize'));
    expect(panel.style.bottom).toBe('');
    expect(panel.style.top).toBe('78px');
    expect(panel.style.right).toBe('24px');
    screen.getByRole('menu');
  });
});
