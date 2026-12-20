import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LockKeyhole, LogIn, Mail } from 'lucide-react';
import { apiRequest } from '../api/client';
import logoMarkUrl from '../assets/logo-mark.svg';
import { useAuth, type AuthUser } from '../auth/AuthContext';
import { ErrorMessage } from '../components/ErrorMessage';
import { Button, Field, Input } from '../components/ui';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface LoginResponse {
  token: string;
  user: AuthUser;
}

interface FieldErrors {
  email?: string;
  password?: string;
}

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email) {
    errors.email = 'Email is required.';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validate(email, password);
    setFieldErrors(errors);
    setServerError(null);
    if (errors.email || errors.password) {
      return;
    }

    setLoading(true);
    try {
      const { token, user } = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      login(token, user);
      navigate('/', { replace: true });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : String(error));
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 sm:px-8">
      <main id="main" className="w-full max-w-[28rem]">
        <div className="rounded-dialog border border-ink-200 bg-white p-6 shadow-md sm:p-8">
          <div className="flex items-center gap-3">
            <img src={logoMarkUrl} alt="" width={48} height={48} className="size-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-2xl font-semibold leading-tight text-brand-900">
                Best<span className="text-brand-700">HR</span>
              </p>
              <p className="text-sm text-ink-600">Human Resource Management System</p>
            </div>
          </div>

          <h1 className="mt-8 text-xl font-semibold text-ink-900">Log in</h1>

          <form className="mt-5 flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            {serverError && <ErrorMessage message={serverError} />}

            <Field label="Email" error={fieldErrors.email}>
              <Input
                type="email"
                autoComplete="username"
                leading={<Mail className="size-4" strokeWidth={1.75} />}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>

            <Field label="Password" error={fieldErrors.password}>
              <Input
                type="password"
                autoComplete="current-password"
                leading={<LockKeyhole className="size-4" strokeWidth={1.75} />}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            <Button type="submit" size="lg" icon={LogIn} loading={loading} className="mt-2 w-full">
              {loading ? 'Logging in...' : 'Log in'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
