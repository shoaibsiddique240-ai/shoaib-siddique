import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { AdvanceFormInput } from '../hooks/usePayrollData';
import { formatMonthLabel, formatPKR, getTodayDateString } from '../lib/payroll';
import {
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  Employee,
  EmployeeAdvance,
} from '../types/payroll';

interface AdvancesViewProps {
  yearMonth: string;
  employees: Employee[];
  payrolls: ComputedEmployeePayroll[];
  advances: EmployeeAdvance[];
  onAddAdvance: (input: AdvanceFormInput) => Promise<void>;
  onUpdateAdvance: (advanceId: string, input: AdvanceFormInput) => Promise<void>;
  onDeleteAdvance: (advanceId: string) => Promise<void>;
}

export function AdvancesView({
  yearMonth,
  employees,
  payrolls,
  advances,
  onAddAdvance,
  onUpdateAdvance,
  onDeleteAdvance,
}: AdvancesViewProps) {
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState<string>('all');
  const [monthScope, setMonthScope] = useState<'selected' | 'all'>('selected');
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAdvance, setEditingAdvance] = useState<EmployeeAdvance | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeAdvance | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<AdvanceFormInput>({
    employeeId: employees[0]?.id ?? '',
    amount: 0,
    advanceDate: getTodayDateString(),
    note: '',
  });

  const employeeLookup = useMemo(() => {
    const map: Record<string, Employee> = {};
    for (const emp of employees) map[emp.id] = emp;
    return map;
  }, [employees]);

  const monthLabel = formatMonthLabel(yearMonth);

  const filteredPayrolls = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return payrolls.filter((p) => {
      if (selectedEmployeeFilter !== 'all' && p.employee.id !== selectedEmployeeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.employee.name.toLowerCase().includes(q) ||
        p.employee.empCode.toLowerCase().includes(q)
      );
    });
  }, [payrolls, selectedEmployeeFilter, searchTerm]);

  const filteredAdvances = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return advances.filter((adv) => {
      if (monthScope === 'selected' && adv.yearMonth !== yearMonth) return false;
      if (selectedEmployeeFilter !== 'all' && adv.employeeId !== selectedEmployeeFilter) {
        return false;
      }
      if (!q) return true;
      const emp = employeeLookup[adv.employeeId];
      return (
        (emp?.name.toLowerCase().includes(q) ?? false) ||
        (emp?.empCode.toLowerCase().includes(q) ?? false) ||
        adv.note.toLowerCase().includes(q)
      );
    });
  }, [advances, monthScope, yearMonth, selectedEmployeeFilter, searchTerm, employeeLookup]);

  const totals = useMemo(() => {
    const monthTotal = payrolls.reduce((s, p) => s + p.monthAdvancesTotal, 0);
    const allTimeTotal = payrolls.reduce((s, p) => s + p.totalAdvancesAllTime, 0);
    const outstandingTotal = payrolls.reduce((s, p) => s + p.outstandingAdvanceBalance, 0);
    return { monthTotal, allTimeTotal, outstandingTotal };
  }, [payrolls]);

  const openAddModal = (employeeId?: string) => {
    const defaultDate =
      yearMonth === getTodayDateString().slice(0, 7)
        ? getTodayDateString()
        : `${yearMonth}-01`;
    setEditingAdvance(null);
    setFormError(null);
    setForm({
      employeeId:
        employeeId ||
        (selectedEmployeeFilter !== 'all' ? selectedEmployeeFilter : employees[0]?.id ?? ''),
      amount: 0,
      advanceDate: defaultDate,
      note: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (adv: EmployeeAdvance) => {
    setEditingAdvance(adv);
    setFormError(null);
    setForm({
      employeeId: adv.employeeId,
      amount: adv.amount,
      advanceDate: adv.advanceDate,
      note: adv.note,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.employeeId) {
      setFormError('Please select an employee.');
      return;
    }
    if (!form.amount || form.amount <= 0) {
      setFormError('Advance amount must be greater than Rs. 0.');
      return;
    }
    if (!BLUEPRINT_LIMITS.datePattern.test(form.advanceDate)) {
      setFormError('Please select a valid date.');
      return;
    }

    setSaving(true);
    try {
      if (editingAdvance) {
        await onUpdateAdvance(editingAdvance.id, form);
      } else {
        await onAddAdvance(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save advance record.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await onDeleteAdvance(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Employee Advances · {monthLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Record advances in PKR, track outstanding balances, and deduct automatically at month end.
          </p>
        </div>

        <button
          type="button"
          disabled={employees.length === 0}
          onClick={() => openAddModal()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record Advance</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <p className="text-xs font-medium text-slate-500">Advances in {monthLabel}</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-slate-900">
            {formatPKR(totals.monthTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Included in {monthLabel} salary calculation
          </p>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <p className="text-xs font-medium text-slate-500">Outstanding Advances (Unfinalized)</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-amber-700">
            {formatPKR(totals.outstandingTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total issued minus finalized salary deductions
          </p>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <p className="text-xs font-medium text-slate-500">All-Time Advances Issued</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-slate-900">
            {formatPKR(totals.allTimeTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {advances.length} permanent advance entries
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search employee or note..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            aria-label="Filter by employee"
            value={selectedEmployeeFilter}
            onChange={(e) => setSelectedEmployeeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.empCode} — {emp.name}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => setMonthScope('selected')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              monthScope === 'selected'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {monthLabel} Only
          </button>
          <button
            type="button"
            onClick={() => setMonthScope('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              monthScope === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All-Time History
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">
            Employee Advance Summary ({monthLabel})
          </h2>
        </div>

        {filteredPayrolls.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {employees.length === 0
              ? 'Add employees first to record salary advances.'
              : 'No matching employees found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3 text-right">{monthLabel} Advances</th>
                  <th className="py-3 px-3 text-right">Deducted in Salary</th>
                  <th className="py-3 px-3 text-right">All-Time Advances</th>
                  <th className="py-3 px-3 text-right">Outstanding Balance</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredPayrolls.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.employee.name}</p>
                      <p className="text-xs text-slate-500 font-mono-nums">
                        {row.employee.empCode}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatPKR(row.monthAdvancesTotal)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums whitespace-nowrap">
                      <span className="font-semibold text-emerald-800">
                        {formatPKR(row.advanceDeduction)}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {row.isFinalized
                          ? 'Finalized'
                          : row.isCustomAdvanceDeduction
                          ? 'Custom override'
                          : 'Pending finalize'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-slate-700 whitespace-nowrap">
                      {formatPKR(row.totalAdvancesAllTime)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-bold whitespace-nowrap">
                      <span
                        className={
                          row.outstandingAdvanceBalance > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {formatPKR(row.outstandingAdvanceBalance)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openAddModal(row.employee.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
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
            Advance History ({monthScope === 'selected' ? monthLabel : 'All Months'}) ·{' '}
            {filteredAdvances.length} Records
          </h2>
        </div>

        {filteredAdvances.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No advance records found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Salary Month</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Notes / Reason</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredAdvances.map((adv) => {
                  const emp = employeeLookup[adv.employeeId];
                  return (
                    <tr key={adv.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono-nums text-slate-700 whitespace-nowrap">
                        {adv.advanceDate}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatMonthLabel(adv.yearMonth)}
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
                      <td className="py-3 px-4 text-right font-mono-nums font-bold text-amber-800 whitespace-nowrap">
                        {formatPKR(adv.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {adv.note || '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(adv)}
                            aria-label="Edit advance"
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(adv)}
                            aria-label="Delete advance"
                            className="p-2 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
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
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingAdvance ? 'Edit Advance Record' : 'Record Employee Advance'}
              </h2>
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
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.empCode} — {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Advance Amount (PKR) *
                  </label>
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
                    Advance Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.advanceDate}
                    onChange={(e) => setForm({ ...form, advanceDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes / Reason
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.noteMaxLength}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="e.g. Medical expense, home rent, Eid advance"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <p className="text-xs text-slate-500">
                This advance will be linked to{' '}
                <strong>{formatMonthLabel(form.advanceDate.slice(0, 7))}</strong> payroll
                automatically.
              </p>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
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
                  {saving ? 'Saving...' : editingAdvance ? 'Update Advance' : 'Save Advance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Delete Advance Record</h2>
            <p className="text-sm text-slate-600">
              Delete advance of <strong>{formatPKR(deleteTarget.amount)}</strong> dated{' '}
              <strong>{deleteTarget.advanceDate}</strong>? Unfinalized salary calculations will
              update automatically.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
