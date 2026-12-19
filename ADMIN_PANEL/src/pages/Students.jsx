import React, { useState, useEffect, useCallback } from 'react';
import {
  GraduationCap, Search, Eye, FileText, Download, Clock, X,
  Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import api, { API_BASE_URL } from '../utils/api';
import { useAuth } from '../App';
import { ALL_STUDENT_STATUSES, getStatusBadgeClass } from '../constants/statuses';
import DocumentPreviewModal from '../components/DocumentPreviewModal';

export default function Students() {
  const { token } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [editStatus, setEditStatus] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState({ type: '', message: '' });
  const [previewTarget, setPreviewTarget] = useState(null);

  const fetchStudents = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/students', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setStudents(res.data.data || []);
      }
    } catch (error) {
      console.error('Error loading students:', error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchStudents();
    const handleStudentAdded = () => fetchStudents();
    window.addEventListener('studentAdded', handleStudentAdded);
    return () => window.removeEventListener('studentAdded', handleStudentAdded);
  }, [fetchStudents]);

  const openDetails = (student) => {
    setSelectedStudent(student);
    setEditStatus(student.status || 'New');
    setEditRemarks('');
    setStatusFeedback({ type: '', message: '' });
  };

  const handleAdminStatusSave = async (e) => {
    e.preventDefault();
    if (!selectedStudent) return;
    setStatusFeedback({ type: '', message: '' });
    if (editStatus === selectedStudent.status && !editRemarks.trim()) {
      setStatusFeedback({ type: 'error', message: 'Change the status or add a remark first.' });
      return;
    }

    setSavingStatus(true);
    try {
      const res = await api.put(
        `/api/admin/students/${selectedStudent.id}/status`,
        { status: editStatus, remarks: editRemarks.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data.success) {
        const updated = { ...selectedStudent, ...res.data.data };
        setSelectedStudent(updated);
        setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setEditRemarks('');
        setStatusFeedback({ type: 'success', message: 'Status and remarks updated.' });
      }
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Failed to update status.'
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const downloadDocument = async (studentId, docIndex, fileName) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/students/${studentId}/documents/${docIndex}?download=1`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Unable to download document.');
    }
  };

  const filtered = students.filter((s) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (s.name || '').toLowerCase().includes(term) ||
      (s.email || '').toLowerCase().includes(term) ||
      (s.phone || '').toLowerCase().includes(term) ||
      (s.Counsellor?.name || '').toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'All' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (loading) return <div className="p-8 text-slate-500">Loading students...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
          <GraduationCap className="text-blue-600" /> Students &amp; Status Tracking
        </h1>
        <p className="text-slate-500 mt-2">
          Monitor student progress, counsellor status updates, remarks history, and uploaded documents.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input
            type="text"
            placeholder="Search by student name, email, phone, or counsellor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 border border-slate-200 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="All">All Statuses</option>
          {ALL_STUDENT_STATUSES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {/* Students Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-left min-w-[920px]">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Student</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Target</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Assigned Counsellor</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Status &amp; Latest Remark</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-600">Docs</th>
              <th className="px-6 py-4 text-right text-sm font-semibold text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-6 py-12 text-center text-slate-500">
                  No students match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((s) => {
                let docs = [];
                try { docs = JSON.parse(s.documents || '[]'); } catch (e) {}
                const latestHistory = s.StatusHistories?.[0];
                const latestRemark = latestHistory?.remarks || s.notes;

                return (
                  <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{s.name}</div>
                      <div className="text-sm text-slate-500">{s.email || '-'}</div>
                      <div className="text-xs text-slate-400">{s.phone || '-'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-slate-800">{s.targetCountry || 'N/A'}</div>
                      <div className="text-xs text-slate-500">{s.targetCourse || 'N/A'}</div>
                    </td>
                    <td className="px-6 py-4">
                      {s.Counsellor ? (
                        <div>
                          <div className="text-sm font-semibold text-slate-800">{s.Counsellor.name}</div>
                          <div className="text-xs text-slate-400">{s.Counsellor.counsellorId}</div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusBadgeClass(s.status)}`}>
                        {s.status || 'New'}
                      </span>
                      {latestRemark && (
                        <p className="text-xs text-slate-600 mt-1.5 max-w-[240px] truncate" title={latestRemark}>
                          {latestRemark}
                        </p>
                      )}
                      {latestHistory && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          by {latestHistory.updatedByName} &bull; {new Date(latestHistory.createdAt).toLocaleString()}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {docs.length > 0 ? (
                        <span className="font-medium text-blue-600">{docs.length} file(s)</span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(s)}
                        className="px-3.5 py-2 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-600 text-slate-700 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 shadow-sm"
                      >
                        <Eye size={16} /> View Details
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Student Detail + Status History + Docs Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl max-h-[90vh] overflow-y-auto space-y-6"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">{selectedStudent.name}</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {selectedStudent.email || '-'} &bull; {selectedStudent.phone || '-'}
                  {selectedStudent.Counsellor ? ` • Counsellor: ${selectedStudent.Counsellor.name}` : ' • Unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div>
                <span className="text-xs text-slate-400 uppercase">Current Status</span>
                <div className="mt-1">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClass(selectedStudent.status)}`}>
                    {selectedStudent.status}
                  </span>
                </div>
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase">Target Country</span>
                <p className="font-semibold text-slate-800 text-sm mt-1">{selectedStudent.targetCountry || '-'}</p>
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase">Course</span>
                <p className="font-semibold text-slate-800 text-sm mt-1">{selectedStudent.targetCourse || '-'}</p>
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase">Intake</span>
                <p className="font-semibold text-slate-800 text-sm mt-1">{selectedStudent.intakeTerm || '-'}</p>
              </div>
            </div>

            {/* Admin Status/Remarks Quick Update */}
            <form onSubmit={handleAdminStatusSave} className="bg-blue-50/50 border border-blue-100 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-800">Update Status / Add Admin Remark</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {ALL_STUDENT_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  placeholder="Optional remark..."
                  className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {statusFeedback.message && (
                <div className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${statusFeedback.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {statusFeedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  {statusFeedback.message}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingStatus}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium inline-flex items-center gap-2"
                >
                  {savingStatus && <Loader2 size={14} className="animate-spin" />}
                  Save Status Update
                </button>
              </div>
            </form>

            {/* Documents */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
                Uploaded Documents
              </h3>
              <div className="space-y-2">
                {(() => {
                  let docs = [];
                  try { docs = JSON.parse(selectedStudent.documents || '[]'); } catch (e) {}
                  if (docs.length === 0) {
                    return <p className="text-sm text-slate-400 italic">No documents uploaded.</p>;
                  }
                  return docs.map((doc, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="flex items-center gap-2 text-slate-700 font-medium truncate min-w-0">
                        <FileText size={18} className="text-blue-500 flex-shrink-0" />
                        <span className="truncate text-sm">{doc.name}</span>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget({ studentId: selectedStudent.id, docIndex: idx, doc })}
                          className="text-xs sm:text-sm font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                        >
                          <Eye size={15} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadDocument(selectedStudent.id, idx, doc.name)}
                          className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                        >
                          <Download size={15} /> Download
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Status & Remarks History */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                <Clock size={15} /> Status &amp; Remarks History
              </h3>
              {!selectedStudent.StatusHistories || selectedStudent.StatusHistories.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-400 text-center">
                  No status updates or remarks recorded yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedStudent.StatusHistories.map((entry) => (
                    <div key={entry.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {entry.previousStatus && entry.previousStatus !== entry.newStatus && (
                            <>
                              <span className="text-xs text-slate-500 line-through">{entry.previousStatus}</span>
                              <span className="text-xs text-slate-400">&rarr;</span>
                            </>
                          )}
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClass(entry.newStatus)}`}>
                            {entry.newStatus}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500">
                          {new Date(entry.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {entry.remarks && (
                        <p className="text-sm text-slate-800 whitespace-pre-wrap mt-2">{entry.remarks}</p>
                      )}
                      <p className="text-xs text-slate-500 mt-1.5">
                        Updated by <span className="font-semibold text-slate-700">{entry.updatedByName}</span>
                        {entry.updatedByCounsellorCode ? ` (${entry.updatedByCounsellorCode})` : ''} &bull; {entry.updatedByRole}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal
        isOpen={!!previewTarget}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget?.doc?.name}
        fileName={previewTarget?.doc?.name}
        mimeType={previewTarget?.doc?.mimeType}
        fetchUrl={previewTarget ? `${API_BASE_URL}/api/admin/students/${previewTarget.studentId}/documents/${previewTarget.docIndex}` : ''}
        downloadUrl={previewTarget ? `${API_BASE_URL}/api/admin/students/${previewTarget.studentId}/documents/${previewTarget.docIndex}?download=1` : ''}
        token={token}
      />
    </div>
  );
}
