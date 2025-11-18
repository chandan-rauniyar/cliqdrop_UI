import { useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';
import { getClientId } from './utils/clientId';

// Get API configuration from environment variables
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';
const API_SECRET = import.meta.env.VITE_API_SECRET || '';

const initialTextState = {
  content: '',
  expiresIn: 30,
  deleteAfterView: false,
};

const initialFileState = {
  file: null,
  expiresIn: 30,
  deleteAfterView: false,
};

// Toast Component
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      className={`fixed top-25 right-4 z-50 animate-in slide-in-from-right duration-300 rounded-lg shadow-lg px-4 py-3 min-w-[280px] max-w-md ${
        type === 'success'
          ? 'bg-emerald-500 text-white'
          : type === 'error'
          ? 'bg-red-500 text-white'
          : 'bg-blue-500 text-white'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium">{message}</p>
        <button
          onClick={onClose}
          className="text-white/80 hover:text-white transition text-lg leading-none"
          aria-label="Close"
        >
          ×
        </button>
      </div>
    </div>
  );
};

function App() {
  const [activeTab, setActiveTab] = useState('send'); // 'send' or 'get'
  const [clientId] = useState(() => getClientId()); // Client ID is now unchangeable
  
  const [textState, setTextState] = useState(initialTextState);
  const [fileState, setFileState] = useState(initialFileState);
  const [codeInput, setCodeInput] = useState('');
  
  const [generatedCode, setGeneratedCode] = useState(null); // Store generated code to display
  const [shareDetails, setShareDetails] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState(null);
  const [toast, setToast] = useState(null);

  const [loading, setLoading] = useState({
    text: false,
    file: false,
    receive: false,
    download: false,
    preview: false,
  });

  // Check if API secret is configured
  useEffect(() => {
    if (!API_SECRET) {
      setToast({ message: '⚠️ API secret not configured. Please set VITE_API_SECRET in .env file.', type: 'error' });
    }
  }, []);

  // Cleanup file preview URL on unmount
  useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  const authHeaders = useMemo(() => {
    const headers = {
      'x-client-id': clientId,
    };
    if (API_SECRET) {
      headers['x-api-secret'] = API_SECRET;
    }
    return headers;
  }, [clientId]);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
  };

  const request = useCallback(
    async (path, options = {}, { parseJson = true, expectBlob = false } = {}) => {
      if (!API_SECRET) {
        throw new Error('API secret not configured. Please set VITE_API_SECRET in .env file.');
      }

      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
          ...(options.headers ?? {}),
          ...authHeaders,
        },
      });

      if (!response.ok) {
        let errorMessage = `Request failed (${response.status})`;
        try {
          const payload = await response.json();
          if (payload?.error) errorMessage = payload.error;
        } catch {
          // ignore
        }
        throw new Error(errorMessage);
      }

      if (expectBlob) {
        return response.blob();
      }

      if (parseJson) {
        return response.json();
      }

      return response;
    },
    [authHeaders],
  );

  const handleTextShare = async (event) => {
    event.preventDefault();
    if (!textState.content.trim()) {
      showToast('Please enter text content before sharing.', 'error');
      return;
    }

    setLoading((prev) => ({ ...prev, text: true }));
    try {
      const payload = {
        content: textState.content.trim(),
        expiresIn: Number(textState.expiresIn) || 30,
        deleteAfterView: Boolean(textState.deleteAfterView),
      };

      const data = await request('/send/text', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      setGeneratedCode({
        code: data.code,
        type: 'text',
        expiresAt: data.expires_at,
      });
      setTextState(initialTextState);
      showToast('Text shared successfully!', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setLoading((prev) => ({ ...prev, text: false }));
    }
  };

  const handleFileShare = async (event) => {
    event.preventDefault();
    if (!fileState.file) {
      showToast('Please select a file to upload.', 'error');
      return;
    }

    setLoading((prev) => ({ ...prev, file: true }));
    try {
      const formData = new FormData();
      formData.append('file', fileState.file);
      formData.append('expiresIn', Number(fileState.expiresIn) || 30);
      formData.append('deleteAfterView', fileState.deleteAfterView ? 'true' : 'false');

      const data = await request('/send/file', {
        method: 'POST',
        body: formData,
      });

      setGeneratedCode({
        code: data.code,
        type: 'file',
        expiresAt: data.expires_at,
        fileName: fileState.file.name,
      });
      setFileState(initialFileState);
      showToast('File uploaded successfully!', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setLoading((prev) => ({ ...prev, file: false }));
    }
  };

  const handleReceive = async (event) => {
    event.preventDefault();
    if (!codeInput.trim()) {
      showToast('Enter a share code to retrieve.', 'error');
      return;
    }

    setLoading((prev) => ({ ...prev, receive: true }));
    setFilePreviewUrl(null);
    
    try {
      const data = await request(`/receive/${codeInput.trim()}`);
      setShareDetails(data);
      setCodeInput(''); // Clear code input automatically after successful retrieval
      showToast('Share retrieved successfully!', 'success');
      
      // If it's a file, try to load preview
      if (data.type === 'file' && data.file_info) {
        loadFilePreview(codeInput.trim(), data.file_info.mime_type);
      }
    } catch (error) {
      showToast(error.message, 'error');
      setShareDetails(null);
    } finally {
      setLoading((prev) => ({ ...prev, receive: false }));
    }
  };

  const loadFilePreview = async (code, mimeType) => {
    // Only preview images and PDFs
    const previewableTypes = ['image/', 'application/pdf'];
    const canPreview = previewableTypes.some(type => mimeType?.startsWith(type));
    
    if (!canPreview) {
      return;
    }

    setLoading((prev) => ({ ...prev, preview: true }));
    try {
      const blob = await request(`/download/${code}`, {}, { parseJson: false, expectBlob: true });
      const url = URL.createObjectURL(blob);
      setFilePreviewUrl(url);
    } catch (error) {
      console.warn('Could not load preview:', error);
    } finally {
      setLoading((prev) => ({ ...prev, preview: false }));
    }
  };

  const handleDownload = async (codeOverride) => {
    const code = codeOverride ?? codeInput.trim();
    if (!code) {
      showToast('Provide a code to download.', 'error');
      return;
    }

    setLoading((prev) => ({ ...prev, download: true }));
    try {
      const blob = await request(`/download/${code}`, {}, { parseJson: false, expectBlob: true });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = shareDetails?.file_info?.filename ?? `cliqdrop-${code}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Download started!', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setLoading((prev) => ({ ...prev, download: false }));
    }
  };

  const handleDownloadText = () => {
    if (!shareDetails || shareDetails.type !== 'text' || !shareDetails.content) {
      return;
    }

    const blob = new Blob([shareDetails.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cliqdrop-${codeInput.trim() || 'text'}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Text downloaded as .txt file!', 'success');
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      showToast('Code copied to clipboard!', 'success');
    }).catch(() => {
      showToast('Failed to copy code.', 'error');
    });
  };

  const copyTextContent = () => {
    if (!shareDetails || shareDetails.type !== 'text' || !shareDetails.content) {
      return;
    }

    navigator.clipboard.writeText(shareDetails.content).then(() => {
      showToast('Text copied to clipboard!', 'success');
    }).catch(() => {
      showToast('Failed to copy text.', 'error');
    });
  };

  const wordCount = textState.content.trim() ? textState.content.trim().split(/\s+/).length : 0;
  const wordLimitReached = wordCount > 10000;

  const isImage = shareDetails?.file_info?.mime_type?.startsWith('image/');
  const isPDF = shareDetails?.file_info?.mime_type === 'application/pdf';

  return (
    <div className="min-h-screen min-w-screen flex flex-col bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Header - Compact with navigation buttons - Mobile Friendly */}
      <header className="border-b border-white/10 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="mx-auto max-w-6xl px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-white truncate">CliqDrop</h1>
              <div className="hidden sm:block text-xs text-slate-400 whitespace-nowrap">Universal Data Transfer</div>
            </div>
            <div className="flex gap-1.5 sm:gap-2 flex-shrink-0">
              <button
                onClick={() => {
                  setActiveTab('send');
                  setGeneratedCode(null);
                  setShareDetails(null);
                  setFilePreviewUrl(null);
                }}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition ${
                  activeTab === 'send'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Send
              </button>
              <button
                onClick={() => {
                  setActiveTab('get');
                  setGeneratedCode(null);
                  setFilePreviewUrl(null);
                }}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition ${
                  activeTab === 'get'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Get
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content - Flex grow to push footer down - Mobile Responsive */}
      <main className="flex-grow mx-auto max-w-6xl w-full px-3 sm:px-4 py-4 sm:py-8">
        {/* Send Section */}
        {activeTab === 'send' && (
          <div className="space-y-4 sm:space-y-6">
            {/* Generated Code Display - Enhanced - Mobile Friendly */}
            {generatedCode && (
              <div className="rounded-xl sm:rounded-2xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 p-4 sm:p-6 shadow-lg">
                <div className="text-center">
                  <p className="text-xs sm:text-sm text-emerald-300 mb-2 sm:mb-3 font-semibold">Your Share Code</p>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 mb-3 sm:mb-4">
                    <code className="text-2xl sm:text-4xl md:text-5xl font-bold text-white font-mono tracking-wider bg-black/30 px-4 sm:px-6 py-2 sm:py-3 rounded-lg sm:rounded-xl break-all sm:break-normal">
                      {generatedCode.code}
                    </code>
                    <button
                      onClick={() => copyToClipboard(generatedCode.code)}
                      className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm font-semibold hover:bg-emerald-500/30 transition w-full sm:w-auto"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-xs text-slate-300">
                    <span>Expires: {new Date(generatedCode.expiresAt).toLocaleString()}</span>
                    {generatedCode.fileName && (
                      <span className="truncate max-w-full">File: {generatedCode.fileName}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
              {/* File Upload Form - Mobile Friendly */}
              <form onSubmit={handleFileShare} className="rounded-xl sm:rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <h2 className="text-lg sm:text-xl font-semibold text-white">Upload File</h2>
                  <span className="text-xs text-slate-400">Max 100MB</span>
                </div>
                <label
                  htmlFor="file-input"
                  className="flex min-h-[140px] sm:min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-xl sm:rounded-2xl border-2 border-dashed border-white/20 bg-slate-900/40 text-center transition hover:border-emerald-400/60 p-4 sm:p-6"
                >
                  <p className="text-xs sm:text-sm text-white mb-2 text-center break-words">
                    {fileState.file ? fileState.file.name : 'Click to select or drag & drop'}
                  </p>
                  <p className="text-xs text-slate-400">Files are stored securely until expiry</p>
                  <input
                    id="file-input"
                    type="file"
                    onChange={(e) => setFileState((prev) => ({ ...prev, file: e.target.files?.[0] ?? null }))}
                    className="hidden"
                  />
                </label>

                <div className="mt-4 sm:mt-6 grid gap-3 sm:gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-slate-400 mb-1.5 sm:mb-2 block">Expires in (minutes)</label>
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={fileState.expiresIn}
                      onChange={(e) => setFileState((prev) => ({ ...prev, expiresIn: e.target.value }))}
                      className="w-full rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2 text-sm text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex w-full items-center gap-2 rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fileState.deleteAfterView}
                        onChange={(e) => setFileState((prev) => ({ ...prev, deleteAfterView: e.target.checked }))}
                        className="size-3 sm:size-4 accent-emerald-400"
                      />
                      <span className="text-xs sm:text-sm">Delete after download</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading.file || !fileState.file}
                  className="mt-4 sm:mt-6 w-full rounded-lg sm:rounded-xl bg-emerald-500 px-4 py-2.5 sm:py-3 text-sm sm:text-base font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading.file ? 'Uploading...' : 'Generate File Code'}
                </button>
              </form>

              {/* Text Share Form - Mobile Friendly */}
              <form onSubmit={handleTextShare} className="rounded-xl sm:rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <h2 className="text-lg sm:text-xl font-semibold text-white">Share Text / Notes</h2>
                  <span className={`text-xs ${wordLimitReached ? 'text-red-300' : 'text-slate-400'}`}>
                    {wordCount}/10K
                  </span>
                </div>

                <textarea
                  value={textState.content}
                  onChange={(e) => setTextState((prev) => ({ ...prev, content: e.target.value }))}
                  className="w-full min-h-[160px] sm:min-h-[180px] rounded-xl sm:rounded-2xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2.5 sm:py-3 text-sm text-white outline-none focus:border-emerald-400 resize-none"
                  placeholder="Enter your text message, note, or credentials..."
                />

                <div className="mt-4 sm:mt-6 grid gap-3 sm:gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-slate-400 mb-1.5 sm:mb-2 block">Expires in (minutes)</label>
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={textState.expiresIn}
                      onChange={(e) => setTextState((prev) => ({ ...prev, expiresIn: e.target.value }))}
                      className="w-full rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2 text-sm text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex w-full items-center gap-2 rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={textState.deleteAfterView}
                        onChange={(e) => setTextState((prev) => ({ ...prev, deleteAfterView: e.target.checked }))}
                        className="size-3 sm:size-4 accent-emerald-400"
                      />
                      <span className="text-xs sm:text-sm">Delete after view</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading.text || wordLimitReached || !textState.content.trim()}
                  className="mt-4 sm:mt-6 w-full rounded-lg sm:rounded-xl bg-emerald-500 px-4 py-2.5 sm:py-3 text-sm sm:text-base font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading.text ? 'Sharing...' : 'Generate Text Code'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Get Section - Mobile Friendly */}
        {activeTab === 'get' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="rounded-xl sm:rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
              <h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">Retrieve or Download</h2>
              <p className="text-xs sm:text-sm text-slate-400 mb-4 sm:mb-6">Enter a code to preview content or download files</p>
              
              <form onSubmit={handleReceive} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                <input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 px-3 sm:px-4 py-2.5 sm:py-3 text-base sm:text-lg text-white font-mono outline-none focus:border-emerald-400 text-center tracking-wider"
                  placeholder="Enter 6-character code"
                  maxLength={6}
                />
                <button
                  type="submit"
                  disabled={loading.receive || !codeInput.trim()}
                  className="rounded-lg sm:rounded-xl bg-emerald-500 px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading.receive ? 'Fetching...' : 'Get Details'}
                </button>
              </form>
            </div>

            {/* Share Details Display - Enhanced with preview and actions - Mobile Friendly */}
            {shareDetails && (
              <div className="rounded-xl sm:rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-3 sm:mb-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-emerald-300 mb-1">Share Type</p>
                    <h3 className="text-xl sm:text-2xl font-bold text-white">{shareDetails.type.toUpperCase()}</h3>
                  </div>
                  <div className="text-left sm:text-right text-xs sm:text-sm text-slate-300">
                    <p>Expires: {new Date(shareDetails.expires_at).toLocaleString()}</p>
                    <p>Views: {shareDetails.view_count}</p>
                  </div>
                </div>

                {shareDetails.type === 'text' && (
                  <div className="space-y-3 sm:space-y-4">
                    <div className="rounded-lg sm:rounded-xl border border-white/5 bg-slate-900/60 p-3 sm:p-4 text-sm text-white whitespace-pre-wrap max-h-[400px] overflow-y-auto">
                      {shareDetails.content}
                    </div>
                    <div className="flex flex-wrap gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={copyTextContent}
                        className="flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm font-semibold hover:bg-emerald-500/30 transition"
                      >
                        Copy Text
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadText}
                        className="flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg bg-blue-500/20 border border-blue-500/50 text-blue-200 text-xs sm:text-sm font-semibold hover:bg-blue-500/30 transition"
                      >
                        Download .txt
                      </button>
                    </div>
                  </div>
                )}

                {shareDetails.type === 'file' && (
                  <div className="space-y-3 sm:space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                      <div className="text-xs sm:text-sm text-slate-300">
                        <p className="font-semibold text-white text-sm sm:text-base">Filename: {shareDetails.file_info.filename}</p>
                        <p>Size: {shareDetails.file_info.size_mb} MB</p>
                        <p className="truncate">Type: {shareDetails.file_info.mime_type}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownload(shareDetails.code || codeInput)}
                        disabled={loading.download}
                        className="w-full sm:w-auto rounded-lg sm:rounded-xl bg-emerald-500 px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {loading.download ? 'Downloading...' : 'Download File'}
                      </button>
                    </div>

                    {/* File Preview - Mobile Friendly */}
                    {loading.preview && (
                      <div className="rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 p-6 sm:p-8 text-center">
                        <p className="text-slate-400 text-sm">Loading preview...</p>
                      </div>
                    )}

                    {filePreviewUrl && isImage && (
                      <div className="rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 p-3 sm:p-4">
                        <p className="text-xs text-slate-400 mb-2 sm:mb-3 font-semibold">Image Preview</p>
                        <div className="rounded-lg overflow-hidden bg-black/30">
                          <img
                            src={filePreviewUrl}
                            alt={shareDetails.file_info.filename}
                            className="w-full h-auto max-h-[300px] sm:max-h-[500px] object-contain"
                          />
                        </div>
                      </div>
                    )}

                    {filePreviewUrl && isPDF && (
                      <div className="rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 p-3 sm:p-4">
                        <p className="text-xs text-slate-400 mb-2 sm:mb-3 font-semibold">PDF Preview</p>
                        <div className="rounded-lg overflow-hidden bg-black/30" style={{ height: '400px', maxHeight: '60vh' }}>
                          <iframe
                            src={filePreviewUrl}
                            className="w-full h-full border-0"
                            title="PDF Preview"
                          />
                        </div>
                      </div>
                    )}

                    {shareDetails.file_info && !isImage && !isPDF && !loading.preview && (
                      <div className="rounded-lg sm:rounded-xl border border-white/10 bg-slate-900/60 p-4 text-center">
                        <p className="text-slate-400 text-xs sm:text-sm">Preview not available for this file type</p>
                        <p className="text-xs text-slate-500 mt-1">Click download to view the file</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer - Always at bottom - Mobile Friendly */}
      <footer className="border-t border-white/10 bg-slate-900/50 mt-auto">
        <div className="mx-auto max-w-6xl px-3 sm:px-4 py-4 sm:py-6 text-center text-xs text-slate-400">
          CliqDrop · Secure File & Text Sharing · {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}

export default App;
