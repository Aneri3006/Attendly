import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  Search,
  QrCode,
  Mail,
  Phone,
  Trash2,
  X,
  Upload,
  FileSpreadsheet,
  Edit3,
  Eye,
  AlertTriangle,
  Bike,
} from 'lucide-react';
import { apiRequest, getDownloadUrl, getToken } from '../api';
import { useAuth } from '../context/AuthContext';
import QrBadge from '../components/QrBadge';

export default function StudentsManagementPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({ groups: [] });
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('All');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [viewStudent, setViewStudent] = useState(null);
  const [editStudent, setEditStudent] = useState(null);
  const [qrModalStudent, setQrModalStudent] = useState(null);

  const emptyForm = {
    student_code: '',
    full_name: '',
    group_number: '',
    assigned_weekdays: 'Mon, Tue, Wed, Thu, Fri',
    work_position: 'Intern',
    email: '',
    mobile: '',
    parent_name: '',
    parent_email: '',
    parent_mobile: '',
    has_vehicle: false,
    vehicle_number: '',
    department: 'Engineering',
    batch: 'Batch 2026',
    profile_photo: '',
    password: 'Password@123',
  };
  const [form, setForm] = useState(emptyForm);

  const loadStudents = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        search,
        group: groupFilter,
        vehicleFilter,
        duplicatesOnly: duplicatesOnly ? 'true' : 'false',
      }).toString();
      const res = await apiRequest(`/students?${qs}`);
      setStudents(res.students || []);
      setSummary(res.summary || { groups: [] });
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [search, groupFilter, vehicleFilter, duplicatesOnly, notify]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/students', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          department: form.work_position || form.department,
          batch: form.group_number ? `Group ${form.group_number}` : form.batch,
          profile_photo:
            form.profile_photo ||
            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(form.full_name)}`,
        }),
      });
      notify(res.message);
      setShowAdd(false);
      setForm(emptyForm);
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/students/${editStudent.id}`, {
        method: 'PUT',
        body: JSON.stringify(editStudent),
      });
      notify(res.message);
      setEditStudent(null);
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (!importFile) {
      notify('Please choose an .xlsx or .csv file first.', 'error');
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getToken()}`,
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      notify(data.message);
      setShowImport(false);
      setImportFile(null);
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleDeactivate = async (id, name) => {
    try {
      await apiRequest(`/students/${id}`, { method: 'DELETE' });
      notify(`${name} removed from active register.`);
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 rounded-3xl p-6 text-white shadow-lg shadow-orange-500/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Student Register & Directory</h1>
          <p className="text-orange-50 text-sm mt-1">
            Excel import (Groups 1–22), duplicate review flags, manual registration & vehicle ownership
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={getDownloadUrl('/students/export/excel')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/20 hover:bg-white/30 border border-white/25 text-white text-xs font-bold"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </a>
          {isAdmin && (
            <>
              <button
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white text-orange-700 hover:bg-orange-50 text-xs font-bold shadow-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Import Students (.xlsx)
              </button>
              <button
                onClick={() => setShowAdd(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-orange-950/30 hover:bg-orange-950/40 border border-white/25 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add New Student
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-orange-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, ID, vehicle, position..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-xl border border-orange-200 text-xs bg-white outline-none w-60"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-orange-200 text-xs bg-white outline-none"
          >
            <option value="All">All Groups</option>
            {Array.from({ length: 22 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>
                Group {g}
              </option>
            ))}
          </select>

          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-orange-200 text-xs bg-white outline-none"
          >
            <option value="all">All Vehicle Statuses</option>
            <option value="with_vehicle">With Registered Vehicle</option>
            <option value="without_vehicle">Without Vehicle</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-900 cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={duplicatesOnly}
              onChange={(e) => setDuplicatesOnly(e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
            Flagged Duplicates ({summary.duplicateCount || 0})
          </label>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Showing {students.length} of {summary.totalStudents || students.length} students
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-orange-50/70 border-b border-orange-100 text-[11px] font-bold text-orange-950/70 uppercase tracking-wider">
                <th className="py-3.5 px-4">Sr / ID</th>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Group & Weekdays</th>
                <th className="py-3.5 px-4">Work Position</th>
                <th className="py-3.5 px-4">Contact & Parent</th>
                <th className="py-3.5 px-4">Vehicle</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/60">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-orange-50/30 transition-colors">
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-mono font-bold text-orange-700">{s.student_code}</div>
                    {s.serial_number != null && (
                      <div className="text-slate-400">Sr #{s.serial_number}</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={
                          s.profile_photo ||
                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                            s.full_name
                          )}`
                        }
                        alt={s.full_name}
                        className="w-9 h-9 rounded-xl border border-orange-100 bg-orange-50/40 shrink-0"
                      />
                      <div>
                        <div className="font-bold text-slate-900">{s.full_name}</div>
                        {s.duplicate_flag && (
                          <span
                            title={s.duplicate_note}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 mt-0.5"
                          >
                            <AlertTriangle className="w-3 h-3" /> Duplicate Name Review
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-bold text-slate-800">
                      {s.group_number ? `Group ${s.group_number}` : s.batch}
                    </div>
                    <div className="text-slate-500">{s.assigned_weekdays || 'Mon–Fri'}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                    {s.work_position || s.department}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    <div className="flex items-center gap-1">
                      <Mail className="w-3 h-3 text-slate-400" /> {s.email}
                    </div>
                    <div className="flex items-center gap-1 text-slate-500 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400" /> {s.mobile}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    {s.has_vehicle ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-800 font-mono font-bold">
                        <Bike className="w-3 h-3" />
                        {s.vehicle_number || 'Registered'}
                      </span>
                    ) : (
                      <span className="text-slate-400">No Vehicle</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => setViewStudent(s)}
                        title="View Details"
                        className="p-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setQrModalStudent(s)}
                        title="View QR Pass"
                        className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            onClick={() => setEditStudent({ ...s })}
                            title="Edit Student"
                            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeactivate(s.id, s.full_name)}
                            title="Delete Student"
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Import Excel Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Import Students from Excel</h2>
              <button onClick={() => setShowImport(false)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Upload your <code>.xlsx</code> or <code>.csv</code> student list (e.g. 54 students across Groups 1–22).
              Original names, group numbers, serial numbers, and weekdays are preserved. Duplicate names
              receive separate unique IDs and are flagged for review without overwriting existing attendance.
            </p>
            <form onSubmit={handleImportSubmit} className="space-y-4">
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                required
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-orange-50 file:text-orange-700 file:font-bold border border-orange-200 rounded-2xl p-2"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowImport(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {importing ? 'Importing...' : 'Import Students'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Student Modal (All 12 Fields) */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto animate-pop-in">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold text-slate-900">Add New Student</h2>
              <button onClick={() => setShowAdd(false)} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name *</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Full student name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student ID (Auto if blank)</label>
                <input
                  type="text"
                  value={form.student_code}
                  onChange={(e) => setForm({ ...form, student_code: e.target.value })}
                  placeholder="e.g. INT-201"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Group (1–22)</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={form.group_number}
                  onChange={(e) => setForm({ ...form, group_number: e.target.value })}
                  placeholder="e.g. 1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Weekdays</label>
                <input
                  type="text"
                  value={form.assigned_weekdays}
                  onChange={(e) => setForm({ ...form, assigned_weekdays: e.target.value })}
                  placeholder="Mon, Tue, Wed, Thu, Fri"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Position</label>
                <input
                  type="text"
                  value={form.work_position}
                  onChange={(e) => setForm({ ...form, work_position: e.target.value })}
                  placeholder="e.g. Full Stack Intern"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="student@intern.technova.in"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Mobile Number</label>
                <input
                  type="text"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  placeholder="+91 98765 00000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Parent Name</label>
                <input
                  type="text"
                  value={form.parent_name}
                  onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                  placeholder="Parent / Guardian name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Parent Email</label>
                <input
                  type="email"
                  value={form.parent_email}
                  onChange={(e) => setForm({ ...form, parent_email: e.target.value })}
                  placeholder="parent@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Parent Mobile</label>
                <input
                  type="text"
                  value={form.parent_mobile}
                  onChange={(e) => setForm({ ...form, parent_mobile: e.target.value })}
                  placeholder="+91 98250 00000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Ownership</label>
                <select
                  value={form.has_vehicle ? 'yes' : 'no'}
                  onChange={(e) => setForm({ ...form, has_vehicle: e.target.value === 'yes' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              {form.has_vehicle && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Registration Number
                  </label>
                  <input
                    type="text"
                    required
                    value={form.vehicle_number}
                    onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                    placeholder="e.g. GJ06-AB-1234"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm font-mono outline-none"
                  />
                </div>
              )}

              <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-sm font-bold shadow-md cursor-pointer">
                  Save Student Permanently
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Student Modal */}
      {viewStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">{viewStudent.full_name}</h3>
              <button onClick={() => setViewStudent(null)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs bg-orange-50/40 p-4 rounded-2xl border border-orange-100">
              <div><span className="text-slate-400 block">Student ID</span><strong>{viewStudent.student_code}</strong></div>
              <div><span className="text-slate-400 block">Group</span><strong>{viewStudent.group_number ?? '—'}</strong></div>
              <div><span className="text-slate-400 block">Weekdays</span><strong>{viewStudent.assigned_weekdays}</strong></div>
              <div><span className="text-slate-400 block">Position</span><strong>{viewStudent.work_position || viewStudent.department}</strong></div>
              <div><span className="text-slate-400 block">Email</span><strong className="break-all">{viewStudent.email}</strong></div>
              <div><span className="text-slate-400 block">Mobile</span><strong>{viewStudent.mobile}</strong></div>
              <div><span className="text-slate-400 block">Parent</span><strong>{viewStudent.parent_name}</strong></div>
              <div><span className="text-slate-400 block">Parent Email</span><strong className="break-all">{viewStudent.parent_email}</strong></div>
              <div><span className="text-slate-400 block">Vehicle</span><strong>{viewStudent.has_vehicle ? viewStudent.vehicle_number : 'No'}</strong></div>
              <div><span className="text-slate-400 block">Attendance %</span><strong>{viewStudent.attendance_percentage}%</strong></div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Edit Student ({editStudent.student_code})</h3>
              <button onClick={() => setEditStudent(null)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="text-xs font-semibold text-slate-600">Full Name</label>
                <input type="text" required value={editStudent.full_name} onChange={(e) => setEditStudent({ ...editStudent, full_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Group Number</label>
                <input type="number" value={editStudent.group_number || ''} onChange={(e) => setEditStudent({ ...editStudent, group_number: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Assigned Weekdays</label>
                <input type="text" value={editStudent.assigned_weekdays || ''} onChange={(e) => setEditStudent({ ...editStudent, assigned_weekdays: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Work Position</label>
                <input type="text" value={editStudent.work_position || ''} onChange={(e) => setEditStudent({ ...editStudent, work_position: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Mobile</label>
                <input type="text" value={editStudent.mobile || ''} onChange={(e) => setEditStudent({ ...editStudent, mobile: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Parent Email</label>
                <input type="email" value={editStudent.parent_email || ''} onChange={(e) => setEditStudent({ ...editStudent, parent_email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-orange-200 mt-1" />
              </div>
              {editStudent.duplicate_flag && (
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 p-2.5 rounded-xl">
                  <input type="checkbox" checked={!editStudent.duplicate_flag} onChange={(e) => setEditStudent({ ...editStudent, duplicate_flag: !e.target.checked })} />
                  Mark Duplicate Name Review as Resolved
                </label>
              )}
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditStudent(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold cursor-pointer">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Modal */}
      {qrModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-sm w-full">
            <button onClick={() => setQrModalStudent(null)} className="absolute top-3 right-3 z-10 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
            <QrBadge studentId={qrModalStudent.id} studentCode={qrModalStudent.student_code} fullName={qrModalStudent.full_name} />
          </div>
        </div>
      )}
    </div>
  );
}
