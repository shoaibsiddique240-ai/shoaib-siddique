import React, { useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  CheckCheck,
  Clock,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Printer,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import {
  calculateLateMinutes,
  calculateWorkingMinutes,
  evaluateArrivalStatus,
  formatDayDate,
  formatMonthLabel,
  formatTime12Hour,
  formatWorkingHours,
  getCurrentTime24,
  getGraceCutoffTime,
} from '../lib/payroll';
import {
  AttendanceRecord,
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  Employee,
  SalaryPayment,
  ShopSettings,
} from '../types/payroll';
import { MonthEndSalarySummary } from './MonthEndSalarySummary';

interface AttendanceViewProps {
  yearMonth: string;
  shopSettings: ShopSettings;
  daysInMonth: number;
  employees: Employee[];
  attendanceByEmployeeId: Record<string, AttendanceRecord>;
  payrolls: ComputedEmployeePayroll[];
  paymentsForMonth: SalaryPayment[];
  onSaveEmployeeAttendance: (
    employeeId: string,
    days: Record<string, AttendanceStatus | undefined>,
    arrivalTimes?: Record<string, string | undefined>,
    checkOutTimes?: Record<string, string | undefined>
  ) => Promise<void>;
  onBulkMarkDay: (
    day: number,
    status: AttendanceStatus,
    employeeIds: string[]
  ) => Promise<void>;
  onSaveSettings: (input: {
    shopName: string;
    ownerName: string;
    defaultBasicSalary: number;
    defaultAllowance: number;
    officeStartTime: string;
    officeEndTime: string;
    graceMinutes: number;
    minWorkingHours: number;
  }) => Promise<void>;
  onReevaluateMonthArrivals: (officeStartTime: string, graceMinutes: number) => Promise<number>;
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

function getStatusClasses(status: AttendanceStatus | undefined): string {
  switch (status) {
    case 'P':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
    case 'A':
      return 'bg-rose-100 text-rose-900 border-rose-300 font-bold';
    case 'L':
      return 'bg-sky-100 text-sky-900 border-sky-300 font-bold';
    case 'T':
      return 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
    default:
      return 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50';
  }
}

function getStatusText(status: AttendanceStatus | undefined): {
  label: string;
  colorClass: string;
} {
  switch (status) {
    case 'P':
      return { label: 'Present (P)', colorClass: 'text-emerald-700 font-semibold' };
    case 'T':
      return { label: 'Late (T)', colorClass: 'text-amber-700 font-semibold' };
    case 'A':
      return { label: 'Absent (A)', colorClass: 'text-rose-700 font-semibold' };
    case 'L':
      return { label: 'Leave (L)', colorClass: 'text-sky-700 font-semibold' };
    default:
      return { label: 'Pending Review', colorClass: 'text-slate-400 font-medium' };
  }
}

export function AttendanceView({
  yearMonth,
  shopSettings,
  daysInMonth,
  employees,
  attendanceByEmployeeId,
  payrolls,
  paymentsForMonth,
  onSaveEmployeeAttendance,
  onBulkMarkDay,
  onSaveSettings,
  onReevaluateMonthArrivals,
  onSaveAdjustment,
  onFinalizeSalaries,
  onReopenSalary,
  onOpenPayModal,
}: AttendanceViewProps) {
  const [viewMode, setViewMode] = useState<'daily' | 'calendar'>('daily');
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    Math.min(new Date().getDate(), daysInMonth)
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [showSalarySummary, setShowSalarySummary] = useState(false);
  const [salaryEmployeeId, setSalaryEmployeeId] = useState<string>('all');
  const salarySectionRef = useRef<HTMLDivElement | null>(null);

  // Edit Day Record modal (used for both Daily Edit and Calendar cell click)
  const [editModal, setEditModal] = useState<{ employee: Employee; day: number } | null>(null);
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editModalError, setEditModalError] = useState<string | null>(null);

  // Quick Office Timing modal state
  const [showTimingModal, setShowTimingModal] = useState(false);
  const [startTimeInput, setStartTimeInput] = useState(shopSettings.officeStartTime);
  const [endTimeInput, setEndTimeInput] = useState(shopSettings.officeEndTime);
  const [graceInput, setGraceInput] = useState(shopSettings.graceMinutes);
  const [minHoursInput, setMinHoursInput] = useState(shopSettings.minWorkingHours);
  const [savingTiming, setSavingTiming] = useState(false);

  const monthLabel = formatMonthLabel(yearMonth);
  const effectiveDay = Math.min(selectedDay, daysInMonth);
  const selectedDateStr = formatDayDate(yearMonth, effectiveDay);
  const cutoffTime24 = getGraceCutoffTime(shopSettings.officeStartTime, shopSettings.graceMinutes);

  const payrollByEmpId = useMemo(() => {
    const map: Record<string, ComputedEmployeePayroll> = {};
    for (const p of payrolls) map[p.employee.id] = p;
    return map;
  }, [payrolls]);

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.empCode.toLowerCase().includes(q)
    );
  }, [employees, searchTerm]);

  // Daily Dashboard KPIs for effectiveDay
  const dailyDashboard = useMemo(() => {
    let presentCount = 0;
    let lateCount = 0;
    let leaveCount = 0;
    let absentCount = 0;
    let checkedInNotOut = 0;
    let totalWorkMins = 0;
    const dayKey = String(effectiveDay);

    for (const emp of employees) {
      const rec = attendanceByEmployeeId[emp.id];
      const status = rec?.days?.[dayKey];
      const checkIn = rec?.arrivalTimes?.[dayKey];
      const checkOut = rec?.checkOutTimes?.[dayKey];

      if (status === 'P') presentCount += 1;
      else if (status === 'T') lateCount += 1;
      else if (status === 'L') leaveCount += 1;
      else if (status === 'A') absentCount += 1;

      if (checkIn && !checkOut) {
        checkedInNotOut += 1;
      }

      const workMins = calculateWorkingMinutes(checkIn, checkOut);
      if (workMins !== null) {
        totalWorkMins += workMins;
      }
    }

    return {
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      checkedInNotOut,
      totalWorkMins,
    };
  }, [employees, attendanceByEmployeeId, effectiveDay]);

  const showNotice = (msg: string) => {
    setErrorNotice(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const showWarning = (msg: string) => {
    setFeedback(null);
    setErrorNotice(msg);
    setTimeout(() => setErrorNotice(null), 4000);
  };

  const handleCheckInNow = async (employee: Employee, day: number) => {
    const rec = attendanceByEmployeeId[employee.id];
    const key = String(day);
    if (rec?.arrivalTimes?.[key]) {
      showWarning(`${employee.name} is already checked in for ${formatDayDate(yearMonth, day)}. Use Edit to modify.`);
      return;
    }

    const nowTime = getCurrentTime24();
    const autoStatus = evaluateArrivalStatus(
      nowTime,
      shopSettings.officeStartTime,
      shopSettings.graceMinutes
    );

    const updatedDays: Record<string, AttendanceStatus | undefined> = {
      ...(rec?.days ?? {}),
      [key]: autoStatus,
    };
    const updatedArrivals: Record<string, string | undefined> = {
      ...(rec?.arrivalTimes ?? {}),
      [key]: nowTime,
    };

    setSavingKey(`${employee.id}_${day}`);
    try {
      await onSaveEmployeeAttendance(
        employee.id,
        updatedDays,
        updatedArrivals,
        rec?.checkOutTimes
      );
      showNotice(
        `${employee.name} checked in at ${formatTime12Hour(nowTime)} → marked ${
          autoStatus === 'P' ? 'Present (P)' : 'Late (T)'
        }.`
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleCheckOutNow = async (employee: Employee, day: number) => {
    const rec = attendanceByEmployeeId[employee.id];
    const key = String(day);
    const checkIn = rec?.arrivalTimes?.[key];

    if (!checkIn) {
      showWarning(`${employee.name} must Check In before checking out.`);
      return;
    }
    if (rec?.checkOutTimes?.[key]) {
      showWarning(`${employee.name} is already checked out for ${formatDayDate(yearMonth, day)}. Use Edit to modify.`);
      return;
    }

    const nowTime = getCurrentTime24();
    const minsWorked = calculateWorkingMinutes(checkIn, nowTime);
    if (minsWorked === null) {
      showWarning(
        `Current time (${formatTime12Hour(nowTime)}) is earlier than Check-In (${formatTime12Hour(
          checkIn
        )}). Click Edit to adjust times manually.`
      );
      return;
    }

    const updatedCheckOuts: Record<string, string | undefined> = {
      ...(rec?.checkOutTimes ?? {}),
      [key]: nowTime,
    };

    setSavingKey(`${employee.id}_${day}`);
    try {
      await onSaveEmployeeAttendance(
        employee.id,
        rec?.days ?? {},
        rec?.arrivalTimes,
        updatedCheckOuts
      );
      showNotice(
        `${employee.name} checked out at ${formatTime12Hour(
          nowTime
        )} (${formatWorkingHours(minsWorked)} worked).`
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleSetDayStatus = async (
    employeeId: string,
    day: number,
    nextStatus: AttendanceStatus | undefined,
    clearTimesIfNonWorking = true
  ) => {
    const rec = attendanceByEmployeeId[employeeId];
    const updatedDays: Record<string, AttendanceStatus | undefined> = { ...(rec?.days ?? {}) };
    const updatedArrivals: Record<string, string | undefined> = { ...(rec?.arrivalTimes ?? {}) };
    const updatedCheckOuts: Record<string, string | undefined> = { ...(rec?.checkOutTimes ?? {}) };
    const key = String(day);

    if (nextStatus) {
      updatedDays[key] = nextStatus;
    } else {
      delete updatedDays[key];
    }

    if (clearTimesIfNonWorking && (nextStatus === 'A' || nextStatus === 'L' || !nextStatus)) {
      delete updatedArrivals[key];
      delete updatedCheckOuts[key];
    }

    setSavingKey(`${employeeId}_${day}`);
    try {
      await onSaveEmployeeAttendance(employeeId, updatedDays, updatedArrivals, updatedCheckOuts);
    } finally {
      setSavingKey(null);
    }
  };

  const openEditModal = (employee: Employee, day: number) => {
    const rec = attendanceByEmployeeId[employee.id];
    const key = String(day);
    setEditCheckIn(rec?.arrivalTimes?.[key] ?? '');
    setEditCheckOut(rec?.checkOutTimes?.[key] ?? '');
    setEditModalError(null);
    setEditModal({ employee, day });
  };

  const handleSaveEditedTimes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;

    const { employee, day } = editModal;
    const key = String(day);
    const rec = attendanceByEmployeeId[employee.id];

    if (editCheckOut && !editCheckIn) {
      setEditModalError('Please enter a Check-In time before setting a Check-Out time.');
      return;
    }
    if (editCheckIn && editCheckOut) {
      const worked = calculateWorkingMinutes(editCheckIn, editCheckOut);
      if (worked === null) {
        setEditModalError('Check-Out time must be the same or later than Check-In time.');
        return;
      }
    }

    const updatedDays: Record<string, AttendanceStatus | undefined> = { ...(rec?.days ?? {}) };
    const updatedArrivals: Record<string, string | undefined> = { ...(rec?.arrivalTimes ?? {}) };
    const updatedCheckOuts: Record<string, string | undefined> = { ...(rec?.checkOutTimes ?? {}) };

    if (editCheckIn && BLUEPRINT_LIMITS.timePattern.test(editCheckIn)) {
      updatedArrivals[key] = editCheckIn;
      updatedDays[key] = evaluateArrivalStatus(
        editCheckIn,
        shopSettings.officeStartTime,
        shopSettings.graceMinutes
      );
    } else {
      delete updatedArrivals[key];
    }

    if (editCheckOut && BLUEPRINT_LIMITS.timePattern.test(editCheckOut)) {
      updatedCheckOuts[key] = editCheckOut;
    } else {
      delete updatedCheckOuts[key];
    }

    setSavingKey(`${employee.id}_${day}`);
    try {
      await onSaveEmployeeAttendance(employee.id, updatedDays, updatedArrivals, updatedCheckOuts);
      setEditModal(null);
      showNotice(`Updated attendance & timings for ${employee.name} (${formatDayDate(yearMonth, day)}).`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleBulkDay = async (status: AttendanceStatus) => {
    const activeIds = employees.filter((e) => e.active).map((e) => e.id);
    if (activeIds.length === 0) return;
    setSavingKey(`bulk_${effectiveDay}`);
    try {
      await onBulkMarkDay(effectiveDay, status, activeIds);
      showNotice(`Marked ${activeIds.length} active employees as "${status}" for Day ${effectiveDay}.`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleMarkEmployeeMonthPresent = async (employeeId: string) => {
    const allDays: Record<string, AttendanceStatus> = {};
    for (let d = 1; d <= daysInMonth; d += 1) {
      allDays[String(d)] = 'P';
    }
    setSavingKey(`emp_all_${employeeId}`);
    try {
      await onSaveEmployeeAttendance(employeeId, allDays);
      showNotice(`Marked all ${daysInMonth} days Present for employee.`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleCalculateMonthlySalary = (employeeId?: string) => {
    if (employeeId) {
      setSalaryEmployeeId(employeeId);
    }
    setShowSalarySummary(true);
    setTimeout(() => {
      salarySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openTimingModal = () => {
    setStartTimeInput(shopSettings.officeStartTime);
    setEndTimeInput(shopSettings.officeEndTime);
    setGraceInput(shopSettings.graceMinutes);
    setMinHoursInput(shopSettings.minWorkingHours);
    setShowTimingModal(true);
  };

  const handleSaveTimingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTiming(true);
    try {
      await onSaveSettings({
        shopName: shopSettings.shopName,
        ownerName: shopSettings.ownerName,
        defaultBasicSalary: shopSettings.defaultBasicSalary,
        defaultAllowance: shopSettings.defaultAllowance,
        officeStartTime: startTimeInput,
        officeEndTime: endTimeInput,
        graceMinutes: graceInput,
        minWorkingHours: minHoursInput,
      });
      const updated = await onReevaluateMonthArrivals(startTimeInput, graceInput);
      setShowTimingModal(false);
      showNotice(
        updated > 0
          ? `Office timing saved and ${updated} attendance record(s) re-evaluated.`
          : 'Office timing settings saved permanently.'
      );
    } finally {
      setSavingTiming(false);
    }
  };

  const minWorkingMins = Math.round((shopSettings.minWorkingHours || 0) * 60);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Attendance & Check-In · {monthLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Record daily Check-In & Check-Out times, monitor working hours, and calculate month-end
            salary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'daily'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily Check-In / Out
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              31-Day Calendar
            </button>
          </div>

          <select
            aria-label="Select employee for monthly salary calculation"
            value={salaryEmployeeId}
            onChange={(e) => setSalaryEmployeeId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.empCode} — {emp.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={employees.length === 0}
            onClick={() => handleCalculateMonthlySalary()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[40px] cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Calculate Monthly Salary</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[40px] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Office Timing Rule Banner */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
          <Clock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
          <div>
            <span className="font-semibold">Office Timing:</span>{' '}
            <span className="font-mono-nums font-medium">
              {formatTime12Hour(shopSettings.officeStartTime)} –{' '}
              {formatTime12Hour(shopSettings.officeEndTime)}
            </span>{' '}
            · <span className="font-semibold">Grace:</span>{' '}
            <span className="font-mono-nums">{shopSettings.graceMinutes} mins</span>{' '}
            <span className="text-emerald-800">
              (Late after{' '}
              <strong className="font-mono-nums">{formatTime12Hour(cutoffTime24)}</strong>)
            </span>{' '}
            · <span className="font-semibold">Min. Hours:</span>{' '}
            <span className="font-mono-nums">{shopSettings.minWorkingHours}h</span>
          </div>
        </div>

        <button
          type="button"
          onClick={openTimingModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Office Timing Settings</span>
        </button>
      </div>

      {/* Daily Dashboard Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Employees Present</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums text-emerald-700">
            {dailyDashboard.presentCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-mono-nums">{selectedDateStr}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Employees Late</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums text-amber-700">
            {dailyDashboard.lateCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">3 Late = 1 Leave</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Employees on Leave</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums text-sky-700">
            {dailyDashboard.leaveCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">No salary cut</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Employees Absent</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums text-rose-700">
            {dailyDashboard.absentCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Deducts Basic ÷ 30</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Checked In (No Out)</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums text-slate-900">
            {dailyDashboard.checkedInNotOut}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Pending Check-Out</p>
        </div>

        <div className="bg-emerald-700 border border-emerald-800 rounded-xl p-4 text-white">
          <p className="text-xs font-medium text-emerald-100">Total Working Hours</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-nums">
            {formatWorkingHours(dailyDashboard.totalWorkMins)}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100">Day {effectiveDay} combined</p>
        </div>
      </div>

      {/* Filter & Day Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Date & Filter:</span>
          <select
            aria-label="Select day of month"
            value={effectiveDay}
            onChange={(e) => setSelectedDay(Number(e.target.value))}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {formatDayDate(yearMonth, d)} (Day {d})
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search employee..."
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingKey === `bulk_${effectiveDay}` || employees.length === 0}
            onClick={() => handleBulkDay('P')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark Day {effectiveDay} All Present</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2 no-print">
          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorNotice && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-center justify-between gap-2 no-print">
          <span>{errorNotice}</span>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {employees.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center no-print">
          <p className="text-base font-semibold text-slate-900">No employees found</p>
          <p className="text-sm text-slate-600 mt-1">
            Add employees first from the Employees tab to record daily check-ins and check-outs.
          </p>
        </div>
      ) : viewMode === 'daily' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-container">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daily Employee Attendance Table · {selectedDateStr}
              </h2>
              <p className="text-xs text-slate-500">
                Unmarked employees remain Pending Review until checked in or manually marked
                Absent/Leave.
              </p>
            </div>
            <p className="text-xs text-slate-500 font-mono-nums">
              {filteredEmployees.length} Employees · {shopSettings.shopName}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Employee Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">Date</th>
                  <th className="py-3 px-3 whitespace-nowrap">Check-In Time</th>
                  <th className="py-3 px-3 whitespace-nowrap">Check-Out Time</th>
                  <th className="py-3 px-3 whitespace-nowrap">Attendance Status</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Late Minutes</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Total Working Hours</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                {filteredEmployees.map((emp) => {
                  const rec = attendanceByEmployeeId[emp.id];
                  const dayKey = String(effectiveDay);
                  const status = rec?.days?.[dayKey];
                  const checkIn = rec?.arrivalTimes?.[dayKey];
                  const checkOut = rec?.checkOutTimes?.[dayKey];
                  const lateMins =
                    status === 'T' && checkIn
                      ? calculateLateMinutes(
                          checkIn,
                          shopSettings.officeStartTime,
                          shopSettings.graceMinutes
                        )
                      : 0;
                  const workMins = calculateWorkingMinutes(checkIn, checkOut);
                  const underMinHours =
                    workMins !== null && minWorkingMins > 0 && workMins < minWorkingMins;
                  const statusDisplay = getStatusText(status);
                  const isSaving = savingKey === `${emp.id}_${effectiveDay}`;
                  const computed = payrollByEmpId[emp.id];

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-slate-900 whitespace-nowrap">
                            {emp.name}
                          </p>
                          {computed?.isFinalized && (
                            <span title="Monthly salary finalized">
                              <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono-nums">
                          {emp.empCode} · Month P:{computed?.presentCount ?? 0} A:
                          {computed?.absentCount ?? 0} L:{computed?.leaveCount ?? 0} T:
                          {computed?.lateCount ?? 0}
                        </p>
                      </td>

                      <td className="py-3 px-3 font-mono-nums text-xs text-slate-700 whitespace-nowrap">
                        {selectedDateStr}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {checkIn ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono-nums font-semibold text-slate-900">
                              {formatTime12Hour(checkIn)}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleCheckInNow(emp, effectiveDay)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer no-print"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            <span>Check In</span>
                          </button>
                        )}
                        {!checkIn && (
                          <span className="hidden print:inline text-slate-400 font-mono-nums">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {checkOut ? (
                          <span className="font-mono-nums font-semibold text-slate-900">
                            {formatTime12Hour(checkOut)}
                          </span>
                        ) : checkIn ? (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleCheckOutNow(emp, effectiveDay)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer no-print"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Check Out</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 font-mono-nums">—</span>
                        )}
                        {!checkOut && checkIn && (
                          <span className="hidden print:inline text-slate-400 font-mono-nums">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className={`text-xs ${statusDisplay.colorClass}`}>
                            {statusDisplay.label}
                          </span>
                          <div className="inline-flex items-center gap-1 no-print">
                            {(['P', 'A', 'L', 'T'] as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={isSaving}
                                onClick={() =>
                                  handleSetDayStatus(
                                    emp.id,
                                    effectiveDay,
                                    status === st ? undefined : st,
                                    st === 'A' || st === 'L'
                                  )
                                }
                                title={`Mark ${st}`}
                                className={`w-7 h-7 rounded border text-[11px] font-bold transition-colors cursor-pointer ${
                                  status === st
                                    ? getStatusClasses(st)
                                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono-nums whitespace-nowrap">
                        {lateMins > 0 ? (
                          <span className="text-amber-700 font-semibold">{lateMins}m</span>
                        ) : (
                          <span className="text-slate-400">0m</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-nums whitespace-nowrap">
                        {workMins !== null ? (
                          <div>
                            <span
                              className={`font-semibold ${
                                underMinHours ? 'text-amber-700' : 'text-emerald-800'
                              }`}
                            >
                              {formatWorkingHours(workMins)}
                            </span>
                            {underMinHours && (
                              <span className="block text-[10px] text-amber-700">
                                Under {shopSettings.minWorkingHours}h
                              </span>
                            )}
                          </div>
                        ) : checkIn ? (
                          <span className="text-xs font-medium text-emerald-700">Working...</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp, effectiveDay)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCalculateMonthlySalary(emp.id)}
                            className="px-2.5 py-2 min-h-[38px] rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer"
                          >
                            Salary
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-container">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              Click any day cell to edit Check-In / Check-Out times or manually override P / A / L /
              T.
            </span>
            <span className="font-mono-nums text-slate-500">
              {monthLabel} · {filteredEmployees.length} Employees
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-3 sticky left-0 z-20 bg-slate-50 border-r border-slate-200 min-w-[170px]">
                    Employee
                  </th>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                    const disabled = day > daysInMonth;
                    return (
                      <th
                        key={day}
                        className={`py-2.5 px-1 text-center font-mono-nums min-w-[40px] ${
                          disabled ? 'text-slate-300 bg-slate-100/60' : ''
                        }`}
                      >
                        {day}
                      </th>
                    );
                  })}
                  <th className="py-2.5 px-2 text-center bg-emerald-50/70 text-emerald-900 border-l border-slate-200">
                    P
                  </th>
                  <th className="py-2.5 px-2 text-center bg-rose-50/70 text-rose-900">A</th>
                  <th className="py-2.5 px-2 text-center bg-sky-50/70 text-sky-900">L</th>
                  <th className="py-2.5 px-2 text-center bg-amber-50/70 text-amber-900">T</th>
                  <th
                    className="py-2.5 px-3 text-center whitespace-nowrap"
                    title="Absent + Actual Leaves + Late-Converted Leaves (3+ deducts full allowance)"
                  >
                    Combined (A+L)
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Month Hours</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredEmployees.map((emp) => {
                  const rec = attendanceByEmployeeId[emp.id];
                  const daysMap = rec?.days ?? {};
                  const arrivalsMap = rec?.arrivalTimes ?? {};
                  const checkOutsMap = rec?.checkOutTimes ?? {};
                  const computed = payrollByEmpId[emp.id];
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 sticky left-0 z-10 bg-white border-r border-slate-200">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-slate-900 truncate max-w-[140px]">
                            {emp.name}
                          </p>
                          {computed?.isFinalized && (
                            <span title="Salary finalized">
                              <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono-nums">
                          {emp.empCode}
                        </p>
                      </td>

                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                        const outOfRange = day > daysInMonth;
                        if (outOfRange) {
                          return (
                            <td
                              key={day}
                              className="p-1 text-center bg-slate-100/60 text-slate-300 select-none"
                            >
                              -
                            </td>
                          );
                        }
                        const status = daysMap[String(day)];
                        const arrival = arrivalsMap[String(day)];
                        const checkOut = checkOutsMap[String(day)];
                        const isSaving = savingKey === `${emp.id}_${day}`;
                        return (
                          <td key={day} className="p-0.5 text-center">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => openEditModal(emp, day)}
                              title={
                                arrival
                                  ? `${emp.name} · ${formatDayDate(yearMonth, day)} · In: ${formatTime12Hour(
                                      arrival
                                    )}${checkOut ? ` · Out: ${formatTime12Hour(checkOut)}` : ''}`
                                  : `${emp.name} · ${formatDayDate(yearMonth, day)}: Click to record`
                              }
                              className={`w-10 min-h-[36px] py-0.5 rounded border text-xs font-mono-nums transition-colors inline-flex flex-col items-center justify-center leading-tight cursor-pointer ${getStatusClasses(
                                status
                              )} ${isSaving ? 'opacity-50' : ''}`}
                            >
                              <span>{status ?? '·'}</span>
                              {arrival && (
                                <span className="text-[8px] font-normal opacity-80">
                                  {arrival}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-2 px-2 text-center font-mono-nums font-semibold text-emerald-800 border-l border-slate-200">
                        {computed?.presentCount ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums font-semibold text-rose-800">
                        {computed?.absentCount ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums font-semibold text-sky-800">
                        {computed?.leaveCount ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums font-semibold text-amber-800">
                        {computed?.lateCount ?? 0}
                      </td>
                      <td className="py-2 px-3 text-center font-mono-nums whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            computed?.allowanceDeducted ? 'text-rose-700' : 'text-slate-800'
                          }`}
                        >
                          {computed?.totalCombinedLeaves ?? 0}
                        </span>
                        {computed?.allowanceDeducted ? (
                          <span className="text-[11px] text-rose-700 block">Allow. Lost</span>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-nums text-slate-700 whitespace-nowrap">
                        {formatWorkingHours(computed?.totalWorkingMinutes ?? 0)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMarkEmployeeMonthPresent(emp.id)}
                            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            All P
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCalculateMonthlySalary(emp.id)}
                            className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold cursor-pointer"
                          >
                            Salary
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showSalarySummary && employees.length > 0 && (
        <div ref={salarySectionRef} className="pt-2">
          <MonthEndSalarySummary
            yearMonth={yearMonth}
            shopName={shopSettings.shopName}
            daysInMonth={daysInMonth}
            payrolls={payrolls}
            paymentsForMonth={paymentsForMonth}
            selectedEmployeeId={salaryEmployeeId}
            onSelectEmployeeId={setSalaryEmployeeId}
            onSaveAdjustment={onSaveAdjustment}
            onFinalizeSalaries={onFinalizeSalaries}
            onReopenSalary={onReopenSalary}
            onCalculateClick={() => handleCalculateMonthlySalary()}
            onOpenPayModal={onOpenPayModal}
          />
        </div>
      )}

      {/* Edit Check-In / Check-Out & Manual Status Override Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Edit Attendance · {editModal.employee.name}
                </h2>
                <p className="text-xs text-slate-500 font-mono-nums">
                  {editModal.employee.empCode} · {formatDayDate(yearMonth, editModal.day)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedTimes} className="p-5 space-y-5">
              {editModalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {editModalError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Check-In Time
                  </label>
                  <input
                    type="time"
                    value={editCheckIn}
                    onChange={(e) => {
                      setEditCheckIn(e.target.value);
                      setEditModalError(null);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Check-Out Time
                  </label>
                  <input
                    type="time"
                    value={editCheckOut}
                    onChange={(e) => {
                      setEditCheckOut(e.target.value);
                      setEditModalError(null);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1 font-mono-nums">
                <p>
                  Auto Status:{' '}
                  <strong>
                    {editCheckIn
                      ? evaluateArrivalStatus(
                          editCheckIn,
                          shopSettings.officeStartTime,
                          shopSettings.graceMinutes
                        ) === 'P'
                        ? 'Present (P)'
                        : `Late (T · ${calculateLateMinutes(
                            editCheckIn,
                            shopSettings.officeStartTime,
                            shopSettings.graceMinutes
                          )}m)`
                      : 'Unchanged'}
                  </strong>
                </p>
                <p>
                  Calculated Working Hours:{' '}
                  <strong>
                    {formatWorkingHours(calculateWorkingMinutes(editCheckIn, editCheckOut))}
                  </strong>
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditCheckIn('');
                    setEditCheckOut('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Clear Times
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Save Check-In / Out
                </button>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700">Manual Status Override</p>
                <div className="grid grid-cols-5 gap-2">
                  {(['P', 'A', 'L', 'T'] as AttendanceStatus[]).map((st) => {
                    const currentSt =
                      attendanceByEmployeeId[editModal.employee.id]?.days?.[String(editModal.day)];
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          await handleSetDayStatus(
                            editModal.employee.id,
                            editModal.day,
                            st,
                            st === 'A' || st === 'L'
                          );
                          setEditModal(null);
                        }}
                        className={`min-h-[44px] rounded-lg border text-sm font-bold cursor-pointer ${
                          currentSt === st
                            ? getStatusClasses(st)
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSetDayStatus(editModal.employee.id, editModal.day, undefined, true);
                      setEditModal(null);
                    }}
                    className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Office Timing Modal */}
      {showTimingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Office Timing Settings</h2>
              <button
                type="button"
                onClick={() => setShowTimingModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTimingSettings} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Office Start Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={startTimeInput}
                    onChange={(e) => setStartTimeInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Office Closing Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={endTimeInput}
                    onChange={(e) => setEndTimeInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Grace Period (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.maxGraceMinutes}
                    value={graceInput}
                    onChange={(e) =>
                      setGraceInput(
                        Math.min(
                          BLUEPRINT_LIMITS.maxGraceMinutes,
                          Math.max(0, Math.round(Number(e.target.value) || 0))
                        )
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Min. Working Hours
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.maxWorkingHours}
                    step={0.5}
                    value={minHoursInput}
                    onChange={(e) =>
                      setMinHoursInput(
                        Math.min(
                          BLUEPRINT_LIMITS.maxWorkingHours,
                          Math.max(0, Math.round((Number(e.target.value) || 0) * 10) / 10)
                        )
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                Check-ins after{' '}
                <strong className="font-mono-nums">
                  {formatTime12Hour(getGraceCutoffTime(startTimeInput, graceInput))}
                </strong>{' '}
                will automatically be marked <strong>Late (T)</strong>. Saving will also
                re-evaluate existing check-in times for {monthLabel}.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTimingModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTiming}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingTiming ? 'Saving...' : 'Save Timing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
