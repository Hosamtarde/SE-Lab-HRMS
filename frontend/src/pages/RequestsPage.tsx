import { useState, type FormEvent } from 'react';
import { Inbox, Send } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { RequestItem, RequestStatus, RequestType } from '../api/requests';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Notice,
  Panel,
  Select,
  SkeletonRows,
  Textarea,
  type BadgeTone,
  type Column,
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

function shortDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const shortTime = (time: string) => time.slice(0, 5);

const formatAmount = (amount: number) =>
  amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function detailsOf(item: RequestItem): string {
  switch (item.type) {
    case 'leave':
      return item.startDate === item.endDate
        ? `${item.leaveType}, ${shortDate(item.startDate)}`
        : `${item.leaveType}, ${shortDate(item.startDate)} to ${shortDate(item.endDate)}`;
    case 'loan':
      return formatAmount(item.loanAmount);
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

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;

function dayNumber(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function minuteOf(time: string): number | null {
  if (!/^\d{2}:\d{2}/.test(time)) {
    return null;
  }
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function lengthOf(type: RequestType, values: Record<string, string>): [string, string] {
  if (type === 'leave') {
    const start = dayNumber(values.startDate);
    const end = dayNumber(values.endDate);
    const days = start !== null && end !== null && end >= start ? end - start + 1 : null;
    return ['Length', days === null ? 'Choose the dates' : plural(days, 'day')];
  }
  if (type === 'permission') {
    const start = minuteOf(values.startTime);
    const end = minuteOf(values.endTime);
    if (start === null || end === null || end <= start) {
      return ['Length', 'Choose the times'];
    }
    const hours = Math.floor((end - start) / 60);
    const minutes = (end - start) % 60;
    return ['Length', hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`];
  }
  const amount = Number(values.loanAmount);
  return [
    'Amount',
    values.loanAmount && Number.isFinite(amount) && amount > 0
      ? formatAmount(amount)
      : 'Enter the amount',
  ];
}

const columns: Column<RequestItem>[] = [
  {
    key: 'request',
    header: 'Request',
    mobile: 'primary',
    cell: (item) => (
      <span className="block">
        <span className="block font-medium text-ink-900">{TYPE_LABELS[item.type]}</span>
        <span className="block text-xs text-ink-600">#{item.requestId}</span>
      </span>
    ),
  },
  {
    key: 'details',
    header: 'Details',
    cell: (item) => (
      <span className="block max-w-md">
        <span className="block text-ink-800">{detailsOf(item)}</span>
        {item.reason && (
          <span className="mt-0.5 block break-words text-sm text-ink-600">{item.reason}</span>
        )}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    mobile: 'aside',
    cell: (item) => (
      <Badge tone={STATUS_TONES[item.requestStatus]} dot>
        {item.requestStatus}
      </Badge>
    ),
  },
  {
    key: 'submitted',
    header: 'Submitted',
    cell: (item) => (
      <span className="tabular whitespace-nowrap text-ink-600">{submittedOn(item.createdAt)}</span>
    ),
  },
];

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
    list = <SkeletonRows rows={3} />;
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
    list = (
      <DataTable
        columns={columns}
        rows={mine.data}
        rowKey={(item) => `${item.type}-${item.requestId}`}
        caption="My requests"
      />
    );
  }

  const [lengthLabel, lengthValue] = lengthOf(type, values as Record<string, string>);

  return (
    <>
      <PageHeader title="Requests" />
      <div className="flex flex-col gap-6">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          {serverError && <ErrorMessage message={serverError} />}
          {sentType && (
            <Notice message={`Your ${sentType} request was submitted. Its status is Pending.`} />
          )}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel
              title="New request"
              description="Choose the type of request, then fill in the details."
              footer={
                <div className="flex justify-end">
                  <Button type="submit" icon={Send} loading={sending}>
                    {sending ? 'Submitting...' : 'Submit request'}
                  </Button>
                </div>
              }
            >
              <div className="grid gap-5 sm:grid-cols-2">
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
                    <Field
                      label="Date"
                      error={fieldErrors.permissionDate}
                      className="sm:col-span-2"
                    >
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
                  <Textarea {...control('reason')} />
                </Field>
              </div>
            </Panel>

            <Panel title="Summary">
              <dl className="flex flex-col gap-4 text-base">
                <div>
                  <dt className="text-sm text-ink-600">Request type</dt>
                  <dd className="mt-0.5 text-ink-900">{TYPE_LABELS[type]}</dd>
                </div>
                <div>
                  <dt className="text-sm text-ink-600">{lengthLabel}</dt>
                  <dd className="tabular mt-0.5 text-ink-900">{lengthValue}</dd>
                </div>
                <div>
                  <dt className="text-sm text-ink-600">Status after submitting</dt>
                  <dd className="mt-1">
                    <Badge tone="warning" dot>
                      Pending
                    </Badge>
                  </dd>
                </div>
              </dl>
            </Panel>
          </div>
        </form>

        <Panel
          title="My requests"
          flush
          footer={
            mine.data && mine.data.length > 0 ? (
              <p className="text-sm text-ink-600">
                {`${plural(mine.data.length, 'request')}, newest first`}
              </p>
            ) : undefined
          }
        >
          {list}
        </Panel>
      </div>
    </>
  );
}
