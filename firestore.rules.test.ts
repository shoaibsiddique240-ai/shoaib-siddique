import assert from 'node:assert/strict';

interface MockAuth {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

const VALID_ID = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_YEAR_MONTH = /^\d{4}-\d{2}$/;
const VALID_STATUSES = new Set(['P', 'A', 'L', 'T']);
const VALID_DAYS = new Set(Array.from({ length: 31 }, (_, i) => String(i + 1)));

function isSignedIn(auth: MockAuth | null): boolean {
  return auth !== null && auth.email_verified === true;
}

function isWorkspaceAuthorized(auth: MockAuth | null, userId: string): boolean {
  return isSignedIn(auth) && (auth!.uid === userId || auth!.email === 'rubabcollection4u@gmail.com');
}

function validateEmployeePayload(
  auth: MockAuth | null,
  userId: string,
  employeeId: string,
  data: Record<string, unknown>,
  serverTime: number
): boolean {
  if (!isWorkspaceAuthorized(auth, userId)) return false;
  if (!VALID_ID.test(employeeId) || employeeId.length > 128) return false;
  const required = [
    'ownerId', 'empCode', 'name', 'phone', 'role',
    'joiningDate', 'basicSalary', 'monthlyAllowance', 'active',
    'createdAt', 'updatedAt',
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => required.includes(k))) return false;
  if (data.ownerId !== userId) return false;
  if (typeof data.empCode !== 'string' || !VALID_ID.test(data.empCode) || data.empCode.length > 20) return false;
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 80) return false;
  if (typeof data.basicSalary !== 'number' || data.basicSalary < 0 || data.basicSalary > 10000000) return false;
  if (typeof data.monthlyAllowance !== 'number' || data.monthlyAllowance < 0 || data.monthlyAllowance > 1000000) return false;
  if (typeof data.joiningDate !== 'string' || !VALID_DATE.test(data.joiningDate)) return false;
  if (data.createdAt !== serverTime || data.updatedAt !== serverTime) return false;
  return true;
}

function validateAttendancePayload(
  auth: MockAuth | null,
  userId: string,
  attendanceId: string,
  data: Record<string, unknown>,
  existingEmployees: Set<string>,
  serverTime: number
): boolean {
  if (!isWorkspaceAuthorized(auth, userId)) return false;
  if (!VALID_ID.test(attendanceId) || attendanceId.length > 128) return false;
  const required = ['ownerId', 'employeeId', 'yearMonth', 'days', 'updatedAt'];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) return false;
  if (data.ownerId !== userId) return false;
  if (typeof data.employeeId !== 'string' || !existingEmployees.has(data.employeeId)) return false;
  if (typeof data.yearMonth !== 'string' || !VALID_YEAR_MONTH.test(data.yearMonth)) return false;
  if (typeof data.days !== 'object' || data.days === null) return false;
  const daysEntries = Object.entries(data.days as Record<string, unknown>);
  if (daysEntries.length > 31) return false;
  for (const [k, v] of daysEntries) {
    if (!VALID_DAYS.has(k)) return false;
    if (typeof v !== 'string' || !VALID_STATUSES.has(v)) return false;
  }
  if (data.updatedAt !== serverTime) return false;
  return true;
}

function validatePaymentPayload(
  auth: MockAuth | null,
  userId: string,
  paymentId: string,
  data: Record<string, unknown>,
  existingEmployees: Set<string>,
  serverTime: number
): boolean {
  if (!isWorkspaceAuthorized(auth, userId)) return false;
  if (!VALID_ID.test(paymentId) || paymentId.length > 128) return false;
  if (typeof data.employeeId !== 'string' || !existingEmployees.has(data.employeeId)) return false;
  if (typeof data.amount !== 'number' || data.amount <= 0 || data.amount > 10000000) return false;
  if (data.createdAt !== serverTime) return false;
  return true;
}

export function runDirtyDozenChecks(): void {
  const now = 1700000000;
  const validAuth: MockAuth = { uid: 'uid1', email: 'owner@shop.pk', email_verified: true };
  const existingEmps = new Set(['emp1']);
  const baseEmployee = {
    ownerId: 'uid1',
    empCode: 'EMP-001',
    name: 'Bilal Ahmed',
    phone: '03001234567',
    role: 'Salesman',
    joiningDate: '2026-01-01',
    basicSalary: 18000,
    monthlyAllowance: 1000,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  // 1. Unauthenticated read/write denied
  assert.equal(isWorkspaceAuthorized(null, 'uid1'), false);
  // 2. Unverified email denied
  assert.equal(validateEmployeePayload({ uid: 'uid1', email_verified: false }, 'uid1', 'emp1', baseEmployee, now), false);
  // 3. Cross-tenant access denied
  assert.equal(isWorkspaceAuthorized({ uid: 'uid2', email: 'other@shop.pk', email_verified: true }, 'uid1'), false);
  // 4. Identity spoofing denied
  assert.equal(validateEmployeePayload(validAuth, 'uid1', 'emp1', { ...baseEmployee, ownerId: 'uid2' }, now), false);
  // 5. Shadow field injection denied
  assert.equal(validateEmployeePayload(validAuth, 'uid1', 'emp1', { ...baseEmployee, isAdmin: true }, now), false);
  // 6. ID poisoning denied
  assert.equal(validateEmployeePayload(validAuth, 'uid1', 'bad$id', baseEmployee, now), false);
  // 7. Orphaned attendance denied
  assert.equal(
    validateAttendancePayload(validAuth, 'uid1', '2026-11_missing', {
      ownerId: 'uid1', employeeId: 'missing', yearMonth: '2026-11', days: { '1': 'P' }, updatedAt: now,
    }, existingEmps, now),
    false
  );
  // 8. Negative salary denied
  assert.equal(validateEmployeePayload(validAuth, 'uid1', 'emp1', { ...baseEmployee, basicSalary: -5000 }, now), false);
  // 9. Backdated timestamp denied
  assert.equal(
    validatePaymentPayload(validAuth, 'uid1', 'pay1', {
      ownerId: 'uid1', employeeId: 'emp1', yearMonth: '2026-11', amount: 5000,
      paymentDate: '2026-11-15', type: 'salary', method: 'Cash', note: '', createdAt: now - 1000,
    }, existingEmps, now),
    false
  );
  // 10. Invalid day key ('32') denied
  assert.equal(
    validateAttendancePayload(validAuth, 'uid1', '2026-11_emp1', {
      ownerId: 'uid1', employeeId: 'emp1', yearMonth: '2026-11', days: { '32': 'P' }, updatedAt: now,
    }, existingEmps, now),
    false
  );
  // 11. Zero payment amount denied
  assert.equal(
    validatePaymentPayload(validAuth, 'uid1', 'pay1', {
      ownerId: 'uid1', employeeId: 'emp1', yearMonth: '2026-11', amount: 0,
      paymentDate: '2026-11-15', type: 'salary', method: 'Cash', note: '', createdAt: now,
    }, existingEmps, now),
    false
  );
  // 12. Valid payload passes
  assert.equal(validateEmployeePayload(validAuth, 'uid1', 'emp1', baseEmployee, now), true);
}
