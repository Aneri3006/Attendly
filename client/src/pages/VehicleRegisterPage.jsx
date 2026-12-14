import React, { useState, useEffect, useCallback } from 'react';
import {
  Bike,
  Plus,
  Search,
  AlertTriangle,
  Link2,
  Edit3,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Clock,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

export default function VehicleRegisterPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [vehicles, setVehicles] = useState([]);
  const [summary, setSummary] = useState({});
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [editVehicle, setEditVehicle] = useState(null);
  const [linkVehicle, setLinkVehicle] = useState(null);
  const [helmetModalVehicle, setHelmetModalVehicle] = useState(null);
  const [helmetConfirmed, setHelmetConfirmed] = useState(false);
  const [helmetNotes, setHelmetNotes] = useState('');

  const [addForm, setAddForm] = useState({
    student_id: '',
    student_name: '',
    vehicle_number: '',
  });
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [vehRes, stuRes] = await Promise.all([
        apiRequest(
          `/vehicles?search=${encodeURIComponent(search)}&flaggedOnly=${flaggedOnly ? 'true' : 'false'}`
        ),
        apiRequest('/students'),
      ]);
      setVehicles(vehRes.vehicles || []);
      setSummary(vehRes.summary || {});
      setStudents(stuRes.students || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [search, flaggedOnly, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/vehicles', {
        method: 'POST',
        body: JSON.stringify(addForm),
      });
      notify(res.message);
      setShowAdd(false);
      setAddForm({ student_id: '', student_name: '', vehicle_number: '' });
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/vehicles/${editVehicle.id}`, {
        method: 'PUT',
        body: JSON.stringify(editVehicle),
      });
      notify(res.message);
      setEditVehicle(null);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleLinkSave = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/vehicles/${linkVehicle.id}/link-student`, {
        method: 'POST',
        body: JSON.stringify({ studentId: Number(selectedStudentId) }),
      });
      notify(res.message);
      setLinkVehicle(null);
      setSelectedStudentId('');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (id, plate) => {
    try {
      await apiRequest(`/vehicles/${id}`, { method: 'DELETE' });
      notify(`Removed vehicle ${plate}.`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleHelmetEntry = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/helmets/entry', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: helmetModalVehicle.id,
          helmetConfirmed,
          notes: helmetNotes,
        }),
      });
      notify(res.message);
      setHelmetModalVehicle(null);
      setHelmetConfirmed(false);
      setHelmetNotes('');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
      setHelmetModalVehicle(null);
      setHelmetConfirmed(false);
      setHelmetNotes('');
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 rounded-3xl p-6 text-white shadow-lg shadow-orange-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold mb-2">
            <Bike className="w-3.5 h-3.5" />
            STUDENT VEHICLE REGISTER
          </div>
          <h1 className="text-2xl font-extrabold">Student Vehicle Register & Verification</h1>
          <p className="text-orange-50 text-sm mt-1">
            Preserved registration numbers, duplicate/format review flags, student linking & helmet safety
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white text-orange-700 hover:bg-orange-50 text-xs font-bold shadow-sm cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add New Vehicle
          </button>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Total Registered Vehicles</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {summary.totalVehicles ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Linked to Students</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {summary.linkedCount ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Flagged for Review</div>
          <div className="text-2xl font-extrabold text-orange-600 mt-1">
            {summary.flaggedCount ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Ambiguous Name Matches</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">
            {summary.ambiguousCount ?? 0}
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
        <div className="p-5 bg-orange-50/40 border-b border-orange-100 flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-orange-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student name or vehicle number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-xl border border-orange-200 text-xs bg-white outline-none w-64"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-orange-900 cursor-pointer">
            <input
              type="checkbox"
              checked={flaggedOnly}
              onChange={(e) => setFlaggedOnly(e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
            Show Flagged / Unusual / Repeated Vehicles Only
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-orange-50/70 border-b border-orange-100 text-[11px] font-bold text-orange-950/70 uppercase tracking-wider">
                <th className="py-3.5 px-4">Serial No.</th>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Vehicle Registration Number</th>
                <th className="py-3.5 px-4">Helmet Safety Status</th>
                <th className="py-3.5 px-4">Registration Status</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/60 text-sm">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-orange-50/35 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-600">
                    {String(v.serial_no || v.id).padStart(2, '0')}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{v.student_name}</div>
                    {v.linked_student_name ? (
                      <div className="text-[11px] text-emerald-700 font-semibold">
                        Linked: {v.linked_student_name} ({v.student_code})
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        {v.link_status === 'Ambiguous'
                          ? 'Ambiguous match — Admin selection required'
                          : 'Unlinked (Select student)'}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-mono font-bold text-slate-900">{v.vehicle_number}</div>
                    {(v.format_flag || v.duplicate_vehicle_flag) && (
                      <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {v.flag_reason}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    {v.today_helmet_status === 'Verified' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : v.today_helmet_status === 'Not Verified' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200">
                        <ShieldAlert className="w-3.5 h-3.5" /> NOT VERIFIED (Blocked)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-bold border border-orange-200">
                        <Clock className="w-3.5 h-3.5" /> Pending Check
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        v.registration_status === 'Needs Verification'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : v.registration_status === 'Suspended'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {v.registration_status}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setHelmetModalVehicle(v);
                            setHelmetConfirmed(false);
                            setHelmetNotes('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Helmet Check
                        </button>
                        <button
                          onClick={() => {
                            setLinkVehicle(v);
                            setSelectedStudentId(v.student_id || '');
                          }}
                          title="Link to Student Record"
                          className="p-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 cursor-pointer"
                        >
                          <Link2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditVehicle({ ...v })}
                          title="Edit Vehicle"
                          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(v.id, v.vehicle_number)}
                          title="Delete Vehicle"
                          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Vehicle Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Register New Student Vehicle</h2>
              <button onClick={() => setShowAdd(false)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link Existing Student (Optional)
                </label>
                <select
                  value={addForm.student_id}
                  onChange={(e) => {
                    const id = e.target.value;
                    const stu = students.find((s) => String(s.id) === id);
                    setAddForm({
                      ...addForm,
                      student_id: id,
                      student_name: stu ? stu.full_name : addForm.student_name,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                >
                  <option value="">-- Select Student (or type name below) --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  value={addForm.student_name}
                  onChange={(e) => setAddForm({ ...addForm, student_name: e.target.value })}
                  placeholder="Enter student name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vehicle Registration Number
                </label>
                <input
                  type="text"
                  required
                  value={addForm.vehicle_number}
                  onChange={(e) => setAddForm({ ...addForm, vehicle_number: e.target.value })}
                  placeholder="e.g. GJ06-AB-1234"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm font-mono outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Vehicle Modal */}
      {editVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Edit Vehicle Record</h2>
              <button onClick={() => setEditVehicle(null)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  value={editVehicle.student_name}
                  onChange={(e) => setEditVehicle({ ...editVehicle, student_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number</label>
                <input
                  type="text"
                  required
                  value={editVehicle.vehicle_number}
                  onChange={(e) => setEditVehicle({ ...editVehicle, vehicle_number: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm font-mono outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Status</label>
                <select
                  value={editVehicle.registration_status}
                  onChange={(e) => setEditVehicle({ ...editVehicle, registration_status: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                >
                  <option value="Registered">Registered</option>
                  <option value="Verified">Verified</option>
                  <option value="Needs Verification">Needs Verification</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditVehicle(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold cursor-pointer">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link Student Modal */}
      {linkVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Link Vehicle to Student</h2>
            <p className="text-xs text-slate-500 mb-4">
              Vehicle: <strong className="font-mono">{linkVehicle.vehicle_number}</strong> (
              {linkVehicle.student_name})
            </p>
            <form onSubmit={handleLinkSave} className="space-y-4">
              <select
                required
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
              >
                <option value="">-- Select Exact Student Record --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.student_code}) {s.group_number ? `• Group ${s.group_number}` : ''}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setLinkVehicle(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold cursor-pointer">
                  Confirm Student Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Helmet Verification Entry Modal */}
      {helmetModalVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Strict Helmet Safety Check</h2>
            <p className="text-xs text-slate-500 mb-4">
              {helmetModalVehicle.student_name} •{' '}
              <span className="font-mono font-bold text-orange-700">
                {helmetModalVehicle.vehicle_number}
              </span>
            </p>
            <form onSubmit={handleHelmetEntry} className="space-y-4">
              <label className="flex items-start gap-3 p-4 rounded-2xl border border-orange-200 bg-orange-50/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={helmetConfirmed}
                  onChange={(e) => setHelmetConfirmed(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-emerald-600"
                />
                <span className="text-sm font-semibold text-slate-800">
                  I confirm that the student is physically wearing a certified safety helmet.
                  <span className="block text-xs font-normal text-slate-500 mt-0.5">
                    If unchecked, vehicle entry will be marked NOT VERIFIED and blocked.
                  </span>
                </span>
              </label>

              <input
                type="text"
                placeholder="Optional verification notes..."
                value={helmetNotes}
                onChange={(e) => setHelmetNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
              />

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setHelmetModalVehicle(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                    helmetConfirmed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {helmetConfirmed ? 'Approve Vehicle Entry' : 'Record NOT VERIFIED (Block)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
