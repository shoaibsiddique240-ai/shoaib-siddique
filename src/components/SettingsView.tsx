import React, { useEffect, useState } from 'react';
import { Check, Clock, Cloud, RefreshCw, Save } from 'lucide-react';
import { formatTime12Hour, getGraceCutoffTime } from '../lib/payroll';
import { BLUEPRINT_LIMITS, ShopSettings } from '../types/payroll';

interface SettingsViewProps {
  settings: ShopSettings;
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
  onReevaluateMonthArrivals?: (officeStartTime: string, graceMinutes: number) => Promise<number>;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onReevaluateMonthArrivals,
}: SettingsViewProps) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [defaultBasicSalary, setDefaultBasicSalary] = useState(settings.defaultBasicSalary);
  const [defaultAllowance, setDefaultAllowance] = useState(settings.defaultAllowance);
  const [officeStartTime, setOfficeStartTime] = useState(settings.officeStartTime);
  const [officeEndTime, setOfficeEndTime] = useState(settings.officeEndTime);
  const [graceMinutes, setGraceMinutes] = useState(settings.graceMinutes);
  const [minWorkingHours, setMinWorkingHours] = useState(settings.minWorkingHours);
  const [saving, setSaving] = useState(false);
  const [reevaluating, setReevaluating] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setShopName(settings.shopName);
    setOwnerName(settings.ownerName);
    setDefaultBasicSalary(settings.defaultBasicSalary);
    setDefaultAllowance(settings.defaultAllowance);
    setOfficeStartTime(settings.officeStartTime);
    setOfficeEndTime(settings.officeEndTime);
    setGraceMinutes(settings.graceMinutes);
    setMinWorkingHours(settings.minWorkingHours);
  }, [settings]);

  const cutoff24 = getGraceCutoffTime(officeStartTime, graceMinutes);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(null);
    try {
      await onSaveSettings({
        shopName,
        ownerName,
        defaultBasicSalary,
        defaultAllowance,
        officeStartTime,
        officeEndTime,
        graceMinutes,
        minWorkingHours,
      });
      setSavedBanner('Shop and office timing settings saved permanently to Firestore.');
      setTimeout(() => setSavedBanner(null), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleReevaluate = async () => {
    if (!onReevaluateMonthArrivals) return;
    setReevaluating(true);
    setSavedBanner(null);
    try {
      const updatedCount = await onReevaluateMonthArrivals(officeStartTime, graceMinutes);
      setSavedBanner(
        updatedCount > 0
          ? `Updated attendance statuses for ${updatedCount} employee record(s) based on recorded arrival times.`
          : 'All recorded arrival times already match these office timing rules.'
      );
      setTimeout(() => setSavedBanner(null), 4000);
    } finally {
      setReevaluating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          Shop & Office Timing Settings
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Configure your business profile, default PKR salary values, and office arrival timing rules.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        {savedBanner && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Business & Default Salary Rules
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Shop / Business Name *
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.shopNameMaxLength}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Owner / Manager Name
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.ownerNameMaxLength}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Basic Salary (PKR)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.maxSalary}
                value={defaultBasicSalary}
                onChange={(e) => setDefaultBasicSalary(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Monthly Allowance (PKR)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.maxAllowance}
                value={defaultAllowance}
                onChange={(e) => setDefaultAllowance(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex items-center gap-2 text-emerald-800">
            <Clock className="w-4 h-4" />
            <h2 className="text-sm font-bold text-slate-900">Office Timing Settings</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Start Time *
              </label>
              <input
                type="time"
                required
                value={officeStartTime}
                onChange={(e) => setOfficeStartTime(e.target.value)}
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
                value={officeEndTime}
                onChange={(e) => setOfficeEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Grace Period (Minutes)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.maxGraceMinutes}
                value={graceMinutes}
                onChange={(e) =>
                  setGraceMinutes(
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
                value={minWorkingHours}
                onChange={(e) =>
                  setMinWorkingHours(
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

          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="font-semibold">
                Grace Cutoff: <span className="font-mono-nums">{formatTime12Hour(cutoff24)}</span>
              </p>
              <p className="text-emerald-900 mt-0.5">
                Arrivals up to{' '}
                <span className="font-mono-nums font-semibold">{formatTime12Hour(cutoff24)}</span>{' '}
                are automatically marked <strong>Present (P)</strong>. Arrivals after{' '}
                <span className="font-mono-nums font-semibold">{formatTime12Hour(cutoff24)}</span>{' '}
                are marked <strong>Late (T)</strong>.
              </p>
            </div>

            {onReevaluateMonthArrivals && (
              <button
                type="button"
                disabled={reevaluating}
                onClick={handleReevaluate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reevaluating ? 'animate-spin' : ''}`} />
                <span>{reevaluating ? 'Updating...' : 'Apply to Current Month'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save All Settings'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-emerald-800">
          <Cloud className="w-5 h-5" />
          <h2 className="text-base font-bold text-slate-900">
            Free Cloud Hosting & Firebase Spark Tier
          </h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          This app stores one document per employee and one attendance document per employee per
          month, keeping daily reads and writes well inside the free Firebase Spark Plan
          (50,000 reads and 20,000 writes per day).
        </p>
        <ol className="list-decimal pl-5 text-sm text-slate-700 space-y-1.5">
          <li>
            Build the production bundle with{' '}
            <code className="font-mono-nums bg-slate-100 px-1.5 py-0.5 rounded">npm run build</code>{' '}
            (outputs to{' '}
            <code className="font-mono-nums bg-slate-100 px-1.5 py-0.5 rounded">dist/</code>).
          </li>
          <li>
            Deploy free to <strong>Firebase Hosting</strong> (
            <code className="font-mono-nums bg-slate-100 px-1.5 py-0.5 rounded">
              firebase init hosting && firebase deploy
            </code>
            ) or connect the repository to <strong>Vercel</strong> / <strong>Cloudflare Pages</strong>.
          </li>
          <li>
            Add your live hosting domain under Firebase Console → Authentication → Settings →
            Authorized domains so Google Sign-In works on your custom URL.
          </li>
        </ol>
      </div>
    </div>
  );
}
