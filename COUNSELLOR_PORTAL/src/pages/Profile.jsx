import React, { useState, useEffect } from 'react';
import {
  User, Mail, Phone, Briefcase, FileText, Eye, Download, FolderLock, Calendar, Loader2
} from 'lucide-react';
import { useAuth } from '../App';
import { API_BASE_URL } from '../utils/api';
import DocumentPreviewModal from '../components/DocumentPreviewModal';

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatFileType(mimeType = '', originalName = '') {
  const extIdx = originalName.lastIndexOf('.');
  if (extIdx >= 0) return originalName.slice(extIdx + 1).toUpperCase();
  if (mimeType.includes('/')) return mimeType.split('/')[1].toUpperCase();
  return 'FILE';
}

export default function Profile() {
  const { token } = useAuth();
  const [profile, setProfile] = useState(null);
  const [sharedDocs, setSharedDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    const fetchProfileAndDocs = async () => {
      try {
        const [profRes, docsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/counsellor/profile`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch(`${API_BASE_URL}/api/counsellor/shared-documents`, {
            headers: { Authorization: `Bearer ${token}` }
          })
        ]);

        const profData = await profRes.json();
        if (profData.success) {
          setProfile(profData.data);
        }

        const docsData = await docsRes.json();
        if (docsData.success) {
          setSharedDocs(docsData.data || []);
        } else {
          setDocsError(docsData.error || 'Unable to load shared documents.');
        }
      } catch (error) {
        console.error(error);
        setDocsError('Failed to connect while loading shared documents.');
      } finally {
        setLoading(false);
        setLoadingDocs(false);
      }
    };
    fetchProfileAndDocs();
  }, [token]);

  const handleDownloadSharedDoc = async (doc) => {
    setDownloadingId(doc.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/counsellor/shared-documents/${doc.id}/file?download=1`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to download shared document');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName || doc.title || 'shared-document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) return <div className="p-8 text-center">Loading...</div>;
  if (!profile) return <div className="p-8 text-center">Profile not found.</div>;

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
          <User className="text-blue-500" /> My Profile
        </h1>
      </div>

      {/* Profile Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8 border-b border-slate-100 flex items-center gap-6">
          <div className="w-24 h-24 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-4xl font-bold">
            {profile.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{profile.name}</h2>
            <p className="text-slate-500 flex items-center gap-2 mt-1">
              <Briefcase size={16} /> {profile.counsellorId}
            </p>
          </div>
        </div>

        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Contact Information</h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3 text-slate-700">
                <Mail className="text-slate-400" size={20} />
                <span>{profile.email}</span>
              </div>
              <div className="flex items-center gap-3 text-slate-700">
                <Phone className="text-slate-400" size={20} />
                <span>{profile.phone || 'Not provided'}</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Professional Details</h3>
            <div className="space-y-4">
              <div>
                <span className="block text-sm text-slate-500">Specialization</span>
                <span className="font-medium text-slate-900">{profile.specialization || '-'}</span>
              </div>
              <div>
                <span className="block text-sm text-slate-500">Account Status</span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 mt-1">
                  {profile.status}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Biography</h3>
            <p className="text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
              {profile.bio || 'No biography provided.'}
            </p>
          </div>
        </div>
      </div>

      {/* Shared Documents Section (Admin -> Counsellor) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
              <FolderLock className="text-indigo-600" size={22} /> Shared Documents
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Official documents shared directly with you by the Admin team (separate from student files).
            </p>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            Admin Shared &bull; {sharedDocs.length}
          </span>
        </div>

        <div className="p-6 sm:p-8">
          {loadingDocs ? (
            <div className="py-8 text-center text-slate-500 flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading shared documents...
            </div>
          ) : docsError ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {docsError}
            </div>
          ) : sharedDocs.length === 0 ? (
            <div className="py-10 text-center bg-slate-50 rounded-xl border border-slate-100">
              <FileText size={36} className="mx-auto text-slate-300 mb-2" />
              <p className="text-slate-600 font-medium">No documents have been shared with you yet.</p>
              <p className="text-xs text-slate-400 mt-1">Documents shared by an administrator will appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sharedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText size={18} className="text-indigo-600 flex-shrink-0" />
                      <h3 className="font-semibold text-slate-900 truncate">{doc.title}</h3>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-700">
                        {formatFileType(doc.mimeType, doc.originalName)}
                      </span>
                      {doc.fileSize ? (
                        <span className="text-xs text-slate-400">{formatFileSize(doc.fileSize)}</span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{doc.originalName}</p>
                    {doc.description && (
                      <p className="text-sm text-slate-600 mt-1">{doc.description}</p>
                    )}
                    <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
                      <Calendar size={12} />
                      <span>Shared on {new Date(doc.createdAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="px-3.5 py-2 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 text-slate-700 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Eye size={16} /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSharedDoc(doc)}
                      disabled={downloadingId === doc.id}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-sm font-medium inline-flex items-center gap-1.5 shadow-sm"
                    >
                      {downloadingId === doc.id ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DocumentPreviewModal
        isOpen={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title}
        fileName={previewDoc?.originalName}
        mimeType={previewDoc?.mimeType}
        fetchUrl={previewDoc ? `${API_BASE_URL}/api/counsellor/shared-documents/${previewDoc.id}/file` : ''}
        downloadUrl={previewDoc ? `${API_BASE_URL}/api/counsellor/shared-documents/${previewDoc.id}/file?download=1` : ''}
        token={token}
      />
    </div>
  );
}
