import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const USER = {
  userId: 1,
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  role: 'HR Admin',
};

const fetchMock = vi.fn<typeof fetch>();

function submitLogin(email: string, password: string) {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows validation errors for empty fields', () => {
    submitLogin('', '');

    screen.getByText('Email is required.');
    screen.getByText('Password is required.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows and hides the password with the toggle button', () => {
    submitLogin('', 'Secret@123');
    const input = screen.getByLabelText<HTMLInputElement>('Password');
    expect(input.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input.type).toBe('password');
  });

  it('shows a validation error for an invalid email', () => {
    submitLogin('not-an-email', 'Secret@123');

    screen.getByText('Enter a valid email address.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the server error on 401 and enables the button again', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"message":"Invalid email or password"}', { status: 401 }),
    );
    submitLogin(USER.email, 'wrong');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Invalid email or password');
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Log in' });
    expect(button.disabled).toBe(false);
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('shows a loading state, then logs in and redirects to the dashboard', async () => {
    let respond!: (response: Response) => void;
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      }),
    );
    submitLogin(USER.email, 'Secret@123');

    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Logging in...' });
    expect(button.disabled).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      email: USER.email,
      password: 'Secret@123',
    });

    respond(new Response(JSON.stringify({ token: 'abc123', user: USER })));

    const userMenu = await screen.findByRole('button', { name: 'Account menu' });
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe(
      'page',
    );
    within(userMenu).getByText('Sara Ahmad');
    within(userMenu).getByText('HR Admin');
    expect(localStorage.getItem('token')).toBe('abc123');
    expect(JSON.parse(localStorage.getItem('user')!)).toEqual(USER);
  });
});
