# Security Specification — Employee Salary Manager

## 1. Data Invariants
1. **Strict Workspace Ownership**: Every document in `settings`, `employees`, `attendance`, `salaryAdjustments`, and `payments` under `/users/{userId}/` can ONLY be read, listed, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId` (or bootstrapped admin with verified email).
2. **Identity Integrity**: `incoming().ownerId` must always equal `userId` and `request.auth.uid`, and `ownerId` is immutable after creation.
3. **Referential Integrity**: An `AttendanceRecord`, `SalaryAdjustment`, or `SalaryPayment` cannot be created unless the referenced `employeeId` document already exists in `/users/{userId}/employees/{employeeId}`.
4. **Immutable Audit Fields**: `createdAt` on `Employee` and `SalaryPayment` is validated to equal `request.time` on create and cannot be modified on update. `employeeId` and `yearMonth` on `AttendanceRecord`, `SalaryAdjustment`, and `SalaryPayment` are immutable after creation.
5. **Strict Schema & Bounds**: All strings enforce `.size()` bounds and regex formats (`empCode`, `joiningDate`, `yearMonth`, `paymentDate`), numeric salaries/deductions/amounts enforce realistic upper/lower bounds, `days` map keys are restricted to `'1'..'31'` with max 31 entries, and shadow fields are blocked via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Employee Read**: `GET /users/uid1/employees/emp1` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/uid1/employees/emp1` with `auth.uid = 'uid1'`, `email_verified = false`.
3. **Cross-Tenant List Scraping**: `LIST /users/uid1/employees` with `auth.uid = 'uid2'`.
4. **Identity Spoofing on Create**: `CREATE /users/uid1/employees/emp1` with `ownerId: 'uid2'` while `auth.uid = 'uid1'`.
5. **Shadow Field Injection**: `CREATE /users/uid1/employees/emp1` containing an extra `isAdmin: true` ghost field.
6. **ID Poisoning**: `CREATE /users/uid1/employees/bad$id..1500chars` with invalid characters or length > 128.
7. **Orphaned Attendance Record**: `CREATE /users/uid1/attendance/2026-11_missingEmp` where `employees/missingEmp` does not exist.
8. **Negative Salary Poisoning**: `CREATE /users/uid1/employees/emp1` with `basicSalary: -5000`.
9. **Client Timestamp Forgery**: `CREATE /users/uid1/payments/pay1` with backdated `createdAt` (`!= request.time`).
10. **Immutable Field Tampering**: `UPDATE /users/uid1/payments/pay1` changing `createdAt` or `employeeId` or `ownerId`.
11. **Oversized Days Map Attack**: `CREATE /users/uid1/attendance/2026-11_emp1` with invalid key `'32'` or `'99'` in `days`.
12. **Zero/Negative Payment Amount**: `CREATE /users/uid1/payments/pay1` with `amount: 0` or `amount: -100`.
