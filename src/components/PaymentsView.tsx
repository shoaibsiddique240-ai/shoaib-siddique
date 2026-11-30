import React, { useEffect, useMemo, useState } from 'react';
import { History, Plus, Trash2, X } from 'lucide-react';
import { PaymentFormInput } from '../hooks/usePayrollData';
import { formatMonthLabel, formatPKR, getTodayDateString } from '../lib/payroll';
import {
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  Employee,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  SalaryPayment,
} from '../types/payroll';

interface PaymentsViewProps {
  yearMonth: string;
  employees: Employee[];
  payrolls: ComputedEmployeePayroll[];
  allPayments: SalaryPayment[];
  paymentsForMonth: SalaryPayment[];
  preselectedEmployeeId: string | null;
  onClearPreselected: () => void;
  onAddPayment: (input: PaymentFormInput) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Bank Transfer',
  'JazzCash',
  'Easypaisa',
  'Cheque',
];

export function PaymentsView({
  yearMonth,
  employees,
  payrolls,
  allPayments,
  paymentsForMonth,
  preselectedEmployeeId,
  onClearPreselected,
  onAddPayment,
  onDeletePayment,
}: PaymentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | PaymentStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [historyEmployee, setHistoryEmployee] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<PaymentFormInput>({
    employeeId: '',
    yearMonth,
    amount: 0,
    paymentDate: getTodayDateString(),
    type: 'salary',
    method: 'Cash',
    note: '',
  });

  const payrollByEmpId = useMemo(() => {
    const map: Record<string, ComputedEmployeePayroll> = {};
    for (const p of payrolls) map[p.employee.id] = p;
    return map;
  }, [payrolls]);

  const employeeLookup = useMemo(() => {
    const map: Record<string, Employee> = {};
    for (const e of employees) map[e.id] = e;
    return map;
  }, [employees]);

  const openNewPaymentModal = (employeeId?: string, type: PaymentType = 'salary') => {
    const targetId = employeeId || employees[0]?.id || '';
    const computed = targetId ? payrollByEmpId[targetId] : undefined;
    const suggested =
      type === 'salary' && computed && computed.remainingBalance > 0
        ? computed.remainingBalance
        : 0;

    setFormError(null);
    setForm({
      employeeId: targetId,
      yearMonth,
      amount: suggested,
      paymentDate: getTodayDateString(),
      type,
      method: 'Cash',
      note: '',
    });
    setModalOpen(true);
  };

  useEffect(() => {
    if (preselectedEmployeeId) {
      openNewPaymentModal(preselectedEmployeeId, 'salary');
      onClearPreselected();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedEmployeeId]);

  const filteredPayrolls = useMemo(() => {
    if (statusFilter === 'All') return payrolls;
    return payrolls.filter((p) => p.paymentStatus === statusFilter);
  }, [payrolls, statusFilter]);

  const selectedPayroll = form.employeeId ? payrollByEmpId[form.employeeId] : undefined;

  const employeeFullHistory = useMemo(() => {
    if (!historyEmployee) return [];
    return allPayments
      .filter((p) => p.employeeId === historyEmployee.id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [allPayments, historyEmployee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.employeeId) {
      setFormError('Please select an employee.');
      return;
    }
    if (!form.amount || form.amount <= 0) {
      setFormError('Amount must be greater than Rs. 0.');
      return;
    }

    setSaving(true);
    try {
      await onAddPayment({ ...form, yearMonth });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = formatMonthLabel(yearMonth);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Salary Payments · {monthLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Record full or partial salary payouts against Net Payable Salary (after advance
            deductions).
          </p>
        </div>

        <button
          type="button"
          disabled={employees.length === 0}
          onClick={() => openNewPaymentModal(undefined, 'salary')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record Salary Payment</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">
            Employee Payment Status ({monthLabel})
          </h2>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            {(['All', 'Paid', 'Partially Paid', 'Unpaid'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredPayrolls.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            {payrolls.length === 0
              ? 'Add employees first to manage salary payments.'
              : `No employees with status "${statusFilter}" in ${monthLabel}.`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3 text-right">Advance Deducted</th>
                  <th className="py-3 px-3 text-right">Net Salary Payable</th>
                  <th className="py-3 px-3 text-right">Salary Paid</th>
                  <th className="py-3 px-3 text-right">Remaining Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredPayrolls.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.employee.name}</p>
                      <p className="text-xs text-slate-500 font-mono-nums">
                        {row.employee.empCode}
                        {row.isFinalized ? ' · Finalized' : ' · Draft'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-amber-800 whitespace-nowrap">
                      {formatPKR(row.advanceDeduction)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatPKR(row.netSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {formatPKR(row.totalPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-bold whitespace-nowrap">
                      <span
                        className={
                          row.remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }
                      >
                        {formatPKR(row.remainingBalance)}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          row.paymentStatus === 'Paid'
                            ? 'text-emerald-700'
                            : row.paymentStatus === 'Partially Paid'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {row.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openNewPaymentModal(row.employee.id, 'salary')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryEmployee(row.employee)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>History</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Payment Transactions ({monthLabel}) · {paymentsForMonth.length} Entries
          </h2>
        </div>

        {paymentsForMonth.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No salary payments recorded for {monthLabel} yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Note</th>
                  <th className="py-3 px-4 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paymentsForMonth.map((pay) => {
                  const emp = employeeLookup[pay.employeeId];
                  return (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono-nums text-slate-700 whitespace-nowrap">
                        {pay.paymentDate}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">
                          {emp?.name ?? 'Removed Employee'}
                        </span>
                        {emp ? (
                          <span className="text-xs text-slate-500 font-mono-nums ml-1.5">
                            {emp.empCode}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-slate-700 text-xs whitespace-nowrap">
                        {pay.method}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatPKR(pay.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {pay.note || '-'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeletePayment(pay.id)}
                          aria-label="Delete payment entry"
                          className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Record Salary Payment</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee *
                </label>
                <select
                  value={form.employeeId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const comp = payrollByEmpId[nextId];
                    setForm({
                      ...form,
                      employeeId: nextId,
                      amount: comp && comp.remainingBalance > 0 ? comp.remainingBalance : 0,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.empCode} — {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPayroll && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-3 gap-2 text-xs font-mono-nums">
                  <div>
                    <p className="text-slate-500">Net Payable</p>
                    <p className="font-bold text-slate-900">
                      {formatPKR(selectedPayroll.netSalary)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Already Paid</p>
                    <p className="font-bold text-emerald-700">
                      {formatPKR(selectedPayroll.totalPaid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Remaining</p>
                    <p className="font-bold text-rose-700">
                      {formatPKR(selectedPayroll.remainingBalance)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Amount (PKR) *
                    </label>
                    {selectedPayroll && selectedPayroll.remainingBalance > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, amount: selectedPayroll.remainingBalance })
                        }
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Pay Full Balance
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={BLUEPRINT_LIMITS.maxSalary}
                    required
                    value={form.amount || ''}
                    onChange={(e) => setForm({ ...form, amount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.paymentDate}
                    onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Method *
                </label>
                <select
                  value={form.method}
                  onChange={(e) =>
                    setForm({ ...form, method: e.target.value as PaymentMethod })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.noteMaxLength}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="e.g. Partial payment, cash settled"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Payment History · {historyEmployee.name}
                </h2>
                <p className="text-xs text-slate-500 font-mono-nums">
                  {historyEmployee.empCode} · All recorded months
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryEmployee(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-6">
              {employeeFullHistory.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No salary payments recorded for {historyEmployee.name} yet.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Month</th>
                      <th className="py-2.5 px-3">Method</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {employeeFullHistory.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3 font-mono-nums text-xs">{item.paymentDate}</td>
                        <td className="py-2.5 px-3 text-xs">{formatMonthLabel(item.yearMonth)}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">{item.method}</td>
                        <td className="py-2.5 px-3 text-right font-mono-nums font-semibold">
                          {formatPKR(item.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500">{item.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
