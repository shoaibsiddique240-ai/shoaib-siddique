import { useState } from 'react';
import { Info } from 'lucide-react';
import { formatMonthLabel } from '../lib/payroll';
import { ComputedEmployeePayroll, SalaryPayment } from '../types/payroll';
import { MonthEndSalarySummary } from './MonthEndSalarySummary';

interface SalaryViewProps {
  yearMonth: string;
  shopName: string;
  daysInMonth: number;
  payrolls: ComputedEmployeePayroll[];
  paymentsForMonth: SalaryPayment[];
  onSaveAdjustment: (
    employeeId: string,
    otherDeductions: number,
    deductionNote: string,
    useCustomAdvanceDeduction: boolean,
    customAdvanceDeduction: number
  ) => Promise<void>;
  onFinalizeSalaries: (targets: ComputedEmployeePayroll[]) => Promise<void>;
  onReopenSalary: (employeeId: string) => Promise<void>;
  onOpenPayModal: (employeeId: string) => void;
}

export function SalaryView({
  yearMonth,
  shopName,
  daysInMonth,
  payrolls,
  paymentsForMonth,
  onSaveAdjustment,
  onFinalizeSalaries,
  onReopenSalary,
  onOpenPayModal,
}: SalaryViewProps) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const monthLabel = formatMonthLabel(yearMonth);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          Salary Calculation · {monthLabel}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Attendance-linked PKR payroll with automatic advance deductions, manual adjustments, and
          month-end salary locking.
        </p>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 no-print">
        <Info className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-emerald-950 space-y-1">
          <p className="font-semibold">Active Salary Formula & Locking Policy</p>
          <p className="text-emerald-900">
            Net Salary = Basic Salary - Absent Deduction + Earned Allowance - Advance Deduction -
            Other Deductions. Daily Rate = Basic Salary ÷ 30 (Rs. 600/day for Rs. 18,000); each{' '}
            <strong>Absent (A)</strong> deducts 1 day&apos;s basic salary (Leave days do not deduct
            basic salary). Every <strong>3 Late (T)</strong> marks count as <strong>1 Leave</strong>;
            when combined <strong>Absent + Leave + Late-Converted Leaves ≥ 3</strong>, the full
            monthly allowance is deducted. Once finalized, salaries stay locked even if attendance is
            edited later.
          </p>
        </div>
      </div>

      <MonthEndSalarySummary
        yearMonth={yearMonth}
        shopName={shopName}
        daysInMonth={daysInMonth}
        payrolls={payrolls}
        paymentsForMonth={paymentsForMonth}
        selectedEmployeeId={selectedEmployeeId}
        onSelectEmployeeId={setSelectedEmployeeId}
        onSaveAdjustment={onSaveAdjustment}
        onFinalizeSalaries={onFinalizeSalaries}
        onReopenSalary={onReopenSalary}
        onOpenPayModal={onOpenPayModal}
      />
    </div>
  );
}
