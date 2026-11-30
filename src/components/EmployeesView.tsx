import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { EmployeeFormInput } from '../hooks/usePayrollData';
import { formatPKR, generateNextEmpCode, getTodayDateString } from '../lib/payroll';
import {
  BLUEPRINT_LIMITS,
  Employee,
  MAX_EMPLOYEES,
  ShopSettings,
} from '../types/payroll';

interface EmployeesViewProps {
  employees: Employee[];
  settings: ShopSettings;
  loading: boolean;
  onAddEmployee: (input: EmployeeFormInput) => Promise<void>;
  onUpdateEmployee: (id: string, input: EmployeeFormInput) => Promise<void>;
  onDeleteEmployee: (id: string) => Promise<void>;
}

export function EmployeesView({
  employees,
  settings,
  loading,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
}: EmployeesViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<EmployeeFormInput>({
    empCode: '',
    name: '',
    phone: '',
    role: '',
    joiningDate: getTodayDateString(),
    basicSalary: settings.defaultBasicSalary,
    monthlyAllowance: settings.defaultAllowance,
    active: true,
  });

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.empCode.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
    );
  }, [employees, searchTerm]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setFormError(null);
    setForm({
      empCode: generateNextEmpCode(employees),
      name: '',
      phone: '',
      role: '',
      joiningDate: getTodayDateString(),
      basicSalary: settings.defaultBasicSalary,
      monthlyAllowance: settings.defaultAllowance,
      active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormError(null);
    setForm({
      empCode: emp.empCode,
      name: emp.name,
      phone: emp.phone,
      role: emp.role,
      joiningDate: emp.joiningDate,
      basicSalary: emp.basicSalary,
      monthlyAllowance: emp.monthlyAllowance,
      active: emp.active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.name.trim()) {
      setFormError('Employee name is required.');
      return;
    }
    if (!BLUEPRINT_LIMITS.empCodePattern.test(form.empCode.trim())) {
      setFormError('Employee ID may only contain letters, numbers, hyphens, or underscores.');
      return;
    }
    if (!BLUEPRINT_LIMITS.datePattern.test(form.joiningDate)) {
      setFormError('Please select a valid joining date.');
      return;
    }

    setSaving(true);
    try {
      if (editingEmployee) {
        await onUpdateEmployee(editingEmployee.id, form);
      } else {
        await onAddEmployee(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await onDeleteEmployee(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const atLimit = employees.length >= MAX_EMPLOYEES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Employees ({employees.length} / {MAX_EMPLOYEES})
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add, edit, or remove staff members with basic salary and monthly allowance in PKR.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          disabled={atLimit}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{atLimit ? 'Limit Reached (100)' : 'Add Employee'}</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, ID, role, or phone..."
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>
          <p className="text-xs text-slate-500">
            Showing {filteredEmployees.length} of {employees.length} employees
          </p>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">
              {employees.length === 0 ? 'No employees added yet' : 'No matching employees'}
            </p>
            <p className="text-sm text-slate-600">
              {employees.length === 0
                ? 'Click "Add Employee" to register your first staff member.'
                : 'Try searching with a different name or employee ID.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Role / Phone</th>
                  <th className="py-3 px-4">Joining Date</th>
                  <th className="py-3 px-4 text-right">Basic Salary</th>
                  <th className="py-3 px-4 text-right">Monthly Allowance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono-nums font-semibold text-slate-800 whitespace-nowrap">
                      {emp.empCode}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {emp.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      <span>{emp.role || 'Staff'}</span>
                      {emp.phone ? <span> · {emp.phone}</span> : null}
                    </td>
                    <td className="py-3 px-4 font-mono-nums text-slate-700 whitespace-nowrap">
                      {emp.joiningDate}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatPKR(emp.basicSalary)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-nums text-emerald-700 font-medium whitespace-nowrap">
                      {formatPKR(emp.monthlyAllowance)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          emp.active ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          aria-label={`Edit ${emp.name}`}
                          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition-colors min-h-[36px] min-w-[36px] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
                          aria-label={`Delete ${emp.name}`}
                          className="p-2 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors min-h-[36px] min-w-[36px] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingEmployee ? 'Edit Employee' : 'Add New Employee'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Employee ID *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.empCodeMaxLength}
                    value={form.empCode}
                    onChange={(e) => setForm({ ...form, empCode: e.target.value })}
                    placeholder="EMP-001"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Joining Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.nameMaxLength}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Muhammad Bilal"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Role / Position
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.roleMaxLength}
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="e.g. Salesman"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.phoneMaxLength}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Basic Salary (PKR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.maxSalary}
                    required
                    value={form.basicSalary}
                    onChange={(e) =>
                      setForm({ ...form, basicSalary: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monthly Allowance (PKR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.maxAllowance}
                    required
                    value={form.monthlyAllowance}
                    onChange={(e) =>
                      setForm({ ...form, monthlyAllowance: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                />
                <span>Active employee (included in daily attendance)</span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : editingEmployee ? 'Update Employee' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Delete Employee</h2>
            <p className="text-sm text-slate-600">
              Are you sure you want to remove <strong>{deleteTarget.name}</strong> (
              {deleteTarget.empCode}) from your active employee roster?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
