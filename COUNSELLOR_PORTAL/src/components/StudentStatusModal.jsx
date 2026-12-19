import React, { useState, useEffect } from 'react';
import { X, Clock, CheckCircle2, AlertCircle, Loader2, MessageSquarePlus } from 'lucide-react';
import { API_BASE_URL } from '../utils/api';
import { ALL_STUDENT_STATUSES, ENROLLED_STAGE_STATUSES, getStatusBadgeClass } from '../constants/statuses';

export default function StudentStatusModal({
  isOpen,
  onClose,
  student,
  token,
  onUpdated,
  enrolledOnly = false
}) {
  const [status, setStatus] = useState('Enrolled');
  const [remarks, setRemarks] = useState('');
  const [histories, setHistories] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const statusOptions = enrolledOnly ? ENROLLED_STAGE_STATUSES : ALL_STUDENT_STATUSES;

  useEffect(() => {
    if (!isOpen || !student) return;
    setStatus(student.status || 'New');
    setRemarks('');
    setFeedback({ type: '', message: '' });
    setHistories(Array.isArray(student.StatusHistories) ? student.StatusHistories : []);

    const fetchHistory = async () => {
      setLoadingHistory(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/counsellor/students/${student.id}/history`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          setHistories(data.data || []);
        }
      } catch (err) {
        console.error('Failed to fetch status history:', err);
      } finally {
        setLoadingHistory(false);
      }
    };

    fetchHistory();
  }, [isOpen, student, token]);

  if (!isOpen || !student) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    const trimmedRemarks = remarks.trim();
    if (status === student.status && !trimmedRemarks) {
      setFeedback({
        type: 'error',
        message: 'Please select a new status or enter a remark before saving.'
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/counsellor/students/${student.id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status, remarks: trimmedRemarks })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update student status');
      }

      setHistories(data.data?.StatusHistories || []);
      setRemarks('');
      setFeedback({ type: 'success', message: 'Status and remarks saved successfully.' });
      if (onUpdated) onUpdated(data.data);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to save status update.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <MessageSquarePlus className="text-blue-600" size={24} />
              Student Status &amp; Remarks
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {student.name} &bull; {student.email || student.phone || 'No contact'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mb-8">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Student Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-4 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {!statusOptions.includes(status) && (
                <option value={status}>{status}</option>
              )}
              {statusOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Remarks / Update Note
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add remarks about document verification, application progress, visa milestones, or follow-ups..."
              className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none resize-y"
            />
          </div>

          {feedback.message && (
            <div
              className={`p-3 rounded-xl text-sm flex items-center gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-medium"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-medium flex items-center gap-2 shadow-sm"
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              Save Update
            </button>
          </div>
        </form>

        {/* Status & Remarks Audit History */}
        <div className="border-t border-slate-200 pt-6">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4 flex items-center gap-2">
            <Clock size={16} /> Status &amp; Remarks History
          </h3>

          {loadingHistory && histories.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-sm">Loading history...</div>
          ) : histories.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-sm bg-slate-50 rounded-xl border border-slate-100">
              No status updates or remarks recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {histories.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200/80"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {entry.previousStatus && entry.previousStatus !== entry.newStatus && (
                        <>
                          <span className="text-xs font-medium text-slate-500 line-through">
                            {entry.previousStatus}
                          </span>
                          <span className="text-xs text-slate-400">&rarr;</span>
                        </>
                      )}
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClass(entry.newStatus)}`}
                      >
                        {entry.newStatus}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {entry.remarks && (
                    <p className="text-sm text-slate-800 whitespace-pre-wrap mt-2">
                      {entry.remarks}
                    </p>
                  )}

                  <p className="text-xs text-slate-500 mt-2">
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
  );
}
