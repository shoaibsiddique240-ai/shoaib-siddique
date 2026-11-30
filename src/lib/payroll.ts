import {
  AttendanceRecord,
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  DEFAULT_GRACE_MINUTES,
  DEFAULT_OFFICE_START_TIME,
  Employee,
  EmployeeAdvance,
  FinalizedSalary,
  MonthlySummaryTotals,
  PaymentStatus,
  SalaryAdjustment,
  SalaryPayment,
} from '../types/payroll';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? '-Rs. ' : 'Rs. ';
  return `${prefix}${Math.abs(safe).toLocaleString('en-PK')}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return yearMonth;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTime24(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDayDate(yearMonth: string, day: number): string {
  return `${yearMonth}-${String(day).padStart(2, '0')}`;
}

export function getCurrentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function sanitizeIdSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, BLUEPRINT_LIMITS.idMaxLength);
}

export function generateNextEmpCode(employees: Employee[]): string {
  let maxNum = 0;
  for (const emp of employees) {
    const match = emp.empCode.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

export function sanitizeDaysMap(
  days: Record<string, AttendanceStatus | undefined>,
  daysInMonth: number
): Record<string, AttendanceStatus> {
  const result: Record<string, AttendanceStatus> = {};
  for (let d = 1; d <= Math.min(31, daysInMonth); d += 1) {
    const key = String(d);
    const val = days[key];
    if (val === 'P' || val === 'A' || val === 'L' || val === 'T') {
      result[key] = val;
    }
  }
  return result;
}

export function sanitizeArrivalTimesMap(
  arrivalTimes: Record<string, string | undefined>,
  daysInMonth: number
): Record<string, string> {
  const result: Record<string, string> = {};
  for (let d = 1; d <= Math.min(31, daysInMonth); d += 1) {
    const key = String(d);
    const val = arrivalTimes[key]?.trim();
    if (val && BLUEPRINT_LIMITS.timePattern.test(val)) {
      result[key] = val;
    }
  }
  return result;
}

export function parseTimeToMinutes(time24: string): number | null {
  if (!BLUEPRINT_LIMITS.timePattern.test(time24)) return null;
  const [hh, mm] = time24.split(':').map(Number);
  return hh * 60 + mm;
}

export function formatMinutesToTime24(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTime12Hour(time24: string): string {
  const mins = parseTimeToMinutes(time24);
  if (mins === null) return time24;
  const hour24 = Math.floor(mins / 60);
  const minute = mins % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function getGraceCutoffTime(
  officeStartTime: string = DEFAULT_OFFICE_START_TIME,
  graceMinutes: number = DEFAULT_GRACE_MINUTES
): string {
  const startMins = parseTimeToMinutes(officeStartTime) ?? 9 * 60;
  const safeGrace = Math.min(
    BLUEPRINT_LIMITS.maxGraceMinutes,
    Math.max(0, Math.round(Number(graceMinutes) || 0))
  );
  return formatMinutesToTime24(startMins + safeGrace);
}

/**
 * Automatically evaluates arrival time against configured office start time + grace period.
 * Arrivals on or before (officeStartTime + graceMinutes) are marked Present ('P').
 * Arrivals strictly after the grace cutoff are marked Late ('T').
 */
export function evaluateArrivalStatus(
  arrivalTime: string,
  officeStartTime: string = DEFAULT_OFFICE_START_TIME,
  graceMinutes: number = DEFAULT_GRACE_MINUTES
): 'P' | 'T' {
  const arrivalMins = parseTimeToMinutes(arrivalTime);
  const startMins = parseTimeToMinutes(officeStartTime) ?? 9 * 60;
  const safeGrace = Math.min(
    BLUEPRINT_LIMITS.maxGraceMinutes,
    Math.max(0, Math.round(Number(graceMinutes) || 0))
  );
  if (arrivalMins === null) return 'P';
  return arrivalMins <= startMins + safeGrace ? 'P' : 'T';
}

export function calculateLateMinutes(
  checkInTime: string | undefined,
  officeStartTime: string = DEFAULT_OFFICE_START_TIME,
  graceMinutes: number = DEFAULT_GRACE_MINUTES
): number {
  if (!checkInTime) return 0;
  const arrivalMins = parseTimeToMinutes(checkInTime);
  const startMins = parseTimeToMinutes(officeStartTime) ?? 9 * 60;
  const safeGrace = Math.min(
    BLUEPRINT_LIMITS.maxGraceMinutes,
    Math.max(0, Math.round(Number(graceMinutes) || 0))
  );
  if (arrivalMins === null) return 0;
  if (arrivalMins <= startMins + safeGrace) return 0;
  return arrivalMins - startMins;
}

export function calculateWorkingMinutes(
  checkInTime: string | undefined,
  checkOutTime: string | undefined
): number | null {
  if (!checkInTime || !checkOutTime) return null;
  const inMins = parseTimeToMinutes(checkInTime);
  const outMins = parseTimeToMinutes(checkOutTime);
  if (inMins === null || outMins === null) return null;
  const diff = outMins - inMins;
  return diff >= 0 ? diff : null;
}

export function formatWorkingHours(totalMinutes: number | null): string {
  if (totalMinutes === null || !Number.isFinite(totalMinutes) || totalMinutes < 0) return '—';
  const rounded = Math.round(totalMinutes);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

export function calculateEmployeePayroll(
  employee: Employee,
  attendance: AttendanceRecord | undefined,
  adjustment: SalaryAdjustment | undefined,
  employeePaymentsForMonth: SalaryPayment[],
  daysInMonth: number,
  advancesForMonth: EmployeeAdvance[] = [],
  allEmployeeAdvances: EmployeeAdvance[] = [],
  allFinalizedForEmployee: FinalizedSalary[] = [],
  finalizedForMonth?: FinalizedSalary,
  officeStartTime: string = DEFAULT_OFFICE_START_TIME,
  graceMinutes: number = DEFAULT_GRACE_MINUTES
): ComputedEmployeePayroll {
  const monthAdvancesTotal = advancesForMonth.reduce((sum, a) => sum + a.amount, 0);
  const totalAdvancesAllTime = allEmployeeAdvances.reduce((sum, a) => sum + a.amount, 0);
  const totalDeductedInFinalized = allFinalizedForEmployee.reduce(
    (sum, f) => sum + f.advanceDeduction,
    0
  );
  const outstandingAdvanceBalance = Math.max(0, totalAdvancesAllTime - totalDeductedInFinalized);

  let basicSalary = employee.basicSalary;
  let dailyRate = Math.round((basicSalary / 30) * 100) / 100;
  let monthlyAllowance = employee.monthlyAllowance;
  let presentCount = 0;
  let absentCount = 0;
  let leaveCount = 0;
  let lateCount = 0;
  let unmarkedCount = 0;
  let totalLateMinutes = 0;
  let totalWorkingMinutes = 0;
  let lateConvertedLeaves = 0;
  let totalCombinedLeaves = 0;
  let absentDeduction = 0;
  let allowanceDeducted = false;
  let allowanceDeductionAmount = 0;
  let earnedAllowance = employee.monthlyAllowance;
  let isCustomAdvanceDeduction = false;
  let advanceDeduction = monthAdvancesTotal;
  let otherDeductions = 0;
  let deductionNote = '';
  let netSalary = 0;

  const daysMapForTotals = attendance?.days ?? {};
  const arrivalsForTotals = attendance?.arrivalTimes ?? {};
  const checkOutsForTotals = attendance?.checkOutTimes ?? {};
  for (let d = 1; d <= daysInMonth; d += 1) {
    const key = String(d);
    const st = daysMapForTotals[key];
    const inTime = arrivalsForTotals[key];
    const outTime = checkOutsForTotals[key];
    if (st === 'T' && inTime) {
      totalLateMinutes += calculateLateMinutes(inTime, officeStartTime, graceMinutes);
    }
    const workMins = calculateWorkingMinutes(inTime, outTime);
    if (workMins !== null) {
      totalWorkingMinutes += workMins;
    }
  }

  if (finalizedForMonth) {
    // Finalized salaries remain locked even if attendance, employee rates, or advances are later edited.
    basicSalary = finalizedForMonth.basicSalary;
    dailyRate = finalizedForMonth.dailyRate ?? Math.round((basicSalary / 30) * 100) / 100;
    monthlyAllowance = finalizedForMonth.monthlyAllowance;
    presentCount = finalizedForMonth.presentDays;
    absentCount = finalizedForMonth.absentDays;
    leaveCount = finalizedForMonth.actualLeaves;
    lateCount = finalizedForMonth.lateMarks;
    lateConvertedLeaves = finalizedForMonth.lateConvertedLeaves;
    totalCombinedLeaves = finalizedForMonth.totalLeaves;
    absentDeduction = finalizedForMonth.absentDeduction ?? 0;
    allowanceDeductionAmount = finalizedForMonth.allowanceDeduction;
    allowanceDeducted = allowanceDeductionAmount > 0;
    earnedAllowance = finalizedForMonth.earnedAllowance;
    advanceDeduction = finalizedForMonth.advanceDeduction;
    otherDeductions = finalizedForMonth.otherDeductions;
    deductionNote = finalizedForMonth.deductionNote;
    netSalary = finalizedForMonth.netSalaryPayable;
    unmarkedCount = Math.max(
      0,
      daysInMonth - (presentCount + absentCount + leaveCount + lateCount)
    );
  } else {
    const daysMap = attendance?.days ?? {};
    for (let d = 1; d <= daysInMonth; d += 1) {
      const status = daysMap[String(d)];
      if (status === 'P') presentCount += 1;
      else if (status === 'A') absentCount += 1;
      else if (status === 'L') leaveCount += 1;
      else if (status === 'T') lateCount += 1;
      else unmarkedCount += 1;
    }

    // Absent Salary Deduction: Daily salary rate = Basic Salary / 30; deduct 1 day per Absent (A) mark.
    // Leave (L) days do not deduct from Basic Salary.
    dailyRate = Math.round((basicSalary / 30) * 100) / 100;
    absentDeduction = Math.round(absentCount * (basicSalary / 30));

    // Allowance Rule: Every 3 late marks count as 1 converted leave.
    lateConvertedLeaves = Math.floor(lateCount / 3);
    // Combine actual Absent (A) + actual Leave (L) + Late-Converted Leaves.
    totalCombinedLeaves = absentCount + leaveCount + lateConvertedLeaves;
    // If combined days reach 3 or more, deduct full monthly allowance (never exceeding monthlyAllowance).
    allowanceDeducted = totalCombinedLeaves >= 3;
    allowanceDeductionAmount = allowanceDeducted ? Math.max(0, employee.monthlyAllowance) : 0;
    earnedAllowance = Math.max(0, employee.monthlyAllowance - allowanceDeductionAmount);

    isCustomAdvanceDeduction = Boolean(adjustment?.useCustomAdvanceDeduction);
    advanceDeduction = isCustomAdvanceDeduction
      ? Math.max(0, adjustment?.customAdvanceDeduction ?? 0)
      : monthAdvancesTotal;

    otherDeductions = Math.max(0, adjustment?.otherDeductions ?? 0);
    deductionNote = adjustment?.deductionNote ?? '';

    // Formula: Net Salary = Basic Salary - Absent Deduction + Earned Allowance - Advance Deduction - Other Deductions
    netSalary = basicSalary - absentDeduction + earnedAllowance - advanceDeduction - otherDeductions;
  }

  const totalDeductions =
    absentDeduction + allowanceDeductionAmount + advanceDeduction + otherDeductions;

  let salaryPaid = 0;
  let legacyAdvancePaid = 0;
  for (const p of employeePaymentsForMonth) {
    if (p.type === 'advance') legacyAdvancePaid += p.amount;
    else salaryPaid += p.amount;
  }
  const totalPaid = salaryPaid + legacyAdvancePaid;
  const remainingBalance = netSalary - totalPaid;

  let paymentStatus: PaymentStatus = 'Unpaid';
  if (totalPaid > 0 && remainingBalance <= 0) {
    paymentStatus = 'Paid';
  } else if (totalPaid > 0 && remainingBalance > 0) {
    paymentStatus = 'Partially Paid';
  } else if (netSalary <= 0 && totalPaid === 0 && basicSalary === 0) {
    paymentStatus = 'Paid';
  }

  return {
    employee,
    isFinalized: Boolean(finalizedForMonth),
    finalizedRecord: finalizedForMonth,
    basicSalary,
    dailyRate,
    monthlyAllowance,
    presentCount,
    absentCount,
    leaveCount,
    lateCount,
    unmarkedCount,
    totalLateMinutes,
    totalWorkingMinutes,
    lateConvertedLeaves,
    totalCombinedLeaves,
    absentDeduction,
    allowanceDeducted,
    allowanceDeductionAmount,
    earnedAllowance,
    monthAdvancesTotal,
    advanceDeduction,
    isCustomAdvanceDeduction,
    totalAdvancesAllTime,
    outstandingAdvanceBalance,
    otherDeductions,
    deductionNote,
    totalDeductions,
    netSalary,
    salaryPaid,
    advancePaid: advanceDeduction,
    totalPaid,
    remainingBalance,
    paymentStatus,
    payments: [...employeePaymentsForMonth].sort((a, b) =>
      b.paymentDate.localeCompare(a.paymentDate)
    ),
  };
}

export function calculateMonthlyTotals(
  payrolls: ComputedEmployeePayroll[]
): MonthlySummaryTotals {
  let finalizedCount = 0;
  let totalBasicSalary = 0;
  let totalPotentialAllowance = 0;
  let totalEarnedAllowance = 0;
  let totalAbsentDeductions = 0;
  let totalAllowanceDeductions = 0;
  let totalAdvanceDeductions = 0;
  let totalOtherDeductions = 0;
  let totalDeductions = 0;
  let totalNetPayable = 0;
  let totalSalaryPaid = 0;
  let totalOutstanding = 0;
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  let activeEmployees = 0;

  for (const p of payrolls) {
    if (p.employee.active) activeEmployees += 1;
    if (p.isFinalized) finalizedCount += 1;
    totalBasicSalary += p.basicSalary;
    totalPotentialAllowance += p.monthlyAllowance;
    totalEarnedAllowance += p.earnedAllowance;
    totalAbsentDeductions += p.absentDeduction;
    totalAllowanceDeductions += p.allowanceDeductionAmount;
    totalAdvanceDeductions += p.advanceDeduction;
    totalOtherDeductions += p.otherDeductions;
    totalDeductions += p.totalDeductions;
    totalNetPayable += p.netSalary;
    totalSalaryPaid += p.totalPaid;
    totalOutstanding += Math.max(0, p.remainingBalance);

    if (p.paymentStatus === 'Paid') paidCount += 1;
    else if (p.paymentStatus === 'Partially Paid') partialCount += 1;
    else unpaidCount += 1;
  }

  return {
    totalEmployees: payrolls.length,
    activeEmployees,
    finalizedCount,
    totalBasicSalary,
    totalPotentialAllowance,
    totalEarnedAllowance,
    totalAbsentDeductions,
    totalAllowanceDeductions,
    totalAdvanceDeductions,
    totalOtherDeductions,
    totalDeductions,
    totalNetPayable,
    totalSalaryPaid,
    totalOutstanding,
    paidCount,
    partialCount,
    unpaidCount,
  };
}
