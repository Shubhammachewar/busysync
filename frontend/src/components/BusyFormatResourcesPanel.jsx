/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, Receipt, Truck, Tag, BookOpen, Layers, 
  Upload, Download, Trash2, Eye, Plus, Search, 
  Folder, FolderOpen, RefreshCw, CheckCircle2, 
  Copy, ExternalLink, AlertCircle, X, Edit3, Archive,
  Info, Sparkles, FileCode, HardDrive, Clipboard, 
  Check, Save, FilePlus, ChevronRight, Settings2, Database, Package
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function BusyFormatResourcesPanel() {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState({ totalFiles: 0, totalCategories: 0, totalBytes: 0, detectedBusyFormatDir: 'C:\\BusyWin\\Format' });
  const [activeCategoryId, setActiveCategoryId] = useState('invoice_formats');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Creation Mode: 'paste' (Direct Text & Header) or 'upload' (File upload)
  const [creationMode, setCreationMode] = useState('paste');

  // Direct Paste & Code Editor State
  const [pasteHeader, setPasteHeader] = useState('');
  const [pasteFilename, setPasteFilename] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [pasteDesc, setPasteDesc] = useState('');
  const [pasteVersion, setPasteVersion] = useState('v1.0');
  const [savingPaste, setSavingPaste] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // File Upload State
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadVersion, setUploadVersion] = useState('v1.0');
  const fileInputRef = useRef(null);

  // Modals & Popups
  const [previewModalFile, setPreviewModalFile] = useState(null);
  const [previewContent, setPreviewContent] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewIsBinary, setPreviewIsBinary] = useState(false);
  const [previewCopied, setPreviewCopied] = useState(false);

  // Category Management State
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatColor, setNewCatColor] = useState('#3b82f6');
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Rename Category State
  const [editingCategory, setEditingCategory] = useState(null);
  const [renameCatName, setRenameCatName] = useState('');
  const [renameCatDesc, setRenameCatDesc] = useState('');
  const [renameCatColor, setRenameCatColor] = useState('#3b82f6');
  const [savingCatRename, setSavingCatRename] = useState(false);

  // File Edit State
  const [editingFile, setEditingFile] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCatId, setEditCatId] = useState('');
  const [updatingFile, setUpdatingFile] = useState(false);

  // Copy tracking for file cards
  const [copiedFileId, setCopiedFileId] = useState(null);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const host = typeof window !== 'undefined' ? (window.location.hostname || 'localhost') : 'localhost';
  const apiBase = '/api/resources/busy-formats';

  const fetchResources = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      let res = await fetch(apiBase, { headers: getAuthHeaders() }).catch(() => null);
      if (!res || !res.ok) {
        res = await fetch(`http://${host}:3001/api/resources/busy-formats`, { headers: getAuthHeaders() }).catch(() => null);
      }
      if (res && res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
        setFiles(data.files || []);
        setStats(data.stats || {});
        if (!activeCategoryId && data.categories?.length > 0) {
          setActiveCategoryId(data.categories[0].id);
        }
      } else {
        if (!silent) toast.error('Failed to load formatting resources.');
      }
    } catch (err) {
      console.error('Error fetching resources:', err);
      if (!silent) toast.error('Network error loading formats: ' + err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchResources();
  }, []);

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getCategoryIcon = (iconName, size = 18, color = 'currentColor') => {
    switch (iconName) {
      case 'FileText': return <FileText size={size} color={color} />;
      case 'Receipt': return <Receipt size={size} color={color} />;
      case 'Truck': return <Truck size={size} color={color} />;
      case 'Tag': return <Tag size={size} color={color} />;
      case 'BookOpen': return <BookOpen size={size} color={color} />;
      case 'Layers': return <Layers size={size} color={color} />;
      default: return <Folder size={size} color={color} />;
    }
  };

  // ── PASTE & DIRECT SAVE HANDLERS ──
  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        toast.error('Clipboard is empty or does not contain text.');
        return;
      }
      setPasteContent(text);
      if (!pasteHeader) {
        // Try to guess a header from the first line if it looks like a header/name
        const firstLine = text.trim().split('\n')[0].replace(/[;#[\]]/g, '').trim();
        if (firstLine && firstLine.length < 40) {
          setPasteHeader(firstLine);
          setPasteFilename(firstLine.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.fmt');
        }
      }
      toast.success('Pasted from clipboard!');
    } catch (_) {
      toast.error('Unable to access clipboard. Please press Ctrl+V directly into the text field.');
    }
  };

  const handleCopyPasteContent = () => {
    if (!pasteContent.trim()) {
      toast.error('Nothing to copy. Please enter or paste some format text first.');
      return;
    }
    navigator.clipboard.writeText(pasteContent);
    setCopiedSnippet(true);
    toast.success('Format text copied to clipboard!');
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  const handleSavePasteSnippet = async (e) => {
    e.preventDefault();
    if (!pasteContent.trim()) {
      toast.error('Please enter or paste the formatting code/content.');
      return;
    }

    try {
      setSavingPaste(true);
      const res = await fetch(`${apiBase}/paste`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: activeCategoryId,
          header: pasteHeader.trim() || 'Custom Busy Format',
          filename: pasteFilename.trim() || ((pasteHeader || 'format').toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.fmt'),
          content: pasteContent,
          description: pasteDesc.trim(),
          version: pasteVersion.trim() || 'v1.0'
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Format saved successfully!');
        setPasteHeader('');
        setPasteFilename('');
        setPasteContent('');
        setPasteDesc('');
        await fetchResources(true);
      } else {
        toast.error(data.error || 'Failed to save format snippet.');
      }
    } catch (err) {
      toast.error('Save error: ' + err.message);
    } finally {
      setSavingPaste(false);
    }
  };

  // ── QUICK COPY FILE CONTENT DIRECTLY INTO SYSTEM ──
  const handleCopyFileContent = async (file) => {
    try {
      setCopiedFileId(file.id);
      const res = await fetch(`${apiBase}/preview/${file.id}`);
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.isBinary) {
          toast.error('This is a binary format file (.fmt/.dat). Download the file instead to use in Busy.');
        } else {
          await navigator.clipboard.writeText(data.content);
          toast.success(`Copied "${file.originalName}" content to system clipboard!`);
        }
      } else {
        toast.error('Failed to load file content.');
      }
    } catch (err) {
      toast.error('Clipboard copy error: ' + err.message);
    } finally {
      setTimeout(() => setCopiedFileId(null), 2500);
    }
  };

  // ── FILE UPLOAD HANDLERS ──
  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) {
      setUploadFiles(prev => [...prev, ...selected]);
    }
  };

  const removeSelectedUploadFile = (index) => {
    setUploadFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUploadSubmit = async () => {
    if (uploadFiles.length === 0) {
      toast.error('Please select at least one format file to upload.');
      return;
    }

    try {
      setUploading(true);
      const formData = new FormData();
      uploadFiles.forEach(f => formData.append('files', f));
      formData.append('category', activeCategoryId);
      formData.append('description', uploadDesc);
      formData.append('version', uploadVersion);

      const res = await fetch(`${apiBase}/upload`, {
        method: 'POST',
        body: formData
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Files uploaded successfully!');
        setUploadFiles([]);
        setUploadDesc('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        await fetchResources(true);
      } else {
        toast.error(data.error || 'Failed to upload format files.');
      }
    } catch (err) {
      toast.error('Upload error: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  // ── DELETE FILE HANDLER ──
  const handleDeleteFile = async (fileId, fileName) => {
    if (!window.confirm(`Are you sure you want to delete "${fileName}"? This cannot be undone.`)) {
      return;
    }
    try {
      const res = await fetch(`${apiBase}/${fileId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Format file deleted.');
        setFiles(prev => prev.filter(f => f.id !== fileId));
      } else {
        toast.error(data.error || 'Failed to delete file.');
      }
    } catch (err) {
      toast.error('Delete error: ' + err.message);
    }
  };

  // ── PREVIEW MODAL HANDLER ──
  const handleOpenPreview = async (file) => {
    setPreviewModalFile(file);
    setPreviewLoading(true);
    setPreviewContent('');
    setPreviewIsBinary(false);
    setPreviewCopied(false);
    try {
      const res = await fetch(`${apiBase}/preview/${file.id}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setPreviewContent(data.content || '');
        setPreviewIsBinary(data.isBinary);
      } else {
        setPreviewContent('Unable to preview: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      setPreviewContent('Preview error: ' + err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // ── CATEGORY (FOLDER) CREATE, RENAME & DELETE ──
  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      toast.error('Category / folder name is required.');
      return;
    }
    try {
      setCreatingCategory(true);
      const res = await fetch(`${apiBase}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim(),
          color: newCatColor
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Folder created!');
        setShowAddCategoryModal(false);
        setNewCatName('');
        setNewCatDesc('');
        await fetchResources(true);
        if (data.category?.id) setActiveCategoryId(data.category.id);
      } else {
        toast.error(data.error || 'Failed to create folder.');
      }
    } catch (err) {
      toast.error('Category error: ' + err.message);
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleOpenRenameCategory = (cat, e) => {
    e.stopPropagation();
    setEditingCategory(cat);
    setRenameCatName(cat.name);
    setRenameCatDesc(cat.description || '');
    setRenameCatColor(cat.color || '#3b82f6');
  };

  const handleSaveCategoryRename = async (e) => {
    e.preventDefault();
    if (!editingCategory || !renameCatName.trim()) return;
    try {
      setSavingCatRename(true);
      const res = await fetch(`${apiBase}/categories/${editingCategory.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: renameCatName.trim(),
          description: renameCatDesc.trim(),
          color: renameCatColor
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Folder renamed successfully!');
        setEditingCategory(null);
        await fetchResources(true);
      } else {
        toast.error(data.error || 'Failed to rename folder.');
      }
    } catch (err) {
      toast.error('Rename error: ' + err.message);
    } finally {
      setSavingCatRename(false);
    }
  };

  const handleDeleteCategory = async (cat, e) => {
    e.stopPropagation();
    const count = files.filter(f => f.category === cat.id).length;
    const confirmMsg = count > 0 
      ? `Are you sure you want to delete folder "${cat.name}"? It contains ${count} format file(s). Files will be moved to Custom Formats.`
      : `Delete folder "${cat.name}"?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`${apiBase}/categories/${cat.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Folder deleted.');
        if (activeCategoryId === cat.id) {
          setActiveCategoryId('invoice_formats');
        }
        await fetchResources(true);
      } else {
        toast.error(data.error || 'Failed to delete folder.');
      }
    } catch (err) {
      toast.error('Delete error: ' + err.message);
    }
  };

  // ── EDIT FILE DETAILS ──
  const handleSaveFileEdit = async (e) => {
    e.preventDefault();
    if (!editingFile) return;
    try {
      setUpdatingFile(true);
      const res = await fetch(`${apiBase}/${editingFile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          category: editCatId
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Format details updated.');
        setEditingFile(null);
        await fetchResources(true);
      } else {
        toast.error(data.error || 'Failed to update file.');
      }
    } catch (err) {
      toast.error('Update error: ' + err.message);
    } finally {
      setUpdatingFile(false);
    }
  };

  const handleCopyBusyPath = () => {
    const pathText = stats.detectedBusyFormatDir || 'C:\\BusyWin\\Format';
    navigator.clipboard.writeText(pathText);
    toast.success(`Copied path to clipboard: ${pathText}`);
  };

  const activeCategory = categories.find(c => c.id === activeCategoryId) || categories[0] || {};
  
  const categoryFiles = files.filter(f => {
    const matchesCat = f.category === activeCategoryId;
    if (!searchQuery.trim()) return matchesCat;
    const q = searchQuery.toLowerCase();
    const matchesSearch = f.originalName?.toLowerCase().includes(q) || 
                          f.title?.toLowerCase().includes(q) || 
                          f.description?.toLowerCase().includes(q) || 
                          f.extension?.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
      
      {/* ── TOP HERO HEADER & REPOSITORY STATS ── */}
      <div className="content-card" style={{
        padding: '1.5rem 1.75rem',
        borderRadius: '1.25rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.15) 0%, rgba(219, 39, 119, 0.25) 100%)',
              border: '1px solid rgba(236, 72, 153, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ec4899',
              boxShadow: '0 4px 14px rgba(236, 72, 153, 0.2)'
            }}>
              <FolderOpen size={26} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  📁 Busy Formatting &amp; Template Resources
                </h2>
                <span className="badge badge-purple" style={{ fontSize: '0.72rem', padding: '0.2rem 0.65rem' }}>
                  Multi-Folder Vault
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.86rem', maxWidth: '680px' }}>
                Paste format templates with custom headers, upload .fmt/.dat files, organize folders with rename &amp; delete, and 1-click copy directly into your system clipboard.
              </p>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => fetchResources(false)}
              disabled={loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
              Refresh
            </button>

            <a
              href={`${apiBase}/download-all`}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
              title="Download all formats across all folders as a single zip archive"
            >
              <Archive size={14} color="#8b5cf6" />
              Backup All (.zip)
            </a>

            <button
              onClick={() => setShowAddCategoryModal(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Plus size={14} />
              New Folder / Category
            </button>
          </div>
        </div>

        {/* Stats Strip with Database Persistence & Client Shipping Badges */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.85rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--border-subtle)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'var(--badge-blue-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--badge-blue-text)' }}>
              <FileCode size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Stored Formats</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>{stats.totalFiles} Files</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'var(--badge-green-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--badge-green-text)' }}>
              <Layers size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Active Folders</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>{categories.length} Categories</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <Database size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 700 }}>Database Storage</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>SQLite dev.db (Active)</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6' }}>
              <Package size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: '#8b5cf6', textTransform: 'uppercase', fontWeight: 700 }}>Ship to Client</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>Auto-Bundled in Zip &amp; Exe</div>
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-tertiary)',
            padding: '0.5rem 0.85rem',
            borderRadius: '0.65rem',
            border: '1px solid var(--border-subtle)'
          }}>
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Target Busy Win Path</div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                {stats.detectedBusyFormatDir || 'C:\\BusyWin\\Format'}
              </div>
            </div>
            <button
              onClick={handleCopyBusyPath}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--accent-primary)',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center'
              }}
              title="Copy Busy formatting folder path"
            >
              <Copy size={14} />
            </button>
          </div>
        </div>
      </div>


      {/* ── MAIN 2-COLUMN SECTION: FOLDERS DRAWER & CONTENT WORKSPACE ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(280px, 320px) 1fr',
        gap: '1.25rem',
        alignItems: 'start'
      }}>
        {/* LEFT COLUMN: FOLDER / CATEGORY LIST WITH RENAME & DELETE */}
        <div className="content-card" style={{
          padding: '1.1rem',
          borderRadius: '1.15rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.25rem 0.5rem 0.6rem', borderBottom: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
              Formatting Folders
            </span>
            <button
              onClick={() => setShowAddCategoryModal(true)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--accent-primary)',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              <Plus size={13} /> Add
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.35rem' }}>
            {categories.map(cat => {
              const isSelected = activeCategoryId === cat.id;
              const count = files.filter(f => f.category === cat.id).length;
              return (
                <div
                  key={cat.id}
                  onClick={() => {
                    setActiveCategoryId(cat.id);
                    setSearchQuery('');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '0.75rem',
                    background: isSelected ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                    color: isSelected ? '#ffffff' : 'var(--text-primary)',
                    border: '1px solid ' + (isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)'),
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? '0 2px 10px rgba(59, 130, 246, 0.35)' : 'none',
                    gap: '0.5rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: isSelected ? 'rgba(255, 255, 255, 0.2)' : 'var(--bg-tertiary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      {getCategoryIcon(cat.icon, 16, isSelected ? '#ffffff' : (cat.color || 'var(--accent-primary)'))}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: isSelected ? 700 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {cat.name}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: isSelected ? 'rgba(255, 255, 255, 0.8)' : 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {count} format{count === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.5rem',
                      borderRadius: '999px',
                      background: isSelected ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-tertiary)',
                      color: isSelected ? '#ffffff' : 'var(--text-secondary)'
                    }}>
                      {count}
                    </span>

                    {/* Rename Folder Button */}
                    <button
                      onClick={(e) => handleOpenRenameCategory(cat, e)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: isSelected ? '#ffffff' : 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: '3px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        opacity: 0.8
                      }}
                      title={`Rename folder "${cat.name}"`}
                    >
                      <Edit3 size={13} />
                    </button>

                    {/* Delete Folder Button */}
                    <button
                      onClick={(e) => handleDeleteCategory(cat, e)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: isSelected ? '#ffffff' : '#ef4444',
                        cursor: 'pointer',
                        padding: '3px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        opacity: 0.8
                      }}
                      title={`Delete folder "${cat.name}"`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: WORKSPACE (PASTE / UPLOAD & SAVED FILES LIST) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Active Folder Header Banner */}
          <div className="content-card" style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '1.15rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  background: 'var(--bg-tertiary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: activeCategory.color || 'var(--accent-primary)'
                }}>
                  {getCategoryIcon(activeCategory.icon, 22, activeCategory.color)}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {activeCategory.name || 'Formatting Files'}
                    </h3>
                    <button
                      onClick={(e) => handleOpenRenameCategory(activeCategory, e)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: '2px',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title="Rename this folder"
                    >
                      <Edit3 size={14} />
                    </button>
                  </div>
                  <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                    {activeCategory.description}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {categoryFiles.length > 0 && (
                  <a
                    href={`${apiBase}/download-category/${activeCategoryId}`}
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    title="Download all formats in this folder as a zip file"
                  >
                    <Download size={13} />
                    Download Folder (.zip)
                  </a>
                )}
              </div>
            </div>

            {/* Search Input Bar */}
            <div style={{ marginTop: '1.1rem', position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder={`Search files in ${activeCategory.name || 'folder'} (e.g. .fmt, GST, A4, Thermal, Receipt)...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem 0.55rem 2.4rem',
                  borderRadius: '0.65rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.84rem',
                  boxSizing: 'border-box'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '0.85rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-tertiary)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* ── CREATION WORKSPACE: PASTE & SAVE CODE vs MULTI-FILE UPLOAD ── */}
          <div className="content-card" style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '1.15rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            {/* Mode Switcher Pills */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setCreationMode('paste')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '6px 14px', borderRadius: '6px',
                    background: creationMode === 'paste' ? 'var(--bg-secondary)' : 'transparent',
                    color: creationMode === 'paste' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    boxShadow: creationMode === 'paste' ? 'var(--shadow-sm)' : 'none',
                    border: 'none', cursor: 'pointer', transition: 'all 0.15s ease',
                    fontWeight: creationMode === 'paste' ? 700 : 500,
                    fontSize: '0.84rem'
                  }}
                >
                  <Clipboard size={14} /> Paste &amp; Save Snippet
                </button>
                <button
                  type="button"
                  onClick={() => setCreationMode('upload')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '6px 14px', borderRadius: '6px',
                    background: creationMode === 'upload' ? 'var(--bg-secondary)' : 'transparent',
                    color: creationMode === 'upload' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    boxShadow: creationMode === 'upload' ? 'var(--shadow-sm)' : 'none',
                    border: 'none', cursor: 'pointer', transition: 'all 0.15s ease',
                    fontWeight: creationMode === 'upload' ? 700 : 500,
                    fontSize: '0.84rem'
                  }}
                >
                  <Upload size={14} /> Upload Format Files
                </button>
              </div>

              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Folder: <strong style={{ color: 'var(--text-primary)' }}>{activeCategory.name}</strong>
              </div>
            </div>

            {/* MODE 1: DIRECT PASTE TEXT WITH HEADER & COPY TO SYSTEM */}
            {creationMode === 'paste' && (
              <form onSubmit={handleSavePasteSnippet} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Header Title & Filename Fields */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      Format Header / Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Standard GST Tax Invoice A4 (3-Copy)"
                      value={pasteHeader}
                      onChange={(e) => {
                        setPasteHeader(e.target.value);
                        if (!pasteFilename || pasteFilename.endsWith('.fmt')) {
                          setPasteFilename(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.fmt');
                        }
                      }}
                      required
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.8rem',
                        borderRadius: '0.55rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      File Name on Disk (.fmt, .dat, .txt, .xml)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SALES_INV_GST_A4.fmt"
                      value={pasteFilename}
                      onChange={(e) => setPasteFilename(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.8rem',
                        borderRadius: '0.55rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem',
                        boxSizing: 'border-box',
                        fontFamily: 'monospace'
                      }}
                    />
                  </div>
                </div>

                {/* Textarea / Code Editor Box with Header Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', borderRadius: '0.75rem', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.5rem 0.85rem',
                    background: 'var(--bg-tertiary)',
                    borderBottom: '1px solid var(--border-subtle)',
                    flexWrap: 'wrap',
                    gap: '0.5rem'
                  }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <FileCode size={14} style={{ color: 'var(--accent-primary)' }} />
                      Format Code / Template Script
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={handlePasteFromClipboard}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                        title="Paste directly from your system clipboard"
                      >
                        <Clipboard size={13} /> Paste from Clipboard
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyPasteContent}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                        title="Copy text in editor into system clipboard"
                      >
                        {copiedSnippet ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                        {copiedSnippet ? 'Copied!' : 'Copy to System'}
                      </button>

                      {pasteContent && (
                        <button
                          type="button"
                          onClick={() => setPasteContent('')}
                          style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.76rem', cursor: 'pointer', padding: '0 4px' }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={10}
                    placeholder={`Paste your Busy format configuration script here...\n\nExample:\n;; Standard Sales Invoice Format\n[HEADER]\nCOMPANY_NAME=SHUBHAM KRUSHI KENDRA\nGSTIN=27BETPM1437B1ZI\nPRINT_COPY=ORIGINAL FOR RECIPIENT\n\n[BODY]\nITEM_NAME=COL(1,35)\nHSN_SAC=COL(36,44)\nQTY=COL(46,54)\nRATE=COL(56,66)\nAMOUNT=COL(68,80)\n\n[FOOTER]\nTERMS=Goods once sold will not be returned.`}
                    value={pasteContent}
                    onChange={(e) => setPasteContent(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-primary)',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      boxSizing: 'border-box',
                      fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                      lineHeight: '1.45',
                      resize: 'vertical'
                    }}
                  />
                </div>

                {/* Optional Notes & Action Buttons */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto', gap: '0.75rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Optional notes (e.g. For A4 Laser Printer, includes Bank details & UPI QR)..."
                    value={pasteDesc}
                    onChange={(e) => setPasteDesc(e.target.value)}
                    style={{
                      padding: '0.55rem 0.8rem',
                      borderRadius: '0.55rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  />

                  <input
                    type="text"
                    placeholder="Version (e.g. v1.0)"
                    value={pasteVersion}
                    onChange={(e) => setPasteVersion(e.target.value)}
                    style={{
                      padding: '0.55rem 0.8rem',
                      borderRadius: '0.55rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  />

                  <button
                    type="submit"
                    disabled={savingPaste}
                    className="btn btn-primary"
                    style={{ padding: '0.55rem 1.35rem', fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}
                  >
                    {savingPaste ? (
                      <>
                        <RefreshCw size={14} className="spin" />
                        Saving to {activeCategory.name}…
                      </>
                    ) : (
                      <>
                        <Save size={14} />
                        Save Format to System
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* MODE 2: MULTI-FILE UPLOAD DROPZONE */}
            {creationMode === 'upload' && (
              <div>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: '2px dashed var(--glass-border-strong)',
                    borderRadius: '0.85rem',
                    padding: '1.75rem 1.25rem',
                    textAlign: 'center',
                    background: 'var(--bg-primary)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--accent-primary)'}
                  onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--glass-border-strong)'}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".fmt,.dat,.xml,.rpt,.txt,.cfg,.json,.prn,.pdf,.zip,.lbl,.btw"
                    style={{ display: 'none' }}
                    onChange={handleFileSelect}
                  />
                  <Upload size={32} style={{ color: 'var(--accent-primary)', margin: '0 auto 0.5rem auto' }} />
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Click or drag &amp; drop Busy format files here
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
                    Upload multiple files (.fmt, .dat, .xml, .rpt, .cfg, .txt, .prn, .pdf, .zip) up to 50MB
                  </div>
                </div>

                {uploadFiles.length > 0 && (
                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Selected Files Ready to Upload ({uploadFiles.length}):
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', maxHeight: '140px', overflowY: 'auto' }}>
                      {uploadFiles.map((file, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.35rem 0.65rem',
                            borderRadius: '0.5rem',
                            background: 'var(--bg-tertiary)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '0.78rem'
                          }}
                        >
                          <FileCode size={13} style={{ color: 'var(--accent-primary)' }} />
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {file.name}
                          </span>
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.72rem' }}>
                            ({formatBytes(file.size)})
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSelectedUploadFile(idx);
                            }}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto', gap: '0.75rem', marginTop: '0.5rem' }}>
                      <input
                        type="text"
                        placeholder="Optional description / notes (e.g. Standard 2-Copy A4 with Bank QR)..."
                        value={uploadDesc}
                        onChange={(e) => setUploadDesc(e.target.value)}
                        style={{
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.55rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem'
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Version (e.g. v2.1)"
                        value={uploadVersion}
                        onChange={(e) => setUploadVersion(e.target.value)}
                        style={{
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.55rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem'
                        }}
                      />
                      <button
                        onClick={handleUploadSubmit}
                        disabled={uploading}
                        className="btn btn-primary"
                        style={{ padding: '0.5rem 1.25rem', fontSize: '0.84rem', fontWeight: 700 }}
                      >
                        {uploading ? (
                          <>
                            <RefreshCw size={14} className="spin" />
                            Uploading…
                          </>
                        ) : (
                          <>
                            <Upload size={14} />
                            Upload {uploadFiles.length} File{uploadFiles.length === 1 ? '' : 's'}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── SAVED FORMAT FILES LIST (WITH 1-CLICK COPY INTO SYSTEM) ── */}
          <div className="content-card" style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '1.15rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileText size={16} style={{ color: 'var(--accent-primary)' }} />
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Files in {activeCategory.name} ({categoryFiles.length})
                </h4>
              </div>
              {searchQuery && (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  Filtered by: &ldquo;{searchQuery}&rdquo;
                </span>
              )}
            </div>

            {loading ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem auto', color: 'var(--accent-primary)' }} />
                <div>Loading formatting repository...</div>
              </div>
            ) : categoryFiles.length === 0 ? (
              <div style={{
                padding: '2.5rem 1.5rem',
                textAlign: 'center',
                borderRadius: '0.85rem',
                background: 'var(--bg-primary)',
                border: '1px dashed var(--border-subtle)'
              }}>
                <FileCode size={36} style={{ color: 'var(--text-tertiary)', margin: '0 auto 0.6rem auto', opacity: 0.6 }} />
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {searchQuery ? 'No format files matched your search.' : `No files stored in ${activeCategory.name} yet.`}
                </div>
                <p style={{ margin: '0.35rem auto 0 auto', maxWidth: '420px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Paste format code above or upload files to store them in this folder.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {categoryFiles.map(file => {
                  const extName = (file.extension || '').replace('.', '').toUpperCase() || 'FMT';
                  const isCopied = copiedFileId === file.id;

                  return (
                    <div
                      key={file.id}
                      style={{
                        padding: '0.85rem 1.1rem',
                        borderRadius: '0.85rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {/* Left File details */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0, flex: 1 }}>
                        <div style={{
                          padding: '0.35rem 0.65rem',
                          borderRadius: '6px',
                          background: 'var(--accent-primary)',
                          color: '#ffffff',
                          fontWeight: 800,
                          fontSize: '0.72rem',
                          letterSpacing: '0.04em',
                          flexShrink: 0
                        }}>
                          {extName}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                              {file.title || file.originalName}
                            </span>
                            {file.version && (
                              <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '0.1rem 0.45rem', borderRadius: '4px', background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                                {file.version}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginTop: '0.2rem', fontSize: '0.74rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                            <span>Filename: <code style={{ color: 'var(--text-secondary)' }}>{file.originalName}</code></span>
                            <span>•</span>
                            <span>Size: <strong style={{ color: 'var(--text-secondary)' }}>{formatBytes(file.size)}</strong></span>
                            <span>•</span>
                            <span>Added: {new Date(file.uploadedAt).toLocaleDateString()}</span>
                            {file.description && (
                              <>
                                <span>•</span>
                                <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>&ldquo;{file.description}&rdquo;</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                        {/* 1-Click Copy into System Clipboard */}
                        <button
                          onClick={() => handleCopyFileContent(file)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            padding: '0.35rem 0.65rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            color: isCopied ? 'var(--accent-success)' : 'var(--text-primary)'
                          }}
                          title="Copy format content directly to system clipboard"
                        >
                          {isCopied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                          {isCopied ? 'Copied!' : 'Copy to System'}
                        </button>

                        {/* Preview */}
                        <button
                          onClick={() => handleOpenPreview(file)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '0.35rem 0.65rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                          title="Preview format content"
                        >
                          <Eye size={13} />
                          Preview
                        </button>

                        {/* Download */}
                        <a
                          href={`${apiBase}/download/${file.id}`}
                          className="btn btn-primary btn-sm"
                          style={{ padding: '0.35rem 0.75rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                          title="Download format file"
                        >
                          <Download size={13} />
                          Download
                        </a>

                        {/* Edit metadata */}
                        <button
                          onClick={() => {
                            setEditingFile(file);
                            setEditTitle(file.title || file.originalName);
                            setEditDesc(file.description || '');
                            setEditCatId(file.category);
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.35rem 0.5rem' }}
                          title="Edit details"
                        >
                          <Edit3 size={13} />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleDeleteFile(file.id, file.originalName)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.35rem 0.5rem', color: 'var(--accent-danger)' }}
                          title="Delete file"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── MODAL: PREVIEW FORMAT FILE & DIRECT CLIPBOARD COPY ── */}
      {previewModalFile && (
        <div className="modal-overlay" onClick={() => setPreviewModalFile(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '820px', maxHeight: '85vh', background: 'var(--bg-secondary)', border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <FileCode size={20} style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Preview: {previewModalFile.title || previewModalFile.originalName}
                  </h3>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                    File: <code>{previewModalFile.originalName}</code> • Folder: {previewModalFile.category} • Size: {formatBytes(previewModalFile.size)}
                  </div>
                </div>
              </div>
              <button className="modal-close" onClick={() => setPreviewModalFile(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>
              {previewLoading ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                  <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem auto' }} />
                  <div>Reading format file...</div>
                </div>
              ) : previewIsBinary ? (
                <div style={{
                  padding: '2rem',
                  textAlign: 'center',
                  background: 'var(--bg-tertiary)',
                  borderRadius: '0.75rem',
                  color: 'var(--text-secondary)'
                }}>
                  <Info size={32} style={{ color: 'var(--accent-primary)', margin: '0 auto 0.5rem auto' }} />
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>Binary Format Template</div>
                  <p style={{ fontSize: '0.84rem', margin: '0.5rem auto', maxWidth: '460px' }}>
                    This is a compiled Busy binary format file (.fmt / .dat / .bin). It cannot be displayed as plain text. Click Download below to install it into Busy ERP or open with Busy Visual Format Designer.
                  </p>
                  <a
                    href={`${apiBase}/download/${previewModalFile.id}`}
                    className="btn btn-primary"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.5rem' }}
                  >
                    <Download size={14} />
                    Download {previewModalFile.originalName}
                  </a>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(previewContent);
                        setPreviewCopied(true);
                        toast.success('Format code copied to system clipboard!');
                        setTimeout(() => setPreviewCopied(false), 2000);
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      {previewCopied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                      {previewCopied ? 'Copied to Clipboard!' : 'Copy Code to Clipboard'}
                    </button>
                  </div>
                  <pre style={{
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '0.65rem',
                    padding: '1rem',
                    fontSize: '0.82rem',
                    fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                    color: 'var(--text-primary)',
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                    maxHeight: '440px'
                  }}>
                    {previewContent}
                  </pre>
                </div>
              )}
            </div>

            <div style={{
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-tertiary)'
            }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Target Busy location: <code>{stats.detectedBusyFormatDir || 'C:\\BusyWin\\Format'}</code>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a
                  href={`${apiBase}/download/${previewModalFile.id}`}
                  className="btn btn-primary btn-sm"
                  style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Download size={13} />
                  Download File
                </a>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPreviewModalFile(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CREATE NEW FOLDER / CATEGORY ── */}
      {showAddCategoryModal && (
        <div className="modal-overlay" onClick={() => setShowAddCategoryModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: '480px', background: 'var(--bg-secondary)', border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Plus size={18} style={{ color: 'var(--accent-primary)' }} />
                New Formatting Folder
              </h3>
              <button className="modal-close" onClick={() => setShowAddCategoryModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Folder / Category Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Quotation &amp; Proforma Formatting"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Description / Purpose
                </label>
                <textarea
                  placeholder="e.g. Estimates, cost sheets, and customized order formats for sales team..."
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Badge Color
                </label>
                <div style={{ display: 'flex', gap: '0.65rem' }}>
                  {['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#64748b'].map(c => (
                    <div
                      key={c}
                      onClick={() => setNewCatColor(c)}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: c,
                        cursor: 'pointer',
                        border: newCatColor === c ? '3px solid #ffffff' : 'none',
                        boxShadow: newCatColor === c ? '0 0 8px ' + c : 'none'
                      }}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddCategoryModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingCategory}
                  className="btn btn-primary"
                >
                  {creatingCategory ? 'Creating...' : 'Create Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: RENAME FOLDER / CATEGORY ── */}
      {editingCategory && (
        <div className="modal-overlay" onClick={() => setEditingCategory(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '480px', background: 'var(--bg-secondary)', border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Edit3 size={18} style={{ color: 'var(--accent-primary)' }} />
                Rename Folder: {editingCategory.name}
              </h3>
              <button className="modal-close" onClick={() => setEditingCategory(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryRename} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Folder Name *
                </label>
                <input
                  type="text"
                  value={renameCatName}
                  onChange={(e) => setRenameCatName(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Folder Description
                </label>
                <textarea
                  value={renameCatDesc}
                  onChange={(e) => setRenameCatDesc(e.target.value)}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Badge Color
                </label>
                <div style={{ display: 'flex', gap: '0.65rem' }}>
                  {['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#64748b'].map(c => (
                    <div
                      key={c}
                      onClick={() => setRenameCatColor(c)}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: c,
                        cursor: 'pointer',
                        border: renameCatColor === c ? '3px solid #ffffff' : 'none',
                        boxShadow: renameCatColor === c ? '0 0 8px ' + c : 'none'
                      }}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingCategory(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCatRename}
                  className="btn btn-primary"
                >
                  {savingCatRename ? 'Saving...' : 'Save Folder Name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT FILE DETAILS ── */}
      {editingFile && (
        <div className="modal-overlay" onClick={() => setEditingFile(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '480px', background: 'var(--bg-secondary)', border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Edit3 size={18} style={{ color: 'var(--accent-primary)' }} />
                Edit Format Details
              </h3>
              <button className="modal-close" onClick={() => setEditingFile(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveFileEdit} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Format Display Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Target Folder / Category
                </label>
                <select
                  value={editCatId}
                  onChange={(e) => setEditCatId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Notes / Description
                </label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingFile(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingFile}
                  className="btn btn-primary"
                >
                  {updatingFile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
