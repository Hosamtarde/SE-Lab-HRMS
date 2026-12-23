import { useCallback, useEffect, useState } from 'react';
import { Check, CircleCheck, Inbox, X } from 'lucide-react';
import {
  approveRequest,
  listPendingRequests,
  rejectRequest,
  type Decision,
  type PendingRequestItem,
  type RequestType,
} from '../api/requests';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Badge, Button, EmptyState, ErrorState, Panel, type BadgeTone } from '../components/ui';

const TYPE_LABELS: Record<RequestType, string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

const TYPE_TONES: Record<RequestType, BadgeTone> = {
  leave: 'brand',
  loan: 'info',
  permission: 'neutral',
};

const ACTIONS: Record<Decision, typeof approveRequest> = {
  approve: approveRequest,
  reject: rejectRequest,
};

const DONE_LABELS: Record<Decision, string> = {
  approve: 'approved',
  reject: 'rejected',
};

const COLUMNS = ['Type', 'Employee', 'Details', 'Submitted', 'Actions'];

// The id is unique only together with the type.
const keyOf = (item: PendingRequestItem) => `${item.type}-${item.id}`;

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

function detailsOf(item: PendingRequestItem): string {
  switch (item.type) {
    case 'leave': {
      const { leaveType, startDate, endDate } = item.details;
      return startDate === endDate
        ? `${leaveType}, ${shortDate(startDate)}`
        : `${leaveType}, ${shortDate(startDate)} to ${shortDate(endDate)}`;
    }
    case 'loan':
      return item.details.loanAmount.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    case 'permission': {
      const { permissionDate, startTime, endTime } = item.details;
      return `${shortDate(permissionDate)}, ${shortTime(startTime)} to ${shortTime(endTime)}`;
    }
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

interface Busy {
  key: string;
  decision: Decision;
}

interface PendingTableProps {
  requests: PendingRequestItem[];
  busy: Busy | null;
  onDecide: (item: PendingRequestItem, decision: Decision) => void;
}

function PendingTable({ requests, busy, onDecide }: PendingTableProps) {
  return (
    // The table scrolls inside this box on small screens, never the whole page.
    <div className="overflow-x-auto rounded-control border border-ink-200">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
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
          {requests.map((item) => {
            const key = keyOf(item);
            const label = `${TYPE_LABELS[item.type].toLowerCase()} request from ${item.employeeName}`;
            return (
              <tr key={key} className="hover:bg-ink-50">
                <td className="px-4 py-3">
                  <Badge tone={TYPE_TONES[item.type]}>{TYPE_LABELS[item.type]}</Badge>
                </td>
                <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium">
                  {item.employeeName}
                </th>
                <td className="px-4 py-3">
                  <p>{detailsOf(item)}</p>
                  {item.details.reason && (
                    <p className="mt-0.5 break-words text-ink-600">{item.details.reason}</p>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-700">
                  {submittedOn(item.createdAt)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      icon={Check}
                      aria-label={`Approve ${label}`}
                      loading={busy?.key === key && busy.decision === 'approve'}
                      disabled={busy !== null}
                      onClick={() => onDecide(item, 'approve')}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="dangerOutline"
                      icon={X}
                      aria-label={`Reject ${label}`}
                      loading={busy?.key === key && busy.decision === 'reject'}
                      disabled={busy !== null}
                      onClick={() => onDecide(item, 'reject')}
                    >
                      Reject
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// BR-11: a Manager reviews the requests of his or her team, the HR Admin those
// of every employee.
export function PendingRequestsPage() {
  const [requests, setRequests] = useState<PendingRequestItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);

  const fetchRequests = useCallback(
    () =>
      listPendingRequests()
        .then(setRequests)
        .catch((error: unknown) => {
          setRequests(null);
          setLoadError(errorText(error));
        })
        .finally(() => setLoading(false)),
    [],
  );

  // A retry shows the loading state again; the first load starts in it.
  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  async function handleDecide(item: PendingRequestItem, decision: Decision) {
    const key = keyOf(item);
    setBusy({ key, decision });
    setActionError(null);
    setSuccess(null);
    try {
      await ACTIONS[decision](item.type, item.id);
      setRequests((current) => current?.filter((entry) => keyOf(entry) !== key) ?? null);
      setSuccess(
        `The ${TYPE_LABELS[item.type].toLowerCase()} request from ${item.employeeName} was ${DONE_LABELS[decision]}.`,
      );
    } catch (error) {
      setActionError(errorText(error));
      // The request may have been processed by someone else: read the list again.
      void load();
    } finally {
      setBusy(null);
    }
  }

  let list;
  if (loading) {
    list = <Loading />;
  } else if (loadError) {
    list = (
      <ErrorState
        title="Could not load the pending requests"
        description={loadError}
        onRetry={() => void load()}
      />
    );
  } else if (!requests || requests.length === 0) {
    list = (
      <EmptyState
        icon={Inbox}
        title="No pending requests"
        description="Requests waiting for a decision will be listed here."
      />
    );
  } else {
    list = <PendingTable requests={requests} busy={busy} onDecide={handleDecide} />;
  }

  return (
    <>
      <PageHeader title="Pending Requests" />
      <div className="flex flex-col gap-6">
        {actionError && <ErrorMessage message={actionError} />}
        {success && (
          <div
            className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
            role="status"
          >
            <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}
        <Panel
          title="Requests to review"
          description={
            !loading && requests && requests.length > 0
              ? `${requests.length} ${requests.length === 1 ? 'request' : 'requests'}, newest first`
              : undefined
          }
        >
          {list}
        </Panel>
      </div>
    </>
  );
}
