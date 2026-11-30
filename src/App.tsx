import { useMemo, useState } from 'react';
import { Menu } from 'lucide-react';
import { AdvancesView } from './components/AdvancesView';
import { AttendanceView } from './components/AttendanceView';
import { DashboardView } from './components/DashboardView';
import { EmployeesView } from './components/EmployeesView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { SalaryView } from './components/SalaryView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { usePayrollData } from './hooks/usePayrollData';
import { MONTH_NAMES, formatYearMonth, getCurrentYearMonth } from './lib/payroll';
import { NavSection } from './types/payroll';

function MainApp() {
  const initial = useMemo(() => getCurrentYearMonth(), []);
  const [selectedYear, setSelectedYear] = useState<number>(initial.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(initial.month);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [preselectedPayEmployeeId, setPreselectedPayEmployeeId] = useState<string | null>(null);

  const yearMonth = useMemo(
    () => formatYearMonth(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const {
    user,
    authReady,
    authError,
    signingIn,
    signInWithGoogle,
    signOut,
    loadingData,
    employees,
    attendanceByEmployeeId,
    advances,
    payments,
    paymentsForMonth,
    payrolls,
    summaryTotals,
    daysInMonth,
    shopSettings,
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
  } = usePayrollData(yearMonth);

  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    return [base - 2, base - 1, base, base + 1, base + 2];
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-600">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onSignIn={signInWithGoogle}
        signingIn={signingIn}
        error={authError}
      />
    );
  }

  const handleOpenPayModal = (employeeId: string) => {
    setPreselectedPayEmployeeId(employeeId);
    setActiveSection('payments');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        shopName={shopSettings.shopName}
        userEmail={user.email ?? user.uid}
        employeeCount={employees.length}
        onSignOut={signOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 min-h-[42px] min-w-[42px] flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {shopSettings.shopName}
              </p>
              <p className="text-xs text-slate-500 hidden sm:block">
                Employee Salary Manager · PKR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Select month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-2.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-2.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-800 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              yearMonth={yearMonth}
              daysInMonth={daysInMonth}
              totals={summaryTotals}
              payrolls={payrolls}
              attendanceByEmployeeId={attendanceByEmployeeId}
              loading={loadingData}
              onNavigate={setActiveSection}
              onQuickPay={handleOpenPayModal}
            />
          )}

          {activeSection === 'employees' && (
            <EmployeesView
              employees={employees}
              settings={shopSettings}
              loading={loadingData}
              onAddEmployee={addEmployee}
              onUpdateEmployee={updateEmployee}
              onDeleteEmployee={deleteEmployee}
            />
          )}

          {activeSection === 'attendance' && (
            <AttendanceView
              yearMonth={yearMonth}
              shopSettings={shopSettings}
              daysInMonth={daysInMonth}
              employees={employees}
              attendanceByEmployeeId={attendanceByEmployeeId}
              payrolls={payrolls}
              paymentsForMonth={paymentsForMonth}
              onSaveEmployeeAttendance={saveAttendanceForEmployee}
              onBulkMarkDay={bulkSaveAttendanceForDay}
              onSaveSettings={saveShopSettings}
              onReevaluateMonthArrivals={reevaluateArrivalsForMonth}
              onSaveAdjustment={saveSalaryAdjustment}
              onFinalizeSalaries={finalizeSalaries}
              onReopenSalary={reopenFinalizedSalary}
              onOpenPayModal={handleOpenPayModal}
            />
          )}

          {activeSection === 'advances' && (
            <AdvancesView
              yearMonth={yearMonth}
              employees={employees}
              payrolls={payrolls}
              advances={advances}
              onAddAdvance={addAdvance}
              onUpdateAdvance={updateAdvance}
              onDeleteAdvance={deleteAdvance}
            />
          )}

          {activeSection === 'salary' && (
            <SalaryView
              yearMonth={yearMonth}
              shopName={shopSettings.shopName}
              daysInMonth={daysInMonth}
              payrolls={payrolls}
              paymentsForMonth={paymentsForMonth}
              onSaveAdjustment={saveSalaryAdjustment}
              onFinalizeSalaries={finalizeSalaries}
              onReopenSalary={reopenFinalizedSalary}
              onOpenPayModal={handleOpenPayModal}
            />
          )}

          {activeSection === 'payments' && (
            <PaymentsView
              yearMonth={yearMonth}
              employees={employees}
              payrolls={payrolls}
              allPayments={payments}
              paymentsForMonth={paymentsForMonth}
              preselectedEmployeeId={preselectedPayEmployeeId}
              onClearPreselected={() => setPreselectedPayEmployeeId(null)}
              onAddPayment={addPayment}
              onDeletePayment={deletePayment}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView
              yearMonth={yearMonth}
              shopName={shopSettings.shopName}
              daysInMonth={daysInMonth}
              employees={employees}
              payrolls={payrolls}
              paymentsForMonth={paymentsForMonth}
              attendanceByEmployeeId={attendanceByEmployeeId}
              shopSettings={shopSettings}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={shopSettings}
              onSaveSettings={saveShopSettings}
              onReevaluateMonthArrivals={reevaluateArrivalsForMonth}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
