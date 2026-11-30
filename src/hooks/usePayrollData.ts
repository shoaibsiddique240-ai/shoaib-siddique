import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  calculateEmployeePayroll,
  calculateMonthlyTotals,
  evaluateArrivalStatus,
  getDaysInMonth,
  sanitizeArrivalTimesMap,
  sanitizeDaysMap,
  sanitizeIdSegment,
} from '../lib/payroll';
import {
  AttendanceRecord,
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  ComputedEmployeePayroll,
  DEFAULT_BASIC_SALARY,
  DEFAULT_GRACE_MINUTES,
  DEFAULT_MIN_WORKING_HOURS,
  DEFAULT_MONTHLY_ALLOWANCE,
  DEFAULT_OFFICE_END_TIME,
  DEFAULT_OFFICE_START_TIME,
  Employee,
  EmployeeAdvance,
  FinalizedSalary,
  MAX_EMPLOYEES,
  MonthlySummaryTotals,
  PaymentMethod,
  PaymentType,
  SalaryAdjustment,
  SalaryPayment,
  ShopSettings,
} from '../types/payroll';

export interface EmployeeFormInput {
  empCode: string;
  name: string;
  phone: string;
  role: string;
  joiningDate: string;
  basicSalary: number;
  monthlyAllowance: number;
  active: boolean;
}

export interface PaymentFormInput {
  employeeId: string;
  yearMonth: string;
  amount: number;
  paymentDate: string;
  type: PaymentType;
  method: PaymentMethod;
  note: string;
}

export interface AdvanceFormInput {
  employeeId: string;
  amount: number;
  advanceDate: string;
  note: string;
}

export function usePayrollData(yearMonth: string) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [salaryAdjustments, setSalaryAdjustments] = useState<SalaryAdjustment[]>([]);
  const [advances, setAdvances] = useState<EmployeeAdvance[]>([]);
  const [finalizedSalaries, setFinalizedSalaries] = useState<FinalizedSalary[]>([]);
  const [payments, setPayments] = useState<SalaryPayment[]>([]);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setEmployees([]);
        setAttendanceRecords([]);
        setSalaryAdjustments([]);
        setAdvances([]);
        setFinalizedSalaries([]);
        setPayments([]);
        setShopSettings(null);
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    setLoadingData(true);
    const uid = user.uid;

    const settingsPath = `users/${uid}/settings`;
    const employeesPath = `users/${uid}/employees`;
    const attendancePath = `users/${uid}/attendance`;
    const adjustmentsPath = `users/${uid}/salaryAdjustments`;
    const advancesPath = `users/${uid}/advances`;
    const finalizedPath = `users/${uid}/finalizedSalaries`;
    const paymentsPath = `users/${uid}/payments`;

    let initialLoadsDone = 0;
    const markLoaded = () => {
      initialLoadsDone += 1;
      if (initialLoadsDone >= 7) {
        setLoadingData(false);
      }
    };

    const unsubSettings = onSnapshot(
      query(collection(db, settingsPath), where('ownerId', '==', uid)),
      (snap) => {
        const docSnap = snap.docs.find((d) => d.id === 'shop') ?? snap.docs[0];
        if (docSnap) {
          setShopSettings({ id: docSnap.id, ...(docSnap.data() as Omit<ShopSettings, 'id'>) });
        } else {
          setShopSettings(null);
        }
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, settingsPath)
    );

    const unsubEmployees = onSnapshot(
      query(collection(db, employeesPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Employee, 'id'>),
          }))
          .sort((a, b) => a.empCode.localeCompare(b.empCode));
        setEmployees(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, employeesPath)
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, attendancePath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AttendanceRecord, 'id'>),
          }))
          .filter((r) => r.yearMonth === yearMonth);
        setAttendanceRecords(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, attendancePath)
    );

    const unsubAdjustments = onSnapshot(
      query(collection(db, adjustmentsPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SalaryAdjustment, 'id'>),
          }))
          .filter((r) => r.yearMonth === yearMonth);
        setSalaryAdjustments(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, adjustmentsPath)
    );

    const unsubAdvances = onSnapshot(
      query(collection(db, advancesPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EmployeeAdvance, 'id'>),
          }))
          .sort((a, b) => b.advanceDate.localeCompare(a.advanceDate));
        setAdvances(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, advancesPath)
    );

    const unsubFinalized = onSnapshot(
      query(collection(db, finalizedPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FinalizedSalary, 'id'>),
        }));
        setFinalizedSalaries(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, finalizedPath)
    );

    const unsubPayments = onSnapshot(
      query(collection(db, paymentsPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SalaryPayment, 'id'>),
          }))
          .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
        setPayments(list);
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, paymentsPath)
    );

    return () => {
      unsubSettings();
      unsubEmployees();
      unsubAttendance();
      unsubAdjustments();
      unsubAdvances();
      unsubFinalized();
      unsubPayments();
    };
  }, [authReady, user, yearMonth]);

  const [yearNum, monthNum] = useMemo(() => {
    const parts = yearMonth.split('-').map(Number);
    return [parts[0] || new Date().getFullYear(), parts[1] || new Date().getMonth() + 1];
  }, [yearMonth]);

  const daysInMonth = useMemo(() => getDaysInMonth(yearNum, monthNum), [yearNum, monthNum]);

  const attendanceByEmployeeId = useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    for (const rec of attendanceRecords) {
      map[rec.employeeId] = rec;
    }
    return map;
  }, [attendanceRecords]);

  const adjustmentByEmployeeId = useMemo(() => {
    const map: Record<string, SalaryAdjustment> = {};
    for (const adj of salaryAdjustments) {
      map[adj.employeeId] = adj;
    }
    return map;
  }, [salaryAdjustments]);

  const advancesForMonth = useMemo(
    () => advances.filter((a) => a.yearMonth === yearMonth),
    [advances, yearMonth]
  );

  const finalizedForMonthByEmployeeId = useMemo(() => {
    const map: Record<string, FinalizedSalary> = {};
    for (const f of finalizedSalaries) {
      if (f.yearMonth === yearMonth) {
        map[f.employeeId] = f;
      }
    }
    return map;
  }, [finalizedSalaries, yearMonth]);

  const paymentsForMonth = useMemo(
    () => payments.filter((p) => p.yearMonth === yearMonth),
    [payments, yearMonth]
  );

  const effectiveSettings: ShopSettings = useMemo(
    () => ({
      id: shopSettings?.id ?? 'shop',
      ownerId: shopSettings?.ownerId ?? user?.uid ?? '',
      shopName: shopSettings?.shopName ?? 'My Business Store',
      ownerName: shopSettings?.ownerName ?? user?.displayName ?? '',
      defaultBasicSalary: shopSettings?.defaultBasicSalary ?? DEFAULT_BASIC_SALARY,
      defaultAllowance: shopSettings?.defaultAllowance ?? DEFAULT_MONTHLY_ALLOWANCE,
      officeStartTime:
        shopSettings?.officeStartTime && BLUEPRINT_LIMITS.timePattern.test(shopSettings.officeStartTime)
          ? shopSettings.officeStartTime
          : DEFAULT_OFFICE_START_TIME,
      officeEndTime:
        shopSettings?.officeEndTime && BLUEPRINT_LIMITS.timePattern.test(shopSettings.officeEndTime)
          ? shopSettings.officeEndTime
          : DEFAULT_OFFICE_END_TIME,
      graceMinutes:
        typeof shopSettings?.graceMinutes === 'number' && Number.isFinite(shopSettings.graceMinutes)
          ? shopSettings.graceMinutes
          : DEFAULT_GRACE_MINUTES,
      minWorkingHours:
        typeof shopSettings?.minWorkingHours === 'number' && Number.isFinite(shopSettings.minWorkingHours)
          ? shopSettings.minWorkingHours
          : DEFAULT_MIN_WORKING_HOURS,
      updatedAt: shopSettings?.updatedAt,
    }),
    [shopSettings, user]
  );

  const payrolls: ComputedEmployeePayroll[] = useMemo(() => {
    return employees.map((emp) => {
      const empPayments = paymentsForMonth.filter((p) => p.employeeId === emp.id);
      const empMonthAdvances = advancesForMonth.filter((a) => a.employeeId === emp.id);
      const empAllAdvances = advances.filter((a) => a.employeeId === emp.id);
      const empAllFinalized = finalizedSalaries.filter((f) => f.employeeId === emp.id);
      return calculateEmployeePayroll(
        emp,
        attendanceByEmployeeId[emp.id],
        adjustmentByEmployeeId[emp.id],
        empPayments,
        daysInMonth,
        empMonthAdvances,
        empAllAdvances,
        empAllFinalized,
        finalizedForMonthByEmployeeId[emp.id],
        effectiveSettings.officeStartTime,
        effectiveSettings.graceMinutes
      );
    });
  }, [
    employees,
    paymentsForMonth,
    advancesForMonth,
    advances,
    finalizedSalaries,
    attendanceByEmployeeId,
    adjustmentByEmployeeId,
    daysInMonth,
    finalizedForMonthByEmployeeId,
    effectiveSettings.officeStartTime,
    effectiveSettings.graceMinutes,
  ]);

  const summaryTotals: MonthlySummaryTotals = useMemo(
    () => calculateMonthlyTotals(payrolls),
    [payrolls]
  );

  const saveShopSettings = useCallback(
    async (input: {
      shopName: string;
      ownerName: string;
      defaultBasicSalary: number;
      defaultAllowance: number;
      officeStartTime: string;
      officeEndTime: string;
      graceMinutes: number;
      minWorkingHours: number;
    }) => {
      if (!user) return;
      const path = `users/${user.uid}/settings/shop`;
      const safeStart = BLUEPRINT_LIMITS.timePattern.test(input.officeStartTime)
        ? input.officeStartTime
        : DEFAULT_OFFICE_START_TIME;
      const safeEnd = BLUEPRINT_LIMITS.timePattern.test(input.officeEndTime)
        ? input.officeEndTime
        : DEFAULT_OFFICE_END_TIME;
      const safeGrace = Math.min(
        BLUEPRINT_LIMITS.maxGraceMinutes,
        Math.max(0, Math.round(Number(input.graceMinutes) || 0))
      );
      const safeMinHours = Math.min(
        BLUEPRINT_LIMITS.maxWorkingHours,
        Math.max(0, Math.round((Number(input.minWorkingHours) || 0) * 10) / 10)
      );

      const payload = {
        shopName: input.shopName.trim().slice(0, BLUEPRINT_LIMITS.shopNameMaxLength) || 'My Shop',
        ownerName: input.ownerName.trim().slice(0, BLUEPRINT_LIMITS.ownerNameMaxLength),
        defaultBasicSalary: Math.min(
          BLUEPRINT_LIMITS.maxSalary,
          Math.max(0, Math.round(Number(input.defaultBasicSalary) || 0))
        ),
        defaultAllowance: Math.min(
          BLUEPRINT_LIMITS.maxAllowance,
          Math.max(0, Math.round(Number(input.defaultAllowance) || 0))
        ),
        officeStartTime: safeStart,
        officeEndTime: safeEnd,
        graceMinutes: safeGrace,
        minWorkingHours: safeMinHours,
        updatedAt: serverTimestamp(),
      };

      try {
        if (shopSettings) {
          await updateDoc(doc(db, path), {
            ownerId: user.uid,
            ...payload,
          });
        } else {
          await setDoc(doc(db, path), {
            ownerId: user.uid,
            ...payload,
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          shopSettings ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, shopSettings]
  );

  const addEmployee = useCallback(
    async (input: EmployeeFormInput) => {
      if (!user) return;
      if (employees.length >= MAX_EMPLOYEES) {
        throw new Error(`Maximum limit of ${MAX_EMPLOYEES} employees reached.`);
      }
      const empId = `emp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `users/${user.uid}/employees/${empId}`;
      const cleanCode = sanitizeIdSegment(input.empCode).slice(0, BLUEPRINT_LIMITS.empCodeMaxLength);
      if (!cleanCode) {
        throw new Error('Employee ID must contain alphanumeric characters, hyphens, or underscores.');
      }

      const payload = {
        ownerId: user.uid,
        empCode: cleanCode,
        name: input.name.trim().slice(0, BLUEPRINT_LIMITS.nameMaxLength),
        phone: input.phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMaxLength),
        role: input.role.trim().slice(0, BLUEPRINT_LIMITS.roleMaxLength),
        joiningDate: input.joiningDate,
        basicSalary: Math.min(
          BLUEPRINT_LIMITS.maxSalary,
          Math.max(0, Math.round(Number(input.basicSalary) || 0))
        ),
        monthlyAllowance: Math.min(
          BLUEPRINT_LIMITS.maxAllowance,
          Math.max(0, Math.round(Number(input.monthlyAllowance) || 0))
        ),
        active: Boolean(input.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, path), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user, employees.length]
  );

  const updateEmployee = useCallback(
    async (employeeId: string, input: EmployeeFormInput) => {
      if (!user) return;
      const path = `users/${user.uid}/employees/${employeeId}`;
      const cleanCode = sanitizeIdSegment(input.empCode).slice(0, BLUEPRINT_LIMITS.empCodeMaxLength);
      if (!cleanCode) {
        throw new Error('Employee ID must contain alphanumeric characters, hyphens, or underscores.');
      }

      const payload = {
        empCode: cleanCode,
        name: input.name.trim().slice(0, BLUEPRINT_LIMITS.nameMaxLength),
        phone: input.phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMaxLength),
        role: input.role.trim().slice(0, BLUEPRINT_LIMITS.roleMaxLength),
        joiningDate: input.joiningDate,
        basicSalary: Math.min(
          BLUEPRINT_LIMITS.maxSalary,
          Math.max(0, Math.round(Number(input.basicSalary) || 0))
        ),
        monthlyAllowance: Math.min(
          BLUEPRINT_LIMITS.maxAllowance,
          Math.max(0, Math.round(Number(input.monthlyAllowance) || 0))
        ),
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      };

      try {
        await updateDoc(doc(db, path), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteEmployee = useCallback(
    async (employeeId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/employees/${employeeId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveAttendanceForEmployee = useCallback(
    async (
      employeeId: string,
      days: Record<string, AttendanceStatus | undefined>,
      arrivalTimes?: Record<string, string | undefined>,
      checkOutTimes?: Record<string, string | undefined>
    ) => {
      if (!user) return;
      const docId = sanitizeIdSegment(`${yearMonth}_${employeeId}`);
      const path = `users/${user.uid}/attendance/${docId}`;
      const existingRec = attendanceByEmployeeId[employeeId];
      const cleanDays = sanitizeDaysMap(days, daysInMonth);
      const cleanArrivals = sanitizeArrivalTimesMap(
        arrivalTimes !== undefined ? arrivalTimes : existingRec?.arrivalTimes ?? {},
        daysInMonth
      );
      const cleanCheckOuts = sanitizeArrivalTimesMap(
        checkOutTimes !== undefined ? checkOutTimes : existingRec?.checkOutTimes ?? {},
        daysInMonth
      );
      const existsAlready = Boolean(existingRec);

      try {
        if (existsAlready) {
          await updateDoc(doc(db, path), {
            days: cleanDays,
            arrivalTimes: cleanArrivals,
            checkOutTimes: cleanCheckOuts,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, path), {
            ownerId: user.uid,
            employeeId,
            yearMonth,
            days: cleanDays,
            arrivalTimes: cleanArrivals,
            checkOutTimes: cleanCheckOuts,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          existsAlready ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, yearMonth, daysInMonth, attendanceByEmployeeId]
  );

  const bulkSaveAttendanceForDay = useCallback(
    async (day: number, status: AttendanceStatus, targetEmployeeIds: string[]) => {
      if (!user || day < 1 || day > daysInMonth || targetEmployeeIds.length === 0) return;
      const batch = writeBatch(db);
      const dayKey = String(day);

      for (const empId of targetEmployeeIds) {
        const docId = sanitizeIdSegment(`${yearMonth}_${empId}`);
        const ref = doc(db, `users/${user.uid}/attendance/${docId}`);
        const existingRec = attendanceByEmployeeId[empId];
        const nextDays = sanitizeDaysMap(
          { ...(existingRec?.days ?? {}), [dayKey]: status },
          daysInMonth
        );

        if (existingRec) {
          batch.update(ref, {
            days: nextDays,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ownerId: user.uid,
            employeeId: empId,
            yearMonth,
            days: nextDays,
            arrivalTimes: {},
            checkOutTimes: {},
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `users/${user.uid}/attendance`
        );
      }
    },
    [user, yearMonth, daysInMonth, attendanceByEmployeeId]
  );

  const reevaluateArrivalsForMonth = useCallback(
    async (officeStartTime: string, graceMinutes: number) => {
      if (!user) return 0;
      const batch = writeBatch(db);
      let updatedCount = 0;

      for (const rec of attendanceRecords) {
        const arrivals = rec.arrivalTimes ?? {};
        const nextDays: Record<string, AttendanceStatus | undefined> = { ...(rec.days ?? {}) };
        let changed = false;

        for (const [dayKey, timeStr] of Object.entries(arrivals)) {
          if (!timeStr) continue;
          const currentStatus = nextDays[dayKey];
          if (currentStatus === 'A' || currentStatus === 'L') continue;
          const evaluated = evaluateArrivalStatus(timeStr, officeStartTime, graceMinutes);
          if (currentStatus !== evaluated) {
            nextDays[dayKey] = evaluated;
            changed = true;
          }
        }

        if (changed) {
          const ref = doc(db, `users/${user.uid}/attendance/${rec.id}`);
          batch.update(ref, {
            days: sanitizeDaysMap(nextDays, daysInMonth),
            updatedAt: serverTimestamp(),
          });
          updatedCount += 1;
        }
      }

      if (updatedCount > 0) {
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.WRITE,
            `users/${user.uid}/attendance`
          );
        }
      }
      return updatedCount;
    },
    [user, attendanceRecords, daysInMonth]
  );

  const saveSalaryAdjustment = useCallback(
    async (
      employeeId: string,
      otherDeductions: number,
      deductionNote: string,
      useCustomAdvanceDeduction?: boolean,
      customAdvanceDeduction?: number
    ) => {
      if (!user) return;
      const docId = sanitizeIdSegment(`${yearMonth}_${employeeId}`);
      const path = `users/${user.uid}/salaryAdjustments/${docId}`;
      const existingAdj = adjustmentByEmployeeId[employeeId];
      const cleanOther = Math.min(
        BLUEPRINT_LIMITS.maxSalary,
        Math.max(0, Math.round(Number(otherDeductions) || 0))
      );
      const cleanNote = deductionNote.trim().slice(0, BLUEPRINT_LIMITS.noteMaxLength);
      const finalUseCustomAdv =
        useCustomAdvanceDeduction !== undefined
          ? useCustomAdvanceDeduction
          : Boolean(existingAdj?.useCustomAdvanceDeduction);
      const finalCustomAdv = Math.min(
        BLUEPRINT_LIMITS.maxSalary,
        Math.max(
          0,
          Math.round(
            Number(
              customAdvanceDeduction !== undefined
                ? customAdvanceDeduction
                : existingAdj?.customAdvanceDeduction ?? 0
            ) || 0
          )
        )
      );

      try {
        if (existingAdj) {
          await updateDoc(doc(db, path), {
            otherDeductions: cleanOther,
            deductionNote: cleanNote,
            useCustomAdvanceDeduction: finalUseCustomAdv,
            customAdvanceDeduction: finalCustomAdv,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, path), {
            ownerId: user.uid,
            employeeId,
            yearMonth,
            otherDeductions: cleanOther,
            deductionNote: cleanNote,
            useCustomAdvanceDeduction: finalUseCustomAdv,
            customAdvanceDeduction: finalCustomAdv,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          existingAdj ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, yearMonth, adjustmentByEmployeeId]
  );

  const addAdvance = useCallback(
    async (input: AdvanceFormInput) => {
      if (!user) return;
      const amount = Math.round(Number(input.amount) || 0);
      if (amount <= 0) {
        throw new Error('Advance amount must be greater than Rs. 0.');
      }
      if (!BLUEPRINT_LIMITS.datePattern.test(input.advanceDate)) {
        throw new Error('Please choose a valid advance date.');
      }

      const advanceId = `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `users/${user.uid}/advances/${advanceId}`;
      const derivedYearMonth = input.advanceDate.slice(0, 7);

      const payload = {
        ownerId: user.uid,
        employeeId: input.employeeId,
        yearMonth: derivedYearMonth,
        amount: Math.min(BLUEPRINT_LIMITS.maxSalary, amount),
        advanceDate: input.advanceDate,
        note: input.note.trim().slice(0, BLUEPRINT_LIMITS.noteMaxLength),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, path), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateAdvance = useCallback(
    async (advanceId: string, input: AdvanceFormInput) => {
      if (!user) return;
      const amount = Math.round(Number(input.amount) || 0);
      if (amount <= 0) {
        throw new Error('Advance amount must be greater than Rs. 0.');
      }
      if (!BLUEPRINT_LIMITS.datePattern.test(input.advanceDate)) {
        throw new Error('Please choose a valid advance date.');
      }

      const path = `users/${user.uid}/advances/${advanceId}`;
      const derivedYearMonth = input.advanceDate.slice(0, 7);

      try {
        await updateDoc(doc(db, path), {
          employeeId: input.employeeId,
          yearMonth: derivedYearMonth,
          amount: Math.min(BLUEPRINT_LIMITS.maxSalary, amount),
          advanceDate: input.advanceDate,
          note: input.note.trim().slice(0, BLUEPRINT_LIMITS.noteMaxLength),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteAdvance = useCallback(
    async (advanceId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/advances/${advanceId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const finalizeSalaries = useCallback(
    async (targetPayrolls: ComputedEmployeePayroll[]) => {
      if (!user) return;
      const toFinalize = targetPayrolls.filter((p) => !p.isFinalized);
      if (toFinalize.length === 0) return;

      const batch = writeBatch(db);
      for (const row of toFinalize) {
        const docId = sanitizeIdSegment(`${yearMonth}_${row.employee.id}`);
        const ref = doc(db, `users/${user.uid}/finalizedSalaries/${docId}`);
        batch.set(ref, {
          ownerId: user.uid,
          employeeId: row.employee.id,
          employeeName: row.employee.name.slice(0, BLUEPRINT_LIMITS.nameMaxLength),
          empCode: row.employee.empCode.slice(0, BLUEPRINT_LIMITS.empCodeMaxLength),
          yearMonth,
          basicSalary: row.basicSalary,
          dailyRate: row.dailyRate,
          monthlyAllowance: row.monthlyAllowance,
          presentDays: row.presentCount,
          absentDays: row.absentCount,
          actualLeaves: row.leaveCount,
          lateMarks: row.lateCount,
          lateConvertedLeaves: row.lateConvertedLeaves,
          totalLeaves: row.totalCombinedLeaves,
          absentDeduction: row.absentDeduction,
          allowanceDeduction: row.allowanceDeductionAmount,
          earnedAllowance: row.earnedAllowance,
          advanceDeduction: row.advanceDeduction,
          otherDeductions: row.otherDeductions,
          deductionNote: row.deductionNote.slice(0, BLUEPRINT_LIMITS.noteMaxLength),
          netSalaryPayable: row.netSalary,
          finalizedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `users/${user.uid}/finalizedSalaries`
        );
      }
    },
    [user, yearMonth]
  );

  const reopenFinalizedSalary = useCallback(
    async (employeeId: string) => {
      if (!user) return;
      const docId = sanitizeIdSegment(`${yearMonth}_${employeeId}`);
      const path = `users/${user.uid}/finalizedSalaries/${docId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, yearMonth]
  );

  const addPayment = useCallback(
    async (input: PaymentFormInput) => {
      if (!user) return;
      const amount = Math.round(Number(input.amount) || 0);
      if (amount <= 0) {
        throw new Error('Payment amount must be greater than Rs. 0.');
      }

      const paymentId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `users/${user.uid}/payments/${paymentId}`;

      const payload = {
        ownerId: user.uid,
        employeeId: input.employeeId,
        yearMonth: input.yearMonth,
        amount: Math.min(BLUEPRINT_LIMITS.maxSalary, amount),
        paymentDate: input.paymentDate,
        type: input.type,
        method: input.method,
        note: input.note.trim().slice(0, BLUEPRINT_LIMITS.noteMaxLength),
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, path), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deletePayment = useCallback(
    async (paymentId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/payments/${paymentId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  return {
    user,
    authReady,
    authError,
    signingIn,
    signInWithGoogle,
    signOut,
    loadingData,
    employees,
    attendanceByEmployeeId,
    adjustmentByEmployeeId,
    advances,
    advancesForMonth,
    finalizedSalaries,
    finalizedForMonthByEmployeeId,
    payments,
    paymentsForMonth,
    payrolls,
    summaryTotals,
    daysInMonth,
    shopSettings: effectiveSettings,
    saveShopSettings,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    saveAttendanceForEmployee,
    bulkSaveAttendanceForDay,
    reevaluateArrivalsForMonth,
    saveSalaryAdjustment,
    addAdvance,
    updateAdvance,
    deleteAdvance,
    finalizeSalaries,
    reopenFinalizedSalary,
    addPayment,
    deletePayment,
  };
}
