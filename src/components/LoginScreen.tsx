import { ShieldCheck, CalendarCheck2, Calculator, FileSpreadsheet } from 'lucide-react';

interface LoginScreenProps {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
}

export function LoginScreen({ onSignIn, signingIn, error }: LoginScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <div className="bg-emerald-800 text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5 text-emerald-100 text-sm font-medium">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
              <span>Admin Workspace Access</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Employee Salary Manager
            </h1>
            <p className="text-emerald-100 text-sm leading-relaxed">
              Manage up to 100 employees, mark daily attendance across 31 days, calculate allowances
              and PKR salaries automatically, and export printable reports.
            </p>
          </div>

          <div className="space-y-4 text-sm text-emerald-50">
            <div className="flex items-start gap-3">
              <CalendarCheck2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">31-Day Attendance Matrix</p>
                <p className="text-emerald-200 text-xs">
                  Track Present, Absent, Leave, and Late marks per employee.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calculator className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Automated Allowance Rules</p>
                <p className="text-emerald-200 text-xs">
                  3 Late = 1 Leave · 3+ combined leaves deduct Rs. 1,000 allowance.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Excel, PDF & Print Reports</p>
                <p className="text-emerald-200 text-xs">
                  Full payment history, salary advances, and remaining balances in PKR.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-8 sm:p-10 flex flex-col justify-center gap-6">
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-900">Sign in to your shop</h2>
            <p className="text-sm text-slate-600">
              Sign in with your verified Google account to keep all employee, attendance, and salary
              records securely synced in Firebase Firestore.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            Your data stays private to your account and persists automatically across browsers,
            phones, and page refreshes.
          </p>
        </div>
      </div>
    </div>
  );
}
