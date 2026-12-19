import React, { useState, useEffect, useRef } from 'react';
import {
  X, Download, ZoomIn, ZoomOut, RotateCcw, Maximize2, Minimize2,
  Loader2, FileWarning, FileText
} from 'lucide-react';

function getExtension(name = '') {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

export default function DocumentPreviewModal({
  isOpen,
  onClose,
  title,
  fileName,
  mimeType,
  fetchUrl,
  downloadUrl,
  token
}) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [detectedType, setDetectedType] = useState('');
  const [textContent, setTextContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !fetchUrl) return;

    let active = true;
    let createdUrl = null;

    const loadFile = async () => {
      setLoading(true);
      setError('');
      setBlobUrl(null);
      setTextContent('');
      setZoom(1);

      try {
        const res = await fetch(fetchUrl, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });

        if (!res.ok) {
          let errMsg = `Unable to load document (${res.status})`;
          try {
            const errJson = await res.json();
            if (errJson.error) errMsg = errJson.error;
          } catch (e) {}
          throw new Error(errMsg);
        }

        const headerType = res.headers.get('Content-Type') || mimeType || '';
        const blob = await res.blob();
        const effectiveType = (blob.type || headerType || '').toLowerCase();

        if (!active) return;

        setDetectedType(effectiveType);

        const ext = getExtension(fileName || title);
        const isText = effectiveType.startsWith('text/') || ['.txt', '.csv'].includes(ext);

        if (isText) {
          const txt = await blob.text();
          if (active) setTextContent(txt);
        } else {
          createdUrl = URL.createObjectURL(blob);
          if (active) setBlobUrl(createdUrl);
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load document preview');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadFile();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      active = false;
      window.removeEventListener('keydown', handleKeyDown);
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, fetchUrl, token, mimeType, fileName, title, onClose]);

  if (!isOpen) return null;

  const ext = getExtension(fileName || title);
  const isImage =
    detectedType.startsWith('image/') ||
    ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext);
  const isPdf =
    detectedType.includes('pdf') ||
    ext === '.pdf';
  const isText =
    detectedType.startsWith('text/') ||
    ['.txt', '.csv'].includes(ext);

  const handleDownload = async () => {
    try {
      const targetUrl = downloadUrl || fetchUrl;
      const res = await fetch(targetUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || title || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Unable to download file.');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch (e) {
      setIsFullscreen((prev) => !prev);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-[60]"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isFullscreen ? 'w-screen h-screen rounded-none' : 'w-full max-w-5xl h-[88vh]'
        }`}
      >
        {/* Header Toolbar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FileText size={20} className="text-blue-400 flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base truncate">
                {title || fileName || 'Document Preview'}
              </h3>
              {fileName && title && title !== fileName && (
                <p className="text-xs text-slate-400 truncate">{fileName}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {isImage && !loading && !error && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}
                  className="p-2 rounded-lg hover:bg-slate-800 text-slate-200"
                  title="Zoom Out"
                >
                  <ZoomOut size={18} />
                </button>
                <span className="text-xs font-mono text-slate-300 w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}
                  className="p-2 rounded-lg hover:bg-slate-800 text-slate-200"
                  title="Zoom In"
                >
                  <ZoomIn size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-2 rounded-lg hover:bg-slate-800 text-slate-200"
                  title="Reset Zoom"
                >
                  <RotateCcw size={17} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-200"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5"
            >
              <Download size={16} />
              Download
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-red-500/20 text-slate-300 hover:text-red-300"
              title="Close Preview"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-slate-600">
              <Loader2 size={32} className="animate-spin text-blue-600" />
              <p className="text-sm font-medium">Loading secure document preview...</p>
            </div>
          ) : error ? (
            <div className="max-w-md bg-white border border-red-200 rounded-2xl p-6 text-center shadow-sm">
              <FileWarning size={40} className="mx-auto text-red-500 mb-3" />
              <h4 className="font-bold text-slate-900 mb-1">Preview Unavailable</h4>
              <p className="text-sm text-slate-600 mb-4">{error}</p>
              <button
                type="button"
                onClick={handleDownload}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium inline-flex items-center gap-2"
              >
                <Download size={16} /> Try Downloading
              </button>
            </div>
          ) : isPdf && blobUrl ? (
            <iframe
              src={blobUrl}
              title={fileName || 'PDF Preview'}
              className="w-full h-full rounded-xl bg-white border border-slate-200 shadow-inner"
            />
          ) : isImage && blobUrl ? (
            <div className="w-full h-full overflow-auto flex items-center justify-center">
              <img
                src={blobUrl}
                alt={fileName || 'Document'}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-md transition-transform duration-150 bg-white"
              />
            </div>
          ) : isText ? (
            <pre className="w-full h-full bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-800 overflow-auto whitespace-pre-wrap font-mono">
              {textContent}
            </pre>
          ) : (
            <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
              <FileWarning size={44} className="mx-auto text-amber-500 mb-3" />
              <h4 className="text-lg font-bold text-slate-900 mb-2">
                Browser Preview Not Supported
              </h4>
              <p className="text-sm text-slate-600 mb-5">
                Inline preview is not supported for <strong>{ext || detectedType || 'this file format'}</strong>. You can download the file to open it locally.
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
              >
                <Download size={16} /> Download {fileName || 'Document'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
