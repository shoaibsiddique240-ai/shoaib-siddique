import { useMemo } from 'react';
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  Clock,
  FileBarChart,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  calculateWorkingMinutes,
  formatDayDate,
  formatMonthLabel,
  formatPKR,
  formatWorkingHours,
} from '../lib/payroll';
import {
  AttendanceRecord,
  ComputedEmployeePayroll,
  MAX_EMPLOYEES,
  MonthlySummaryTotals,
  NavSection,
} from '../types/payroll';

interface DashboardViewProps {
  yearMonth: string;
  daysInMonth: number;
  totals: MonthlySummaryTotals;
  payrolls: ComputedEmployeePayroll[];
  attendanceByEmployeeId: Record<string, AttendanceRecord>;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickPay: (employeeId: string) => void;
}

export function DashboardView({
  yearMonth,
  daysInMonth,
  totals,
  payrolls,
  attendanceByEmployeeId,
  loading,
  onNavigate,
  onQuickPay,
}: DashboardViewProps) {
  const monthLabel = formatMonthLabel(yearMonth);
  const payoutProgress =
    totals.totalNetPayable > 0
      ? Math.min(100, Math.round((totals.totalSalaryPaid / totals.totalNetPayable) * 100))
      : 0;

  const snapshotDay = Math.min(new Date().getDate(), daysInMonth);
  const snapshotDateStr = formatDayDate(yearMonth, snapshotDay);

  const dailySnapshot = useMemo(() => {
    const dayKey = String(snapshotDay);
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    let checkedInNotOut = 0;
    let totalWorkMins = 0;

    for (const p of payrolls) {
      const rec = attendanceByEmployeeId[p.employee.id];
      const st = rec?.days?.[dayKey];
      const inTime = rec?.arrivalTimes?.[dayKey];
      const outTime = rec?.checkOutTimes?.[dayKey];

      if (st === 'P') present += 1;
      else if (st === 'T') late += 1;
      else if (st === 'L') leave += 1;
      else if (st === 'A') absent += 1;

      if (inTime && !outTime) checkedInNotOut += 1;
      const workMins = calculateWorkingMinutes(inTime, outTime);
      if (workMins !== null) totalWorkMins += workMins;
    }

    return { present, late, leave, absent, checkedInNotOut, totalWorkMins };
  }, [payrolls, attendanceByEmployeeId, snapshotDay]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total Employees',
      value: `${totals.totalEmployees} / ${MAX_EMPLOYEES}`,
      sub: `${totals.activeEmployees} active · ${totals.finalizedCount} finalized`,
    },
    {
      label: 'Total Monthly Basic Salary',
      value: formatPKR(totals.totalBasicSalary),
      sub: 'Base payroll before allowances',
    },
    {
      label: 'Total Earned Allowances',
      value: formatPKR(totals.totalEarnedAllowance),
      sub: `Potential ${formatPKR(totals.totalPotentialAllowance)}`,
    },
    {
      label: 'Total Salary Deductions',
      value: formatPKR(totals.totalDeductions),
      sub: `Absent ${formatPKR(totals.totalAbsentDeductions)} · Allow. ${formatPKR(totals.totalAllowanceDeductions)} · Adv. ${formatPKR(totals.totalAdvanceDeductions)} · Other ${formatPKR(totals.totalOtherDeductions)}`,
    },
    {
      label: 'Total Net Payable Salary',
      value: formatPKR(totals.totalNetPayable),
      sub: `After absent, advances & deductions (${monthLabel})`,
      highlight: true,
    },
    {
      label: 'Total Salary Paid',
      value: formatPKR(totals.totalSalaryPaid),
      sub: `${payoutProgress}% of net payable`,
    },
    {
      label: 'Total Outstanding Salary',
      value: formatPKR(totals.totalOutstanding),
      sub: `${totals.unpaidCount} unpaid · ${totals.partialCount} partial · ${totals.paidCount} paid`,
      warn: totals.totalOutstanding > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Monthly Overview · {monthLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live payroll summary, attendance impact, advances, and salary balances in PKR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Daily Check-In & Attendance</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('advances')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>Employee Advances</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className={`p-5 rounded-xl border ${
              kpi.highlight
                ? 'bg-emerald-700 border-emerald-800 text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <p
              className={`text-xs font-medium ${
                kpi.highlight ? 'text-emerald-100' : 'text-slate-500'
              }`}
            >
              {kpi.label}
            </p>
            <p
              className={`mt-2 text-2xl font-bold font-mono-nums tracking-tight ${
                kpi.highlight
                  ? 'text-white'
                  : kpi.warn
                  ? 'text-rose-700'
                  : 'text-slate-900'
              }`}
            >
              {kpi.value}
            </p>
            <p
              className={`mt-1.5 text-xs ${
                kpi.highlight ? 'text-emerald-100' : 'text-slate-500'
              }`}
            >
              {kpi.sub}
            </p>
          </div>
        ))}

        <div className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Quick Tools</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              Payment & Reporting
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Pay Salary</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileBarChart className="w-3.5 h-3.5" />
              <span>Export Reports</span>
            </button>
          </div>
        </div>
      </div>

      {/* Daily Check-In & Working Hours Snapshot */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Daily Attendance & Check-In Snapshot ({snapshotDateStr})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <span>Open Check-In & Check-Out Table</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-medium text-slate-500">Present</p>
            <p className="mt-1 text-xl font-bold text-emerald-700 font-mono-nums">
              {dailySnapshot.present}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-medium text-slate-500">Late</p>
            <p className="mt-1 text-xl font-bold text-amber-700 font-mono-nums">
              {dailySnapshot.late}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-medium text-slate-500">On Leave</p>
            <p className="mt-1 text-xl font-bold text-sky-700 font-mono-nums">
              {dailySnapshot.leave}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-medium text-slate-500">Absent</p>
            <p className="mt-1 text-xl font-bold text-rose-700 font-mono-nums">
              {dailySnapshot.absent}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-medium text-slate-500">Checked In (No Out)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
              {dailySnapshot.checkedInNotOut}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
            <p className="text-xs font-medium text-emerald-800">Total Working Hours</p>
            <p className="mt-1 text-xl font-bold text-emerald-900 font-mono-nums">
              {dailySnapshot.totalWorkMins > 0
                ? formatWorkingHours(dailySnapshot.totalWorkMins)
                : '0h 00m'}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monthly Employee Salary Summary ({monthLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Absent = Basic ÷ 30/day · 3 Late = 1 Leave · Combined (A + L + Late→L) ≥ 3 deducts
              allowance · Advances deducted automatically
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('salary')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <span>Open Full Payroll Sheet</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {payrolls.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No employees added yet</p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Add your shop employees with their basic salary and monthly allowance to start
              tracking attendance and monthly payroll.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('employees')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add First Employee</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3 text-right">P / A / L / T</th>
                  <th className="py-3 px-3 text-right">Basic</th>
                  <th className="py-3 px-3 text-right">Absent Ded.</th>
                  <th className="py-3 px-3 text-right">Earned Allow.</th>
                  <th className="py-3 px-3 text-right">Adv. Deduct.</th>
                  <th className="py-3 px-3 text-right">Other Deduct.</th>
                  <th className="py-3 px-3 text-right">Net Payable</th>
                  <th className="py-3 px-3 text-right">Paid</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {payrolls.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.employee.name}</p>
                      <p className="text-xs text-slate-500 font-mono-nums">
                        {row.employee.empCode}
                        {row.isFinalized ? ' · Finalized' : ' · Draft'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-xs text-slate-700 whitespace-nowrap">
                      {row.presentCount} / {row.absentCount} / {row.leaveCount} / {row.lateCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-slate-700 whitespace-nowrap">
                      {formatPKR(row.basicSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-rose-700 whitespace-nowrap">
                      {formatPKR(row.absentDeduction)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums whitespace-nowrap">
                      <span
                        className={
                          row.allowanceDeducted ? 'text-rose-700 font-medium' : 'text-emerald-700 font-medium'
                        }
                      >
                        {formatPKR(row.earnedAllowance)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-amber-800 whitespace-nowrap">
                      {formatPKR(row.advanceDeduction)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-slate-700 whitespace-nowrap">
                      {formatPKR(row.otherDeductions)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-bold text-slate-900 whitespace-nowrap">
                      {formatPKR(row.netSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-emerald-700 whitespace-nowrap">
                      {formatPKR(row.totalPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatPKR(row.remainingBalance)}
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
                      <button
                        type="button"
                        onClick={() => onQuickPay(row.employee.id)}
                        className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Pay
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
