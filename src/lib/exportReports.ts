import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttendanceRecord,
  ComputedEmployeePayroll,
  DEFAULT_GRACE_MINUTES,
  DEFAULT_OFFICE_START_TIME,
  SalaryPayment,
  ShopSettings,
} from '../types/payroll';
import {
  calculateLateMinutes,
  calculateWorkingMinutes,
  formatDayDate,
  formatMonthLabel,
  formatPKR,
  formatTime12Hour,
  formatWorkingHours,
} from './payroll';

export type ReportKind = 'salary' | 'attendance' | 'checkin-log' | 'late-leave' | 'payments';

interface ReportExportParams {
  kind: ReportKind;
  yearMonth: string;
  shopName: string;
  payrolls: ComputedEmployeePayroll[];
  payments: SalaryPayment[];
  employeeLookup: Record<string, { name: string; empCode: string }>;
  daysInMonth: number;
  attendanceByEmployeeId?: Record<string, AttendanceRecord>;
  shopSettings?: ShopSettings;
}

function getReportMeta(kind: ReportKind, yearMonth: string): { title: string; filenameBase: string } {
  const label = formatMonthLabel(yearMonth).replace(/\s+/g, '_');
  switch (kind) {
    case 'salary':
      return {
        title: `Monthly Salary Report - ${formatMonthLabel(yearMonth)}`,
        filenameBase: `Monthly_Salary_Report_${label}`,
      };
    case 'attendance':
      return {
        title: `Employee Attendance Report - ${formatMonthLabel(yearMonth)}`,
        filenameBase: `Employee_Attendance_Report_${label}`,
      };
    case 'checkin-log':
      return {
        title: `Daily Check-In & Check-Out Report - ${formatMonthLabel(yearMonth)}`,
        filenameBase: `CheckIn_CheckOut_Report_${label}`,
      };
    case 'late-leave':
      return {
        title: `Late & Leave Summary Report - ${formatMonthLabel(yearMonth)}`,
        filenameBase: `Late_Leave_Report_${label}`,
      };
    case 'payments':
      return {
        title: `Salary Payment Ledger Report - ${formatMonthLabel(yearMonth)}`,
        filenameBase: `Salary_Payment_Report_${label}`,
      };
  }
}

export function buildReportTable(params: ReportExportParams): {
  headers: string[];
  rows: (string | number)[][];
  totalsRow: (string | number)[];
} {
  const { kind, yearMonth, payrolls, payments, employeeLookup, daysInMonth, attendanceByEmployeeId, shopSettings } = params;

  if (kind === 'salary') {
    const headers = [
      'Employee Name',
      'Basic Salary',
      'Daily Rate',
      'Monthly Allowance',
      'Present Days',
      'Absent Days',
      'Actual Leaves',
      'Late Marks',
      'Late -> Leave',
      'Combined (A+L)',
      'Absent Deduction',
      'Allowance Earned',
      'Allowance Deduction',
      'Advance Deduction',
      'Other Deductions',
      'Net Salary Payable',
      'Status',
    ];
    const rows = payrolls.map((p) => [
      `${p.employee.name} (${p.employee.empCode})`,
      p.basicSalary,
      p.dailyRate,
      p.monthlyAllowance,
      p.presentCount,
      p.absentCount,
      p.leaveCount,
      p.lateCount,
      p.lateConvertedLeaves,
      p.totalCombinedLeaves,
      p.absentDeduction,
      p.earnedAllowance,
      p.allowanceDeductionAmount,
      p.advanceDeduction,
      p.otherDeductions,
      p.netSalary,
      p.isFinalized ? `Finalized · ${p.paymentStatus}` : `Draft · ${p.paymentStatus}`,
    ]);
    const totalsRow = [
      `TOTAL (${payrolls.length} Employees)`,
      payrolls.reduce((s, p) => s + p.basicSalary, 0),
      '-',
      payrolls.reduce((s, p) => s + p.monthlyAllowance, 0),
      payrolls.reduce((s, p) => s + p.presentCount, 0),
      payrolls.reduce((s, p) => s + p.absentCount, 0),
      payrolls.reduce((s, p) => s + p.leaveCount, 0),
      payrolls.reduce((s, p) => s + p.lateCount, 0),
      payrolls.reduce((s, p) => s + p.lateConvertedLeaves, 0),
      payrolls.reduce((s, p) => s + p.totalCombinedLeaves, 0),
      payrolls.reduce((s, p) => s + p.absentDeduction, 0),
      payrolls.reduce((s, p) => s + p.earnedAllowance, 0),
      payrolls.reduce((s, p) => s + p.allowanceDeductionAmount, 0),
      payrolls.reduce((s, p) => s + p.advanceDeduction, 0),
      payrolls.reduce((s, p) => s + p.otherDeductions, 0),
      payrolls.reduce((s, p) => s + p.netSalary, 0),
      `${payrolls.filter((p) => p.isFinalized).length} Finalized`,
    ];
    return { headers, rows, totalsRow };
  }

  if (kind === 'attendance') {
    const headers = [
      'ID',
      'Employee Name',
      'Present (P)',
      'Absent (A)',
      'Leave (L)',
      'Late (T)',
      'Total Late Mins',
      'Total Working Hours',
      'Unmarked',
      'Days in Month',
    ];
    const rows = payrolls.map((p) => [
      p.employee.empCode,
      p.employee.name,
      p.presentCount,
      p.absentCount,
      p.leaveCount,
      p.lateCount,
      p.totalLateMinutes,
      formatWorkingHours(p.totalWorkingMinutes),
      p.unmarkedCount,
      daysInMonth,
    ]);
    const totalsRow = [
      'TOTAL',
      `${payrolls.length} Employees`,
      payrolls.reduce((s, p) => s + p.presentCount, 0),
      payrolls.reduce((s, p) => s + p.absentCount, 0),
      payrolls.reduce((s, p) => s + p.leaveCount, 0),
      payrolls.reduce((s, p) => s + p.lateCount, 0),
      payrolls.reduce((s, p) => s + p.totalLateMinutes, 0),
      formatWorkingHours(payrolls.reduce((s, p) => s + p.totalWorkingMinutes, 0)),
      payrolls.reduce((s, p) => s + p.unmarkedCount, 0),
      daysInMonth,
    ];
    return { headers, rows, totalsRow };
  }

  if (kind === 'checkin-log') {
    const startTime = shopSettings?.officeStartTime ?? DEFAULT_OFFICE_START_TIME;
    const graceMins = shopSettings?.graceMinutes ?? DEFAULT_GRACE_MINUTES;
    const headers = [
      'Date',
      'ID',
      'Employee Name',
      'Check-In Time',
      'Check-Out Time',
      'Status',
      'Late Minutes',
      'Working Hours',
    ];
    const rows: (string | number)[][] = [];
    let totalLateMins = 0;
    let totalWorkMins = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = String(day);
      const dateStr = formatDayDate(yearMonth, day);
      for (const p of payrolls) {
        const rec = attendanceByEmployeeId?.[p.employee.id];
        const status = rec?.days?.[key];
        const checkIn = rec?.arrivalTimes?.[key];
        const checkOut = rec?.checkOutTimes?.[key];
        if (!status && !checkIn && !checkOut) continue;

        const statusLabel =
          status === 'P'
            ? 'Present (P)'
            : status === 'T'
            ? 'Late (T)'
            : status === 'A'
            ? 'Absent (A)'
            : status === 'L'
            ? 'Leave (L)'
            : 'Pending';

        const lateMins =
          status === 'T' && checkIn ? calculateLateMinutes(checkIn, startTime, graceMins) : 0;
        const workMins = calculateWorkingMinutes(checkIn, checkOut);

        totalLateMins += lateMins;
        if (workMins !== null) totalWorkMins += workMins;

        rows.push([
          dateStr,
          p.employee.empCode,
          p.employee.name,
          checkIn ? formatTime12Hour(checkIn) : '—',
          checkOut ? formatTime12Hour(checkOut) : '—',
          statusLabel,
          lateMins > 0 ? `${lateMins} min` : '0 min',
          formatWorkingHours(workMins),
        ]);
      }
    }

    const totalsRow = [
      'TOTAL',
      '-',
      `${rows.length} Entries`,
      '-',
      '-',
      '-',
      `${totalLateMins} min`,
      formatWorkingHours(totalWorkMins),
    ];
    return { headers, rows, totalsRow };
  }

  if (kind === 'late-leave') {
    const headers = [
      'ID',
      'Employee Name',
      'Absent (A)',
      'Actual Leaves (L)',
      'Late Marks (T)',
      'Late -> Leave (3:1)',
      'Combined (A+L)',
      'Allowance Rule',
      'Allowance Deducted',
    ];
    const rows = payrolls.map((p) => [
      p.employee.empCode,
      p.employee.name,
      p.absentCount,
      p.leaveCount,
      p.lateCount,
      p.lateConvertedLeaves,
      p.totalCombinedLeaves,
      p.allowanceDeducted ? '3+ Combined (Lost)' : 'Under 3 (Full)',
      p.allowanceDeductionAmount,
    ]);
    const totalsRow = [
      'TOTAL',
      `${payrolls.length} Employees`,
      payrolls.reduce((s, p) => s + p.absentCount, 0),
      payrolls.reduce((s, p) => s + p.leaveCount, 0),
      payrolls.reduce((s, p) => s + p.lateCount, 0),
      payrolls.reduce((s, p) => s + p.lateConvertedLeaves, 0),
      payrolls.reduce((s, p) => s + p.totalCombinedLeaves, 0),
      `${payrolls.filter((p) => p.allowanceDeducted).length} Deducted`,
      payrolls.reduce((s, p) => s + p.allowanceDeductionAmount, 0),
    ];
    return { headers, rows, totalsRow };
  }

  const headers = [
    'Date',
    'ID',
    'Employee Name',
    'Type',
    'Method',
    'Amount (PKR)',
    'Note',
  ];
  const sorted = [...payments].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  const rows = sorted.map((pay) => {
    const emp = employeeLookup[pay.employeeId];
    return [
      pay.paymentDate,
      emp?.empCode ?? '-',
      emp?.name ?? 'Unknown',
      pay.type === 'advance' ? 'Advance' : 'Salary',
      pay.method,
      pay.amount,
      pay.note || '-',
    ];
  });
  const totalsRow = [
    'TOTAL',
    '-',
    `${sorted.length} Transactions`,
    '-',
    '-',
    sorted.reduce((s, p) => s + p.amount, 0),
    '-',
  ];
  return { headers, rows, totalsRow };
}

export function exportReportToExcel(params: ReportExportParams): void {
  const { title, filenameBase } = getReportMeta(params.kind, params.yearMonth);
  const { headers, rows, totalsRow } = buildReportTable(params);

  const sheetData = [
    [params.shopName || 'Employee Salary Manager'],
    [title],
    [`Generated on: ${new Date().toLocaleDateString('en-PK')}`],
    [],
    headers,
    ...rows,
    totalsRow,
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
  XLSX.writeFile(workbook, `${filenameBase}.xlsx`);
}

export function exportReportToPDF(params: ReportExportParams): void {
  const { title, filenameBase } = getReportMeta(params.kind, params.yearMonth);
  const { headers, rows, totalsRow } = buildReportTable(params);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(16);
  doc.setTextColor(21, 128, 61);
  doc.text(params.shopName || 'Employee Salary Manager', 40, 40);

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 40, 60);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Currency: PKR  |  Generated: ${new Date().toLocaleString('en-PK')}`, 40, 76);

  const formatCell = (val: string | number, colIdx: number): string => {
    if (typeof val === 'number') {
      const header = headers[colIdx]?.toLowerCase() ?? '';
      if (
        header.includes('salary') ||
        header.includes('rate') ||
        header.includes('allowance') ||
        header.includes('deduct') ||
        header.includes('paid') ||
        header.includes('balance') ||
        header.includes('amount')
      ) {
        return formatPKR(val);
      }
      return String(val);
    }
    return String(val);
  };

  const formattedBody = rows.map((r) => r.map((cell, idx) => formatCell(cell, idx)));
  const formattedFoot = [totalsRow.map((cell, idx) => formatCell(cell, idx))];

  autoTable(doc, {
    startY: 92,
    head: [headers],
    body: formattedBody,
    foot: formattedFoot,
    theme: 'grid',
    headStyles: { fillColor: [21, 128, 61], textColor: 255, fontSize: 7.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
    styles: { fontSize: 7.5, cellPadding: 4 },
  });

  doc.save(`${filenameBase}.pdf`);
}
