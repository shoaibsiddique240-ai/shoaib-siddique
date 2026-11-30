import { Timestamp } from 'firebase/firestore';

// Blueprint-synchronized constants (must match firebase-blueprint.json & firestore.rules)
export const MAX_EMPLOYEES = 100;
export const DEFAULT_BASIC_SALARY = 18000;
export const DEFAULT_MONTHLY_ALLOWANCE = 1000;
export const DEFAULT_OFFICE_START_TIME = '09:00';
export const DEFAULT_OFFICE_END_TIME = '18:00';
export const DEFAULT_GRACE_MINUTES = 10;
export const DEFAULT_MIN_WORKING_HOURS = 8;

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  empCodeMaxLength: 20,
  empCodePattern: /^[a-zA-Z0-9_-]+$/,
  nameMaxLength: 80,
  phoneMaxLength: 25,
  roleMaxLength: 60,
  shopNameMaxLength: 100,
  ownerNameMaxLength: 100,
  noteMaxLength: 200,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  yearMonthPattern: /^\d{4}-\d{2}$/,
  timePattern: /^([01]\d|2[0-3]):[0-5]\d$/,
  maxGraceMinutes: 180,
  maxWorkingHours: 24,
  maxSalary: 10000000,
  maxAllowance: 1000000,
} as const;

export type AttendanceStatus = 'P' | 'A' | 'L' | 'T';

export type PaymentType = 'salary' | 'advance';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'JazzCash' | 'Easypaisa' | 'Cheque';

export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid';

export type NavSection =
  | 'dashboard'
  | 'employees'
  | 'attendance'
  | 'advances'
  | 'salary'
  | 'payments'
  | 'reports'
  | 'settings';

export interface ShopSettings {
  id: string;
  ownerId: string;
  shopName: string;
  ownerName: string;
  defaultBasicSalary: number;
  defaultAllowance: number;
  officeStartTime: string;
  officeEndTime: string;
  graceMinutes: number;
  minWorkingHours: number;
  updatedAt?: Timestamp;
}

export interface Employee {
  id: string;
  ownerId: string;
  empCode: string;
  name: string;
  phone: string;
  role: string;
  joiningDate: string;
  basicSalary: number;
  monthlyAllowance: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  employeeId: string;
  yearMonth: string;
  days: Record<string, AttendanceStatus>;
  arrivalTimes?: Record<string, string>;
  checkOutTimes?: Record<string, string>;
  updatedAt?: Timestamp;
}

export interface SalaryAdjustment {
  id: string;
  ownerId: string;
  employeeId: string;
  yearMonth: string;
  otherDeductions: number;
  deductionNote: string;
  useCustomAdvanceDeduction?: boolean;
  customAdvanceDeduction?: number;
  updatedAt?: Timestamp;
}

export interface EmployeeAdvance {
  id: string;
  ownerId: string;
  employeeId: string;
  yearMonth: string;
  amount: number;
  advanceDate: string;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FinalizedSalary {
  id: string;
  ownerId: string;
  employeeId: string;
  employeeName: string;
  empCode: string;
  yearMonth: string;
  basicSalary: number;
  dailyRate?: number;
  monthlyAllowance: number;
  presentDays: number;
  absentDays: number;
  actualLeaves: number;
  lateMarks: number;
  lateConvertedLeaves: number;
  totalLeaves: number;
  absentDeduction?: number;
  allowanceDeduction: number;
  earnedAllowance: number;
  advanceDeduction: number;
  otherDeductions: number;
  deductionNote: string;
  netSalaryPayable: number;
  finalizedAt?: Timestamp;
}

export interface SalaryPayment {
  id: string;
  ownerId: string;
  employeeId: string;
  yearMonth: string;
  amount: number;
  paymentDate: string;
  type: PaymentType;
  method: PaymentMethod;
  note: string;
  createdAt?: Timestamp;
}

export interface ComputedEmployeePayroll {
  employee: Employee;
  isFinalized: boolean;
  finalizedRecord?: FinalizedSalary;
  basicSalary: number;
  dailyRate: number;
  monthlyAllowance: number;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  lateCount: number;
  unmarkedCount: number;
  totalLateMinutes: number;
  totalWorkingMinutes: number;
  lateConvertedLeaves: number;
  totalCombinedLeaves: number;
  absentDeduction: number;
  allowanceDeducted: boolean;
  allowanceDeductionAmount: number;
  earnedAllowance: number;
  monthAdvancesTotal: number;
  advanceDeduction: number;
  isCustomAdvanceDeduction: boolean;
  totalAdvancesAllTime: number;
  outstandingAdvanceBalance: number;
  otherDeductions: number;
  deductionNote: string;
  totalDeductions: number;
  netSalary: number;
  salaryPaid: number;
  advancePaid: number;
  totalPaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  payments: SalaryPayment[];
}

export interface MonthlySummaryTotals {
  totalEmployees: number;
  activeEmployees: number;
  finalizedCount: number;
  totalBasicSalary: number;
  totalPotentialAllowance: number;
  totalEarnedAllowance: number;
  totalAbsentDeductions: number;
  totalAllowanceDeductions: number;
  totalAdvanceDeductions: number;
  totalOtherDeductions: number;
  totalDeductions: number;
  totalNetPayable: number;
  totalSalaryPaid: number;
  totalOutstanding: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
}
