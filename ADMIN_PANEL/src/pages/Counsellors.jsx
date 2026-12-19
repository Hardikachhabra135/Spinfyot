import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase, Plus, Copy, Trash2, Power, Search, Key, FileUp, Eye, Download,
  ShieldOff, FolderLock, X, Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import api, { API_BASE_URL } from '../utils/api';
import { useAuth } from '../App';
import DocumentPreviewModal from '../components/DocumentPreviewModal';

export default function Counsellors() {
  const { token } = useAuth();
  const [counsellors, setCounsellors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    counsellorId: '',
    email: '',
    phone: '',
    password: '',
    specialization: '',
    bio: ''
  });

  // Shared Documents state
  const [sharedDocs, setSharedDocs] = useState([]);
  const [loadingSharedDocs, setLoadingSharedDocs] = useState(true);
  const [docCounsellorFilter, setDocCounsellorFilter] = useState('All');
  const [includeRevoked, setIncludeRevoked] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareCounsellorId, setShareCounsellorId] = useState('');
  const [shareTitle, setShareTitle] = useState('');
  const [shareDescription, setShareDescription] = useState('');
  const [shareFile, setShareFile] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState({ type: '', message: '' });
  const [previewDoc, setPreviewDoc] = useState(null);

  const fetchCounsellors = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/counsellors', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setCounsellors(res.data.data || []);
      }
    } catch (error) {
      console.error(error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        alert('Your session has expired or is invalid. Please log out and log back in.');
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchSharedDocs = useCallback(async () => {
    setLoadingSharedDocs(true);
    try {
      const params = new URLSearchParams();
      if (docCounsellorFilter !== 'All') params.set('counsellorId', docCounsellorFilter);
      if (includeRevoked) params.set('includeRevoked', 'true');
      const res = await api.get(`/api/admin/shared-documents?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setSharedDocs(res.data.data || []);
      }
    } catch (error) {
      console.error('Error loading shared docs:', error);
    } finally {
      setLoadingSharedDocs(false);
    }
  }, [token, docCounsellorFilter, includeRevoked]);

  useEffect(() => {
    fetchCounsellors();
  }, [fetchCounsellors]);

  useEffect(() => {
    fetchSharedDocs();
  }, [fetchSharedDocs]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/admin/counsellors', formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setIsCreateModalOpen(false);
        setFormData({ name: '', counsellorId: '', email: '', phone: '', password: '', specialization: '', bio: '' });
        fetchCounsellors();
      }
    } catch (error) {
      console.error(error);
      alert(error.response?.data?.error || 'Failed to create counsellor');
    }
  };

  const toggleStatus = async (id, currentStatus) => {
    try {
      const newStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
      await api.put(`/api/admin/counsellors/${id}/status`, { status: newStatus }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchCounsellors();
    } catch (error) {
      console.error(error);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete counsellor? Are you sure you want to completely remove this counsellor?')) return;
    try {
      await api.delete(`/api/admin/counsellors/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchCounsellors();
    } catch (error) {
      console.error(error);
    }
  };

  const resetPassword = async (id) => {
    const newPassword = window.prompt('Enter new password for counsellor:');
    if (!newPassword) return;

    try {
      const res = await api.put(`/api/admin/counsellors/${id}/reset-password`, { password: newPassword }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        alert('Password reset successfully.');
      }
    } catch (error) {
      console.error(error);
      alert(error.response?.data?.error || 'Failed to reset password');
    }
  };

  const copyToClipboard = (slug) => {
    const defaultPortalUrl = window.location.hostname.includes('localhost')
      ? 'http://localhost:5175'
      : 'https://counsellor-portal-ketan.vercel.app';
    const baseUrl = import.meta.env.VITE_COUNSELLOR_PORTAL_URL || defaultPortalUrl;
    const url = `${baseUrl}/c/${slug}`;
    navigator.clipboard.writeText(url);
    alert(`Counsellor portal link copied:\n${url}`);
  };

  const openShareModal = (counsellorId = '') => {
    setShareCounsellorId(counsellorId ? String(counsellorId) : '');
    setShareTitle('');
    setShareDescription('');
    setShareFile(null);
    setShareFeedback({ type: '', message: '' });
    setIsShareModalOpen(true);
  };

  const handleShareSubmit = async (e) => {
    e.preventDefault();
    setShareFeedback({ type: '', message: '' });
    if (!shareCounsellorId) {
      setShareFeedback({ type: 'error', message: 'Please select a counsellor.' });
      return;
    }
    if (!shareFile) {
      setShareFeedback({ type: 'error', message: 'Please choose a document to upload.' });
      return;
    }

    setSharing(true);
    try {
      const payload = new FormData();
      payload.append('counsellorId', shareCounsellorId);
      if (shareTitle.trim()) payload.append('title', shareTitle.trim());
      if (shareDescription.trim()) payload.append('description', shareDescription.trim());
      payload.append('document', shareFile);

      const res = await api.post('/api/admin/shared-documents', payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data.success) {
        setIsShareModalOpen(false);
        setShareFeedback({ type: 'success', message: 'Document shared with counsellor successfully.' });
        setTimeout(() => setShareFeedback({ type: '', message: '' }), 4000);
        fetchSharedDocs();
      }
    } catch (err) {
      setShareFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Failed to share document.'
      });
    } finally {
      setSharing(false);
    }
  };

  const handleRevokeDoc = async (doc) => {
    if (!window.confirm(`Revoke access to "${doc.title}" for ${doc.Counsellor?.name || 'this counsellor'}?`)) return;
    try {
      const res = await api.delete(`/api/admin/shared-documents/${doc.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setShareFeedback({ type: 'success', message: `Access revoked for "${doc.title}".` });
        setTimeout(() => setShareFeedback({ type: '', message: '' }), 4000);
        fetchSharedDocs();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to revoke document access.');
    }
  };

  const handleDownloadSharedDoc = async (doc) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/shared-documents/${doc.id}/file?download=1`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName || doc.title || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Unable to download document.');
    }
  };

  const filteredCounsellors = counsellors.filter((c) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.counsellorId.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return <div className="p-8 text-center text-slate-500">Loading...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
              <Briefcase className="text-blue-500" /> Counsellors
            </h1>
            <p className="text-slate-500 mt-2">Create, manage, and securely share documents with SpinFyot counsellors.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => openShareModal('')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl font-medium transition-colors flex items-center gap-2 shadow-lg shadow-indigo-500/25"
            >
              <FileUp size={20} />
              Share Document
            </button>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-medium transition-colors flex items-center gap-2 shadow-lg shadow-blue-500/30"
            >
              <Plus size={20} />
              Add New Counsellor
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex justify-between items-center">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
              <input
                type="text"
                placeholder="Search counsellors by name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-600">Name / ID</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-600">Contact</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-600">Leads</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-600">Appointments</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-600">Status</th>
                  <th className="px-6 py-4 text-right text-sm font-semibold text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCounsellors.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center text-slate-500">
                      No counsellors found.
                    </td>
                  </tr>
                ) : (
                  filteredCounsellors.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="text-sm text-slate-500 mt-1">{c.counsellorId}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-slate-700">{c.email}</div>
                        <div className="text-sm text-slate-500">{c.phone || '-'}</div>
                      </td>
                      <td className="px-6 py-4 text-center font-medium text-slate-700">
                        {c.leads}
                      </td>
                      <td className="px-6 py-4 text-center font-medium text-slate-700">
                        {c.appointments}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                          c.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openShareModal(c.id)}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Share Document with Counsellor"
                          >
                            <FileUp size={18} />
                          </button>
                          <button
                            onClick={() => copyToClipboard(c.slug)}
                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Copy Portal Link"
                          >
                            <Copy size={18} />
                          </button>
                          <button
                            onClick={() => resetPassword(c.id)}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Reset Password"
                          >
                            <Key size={18} />
                          </button>
                          <button
                            onClick={() => toggleStatus(c.id, c.status)}
                            className={`p-2 rounded-lg transition-colors ${
                              c.status === 'Active'
                                ? 'text-green-600 hover:bg-green-50'
                                : 'text-slate-400 hover:bg-slate-100'
                            }`}
                            title={c.status === 'Active' ? 'Disable Account' : 'Enable Account'}
                          >
                            <Power size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(c.id)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete Counsellor"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Shared Documents Management Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
              <FolderLock className="text-indigo-600" size={22} /> Shared Documents (Admin &rarr; Counsellors)
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Manage documents shared directly with individual counsellors. Each file is restricted to its assigned counsellor.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={docCounsellorFilter}
              onChange={(e) => setDocCounsellorFilter(e.target.value)}
              className="px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="All">All Counsellors</option>
              {counsellors.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.counsellorId})</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRevoked}
                onChange={(e) => setIncludeRevoked(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Show Revoked</span>
            </label>
          </div>
        </div>

        {shareFeedback.message && !isShareModalOpen && (
          <div className={`m-4 p-3 rounded-xl text-sm flex items-center gap-2 border ${
            shareFeedback.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}>
            {shareFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{shareFeedback.message}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[800px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3.5 text-sm font-semibold text-slate-600">Document</th>
                <th className="px-6 py-3.5 text-sm font-semibold text-slate-600">Counsellor</th>
                <th className="px-6 py-3.5 text-sm font-semibold text-slate-600">Shared On</th>
                <th className="px-6 py-3.5 text-sm font-semibold text-slate-600">Access</th>
                <th className="px-6 py-3.5 text-right text-sm font-semibold text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingSharedDocs ? (
                <tr>
                  <td colSpan="5" className="px-6 py-10 text-center text-slate-500">Loading shared documents...</td>
                </tr>
              ) : sharedDocs.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-10 text-center text-slate-500">
                    No shared documents found. Click &ldquo;Share Document&rdquo; to send a document to a counsellor.
                  </td>
                </tr>
              ) : (
                sharedDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/50">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{doc.title}</div>
                      <div className="text-xs text-slate-500">{doc.originalName}</div>
                      {doc.description && (
                        <div className="text-xs text-slate-600 mt-1 max-w-md">{doc.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-800">{doc.Counsellor?.name || `Counsellor #${doc.counsellorId}`}</div>
                      <div className="text-xs text-slate-400">{doc.Counsellor?.counsellorId || ''}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                      {new Date(doc.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      {doc.isRevoked ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">
                          Revoked
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          title="Preview"
                        >
                          <Eye size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSharedDoc(doc)}
                          className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Download"
                        >
                          <Download size={17} />
                        </button>
                        {!doc.isRevoked && (
                          <button
                            type="button"
                            onClick={() => handleRevokeDoc(doc)}
                            className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg inline-flex items-center gap-1"
                            title="Revoke Counsellor Access"
                          >
                            <ShieldOff size={14} /> Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Counsellor Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-8 max-w-xl w-full shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-slate-900 mb-6">Add New Counsellor</h2>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Counsellor Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Counsellor ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. COUN001"
                    value={formData.counsellorId}
                    onChange={(e) => setFormData({ ...formData, counsellorId: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Initial Password *</label>
                <input
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Specialization</label>
                <input
                  type="text"
                  placeholder="e.g. UK Admissions, Test Prep"
                  value={formData.specialization}
                  onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-6 py-2.5 text-slate-600 hover:bg-slate-50 font-medium rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors shadow-lg shadow-blue-500/30"
                >
                  Create Counsellor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Document Modal */}
      {isShareModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => !sharing && setIsShareModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <FileUp className="text-indigo-600" size={22} /> Share Document with Counsellor
              </h2>
              <button
                type="button"
                onClick={() => !sharing && setIsShareModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleShareSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Select Counsellor *</label>
                <select
                  value={shareCounsellorId}
                  onChange={(e) => setShareCounsellorId(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">Choose a counsellor...</option>
                  {counsellors.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.counsellorId})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Document Title (Optional)</label>
                <input
                  type="text"
                  value={shareTitle}
                  onChange={(e) => setShareTitle(e.target.value)}
                  placeholder="Defaults to uploaded filename"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description (Optional)</label>
                <textarea
                  rows={3}
                  value={shareDescription}
                  onChange={(e) => setShareDescription(e.target.value)}
                  placeholder="Add notes or instructions for the counsellor..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-y"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Select File *</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                  onChange={(e) => setShareFile(e.target.files?.[0] || null)}
                  required
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
                <p className="text-xs text-slate-400 mt-1">Allowed: PDF, images, Word, Excel, PowerPoint, TXT, CSV (max 15 MB)</p>
              </div>

              {shareFeedback.message && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {shareFeedback.message}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  disabled={sharing}
                  className="px-5 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sharing}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-medium flex items-center gap-2"
                >
                  {sharing && <Loader2 size={16} className="animate-spin" />}
                  Upload &amp; Share
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentPreviewModal
        isOpen={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title}
        fileName={previewDoc?.originalName}
        mimeType={previewDoc?.mimeType}
        fetchUrl={previewDoc ? `${API_BASE_URL}/api/admin/shared-documents/${previewDoc.id}/file` : ''}
        downloadUrl={previewDoc ? `${API_BASE_URL}/api/admin/shared-documents/${previewDoc.id}/file?download=1` : ''}
        token={token}
      />
    </div>
  );
}
