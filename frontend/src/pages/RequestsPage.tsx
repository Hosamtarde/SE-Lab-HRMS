import { useState, type FormEvent } from 'react';
import { CircleCheck, Inbox, Send } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { RequestItem, RequestStatus, RequestType } from '../api/requests';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Panel,
  Select,
  type BadgeTone,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import {
  EMPTY_FORMS,
  localToday,
  toRequestBody,
  validate,
  type FieldErrors,
  type FormValues,
} from './requestFormRules';

const TYPE_LABELS: Record<RequestType, string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

const STATUS_TONES: Record<RequestStatus, BadgeTone> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
};

const COLUMNS = ['Type', 'Details', 'Status', 'Submitted'];

// YYYY-MM-DD read as a local day, so the date never moves with the timezone.
function shortDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const shortTime = (time: string) => time.slice(0, 5);

function detailsOf(item: RequestItem): string {
  switch (item.type) {
    case 'leave':
      return item.startDate === item.endDate
        ? `${item.leaveType}, ${shortDate(item.startDate)}`
        : `${item.leaveType}, ${shortDate(item.startDate)} to ${shortDate(item.endDate)}`;
    case 'loan':
      return item.loanAmount.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    case 'permission':
      return `${shortDate(item.permissionDate)}, ${shortTime(item.startTime)} to ${shortTime(item.endTime)}`;
  }
}

function submittedOn(createdAt: string): string {
  return new Date(createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function RequestTable({ requests }: { requests: RequestItem[] }) {
  return (
    // The table scrolls inside this box on small screens, never the whole page.
    <div className="overflow-x-auto rounded-control border border-ink-200">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-600">
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className="px-4 py-3">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100 text-ink-900">
          {requests.map((item) => (
            <tr key={`${item.type}-${item.requestId}`} className="hover:bg-ink-50">
              <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium">
                {TYPE_LABELS[item.type]}
              </th>
              <td className="px-4 py-3">
                <p>{detailsOf(item)}</p>
                {item.reason && <p className="mt-0.5 break-words text-ink-600">{item.reason}</p>}
              </td>
              <td className="px-4 py-3">
                <Badge tone={STATUS_TONES[item.requestStatus]}>{item.requestStatus}</Badge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-ink-700">
                {submittedOn(item.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RequestsPage() {
  const mine = useApi<RequestItem[]>('/requests/mine');
  const [type, setType] = useState<RequestType>('leave');
  const [values, setValues] = useState<FormValues>(EMPTY_FORMS.leave);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentType, setSentType] = useState<RequestType | null>(null);
  const [sending, setSending] = useState(false);

  function changeType(next: RequestType) {
    setType(next);
    setValues(EMPTY_FORMS[next]);
    setFieldErrors({});
    setServerError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validate(type, values, localToday());
    setFieldErrors(errors);
    setServerError(null);
    setSentType(null);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    setSending(true);
    try {
      await apiRequest<RequestItem>(`/requests/${type}`, {
        method: 'POST',
        body: toRequestBody(type, values),
      });
      setSentType(type);
      setValues(EMPTY_FORMS[type]);
      mine.reload();
    } catch (error) {
      setServerError(errorText(error));
    } finally {
      setSending(false);
    }
  }

  // Props shared by the inputs. Field adds the id, aria-invalid and
  // aria-describedby.
  function control(name: string) {
    return {
      value: (values as Record<string, string>)[name] ?? '',
      disabled: sending,
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
      },
    };
  }

  let list;
  if (mine.loading) {
    list = <Loading />;
  } else if (mine.error) {
    list = (
      <ErrorState
        title="Could not load your requests"
        description={mine.error}
        onRetry={mine.reload}
      />
    );
  } else if (!mine.data || mine.data.length === 0) {
    list = (
      <EmptyState
        icon={Inbox}
        title="No requests yet"
        description="Requests you submit will be listed here with their status."
      />
    );
  } else {
    list = <RequestTable requests={mine.data} />;
  }

  return (
    <>
      <PageHeader title="Requests" />
      <div className="flex flex-col gap-6">
        <form className="flex flex-col gap-6" onSubmit={handleSubmit} noValidate>
          {serverError && <ErrorMessage message={serverError} />}
          {sentType && (
            <div
              className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
              role="status"
            >
              <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{`Your ${sentType} request was submitted. Its status is Pending.`}</span>
            </div>
          )}

          <Panel
            title="New request"
            description="Choose the type of request, then fill in the details."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Request type" className="sm:col-span-2">
                <Select
                  value={type}
                  disabled={sending}
                  onChange={(event) => changeType(event.target.value as RequestType)}
                >
                  {(Object.keys(TYPE_LABELS) as RequestType[]).map((option) => (
                    <option key={option} value={option}>
                      {TYPE_LABELS[option]}
                    </option>
                  ))}
                </Select>
              </Field>

              {type === 'leave' && (
                <>
                  <Field
                    label="Leave type"
                    hint="For example Annual or Sick."
                    error={fieldErrors.leaveType}
                    className="sm:col-span-2"
                  >
                    <Input type="text" {...control('leaveType')} />
                  </Field>
                  <Field label="Start date" error={fieldErrors.startDate}>
                    <Input type="date" {...control('startDate')} />
                  </Field>
                  <Field label="End date" error={fieldErrors.endDate}>
                    <Input type="date" {...control('endDate')} />
                  </Field>
                </>
              )}

              {type === 'loan' && (
                <Field label="Amount" error={fieldErrors.loanAmount} className="sm:col-span-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    {...control('loanAmount')}
                  />
                </Field>
              )}

              {type === 'permission' && (
                <>
                  <Field label="Date" error={fieldErrors.permissionDate} className="sm:col-span-2">
                    <Input type="date" {...control('permissionDate')} />
                  </Field>
                  <Field label="Start time" error={fieldErrors.startTime}>
                    <Input type="time" {...control('startTime')} />
                  </Field>
                  <Field label="End time" error={fieldErrors.endTime}>
                    <Input type="time" {...control('endTime')} />
                  </Field>
                </>
              )}

              <Field label="Reason" error={fieldErrors.reason} className="sm:col-span-2">
                <Input type="text" {...control('reason')} />
              </Field>
            </div>
          </Panel>

          <div className="flex justify-end">
            <Button type="submit" icon={Send} loading={sending}>
              {sending ? 'Submitting...' : 'Submit request'}
            </Button>
          </div>
        </form>

        <Panel
          title="My requests"
          description={
            mine.data && mine.data.length > 0
              ? `${mine.data.length} ${mine.data.length === 1 ? 'request' : 'requests'}, newest first`
              : undefined
          }
        >
          {list}
        </Panel>
      </div>
    </>
  );
}
