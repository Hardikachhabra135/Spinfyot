import React, { useState, useEffect, useCallback } from 'react';
import {
  StickyNote, Plus, Search, Edit2, Trash2, X, Clock, Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import { useAuth } from '../App';
import { API_BASE_URL } from '../utils/api';

export default function PersonalNotes() {
  const { token } = useAuth();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchNotes = useCallback(async (searchQuery = '') => {
    setLoading(true);
    setError('');
    try {
      const qs = searchQuery.trim() ? `?search=${encodeURIComponent(searchQuery.trim())}` : '';
      const res = await fetch(`${API_BASE_URL}/api/counsellor/notes${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load personal notes');
      }
      setNotes(data.data || []);
    } catch (err) {
      setError(err.message || 'Unable to fetch personal notes.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchNotes(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, fetchNotes]);

  const openCreate = () => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setError('');
    setIsModalOpen(true);
  };

  const openEdit = (note) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Both title and content are required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const url = editingNote
        ? `${API_BASE_URL}/api/counsellor/notes/${editingNote.id}`
        : `${API_BASE_URL}/api/counsellor/notes`;
      const method = editingNote ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ title: title.trim(), content: content.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save note');
      }

      setIsModalOpen(false);
      setSuccessMsg(editingNote ? 'Note updated.' : 'Note created.');
      setTimeout(() => setSuccessMsg(''), 3000);
      fetchNotes(search);
    } catch (err) {
      setError(err.message || 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/counsellor/notes/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete note');
      }
      setDeleteTarget(null);
      setSuccessMsg('Note deleted.');
      setTimeout(() => setSuccessMsg(''), 3000);
      fetchNotes(search);
    } catch (err) {
      setError(err.message || 'Error deleting note.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <StickyNote className="text-blue-500" /> Personal Notes
          </h1>
          <p className="text-slate-500 mt-1">
            Private workspace notes visible only to your counsellor account.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-medium transition-colors flex items-center gap-2 shadow-lg shadow-blue-500/25 self-start sm:self-auto"
        >
          <Plus size={20} /> New Note
        </button>
      </div>

      {/* Search & Feedback */}
      <div className="mb-6 space-y-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search personal notes by title or content..."
            className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        {successMsg && (
          <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm flex items-center gap-2">
            <CheckCircle2 size={18} /> {successMsg}
          </div>
        )}
        {error && !isModalOpen && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle size={18} /> {error}
          </div>
        )}
      </div>

      {/* Notes Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 flex flex-col items-center gap-3">
          <Loader2 size={28} className="animate-spin text-blue-500" />
          Loading your personal notes...
        </div>
      ) : notes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <StickyNote size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-lg font-semibold text-slate-800">
            {search ? 'No matching notes found' : 'No personal notes yet'}
          </h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {search
              ? 'Try clearing or adjusting your search query.'
              : 'Keep reminders, follow-up checklists, and private counselling notes here.'}
          </p>
          {!search && (
            <button
              type="button"
              onClick={openCreate}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium inline-flex items-center gap-2"
            >
              <Plus size={18} /> Create First Note
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {notes.map((note) => {
            const createdStr = new Date(note.createdAt).toLocaleString();
            const updatedStr = new Date(note.updatedAt).toLocaleString();
            const wasEdited = note.updatedAt && note.createdAt && new Date(note.updatedAt).getTime() - new Date(note.createdAt).getTime() > 1000;

            return (
              <div
                key={note.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between hover:border-blue-200 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <h3 className="text-lg font-bold text-slate-900 break-words">{note.title}</h3>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(note)}
                        className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                        title="Edit Note"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(note)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                        title="Delete Note"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed break-words">
                    {note.content}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 text-xs text-slate-400 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Clock size={12} />
                    <span>Created: {createdStr}</span>
                  </div>
                  {wasEdited && (
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <Clock size={12} />
                      <span>Last modified: {updatedStr}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-xl w-full shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-slate-900">
                {editingNote ? 'Edit Note' : 'New Personal Note'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Visa Interview Prep Checklist"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Content *</label>
                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write your note here..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none resize-y"
                  required
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-medium flex items-center gap-2"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {editingNote ? 'Save Changes' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900 mb-2">Delete Personal Note?</h3>
            <p className="text-sm text-slate-600 mb-6">
              Are you sure you want to permanently delete <strong>&ldquo;{deleteTarget.title}&rdquo;</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-xl font-medium flex items-center gap-2"
              >
                {deleting && <Loader2 size={16} className="animate-spin" />}
                Delete Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
