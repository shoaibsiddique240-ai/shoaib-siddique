import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { exportReportToExcel, exportReportToPDF } from '../lib/exportReports';
import { formatMonthLabel, formatPKR } from '../lib/payroll';
import {
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  SalaryPayment,
} from '../types/payroll';

interface MonthEndSalarySummaryProps {
  yearMonth: string;
  shopName: string;
  daysInMonth: number;
  payrolls: ComputedEmployeePayroll[];
  paymentsForMonth: SalaryPayment[];
  selectedEmployeeId: string;
  onSelectEmployeeId: (id: string) => void;
  onSaveAdjustment: (
    employeeId: string,
    otherDeductions: number,
    deductionNote: string,
    useCustomAdvanceDeduction: boolean,
    customAdvanceDeduction: number
  ) => Promise<void>;
  onFinalizeSalaries: (targets: ComputedEmployeePayroll[]) => Promise<void>;
  onReopenSalary: (employeeId: string) => Promise<void>;
  onCalculateClick?: () => void;
  onOpenPayModal?: (employeeId: string) => void;
}

export function MonthEndSalarySummary({
  yearMonth,
  shopName,
  daysInMonth,
  payrolls,
  paymentsForMonth,
  selectedEmployeeId,
  onSelectEmployeeId,
  onSaveAdjustment,
  onFinalizeSalaries,
  onReopenSalary,
  onCalculateClick,
  onOpenPayModal,
}: MonthEndSalarySummaryProps) {
  const [editingRow, setEditingRow] = useState<ComputedEmployeePayroll | null>(null);
  const [otherDeductInput, setOtherDeductInput] = useState<number>(0);
  const [deductionNoteInput, setDeductionNoteInput] = useState<string>('');
  const [useCustomAdv, setUseCustomAdv] = useState<boolean>(false);
  const [customAdvInput, setCustomAdvInput] = useState<number>(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const monthLabel = formatMonthLabel(yearMonth);

  const visiblePayrolls = useMemo(() => {
    if (selectedEmployeeId === 'all') return payrolls;
    return payrolls.filter((p) => p.employee.id === selectedEmployeeId);
  }, [payrolls, selectedEmployeeId]);

  const employeeLookup = useMemo(() => {
    const map: Record<string, { name: string; empCode: string }> = {};
    for (const p of payrolls) {
      map[p.employee.id] = { name: p.employee.name, empCode: p.employee.empCode };
    }
    return map;
  }, [payrolls]);

  const unfinalizedCount = useMemo(
    () => visiblePayrolls.filter((p) => !p.isFinalized).length,
    [visiblePayrolls]
  );

  const singleEmployee =
    selectedEmployeeId !== 'all' && visiblePayrolls.length === 1
      ? visiblePayrolls[0]
      : null;

  const openAdjustModal = (row: ComputedEmployeePayroll) => {
    setEditingRow(row);
    setOtherDeductInput(row.otherDeductions);
    setDeductionNoteInput(row.deductionNote);
    setUseCustomAdv(row.isCustomAdvanceDeduction);
    setCustomAdvInput(row.advanceDeduction);
  };

  const handleSaveAdjustments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setBusyAction('adjust');
    try {
      await onSaveAdjustment(
        editingRow.employee.id,
        otherDeductInput,
        deductionNoteInput,
        useCustomAdv,
        useCustomAdv ? customAdvInput : editingRow.monthAdvancesTotal
      );
      setEditingRow(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalizeVisible = async () => {
    if (unfinalizedCount === 0) return;
    setBusyAction('finalize');
    try {
      await onFinalizeSalaries(visiblePayrolls);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReopen = async (employeeId: string) => {
    setBusyAction(`reopen_${employeeId}`);
    try {
      await onReopenSalary(employeeId);
    } finally {
      setBusyAction(null);
    }
  };

  const exportParams = {
    kind: 'salary' as const,
    yearMonth,
    shopName,
    payrolls: visiblePayrolls,
    payments: paymentsForMonth,
    employeeLookup,
    daysInMonth,
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-container">
      <div className="p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-emerald-700">{shopName}</p>
          <h2 className="text-lg font-bold text-slate-900">
            Month-End Salary Summary · {monthLabel}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily Rate = Basic ÷ 30 · Absent (A) deducts 1 day · 3 Late = 1 Leave · Combined
            (Absent + Leave + Late→Leave) ≥ 3 deducts full allowance · Leave (L) does not deduct
            basic salary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            aria-label="Filter salary summary by employee"
            value={selectedEmployeeId}
            onChange={(e) => onSelectEmployeeId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Employees ({payrolls.length})</option>
            {payrolls.map((p) => (
              <option key={p.employee.id} value={p.employee.id}>
                {p.employee.empCode} — {p.employee.name}
              </option>
            ))}
          </select>

          {onCalculateClick && (
            <button
              type="button"
              onClick={onCalculateClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              <span>Calculate Monthly Salary</span>
            </button>
          )}

          <button
            type="button"
            disabled={unfinalizedCount === 0 || busyAction === 'finalize'}
            onClick={handleFinalizeVisible}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>
              {busyAction === 'finalize'
                ? 'Finalizing...'
                : unfinalizedCount === 0
                ? 'All Finalized'
                : `Finalize Salary (${unfinalizedCount})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Salary Report</span>
          </button>

          <button
            type="button"
            onClick={() => exportReportToExcel(exportParams)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => exportReportToPDF(exportParams)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {singleEmployee && (
        <div className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 text-xs">
          <div>
            <p className="text-slate-500">Employee</p>
            <p className="font-bold text-slate-900 mt-0.5">{singleEmployee.employee.name}</p>
            <p className="font-mono-nums text-slate-500">{singleEmployee.employee.empCode}</p>
          </div>
          <div>
            <p className="text-slate-500">Basic (Daily Rate)</p>
            <p className="font-mono-nums font-semibold text-slate-900 mt-0.5">
              {formatPKR(singleEmployee.basicSalary)}
            </p>
            <p className="font-mono-nums text-slate-500">
              {formatPKR(singleEmployee.dailyRate)} / day
            </p>
          </div>
          <div>
            <p className="text-slate-500">Attendance (P / A / L / T)</p>
            <p className="font-mono-nums font-semibold text-slate-900 mt-0.5">
              {singleEmployee.presentCount} / {singleEmployee.absentCount} /{' '}
              {singleEmployee.leaveCount} / {singleEmployee.lateCount}
            </p>
            <p className="font-mono-nums text-slate-500">
              Late→Leave: {singleEmployee.lateConvertedLeaves} · Combined (A+L+Late→L):{' '}
              {singleEmployee.totalCombinedLeaves}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Absent Deduction</p>
            <p className="font-mono-nums font-semibold text-rose-700 mt-0.5">
              -{formatPKR(singleEmployee.absentDeduction)}
            </p>
            <p className="font-mono-nums text-slate-500">
              {singleEmployee.absentCount} × {formatPKR(singleEmployee.dailyRate)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Allowance (Earned / Ded.)</p>
            <p
              className={`font-mono-nums font-semibold mt-0.5 ${
                singleEmployee.allowanceDeducted ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              +{formatPKR(singleEmployee.earnedAllowance)}
            </p>
            <p className="font-mono-nums text-slate-500">
              Deducted: -{formatPKR(singleEmployee.allowanceDeductionAmount)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Advance Deduction</p>
            <p className="font-mono-nums font-semibold text-amber-800 mt-0.5">
              -{formatPKR(singleEmployee.advanceDeduction)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Other Deductions</p>
            <p className="font-mono-nums font-semibold text-slate-900 mt-0.5">
              -{formatPKR(singleEmployee.otherDeductions)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Net Salary Payable</p>
            <p className="font-mono-nums text-base font-bold text-emerald-800 mt-0.5">
              {formatPKR(singleEmployee.netSalary)}
            </p>
          </div>
        </div>
      )}

      {visiblePayrolls.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No employees found to calculate salary.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-3">Employee Name</th>
                <th className="py-3 px-2.5 text-right">Basic Salary</th>
                <th className="py-3 px-2.5 text-right">Daily Rate</th>
                <th className="py-3 px-2.5 text-right">Monthly Allow.</th>
                <th className="py-3 px-2 text-center">Present</th>
                <th className="py-3 px-2 text-center">Absent</th>
                <th className="py-3 px-2 text-center">Leaves</th>
                <th className="py-3 px-2 text-center">Late</th>
                <th className="py-3 px-2 text-center">Late→Leave</th>
                <th
                  className="py-3 px-2 text-center"
                  title="Absent + Actual Leaves + Late-Converted Leaves"
                >
                  Combined (A+L)
                </th>
                <th className="py-3 px-2.5 text-right">Absent Deduct.</th>
                <th className="py-3 px-2.5 text-right">Allow. Earned</th>
                <th className="py-3 px-2.5 text-right">Allow. Deduct.</th>
                <th className="py-3 px-2.5 text-right">Advance Deduct.</th>
                <th className="py-3 px-2.5 text-right">Other Deduct.</th>
                <th className="py-3 px-3 text-right">Net Payable</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
              {visiblePayrolls.map((row) => (
                <tr key={row.employee.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-3">
                    <p className="font-semibold text-slate-900 whitespace-nowrap">
                      {row.employee.name}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono-nums">
                      {row.employee.empCode}
                    </p>
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums text-slate-800 whitespace-nowrap">
                    {formatPKR(row.basicSalary)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums text-slate-500 whitespace-nowrap">
                    {formatPKR(row.dailyRate)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums text-slate-600 whitespace-nowrap">
                    {formatPKR(row.monthlyAllowance)}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums text-emerald-800 font-semibold">
                    {row.presentCount}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums text-rose-700 font-semibold">
                    {row.absentCount}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums text-sky-800 font-semibold">
                    {row.leaveCount}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums text-amber-800 font-semibold">
                    {row.lateCount}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums text-slate-700">
                    {row.lateConvertedLeaves}
                  </td>
                  <td className="py-3 px-2 text-center font-mono-nums font-bold">
                    <span
                      className={
                        row.allowanceDeducted ? 'text-rose-700' : 'text-emerald-700'
                      }
                    >
                      {row.totalCombinedLeaves}
                    </span>
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                    {row.absentDeduction > 0 ? (
                      <span className="text-rose-700 font-semibold">
                        -{formatPKR(row.absentDeduction)}
                      </span>
                    ) : (
                      <span className="text-slate-500">Rs. 0</span>
                    )}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                    <span
                      className={
                        row.earnedAllowance > 0
                          ? 'text-emerald-700 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      +{formatPKR(row.earnedAllowance)}
                    </span>
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                    {row.allowanceDeducted ? (
                      <span className="text-rose-700 font-semibold">
                        -{formatPKR(row.allowanceDeductionAmount)}
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">Rs. 0</span>
                    )}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                    <span
                      className={
                        row.advanceDeduction > 0
                          ? 'text-amber-800 font-semibold'
                          : 'text-slate-500'
                      }
                    >
                      {row.advanceDeduction > 0 ? `-${formatPKR(row.advanceDeduction)}` : 'Rs. 0'}
                    </span>
                    {!row.isFinalized && row.isCustomAdvanceDeduction && (
                      <span className="block text-[10px] text-amber-700">Adjusted</span>
                    )}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                    <span>
                      {row.otherDeductions > 0 ? `-${formatPKR(row.otherDeductions)}` : 'Rs. 0'}
                    </span>
                    {row.deductionNote ? (
                      <span className="block text-[10px] text-slate-500 truncate max-w-[90px] ml-auto">
                        {row.deductionNote}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-nums font-bold text-slate-900 whitespace-nowrap">
                    {formatPKR(row.netSalary)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {row.isFinalized ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Finalized</span>
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-500">Draft</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap no-print">
                    <div className="inline-flex items-center gap-1.5">
                      {!row.isFinalized ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(row)}
                            title="Adjust Advance / Other Deductions"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onFinalizeSalaries([row])}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Finalize</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyAction === `reopen_${row.employee.id}`}
                            onClick={() => handleReopen(row.employee.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reopen</span>
                          </button>
                          {onOpenPayModal && (
                            <button
                              type="button"
                              onClick={() => onOpenPayModal(row.employee.id)}
                              className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              Pay
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs sm:text-sm font-bold text-slate-900">
                <td className="py-3 px-3">Totals ({visiblePayrolls.length})</td>
                <td className="py-3 px-2.5 text-right font-mono-nums whitespace-nowrap">
                  {formatPKR(visiblePayrolls.reduce((s, r) => s + r.basicSalary, 0))}
                </td>
                <td />
                <td className="py-3 px-2.5 text-right font-mono-nums text-slate-600 whitespace-nowrap">
                  {formatPKR(visiblePayrolls.reduce((s, r) => s + r.monthlyAllowance, 0))}
                </td>
                <td colSpan={6} />
                <td className="py-3 px-2.5 text-right font-mono-nums text-rose-700 whitespace-nowrap">
                  -{formatPKR(visiblePayrolls.reduce((s, r) => s + r.absentDeduction, 0))}
                </td>
                <td className="py-3 px-2.5 text-right font-mono-nums text-emerald-700 whitespace-nowrap">
                  +{formatPKR(visiblePayrolls.reduce((s, r) => s + r.earnedAllowance, 0))}
                </td>
                <td className="py-3 px-2.5 text-right font-mono-nums text-rose-700 whitespace-nowrap">
                  -{formatPKR(visiblePayrolls.reduce((s, r) => s + r.allowanceDeductionAmount, 0))}
                </td>
                <td className="py-3 px-2.5 text-right font-mono-nums text-amber-800 whitespace-nowrap">
                  -{formatPKR(visiblePayrolls.reduce((s, r) => s + r.advanceDeduction, 0))}
                </td>
                <td className="py-3 px-2.5 text-right font-mono-nums text-rose-700 whitespace-nowrap">
                  -{formatPKR(visiblePayrolls.reduce((s, r) => s + r.otherDeductions, 0))}
                </td>
                <td className="py-3 px-3 text-right font-mono-nums text-emerald-800 whitespace-nowrap">
                  {formatPKR(visiblePayrolls.reduce((s, r) => s + r.netSalary, 0))}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Adjust Deductions · {editingRow.employee.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustments} className="p-6 space-y-4">
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1 font-mono-nums">
                <p>
                  Basic Salary: {formatPKR(editingRow.basicSalary)} (Daily Rate:{' '}
                  {formatPKR(editingRow.dailyRate)})
                </p>
                <p>
                  Absent Deduction ({editingRow.absentCount} days): -
                  {formatPKR(editingRow.absentDeduction)}
                </p>
                <p>Earned Allowance: +{formatPKR(editingRow.earnedAllowance)}</p>
                <p>
                  {monthLabel} Advances Recorded: {formatPKR(editingRow.monthAdvancesTotal)}
                </p>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomAdv}
                    onChange={(e) => {
                      setUseCustomAdv(e.target.checked);
                      if (!e.target.checked) setCustomAdvInput(editingRow.monthAdvancesTotal);
                    }}
                    className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Manually adjust advance deduction before finalizing</span>
                </label>

                {useCustomAdv && (
                  <div className="space-y-1.5">
                    <input
                      type="number"
                      min={0}
                      max={BLUEPRINT_LIMITS.maxSalary}
                      value={customAdvInput}
                      onChange={(e) => setCustomAdvInput(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomAdvInput(editingRow.monthAdvancesTotal)}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Use Month Advances ({formatPKR(editingRow.monthAdvancesTotal)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomAdvInput(editingRow.outstandingAdvanceBalance)}
                        className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                      >
                        Use Total Outstanding ({formatPKR(editingRow.outstandingAdvanceBalance)})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Other Deductions (PKR)
                </label>
                <input
                  type="number"
                  min={0}
                  max={BLUEPRINT_LIMITS.maxSalary}
                  value={otherDeductInput}
                  onChange={(e) => setOtherDeductInput(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deduction Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.noteMaxLength}
                  value={deductionNoteInput}
                  onChange={(e) => setDeductionNoteInput(e.target.value)}
                  placeholder="e.g. Fine, damage recovery"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800 font-mono-nums">
                  Net Payable:{' '}
                  {formatPKR(
                    editingRow.basicSalary -
                      editingRow.absentDeduction +
                      editingRow.earnedAllowance -
                      (useCustomAdv ? Math.max(0, customAdvInput) : editingRow.monthAdvancesTotal) -
                      Math.max(0, otherDeductInput)
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRow(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === 'adjust'}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    {busyAction === 'adjust' ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
