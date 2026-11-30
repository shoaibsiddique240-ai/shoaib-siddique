import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  ReportKind,
  buildReportTable,
  exportReportToExcel,
  exportReportToPDF,
} from '../lib/exportReports';
import { formatMonthLabel, formatPKR } from '../lib/payroll';
import {
  AttendanceRecord,
  ComputedEmployeePayroll,
  Employee,
  SalaryPayment,
  ShopSettings,
} from '../types/payroll';

interface ReportsViewProps {
  yearMonth: string;
  shopName: string;
  daysInMonth: number;
  employees: Employee[];
  payrolls: ComputedEmployeePayroll[];
  paymentsForMonth: SalaryPayment[];
  attendanceByEmployeeId?: Record<string, AttendanceRecord>;
  shopSettings?: ShopSettings;
}

const REPORT_TABS: { id: ReportKind; label: string }[] = [
  { id: 'salary', label: 'Monthly Salary Report' },
  { id: 'attendance', label: 'Employee Attendance Report' },
  { id: 'checkin-log', label: 'Check-In & Check-Out Report' },
  { id: 'late-leave', label: 'Late & Leave Report' },
  { id: 'payments', label: 'Salary Payment Report' },
];

export function ReportsView({
  yearMonth,
  shopName,
  daysInMonth,
  employees,
  payrolls,
  paymentsForMonth,
  attendanceByEmployeeId,
  shopSettings,
}: ReportsViewProps) {
  const [activeReport, setActiveReport] = useState<ReportKind>('salary');

  const employeeLookup = useMemo(() => {
    const map: Record<string, { name: string; empCode: string }> = {};
    for (const e of employees) {
      map[e.id] = { name: e.name, empCode: e.empCode };
    }
    return map;
  }, [employees]);

  const exportParams = useMemo(
    () => ({
      kind: activeReport,
      yearMonth,
      shopName,
      payrolls,
      payments: paymentsForMonth,
      employeeLookup,
      daysInMonth,
      attendanceByEmployeeId,
      shopSettings,
    }),
    [
      activeReport,
      yearMonth,
      shopName,
      payrolls,
      paymentsForMonth,
      employeeLookup,
      daysInMonth,
      attendanceByEmployeeId,
      shopSettings,
    ]
  );

  const tableData = useMemo(() => buildReportTable(exportParams), [exportParams]);

  const formatCell = (val: string | number, colIdx: number): string => {
    if (typeof val === 'number') {
      const header = tableData.headers[colIdx]?.toLowerCase() ?? '';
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

  const monthLabel = formatMonthLabel(yearMonth);
  const currentTabLabel = REPORT_TABS.find((t) => t.id === activeReport)?.label ?? 'Report';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Reports & Exports · {monthLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Print clean A4 reports or download spreadsheets in Excel (.xlsx) and PDF formats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={() => exportReportToExcel(exportParams)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportReportToPDF(exportParams)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit no-print">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveReport(tab.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeReport === tab.id
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-container">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-emerald-700">{shopName}</p>
            <h2 className="text-lg font-bold text-slate-900">
              {currentTabLabel} — {monthLabel}
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-mono-nums">
            Currency: PKR · Generated {new Date().toLocaleDateString('en-PK')}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                {tableData.headers.map((h) => (
                  <th key={h} className="py-3 px-4 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {tableData.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={tableData.headers.length}
                    className="py-10 text-center text-slate-500"
                  >
                    No records available for {monthLabel}.
                  </td>
                </tr>
              ) : (
                tableData.rows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-slate-50">
                    {row.map((cell, colIdx) => (
                      <td
                        key={colIdx}
                        className={`py-2.5 px-4 whitespace-nowrap ${
                          typeof cell === 'number' ? 'font-mono-nums' : ''
                        }`}
                      >
                        {formatCell(cell, colIdx)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {tableData.rows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-200 font-bold text-sm text-slate-900">
                  {tableData.totalsRow.map((cell, colIdx) => (
                    <td
                      key={colIdx}
                      className={`py-3 px-4 whitespace-nowrap ${
                        typeof cell === 'number' ? 'font-mono-nums' : ''
                      }`}
                    >
                      {formatCell(cell, colIdx)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
