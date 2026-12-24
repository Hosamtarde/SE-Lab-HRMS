import { useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Check, FileX2, Pencil } from 'lucide-react';
import { ApiError, apiRequest } from '../api/client';
import type { Payslip, PayslipAmounts } from '../api/payroll';
import { useAuth } from '../auth/useAuth';
import { ErrorMessage } from '../components/ErrorMessage';
import { StatusBadge } from '../components/payroll/PayrollParts';
import {
  ActionBar,
  BackLink,
  Badge,
  Button,
  ButtonLink,
  ConfirmDialog,
  DescriptionList,
  DetailGrid,
  DetailHero,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  Notice,
  Panel,
  PersonCell,
  SkeletonRows,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { cn } from '../lib/cn';
import {
  formatDay,
  formatMoney,
  formatMonth,
  isMoneyText,
  MONEY_ERROR,
  sumMoney,
} from '../lib/money';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function PayslipPage() {
  const id = useParams().id ?? '';
  const { user } = useAuth();
  const isAdmin = user?.role === 'HR Admin';
  const back = isAdmin
    ? { to: '/payroll/payslips', label: 'All payslips' }
    : { to: '/payroll/me', label: 'My payslips' };
  const notFound = (
    <Panel>
      <EmptyState
        icon={FileX2}
        title="Payslip not found"
        description="It does not exist, or you cannot view this payslip."
        action={
          <ButtonLink to={back.to} variant="secondary">
            {back.label}
          </ButtonLink>
        }
      />
    </Panel>
  );

  if (!/^[1-9]\d*$/.test(id)) {
    return notFound;
  }
  return <PayslipLoader key={id} id={id} isAdmin={isAdmin} back={back} notFound={notFound} />;
}

interface PayslipLoaderProps {
  id: string;
  isAdmin: boolean;
  back: { to: string; label: string };
  notFound: ReactNode;
}

function PayslipLoader({ id, isAdmin, back, notFound }: PayslipLoaderProps) {
  const payslip = useApi<Payslip>(`/payroll/${id}`);
  if (payslip.loading) {
    return (
      <Panel flush>
        <SkeletonRows rows={3} />
      </Panel>
    );
  }
  if (payslip.error || !payslip.data) {
    if (payslip.error?.includes('not found')) {
      return notFound;
    }
    return (
      <Panel>
        <ErrorState
          title="Could not load the payslip"
          description={payslip.error}
          onRetry={payslip.reload}
        />
      </Panel>
    );
  }
  return (
    <PayslipDetails
      key={payslip.data.payrollId}
      initial={payslip.data}
      isAdmin={isAdmin}
      back={back}
    />
  );
}

interface PayslipDetailsProps {
  initial: Payslip;
  isAdmin: boolean;
  back: { to: string; label: string };
}

function PayslipDetails({ initial, isAdmin, back }: PayslipDetailsProps) {
  const [payslip, setPayslip] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ basicSalary: '', bonuses: '', deductions: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const unpaid = payslip.paymentStatus === 'Unpaid';
  const gross = sumMoney([payslip.basicSalary, payslip.bonuses]);
  const month = formatMonth(payslip.salaryMonth);

  function openEdit() {
    setForm({
      basicSalary: String(payslip.basicSalary),
      bonuses: String(payslip.bonuses),
      deductions: String(payslip.deductions),
    });
    setFormError(null);
    setDialogError(null);
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (![form.basicSalary, form.bonuses, form.deductions].every(isMoneyText)) {
      setFormError(MONEY_ERROR);
      return;
    }
    const body: PayslipAmounts = {
      basicSalary: Number(form.basicSalary),
      bonuses: Number(form.bonuses),
      deductions: Number(form.deductions),
    };
    setBusy(true);
    setDialogError(null);
    try {
      setPayslip(
        await apiRequest<Payslip>(`/payroll/${payslip.payrollId}`, { method: 'PATCH', body }),
      );
      setNotice('Payslip updated');
      setEditing(false);
    } catch (error) {
      setDialogError(errorText(error));
    }
    setBusy(false);
  }

  async function pay() {
    setBusy(true);
    setDialogError(null);
    try {
      setPayslip(
        await apiRequest<Payslip>(`/payroll/${payslip.payrollId}/pay`, { method: 'PATCH' }),
      );
      setNotice('Payslip marked as paid. The employee was notified.');
      setPaying(false);
    } catch (error) {
      setDialogError(errorText(error));
      if (error instanceof ApiError && error.status === 409) {
        const latest = await apiRequest<Payslip>(`/payroll/${payslip.payrollId}`).catch(() => null);
        if (latest) {
          setPayslip(latest);
        }
      }
    }
    setBusy(false);
  }

  const line = (label: string, value: number, strong?: boolean) => (
    <div
      className={cn(
        'flex items-center justify-between py-2.5',
        strong && 'font-semibold text-ink-900',
      )}
    >
      <dt className={strong ? '' : 'text-ink-600'}>{label}</dt>
      <dd className="tabular">{formatMoney(value)}</dd>
    </div>
  );

  return (
    <>
      <BackLink to={back.to} label={back.label} />
      {notice && (
        <div className="mb-6">
          <Notice message={notice} />
        </div>
      )}
      <DetailHero
        name={payslip.employeeName}
        eyebrow={`Issued ${formatDay(payslip.generatedAt)}`}
        position={payslip.position}
        department={payslip.departmentName}
        badge={
          <>
            <Badge tone="brand">{month}</Badge>
            <StatusBadge status={payslip.paymentStatus} />
          </>
        }
        stats={[
          { label: 'Basic salary', value: formatMoney(payslip.basicSalary) },
          { label: 'Bonuses', value: formatMoney(payslip.bonuses) },
          { label: 'Total deductions', value: formatMoney(payslip.deductions) },
          { label: 'Net salary', value: formatMoney(payslip.netSalary) },
        ]}
      />
      <DetailGrid
        main={
          <Panel title={`Payslip for ${month}`}>
            <div className="grid gap-8 sm:grid-cols-2">
              <section>
                <h2 className="mb-1 text-sm font-semibold text-ink-900">Earnings</h2>
                <dl className="divide-y divide-ink-100">
                  {line('Basic salary', payslip.basicSalary)}
                  {line('Bonuses', payslip.bonuses)}
                  {line('Total earnings', gross, true)}
                </dl>
              </section>
              <section>
                <h2 className="mb-1 text-sm font-semibold text-ink-900">Deductions</h2>
                <dl className="divide-y divide-ink-100">
                  {line('Total deductions', payslip.deductions, true)}
                </dl>
              </section>
            </div>
            <div className="mt-6 flex items-center justify-between rounded-xl bg-brand-50 px-5 py-4">
              <span className="font-semibold text-brand-900">Net salary</span>
              <span className="tabular text-2xl font-bold text-brand-800">
                {formatMoney(payslip.netSalary)}
              </span>
            </div>
          </Panel>
        }
        side={
          <>
            <Panel title="Payslip owner">
              <PersonCell name={payslip.employeeName} subtitle={payslip.position} />
              <p className="mt-3 text-sm text-ink-600">{payslip.departmentName}</p>
            </Panel>
            <Panel title="Payment">
              <DescriptionList
                className="sm:grid-cols-1"
                items={[
                  { label: 'Status', value: <StatusBadge status={payslip.paymentStatus} /> },
                  {
                    label: 'Paid on',
                    value: payslip.paidAt ? formatDay(payslip.paidAt) : 'Not paid yet',
                  },
                ]}
              />
            </Panel>
          </>
        }
      />
      {isAdmin && unpaid && (
        <ActionBar>
          <Button variant="secondary" icon={Pencil} onClick={openEdit}>
            Edit
          </Button>
          <Button
            icon={Check}
            onClick={() => {
              setDialogError(null);
              setPaying(true);
            }}
          >
            Mark as paid
          </Button>
        </ActionBar>
      )}
      <Modal
        open={editing}
        onClose={() => !busy && setEditing(false)}
        title="Edit payslip"
        description="The net is recalculated as basic + bonuses − deductions."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="edit-payslip" loading={busy}>
              Save
            </Button>
          </>
        }
      >
        <form id="edit-payslip" noValidate onSubmit={save} className="flex flex-col gap-4">
          {dialogError && <ErrorMessage message={dialogError} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Basic salary" error={formError ?? undefined}>
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.basicSalary}
                onChange={(event) =>
                  setForm((old) => ({ ...old, basicSalary: event.target.value }))
                }
              />
            </Field>
            <Field label="Bonuses">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.bonuses}
                onChange={(event) => setForm((old) => ({ ...old, bonuses: event.target.value }))}
              />
            </Field>
            <Field label="Total deductions">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.deductions}
                onChange={(event) => setForm((old) => ({ ...old, deductions: event.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={paying}
        title="Mark this payslip as paid?"
        message={`${payslip.employeeName} is notified, and the payslip for ${month} can no longer be changed.`}
        confirmLabel="Mark as paid"
        tone="primary"
        loading={busy}
        error={dialogError}
        onConfirm={pay}
        onCancel={() => setPaying(false)}
      />
    </>
  );
}
