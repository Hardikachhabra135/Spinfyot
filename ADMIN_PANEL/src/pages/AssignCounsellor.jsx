import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  UserCheck, Search, Users, ChevronDown, CheckSquare, X, AlertTriangle, CheckCircle2, Loader2
} from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../App';

function getItemKey(item) {
  return `${item._recordType || 'appointment'}-${item.id}`;
}

export default function AssignCounsellor() {
  const { token } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  // Individual inline assign state (preserved)
  const [activeModalId, setActiveModalId] = useState(null);
  const [selectedCounsellor, setSelectedCounsellor] = useState('');

  // Bulk assignment state
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [counsellorSearch, setCounsellorSearch] = useState('');
  const [bulkCounsellorId, setBulkCounsellorId] = useState('');
  const [confirmReassignChecked, setConfirmReassignChecked] = useState(false);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [bannerMessage, setBannerMessage] = useState({ type: '', text: '' });

  const selectAllRef = useRef(null);

  const fetchData = useCallback(async () => {
    try {
      const [appRes, workRes] = await Promise.all([
        api.get('/api/admin/assignments/appointments', { headers: { Authorization: `Bearer ${token}` } }),
        api.get('/api/admin/assignments/workload', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (appRes.data.success) setAppointments(appRes.data.data || []);
      if (workRes.data.success) setWorkload(workRes.data.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchData();

    const handleStudentAdded = () => {
      fetchData();
    };

    window.addEventListener('studentAdded', handleStudentAdded);
    return () => window.removeEventListener('studentAdded', handleStudentAdded);
  }, [fetchData]);

  const handleAssign = async (appointmentId, counsellorId, recordType) => {
    try {
      await api.post('/api/admin/assignments', { appointmentId, counsellorId, recordType }, { headers: { Authorization: `Bearer ${token}` } });
      setActiveModalId(null);
      fetchData();
    } catch (error) {
      console.error(error);
      alert('Error assigning counsellor');
    }
  };

  const handleUnassign = async (appointmentId, recordType) => {
    try {
      await api.post('/api/admin/assignments/unassign', { appointmentId, recordType }, { headers: { Authorization: `Bearer ${token}` } });
      setActiveModalId(null);
      fetchData();
    } catch (error) {
      console.error(error);
      alert('Error unassigning counsellor');
    }
  };

  const filteredAppointments = appointments.filter((a) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (a.name || '').toLowerCase().includes(term) ||
      (a.email || '').toLowerCase().includes(term) ||
      (a.phoneNumber || '').includes(term);

    let matchesFilter = true;
    if (filter === 'Assigned') matchesFilter = a.Assignments && a.Assignments.length > 0;
    if (filter === 'Unassigned') matchesFilter = !a.Assignments || a.Assignments.length === 0;

    let matchesType = true;
    if (typeFilter !== 'All') matchesType = (a._recordType || 'appointment') === typeFilter;

    return matchesSearch && matchesFilter && matchesType;
  });

  const visibleKeys = filteredAppointments.map(getItemKey);
  const allVisibleSelected =
    visibleKeys.length > 0 && visibleKeys.every((k) => selectedKeys.includes(k));
  const someVisibleSelected =
    visibleKeys.some((k) => selectedKeys.includes(k)) && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !visibleKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...visibleKeys])));
    }
  };

  const toggleRow = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectedRecords = appointments.filter((a) => selectedKeys.includes(getItemKey(a)));
  const alreadyAssignedSelected = selectedRecords.filter(
    (a) => a.Assignments && a.Assignments.length > 0
  );

  const openBulkModal = () => {
    setCounsellorSearch('');
    setBulkCounsellorId('');
    setConfirmReassignChecked(false);
    setBulkError('');
    setIsBulkModalOpen(true);
  };

  const activeCounsellors = workload.filter((c) => c.status !== 'Inactive');
  const filteredCounsellors = activeCounsellors.filter((c) => {
    const t = counsellorSearch.toLowerCase();
    return (
      (c.name || '').toLowerCase().includes(t) ||
      (c.counsellorId || '').toLowerCase().includes(t)
    );
  });

  const selectedTargetCounsellor = activeCounsellors.find(
    (c) => String(c.id) === String(bulkCounsellorId)
  );

  const handleBulkAssignSubmit = async (e) => {
    e.preventDefault();
    setBulkError('');

    if (!bulkCounsellorId) {
      setBulkError('Please choose a counsellor from the list.');
      return;
    }
    if (alreadyAssignedSelected.length > 0 && !confirmReassignChecked) {
      setBulkError('Please confirm reassignment for already-assigned records.');
      return;
    }

    setBulkSubmitting(true);
    try {
      const items = selectedRecords.map((r) => ({
        id: r.id,
        recordType: r._recordType || 'appointment'
      }));

      const res = await api.post(
        '/api/admin/assignments/bulk',
        {
          items,
          counsellorId: Number(bulkCounsellorId),
          confirmReassign: alreadyAssignedSelected.length > 0 ? confirmReassignChecked : false
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        const count = res.data.data?.assignedCount || items.length;
        const cName = res.data.data?.counsellor?.name || selectedTargetCounsellor?.name || 'counsellor';
        setIsBulkModalOpen(false);
        setSelectedKeys([]);
        setBannerMessage({
          type: 'success',
          text: `Successfully assigned ${count} record(s) to ${cName}.`
        });
        setTimeout(() => setBannerMessage({ type: '', text: '' }), 5000);
        await fetchData();
      }
    } catch (error) {
      const msg = error.response?.data?.error || 'Bulk assignment failed. No changes were saved.';
      setBulkError(msg);
    } finally {
      setBulkSubmitting(false);
    }
  };

  const getLoadText = (count) => {
    if (count > 15) return { text: 'High Load', color: 'text-red-500' };
    if (count > 8) return { text: 'Medium Load', color: 'text-amber-500' };
    return { text: 'Low Load', color: 'text-green-500' };
  };

  const getRecordTypeBadge = (recordType) => {
    if (recordType === 'student') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (recordType === 'contact') return 'bg-purple-50 text-purple-700 border-purple-200';
    return 'bg-sky-50 text-sky-700 border-sky-200';
  };

  if (loading) return <div className="p-8 text-slate-500">Loading...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Assign to Counsellor</h1>
          <p className="text-slate-500 mt-2">
            Assign individual or multiple students and leads to counsellors and monitor workload.
          </p>
        </div>
      </div>

      {/* Feedback Banner */}
      {bannerMessage.text && (
        <div
          className={`mb-6 p-4 rounded-2xl border flex items-center justify-between gap-3 ${
            bannerMessage.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 size={18} />
            <span>{bannerMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage({ type: '', text: '' })}
            className="text-current opacity-60 hover:opacity-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Workload Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-8">
        {workload.map((c) => {
          const load = getLoadText(c.assignedCount);
          return (
            <div key={c.id} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                  <UserCheck size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 truncate">{c.name}</h3>
                  <p className="text-xs text-slate-400">{c.counsellorId}</p>
                </div>
              </div>
              <div className="flex justify-between items-end mt-4">
                <div>
                  <p className="text-sm text-slate-500">Assigned</p>
                  <p className="text-2xl font-bold text-slate-900">{c.assignedCount}</p>
                </div>
                <div className={`text-sm font-medium ${load.color}`}>
                  {load.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-4 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input
            type="text"
            placeholder="Search students by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-4 py-2.5 border border-slate-200 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="All">All Record Types</option>
          <option value="student">Students Only</option>
          <option value="appointment">Appointments Only</option>
          <option value="contact">Contact Inquiries Only</option>
        </select>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-4 py-2.5 border border-slate-200 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="All">All Statuses</option>
          <option value="Unassigned">Unassigned Only</option>
          <option value="Assigned">Assigned Only</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedKeys.length > 0 && (
        <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-600 text-white text-sm font-bold">
              <CheckSquare size={15} /> {selectedKeys.length} selected
            </span>
            {alreadyAssignedSelected.length > 0 && (
              <span className="text-xs font-medium text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                Includes {alreadyAssignedSelected.length} already assigned
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-white rounded-xl transition-colors"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={openBulkModal}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-500/20 flex items-center gap-2"
            >
              <Users size={17} /> Assign to Counsellor
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-x-auto w-full">
        <table className="w-full text-left min-w-[960px]">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-4 py-4 w-12 text-center">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAllVisible}
                  aria-label="Select all visible records"
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Student Info</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Details &amp; Type</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Assignment Status</th>
              <th className="px-6 py-4 text-right text-sm font-semibold text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAppointments.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-6 py-12 text-center text-slate-500">
                  No records found.
                </td>
              </tr>
            ) : (
              filteredAppointments.map((a) => {
                const rowKey = getItemKey(a);
                const assignment = a.Assignments && a.Assignments.length > 0 ? a.Assignments[0] : null;
                const isAssigned = !!assignment;
                const isSelected = selectedKeys.includes(rowKey);

                return (
                  <tr
                    key={rowKey}
                    className={`transition-colors ${isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50/50'}`}
                  >
                    <td className="px-4 py-4 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(rowKey)}
                        aria-label={`Select ${a.name}`}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{a.name}</div>
                      <div className="text-sm text-slate-500">{a.email || '-'}</div>
                      <div className="text-sm text-slate-500">{a.phoneNumber || '-'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${getRecordTypeBadge(a._recordType)}`}>
                          {a._recordType || 'appointment'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {new Date(a.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600">{a.classType || a.sourcePage || 'General Consultation'}</div>
                    </td>
                    <td className="px-6 py-4">
                      {isAssigned ? (
                        <div>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            Assigned
                          </span>
                          <div className="text-sm text-slate-700 mt-1 font-medium">
                            To: {assignment.Counsellor?.name}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {activeModalId === rowKey ? (
                        <div className="flex flex-wrap justify-end items-center gap-2 max-w-[280px] ml-auto bg-white border border-slate-200 p-2 rounded-xl shadow-lg relative z-10">
                          <select
                            value={selectedCounsellor}
                            onChange={(e) => setSelectedCounsellor(e.target.value)}
                            className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm outline-none focus:border-blue-500"
                          >
                            <option value="">Select Counsellor</option>
                            {activeCounsellors.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => {
                              if (selectedCounsellor) handleAssign(a.id, selectedCounsellor, a._recordType);
                            }}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
                          >
                            Save
                          </button>
                          {isAssigned && (
                            <button
                              onClick={() => handleUnassign(a.id, a._recordType)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-600 text-sm font-medium rounded-lg"
                            >
                              Unassign
                            </button>
                          )}
                          <button
                            onClick={() => setActiveModalId(null)}
                            className="px-2 py-1.5 text-slate-400 hover:text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setActiveModalId(rowKey); setSelectedCounsellor(assignment?.counsellorId || ''); }}
                          className="px-4 py-2 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-600 text-slate-700 text-sm font-medium rounded-xl transition-all shadow-sm flex items-center gap-2 ml-auto"
                        >
                          {isAssigned ? 'Reassign' : 'Assign'} <ChevronDown size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bulk Assign Modal */}
      {isBulkModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => !bulkSubmitting && setIsBulkModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 sm:p-8 max-w-xl w-full shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 mb-5">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                  <Users className="text-blue-600" size={24} /> Bulk Assign to Counsellor
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Assigning <strong>{selectedRecords.length}</strong> selected record(s).
                </p>
              </div>
              <button
                type="button"
                onClick={() => !bulkSubmitting && setIsBulkModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleBulkAssignSubmit} className="space-y-5">
              {/* Searchable Counsellor Picker */}
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Search &amp; Select Target Counsellor *
                </label>
                <div className="relative mb-2">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    value={counsellorSearch}
                    onChange={(e) => setCounsellorSearch(e.target.value)}
                    placeholder="Filter counsellors by name or ID..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {filteredCounsellors.length === 0 ? (
                    <div className="p-4 text-center text-sm text-slate-400">
                      No active counsellors match your search.
                    </div>
                  ) : (
                    filteredCounsellors.map((c) => {
                      const active = String(bulkCounsellorId) === String(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setBulkCounsellorId(String(c.id))}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between transition-colors ${
                            active ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-sm">{c.name}</div>
                            <div className="text-xs text-slate-500">{c.counsellorId}</div>
                          </div>
                          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                            {c.assignedCount} assigned
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Previously Assigned Warning & Confirmation */}
              {alreadyAssignedSelected.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <div className="flex items-start gap-2.5 text-amber-900">
                    <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-semibold">
                        {alreadyAssignedSelected.length} selected record(s) already have an assigned counsellor:
                      </p>
                      <ul className="list-disc pl-5 mt-1 text-xs space-y-0.5 text-amber-800">
                        {alreadyAssignedSelected.slice(0, 5).map((item) => (
                          <li key={getItemKey(item)}>
                            {item.name} (currently: {item.Assignments?.[0]?.Counsellor?.name || 'Assigned'})
                          </li>
                        ))}
                        {alreadyAssignedSelected.length > 5 && (
                          <li>...and {alreadyAssignedSelected.length - 5} more</li>
                        )}
                      </ul>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium text-amber-900 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={confirmReassignChecked}
                      onChange={(e) => setConfirmReassignChecked(e.target.checked)}
                      className="w-4 h-4 rounded border-amber-400 text-blue-600 focus:ring-blue-500"
                    />
                    <span>I confirm reassigning these already-assigned records</span>
                  </label>
                </div>
              )}

              {/* Confirmation Summary */}
              {selectedTargetCounsellor && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
                  Confirm assigning <strong>{selectedRecords.length}</strong> record(s) to{' '}
                  <strong>{selectedTargetCounsellor.name}</strong> ({selectedTargetCounsellor.counsellorId}).
                </div>
              )}

              {bulkError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {bulkError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  disabled={bulkSubmitting}
                  className="px-5 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting || !bulkCounsellorId || (alreadyAssignedSelected.length > 0 && !confirmReassignChecked)}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-semibold flex items-center gap-2 shadow-sm"
                >
                  {bulkSubmitting && <Loader2 size={16} className="animate-spin" />}
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
