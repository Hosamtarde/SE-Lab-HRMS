import { useCallback, useEffect, useState } from 'react';
import { Inbox } from 'lucide-react';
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
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Notice,
  Panel,
  PersonCell,
  SkeletonRows,
  type Column,
} from '../components/ui';

const TYPE_LABELS: Record<RequestType, string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

const ACTIONS: Record<Decision, typeof approveRequest> = {
  approve: approveRequest,
  reject: rejectRequest,
};

const DONE_LABELS: Record<Decision, string> = {
  approve: 'approved',
  reject: 'rejected',
};

const keyOf = (item: PendingRequestItem) => `${item.type}-${item.id}`;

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
  const columns: Column<PendingRequestItem>[] = [
    {
      key: 'employee',
      header: 'Employee',
      mobile: 'primary',
      cell: (item) => <PersonCell name={item.employeeName} />,
    },
    {
      key: 'request',
      header: 'Request',
      mobile: 'meta',
      cell: (item) => (
        <span className="block">
          <span className="block font-medium text-ink-900">{TYPE_LABELS[item.type]}</span>
          <span className="block text-xs text-ink-600">#{item.id}</span>
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      cell: (item) => (
        <span className="block max-w-sm">
          <span className="block text-ink-800">{detailsOf(item)}</span>
          {item.details.reason && (
            <span className="mt-0.5 block break-words text-sm text-ink-600">
              {item.details.reason}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      cell: (item) => (
        <span className="tabular whitespace-nowrap text-ink-600">
          {submittedOn(item.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      mobile: 'aside',
      cell: () => (
        <Badge tone="warning" dot>
          Pending
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      mobile: 'footer',
      cell: (item) => {
        const key = keyOf(item);
        const label = `${TYPE_LABELS[item.type].toLowerCase()} request from ${item.employeeName}`;
        return (
          <span className="flex items-center gap-1.5 md:justify-end">
            <Button
              size="sm"
              variant="dangerOutline"
              aria-label={`Reject ${label}`}
              loading={busy?.key === key && busy.decision === 'reject'}
              disabled={busy !== null}
              onClick={() => onDecide(item, 'reject')}
            >
              Reject
            </Button>
            <Button
              size="sm"
              aria-label={`Approve ${label}`}
              loading={busy?.key === key && busy.decision === 'approve'}
              disabled={busy !== null}
              onClick={() => onDecide(item, 'approve')}
            >
              Approve
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <DataTable columns={columns} rows={requests} rowKey={keyOf} caption="Requests to review" />
  );
}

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
      void load();
    } finally {
      setBusy(null);
    }
  }

  let list;
  if (loading) {
    list = <SkeletonRows rows={3} />;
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
        {success && <Notice message={success} />}
        <Panel
          title="Requests to review"
          flush
          footer={
            !loading && requests && requests.length > 0 ? (
              <p className="text-sm text-ink-600">{`${requests.length} ${requests.length === 1 ? 'request' : 'requests'}, newest first`}</p>
            ) : undefined
          }
        >
          {list}
        </Panel>
      </div>
    </>
  );
}
