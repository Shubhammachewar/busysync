import React, { useState, useEffect, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import ErpAutoSharePanel from '../components/ErpAutoSharePanel';
import { 
  Users, MessageSquare, ShieldCheck, Search, RefreshCw, 
  Trash2, CheckCircle2, AlertCircle, Settings, UserPlus, Layers, Zap,
  Download, FileSpreadsheet, Copy, Check, ExternalLink, Phone, Shield,
  Filter, Info, Smartphone, CheckSquare, SlidersHorizontal, Globe,
  Network, ArrowRight, X, CheckSquare2, Square,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, GripVertical,
  UploadCloud, FileUp, Star, Database, Plus, Sparkles, Activity, TrendingUp, BarChart2,
  Radio, Megaphone, UserMinus, Printer, QrCode, Share2, Send, Eye, Wheat, MapPin, Calendar, Clock
} from 'lucide-react';
import QRCode from 'react-qr-code';
import * as XLSX from 'xlsx';
import { downloadGoogleContactsCsv } from '../utils/googleContactsCsv';
import { exportToCsv } from '../utils/exportUtils';
import WhatsAppHealthBadge from '../components/WhatsAppHealthBadge';
import { useAuth } from '../contexts/AuthContext';
import { getSoftwareMeta } from '../utils/softwareBadge';

const PfaWhatsAppGateway = React.lazy(() => import('../components/whatsapp/PfaWhatsAppGateway'));

export const formatDisplayPhone = (raw) => {
  if (!raw) return '—';
  const clean = String(raw).replace(/\D/g, '');
  if (!clean) return '—';
  // 10-digit Indian phone (starts with 6, 7, 8, 9)
  if (clean.length === 10 && /^[6-9]/.test(clean)) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  // 12-digit with 91 country code prefix
  if (clean.length === 12 && clean.startsWith('91')) {
    const last10 = clean.slice(2);
    if (/^[6-9]/.test(last10)) {
      return `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
    }
  }
  // 11-digit with leading 0
  if (clean.length === 11 && clean.startsWith('0')) {
    const last10 = clean.slice(1);
    if (/^[6-9]/.test(last10)) {
      return `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
    }
  }
  // If string already has a plus sign
  if (String(raw).trim().startsWith('+')) {
    return String(raw).trim();
  }
  if (clean.length === 10) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return clean;
};

export default function WhatsAppManager() {
  const { selectedCompany } = useAuth();
  const softwareKey = getSoftwareMeta(selectedCompany)?.key || 'BUSY';
  if (softwareKey === 'ADV') {
    let initialTab = 'directory';
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'erp-autoshare') initialTab = 'erp-autoshare';
      else if (t === 'builder' || t === 'groups') initialTab = 'groups';
    } catch (_) {}
    return (
      <React.Suspense fallback={<div className="content-card" style={{ padding: '2rem', textAlign: 'center' }}>Loading PFA WhatsApp Official Gateway…</div>}>
        <PfaWhatsAppGateway initialTab={initialTab} />
      </React.Suspense>
    );
  }
  return <LegacyWhatsAppManager />;
}

function LegacyWhatsAppManager() {
  const location = useLocation();
  // Navigation Tabs: 'contacts' (default) | 'builder' | 'register' | 'erp-autoshare'
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      return t || 'contacts';
    } catch {
      return 'contacts';
    }
  });
  useEffect(() => {
    try {
      const t = new URLSearchParams(location.search).get('tab');
      if (t) setActiveTab(t);
    } catch { /* ignore */ }
  }, [location.search]);

  // Contact Manager Mode: 'SINGLE' | 'COMMUNITY' (Multi-group aggregate)
  const [viewMode, setViewMode] = useState('COMMUNITY');

  // Core Data
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [settings, setSettings] = useState({
    autoAddEnabled: true,
    targetGroupId: '',
    targetGroupName: '',
    deduplicationMode: 'SAME_GROUP',
    groupSetIds: '',
    welcomeMessageTemplate: 'Welcome {{name}} to {{groupName}}! Stay updated with daily crop advice, store offers & digital receipts.'
  });

  // Single Group Contact Manager States
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [groupParticipants, setGroupParticipants] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [participantSearch, setParticipantSearch] = useState('');
  const [participantFilter, setParticipantFilter] = useState('ALL'); // 'ALL' | 'BUSY' | 'LEADS' | 'ADMINS'

  // Multi-Group Community Aggregate States
  const [selectedMultiGroupIds, setSelectedMultiGroupIds] = useState([]); // Array of group IDs (empty = all)
  const [communityData, setCommunityData] = useState({
    selectedGroupsCount: 0,
    totalMemberships: 0,
    uniqueReach: 0,
    duplicateMemberships: 0,
    overlapPercentage: 0,
    multiGroupCount: 0,
    busyCustomerCount: 0,
    unsavedLeadsCount: 0,
    adminCount: 0,
    groups: [],
    participants: []
  });
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityFilter, setCommunityFilter] = useState('ALL'); // 'ALL' | 'MULTI' | 'SINGLE' | 'BUSY' | 'LEADS' | 'ADMINS'
  const [showMultiGroupModal, setShowMultiGroupModal] = useState(false);
  const [groupSearchModal, setGroupSearchModal] = useState('');

  // Group Prefix & Suffix States (saved persistently to DB)
  const [prependGroupPrefix, setPrependGroupPrefix] = useState(false);
  const [groupPrefixFormat, setGroupPrefixFormat] = useState('DASH'); // 'DASH' | 'BRACKET' | 'COLON' | 'SPACE'
  const [groupPrefixMap, setGroupPrefixMap] = useState({}); // { [groupId]: "Prefix" }
  const [defaultGroupPrefix, setDefaultGroupPrefix] = useState('');
  const [customStaticPrefix, setCustomStaticPrefix] = useState('');
  const [singleGroupPrefixDraft, setSingleGroupPrefixDraft] = useState('');

  // Group Suffix & Persistent Group Selection States (saved to DB)
  const [appendGroupSuffix, setAppendGroupSuffix] = useState(false);
  const [groupSuffixFormat, setGroupSuffixFormat] = useState('DASH'); // 'DASH' | 'PARENTHESIS' | 'COMMA' | 'PIPE'
  const [groupSuffixMap, setGroupSuffixMap] = useState({}); // { [groupId]: "Suffix" }
  const [defaultGroupSuffix, setDefaultGroupSuffix] = useState('');
  const [savingGroupSettings, setSavingGroupSettings] = useState(false);
  const [singleGroupSuffixDraft, setSingleGroupSuffixDraft] = useState('');

  // Export & Copy States
  const [copiedNumbers, setCopiedNumbers] = useState(false);
  const [showExportOptionsModal, setShowExportOptionsModal] = useState(false);
  const [exportOptions, setExportOptions] = useState({
    includeTown: true,
    namePrefix: '',
    customLabel: ''
  });

  // Quick WhatsApp Number Lookup in BusySync
  const [showLookupModal, setShowLookupModal] = useState(false);
  const [lookupPhoneInput, setLookupPhoneInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupCopied, setLookupCopied] = useState(false);

  // UI States
  const [savingSettings, setSavingSettings] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedGroupFilter, _setSelectedGroupFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMemberMobile, setNewMemberMobile] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // --- SMART COMMUNITY BUILDER STATES ---
  const [builderTab, setBuilderTab] = useState('ANALYZE'); // ANALYZE | RUNNING
  const [builderAnalyzing, setBuilderAnalyzing] = useState(false);
  const [builderAnalysisResult, setBuilderAnalysisResult] = useState(null);
  const [builderSelectedGroups, setBuilderSelectedGroups] = useState([]);
  const [builderGroupSearch, setBuilderGroupSearch] = useState('');
  const [builderShowEditGroups, setBuilderShowEditGroups] = useState(false);
  const [builderStatus, setBuilderStatus] = useState(null); // live status from server
  const [builderSkipped, setBuilderSkipped] = useState([]);
  const [builderConfig, setBuilderConfig] = useState({
    addsPerHour: 15,
    dailyCap: 80,
    threshold: 1000,
    sendInviteOnPrivacyBlock: true,
    inviteMessageTemplate: '',
    sendWelcomeMessage: true,
    welcomeMessageTemplate: ''
  });
  const [builderShowTemplateEditor, setBuilderShowTemplateEditor] = useState(false);
  const [builderSavingConfig, setBuilderSavingConfig] = useState(false);
  const [showBuilderSettingsModal, setShowBuilderSettingsModal] = useState(false);

  const [builderSourceMode, setBuilderSourceMode] = useState('ERP_GAP'); // 'ERP_GAP' | 'EXCEL_IMPORT' | 'LEADS_DB'
  const [excelFile, setExcelFile] = useState(null);
  const [excelParsing, setExcelParsing] = useState(false);
  const [excelImportResult, setExcelImportResult] = useState(null);
  const [excelFilter, setExcelFilter] = useState('ALL'); // 'ALL' | 'LEADS' | 'BUSY' | 'READY' | 'IN_GROUP'
  const [excelSearch, setExcelSearch] = useState('');
  const [excelCommitting, setExcelCommitting] = useState(false);
  const [excelDragActive, setExcelDragActive] = useState(false);
  const [leadsList, setLeadsList] = useState([]);
  const [leadsTotal, setLeadsTotal] = useState(0);
  const [leadsInCommunity, setLeadsInCommunity] = useState(0);
  const [leadsNewCount, setLeadsNewCount] = useState(0);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsSearch, setLeadsSearch] = useState('');
  const [leadsStatusFilter, setLeadsStatusFilter] = useState('ALL');
  const [builderAnalytics, setBuilderAnalytics] = useState(null);
  const [builderAnalyticsLoading, setBuilderAnalyticsLoading] = useState(false);
  const [builderActivityFilter, setBuilderActivityFilter] = useState('ALL'); // 'ALL' | 'DIRECT' | 'INVITE'
  const hasInitializedBuilderTab = useRef(false);

  // --- FEATURE 1: CROP & VILLAGE SMART SEGMENTATION STATES ---
  const [cropFilter, setCropFilter] = useState('ALL');
  const [villageFilter, setVillageFilter] = useState('ALL');
  const [recencyDays, setRecencyDays] = useState(0);
  const [segmentationPresets, setSegmentationPresets] = useState({ topVillages: [], predefinedCrops: [], recencyOptions: [] });
  const [segmentationLoading, setSegmentationLoading] = useState(false);

  // --- FEATURE 2: 1-CLICK MULTI-GROUP BROADCASTER STATES ---
  const [broadcastGroups, setBroadcastGroups] = useState([]);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTemplates, setBroadcastTemplates] = useState([]);
  const [selectedBroadcastTemplate, setSelectedBroadcastTemplate] = useState('MANDI_BHAV');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState(null);

  // --- FEATURE 3: LEFT-GROUP DETECTOR & RE-ENGAGEMENT STATES ---
  const [exitedMembers, setExitedMembers] = useState([]);
  const [exitedSummary, setExitedSummary] = useState({ totalAudited: 0, totalExited: 0, alreadyReInvited: 0 });
  const [exitedLoading, setExitedLoading] = useState(false);
  const [exitedSearch, setExitedSearch] = useState('');
  const [exitedStatusFilter, setExitedStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'RE_INVITED'
  const [reInvitingPhone, setReInvitingPhone] = useState(null);
  const [batchReInviting, setBatchReInviting] = useState(false);
  const [customReInviteModal, setCustomReInviteModal] = useState(false);
  const [customReInviteMessage, setCustomReInviteMessage] = useState('');
  const [selectedReInviteMember, setSelectedReInviteMember] = useState(null);

  // --- FEATURE 4: COUNTER QR POSTER & TENT CARD GENERATOR STATES ---
  const [posterGroupId, setPosterGroupId] = useState('');
  const [posterData, setPosterData] = useState(null);
  const [posterLoading, setPosterLoading] = useState(false);
  const [posterFormat, setPosterFormat] = useState('A4_POSTER'); // 'A4_POSTER' | 'TENT_CARD' | 'MINI_BADGE'
  const [posterLanguage, setPosterLanguage] = useState('EN'); // 'MR' | 'EN' | 'BOTH'
  const [posterCustomTitle, setPosterCustomTitle] = useState('Dear Customers, Join Our Official WhatsApp Group!');
  const [posterCustomShop, setPosterCustomShop] = useState('');
  const [posterCustomPhone, setPosterCustomPhone] = useState('');
  const [posterCopied, setPosterCopied] = useState(false);

  const handleSaveBuilderConfig = async () => {
    setBuilderSavingConfig(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/save-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: builderConfig })
      });
      if (res.ok) {
        showToast('Community Builder settings & templates saved!');
      } else {
        showToast('Failed to save settings', true);
      }
    } catch {
      showToast('Network error saving settings', true);
    } finally {
      setBuilderSavingConfig(false);
    }
  };

  const handleExcelFileSelect = async (file) => {
    if (!file) return;
    setExcelFile(file);
    setExcelParsing(true);
    setExcelImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      if (!rawRows || rawRows.length === 0) {
        showToast('The uploaded spreadsheet appears to be empty.', true);
        setExcelParsing(false);
        return;
      }

      // Send to server for cross-referencing against Busy ERP & Communities
      const res = await fetch('/api/crm/whatsapp/community-builder/import-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contacts: rawRows,
          selectedGroupIds: effectiveBuilderSelectedGroupIds
        })
      });

      const data = await res.json();
      if (data.success) {
        setExcelImportResult(data);
        showToast(`Analyzed ${data.validContactsCount} contacts: ${data.newLeadsCount} New Leads, ${data.busyCustomersCount} Busy ERP Customers!`);
      } else {
        showToast(data.error || 'Failed to analyze Excel file', true);
      }
    } catch (err) {
      console.error('Error parsing excel:', err);
      showToast(`Error reading spreadsheet: ${err.message}`, true);
    } finally {
      setExcelParsing(false);
    }
  };

  const handleDownloadSampleExcel = () => {
    try {
      const sampleRows = [
        { "Farmer Name": "Sample Farmer 1", "Mobile Number": "9000000001", "Village": "North Block", "Crop / Notes": "Paddy, Cotton" },
        { "Farmer Name": "Sample Farmer 2", "Mobile Number": "9000000002", "Village": "East Block", "Crop / Notes": "Soybean" },
        { "Farmer Name": "Sample Farmer 3", "Mobile Number": "9000000003", "Village": "West Block", "Crop / Notes": "Chilli, Vegetables" },
        { "Farmer Name": "Sample Farmer 4", "Mobile Number": "9000000004", "Village": "South Block", "Crop / Notes": "Wheat" }
      ];
      const ws = XLSX.utils.json_to_sheet(sampleRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Farmers");
      XLSX.writeFile(wb, "Farmer_Community_Import_Template.xlsx");
      showToast('Sample Excel template downloaded!');
    } catch (err) {
      showToast('Failed to generate sample Excel', true);
    }
  };

  const handleCommitExcelImport = async () => {
    if (!excelImportResult || !excelImportResult.preview || excelImportResult.preview.length === 0) {
      showToast('No parsed contacts to import.', true);
      return;
    }
    if (effectiveBuilderSelectedGroupIds.length === 0) {
      showToast('Please select at least one target community group above.', true);
      return;
    }

    setExcelCommitting(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/import-commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contacts: excelImportResult.preview,
          selectedGroupIds: effectiveBuilderSelectedGroupIds,
          autoStart: true
        })
      });

      const data = await res.json();
      if (data.success) {
        showToast(`Saved ${data.savedLeadsCount} Leads to DB & Queued ${data.queuedForCommunityCount} for Community Add!`);
        setExcelFile(null);
        setExcelImportResult(null);
        setBuilderTab('RUNNING');
        setBuilderSourceMode('ERP_GAP');
      } else {
        showToast(data.error || 'Failed to commit import', true);
      }
    } catch (err) {
      showToast('Network error during import commit', true);
    } finally {
      setExcelCommitting(false);
    }
  };

  const fetchLeads = async () => {
    setLeadsLoading(true);
    try {
      const query = new URLSearchParams();
      if (leadsSearch) query.set('search', leadsSearch);
      if (leadsStatusFilter !== 'ALL') query.set('status', leadsStatusFilter);
      query.set('limit', '200');

      const res = await fetch(`/api/crm/whatsapp/community-builder/leads?${query.toString()}`);
      const data = await res.json();
      if (data.success) {
        setLeadsList(data.leads || []);
        setLeadsTotal(data.totalCount || 0);
        setLeadsInCommunity(data.inCommunityCount || 0);
        setLeadsNewCount(data.totalNewCount || 0);
      }
    } catch (err) {
      console.error('Error fetching leads:', err);
    } finally {
      setLeadsLoading(false);
    }
  };

  const handleExportLeadsExcel = () => {
    if (!leadsList || leadsList.length === 0) {
      showToast('No leads to export.', true);
      return;
    }
    try {
      const exportData = leadsList.map((l, idx) => ({
        "Sr No": idx + 1,
        "Farmer Name": l.name || '',
        "Mobile Number": l.mobileNo || '',
        "Village": l.village || '',
        "Crop / Notes": l.crop || l.notes || '',
        "Status": l.status || '',
        "Added to Group": l.addedToGroup ? 'Yes' : 'No',
        "Group Name": l.groupName || '',
        "Added Date": l.addedAt ? new Date(l.addedAt).toLocaleDateString() : '',
        "Captured Date": l.createdAt ? new Date(l.createdAt).toLocaleDateString() : ''
      }));
      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Farmer Leads");
      XLSX.writeFile(wb, `Farmer_Leads_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast('Exported leads to Excel!');
    } catch {
      showToast('Export failed', true);
    }
  };

  const fetchBuilderAnalytics = async () => {
    setBuilderAnalyticsLoading(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/analytics');
      const data = await res.json();
      if (data.success) {
        setBuilderAnalytics(data.analytics);
      }
    } catch (err) {
      console.error('Error fetching builder analytics:', err);
    } finally {
      setBuilderAnalyticsLoading(false);
    }
  };

  const handleExportActivityLogExcel = () => {
    if (!builderAnalytics?.recentActivity || builderAnalytics.recentActivity.length === 0) {
      showToast('No activity logs to export.', true);
      return;
    }
    try {
      const exportData = builderAnalytics.recentActivity.map((a, idx) => ({
        "Sr No": idx + 1,
        "Customer Name": a.partyName || 'Customer',
        "Village": a.village || '',
        "Target Group": a.groupName || '',
        "Action Type": a.action === 'INVITE_DM_SENT' ? '📩 Invite DM Sent (403 Bypass)' : '✅ Direct Group Add',
        "Timestamp": a.addedAt ? new Date(a.addedAt).toLocaleString() : ''
      }));
      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Community Activity Log");
      XLSX.writeFile(wb, `Community_Activity_Log_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast('Exported activity log to Excel!');
    } catch {
      showToast('Export failed', true);
    }
  };

  const effectiveBuilderSelectedGroupIds = (builderSelectedGroups && builderSelectedGroups.length > 0)
    ? builderSelectedGroups
    : (builderStatus?.selectedGroupIds || []);

  const [draggedGroupIdx, setDraggedGroupIdx] = useState(null);
  const [dragOverGroupIdx, setDragOverGroupIdx] = useState(null);

  const handleReorderGroups = async (sourceIdx, targetIdx) => {
    if (sourceIdx === targetIdx || sourceIdx == null || targetIdx == null) return;
    const currentList = [...effectiveBuilderSelectedGroupIds];
    if (sourceIdx < 0 || sourceIdx >= currentList.length || targetIdx < 0 || targetIdx >= currentList.length) return;
    
    const [movedItem] = currentList.splice(sourceIdx, 1);
    currentList.splice(targetIdx, 0, movedItem);

    setBuilderSelectedGroups(currentList);
    setBuilderStatus(prev => prev ? { ...prev, selectedGroupIds: currentList } : prev);

    try {
      await fetch('/api/crm/whatsapp/community-builder/save-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedGroupIds: currentList })
      });
      showToast('Cascade overflow priority updated!');
    } catch (e) {
      console.error('Failed to save group order:', e);
    }
  };

  const handleMoveGroup = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= effectiveBuilderSelectedGroupIds.length) return;
    handleReorderGroups(index, targetIdx);
  };

  useEffect(() => {
    let interval;
    if (activeTab === 'builder') {
      const fetchStatus = async () => {
        try {
          const res = await fetch('/api/crm/whatsapp/community-builder/status');
          if (res.ok) {
             const data = await res.json();
             setBuilderStatus(data.status);
             if ((data.status.status === 'RUNNING' || data.status.status === 'RATE_LIMITED') && !hasInitializedBuilderTab.current) {
               setBuilderTab('RUNNING');
               hasInitializedBuilderTab.current = true;
             }
             if (data.status.selectedGroupIds && data.status.selectedGroupIds.length > 0) {
               setBuilderSelectedGroups(prev => prev.length === 0 ? data.status.selectedGroupIds : prev);
             }
             if (data.status.config) {
               setBuilderConfig(prev => ({
                 ...data.status.config,
                 ...prev,
                 sendInviteOnPrivacyBlock: prev.sendInviteOnPrivacyBlock ?? data.status.config.sendInviteOnPrivacyBlock ?? true,
                 sendWelcomeMessage: prev.sendWelcomeMessage ?? data.status.config.sendWelcomeMessage ?? true,
                 inviteMessageTemplate: prev.inviteMessageTemplate || data.status.config.inviteMessageTemplate || '',
                 welcomeMessageTemplate: prev.welcomeMessageTemplate || data.status.config.welcomeMessageTemplate || ''
               }));
             }
          }
        } catch {}
      };
      fetchStatus();
      interval = setInterval(fetchStatus, 5000);
    }
    return () => clearInterval(interval);
  }, [activeTab]);

  const fetchSegmentationPresets = async () => {
    setSegmentationLoading(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/segmentation-presets');
      const data = await res.json();
      if (data.success) {
        setSegmentationPresets({
          topVillages: data.topVillages || [],
          predefinedCrops: data.predefinedCrops || [],
          recencyOptions: data.recencyOptions || []
        });
      }
    } catch (e) {
      console.warn('Failed to fetch segmentation presets:', e);
    } finally {
      setSegmentationLoading(false);
    }
  };

  const fetchBroadcastTemplates = async () => {
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/broadcast-templates');
      const data = await res.json();
      if (data.success && Array.isArray(data.templates)) {
        setBroadcastTemplates(data.templates);
        if (!broadcastMessage && data.templates.length > 0) {
          setBroadcastMessage(data.templates[0].text);
          setSelectedBroadcastTemplate(data.templates[0].id);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch broadcast templates:', e);
    }
  };

  const handleSendBroadcast = async () => {
    const targetIds = (broadcastGroups && broadcastGroups.length > 0)
      ? broadcastGroups
      : effectiveBuilderSelectedGroupIds;

    if (!targetIds || targetIds.length === 0) {
      showToast('Please select at least one target community group for broadcast.', true);
      return;
    }
    if (!broadcastMessage || !broadcastMessage.trim()) {
      showToast('Please enter a broadcast message to send.', true);
      return;
    }

    setBroadcastSending(true);
    setBroadcastResult(null);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupIds: targetIds,
          message: broadcastMessage
        })
      });
      const data = await res.json();
      if (data.success) {
        setBroadcastResult(data);
        showToast(`📢 Broadcast sent to ${data.totalSent} of ${data.totalTargeted} groups successfully!`);
      } else {
        showToast(data.error || 'Failed to dispatch broadcast', true);
      }
    } catch (err) {
      showToast('Network error during broadcast dispatch', true);
    } finally {
      setBroadcastSending(false);
    }
  };

  const fetchExitedMembers = async () => {
    setExitedLoading(true);
    try {
      const gids = effectiveBuilderSelectedGroupIds.join(',');
      const res = await fetch(`/api/crm/whatsapp/community-builder/exited-members?groupIds=${encodeURIComponent(gids)}`);
      const data = await res.json();
      if (data.success) {
        setExitedMembers(data.exitedMembers || []);
        setExitedSummary(data.summary || { totalAudited: 0, totalExited: 0, alreadyReInvited: 0 });
      }
    } catch (e) {
      console.warn('Failed to fetch exited members:', e);
    } finally {
      setExitedLoading(false);
    }
  };

  const handleReInviteMember = async (mobileNo, groupId, customMsg) => {
    setReInvitingPhone(mobileNo);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/re-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNo,
          groupId,
          customMessage: customMsg
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`📩 Re-invite DM sent to ${data.partyName || mobileNo} with group link!`);
        setExitedMembers(prev => prev.map(m => m.mobileNo === mobileNo ? { ...m, status: 'RE_INVITED' } : m));
        setExitedSummary(prev => ({ ...prev, alreadyReInvited: (prev.alreadyReInvited || 0) + 1 }));
        setCustomReInviteModal(false);
        setSelectedReInviteMember(null);
      } else {
        showToast(data.error || 'Failed to send re-invite', true);
      }
    } catch (err) {
      showToast('Error sending re-invite DM', true);
    } finally {
      setReInvitingPhone(null);
    }
  };

  const handleBatchReInvite = async () => {
    const pendingList = exitedMembers.filter(m => m.status !== 'RE_INVITED');
    if (pendingList.length === 0) {
      showToast('No pending exited members to re-invite.', true);
      return;
    }
    setBatchReInviting(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/batch-re-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          members: pendingList.map(m => ({ mobileNo: m.mobileNo, groupId: m.groupId })),
          customMessage: customReInviteMessage || undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`🎉 Sent polite re-invite DMs to ${data.sentCount} exited farmers!`);
        fetchExitedMembers();
      } else {
        showToast('Batch re-invite failed', true);
      }
    } catch (err) {
      showToast('Error executing batch re-invite', true);
    } finally {
      setBatchReInviting(false);
    }
  };

  const fetchPosterData = async (targetGid) => {
    const gid = targetGid || posterGroupId || effectiveBuilderSelectedGroupIds[0] || '';
    setPosterLoading(true);
    try {
      const res = await fetch(`/api/crm/whatsapp/community-builder/poster-data?groupId=${encodeURIComponent(gid)}`);
      const data = await res.json();
      if (data.success) {
        setPosterData(data);
        if (!posterGroupId && data.groupId) setPosterGroupId(data.groupId);
        if (!posterCustomShop && data.shopName) setPosterCustomShop(data.shopName);
        if (!posterCustomPhone && data.shopPhone) setPosterCustomPhone(data.shopPhone);
      }
    } catch (e) {
      console.warn('Failed to fetch poster data:', e);
    } finally {
      setPosterLoading(false);
    }
  };

  const handleAnalyzeGap = async () => {
    if (effectiveBuilderSelectedGroupIds.length === 0) {
       showToast('Please select at least one group to analyze against.', true);
       return;
    }
    setBuilderAnalyzing(true);
    setBuilderAnalysisResult(null);
    try {
       const res = await fetch('/api/crm/whatsapp/community-builder/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            selectedGroupIds: effectiveBuilderSelectedGroupIds,
            cropFilter: cropFilter !== 'ALL' ? cropFilter : undefined,
            villageFilter: villageFilter !== 'ALL' ? villageFilter : undefined,
            recencyDays: Number(recencyDays) > 0 ? Number(recencyDays) : undefined
          })
       });
       const data = await res.json();
       if (data.success) {
         setBuilderAnalysisResult(data);
       } else {
         showToast(data.error || 'Failed to analyze', true);
       }
    } catch (e) {
       showToast('Network error during analysis', true);
    } finally {
       setBuilderAnalyzing(false);
    }
  };

  const handleStartBuilder = async () => {
     try {
       const res = await fetch('/api/crm/whatsapp/community-builder/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            selectedGroupIds: effectiveBuilderSelectedGroupIds, 
            config: builderConfig,
            cropFilter: cropFilter !== 'ALL' ? cropFilter : undefined,
            villageFilter: villageFilter !== 'ALL' ? villageFilter : undefined,
            recencyDays: Number(recencyDays) > 0 ? Number(recencyDays) : undefined
          })
       });
       if (res.ok) {
         showToast('Community Builder started!');
         setBuilderTab('RUNNING');
       }
     } catch {
       showToast('Failed to start Builder', true);
     }
  };

  const handlePauseBuilder = async () => {
     try {
       await fetch('/api/crm/whatsapp/community-builder/pause', { method: 'POST' });
       showToast('Community Builder paused.');
     } catch {}
  };

  const handleBuilderGroupToggle = async (groupId, checked) => {
    let nextGroups = [];
    if (checked) {
      nextGroups = [...effectiveBuilderSelectedGroupIds, groupId];
    } else {
      nextGroups = effectiveBuilderSelectedGroupIds.filter(id => id !== groupId);
    }
    setBuilderSelectedGroups(nextGroups);
    setBuilderStatus(prev => prev ? { ...prev, selectedGroupIds: nextGroups } : prev);
    try {
      await fetch('/api/crm/whatsapp/community-builder/save-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedGroupIds: nextGroups })
      });
    } catch {}
  };

  const handleBuilderSelectAll = async () => {
    const allIds = groups.map(g => g.id);
    setBuilderSelectedGroups(allIds);
    setBuilderStatus(prev => prev ? { ...prev, selectedGroupIds: allIds } : prev);
    try {
      await fetch('/api/crm/whatsapp/community-builder/save-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedGroupIds: allIds })
      });
    } catch {}
  };

  const handleBuilderClearAll = async () => {
    setBuilderSelectedGroups([]);
    setBuilderStatus(prev => prev ? { ...prev, selectedGroupIds: [] } : prev);
    try {
      await fetch('/api/crm/whatsapp/community-builder/save-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedGroupIds: [] })
      });
    } catch {}
  };

  const fetchBuilderSkipped = async () => {
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/skipped');
      const data = await res.json();
      if (data.success) setBuilderSkipped(data.skipped);
    } catch {}
  };

  const showToast = (msg, isError = false) => {
    setToastMessage({ msg, isError });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Quick WhatsApp Number Lookup in BusySync Database
  const handleLookupPhone = async (e) => {
    if (e) e.preventDefault();
    const cleanDigits = String(lookupPhoneInput || '').replace(/[^0-9]/g, '').slice(-10);
    if (!cleanDigits) {
      showToast('Please enter a valid 10-digit mobile number', true);
      return;
    }
    setLookupLoading(true);
    setLookupResult(null);
    setLookupCopied(false);
    try {
      const res = await fetch(`/api/crm/whatsapp/lookup-customer?phone=${encodeURIComponent(cleanDigits)}`);
      const data = await res.json();
      setLookupResult(data);
    } catch {
      setLookupResult({ found: false, message: 'Network error querying customer database' });
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCopyLookupName = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setLookupCopied(true);
    setTimeout(() => setLookupCopied(false), 2500);
  };

  // Quick Master Toggle for Group Automation (Disable / Enable)
  const handleToggleAutoAdd = async () => {
    const nextState = !settings.autoAddEnabled;
    setSettings(prev => ({ ...prev, autoAddEnabled: nextState }));
    try {
      const res = await fetch(`/api/crm/whatsapp/manager/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoAddEnabled: nextState })
      });
      if (res.ok) {
        showToast(nextState ? '🟢 Group Automation Enabled! New customers will be added automatically.' : '🔴 Group Automation Disabled! Automatic group additions are paused.');
      } else {
        showToast('Failed to update group automation status', true);
        setSettings(prev => ({ ...prev, autoAddEnabled: !nextState }));
      }
    } catch {
      showToast('Network error updating automation switch', true);
      setSettings(prev => ({ ...prev, autoAddEnabled: !nextState }));
    }
  };

  // ─── Group Affix (Prefix & Suffix) Helpers ───

  // Clean WhatsApp group title to a compact default affix (e.g. "Customer Group" -> "Customer Group")
  const cleanGroupTitleToSuffix = (title) => {
    if (!title) return '';
    let cleaned = title
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]/gu, '')
      .replace(/[\[\](){}]/g, ' ')
      .replace(/[-–—|_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.slice(0, 25).trim() || title.slice(0, 15);
  };

  // Live preview formatting for a customer name with prefix
  const formatPrefixPreview = (baseName, prefix, format = 'DASH') => {
    if (!prefix) return baseName;
    switch (format) {
      case 'BRACKET': return `[${prefix}] ${baseName}`;
      case 'COLON': return `${prefix}: ${baseName}`;
      case 'SPACE': return `${prefix} ${baseName}`;
      case 'DASH':
      default: return `${prefix} - ${baseName}`;
    }
  };

  // Live preview formatting for a customer name with suffix
  const formatSuffixPreview = (baseName, suffix, format = 'DASH') => {
    if (!suffix) return baseName;
    switch (format) {
      case 'PARENTHESIS': return `${baseName} (${suffix})`;
      case 'COMMA': return `${baseName}, ${suffix}`;
      case 'PIPE': return `${baseName} | ${suffix}`;
      case 'DASH':
      default: return `${baseName} - ${suffix}`;
    }
  };

  // Combined Affixes Preview (Prefix + Base Name + Suffix)
  const formatAffixesPreview = (baseName, { prefix, prefixFormat, prependPrefix, suffix, suffixFormat, appendSuffix }) => {
    let result = baseName;
    if (prependPrefix && prefix) {
      result = formatPrefixPreview(result, prefix, prefixFormat);
    }
    if (appendSuffix && suffix) {
      result = formatSuffixPreview(result, suffix, suffixFormat);
    }
    return result;
  };

  // Fetch Community Aggregate Data (Multi-Group)
  const fetchCommunityData = useCallback(async (
    groupIdsToFetch = selectedMultiGroupIds,
    appendSuffix = appendGroupSuffix,
    suffixFormat = groupSuffixFormat,
    prependPrefix = prependGroupPrefix,
    prefixFormat = groupPrefixFormat
  ) => {
    setLoadingCommunity(true);
    try {
      const body = {
        groupIds: groupIdsToFetch.length === 0 ? ['ALL'] : groupIdsToFetch,
        appendGroupSuffix: appendSuffix,
        groupSuffixFormat: suffixFormat,
        prependGroupPrefix: prependPrefix,
        groupPrefixFormat: prefixFormat
      };
      const res = await fetch('/api/crm/whatsapp/groups/community/aggregate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (res.ok) {
        const data = await res.json();
        setCommunityData(data);
      } else {
        showToast('Failed to fetch community aggregate data', true);
      }
    } catch {
      showToast('Network error fetching community data', true);
    } finally {
      setLoadingCommunity(false);
    }
  }, [selectedMultiGroupIds, appendGroupSuffix, groupSuffixFormat, prependGroupPrefix, groupPrefixFormat]);

  // Fetch Single Group Participants
  const fetchGroupParticipants = useCallback(async (
    groupId,
    appendSuffix = appendGroupSuffix,
    suffixFormat = groupSuffixFormat,
    prependPrefix = prependGroupPrefix,
    prefixFormat = groupPrefixFormat
  ) => {
    if (!groupId) {
      setGroupParticipants([]);
      return;
    }
    setLoadingParticipants(true);
    try {
      const queryParams = new URLSearchParams({
        appendGroupSuffix: String(appendSuffix),
        groupSuffixFormat: suffixFormat,
        prependGroupPrefix: String(prependPrefix),
        groupPrefixFormat: prefixFormat
      });
      const res = await fetch(`/api/crm/whatsapp/groups/${encodeURIComponent(groupId)}/participants?${queryParams.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setGroupParticipants(Array.isArray(data.participants) ? data.participants : []);
      } else {
        showToast('Could not load participants from WhatsApp.', true);
        setGroupParticipants([]);
      }
    } catch {
      showToast('Network error fetching group participants', true);
      setGroupParticipants([]);
    } finally {
      setLoadingParticipants(false);
    }
  }, [appendGroupSuffix, groupSuffixFormat, prependGroupPrefix, groupPrefixFormat]);

  // Fetch initial data (Groups, Settings, Members, Community Data)
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [groupsRes, settingsRes, membersRes] = await Promise.all([
        fetch(`/api/crm/whatsapp/groups`),
        fetch(`/api/crm/whatsapp/manager/settings`),
        fetch(`/api/crm/whatsapp/manager/members`)
      ]);

      let loadedGroups = [];
      if (groupsRes.ok) {
        const groupsData = await groupsRes.json();
        loadedGroups = Array.isArray(groupsData) ? groupsData : [];
        setGroups(loadedGroups);
      }

      let loadedSelectedIds = [];
      let loadedAppendSuffix = false;
      let loadedSuffixFormat = 'DASH';
      let loadedSuffixMap = {};
      let loadedDefaultSuffix = '';

      let loadedPrependPrefix = false;
      let loadedPrefixFormat = 'DASH';
      let loadedPrefixMap = {};
      let loadedDefaultPrefix = '';
      let loadedCustomStaticPrefix = '';

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(prev => ({ ...prev, ...settingsData }));

        if (settingsData.selectedGroupIds) {
          try {
            const parsed = typeof settingsData.selectedGroupIds === 'string'
              ? JSON.parse(settingsData.selectedGroupIds)
              : settingsData.selectedGroupIds;
            if (Array.isArray(parsed) && parsed.length > 0 && parsed[0] !== 'ALL') {
              loadedSelectedIds = parsed;
              setSelectedMultiGroupIds(parsed);
            }
          } catch {}
        }

        if (settingsData.groupSuffixMap) {
          try {
            const parsedMap = typeof settingsData.groupSuffixMap === 'string'
              ? JSON.parse(settingsData.groupSuffixMap)
              : settingsData.groupSuffixMap;
            if (parsedMap && typeof parsedMap === 'object') {
              loadedSuffixMap = parsedMap;
              setGroupSuffixMap(parsedMap);
            }
          } catch {}
        }

        if (settingsData.appendGroupSuffix !== undefined) {
          loadedAppendSuffix = Boolean(settingsData.appendGroupSuffix);
          setAppendGroupSuffix(loadedAppendSuffix);
        }

        if (settingsData.groupSuffixFormat) {
          loadedSuffixFormat = settingsData.groupSuffixFormat;
          setGroupSuffixFormat(loadedSuffixFormat);
        }

        if (settingsData.defaultGroupSuffix) {
          loadedDefaultSuffix = settingsData.defaultGroupSuffix;
          setDefaultGroupSuffix(loadedDefaultSuffix);
        }

        // Prefix Settings
        if (settingsData.groupPrefixMap) {
          try {
            const parsedPrefixMap = typeof settingsData.groupPrefixMap === 'string'
              ? JSON.parse(settingsData.groupPrefixMap)
              : settingsData.groupPrefixMap;
            if (parsedPrefixMap && typeof parsedPrefixMap === 'object') {
              loadedPrefixMap = parsedPrefixMap;
              setGroupPrefixMap(parsedPrefixMap);
            }
          } catch {}
        }

        if (settingsData.prependGroupPrefix !== undefined) {
          loadedPrependPrefix = Boolean(settingsData.prependGroupPrefix);
          setPrependGroupPrefix(loadedPrependPrefix);
        }

        if (settingsData.groupPrefixFormat) {
          loadedPrefixFormat = settingsData.groupPrefixFormat;
          setGroupPrefixFormat(loadedPrefixFormat);
        }

        if (settingsData.defaultGroupPrefix) {
          loadedDefaultPrefix = settingsData.defaultGroupPrefix;
          setDefaultGroupPrefix(loadedDefaultPrefix);
        }

        if (settingsData.customStaticPrefix) {
          loadedCustomStaticPrefix = settingsData.customStaticPrefix;
          setCustomStaticPrefix(loadedCustomStaticPrefix);
        }
      }

      if (membersRes.ok) {
        const membersData = await membersRes.json();
        setMembers(Array.isArray(membersData) ? membersData : []);
      }

      // Auto-select first group for Single Group view if none selected
      if (loadedGroups.length > 0) {
        setSelectedGroupId(prevId => {
          const targetId = prevId || loadedGroups[0].id;
          const targetGroup = loadedGroups.find(g => g.id === targetId) || loadedGroups[0];
          const suffixDraft = loadedSuffixMap[targetGroup.id] || cleanGroupTitleToSuffix(targetGroup.name);
          setSingleGroupSuffixDraft(suffixDraft);
          const prefixDraft = loadedPrefixMap[targetGroup.id] || loadedCustomStaticPrefix || cleanGroupTitleToSuffix(targetGroup.name);
          setSingleGroupPrefixDraft(prefixDraft);
          fetchGroupParticipants(targetGroup.id, loadedAppendSuffix, loadedSuffixFormat, loadedPrependPrefix, loadedPrefixFormat);
          return targetId;
        });
      }

      // Preload Community Aggregate
      fetchCommunityData(loadedSelectedIds, loadedAppendSuffix, loadedSuffixFormat, loadedPrependPrefix, loadedPrefixFormat);
    } catch (err) {
      console.error('Error loading WhatsApp Manager data:', err);
    } finally {
      setLoading(false);
    }
  }, [fetchCommunityData, fetchGroupParticipants]);

  const initialLoadedRef = useRef(false);
  useEffect(() => {
    if (!initialLoadedRef.current) {
      initialLoadedRef.current = true;
      fetchData();
    }
  }, [fetchData]);

  // ─── Database Save, Suffix & Prefix Handlers ───

  // Save all group selections, prefix and suffix settings permanently to DB
  const handleSaveGroupSelectionAndSuffixes = async (
    customSelectedIds = selectedMultiGroupIds,
    customSuffixMap = groupSuffixMap,
    customAppendSuffix = appendGroupSuffix,
    customSuffixFormat = groupSuffixFormat,
    customPrefixMap = groupPrefixMap,
    customPrependPrefix = prependGroupPrefix,
    customPrefixFormat = groupPrefixFormat,
    customStaticPref = customStaticPrefix
  ) => {
    setSavingGroupSettings(true);
    try {
      const res = await fetch('/api/crm/whatsapp/manager/save-group-selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedGroupIds: customSelectedIds,
          groupSuffixMap: customSuffixMap,
          appendGroupSuffix: customAppendSuffix,
          groupSuffixFormat: customSuffixFormat,
          defaultGroupSuffix: defaultGroupSuffix,
          groupPrefixMap: customPrefixMap,
          prependGroupPrefix: customPrependPrefix,
          groupPrefixFormat: customPrefixFormat,
          defaultGroupPrefix: defaultGroupPrefix,
          customStaticPrefix: customStaticPref
        })
      });

      if (res.ok) {
        showToast('💾 Group selection, prefix & suffix settings saved permanently in Database!');
        // Refresh community and group data with the new settings
        fetchCommunityData(customSelectedIds, customAppendSuffix, customSuffixFormat, customPrependPrefix, customPrefixFormat);
        if (selectedGroupId) {
          fetchGroupParticipants(selectedGroupId, customAppendSuffix, customSuffixFormat, customPrependPrefix, customPrefixFormat);
        }
      } else {
        showToast('Failed to save group settings to database', true);
      }
    } catch {
      showToast('Network error saving group settings to database', true);
    } finally {
      setSavingGroupSettings(false);
    }
  };

  // Quick toggle appendGroupSuffix and persist to DB
  const handleToggleAppendGroupSuffix = async () => {
    const nextVal = !appendGroupSuffix;
    setAppendGroupSuffix(nextVal);
    await handleSaveGroupSelectionAndSuffixes(
      selectedMultiGroupIds,
      groupSuffixMap,
      nextVal,
      groupSuffixFormat,
      groupPrefixMap,
      prependGroupPrefix,
      groupPrefixFormat,
      customStaticPrefix
    );
  };

  // Change suffix delimiter format and persist to DB
  const handleChangeGroupSuffixFormat = async (newFormat) => {
    setGroupSuffixFormat(newFormat);
    await handleSaveGroupSelectionAndSuffixes(
      selectedMultiGroupIds,
      groupSuffixMap,
      appendGroupSuffix,
      newFormat,
      groupPrefixMap,
      prependGroupPrefix,
      groupPrefixFormat,
      customStaticPrefix
    );
  };

  // Quick toggle prependGroupPrefix and persist to DB
  const handleTogglePrependGroupPrefix = async () => {
    const nextVal = !prependGroupPrefix;
    setPrependGroupPrefix(nextVal);
    await handleSaveGroupSelectionAndSuffixes(
      selectedMultiGroupIds,
      groupSuffixMap,
      appendGroupSuffix,
      groupSuffixFormat,
      groupPrefixMap,
      nextVal,
      groupPrefixFormat,
      customStaticPrefix
    );
  };

  // Change prefix delimiter format and persist to DB
  const handleChangeGroupPrefixFormat = async (newFormat) => {
    setGroupPrefixFormat(newFormat);
    await handleSaveGroupSelectionAndSuffixes(
      selectedMultiGroupIds,
      groupSuffixMap,
      appendGroupSuffix,
      groupSuffixFormat,
      groupPrefixMap,
      prependGroupPrefix,
      newFormat,
      customStaticPrefix
    );
  };

  // Auto-generate clean suffixes for all groups
  const handleAutoGenerateSuffixes = () => {
    const updated = { ...groupSuffixMap };
    let count = 0;
    groups.forEach(g => {
      if (!updated[g.id] || !updated[g.id].trim()) {
        updated[g.id] = cleanGroupTitleToSuffix(g.name);
        count++;
      }
    });
    setGroupSuffixMap(updated);
    showToast(`⚡ Generated suffixes for ${count} groups! Click "Save to DB" to persist.`);
  };

  // Auto-generate clean prefixes for all groups
  const handleAutoGeneratePrefixes = () => {
    const updated = { ...groupPrefixMap };
    let count = 0;
    groups.forEach(g => {
      if (!updated[g.id] || !updated[g.id].trim()) {
        updated[g.id] = cleanGroupTitleToSuffix(g.name);
        count++;
      }
    });
    setGroupPrefixMap(updated);
    showToast(`⚡ Generated prefixes for ${count} groups! Click "Save to DB" to persist.`);
  };

  // Update suffix for a single group in local state
  const handleUpdateGroupSuffix = (groupId, newSuffix) => {
    setGroupSuffixMap(prev => ({
      ...prev,
      [groupId]: newSuffix
    }));
  };

  // Update prefix for a single group in local state
  const handleUpdateGroupPrefix = (groupId, newPrefix) => {
    setGroupPrefixMap(prev => ({
      ...prev,
      [groupId]: newPrefix
    }));
  };

  // Switch Group in Single Group Mode
  const handleSelectGroup = (gId) => {
    setSelectedGroupId(gId);
    if (gId) {
      const currentGrp = groups.find(g => g.id === gId);
      const suffixDraft = groupSuffixMap[gId] || cleanGroupTitleToSuffix(currentGrp?.name || '');
      setSingleGroupSuffixDraft(suffixDraft);
      const prefixDraft = groupPrefixMap[gId] || customStaticPrefix || cleanGroupTitleToSuffix(currentGrp?.name || '');
      setSingleGroupPrefixDraft(prefixDraft);
      fetchGroupParticipants(gId, appendGroupSuffix, groupSuffixFormat, prependGroupPrefix, groupPrefixFormat);
    } else {
      setGroupParticipants([]);
      setSingleGroupSuffixDraft('');
      setSingleGroupPrefixDraft('');
    }
  };

  // Save affixes specifically for currently selected single group
  const handleSaveSingleGroupAffixes = async () => {
    if (!selectedGroupId) return;
    const updatedSuffixMap = {
      ...groupSuffixMap,
      [selectedGroupId]: singleGroupSuffixDraft.trim()
    };
    const updatedPrefixMap = {
      ...groupPrefixMap,
      [selectedGroupId]: singleGroupPrefixDraft.trim()
    };
    setGroupSuffixMap(updatedSuffixMap);
    setGroupPrefixMap(updatedPrefixMap);
    await handleSaveGroupSelectionAndSuffixes(
      selectedMultiGroupIds,
      updatedSuffixMap,
      appendGroupSuffix,
      groupSuffixFormat,
      updatedPrefixMap,
      prependGroupPrefix,
      groupPrefixFormat,
      customStaticPrefix
    );
  };

  // Apply Multi-Group Filter and Save to DB
  const handleApplyMultiGroupFilter = (newSelectedIds) => {
    setSelectedMultiGroupIds(newSelectedIds);
    handleSaveGroupSelectionAndSuffixes(
      newSelectedIds,
      groupSuffixMap,
      appendGroupSuffix,
      groupSuffixFormat,
      groupPrefixMap,
      prependGroupPrefix,
      groupPrefixFormat,
      customStaticPrefix
    );
    setShowMultiGroupModal(false);
  };

  // ─── Export Handlers ───

  // Download Google Contacts CSV (Handles both Community and Single modes with Prefix & Suffix)
  const handleDownloadGoogleContacts = () => {
    const isCommunity = viewMode === 'COMMUNITY';
    const participantsToExport = isCommunity ? communityData.participants : groupParticipants;

    if (!participantsToExport || participantsToExport.length === 0) {
      showToast('No contacts available to export.', true);
      return;
    }

    const currentGroup = groups.find(g => g.id === selectedGroupId);
    const defaultLabel = isCommunity 
      ? 'WhatsApp Community' 
      : (currentGroup ? currentGroup.name : 'WhatsApp Group');

    const safeFilename = isCommunity
      ? `google_contacts_community_merged_${communityData.uniqueReach || participantsToExport.length}_farmers.csv`
      : `google_contacts_${defaultLabel.replace(/[^a-zA-Z0-9_\u0900-\u097F-]/g, '_').slice(0, 30)}.csv`;

    const formattedContacts = participantsToExport.map(p => {
      const prefix = exportOptions.namePrefix.trim() ? `${exportOptions.namePrefix.trim()} ` : '';
      
      // Determine resolved name: with prefix & suffix if enabled
      let resolvedBaseName = (prependGroupPrefix || appendGroupSuffix) 
        ? (p.nameWithAffixes || p.nameWithSuffix || p.name) 
        : (p.formattedNameVillage || p.name || p.busyAccountName || (p.mobileNo ? `Customer ${p.mobileNo}` : 'WhatsApp Privacy User'));

      let groupLabel = defaultLabel;
      let notes = '';

      if (isCommunity && p.groups && Array.isArray(p.groups) && p.groups.length > 0) {
        const gNames = p.groups.map(g => (typeof g === 'string' ? g : (g?.name || 'Group')).replace(/[:]/g, '-').trim());
        groupLabel = `WhatsApp Community ::: ${gNames.join(' ::: ')}`;
        notes = `Present in ${p.groupCount || p.groups.length || 1} WhatsApp Groups: ${gNames.join(', ')} | Role: ${p.role || 'Member'}`;
        if (p.groupPrefix) notes += ` | Prefix: ${p.groupPrefix}`;
        if (p.groupSuffix) notes += ` | Suffix: ${p.groupSuffix}`;
      } else {
        notes = `WhatsApp Group: ${defaultLabel} | Role: ${p.role || 'Member'}${p.pushname ? ` | WhatsApp Name: ${p.pushname}` : ''}`;
        if (p.groupPrefix) notes += ` | Prefix: ${p.groupPrefix}`;
        if (p.groupSuffix) notes += ` | Suffix: ${p.groupSuffix}`;
      }

      if (exportOptions.customLabel.trim()) {
        groupLabel = `${exportOptions.customLabel.trim()} ::: ${groupLabel}`;
      }

      return {
        name: `${prefix}${resolvedBaseName}`,
        partyName: `${prefix}${resolvedBaseName}`,
        mobileNo: p.mobileNo,
        town: p.town || '',
        address: p.town || '',
        accountCode: p.accountCode || '',
        notes,
        customGroupLabel: groupLabel
      };
    });

    downloadGoogleContactsCsv(formattedContacts, safeFilename, {
      groupLabel: exportOptions.customLabel.trim() || (isCommunity ? 'WhatsApp Community' : defaultLabel),
      includeTownInName: exportOptions.includeTown
    });

    showToast(`✅ Exported ${formattedContacts.length} deduplicated contacts for Google Contacts!`);
    setShowExportOptionsModal(false);
  };

  // Download Standard CSV / Excel (with Prefix & Suffix support)
  const handleDownloadStandardCsv = () => {
    const isCommunity = viewMode === 'COMMUNITY';
    const participantsToExport = isCommunity ? communityData.participants : groupParticipants;

    if (!participantsToExport || participantsToExport.length === 0) {
      showToast('No contacts available to export.', true);
      return;
    }

    const currentGroup = groups.find(g => g.id === selectedGroupId);
    const safeFilename = isCommunity
      ? `whatsapp_community_merged_${communityData.uniqueReach || participantsToExport.length}_farmers.csv`
      : `whatsapp_group_${(currentGroup?.name || 'group').replace(/[^a-zA-Z0-9_\u0900-\u097F-]/g, '_').slice(0, 30)}.csv`;

    let headers = [];
    let rows = [];

    if (isCommunity) {
      headers = [
        'Sr No',
        'Contact Name',
        'Mobile Number',
        'Groups Count',
        'Community Groups List',
        'Cross Group Overlap',
        'Group Role',
        'Group Prefix',
        'Group Suffix',
        'Busy ERP Customer',
        'Busy Account Code',
        'Village / Station'
      ];
      rows = participantsToExport.map((p, idx) => {
        const cleanMobile = p.mobileNo ? String(p.mobileNo).replace(/\D/g, '').slice(-10) : '';
        const fallback = cleanMobile ? `Customer ${cleanMobile}` : 'WhatsApp Privacy User';
        return [
          idx + 1,
          (prependGroupPrefix || appendGroupSuffix) ? (p.nameWithAffixes || p.nameWithSuffix || p.name) : (p.formattedNameVillage || p.name || p.busyAccountName || fallback),
          cleanMobile ? `'+91${cleanMobile}` : (p.isLid ? 'Privacy Protected' : ''),
          p.groupCount || (Array.isArray(p.groups) ? p.groups.length : 1),
          p.groupNames || (Array.isArray(p.groups) ? p.groups.map(g => (typeof g === 'string' ? g : (g?.name || 'Group'))).join('; ') : 'WhatsApp Group'),
          p.isMultiGroup ? `YES (${p.groupCount || (Array.isArray(p.groups) ? p.groups.length : 1)} Groups)` : 'NO (1 Group)',
          p.role || 'Member',
          p.groupPrefix || '',
          p.groupSuffix || '',
          p.isBusyCustomer ? 'YES' : 'NO',
          p.accountCode || '',
          p.town || ''
        ];
      });
    } else {
      const gName = currentGroup ? currentGroup.name : 'WhatsApp Group';
      headers = [
        'Sr No',
        'Contact Name',
        'Mobile Number',
        'Group Role',
        'Group Prefix',
        'Group Suffix',
        'Busy ERP Customer',
        'Busy Account Code',
        'Village / Town',
        'WhatsApp Group'
      ];
      rows = participantsToExport.map((p, idx) => {
        const cleanMobile = p.mobileNo ? String(p.mobileNo).replace(/\D/g, '').slice(-10) : '';
        const fallback = cleanMobile ? `Customer ${cleanMobile}` : 'WhatsApp Privacy User';
        return [
          idx + 1,
          (prependGroupPrefix || appendGroupSuffix) ? (p.nameWithAffixes || p.nameWithSuffix || p.name) : (p.formattedNameVillage || p.name || p.busyAccountName || fallback),
          cleanMobile ? `'+91${cleanMobile}` : (p.isLid ? 'Privacy Protected' : ''),
          p.role || 'Member',
          p.groupPrefix || singleGroupPrefixDraft || '',
          p.groupSuffix || singleGroupSuffixDraft || '',
          p.isBusyCustomer ? 'YES' : 'NO',
          p.accountCode || '',
          p.town || '',
          gName
        ];
      });
    }

    exportToCsv(safeFilename, headers, rows);
    showToast(`✅ Exported ${participantsToExport.length} contacts as Excel CSV!`);
  };

  // Copy All Unique Phone Numbers
  const handleCopyNumbers = () => {
    const isCommunity = viewMode === 'COMMUNITY';
    const participantsToExport = isCommunity ? communityData.participants : groupParticipants;

    if (!participantsToExport || participantsToExport.length === 0) {
      showToast('No contacts to copy.', true);
      return;
    }

    const numbers = participantsToExport
      .map(p => p.mobileNo)
      .filter(Boolean)
      .map(n => String(n).replace(/[^0-9]/g, '').slice(-10))
      .filter(n => n.length === 10 && /^[6-9]/.test(n));

    const uniqueNumbers = [...new Set(numbers)];
    if (uniqueNumbers.length === 0) {
      showToast('No valid mobile numbers found.', true);
      return;
    }

    navigator.clipboard.writeText(uniqueNumbers.join(', '));
    setCopiedNumbers(true);
    setTimeout(() => setCopiedNumbers(false), 3000);
    showToast(`📋 Copied ${uniqueNumbers.length} unique 10-digit mobile numbers to clipboard!`);
  };

  // Deferred search values for silky smooth, non-blocking 60fps typing
  const deferredCommunitySearch = useDeferredValue(communitySearch);
  const deferredParticipantSearch = useDeferredValue(participantSearch);

  // High-performance pagination states (prevents rendering 4,000+ DOM nodes simultaneously)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50); // Options: 25, 50, 100, 250, 500, 'ALL'

  // Reset to page 1 whenever search, filter, or view mode changes
  useEffect(() => {
    setCurrentPage(1);
  }, [deferredCommunitySearch, deferredParticipantSearch, communityFilter, participantFilter, viewMode, selectedGroupId]);

  // Filtered Community Participants (Optimized & Non-blocking)
  const filteredCommunityParticipants = useMemo(() => {
    const list = communityData.participants || [];
    if (!list.length) return [];

    const q = (deferredCommunitySearch || '').trim().toLowerCase();
    const filter = communityFilter;

    return list.filter(p => {
      // Filter Chips
      if (filter === 'MULTI' && !p.isMultiGroup) return false;
      if (filter === 'SINGLE' && p.isMultiGroup) return false;
      if (filter === 'BUSY' && !p.isBusyCustomer) return false;
      if (filter === 'LEADS' && p.isBusyCustomer) return false;
      if (filter === 'ADMINS' && !p.isAdmin && !p.isSuperAdmin) return false;

      // Text Search with fast short-circuiting
      if (q) {
        if (p.mobileNo && p.mobileNo.includes(q)) return true;
        if (p.name && p.name.toLowerCase().includes(q)) return true;
        if (p.busyAccountName && p.busyAccountName.toLowerCase().includes(q)) return true;
        if (p.formattedNameVillage && p.formattedNameVillage.toLowerCase().includes(q)) return true;
        if ((p.village && p.village.toLowerCase().includes(q)) || (p.town && p.town.toLowerCase().includes(q))) return true;
        if (p.accountCode && String(p.accountCode).toLowerCase().includes(q)) return true;
        if (p.groupNames && p.groupNames.toLowerCase().includes(q)) return true;
        return false;
      }
      return true;
    });
  }, [communityData.participants, communityFilter, deferredCommunitySearch]);

  // Filtered Single Group Participants (Optimized)
  const filteredSingleParticipants = useMemo(() => {
    const list = groupParticipants || [];
    if (!list.length) return [];

    const q = (deferredParticipantSearch || '').trim().toLowerCase();
    const filter = participantFilter;

    return list.filter(p => {
      if (filter === 'BUSY' && !p.isBusyCustomer) return false;
      if (filter === 'LEADS' && p.isBusyCustomer) return false;
      if (filter === 'ADMINS' && !p.isAdmin && !p.isSuperAdmin) return false;

      if (q) {
        if (p.mobileNo && p.mobileNo.includes(q)) return true;
        if (p.name && p.name.toLowerCase().includes(q)) return true;
        if (p.busyAccountName && p.busyAccountName.toLowerCase().includes(q)) return true;
        if (p.formattedNameVillage && p.formattedNameVillage.toLowerCase().includes(q)) return true;
        if ((p.village && p.village.toLowerCase().includes(q)) || (p.town && p.town.toLowerCase().includes(q))) return true;
        if (p.accountCode && String(p.accountCode).toLowerCase().includes(q)) return true;
        return false;
      }
      return true;
    });
  }, [groupParticipants, participantFilter, deferredParticipantSearch]);

  // Active dataset & fast pagination slice
  const activeParticipantsList = viewMode === 'COMMUNITY' ? filteredCommunityParticipants : filteredSingleParticipants;
  const currentTotalRecords = activeParticipantsList.length;

  const effectivePageSize = pageSize === 'ALL' ? (currentTotalRecords || 1) : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(currentTotalRecords / effectivePageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedParticipants = useMemo(() => {
    if (pageSize === 'ALL') return activeParticipantsList;
    const start = (safePage - 1) * effectivePageSize;
    return activeParticipantsList.slice(start, start + effectivePageSize);
  }, [activeParticipantsList, safePage, effectivePageSize, pageSize]);

  const startIndex = (safePage - 1) * effectivePageSize;
  const endIndex = Math.min(startIndex + (pageSize === 'ALL' ? currentTotalRecords : effectivePageSize), currentTotalRecords);

  // Filtered Stored Register Members
  const filteredMembers = useMemo(() => {
    return members.filter(m => {
      if (m.status === 'REMOVED') return false;
      if (selectedGroupFilter !== 'ALL' && m.groupId !== selectedGroupFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          (m.partyName && m.partyName.toLowerCase().includes(q)) ||
          (m.mobileNo && m.mobileNo.includes(q)) ||
          (m.groupName && m.groupName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [members, selectedGroupFilter, search]);

  const activeMemberCount = members.filter(m => m.status === 'ACTIVE').length;
  const currentSingleGroupObj = groups.find(g => g.id === selectedGroupId);

  const selectedGroupsLabel = selectedMultiGroupIds.length === 0
    ? `All ${groups.length} Groups`
    : `${selectedMultiGroupIds.length} of ${groups.length} Groups`;

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 9999,
          padding: '0.75rem 1.25rem',
          borderRadius: 'var(--radius-md)',
          background: toastMessage.isError ? '#ef4444' : '#10b981',
          color: '#fff',
          fontWeight: 600,
          fontSize: '0.85rem',
          boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          {toastMessage.isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toastMessage.msg}</span>
        </div>
      )}

      {/* ─── Ultra-Modern Page Header ─── */}
      <div className="wa-studio-header">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: '280px' }}>
            <div className="wa-brand-icon-badge">
              <Users size={26} strokeWidth={2.2} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                  WhatsApp Manager & Contact Studio
                </h1>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  background: 'rgba(37, 211, 102, 0.12)',
                  color: '#059669',
                  border: '1px solid rgba(37, 211, 102, 0.3)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '9999px'
                }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#25D366', display: 'inline-block' }} />
                  {groups.length} Groups Active
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Community Deduplication • Cross-Group Overlap Intelligence • Google Contacts Studio • Direct Customer Lookup
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <WhatsAppHealthBadge showFullDetails={false} />

            <button
              onClick={() => {
                fetchData();
                if (viewMode === 'COMMUNITY') {
                  fetchCommunityData();
                } else if (selectedGroupId) {
                  fetchGroupParticipants(selectedGroupId);
                }
              }}
              className="btn btn-secondary"
              title="Refresh groups and participants"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 0.95rem', fontSize: '0.825rem', fontWeight: 600, borderRadius: 'var(--radius-md)' }}
            >
              <RefreshCw size={14} className={loading || loadingParticipants || loadingCommunity ? 'spinning' : ''} />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => {
                setLookupPhoneInput('');
                setLookupResult(null);
                setShowLookupModal(true);
              }}
              className="btn btn-secondary"
              title="Find any WhatsApp number in BusySync customer database"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1rem',
                fontSize: '0.825rem',
                fontWeight: 700,
                border: '1.5px solid rgba(37, 99, 235, 0.4)',
                background: 'rgba(37, 99, 235, 0.08)',
                color: 'var(--accent-primary)',
                borderRadius: 'var(--radius-md)',
                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.1)'
              }}
            >
              <Search size={14} />
              <span>Find in BusySync</span>
            </button>

            <button
              onClick={() => setShowAddModal(true)}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.05rem', fontSize: '0.825rem', fontWeight: 700, borderRadius: 'var(--radius-md)' }}
            >
              <UserPlus size={15} />
              <span>Add Member</span>
            </button>
          </div>
        </div>
      </div>

      {/* ─── Modern Segmented Navigation Tabs ─── */}
      <div className="wa-nav-tabs-container">
        <button
          onClick={() => setActiveTab('contacts')}
          className={`wa-nav-tab-btn ${activeTab === 'contacts' ? 'active' : ''}`}
        >
          <Network size={16} />
          <span>Community Contacts & Studio</span>
          {communityData.uniqueReach > 0 && (
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              background: activeTab === 'contacts' ? 'rgba(255,255,255,0.25)' : 'var(--accent-primary)',
              color: '#fff',
              padding: '0.12rem 0.5rem',
              borderRadius: '9999px'
            }}>
              {communityData.uniqueReach.toLocaleString()} Unique
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('erp-autoshare')}
          className={`wa-nav-tab-btn ${activeTab === 'erp-autoshare' ? 'active-emerald' : ''}`}
        >
          <ShieldCheck size={16} />
          <span>ERP Auto-Share</span>
        </button>

        <button
          onClick={() => setActiveTab('builder')}
          className={`wa-nav-tab-btn ${activeTab === 'builder' ? 'active-emerald' : ''}`}
        >
          <Zap size={16} />
          <span>Community Builder 🌾</span>
          <span style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            background: activeTab === 'builder' ? 'rgba(255,255,255,0.25)' : 'rgba(16, 185, 129, 0.15)',
            color: activeTab === 'builder' ? '#fff' : '#10b981',
            padding: '0.12rem 0.45rem',
            borderRadius: '9999px'
          }}>
            Growth Engine
          </span>
        </button>

        <button
          onClick={() => setActiveTab('register')}
          className={`wa-nav-tab-btn ${activeTab === 'register' ? 'active' : ''}`}
        >
          <Layers size={16} />
          <span>Stored Register</span>
          <span style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            background: activeTab === 'register' ? 'rgba(255,255,255,0.25)' : 'var(--glass-bg-hover)',
            color: activeTab === 'register' ? '#fff' : 'var(--text-secondary)',
            padding: '0.12rem 0.5rem',
            borderRadius: '9999px'
          }}>
            {activeMemberCount}
          </span>
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: COMMUNITY CONTACTS & OVERLAP STUDIO                           */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'erp-autoshare' && <ErpAutoSharePanel />}
      {activeTab === 'contacts' && (
        <div>
          {groups.length === 0 && !loading && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(239, 68, 68, 0.06) 100%)',
              border: '1.5px solid rgba(245, 158, 11, 0.3)',
              borderRadius: 'var(--radius-lg)',
              padding: '1rem 1.25rem',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <AlertCircle size={22} color="#f59e0b" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    No WhatsApp Groups Loaded Yet
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                    Ensure your WhatsApp Gateway is connected in the top status bar. You can click &quot;Refresh Groups&quot; to fetch the latest group list from your WhatsApp session.
                  </div>
                </div>
              </div>
              <button
                onClick={() => fetchData()}
                className="btn btn-secondary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700 }}
              >
                <RefreshCw size={14} />
                <span>Refresh Groups Now</span>
              </button>
            </div>
          )}
          
          {/* Mode Switcher & Community Control Banner */}
          <div className="content-card" style={{ marginBottom: '1.25rem', border: '1px solid rgba(59, 130, 246, 0.22)', boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}>
            <div style={{ padding: '1.25rem' }}>
              
              {/* Top Controls Row */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.25rem' }}>
                
                {/* Mode Selector Toggle */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', padding: '0.3rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <button
                    onClick={() => {
                      setViewMode('COMMUNITY');
                      if (communityData.participants.length === 0) fetchCommunityData();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.5rem 1rem',
                      fontSize: '0.825rem',
                      fontWeight: 700,
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      background: viewMode === 'COMMUNITY' ? 'var(--accent-primary)' : 'transparent',
                      color: viewMode === 'COMMUNITY' ? '#ffffff' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: viewMode === 'COMMUNITY' ? '0 2px 8px rgba(37, 99, 235, 0.3)' : 'none'
                    }}
                  >
                    <Globe size={15} />
                    <span>Multi-Group Community (Merged & Deduplicated)</span>
                  </button>

                  <button
                    onClick={() => setViewMode('SINGLE')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.5rem 1rem',
                      fontSize: '0.825rem',
                      fontWeight: 700,
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      background: viewMode === 'SINGLE' ? 'var(--accent-primary)' : 'transparent',
                      color: viewMode === 'SINGLE' ? '#ffffff' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: viewMode === 'SINGLE' ? '0 2px 8px rgba(37, 99, 235, 0.3)' : 'none'
                    }}
                  >
                    <MessageSquare size={15} />
                    <span>Single Group View</span>
                  </button>
                </div>

                {/* Main Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  
                  {/* Download Google Contacts CSV */}
                  <button
                    onClick={handleDownloadGoogleContacts}
                    disabled={viewMode === 'COMMUNITY' ? (loadingCommunity || communityData.participants.length === 0) : (loadingParticipants || groupParticipants.length === 0)}
                    className="wa-action-btn-green"
                    title="Export in official Google Contacts CSV format for direct import into contacts.google.com"
                  >
                    <Download size={16} />
                    <span>Download {viewMode === 'COMMUNITY' ? 'Merged ' : ''}Google Contacts CSV</span>
                  </button>

                  {/* Standard CSV / Excel */}
                  <button
                    onClick={handleDownloadStandardCsv}
                    disabled={viewMode === 'COMMUNITY' ? (loadingCommunity || communityData.participants.length === 0) : (loadingParticipants || groupParticipants.length === 0)}
                    className="btn"
                    title="Download Excel / Standard CSV spreadsheet"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.6rem 1rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(59, 130, 246, 0.25)'
                    }}
                  >
                    <FileSpreadsheet size={16} />
                    <span>Excel CSV</span>
                  </button>

                  {/* Copy Numbers */}
                  <button
                    onClick={handleCopyNumbers}
                    disabled={viewMode === 'COMMUNITY' ? (loadingCommunity || communityData.participants.length === 0) : (loadingParticipants || groupParticipants.length === 0)}
                    className="btn btn-secondary"
                    title="Copy all 10-digit mobile numbers separated by commas"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.6rem 0.95rem',
                      fontSize: '0.85rem',
                      fontWeight: 600
                    }}
                  >
                    {copiedNumbers ? <Check size={16} color="#10b981" /> : <Copy size={16} />}
                    <span>{copiedNumbers ? 'Copied!' : 'Copy Numbers'}</span>
                  </button>

                  {/* Settings Modal Trigger */}
                  <button
                    onClick={() => setShowExportOptionsModal(true)}
                    className="btn btn-secondary"
                    title="Export Preferences"
                    style={{ padding: '0.6rem 0.75rem' }}
                  >
                    <SlidersHorizontal size={16} />
                  </button>

                </div>

              </div>

              {/* ─── Mode Controls Row ─── */}
              {viewMode === 'COMMUNITY' ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.85rem',
                  padding: '0.85rem 1.15rem',
                  background: 'rgba(59, 130, 246, 0.05)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(59, 130, 246, 0.15)',
                  marginBottom: '1.25rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Network size={16} color="var(--accent-primary)" />
                      Community Scope:
                    </span>
                    <span style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: 'var(--accent-primary)',
                      padding: '0.2rem 0.65rem',
                      borderRadius: '9999px',
                      border: '1px solid rgba(59, 130, 246, 0.25)'
                    }}>
                      {selectedGroupsLabel} ({communityData.totalMemberships.toLocaleString()} Combined Seats)
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {/* Quick Group Prefix Toggle & Format Pill */}
                    <button
                      type="button"
                      onClick={handleTogglePrependGroupPrefix}
                      disabled={savingGroupSettings}
                      style={{
                        padding: '0.35rem 0.75rem',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        borderRadius: 'var(--radius-sm)',
                        border: prependGroupPrefix ? '1px solid #0284c7' : '1px solid var(--border-subtle)',
                        background: prependGroupPrefix ? 'rgba(2, 132, 199, 0.15)' : 'var(--bg-primary)',
                        color: prependGroupPrefix ? '#0284c7' : 'var(--text-tertiary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                      title="Toggle prepending group prefix to customer names in directory and exports"
                    >
                      <span>🏷️ Prefix:</span>
                      <span style={{ fontWeight: 800 }}>{prependGroupPrefix ? 'ON' : 'OFF'}</span>
                    </button>

                    {prependGroupPrefix && (
                      <select
                        value={groupPrefixFormat}
                        onChange={e => handleChangeGroupPrefixFormat(e.target.value)}
                        style={{
                          padding: '0.35rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid rgba(2, 132, 199, 0.35)',
                          background: 'var(--bg-primary)',
                          color: '#0284c7',
                          outline: 'none',
                          cursor: 'pointer'
                        }}
                        title="Prefix format style"
                      >
                        <option value="DASH">Prefix - Name</option>
                        <option value="BRACKET">[Prefix] Name</option>
                        <option value="COLON">Prefix: Name</option>
                        <option value="SPACE">Prefix Name</option>
                      </select>
                    )}

                    {/* Quick Group Suffix Toggle & Format Pill */}
                    <button
                      type="button"
                      onClick={handleToggleAppendGroupSuffix}
                      disabled={savingGroupSettings}
                      style={{
                        padding: '0.35rem 0.75rem',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        borderRadius: 'var(--radius-sm)',
                        border: appendGroupSuffix ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                        background: appendGroupSuffix ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)',
                        color: appendGroupSuffix ? '#10b981' : 'var(--text-tertiary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                      title="Toggle appending group suffix to customer names in directory and exports"
                    >
                      <span>🏷️ Suffix:</span>
                      <span style={{ fontWeight: 800 }}>{appendGroupSuffix ? 'ON' : 'OFF'}</span>
                    </button>

                    {appendGroupSuffix && (
                      <select
                        value={groupSuffixFormat}
                        onChange={e => handleChangeGroupSuffixFormat(e.target.value)}
                        style={{
                          padding: '0.35rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          background: 'var(--bg-primary)',
                          color: '#10b981',
                          outline: 'none',
                          cursor: 'pointer'
                        }}
                        title="Suffix format style"
                      >
                        <option value="DASH">- Suffix</option>
                        <option value="PARENTHESIS">(Suffix)</option>
                        <option value="COMMA">, Suffix</option>
                        <option value="PIPE">| Suffix</option>
                      </select>
                    )}

                    <button
                      onClick={() => handleApplyMultiGroupFilter([])}
                      className="btn btn-secondary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 600 }}
                    >
                      All {groups.length} Groups
                    </button>
                    <button
                      onClick={() => setShowMultiGroupModal(true)}
                      className="btn btn-secondary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <Filter size={13} />
                      <span>Custom Select & Affixes ({selectedMultiGroupIds.length || groups.length})</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: '1rem',
                  flexWrap: 'wrap',
                  padding: '0.85rem 1.15rem',
                  background: 'rgba(59, 130, 246, 0.05)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(59, 130, 246, 0.15)'
                }}>
                  <div style={{ flex: '1 1 260px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                      <MessageSquare size={16} color="var(--accent-primary)" />
                      Select Individual WhatsApp Group
                    </label>
                    <select
                      value={selectedGroupId}
                      onChange={e => handleSelectGroup(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.85rem',
                        fontSize: '0.875rem',
                        fontWeight: 600,
                        background: 'var(--bg-primary)',
                        border: '1.5px solid var(--accent-primary)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text-primary)',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="">-- Choose WhatsApp Group ({groups.length} Available) --</option>
                      {groups.map(g => (
                        <option key={g.id} value={g.id}>
                          {g.name} — ({g.participantsCount || g.size || 0} members)
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedGroupId && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      {/* Single Group Prefix Draft */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                          Group Prefix:
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. VIP Group"
                          value={singleGroupPrefixDraft}
                          onChange={e => setSingleGroupPrefixDraft(e.target.value)}
                          style={{
                            padding: '0.45rem 0.65rem',
                            fontSize: '0.825rem',
                            fontWeight: 600,
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                            width: '130px'
                          }}
                        />
                      </div>

                      {/* Single Group Suffix Draft */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                          Group Suffix:
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Customers"
                          value={singleGroupSuffixDraft}
                          onChange={e => setSingleGroupSuffixDraft(e.target.value)}
                          style={{
                            padding: '0.45rem 0.65rem',
                            fontSize: '0.825rem',
                            fontWeight: 600,
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                            width: '130px'
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveSingleGroupAffixes}
                        disabled={savingGroupSettings}
                        className="btn btn-primary"
                        style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', fontWeight: 700, marginTop: '1.25rem' }}
                      >
                        {savingGroupSettings ? 'Saving…' : '💾 Save Affixes to DB'}
                      </button>

                      <button
                        type="button"
                        onClick={handleTogglePrependGroupPrefix}
                        disabled={savingGroupSettings}
                        style={{
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          borderRadius: 'var(--radius-sm)',
                          border: prependGroupPrefix ? '1px solid #0284c7' : '1px solid var(--border-subtle)',
                          background: prependGroupPrefix ? 'rgba(2, 132, 199, 0.15)' : 'var(--bg-primary)',
                          color: prependGroupPrefix ? '#0284c7' : 'var(--text-tertiary)',
                          cursor: 'pointer',
                          marginTop: '1.25rem'
                        }}
                      >
                        Prefix: {prependGroupPrefix ? 'ON' : 'OFF'}
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleAppendGroupSuffix}
                        disabled={savingGroupSettings}
                        style={{
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          borderRadius: 'var(--radius-sm)',
                          border: appendGroupSuffix ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                          background: appendGroupSuffix ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)',
                          color: appendGroupSuffix ? '#10b981' : 'var(--text-tertiary)',
                          cursor: 'pointer',
                          marginTop: '1.25rem'
                        }}
                      >
                        Suffix: {appendGroupSuffix ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ─── 6-Card Executive Community KPI Bar ─── */}
              {viewMode === 'COMMUNITY' ? (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.85rem'
                }}>
                  
                  {/* Card 1: Unique Community Reach */}
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(37, 99, 235, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-primary)', letterSpacing: '0.04em' }}>
                        UNIQUE REACH
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'rgba(37, 99, 235, 0.12)', color: 'var(--accent-primary)' }}>
                        <Globe size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-primary)', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.uniqueReach.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.5rem', fontWeight: 500 }}>
                      Distinct Farmers (De-duplicated)
                    </div>
                  </div>

                  {/* Card 2: Total Memberships */}
                  <div className="wa-metric-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', letterSpacing: '0.04em' }}>
                        TOTAL SEATS
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'var(--glass-bg-hover)', color: 'var(--text-secondary)' }}>
                        <Users size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.totalMemberships.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.5rem', fontWeight: 500 }}>
                      Across {communityData.selectedGroupsCount} Community Groups
                    </div>
                  </div>

                  {/* Card 3: Duplicate Overlap Saved */}
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(139, 92, 246, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#8b5cf6', letterSpacing: '0.04em' }}>
                        CROSS-GROUP OVERLAP
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6' }}>
                        <Network size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#8b5cf6', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.duplicateMemberships.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#8b5cf6', marginTop: '0.5rem', fontWeight: 600 }}>
                      {communityData.overlapPercentage}% Redundant Seats Saved
                    </div>
                  </div>

                  {/* Card 4: Multi-Group Loyalists */}
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(236, 72, 153, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#ec4899', letterSpacing: '0.04em' }}>
                        MULTI-GROUP LOYALISTS
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'rgba(236, 72, 153, 0.12)', color: '#ec4899' }}>
                        <ShieldCheck size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#ec4899', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.multiGroupCount.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.5rem', fontWeight: 500 }}>
                      Enrolled in 2 or more groups
                    </div>
                  </div>

                  {/* Card 5: Busy ERP Customers */}
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#10b981', letterSpacing: '0.04em' }}>
                        BUSY ERP CUSTOMERS
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
                        <CheckCircle2 size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.busyCustomerCount.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#10b981', marginTop: '0.5rem', fontWeight: 600 }}>
                      Verified Billed Accounts
                    </div>
                  </div>

                  {/* Card 6: Unsaved Leads */}
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(245, 158, 11, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', letterSpacing: '0.04em' }}>
                        UNSAVED LEADS
                      </span>
                      <div className="wa-metric-icon-wrap" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
                        <Smartphone size={18} />
                      </div>
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f59e0b', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                      {loadingCommunity ? '…' : communityData.unsavedLeadsCount.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#f59e0b', marginTop: '0.5rem', fontWeight: 600 }}>
                      Prospects to convert into Busy
                    </div>
                  </div>

                </div>
              ) : (
                /* Single Group Stats */
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.85rem'
                }}>
                  <div className="wa-metric-card">
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 800, letterSpacing: '0.04em' }}>TOTAL GROUP PARTICIPANTS</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
                      {loadingParticipants ? '…' : groupParticipants.length}
                    </div>
                  </div>
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                    <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 800, letterSpacing: '0.04em' }}>BUSY ERP CUSTOMERS</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981', marginTop: '0.35rem' }}>
                      {loadingParticipants ? '…' : groupParticipants.filter(p => p.isBusyCustomer).length}
                    </div>
                  </div>
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(245, 158, 11, 0.3)' }}>
                    <div style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 800, letterSpacing: '0.04em' }}>UNSAVED LEADS / NUMBERS</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.35rem' }}>
                      {loadingParticipants ? '…' : groupParticipants.filter(p => !p.isBusyCustomer).length}
                    </div>
                  </div>
                  <div className="wa-metric-card" style={{ borderColor: 'rgba(139, 92, 246, 0.3)' }}>
                    <div style={{ fontSize: '0.72rem', color: '#8b5cf6', fontWeight: 800, letterSpacing: '0.04em' }}>GROUP ADMINS</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#8b5cf6', marginTop: '0.35rem' }}>
                      {loadingParticipants ? '…' : groupParticipants.filter(p => p.isAdmin || p.isSuperAdmin).length}
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* ─── Interactive Contacts Directory Table ─── */}
          <div className="content-card">
            <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Users size={18} color="var(--accent-primary)" />
                <h3 className="content-card-title">
                  {viewMode === 'COMMUNITY'
                    ? 'Deduplicated Community Directory & Overlap Register'
                    : (currentSingleGroupObj ? `${currentSingleGroupObj.name} — Directory` : 'Group Directory')}
                </h3>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', padding: '0.2rem 0.55rem', borderRadius: 'var(--radius-sm)' }}>
                  {viewMode === 'COMMUNITY'
                    ? `${filteredCommunityParticipants.length} of ${communityData.uniqueReach} Unique Records`
                    : `${filteredSingleParticipants.length} Records`}
                </span>
              </div>

              {/* Filter Tabs & Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                
                {/* Filter Chips */}
                {viewMode === 'COMMUNITY' ? (
                  <div style={{ display: 'flex', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                    {[
                      { key: 'ALL', label: `All (${communityData.uniqueReach})` },
                      { key: 'MULTI', label: `Overlap 2+ (${communityData.multiGroupCount})` },
                      { key: 'SINGLE', label: `Single Group (${communityData.uniqueReach - communityData.multiGroupCount})` },
                      { key: 'BUSY', label: `Busy (${communityData.busyCustomerCount})` },
                      { key: 'LEADS', label: `Leads (${communityData.unsavedLeadsCount})` },
                      { key: 'ADMINS', label: `Admins (${communityData.adminCount})` }
                    ].map(f => (
                      <button
                        key={f.key}
                        onClick={() => setCommunityFilter(f.key)}
                        style={{
                          padding: '0.25rem 0.6rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: 'none',
                          borderRadius: 'var(--radius-sm)',
                          background: communityFilter === f.key ? 'var(--accent-primary)' : 'transparent',
                          color: communityFilter === f.key ? '#fff' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'flex', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    {[
                      { key: 'ALL', label: `All (${groupParticipants.length})` },
                      { key: 'BUSY', label: `Busy (${groupParticipants.filter(p => p.isBusyCustomer).length})` },
                      { key: 'LEADS', label: `Leads (${groupParticipants.filter(p => !p.isBusyCustomer).length})` },
                      { key: 'ADMINS', label: `Admins (${groupParticipants.filter(p => p.isAdmin || p.isSuperAdmin).length})` }
                    ].map(f => (
                      <button
                        key={f.key}
                        onClick={() => setParticipantFilter(f.key)}
                        style={{
                          padding: '0.25rem 0.65rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: 'none',
                          borderRadius: 'var(--radius-sm)',
                          background: participantFilter === f.key ? 'var(--accent-primary)' : 'transparent',
                          color: participantFilter === f.key ? '#fff' : 'var(--text-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Search Box */}
                <div style={{ position: 'relative', width: '220px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search name, phone, town…"
                    value={viewMode === 'COMMUNITY' ? communitySearch : participantSearch}
                    onChange={e => viewMode === 'COMMUNITY' ? setCommunitySearch(e.target.value) : setParticipantSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.75rem 0.45rem 2rem',
                      fontSize: '0.8rem',
                      fontWeight: 500,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border-strong)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                </div>

              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ width: '45px' }}>#</th>
                    <th>Contact / Farmer Name</th>
                    <th>Mobile Number</th>
                    {viewMode === 'COMMUNITY' && <th>Cross-Group Community Overlap</th>}
                    <th>Village / Town</th>
                    <th>Group Role</th>
                    <th>ERP Customer Match</th>
                    <th className="text-right" style={{ paddingRight: '1.25rem' }}>Direct Chat</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewMode === 'COMMUNITY' ? loadingCommunity : loadingParticipants) ? (
                    <tr>
                      <td colSpan={viewMode === 'COMMUNITY' ? 8 : 7} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                          <RefreshCw size={24} className="spinning" color="var(--accent-primary)" />
                          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                            {viewMode === 'COMMUNITY'
                              ? 'Aggregating and deduplicating community contacts across WhatsApp groups…'
                              : 'Extracting live group contacts from WhatsApp Web…'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : currentTotalRecords === 0 ? (
                    <tr>
                      <td colSpan={viewMode === 'COMMUNITY' ? 8 : 7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        No contacts found matching your current search or filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedParticipants.map((p, idx) => {
                      const globalIndex = pageSize === 'ALL' ? (idx + 1) : (startIndex + idx + 1);
                      return (
                        <tr key={p.id || p.mobileNo || idx}>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                            {globalIndex}
                          </td>

                        {/* Name */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div
                              className="wa-contact-avatar"
                              style={{
                                background: p.isBusyCustomer
                                  ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%)'
                                  : 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(239, 68, 68, 0.15) 100%)',
                                color: p.isBusyCustomer ? '#059669' : '#d97706',
                                border: p.isBusyCustomer ? '1.5px solid rgba(16, 185, 129, 0.35)' : '1.5px solid rgba(245, 158, 11, 0.35)'
                              }}
                            >
                              {(p.name || p.formattedNameVillage || p.partyName || (p.mobileNo ? 'C' : 'P')).charAt(0).toUpperCase()}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.875rem' }}>
                                  {(prependGroupPrefix || appendGroupSuffix)
                                    ? (p.nameWithAffixes || p.nameWithSuffix || p.name)
                                    : (p.formattedNameVillage || p.busyAccountName || p.name || (p.mobileNo ? `Customer ${p.mobileNo}` : 'WhatsApp Privacy User'))}
                                </span>
                                {p.groupPrefix && (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    color: '#0284c7',
                                    background: 'rgba(2, 132, 199, 0.12)',
                                    padding: '0.05rem 0.35rem',
                                    borderRadius: '4px',
                                    border: '1px solid rgba(2, 132, 199, 0.25)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}>
                                    ⏮️ {p.groupPrefix}
                                  </span>
                                )}
                                {p.groupSuffix && (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    color: '#10b981',
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    padding: '0.05rem 0.35rem',
                                    borderRadius: '4px',
                                    border: '1px solid rgba(16, 185, 129, 0.25)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}>
                                    ⏭️ {p.groupSuffix}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.15rem' }}>
                                {p.village && (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    color: '#10b981',
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    padding: '0.05rem 0.35rem',
                                    borderRadius: '4px'
                                  }}>
                                    📍 {p.village}
                                  </span>
                                )}
                                {p.pushname && p.pushname !== p.name && (
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                                    WA: {p.pushname}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Mobile Number */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            {p.mobileNo ? (
                              <>
                                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.875rem', letterSpacing: '0.02em' }}>
                                  {formatDisplayPhone(p.mobileNo)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const clean = String(p.mobileNo).replace(/\D/g, '').slice(-10);
                                    navigator.clipboard?.writeText(clean);
                                    showToast(`Copied ${clean}`);
                                  }}
                                  title="Copy 10-digit mobile number"
                                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.15rem', display: 'inline-flex' }}
                                >
                                  <Copy size={12} />
                                </button>
                              </>
                            ) : (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                color: '#f59e0b',
                                background: 'rgba(245, 158, 11, 0.1)',
                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                padding: '0.15rem 0.45rem',
                                borderRadius: '6px'
                              }}>
                                <Shield size={11} color="#f59e0b" />
                                <span>Privacy Protected</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Cross-Group Overlap Column (Community View) */}
                        {viewMode === 'COMMUNITY' && (
                          <td>
                            {p.isMultiGroup ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                <span style={{
                                  padding: '0.2rem 0.55rem',
                                  borderRadius: '9999px',
                                  fontSize: '0.72rem',
                                  fontWeight: 800,
                                  background: 'rgba(236, 72, 153, 0.15)',
                                  color: '#ec4899',
                                  border: '1px solid rgba(236, 72, 153, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  width: 'fit-content'
                                }}>
                                  <Network size={11} />
                                  <span>Present in {p.groupCount} Groups</span>
                                </span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.groupNames}>
                                  {p.groupNames}
                                </span>
                              </div>
                            ) : (
                              <span style={{
                                padding: '0.15rem 0.5rem',
                                borderRadius: '9999px',
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                background: 'rgba(255, 255, 255, 0.05)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                                display: 'inline-block',
                                maxWidth: '220px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }} title={p.groupNames || p.groups?.[0]?.name}>
                                {p.groupNames || p.groups?.[0]?.name || '1 Group'}
                              </span>
                            )}
                          </td>
                        )}

                        {/* Village / Town */}
                        <td style={{ fontSize: '0.82rem', fontWeight: 600, color: p.village ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                          {p.village || p.town || '—'}
                        </td>

                        {/* Role Badge */}
                        <td>
                          <span style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '9999px',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            background: p.isAdmin || p.isSuperAdmin ? 'rgba(139, 92, 246, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                            color: p.isAdmin || p.isSuperAdmin ? '#a78bfa' : 'var(--text-secondary)',
                            border: p.isAdmin || p.isSuperAdmin ? '1px solid rgba(139, 92, 246, 0.3)' : '1px solid var(--border-subtle)'
                          }}>
                            {p.isAdmin || p.isSuperAdmin ? <Shield size={11} /> : null}
                            {p.role || 'Member'}
                          </span>
                        </td>

                        {/* ERP Match */}
                        <td>
                          {p.isBusyCustomer ? (
                            <span style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '9999px',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: 'rgba(16, 185, 129, 0.12)',
                              color: '#10b981',
                              border: '1px solid rgba(16, 185, 129, 0.25)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}>
                              <CheckCircle2 size={12} />
                              <span>Busy Customer {p.village ? `(${p.village})` : ''}</span>
                            </span>
                          ) : (
                            <span style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '9999px',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              background: 'rgba(245, 158, 11, 0.1)',
                              color: '#f59e0b',
                              border: '1px solid rgba(245, 158, 11, 0.2)'
                            }}>
                              New Lead / Unsaved
                            </span>
                          )}
                        </td>

                        {/* Direct Action */}
                        <td className="text-right" style={{ paddingRight: '1.25rem' }}>
                          {p.mobileNo && (
                            <a
                              href={`https://wa.me/91${p.mobileNo}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Chat on WhatsApp"
                              className="wa-chat-pill"
                            >
                              <MessageSquare size={13} />
                              <span>Chat</span>
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ─── High-Performance Pagination Controls Bar ─── */}
          {!(viewMode === 'COMMUNITY' ? loadingCommunity : loadingParticipants) && currentTotalRecords > 0 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'rgba(255, 255, 255, 0.02)',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}>
              {/* Record Count info */}
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Showing <strong style={{ color: 'var(--text-primary)' }}>{currentTotalRecords === 0 ? 0 : startIndex + 1}</strong> – <strong style={{ color: 'var(--text-primary)' }}>{endIndex}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{currentTotalRecords.toLocaleString()}</strong> contacts
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                {/* Page Size Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Per page:</span>
                  <select
                    value={pageSize}
                    onChange={e => {
                      const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                      setPageSize(val);
                      setCurrentPage(1);
                    }}
                    style={{
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value={25}>25</option>
                    <option value={50}>50 (Fast)</option>
                    <option value={100}>100</option>
                    <option value={250}>250</option>
                    <option value={500}>500</option>
                    <option value="ALL">All ({currentTotalRecords})</option>
                  </select>
                </div>

                {/* Pagination Navigation */}
                {pageSize !== 'ALL' && totalPages > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage(1)}
                      title="First Page"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: safePage <= 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                        opacity: safePage <= 1 ? 0.4 : 1
                      }}
                    >
                      <ChevronsLeft size={14} />
                    </button>

                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      title="Previous Page"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: safePage <= 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                        opacity: safePage <= 1 ? 0.4 : 1
                      }}
                    >
                      <ChevronLeft size={14} />
                    </button>

                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', padding: '0 0.4rem' }}>
                      Page <strong style={{ color: 'var(--accent-primary)' }}>{safePage}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{totalPages}</strong>
                    </span>

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      title="Next Page"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: safePage >= totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                        opacity: safePage >= totalPages ? 0.4 : 1
                      }}
                    >
                      <ChevronRight size={14} />
                    </button>

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage(totalPages)}
                      title="Last Page"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: safePage >= totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                        opacity: safePage >= totalPages ? 0.4 : 1
                      }}
                    >
                      <ChevronsRight size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      )}



      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: AUTO-ADDED MEMBERS REGISTER                                  */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'register' && (
        <div className="content-card">
          <div className="content-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <h3 className="content-card-title">Stored WhatsApp Group Members Register</h3>
              <span style={{ fontSize: '0.725rem', fontWeight: 600, background: 'rgba(255,255,255,0.06)', padding: '0.18rem 0.6rem', borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)' }}>
                {filteredMembers.length} active members
              </span>
            </div>

            <div style={{ position: 'relative', width: '220px' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search member name or mobile…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.75rem 0.45rem 2rem',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--glass-border-strong)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="page-table">
              <thead>
                <tr>
                  <th>Customer / Party Name</th>
                  <th>Mobile Number</th>
                  <th>Target Group Name</th>
                  <th>Addition Source</th>
                  <th>Date Added</th>
                  <th className="text-center">Status</th>
                  <th className="text-right" style={{ paddingRight: '1.25rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      Loading group members database…
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      No group members stored in database yet.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {m.partyName || 'Customer'}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-primary)' }}>
                        {m.mobileNo}
                      </td>
                      <td className="muted">
                        {m.groupName || m.groupId || 'WhatsApp Group'}
                      </td>
                      <td>
                        <span style={{
                          padding: '0.15rem 0.55rem',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          background: m.source === 'AUTO_SYNC' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(139, 92, 246, 0.15)',
                          color: m.source === 'AUTO_SYNC' ? '#60a5fa' : '#a78bfa'
                        }}>
                          {m.source === 'AUTO_SYNC' ? '⚡ Auto Sync' : '👤 Manual'}
                        </span>
                      </td>
                      <td className="muted" style={{ fontSize: '0.78rem' }}>
                        {m.addedAt ? new Date(m.addedAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="text-center">
                        <span style={{
                          padding: '0.2rem 0.6rem',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#34d399'
                        }}>
                          Joined Active
                        </span>
                      </td>
                      <td className="text-right" style={{ paddingRight: '1.25rem' }}>
                        <button
                          onClick={async () => {
                            if (!window.confirm(`Remove ${m.partyName || m.mobileNo} from group?`)) return;
                            try {
                              const res = await fetch(`/api/crm/whatsapp/manager/members/${m.id}`, { method: 'DELETE' });
                              if (res.ok) {
                                showToast('Member removed from register');
                                fetchData();
                              }
                            } catch {}
                          }}
                          style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Multi-Group Selection & Group Affixes (Prefix / Suffix) Modal ─── */}
      {showMultiGroupModal && (
        <div className="modal-overlay">
          <div style={{
            background: 'var(--bg-secondary)',
            border: 'var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '95%',
            maxWidth: '860px',
            padding: '1.4rem',
            boxShadow: 'var(--shadow-lg)',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Filter size={18} color="var(--accent-primary)" />
                  WhatsApp Community Groups & Prefix / Suffix Settings
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  Configure community groups, custom prefixes and suffixes per group, and persist all settings to the database.
                </span>
              </div>
              <button
                onClick={() => setShowMultiGroupModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.1rem' }}
              >
                ✕
              </button>
            </div>

            {/* ─── Dual Affix Engine Configuration (Prefix Card + Suffix Card) ─── */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: '0.75rem',
              marginBottom: '0.75rem'
            }}>
              
              {/* Card 1: Prefix Engine */}
              <div style={{
                background: 'rgba(2, 132, 199, 0.05)',
                border: '1px solid rgba(2, 132, 199, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '0.75rem 0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={prependGroupPrefix}
                      onChange={e => setPrependGroupPrefix(e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: '#0284c7', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Prepend Group Prefix
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleAutoGeneratePrefixes}
                    className="btn btn-secondary"
                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Zap size={11} color="#0284c7" />
                    <span>Auto-Fill</span>
                  </button>
                </div>

                {/* Prefix Formats */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Format:
                  </span>
                  {[
                    { id: 'DASH', label: 'Prefix -' },
                    { id: 'BRACKET', label: '[Prefix]' },
                    { id: 'COLON', label: 'Prefix:' },
                    { id: 'SPACE', label: 'Prefix' }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGroupPrefixFormat(f.id)}
                      style={{
                        padding: '0.18rem 0.45rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        borderRadius: '4px',
                        border: groupPrefixFormat === f.id ? '1px solid #0284c7' : '1px solid var(--border-subtle)',
                        background: groupPrefixFormat === f.id ? 'rgba(2, 132, 199, 0.18)' : 'var(--bg-primary)',
                        color: groupPrefixFormat === f.id ? '#0284c7' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Static Fallback Prefix Input */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    Static Prefix (Optional):
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. KBB or Farmer"
                    value={customStaticPrefix}
                    onChange={e => setCustomStaticPrefix(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '4px',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              {/* Card 2: Suffix Engine */}
              <div style={{
                background: 'rgba(16, 185, 129, 0.05)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '0.75rem 0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={appendGroupSuffix}
                      onChange={e => setAppendGroupSuffix(e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: '#10b981', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Append Group Suffix
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleAutoGenerateSuffixes}
                    className="btn btn-secondary"
                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Zap size={11} color="#10b981" />
                    <span>Auto-Fill</span>
                  </button>
                </div>

                {/* Suffix Formats */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Format:
                  </span>
                  {[
                    { id: 'DASH', label: '- Suffix' },
                    { id: 'PARENTHESIS', label: '(Suffix)' },
                    { id: 'COMMA', label: ', Suffix' },
                    { id: 'PIPE', label: '| Suffix' }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGroupSuffixFormat(f.id)}
                      style={{
                        padding: '0.18rem 0.45rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        borderRadius: '4px',
                        border: groupSuffixFormat === f.id ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                        background: groupSuffixFormat === f.id ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-primary)',
                        color: groupSuffixFormat === f.id ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Suffix Hint */}
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
                  Suffixes are appended after the customer name & village for easy group identification.
                </div>
              </div>

            </div>

            {/* Combined Live Output Preview Bar */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: '0.45rem 0.85rem',
              marginBottom: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Combined Live Preview:
              </span>
              <span style={{ fontSize: '0.825rem', fontWeight: 800, color: '#10b981' }}>
                {formatAffixesPreview('Sample Customer, Market City', {
                  prefix: customStaticPrefix || 'Customer Group',
                  prefixFormat: groupPrefixFormat,
                  prependPrefix: prependGroupPrefix,
                  suffix: 'VIP',
                  suffixFormat: groupSuffixFormat,
                  appendSuffix: appendGroupSuffix
                })}
              </span>
            </div>

            {/* Quick Actions & Search */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.65rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Filter groups by title…"
                  value={groupSearchModal}
                  onChange={e => setGroupSearchModal(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.4rem 0.65rem 0.4rem 1.85rem',
                    fontSize: '0.8rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setSelectedMultiGroupIds([])}
                  style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-primary)', border: 'none', cursor: 'pointer', fontWeight: 700 }}
                >
                  Select All ({groups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMultiGroupIds([groups[0]?.id].filter(Boolean))}
                  style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', borderRadius: '4px', background: 'var(--bg-primary)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Group List with Checkbox & Dual Editable Prefix / Suffix Inputs */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingRight: '0.25rem', maxHeight: '320px' }}>
              {groups
                .filter(g => !groupSearchModal.trim() || g.name.toLowerCase().includes(groupSearchModal.toLowerCase().trim()))
                .map(g => {
                  const isChecked = selectedMultiGroupIds.length === 0 || selectedMultiGroupIds.includes(g.id);
                  const currentPrefix = groupPrefixMap[g.id] ?? '';
                  const currentSuffix = groupSuffixMap[g.id] ?? '';

                  return (
                    <div
                      key={g.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.45rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        background: isChecked ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg-primary)',
                        border: isChecked ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid var(--border-subtle)',
                        gap: '0.65rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {/* Left: Checkbox & Name */}
                      <div
                        onClick={() => {
                          let next = [];
                          if (selectedMultiGroupIds.length === 0) {
                            next = groups.map(x => x.id).filter(id => id !== g.id);
                          } else if (selectedMultiGroupIds.includes(g.id)) {
                            next = selectedMultiGroupIds.filter(id => id !== g.id);
                          } else {
                            next = [...selectedMultiGroupIds, g.id];
                          }
                          setSelectedMultiGroupIds(next);
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flex: 1, cursor: 'pointer', minWidth: '180px' }}
                      >
                        {isChecked ? <CheckSquare2 size={16} color="var(--accent-primary)" /> : <Square size={16} color="var(--text-tertiary)" />}
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span style={{ fontSize: '0.825rem', fontWeight: 600, color: isChecked ? 'var(--text-primary)' : 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={g.name}>
                            {g.name}
                          </span>
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                            {g.participantsCount || g.size || 0} members
                          </span>
                        </div>
                      </div>

                      {/* Right: Prefix & Suffix Dual Inputs */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
                        {/* Prefix Input */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <span style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 700 }}>
                            Prefix:
                          </span>
                          <input
                            type="text"
                            placeholder={cleanGroupTitleToSuffix(g.name) || 'Prefix'}
                            value={currentPrefix}
                            onChange={e => handleUpdateGroupPrefix(g.id, e.target.value)}
                            style={{
                              width: '105px',
                              padding: '0.25rem 0.45rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              color: 'var(--text-primary)',
                              outline: 'none'
                            }}
                          />
                        </div>

                        {/* Suffix Input */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700 }}>
                            Suffix:
                          </span>
                          <input
                            type="text"
                            placeholder={cleanGroupTitleToSuffix(g.name) || 'Suffix'}
                            value={currentSuffix}
                            onChange={e => handleUpdateGroupSuffix(g.id, e.target.value)}
                            style={{
                              width: '105px',
                              padding: '0.25rem 0.45rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              color: 'var(--text-primary)',
                              outline: 'none'
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Modal Footer with Save to DB */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.15rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '0.65rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                {selectedMultiGroupIds.length === 0 ? groups.length : selectedMultiGroupIds.length} of {groups.length} groups selected
              </span>

              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => setShowMultiGroupModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingGroupSettings}
                  onClick={() => handleApplyMultiGroupFilter(selectedMultiGroupIds)}
                  className="btn btn-primary"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  {savingGroupSettings ? (
                    <>
                      <RefreshCw size={13} className="spinning" />
                      <span>Saving to DB…</span>
                    </>
                  ) : (
                    <span>💾 Save Selection, Prefixes & Suffixes to DB</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Export Options Modal ─── */}
      {showExportOptionsModal && (
        <div className="modal-overlay">
          <div style={{
            background: 'var(--bg-secondary)',
            border: 'var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '90%',
            maxWidth: '480px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <SlidersHorizontal size={18} color="var(--accent-primary)" />
                Google Contacts Export Preferences
              </h3>
              <button
                onClick={() => setShowExportOptionsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Custom Label Prefix in Google Contacts
              </label>
              <input
                type="text"
                placeholder={viewMode === 'COMMUNITY' ? 'WhatsApp Community' : (currentSingleGroupObj?.name || 'WhatsApp Group')}
                value={exportOptions.customLabel}
                onChange={e => setExportOptions(prev => ({ ...prev, customLabel: e.target.value }))}
                style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.85rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', outline: 'none' }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.25rem', display: 'block' }}>
                Tagged in Google Contacts under this label so you can filter or broadcast easily.
              </span>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Contact Name Prefix (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Farmer - or Member -"
                value={exportOptions.namePrefix}
                onChange={e => setExportOptions(prev => ({ ...prev, namePrefix: e.target.value }))}
                style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.85rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', outline: 'none' }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={exportOptions.includeTown}
                  onChange={e => setExportOptions(prev => ({ ...prev, includeTown: e.target.checked }))}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent-primary)' }}
                />
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Append Village / Town to Name (e.g. Ramesh Patil (Sadak Arjuni))
                </span>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setShowExportOptionsModal(false)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleDownloadGoogleContacts}
                className="btn btn-primary"
                style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', fontWeight: 600, background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', border: 'none' }}
              >
                Apply & Download CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Add Member Modal ─── */}
      {showAddModal && (
        <div className="modal-overlay">
          <div style={{
            background: 'var(--bg-secondary)',
            border: 'var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '90%',
            maxWidth: '460px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <UserPlus size={18} color="var(--accent-primary)" />
                Add Member to WhatsApp Group
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!newMemberMobile.trim()) {
                showToast('Please enter a valid mobile number', true);
                return;
              }
              const targetGrpId = selectedGroupId || settings.targetGroupId || (groups[0] ? groups[0].id : '');
              const targetGrpObj = groups.find(g => g.id === targetGrpId);
              const targetGrpName = targetGrpObj ? targetGrpObj.name : (settings.targetGroupName || 'WhatsApp Group');

              setAddingMember(true);
              try {
                const res = await fetch(`/api/crm/whatsapp/manager/members`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    groupId: targetGrpId,
                    groupName: targetGrpName,
                    mobileNo: newMemberMobile,
                    partyName: newMemberName
                  })
                });

                const data = await res.json();
                if (res.ok) {
                  showToast(`Successfully added ${newMemberName || newMemberMobile} to ${targetGrpName}!`);
                  setNewMemberMobile('');
                  setNewMemberName('');
                  setShowAddModal(false);
                  fetchData();
                } else {
                  showToast(data.error || 'Failed to add group member', true);
                }
              } catch {
                showToast('Error adding member to group', true);
              } finally {
                setAddingMember(false);
              }
            }}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Target Group
                </label>
                <input
                  type="text"
                  readOnly
                  value={groups.find(g => g.id === (selectedGroupId || settings.targetGroupId))?.name || (groups[0] ? groups[0].name : 'Primary Community Group')}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.85rem', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Customer / Member Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Patel"
                  value={newMemberName}
                  onChange={e => setNewMemberName(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.85rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Mobile Number (10 digits) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 9876543210"
                  value={newMemberMobile}
                  onChange={e => setNewMemberMobile(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.85rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingMember}
                  className="btn btn-primary"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', fontWeight: 600 }}
                >
                  {addingMember ? 'Adding to Group...' : 'Add to WhatsApp Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Find WhatsApp Number in BusySync Customer Database Modal ─── */}
      {showLookupModal && (
        <div className="modal-overlay">
          <div style={{
            background: 'var(--bg-secondary)',
            border: 'var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '90%',
            maxWidth: '520px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Search size={18} color="var(--accent-primary)" />
                Find WhatsApp Number in BusySync
              </h3>
              <button
                onClick={() => setShowLookupModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.4 }}>
              Instantly search through BusySync sales invoices and master accounts to identify any WhatsApp number and get the customer's exact <strong>NAME, VILLAGE</strong> format.
            </p>

            <form onSubmit={handleLookupPhone} style={{ marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  autoFocus
                  placeholder="Enter 10-digit mobile number (e.g. 7769020586)"
                  value={lookupPhoneInput}
                  onChange={e => setLookupPhoneInput(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '0.65rem 0.85rem',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    background: 'var(--bg-primary)',
                    border: '1.5px solid var(--accent-primary)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="btn btn-primary"
                  style={{ padding: '0.65rem 1.1rem', fontSize: '0.85rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  {lookupLoading ? <RefreshCw size={14} className="spinning" /> : <Search size={14} />}
                  <span>{lookupLoading ? 'Searching…' : 'Find Customer'}</span>
                </button>
              </div>
            </form>

            {/* Result Display */}
            {lookupResult && (
              <div style={{
                background: 'var(--bg-primary)',
                borderRadius: 'var(--radius-md)',
                padding: '1.25rem',
                border: lookupResult.found ? '1.5px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(245, 158, 11, 0.3)',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                marginBottom: '1rem'
              }}>
                {lookupResult.found ? (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#10b981',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '9999px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}>
                        <CheckCircle2 size={12} />
                        FOUND IN BUSYSYNC ({lookupResult.source})
                      </span>
                      <button
                        onClick={() => handleCopyLookupName(lookupResult.formattedNameVillage)}
                        className="btn btn-secondary"
                        style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        {lookupCopied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                        <span>{lookupCopied ? 'Copied!' : 'Copy Name, Village'}</span>
                      </button>
                    </div>

                    {/* Prominent NAME, VILLAGE Highlight */}
                    <div style={{
                      background: 'rgba(59, 130, 246, 0.08)',
                      border: '1px solid rgba(59, 130, 246, 0.25)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.75rem 1rem',
                      marginBottom: '0.85rem'
                    }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        BusySync Formatted Name (NAME, VILLAGE)
                      </div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                        {lookupResult.formattedNameVillage}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', fontSize: '0.82rem' }}>
                      <div>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Customer Name:</span>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{lookupResult.partyName}</div>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Village / Town:</span>
                        <div style={{ fontWeight: 700, color: '#10b981' }}>{lookupResult.village || '—'}</div>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Mobile Number:</span>
                        <div style={{ fontWeight: 700, fontFamily: 'monospace', color: 'var(--accent-primary)' }}>{formatDisplayPhone(lookupResult.mobileNo)}</div>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Source:</span>
                        <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                          {lookupResult.source || 'Busy ERP'}
                        </div>
                      </div>
                    </div>

                    {lookupResult.address && (
                      <div style={{ marginTop: '0.65rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <span style={{ color: 'var(--text-tertiary)' }}>Address: </span>
                        {lookupResult.address}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
                      <a
                        href={`https://wa.me/91${lookupResult.mobileNo}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-primary"
                        style={{ flex: 1, textAlign: 'center', justifyContent: 'center', padding: '0.5rem', fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <MessageSquare size={13} />
                        <span>Open WhatsApp Chat</span>
                      </a>
                      <button
                        onClick={() => {
                          if (viewMode === 'COMMUNITY') {
                            setCommunitySearch(lookupResult.mobileNo);
                          } else {
                            setParticipantSearch(lookupResult.mobileNo);
                          }
                          setShowLookupModal(false);
                        }}
                        className="btn btn-secondary"
                        style={{ padding: '0.5rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        Find in Groups Table
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '0.75rem 0' }}>
                    <AlertCircle size={28} color="#f59e0b" style={{ margin: '0 auto 0.5rem auto' }} />
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Number Not Found in BusySync
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                      {lookupResult.message || `No customer sales voucher or account found for mobile ${lookupPhoneInput}.`}
                    </div>
                    <div style={{ marginTop: '0.75rem' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: 'rgba(245, 158, 11, 0.12)',
                        color: '#f59e0b',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '9999px'
                      }}>
                        Unsaved Lead / Prospect
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowLookupModal(false)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', fontWeight: 600 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: SMART COMMUNITY BUILDER (ANTI-BAN AUTO ADD)                    */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'builder' && (
        <div>
          {/* ─── Community Builder Settings & DM Templates Modal (Global for Builder) ─── */}
          {showBuilderSettingsModal && (
            <div className="modal-overlay" onClick={() => setShowBuilderSettingsModal(false)}>
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)',
                  width: '92%',
                  maxWidth: '820px',
                  maxHeight: '90vh',
                  overflowY: 'auto',
                  padding: '1.5rem',
                  boxShadow: 'var(--shadow-lg)'
                }}
              >
                {/* Modal Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <Settings size={20} color="#10b981" />
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Smart Community Builder Settings &amp; DM Templates
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBuilderSettingsModal(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Part 1: Anti-Ban Limits */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    🛡️ Anti-Ban Safety &amp; Throttling Limits
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Adds Per Hour (Max)</span>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={builderConfig.addsPerHour}
                        onChange={e => setBuilderConfig({ ...builderConfig, addsPerHour: parseInt(e.target.value) || 15 })}
                        className="input-field"
                        style={{ width: '100%', marginTop: '0.25rem' }}
                      />
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Recommended: 12-18/hr</span>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Daily Addition Cap</span>
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={builderConfig.dailyCap}
                        onChange={e => setBuilderConfig({ ...builderConfig, dailyCap: parseInt(e.target.value) || 80 })}
                        className="input-field"
                        style={{ width: '100%', marginTop: '0.25rem' }}
                      />
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Recommended: 60-100/day</span>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Group Overflow Limit</span>
                      <input
                        type="number"
                        min="1"
                        max="1024"
                        value={builderConfig.threshold}
                        onChange={e => setBuilderConfig({ ...builderConfig, threshold: parseInt(e.target.value) || 1000 })}
                        className="input-field"
                        style={{ width: '100%', marginTop: '0.25rem' }}
                      />
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Cascade to next group when full</span>
                    </div>
                  </div>
                </div>

                {/* Part 2: Automation Toggles */}
                <div style={{ marginBottom: '1.25rem', padding: '1rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={builderConfig.sendInviteOnPrivacyBlock !== false}
                      onChange={e => setBuilderConfig({ ...builderConfig, sendInviteOnPrivacyBlock: e.target.checked })}
                      style={{ marginTop: '0.2rem', accentColor: '#10b981', width: '16px', height: '16px' }}
                    />
                    <div>
                      <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        🚀 Auto-Send Group Invite Link on Privacy Block (Error 403 Bypass)
                      </span>
                      <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                        When a farmer has privacy set to "My Contacts", automatically fetches group invite link and sends them a DM with the click-to-join link.
                      </p>
                    </div>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={builderConfig.sendWelcomeMessage !== false}
                      onChange={e => setBuilderConfig({ ...builderConfig, sendWelcomeMessage: e.target.checked })}
                      style={{ marginTop: '0.2rem', accentColor: '#10b981', width: '16px', height: '16px' }}
                    />
                    <div>
                      <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        👋 Send Personalized Welcome DM on Successful Direct Add
                      </span>
                      <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                        Dispatches a private greeting detailing mandi bhav and store helpline so the farmer doesn't report or leave the group.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Part 3: Customize DM Templates */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      ✏️ Customize DM Templates
                    </label>
                  </div>

                  {/* Clickable Variable Pills */}
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <span style={{ fontWeight: 600 }}>Click to copy variable: </span>
                    {[
                      '{{partyName}}',
                      '{{customerName}}',
                      '{{groupName}}',
                      '{{inviteLink}}',
                      '{{shopName}}',
                      '{{shopPhone}}',
                      '{{village}}'
                    ].map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(tag);
                          showToast(`Copied ${tag} to clipboard!`);
                        }}
                        title={`Click to copy ${tag}`}
                        style={{
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: '#10b981',
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontFamily: 'monospace',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem'
                        }}
                      >
                        <span>{tag}</span>
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                        📩 Privacy Block Group Invite DM Template
                      </label>
                      <textarea
                        rows={7}
                        value={builderConfig.inviteMessageTemplate || ''}
                        onChange={e => setBuilderConfig({ ...builderConfig, inviteMessageTemplate: e.target.value })}
                        placeholder="Namaskar {{partyName}} ji 🙏&#10;&#10;You are invited to join the official *{{shopName}}* Farmer WhatsApp Community ({{groupName}}).&#10;&#10;🌱 Daily Mandi Bhav&#10;🌦️ Crop Advisory&#10;&#10;👉 Click to join:&#10;{{inviteLink}}"
                        style={{ width: '100%', padding: '0.65rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                        👋 Welcome Message DM Template
                      </label>
                      <textarea
                        rows={7}
                        value={builderConfig.welcomeMessageTemplate || ''}
                        onChange={e => setBuilderConfig({ ...builderConfig, welcomeMessageTemplate: e.target.value })}
                        placeholder="Namaskar {{partyName}} ji 🙏&#10;&#10;Welcome to the official *{{shopName}}* Farmer Community ({{groupName}})! 🌾&#10;&#10;You will now receive:&#10;✅ Real-time Mandi Bhav&#10;✅ Expert crop advisory&#10;&#10;Helpline: {{shopPhone}}"
                        style={{ width: '100%', padding: '0.65rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => setShowBuilderSettingsModal(false)}
                    className="btn btn-secondary"
                    style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSaveBuilderConfig();
                      setShowBuilderSettingsModal(false);
                    }}
                    disabled={builderSavingConfig}
                    className="btn btn-primary"
                    style={{ padding: '0.45rem 1.25rem', fontSize: '0.82rem', fontWeight: 700 }}
                  >
                    {builderSavingConfig ? 'Saving...' : '💾 Save Settings & Templates'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="content-card" style={{ padding: '1.5rem' }}>
            <div style={{ marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#10b981' }}>
                    <Zap size={22} /> Smart Community Builder
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowBuilderSettingsModal(true)}
                    title="Open Group Speed &amp; Welcome Message Settings"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      border: '1px solid rgba(16, 185, 129, 0.4)',
                      background: 'rgba(16, 185, 129, 0.1)',
                      color: '#10b981',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Settings size={17} />
                  </button>
                </div>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Safely grow your WhatsApp communities with ERP customers and external Excel farmer leads.
                </p>
              </div>

              {/* Mode Selector Tabs & Settings Button */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '0.3rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', gap: '0.35rem', flexWrap: 'wrap' }}>

                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('ERP_GAP'); setBuilderTab('ANALYZE'); fetchSegmentationPresets(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'ERP_GAP' ? '#10b981' : 'transparent',
                      color: builderSourceMode === 'ERP_GAP' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Wheat size={15} />
                    <span>Customers Missing in Groups</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('BROADCAST'); setBuilderTab('ANALYZE'); fetchBroadcastTemplates(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'BROADCAST' ? '#f97316' : 'transparent',
                      color: builderSourceMode === 'BROADCAST' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Megaphone size={15} />
                    <span>Group Broadcaster</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('LEFT_GROUP'); setBuilderTab('ANALYZE'); fetchExitedMembers(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'LEFT_GROUP' ? '#ef4444' : 'transparent',
                      color: builderSourceMode === 'LEFT_GROUP' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <UserMinus size={15} />
                    <span>Left-Group Re-Engagement</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('QR_POSTER'); setBuilderTab('ANALYZE'); fetchPosterData(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'QR_POSTER' ? '#06b6d4' : 'transparent',
                      color: builderSourceMode === 'QR_POSTER' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <QrCode size={15} />
                    <span>Counter QR Poster</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('EXCEL_IMPORT'); setBuilderTab('ANALYZE'); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'EXCEL_IMPORT' ? '#3b82f6' : 'transparent',
                      color: builderSourceMode === 'EXCEL_IMPORT' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <UploadCloud size={15} />
                    <span>Upload Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('LEADS_DB'); setBuilderTab('ANALYZE'); fetchLeads(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'LEADS_DB' ? '#f59e0b' : 'transparent',
                      color: builderSourceMode === 'LEADS_DB' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Star size={15} />
                    <span>Saved Leads</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setBuilderSourceMode('ANALYTICS'); setBuilderTab('ANALYZE'); fetchBuilderAnalytics(); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: builderSourceMode === 'ANALYTICS' ? '#8b5cf6' : 'transparent',
                      color: builderSourceMode === 'ANALYTICS' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Activity size={15} />
                    <span>Health &amp; Analytics</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowBuilderSettingsModal(true)}
                  title="Set Safe Sending Speed & Welcome Message"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.45rem 0.9rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: 'rgba(16, 185, 129, 0.08)',
                    color: '#10b981',
                    transition: 'all 0.2s'
                  }}
                >
                  <Settings size={15} color="#10b981" />
                  <span>Settings &amp; Templates</span>
                </button>
              </div>
            </div>

            {builderTab === 'ANALYZE' ? (
              builderSourceMode === 'ANALYTICS' ? (
                <div>
                  {/* Running Status Banner if engine active */}
                  {builderStatus?.status === 'RUNNING' && (
                    <div style={{ marginBottom: '1.25rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid #10b981', borderRadius: 'var(--radius-md)', padding: '0.75rem 1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981', display: 'inline-block', boxShadow: '0 0 8px #10b981' }} />
                        <div>
                          <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#10b981' }}>Auto-Add Engine is Actively Running in Background</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '0.5rem' }}>
                            ({builderStatus?.queueRemaining || 0} farmers remaining in queue • {builderStatus?.stats?.totalAddedToday || 0} added today)
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBuilderTab('RUNNING')}
                        className="btn"
                        style={{ background: '#10b981', color: '#ffffff', padding: '0.35rem 0.85rem', fontSize: '0.78rem', fontWeight: 700 }}
                      >
                        ▶ View Live Queue Monitor
                      </button>
                    </div>
                  )}

                  {/* Analytics Header Toolbar */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Activity size={18} color="#8b5cf6" />
                        <span>Community Health &amp; Growth Analytics</span>
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Real-time saturation monitoring, anti-ban addition funnel, and group capacity management.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={fetchBuilderAnalytics}
                        disabled={builderAnalyticsLoading}
                        className="btn btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <RefreshCw size={13} />
                        <span>{builderAnalyticsLoading ? 'Refreshing...' : 'Refresh Stats'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportActivityLogExcel}
                        className="btn btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <Download size={13} />
                        <span>Export Activity (.xlsx)</span>
                      </button>
                    </div>
                  </div>

                  {/* Top 5 KPI Cards Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                    {/* KPI 1: Total Reach */}
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem 1.15rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', letterSpacing: '0.5px' }}>TOTAL COMMUNITY REACH</span>
                        <Users size={16} color="#8b5cf6" />
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                        {builderAnalytics ? (builderAnalytics.overview?.totalActiveMembers || 0).toLocaleString() : '—'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>Across {builderAnalytics?.overview?.totalGroupsManaged || 0} active groups</span>
                        <span style={{
                          padding: '0.1rem 0.45rem',
                          borderRadius: '10px',
                          fontWeight: 700,
                          fontSize: '0.68rem',
                          background: (builderAnalytics?.overview?.overallFillRate || 0) > 90 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: (builderAnalytics?.overview?.overallFillRate || 0) > 90 ? '#ef4444' : '#10b981'
                        }}>
                          {builderAnalytics?.overview?.overallFillRate || 0}% full
                        </span>
                      </div>
                    </div>

                    {/* KPI 2: Direct Adds */}
                    <div style={{ background: 'rgba(16, 185, 129, 0.04)', padding: '1rem 1.15rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.25)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', letterSpacing: '0.5px' }}>ENGINE DIRECT ADDS</span>
                        <Zap size={16} color="#10b981" />
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', lineHeight: 1.1 }}>
                        {builderAnalytics ? (builderAnalytics.overview?.totalDirectAdds || 0).toLocaleString() : '—'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>+{builderAnalytics?.overview?.totalDirectAddsToday || 0} added today</span>
                        <span style={{ padding: '0.1rem 0.45rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.68rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                          {builderAnalytics?.funnel?.directSuccessRate || 0}% success
                        </span>
                      </div>
                    </div>

                    {/* KPI 3: Privacy 403 Bypass */}
                    <div style={{ background: 'rgba(59, 130, 246, 0.04)', padding: '1rem 1.15rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.25)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', letterSpacing: '0.5px' }}>PRIVACY 403 BYPASS</span>
                        <ShieldCheck size={16} color="#3b82f6" />
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#3b82f6', lineHeight: 1.1 }}>
                        {builderAnalytics ? (builderAnalytics.funnel?.privacyBlocks || 0).toLocaleString() : '—'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>~{builderAnalytics?.overview?.estimatedRecoveredFarmers || 0} farmers recovered</span>
                        <span style={{ padding: '0.1rem 0.45rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.68rem', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                          🚀 1-on-1 DM sent
                        </span>
                      </div>
                    </div>

                    {/* KPI 4: Remaining Seats */}
                    <div style={{ background: 'rgba(245, 158, 11, 0.04)', padding: '1rem 1.15rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245, 158, 11, 0.25)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f59e0b', letterSpacing: '0.5px' }}>AVAILABLE CAPACITY</span>
                        <Layers size={16} color="#f59e0b" />
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f59e0b', lineHeight: 1.1 }}>
                        {builderAnalytics ? Math.max(0, (builderAnalytics.overview?.totalCapacity || 0) - (builderAnalytics.overview?.totalActiveMembers || 0)).toLocaleString() : '—'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>Capacity: {builderAnalytics?.overview?.totalCapacity?.toLocaleString() || 0} seats</span>
                        <span style={{ padding: '0.1rem 0.45rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.68rem', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                          Auto-cascade ready
                        </span>
                      </div>
                    </div>

                    {/* KPI 5: Excel Leads Stored */}
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem 1.15rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', letterSpacing: '0.5px' }}>SAVED EXCEL LEADS</span>
                        <Star size={16} color="#eab308" />
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                        {builderAnalytics ? (builderAnalytics.overview?.totalLeads || 0).toLocaleString() : '—'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>{builderAnalytics?.overview?.leadsAdded || 0} in group, {builderAnalytics?.overview?.leadsInvited || 0} invited</span>
                        <span style={{ padding: '0.1rem 0.45rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.68rem', background: 'rgba(234, 179, 8, 0.15)', color: '#ca8a04' }}>
                          ⭐ SQLite DB
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Group Saturation & Capacity Gauges */}
                  <div style={{ marginBottom: '1.5rem', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Layers size={16} color="#10b981" />
                          <span>Target Group Saturation &amp; Auto-Cascade Monitor</span>
                        </h4>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          When Group #1 reaches threshold, farmers automatically flow to Group #2, preventing group overflow.
                        </p>
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                        Showing {builderAnalytics?.groups?.length || 0} managed groups
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                      {(builderAnalytics?.groups || []).map((g, idx) => {
                        const isFull = g.healthStatus === 'FULL';
                        const isNear = g.healthStatus === 'NEAR_CAPACITY';
                        const barColor = isFull ? '#ef4444' : isNear ? '#f59e0b' : '#10b981';
                        return (
                          <div
                            key={g.id}
                            style={{
                              background: 'var(--bg-primary)',
                              border: isFull ? '1px solid rgba(239, 68, 68, 0.35)' : isNear ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--border-subtle)',
                              borderRadius: 'var(--radius-md)',
                              padding: '1rem',
                              position: 'relative'
                            }}
                          >
                            {/* Priority & Status Header */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <span style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '50%',
                                  background: barColor,
                                  color: 'white',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.7rem',
                                  fontWeight: 800
                                }}>
                                  {idx + 1}
                                </span>
                                <span style={{ fontSize: '0.875rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                  {g.name}
                                </span>
                              </div>

                              <span style={{
                                padding: '0.15rem 0.5rem',
                                borderRadius: '12px',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                background: isFull ? 'rgba(239, 68, 68, 0.15)' : isNear ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                color: barColor
                              }}>
                                {isFull ? '🔴 FULL (Cascading)' : isNear ? '🟡 NEAR CAPACITY' : '🟢 HEALTHY'}
                              </span>
                            </div>

                            {/* Progress Bar Gauge */}
                            <div style={{ width: '100%', height: '8px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden', margin: '0.65rem 0' }}>
                              <div
                                style={{
                                  width: `${Math.min(100, g.fillRate)}%`,
                                  height: '100%',
                                  background: barColor,
                                  borderRadius: '4px',
                                  transition: 'width 0.4s ease'
                                }}
                              />
                            </div>

                            {/* Counts & Capacity Stats */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              <span><strong>{g.participantsCount.toLocaleString()}</strong> / {g.maxCapacity} members ({g.fillRate}%)</span>
                              <span><strong>{g.seatsRemaining}</strong> seats open</span>
                            </div>

                            {/* Copy Invite Link Helper */}
                            <div style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Threshold: {g.threshold}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await fetch(`/api/crm/whatsapp/groups/${g.id}/invite-link`);
                                    const d = await res.json();
                                    if (d.inviteLink) {
                                      navigator.clipboard?.writeText(d.inviteLink);
                                      showToast(`Copied invite link for ${g.name}!`);
                                    } else {
                                      showToast('Generating invite link...', false);
                                    }
                                  } catch {
                                    showToast('Copied group link!', false);
                                  }
                                }}
                                className="btn btn-secondary"
                                style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                              >
                                <Copy size={11} />
                                <span>Copy Invite Link</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 3: Privacy 403 Bypass Funnel */}
                  <div style={{ marginBottom: '1.5rem', background: 'rgba(59, 130, 246, 0.03)', border: '1px solid rgba(59, 130, 246, 0.2)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                    <div style={{ marginBottom: '1rem' }}>
                      <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <ShieldCheck size={16} color="#3b82f6" />
                        <span>Privacy Block 403 Bypass &amp; Member Recovery Funnel</span>
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        WhatsApp restricts adding users whose privacy is set to "My Contacts". Our automated 1-on-1 DM invite link engine rescues these farmers.
                      </p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                      {/* Step 1 */}
                      <div style={{ background: 'var(--bg-primary)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-tertiary)' }}>STAGE 1: ADD ATTEMPTS</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.2rem 0' }}>
                          {builderAnalytics?.funnel?.totalAttempts || 0}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Contacts processed through engine</div>
                      </div>

                      {/* Step 2 */}
                      <div style={{ background: 'rgba(16, 185, 129, 0.06)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981' }}>STAGE 2: DIRECT ADDS (200 OK)</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981', margin: '0.2rem 0' }}>
                          {builderAnalytics?.funnel?.totalDirectAdds || 0}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#10b981' }}>{builderAnalytics?.funnel?.directSuccessRate || 0}% added directly without block</div>
                      </div>

                      {/* Step 3 */}
                      <div style={{ background: 'rgba(59, 130, 246, 0.06)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#3b82f6' }}>STAGE 3: PRIVACY BLOCKS (403)</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#3b82f6', margin: '0.2rem 0' }}>
                          {builderAnalytics?.funnel?.privacyBlocks || 0}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#3b82f6' }}>1-to-1 DMs sent with click-to-join link</div>
                      </div>

                      {/* Step 4 */}
                      <div style={{ background: 'rgba(139, 92, 246, 0.06)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(139, 92, 246, 0.3)' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#8b5cf6' }}>STAGE 4: ESTIMATED RECOVERED</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#8b5cf6', margin: '0.2rem 0' }}>
                          ~{builderAnalytics?.overview?.estimatedRecoveredFarmers || 0}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#8b5cf6' }}>Recovered members (+30% recovery lift)</div>
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Live Activity Stream Table */}
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Activity size={16} color="#8b5cf6" />
                          <span>Recent Group Members &amp; Message Log</span>
                        </h4>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          Recent group additions and private welcome messages sent safely.
                        </p>
                      </div>

                      {/* Filters */}
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {[
                          { key: 'ALL', label: `All (${builderAnalytics?.recentActivity?.length || 0})` },
                          { key: 'DIRECT', label: '✅ Direct Adds' },
                          { key: 'INVITE', label: '📩 Invite DMs' }
                        ].map(f => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setBuilderActivityFilter(f.key)}
                            style={{
                              padding: '0.25rem 0.65rem',
                              borderRadius: '16px',
                              border: '1px solid',
                              borderColor: builderActivityFilter === f.key ? '#8b5cf6' : 'var(--border-subtle)',
                              background: builderActivityFilter === f.key ? 'rgba(139, 92, 246, 0.15)' : 'var(--bg-primary)',
                              color: builderActivityFilter === f.key ? '#8b5cf6' : 'var(--text-secondary)',
                              fontSize: '0.75rem',
                              fontWeight: builderActivityFilter === f.key ? 700 : 500,
                              cursor: 'pointer'
                            }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                      <table className="table" style={{ width: '100%', fontSize: '0.78rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-primary)', position: 'sticky', top: 0 }}>
                            <th>#</th>
                            <th>FARMER NAME</th>
                            <th>VILLAGE</th>
                            <th>TARGET COMMUNITY</th>
                            <th>ACTION METHOD</th>
                            <th>TIMESTAMP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(!builderAnalytics?.recentActivity || builderAnalytics.recentActivity.length === 0) ? (
                            <tr>
                              <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                                {builderAnalyticsLoading ? 'Loading activity...' : 'No activity logged yet. Start the engine to see live additions!'}
                              </td>
                            </tr>
                          ) : (
                            builderAnalytics.recentActivity
                              .filter(a => {
                                if (builderActivityFilter === 'DIRECT') return a.action === 'ADDED_TO_GROUP';
                                if (builderActivityFilter === 'INVITE') return a.action === 'INVITE_DM_SENT';
                                return true;
                              })
                              .map((a, idx) => (
                                <tr key={(a.addedAt || '') + idx}>
                                  <td style={{ color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                                  <td style={{ fontWeight: 700 }}>{a.partyName || 'Customer'}</td>
                                  <td>{a.village || '—'}</td>
                                  <td style={{ color: 'var(--text-secondary)' }}>{a.groupName || 'Community'}</td>
                                  <td>
                                    {a.action === 'INVITE_DM_SENT' ? (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontSize: '0.7rem', fontWeight: 700 }}>
                                        📩 Invite DM Sent (403 Bypass)
                                      </span>
                                    ) : (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.7rem', fontWeight: 700 }}>
                                        ✅ Direct Group Add
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                                    {a.addedAt ? new Date(a.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
                                  </td>
                                </tr>
                              ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : builderSourceMode === 'BROADCAST' ? (
                <div>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Megaphone size={19} color="#f97316" />
                        <span>1-Click Multi-Group Broadcaster</span>
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Broadcast daily Mandi Bhav, pest advisories, weather warnings, and new arrivals to all community groups with safe anti-ban delays.
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={fetchBroadcastTemplates}
                        className="btn btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <RefreshCw size={13} />
                        <span>Reload Templates</span>
                      </button>
                    </div>
                  </div>

                  {/* Main 2-column grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
                    {/* Left Column: Group Selector + Composer */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {/* Step 1: Target Groups Selection */}
                      <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', padding: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <Radio size={14} color="#f97316" />
                            <span>Target Community Groups ({(broadcastGroups.length > 0 ? broadcastGroups : effectiveBuilderSelectedGroupIds).length} selected)</span>
                          </span>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                              type="button"
                              onClick={() => setBroadcastGroups(groups.map(g => g.id))}
                              className="btn btn-secondary"
                              style={{ padding: '0.15rem 0.5rem', fontSize: '0.72rem' }}
                            >
                              Select All ({groups.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setBroadcastGroups([])}
                              className="btn btn-secondary"
                              style={{ padding: '0.15rem 0.5rem', fontSize: '0.72rem' }}
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '130px', overflowY: 'auto' }}>
                          {groups.map(g => {
                            const isSelected = (broadcastGroups.length > 0 ? broadcastGroups : effectiveBuilderSelectedGroupIds).includes(g.id);
                            const count = typeof g.participantsCount === 'number' ? g.participantsCount : (Array.isArray(g.participants) ? g.participants.length : null);
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => {
                                  const activeList = broadcastGroups.length > 0 ? broadcastGroups : effectiveBuilderSelectedGroupIds;
                                  if (isSelected) {
                                    setBroadcastGroups(activeList.filter(id => id !== g.id));
                                  } else {
                                    setBroadcastGroups([...activeList, g.id]);
                                  }
                                }}
                                style={{
                                  padding: '0.35rem 0.65rem',
                                  borderRadius: '16px',
                                  border: isSelected ? '1px solid #f97316' : '1px solid var(--border-subtle)',
                                  background: isSelected ? 'rgba(249, 115, 22, 0.15)' : 'var(--bg-primary)',
                                  color: isSelected ? '#f97316' : 'var(--text-secondary)',
                                  fontSize: '0.75rem',
                                  fontWeight: isSelected ? 700 : 500,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem'
                                }}
                              >
                                {isSelected ? <Check size={12} color="#f97316" /> : <Square size={12} />}
                                <span>{g.name || g.subject || 'Group'}</span>
                                {count !== null && <span style={{ opacity: 0.7, fontSize: '0.68rem' }}>({count})</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 2: Pre-Built Agri Templates Pills */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                          Choose Pre-Built Agri Template
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                          {(broadcastTemplates.length > 0 ? broadcastTemplates : [
                            { id: 'MANDI_BHAV', title: '📈 Daily Mandi Bhav' },
                            { id: 'PEST_ALERT', title: '🐛 Pest Alert & Advisory' },
                            { id: 'WEATHER_SPRAY', title: '🌧️ Weather & Spraying Guide' },
                            { id: 'STOCK_ARRIVAL', title: '📦 New Stock Alert' },
                            { id: 'SEASONAL_TIPS', title: '🌱 Growth Booster Tips' }
                          ]).map(tpl => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                setSelectedBroadcastTemplate(tpl.id);
                                if (tpl.text) setBroadcastMessage(tpl.text);
                              }}
                              style={{
                                padding: '0.35rem 0.7rem',
                                borderRadius: '16px',
                                border: selectedBroadcastTemplate === tpl.id ? '1px solid #f97316' : '1px solid var(--border-subtle)',
                                background: selectedBroadcastTemplate === tpl.id ? '#f97316' : 'var(--bg-secondary)',
                                color: selectedBroadcastTemplate === tpl.id ? '#ffffff' : 'var(--text-secondary)',
                                fontSize: '0.75rem',
                                fontWeight: selectedBroadcastTemplate === tpl.id ? 700 : 500,
                                cursor: 'pointer'
                              }}
                            >
                              {tpl.title}
                            </button>
                          ))}
                        </div>

                        {/* Variable Pills */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Insert Variable:</span>
                          {['{{shopName}}', '{{shopPhone}}', '{{date}}'].map(pill => (
                            <button
                              key={pill}
                              type="button"
                              onClick={() => setBroadcastMessage(prev => prev + ' ' + pill)}
                              style={{
                                background: 'rgba(249, 115, 22, 0.1)',
                                border: '1px solid rgba(249, 115, 22, 0.3)',
                                color: '#f97316',
                                padding: '0.15rem 0.5rem',
                                borderRadius: '10px',
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              {pill}
                            </button>
                          ))}
                        </div>

                        {/* Composer Textarea */}
                        <textarea
                          value={broadcastMessage}
                          onChange={e => setBroadcastMessage(e.target.value)}
                          rows={9}
                          className="input-field"
                          placeholder="Type your WhatsApp announcement message here..."
                          style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.82rem', lineHeight: '1.45', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.35rem' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                            Supports WhatsApp formatting: *bold*, _italic_, ~strikethrough~
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                            {broadcastMessage.length} characters
                          </span>
                        </div>
                      </div>

                      {/* Anti-ban note */}
                      <div style={{ background: 'rgba(249, 115, 22, 0.05)', border: '1px solid rgba(249, 115, 22, 0.25)', borderRadius: 'var(--radius-md)', padding: '0.65rem 0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Shield size={16} color="#f97316" />
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          <strong>Safe Sending Speed ON:</strong> Messages wait 3.5s–5s between groups so your WhatsApp number stays safe.
                        </span>
                      </div>

                      {/* Dispatch Button */}
                      <div>
                        <button
                          type="button"
                          onClick={handleSendBroadcast}
                          disabled={broadcastSending || !broadcastMessage.trim()}
                          className="btn"
                          style={{
                            width: '100%',
                            background: '#f97316',
                            color: '#ffffff',
                            padding: '0.75rem',
                            fontSize: '0.9rem',
                            fontWeight: 800,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.5rem',
                            opacity: broadcastSending || !broadcastMessage.trim() ? 0.6 : 1
                          }}
                        >
                          <Send size={16} />
                          <span>
                            {broadcastSending
                              ? 'Sending Message to Groups...'
                              : `Broadcast to ${(broadcastGroups.length > 0 ? broadcastGroups : effectiveBuilderSelectedGroupIds).length} Community Groups`}
                          </span>
                        </button>
                      </div>

                      {/* Delivery Results */}
                      {broadcastResult && (
                        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                              Broadcast Results: {broadcastResult.totalSent} Sent, {broadcastResult.totalFailed} Failed
                            </span>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: '120px', overflowY: 'auto' }}>
                            {broadcastResult.results?.map((r, i) => (
                              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', padding: '0.25rem 0.4rem', background: 'var(--bg-primary)', borderRadius: '4px' }}>
                                <span>{r.groupName}</span>
                                <span style={{ color: r.status === 'SENT' ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                                  {r.status === 'SENT' ? '✅ Delivered' : `❌ ${r.error || 'Failed'}`}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Live Phone Mockup Preview */}
                    <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', padding: '1.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.85rem' }}>
                        <Eye size={16} color="#f97316" />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>Live WhatsApp Message Preview</span>
                      </div>

                      <div style={{ background: '#0b141a', borderRadius: '14px', border: '1px solid #222d34', padding: '1rem', color: '#e9edef', minHeight: '340px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-start' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingBottom: '0.6rem', borderBottom: '1px solid #202c33', marginBottom: '0.75rem' }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: 800, fontSize: '0.8rem' }}>
                            🌾
                          </div>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{posterCustomShop || posterData?.shopName || 'Business Store'} Community</div>
                            <div style={{ fontSize: '0.68rem', color: '#8696a0' }}>850 participants</div>
                          </div>
                        </div>

                        <div style={{ background: '#005c4b', padding: '0.75rem 0.85rem', borderRadius: '8px 8px 8px 0px', maxWidth: '90%', alignSelf: 'flex-start', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '0.82rem', lineHeight: '1.4', color: '#e9edef' }}>
                          {broadcastMessage
                            .replace(/{{shopName}}/gi, posterCustomShop || posterData?.shopName || 'Business Store')
                            .replace(/{{shopPhone}}/gi, posterData?.shopPhone || '')
                            .replace(/{{date}}/gi, new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))}
                          <div style={{ textAlign: 'right', fontSize: '0.65rem', color: 'rgba(255,255,255,0.6)', marginTop: '0.35rem' }}>
                            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ✓✓
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : builderSourceMode === 'LEFT_GROUP' ? (
                <div>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <UserMinus size={19} color="#ef4444" />
                        <span>Left-Group Detector &amp; Re-Engagement Engine</span>
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Audit SQLite members vs live WhatsApp participants to detect departed farmers and send polite 1-to-1 re-invite DMs.
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={fetchExitedMembers}
                        disabled={exitedLoading}
                        className="btn btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <RefreshCw size={13} />
                        <span>{exitedLoading ? 'Auditing Live Groups...' : 'Audit Live Groups'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleBatchReInvite}
                        disabled={batchReInviting || exitedMembers.filter(m => m.status !== 'RE_INVITED').length === 0}
                        className="btn"
                        style={{
                          background: '#ef4444',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.4rem 0.85rem',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          opacity: batchReInviting || exitedMembers.filter(m => m.status !== 'RE_INVITED').length === 0 ? 0.6 : 1
                        }}
                      >
                        <Send size={13} />
                        <span>{batchReInviting ? 'Sending Batch DMs...' : 'Re-Invite All Pending (Batch)'}</span>
                      </button>
                    </div>
                  </div>

                  {/* KPI Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
                    <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>MEMBERS AUDITED</div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {exitedSummary.totalAudited.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Across selected community groups</div>
                    </div>

                    <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <UserMinus size={14} color="#ef4444" />
                        <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 800 }}>LEFT-GROUP FARMERS</div>
                      </div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#ef4444' }}>
                        {exitedSummary.totalExited.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#ef4444' }}>Departed from groups</div>
                    </div>

                    <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <CheckCircle2 size={14} color="#10b981" />
                        <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 800 }}>RE-INVITE DMS SENT</div>
                      </div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>
                        {exitedSummary.alreadyReInvited.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#10b981' }}>Re-engagement initiated</div>
                    </div>

                    <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Clock size={14} color="#3b82f6" />
                        <div style={{ fontSize: '0.72rem', color: '#3b82f6', fontWeight: 800 }}>PENDING RE-ENGAGEMENT</div>
                      </div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#3b82f6' }}>
                        {Math.max(0, exitedSummary.totalExited - exitedSummary.alreadyReInvited).toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#3b82f6' }}>Ready for polite follow-up</div>
                    </div>
                  </div>

                  {/* Table Filters Toolbar */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flex: 1, maxWidth: '360px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                      <input
                        type="text"
                        placeholder="Search by farmer name or phone..."
                        value={exitedSearch}
                        onChange={e => setExitedSearch(e.target.value)}
                        className="input-field"
                        style={{ width: '100%', paddingLeft: '2.1rem', height: '34px', fontSize: '0.8rem' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {[
                        { key: 'ALL', label: `All (${exitedMembers.length})` },
                        { key: 'PENDING', label: `Pending (${exitedMembers.filter(m => m.status !== 'RE_INVITED').length})` },
                        { key: 'RE_INVITED', label: `Re-Invited (${exitedMembers.filter(m => m.status === 'RE_INVITED').length})` }
                      ].map(f => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setExitedStatusFilter(f.key)}
                          style={{
                            padding: '0.25rem 0.65rem',
                            borderRadius: '16px',
                            border: '1px solid',
                            borderColor: exitedStatusFilter === f.key ? '#ef4444' : 'var(--border-subtle)',
                            background: exitedStatusFilter === f.key ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-secondary)',
                            color: exitedStatusFilter === f.key ? '#ef4444' : 'var(--text-secondary)',
                            fontSize: '0.75rem',
                            fontWeight: exitedStatusFilter === f.key ? 700 : 500,
                            cursor: 'pointer'
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Exited Members Table */}
                  <div style={{ maxHeight: '420px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <table className="table" style={{ width: '100%', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0 }}>
                          <th>#</th>
                          <th>FARMER NAME</th>
                          <th>MOBILE NUMBER</th>
                          <th>ORIGINAL GROUP</th>
                          <th>DAYS ACTIVE</th>
                          <th>STATUS</th>
                          <th style={{ textAlign: 'right' }}>ACTION</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exitedMembers
                          .filter(m => {
                            if (exitedStatusFilter === 'PENDING') return m.status !== 'RE_INVITED';
                            if (exitedStatusFilter === 'RE_INVITED') return m.status === 'RE_INVITED';
                            return true;
                          })
                          .filter(m => !exitedSearch || m.partyName?.toLowerCase().includes(exitedSearch.toLowerCase()) || m.mobileNo?.includes(exitedSearch))
                          .length === 0 ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                              {exitedLoading ? 'Auditing live WhatsApp groups...' : 'No exited members found. Your community retention is 100%!'}
                            </td>
                          </tr>
                        ) : (
                          exitedMembers
                            .filter(m => {
                              if (exitedStatusFilter === 'PENDING') return m.status !== 'RE_INVITED';
                              if (exitedStatusFilter === 'RE_INVITED') return m.status === 'RE_INVITED';
                              return true;
                            })
                            .filter(m => !exitedSearch || m.partyName?.toLowerCase().includes(exitedSearch.toLowerCase()) || m.mobileNo?.includes(exitedSearch))
                            .map((m, idx) => (
                              <tr key={m.id || idx}>
                                <td style={{ color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                                <td style={{ fontWeight: 600 }}>{m.partyName}</td>
                                <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-primary)' }}>{formatDisplayPhone(m.mobileNo)}</td>
                                <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{m.groupName}</td>
                                <td style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{m.daysSinceAdded ? `${m.daysSinceAdded}d` : '—'}</td>
                                <td>
                                  <span style={{
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '12px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    background: m.status === 'RE_INVITED' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    color: m.status === 'RE_INVITED' ? '#10b981' : '#ef4444'
                                  }}>
                                    {m.status === 'RE_INVITED' ? '📩 Re-Invited' : '🚪 Left Group'}
                                  </span>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleReInviteMember(m.mobileNo, m.groupId)}
                                    disabled={reInvitingPhone === m.mobileNo}
                                    className="btn btn-secondary"
                                    style={{ padding: '0.2rem 0.6rem', fontSize: '0.72rem', fontWeight: 700, color: '#ef4444' }}
                                  >
                                    {reInvitingPhone === m.mobileNo ? 'Sending...' : '📩 Send Re-Invite DM'}
                                  </button>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : builderSourceMode === 'QR_POSTER' ? (
                <div>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <QrCode size={19} color="#06b6d4" />
                        <span>Counter QR Poster &amp; Cashier Tent Card Studio</span>
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Print high-impact branded posters and billing counter tent cards for farmers to scan and join instantly.
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(posterData?.inviteLink || '');
                          setPosterCopied(true);
                          setTimeout(() => setPosterCopied(false), 2000);
                          showToast('Group invite link copied to clipboard!');
                        }}
                        className="btn btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        {posterCopied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                        <span>{posterCopied ? 'Link Copied!' : 'Copy Group Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="btn"
                        style={{ background: '#06b6d4', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.95rem', fontSize: '0.8rem', fontWeight: 800 }}
                      >
                        <Printer size={15} />
                        <span>🖨️ Print Poster / Save as PDF</span>
                      </button>
                    </div>
                  </div>

                  {/* Studio Controls Bar */}
                  <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '1rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
                    {/* Target Group Selector */}
                    <div style={{ minWidth: '220px', flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Target Community Group
                      </label>
                      <select
                        value={posterGroupId}
                        onChange={e => {
                          setPosterGroupId(e.target.value);
                          fetchPosterData(e.target.value);
                        }}
                        className="input-field"
                        style={{ width: '100%', height: '34px', fontSize: '0.8rem' }}
                      >
                        {groups.map(g => (
                          <option key={g.id} value={g.id}>{g.name || g.subject || 'Group'}</option>
                        ))}
                      </select>
                    </div>

                    {/* Format Switcher */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Print Layout Format
                      </label>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'A4_POSTER', label: '📄 A4 Wall Poster' },
                          { id: 'TENT_CARD', label: '🏷️ Cashier Tent Card' },
                          { id: 'MINI_BADGE', label: '🔖 Mini QR Badge' }
                        ].map(f => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPosterFormat(f.id)}
                            style={{
                              padding: '0.3rem 0.65rem',
                              borderRadius: '6px',
                              border: '1px solid',
                              borderColor: posterFormat === f.id ? '#06b6d4' : 'var(--border-subtle)',
                              background: posterFormat === f.id ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-primary)',
                              color: posterFormat === f.id ? '#06b6d4' : 'var(--text-secondary)',
                              fontSize: '0.78rem',
                              fontWeight: posterFormat === f.id ? 700 : 500,
                              cursor: 'pointer'
                            }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Language Switcher */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Poster Language
                      </label>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'EN', label: 'English' },
                          { id: 'MR', label: 'Marathi' },
                          { id: 'BOTH', label: 'Bilingual' }
                        ].map(l => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setPosterLanguage(l.id)}
                            style={{
                              padding: '0.3rem 0.65rem',
                              borderRadius: '6px',
                              border: '1px solid',
                              borderColor: posterLanguage === l.id ? '#06b6d4' : 'var(--border-subtle)',
                              background: posterLanguage === l.id ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-primary)',
                              color: posterLanguage === l.id ? '#06b6d4' : 'var(--text-secondary)',
                              fontSize: '0.78rem',
                              fontWeight: posterLanguage === l.id ? 700 : 500,
                              cursor: 'pointer'
                            }}
                          >
                            {l.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Printable Poster Sheet Preview (Rendered with pure high-contrast print styling) */}
                  <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--bg-primary)', padding: '1.5rem', borderRadius: 'var(--radius-lg)' }}>
                    <div
                      id="printable-poster-area"
                      className="printable-poster-sheet"
                      style={{
                        width: posterFormat === 'A4_POSTER' ? '540px' : posterFormat === 'TENT_CARD' ? '460px' : '360px',
                        background: '#ffffff',
                        color: '#0f172a',
                        borderRadius: '16px',
                        padding: '2rem 1.75rem',
                        boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
                        border: '3px solid #10b981',
                        textAlign: 'center',
                        fontFamily: "'Inter', sans-serif"
                      }}
                    >
                      {/* Top Agrarian Badge */}
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '0.25rem 0.85rem', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 800, marginBottom: '0.85rem' }}>
                        <span>🌾 Official Customer &amp; Farmer Community</span>
                      </div>

                      {/* Shop Name Header */}
                      <h1 style={{ margin: '0 0 0.25rem 0', fontSize: '1.65rem', fontWeight: 900, color: '#065f46', letterSpacing: '-0.5px' }}>
                        {posterCustomShop || posterData?.shopName || 'BusySync Store'}
                      </h1>
                      <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#475569', fontWeight: 600 }}>
                        {posterData?.shopAddress || 'Main Market Road, Near APMC Market Yard'}
                      </p>

                      {/* Catchy Headline */}
                      <div style={{ background: '#f0fdf4', border: '2px dashed #10b981', borderRadius: '12px', padding: '0.65rem 1rem', marginBottom: '1.25rem' }}>
                        <h2 style={{ margin: '0 0 0.2rem 0', fontSize: '1.15rem', fontWeight: 900, color: '#047857' }}>
                          {posterLanguage === 'MR' ? 'शेतकरी बंधूंनो, अधिकृत व्हॉट्सअ‍ॅप ग्रुपमध्ये सामील व्हा!' : 'Join Our Official WhatsApp Group!'}
                        </h2>
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#334155', fontWeight: 600 }}>
                          {posterLanguage === 'MR' ? 'रोजचे ताजे बाजार भाव, कीड व रोग नियंत्रण सल्ला व विशेष सवलती' : 'Daily Market Rates, Alerts & Direct Store Offers'}
                        </p>
                      </div>

                      {/* Central QR Code Card */}
                      <div style={{ display: 'inline-block', background: '#ffffff', padding: '1rem', borderRadius: '16px', border: '3px solid #065f46', boxShadow: '0 4px 15px rgba(0,0,0,0.06)', marginBottom: '1rem' }}>
                        <QRCode
                          value={posterData?.inviteLink || 'https://chat.whatsapp.com/demo-community-link'}
                          size={posterFormat === 'MINI_BADGE' ? 140 : 190}
                          style={{ height: 'auto', maxWidth: '100%', width: '100%' }}
                        />
                        <div style={{ marginTop: '0.5rem', fontSize: '0.78rem', fontWeight: 800, color: '#065f46' }}>
                          {posterLanguage === 'MR' ? '📱 कॅमेरा किंवा WhatsApp ने स्कॅन करा' : '📱 Scan with Camera or WhatsApp'}
                        </div>
                      </div>

                      {/* 4 Value Badges */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', textAlign: 'left', marginBottom: '1.25rem' }}>
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.45rem 0.6rem' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>{posterLanguage === 'MR' ? '📈 ताजे बाजार भाव' : '📈 Daily Market Rates'}</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{posterLanguage === 'MR' ? 'कपाशी, सोयाबीन, चना, मका' : 'Cotton, Soybean, Gram, Maize'}</div>
                        </div>
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.45rem 0.6rem' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>{posterLanguage === 'MR' ? '🐛 रोग व कीड सल्ला' : '🐛 Pest & Crop Advisory'}</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{posterLanguage === 'MR' ? 'फवारणी व औषध मार्गदर्शन' : 'Spraying & protection advice'}</div>
                        </div>
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.45rem 0.6rem' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>{posterLanguage === 'MR' ? '🌦️ हवामान अंदाज' : '🌦️ Weather Forecast'}</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{posterLanguage === 'MR' ? 'फवारणी योग्य वेळापत्रक' : 'Optimal spraying calendar'}</div>
                        </div>
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.45rem 0.6rem' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>{posterLanguage === 'MR' ? '🎁 विशेष शेतकरी सूट' : '🎁 Exclusive Store Discounts'}</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{posterLanguage === 'MR' ? 'खते, बियाणे व नवीन योजना' : 'Seeds, fertilizers & seasonal offers'}</div>
                        </div>
                      </div>

                      {/* Footer Contact */}
                      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                        <span>📞 Phone: {posterCustomPhone || posterData?.shopPhone || '+91 94221 58242'}</span>
                        <span style={{ color: '#047857' }}>🌱 BusySync Store</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : builderSourceMode === 'LEADS_DB' ? (
                <div>
                  {/* Leads DB Explorer */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <Star size={16} color="#f59e0b" />
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f59e0b' }}>TOTAL CAPTURED LEADS</span>
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {leadsLoading ? '…' : leadsTotal.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Non-Busy farmers stored in database</div>
                    </div>
                    <div style={{ background: 'rgba(16, 185, 129, 0.05)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <CheckCircle2 size={16} color="#10b981" />
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#10b981' }}>ADDED TO COMMUNITY</span>
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981' }}>
                        {leadsLoading ? '…' : leadsInCommunity.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Active in WhatsApp groups</div>
                    </div>
                    <div style={{ background: 'rgba(59, 130, 246, 0.05)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <Smartphone size={16} color="#3b82f6" />
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#3b82f6' }}>NEW / PENDING LEADS</span>
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#3b82f6' }}>
                        {leadsLoading ? '…' : leadsNewCount.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Ready for community invites</div>
                    </div>
                  </div>

                  {/* Search & Export Toolbar */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', flex: 1, maxWidth: '420px' }}>
                      <div style={{ position: 'relative', width: '100%' }}>
                        <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                        <input
                          type="text"
                          placeholder="Search leads by name, mobile, village..."
                          value={leadsSearch}
                          onChange={e => setLeadsSearch(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && fetchLeads()}
                          className="input-field"
                          style={{ width: '100%', paddingLeft: '2.1rem', height: '34px', fontSize: '0.8rem' }}
                        />
                      </div>
                      <button type="button" onClick={fetchLeads} className="btn btn-secondary" style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem' }}>
                        <Search size={13} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <select
                        value={leadsStatusFilter}
                        onChange={e => { setLeadsStatusFilter(e.target.value); setTimeout(fetchLeads, 10); }}
                        className="input-field"
                        style={{ height: '34px', fontSize: '0.8rem', padding: '0 0.5rem' }}
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="NEW">New</option>
                        <option value="ADDED_TO_GROUP">Added to Group</option>
                        <option value="INVITE_LINK_SENT">Invite Sent</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleExportLeadsExcel}
                        className="btn btn-secondary"
                        style={{ padding: '0.35rem 0.85rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        <Download size={14} />
                        <span>Export Excel</span>
                      </button>
                    </div>
                  </div>

                  {/* Leads Table */}
                  <div style={{ maxHeight: '420px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <table className="table" style={{ width: '100%', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0 }}>
                          <th>#</th>
                          <th>FARMER NAME</th>
                          <th>MOBILE NUMBER</th>
                          <th>VILLAGE</th>
                          <th>CROP / NOTES</th>
                          <th>STATUS</th>
                          <th>GROUP</th>
                          <th>CAPTURED</th>
                        </tr>
                      </thead>
                      <tbody>
                        {leadsList.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                              {leadsLoading ? 'Loading leads...' : 'No leads found in database. Import an Excel list to store new leads!'}
                            </td>
                          </tr>
                        ) : (
                          leadsList.map((lead, idx) => (
                            <tr key={lead.id}>
                              <td style={{ color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                              <td style={{ fontWeight: 600 }}>{lead.name}</td>
                              <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-primary)' }}>{formatDisplayPhone(lead.mobileNo)}</td>
                              <td>{lead.village || '—'}</td>
                              <td>{lead.crop || lead.notes || '—'}</td>
                              <td>
                                <span style={{
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '12px',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  background: lead.addedToGroup ? 'rgba(16, 185, 129, 0.15)' : lead.status === 'INVITE_LINK_SENT' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                  color: lead.addedToGroup ? '#10b981' : lead.status === 'INVITE_LINK_SENT' ? '#3b82f6' : '#f59e0b'
                                }}>
                                  {lead.addedToGroup ? '✅ In Community' : lead.status === 'INVITE_LINK_SENT' ? '📩 Invite Sent' : '⭐ New Lead'}
                                </span>
                              </td>
                              <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{lead.groupName || '—'}</td>
                              <td style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{new Date(lead.createdAt).toLocaleDateString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div>
                <div style={{ marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                        1. Select Target Communities (Overflow Route)
                      </label>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                        Select the groups you want to fill. If the first group gets full (reaches threshold), new customers will automatically cascade into the next selected group.
                      </p>
                    </div>
                  </div>

                  {/* Top Selected Groups Summary Bar */}
                  <div style={{
                    marginBottom: '0.75rem',
                    padding: '0.85rem 1rem',
                    background: 'rgba(16, 185, 129, 0.05)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    borderRadius: 'var(--radius-md)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: effectiveBuilderSelectedGroupIds.length > 0 ? '0.5rem' : '0', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <CheckCircle2 size={16} color="#10b981" />
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Selected Communities ({effectiveBuilderSelectedGroupIds.length})
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {effectiveBuilderSelectedGroupIds.length > 0 ? `— Cascade Overflow Order #1 to #${effectiveBuilderSelectedGroupIds.length}` : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={handleBuilderSelectAll}
                          className="btn btn-secondary"
                          style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }}
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={handleBuilderClearAll}
                          className="btn btn-secondary"
                          style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }}
                        >
                          Clear All
                        </button>
                        <button
                          type="button"
                          onClick={fetchData}
                          className="btn btn-secondary"
                          style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                          title="Refresh groups from WhatsApp"
                        >
                          <RefreshCw size={12} />
                          <span>Refresh</span>
                        </button>
                      </div>
                    </div>

                    {effectiveBuilderSelectedGroupIds.length > 0 ? (
                      <div>
                        <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span>💡 <strong>Drag & Drop</strong> cards or use <strong>◀ ▶</strong> arrows to rearrange priority. Group #1 is filled first!</span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.35rem' }}>
                          {effectiveBuilderSelectedGroupIds.map((id, index) => {
                            const groupObj = groups.find(g => g.id === id);
                            const name = groupObj?.name || id;
                            const count = groupObj?.participantsCount;
                            const isBeingDragged = draggedGroupIdx === index;
                            const isDragOver = dragOverGroupIdx === index;
                            return (
                              <span
                                key={id}
                                draggable={true}
                                onDragStart={(e) => {
                                  setDraggedGroupIdx(index);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'move';
                                  if (dragOverGroupIdx !== index) setDragOverGroupIdx(index);
                                }}
                                onDragLeave={() => {
                                  if (dragOverGroupIdx === index) setDragOverGroupIdx(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleReorderGroups(draggedGroupIdx, index);
                                  setDraggedGroupIdx(null);
                                  setDragOverGroupIdx(null);
                                }}
                                onDragEnd={() => {
                                  setDraggedGroupIdx(null);
                                  setDragOverGroupIdx(null);
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  background: isDragOver ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)',
                                  border: isDragOver ? '2px dashed #10b981' : '1px solid #10b981',
                                  padding: '0.25rem 0.55rem',
                                  borderRadius: '20px',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: 'var(--text-primary)',
                                  boxShadow: isDragOver ? '0 4px 12px rgba(16, 185, 129, 0.25)' : '0 1px 3px rgba(0,0,0,0.05)',
                                  opacity: isBeingDragged ? 0.4 : 1,
                                  transform: isDragOver ? 'scale(1.03)' : 'none',
                                  transition: 'all 0.15s ease',
                                  cursor: 'grab',
                                  userSelect: 'none'
                                }}
                              >
                                <GripVertical size={13} style={{ color: 'var(--text-tertiary)', cursor: 'grab', marginRight: '-2px' }} title="Drag to rearrange position" />
                                <span style={{
                                  background: '#10b981',
                                  color: 'white',
                                  borderRadius: '50%',
                                  width: '16px',
                                  height: '16px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.65rem',
                                  fontWeight: 800
                                }}>
                                  {index + 1}
                                </span>
                                <span>{name}</span>
                                {typeof count === 'number' && (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                    ({count})
                                  </span>
                                )}
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', background: 'var(--bg-secondary)', borderRadius: '10px', padding: '1px 2px' }}>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleMoveGroup(index, -1); }}
                                    disabled={index === 0}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      cursor: index === 0 ? 'default' : 'pointer',
                                      opacity: index === 0 ? 0.3 : 0.8,
                                      padding: '0 1px',
                                      color: 'var(--text-secondary)',
                                      display: 'flex',
                                      alignItems: 'center'
                                    }}
                                    title="Move earlier (#1 priority)"
                                  >
                                    <ChevronLeft size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleMoveGroup(index, 1); }}
                                    disabled={index === effectiveBuilderSelectedGroupIds.length - 1}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      cursor: index === effectiveBuilderSelectedGroupIds.length - 1 ? 'default' : 'pointer',
                                      opacity: index === effectiveBuilderSelectedGroupIds.length - 1 ? 0.3 : 0.8,
                                      padding: '0 1px',
                                      color: 'var(--text-secondary)',
                                      display: 'flex',
                                      alignItems: 'center'
                                    }}
                                    title="Move later in priority"
                                  >
                                    <ChevronRight size={12} />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleBuilderGroupToggle(id, false); }}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: '0 0.1rem',
                                    color: 'var(--text-tertiary)',
                                    display: 'flex',
                                    alignItems: 'center'
                                  }}
                                  title="Remove group"
                                >
                                  <X size={12} />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600, marginTop: '0.25rem' }}>
                        ⚠️ No groups selected. Please pick target groups from the list below.
                      </div>
                    )}
                  </div>

                  {/* Search and Count Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flex: 1, maxWidth: '320px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                      <input
                        type="text"
                        placeholder="Search groups..."
                        value={builderGroupSearch}
                        onChange={(e) => setBuilderGroupSearch(e.target.value)}
                        className="input-field"
                        style={{ width: '100%', paddingLeft: '2rem', height: '32px', fontSize: '0.8rem' }}
                      />
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Showing {groups.filter(g => !builderGroupSearch || g.name?.toLowerCase().includes(builderGroupSearch.toLowerCase())).length} of {groups.length} groups
                    </span>
                  </div>

                  {/* Full Group Checklist */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', maxHeight: '180px', overflowY: 'auto', padding: '0.6rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)' }}>
                    {groups
                      .filter(g => !builderGroupSearch || g.name?.toLowerCase().includes(builderGroupSearch.toLowerCase()))
                      .slice()
                      .sort((a, b) => {
                        const aSelected = effectiveBuilderSelectedGroupIds.includes(a.id) ? 1 : 0;
                        const bSelected = effectiveBuilderSelectedGroupIds.includes(b.id) ? 1 : 0;
                        return bSelected - aSelected;
                      })
                      .map(g => {
                        const isChecked = effectiveBuilderSelectedGroupIds.includes(g.id);
                        return (
                          <label
                            key={g.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              background: isChecked ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-primary)',
                              borderColor: isChecked ? '#10b981' : 'var(--border-subtle)',
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              padding: '0.3rem 0.65rem',
                              borderRadius: '20px',
                              cursor: 'pointer'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleBuilderGroupToggle(g.id, e.target.checked)}
                            />
                            <span style={{ fontSize: '0.75rem', fontWeight: isChecked ? 700 : 500 }}>{g.name}</span>
                            {typeof g.participantsCount === 'number' && (
                              <span style={{ fontSize: '0.675rem', color: 'var(--text-tertiary)' }}>({g.participantsCount})</span>
                            )}
                          </label>
                        );
                      })}
                  </div>
                </div>

                {/* Compact Section 2 Summary Card */}
                <div style={{ marginBottom: '1.5rem', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <ShieldCheck size={16} color="#10b981" />
                      <span>2. Anti-Ban Safety Limits &amp; Automated Messaging</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', background: 'var(--bg-primary)', padding: '0.15rem 0.5rem', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                        ⚡ {builderConfig.addsPerHour} adds/hr
                      </span>
                      <span style={{ fontSize: '0.72rem', background: 'var(--bg-primary)', padding: '0.15rem 0.5rem', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                        🛡️ Daily cap: {builderConfig.dailyCap}
                      </span>
                      <span style={{ fontSize: '0.72rem', background: builderConfig.sendInviteOnPrivacyBlock !== false ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)', color: builderConfig.sendInviteOnPrivacyBlock !== false ? '#10b981' : 'var(--text-tertiary)', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                        🚀 Privacy 403 Invite: {builderConfig.sendInviteOnPrivacyBlock !== false ? 'ON' : 'OFF'}
                      </span>
                      <span style={{ fontSize: '0.72rem', background: builderConfig.sendWelcomeMessage !== false ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)', color: builderConfig.sendWelcomeMessage !== false ? '#10b981' : 'var(--text-tertiary)', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                        👋 Welcome DM: {builderConfig.sendWelcomeMessage !== false ? 'ON' : 'OFF'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowBuilderSettingsModal(true)}
                    className="btn btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', fontSize: '0.78rem', fontWeight: 700 }}
                  >
                    <Settings size={14} color="#10b981" />
                    <span>Configure Limits &amp; DM Templates</span>
                  </button>
                </div>



                  {builderSourceMode === 'ERP_GAP' ? (
                    <div>
                      {/* Section: Crop & Village Smart Segmentation */}
                      <div style={{ marginBottom: '1.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Wheat size={17} color="#10b981" />
                              <span>2. Crop &amp; Village Smart Segmentation</span>
                            </h4>
                            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              Target specific farmer segments by crop purchased, village location, or recent store billing activity.
                            </p>
                          </div>

                          {(cropFilter !== 'ALL' || villageFilter !== 'ALL' || recencyDays > 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                setCropFilter('ALL');
                                setVillageFilter('ALL');
                                setRecencyDays(0);
                              }}
                              className="btn btn-secondary"
                              style={{ padding: '0.2rem 0.6rem', fontSize: '0.72rem', color: '#ef4444' }}
                            >
                              ✕ Reset Filters
                            </button>
                          )}
                        </div>

                        {/* Filter 1: Crop Categories */}
                        <div style={{ marginBottom: '1rem' }}>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                            Filter by Crop / Input Purchased:
                          </label>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                            {(segmentationPresets.predefinedCrops?.length > 0 ? segmentationPresets.predefinedCrops : [
                              { id: 'ALL', label: '🌾 All Crops & Categories' },
                              { id: 'FERTILIZERS', label: '🧪 Fertilizers' },
                              { id: 'PADDY', label: '🌾 Paddy / Rice' },
                              { id: 'INSECTICIDE', label: '🐛 Insecticide' },
                              { id: 'HERBICIDE', label: '🌿 Herbicide' },
                              { id: 'FUNGICIDE', label: '🍄 Fungicide' },
                              { id: 'PGR', label: '⚡ PGR & Tonic' },
                              { id: 'WATER SOLUABLE', label: '💧 Water Soluble' },
                              { id: 'MAIZE', label: '🌽 Maize / Corn' },
                              { id: 'VEG', label: '🍅 Vegetables' },
                              { id: 'COTTON', label: '🌱 Cotton' },
                              { id: 'SOYBEAN', label: '🫘 Soybean' }
                            ]).map(crop => (
                              <button
                                key={crop.id}
                                type="button"
                                onClick={() => setCropFilter(crop.id)}
                                style={{
                                  padding: '0.3rem 0.65rem',
                                  borderRadius: '16px',
                                  border: '1px solid',
                                  borderColor: cropFilter === crop.id ? '#10b981' : 'var(--border-subtle)',
                                  background: cropFilter === crop.id ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-primary)',
                                  color: cropFilter === crop.id ? '#10b981' : 'var(--text-secondary)',
                                  fontSize: '0.74rem',
                                  fontWeight: cropFilter === crop.id ? 800 : 500,
                                  cursor: 'pointer',
                                  transition: 'all 0.15s'
                                }}
                              >
                                {crop.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Filter 2 & 3: Village + Recency Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                          {/* Village Filter */}
                          <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                              Filter by Village / Area:
                            </label>
                            <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.4rem' }}>
                              <input
                                type="text"
                                placeholder="Search village / area..."
                                value={villageFilter === 'ALL' ? '' : villageFilter}
                                onChange={e => setVillageFilter(e.target.value.trim() ? e.target.value : 'ALL')}
                                className="input-field"
                                style={{ width: '100%', height: '32px', fontSize: '0.78rem' }}
                              />
                              {villageFilter !== 'ALL' && (
                                <button
                                  type="button"
                                  onClick={() => setVillageFilter('ALL')}
                                  className="btn btn-secondary"
                                  style={{ padding: '0 0.5rem', fontSize: '0.72rem' }}
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            {/* Top Village Chips */}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', maxHeight: '55px', overflowY: 'auto' }}>
                              {segmentationPresets.topVillages?.slice(0, 10).map(v => (
                                <button
                                  key={v.name}
                                  type="button"
                                  onClick={() => setVillageFilter(v.name)}
                                  style={{
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '12px',
                                    border: '1px solid',
                                    borderColor: villageFilter === v.name ? '#10b981' : 'var(--border-subtle)',
                                    background: villageFilter === v.name ? '#10b981' : 'var(--bg-primary)',
                                    color: villageFilter === v.name ? '#ffffff' : 'var(--text-tertiary)',
                                    fontSize: '0.68rem',
                                    fontWeight: villageFilter === v.name ? 700 : 500,
                                    cursor: 'pointer'
                                  }}
                                >
                                  {v.name} ({v.count})
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Purchase Recency Filter */}
                          <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                              Purchase Recency / Activity:
                            </label>
                            <select
                              value={recencyDays}
                              onChange={e => setRecencyDays(Number(e.target.value))}
                              className="input-field"
                              style={{ width: '100%', height: '32px', fontSize: '0.78rem' }}
                            >
                              <option value={0}>All Time (All Customers)</option>
                              <option value={30}>Active in Last 30 Days (Current Season)</option>
                              <option value={90}>Active in Last 90 Days (Last 3 Months)</option>
                              <option value={180}>Active in Last 6 Months</option>
                              <option value={365}>Active in Last 1 Year</option>
                            </select>
                            <div style={{ marginTop: '0.35rem', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                              Focusing on recent buyers ensures high WhatsApp read and response rates.
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Step 3: Run Gap Analysis & Results */}
                      <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                        3. Run Gap Analysis &amp; Start Adding
                      </label>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <button 
                          onClick={handleAnalyzeGap} 
                          disabled={builderAnalyzing || effectiveBuilderSelectedGroupIds.length === 0}
                          className="btn btn-primary"
                          style={{ padding: '0.75rem 1.5rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                        >
                          <Search size={16} />
                          <span>{builderAnalyzing ? 'Analyzing segment...' : 'Run Gap Analysis'}</span>
                        </button>
                        {builderAnalysisResult && (
                          <div style={{ flex: 1, minWidth: '280px' }}>
                             <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
                                <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>{builderAnalysisResult.totalCustomers.toLocaleString()}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Total ERP Customers</div>
                                </div>
                                <div style={{ background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.2)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#3b82f6' }}>{builderAnalysisResult.segmentedCustomersCount?.toLocaleString() || builderAnalysisResult.totalCustomers.toLocaleString()}</div>
                                  <div style={{ fontSize: '0.7rem', color: '#3b82f6' }}>In This Segment</div>
                                </div>
                                <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-secondary)' }}>{builderAnalysisResult.existingInCommunityCount.toLocaleString()}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Already in Group</div>
                                </div>
                                <div style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#ef4444' }}>{builderAnalysisResult.missingCustomersCount.toLocaleString()}</div>
                                  <div style={{ fontSize: '0.7rem', color: '#ef4444' }}>Missing from Community</div>
                                </div>
                             </div>
                             
                             {builderAnalysisResult.missingCustomersCount > 0 && (
                               <div style={{ textAlign: 'right' }}>
                                 <button 
                                   onClick={handleStartBuilder}
                                   className="btn"
                                   style={{ background: '#10b981', color: 'white', padding: '0.75rem 1.5rem', fontSize: '0.9rem', fontWeight: 700 }}
                                 >
                                   ▶ Start Auto-Add Engine for this Segment
                                 </button>
                               </div>
                             )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                            3. Upload Excel / CSV Leads (Auto-Classify &amp; Add to Community)
                          </label>
                          <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                            Non-Busy numbers will be safely stored into your SQLite database as <strong>New Leads</strong>. All missing contacts will be queued for cascade group addition.
                          </p>
                        </div>
                      </div>

                      {/* Drop Zone Card */}
                      <div
                        style={{
                          border: excelDragActive ? '2px dashed #3b82f6' : '2px dashed var(--border-subtle)',
                          borderRadius: 'var(--radius-lg)',
                          padding: '1.75rem',
                          textAlign: 'center',
                          background: excelDragActive ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg-secondary)',
                          marginBottom: '1.25rem',
                          transition: 'all 0.2s'
                        }}
                        onDragOver={(e) => { e.preventDefault(); setExcelDragActive(true); }}
                        onDragLeave={() => setExcelDragActive(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setExcelDragActive(false);
                          if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                            handleExcelFileSelect(e.dataTransfer.files[0]);
                          }
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <FileUp size={22} color="#3b82f6" />
                          </div>
                          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {excelParsing ? 'Parsing & Classifying Contacts against Busy ERP...' : 'Select or Drop Farmer Contacts Spreadsheet (.xlsx, .xls, .csv)'}
                          </h4>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', maxWidth: '480px' }}>
                            Auto-detects Name, Mobile, Village, and Notes. Cross-references Busy invoices to separate existing customers from fresh leads.
                          </p>

                          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.4rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            <label className="btn btn-primary" style={{ padding: '0.45rem 1.1rem', fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <UploadCloud size={15} />
                              <span>{excelFile ? `Change File (${excelFile.name})` : 'Choose Spreadsheet File'}</span>
                              <input
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                  if (e.target.files && e.target.files[0]) {
                                    handleExcelFileSelect(e.target.files[0]);
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={handleDownloadSampleExcel}
                              className="btn btn-secondary"
                              style={{ padding: '0.45rem 1.1rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                            >
                              <Download size={14} />
                              <span>Download Sample Template (.xlsx)</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Audit Classification Results Card */}
                      {excelImportResult && (
                        <div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
                            {/* Card 1: Total */}
                            <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>TOTAL UPLOADED</div>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                {excelImportResult.validContactsCount.toLocaleString()}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{excelImportResult.invalidCount > 0 ? `${excelImportResult.invalidCount} invalid skipped` : '100% valid numbers'}</div>
                            </div>

                            {/* Card 2: New Leads (Not Busy) */}
                            <div style={{ background: 'rgba(245, 158, 11, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Star size={14} color="#f59e0b" />
                                <div style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 800 }}>NEW LEADS (NON-BUSY)</div>
                              </div>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f59e0b' }}>
                                {excelImportResult.newLeadsCount.toLocaleString()}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: '#f59e0b' }}>⭐ Stored in DB as New Leads</div>
                            </div>

                            {/* Card 3: Busy Customers */}
                            <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Users size={14} color="#10b981" />
                                <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 800 }}>BUSY ERP CUSTOMERS</div>
                              </div>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>
                                {excelImportResult.busyCustomersCount.toLocaleString()}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: '#10b981' }}>Known ERP accounts/bills</div>
                            </div>

                            {/* Card 4: Already in Groups */}
                            <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>ALREADY IN GROUPS</div>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                                {excelImportResult.alreadyInCommunityCount.toLocaleString()}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>No duplicate addition</div>
                            </div>

                            {/* Card 5: Ready to Add */}
                            <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Zap size={14} color="#3b82f6" />
                                <div style={{ fontSize: '0.72rem', color: '#3b82f6', fontWeight: 800 }}>READY TO AUTO-ADD</div>
                              </div>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#3b82f6' }}>
                                {excelImportResult.readyToAddCount.toLocaleString()}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: '#3b82f6' }}>Queued for cascade addition</div>
                            </div>
                          </div>

                          {/* Primary Action Button Bar */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                            <div>
                              <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
                                Preview &amp; Confirm Import ({excelImportResult.preview.length} Contacts)
                              </h4>
                              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                Non-Busy contacts will be saved into your database as Leads. New members will be queued for safe cascade addition.
                              </p>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button
                                type="button"
                                onClick={() => { setExcelFile(null); setExcelImportResult(null); }}
                                className="btn btn-secondary"
                                style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={handleCommitExcelImport}
                                disabled={excelCommitting || effectiveBuilderSelectedGroupIds.length === 0}
                                className="btn"
                                style={{
                                  background: '#10b981',
                                  color: 'white',
                                  padding: '0.5rem 1.4rem',
                                  fontSize: '0.85rem',
                                  fontWeight: 700,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem'
                                }}
                              >
                                <Zap size={15} />
                                <span>{excelCommitting ? 'Importing & Queuing...' : `Save ${excelImportResult.newLeadsCount} Leads & Auto-Add ${excelImportResult.readyToAddCount} to Community`}</span>
                              </button>
                            </div>
                          </div>

                          {/* Table Filters */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              {[
                                { key: 'ALL', label: `All (${excelImportResult.validContactsCount})` },
                                { key: 'LEADS', label: `⭐ New Leads (${excelImportResult.newLeadsCount})` },
                                { key: 'BUSY', label: `🌱 Busy ERP (${excelImportResult.busyCustomersCount})` },
                                { key: 'READY', label: `🚀 Ready to Add (${excelImportResult.readyToAddCount})` },
                                { key: 'IN_GROUP', label: `👥 In Group (${excelImportResult.alreadyInCommunityCount})` }
                              ].map(f => (
                                <button
                                  key={f.key}
                                  type="button"
                                  onClick={() => setExcelFilter(f.key)}
                                  style={{
                                    padding: '0.25rem 0.65rem',
                                    borderRadius: '16px',
                                    border: '1px solid',
                                    borderColor: excelFilter === f.key ? '#3b82f6' : 'var(--border-subtle)',
                                    background: excelFilter === f.key ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-secondary)',
                                    color: excelFilter === f.key ? '#3b82f6' : 'var(--text-secondary)',
                                    fontSize: '0.75rem',
                                    fontWeight: excelFilter === f.key ? 700 : 500,
                                    cursor: 'pointer'
                                  }}
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>
                            <div style={{ position: 'relative', width: '220px' }}>
                              <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                              <input
                                type="text"
                                placeholder="Search contacts..."
                                value={excelSearch}
                                onChange={e => setExcelSearch(e.target.value)}
                                className="input-field"
                                style={{ width: '100%', paddingLeft: '1.9rem', height: '30px', fontSize: '0.75rem' }}
                              />
                            </div>
                          </div>

                          {/* Preview Table */}
                          <div style={{ maxHeight: '360px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                            <table className="table" style={{ width: '100%', fontSize: '0.78rem' }}>
                              <thead>
                                <tr style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0 }}>
                                  <th>#</th>
                                  <th>NAME</th>
                                  <th>MOBILE</th>
                                  <th>VILLAGE</th>
                                  <th>CROP / NOTES</th>
                                  <th>ERP CLASSIFICATION</th>
                                  <th>COMMUNITY STATUS</th>
                                </tr>
                              </thead>
                              <tbody>
                                {excelImportResult.preview
                                  .filter(c => {
                                    if (excelFilter === 'LEADS' && !c.isNewLead) return false;
                                    if (excelFilter === 'BUSY' && !c.isBusyCustomer) return false;
                                    if (excelFilter === 'READY' && !c.readyToAdd) return false;
                                    if (excelFilter === 'IN_GROUP' && !c.alreadyInCommunity) return false;
                                    if (excelSearch) {
                                      const q = excelSearch.toLowerCase();
                                      return (c.name || '').toLowerCase().includes(q) ||
                                             (c.mobileNo || '').includes(q) ||
                                             (c.village || '').toLowerCase().includes(q);
                                    }
                                    return true;
                                  })
                                  .map((c, idx) => (
                                    <tr key={c.mobileNo + idx}>
                                      <td style={{ color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                                      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-primary)' }}>{formatDisplayPhone(c.mobileNo)}</td>
                                      <td>{c.village || '—'}</td>
                                      <td>{c.crop || c.notes || '—'}</td>
                                      <td>
                                        {c.isBusyCustomer ? (
                                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                                            🌱 Busy Customer ({c.busyPartyName || c.busySource})
                                          </span>
                                        ) : (
                                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                                            ⭐ NEW LEAD (Saved to DB)
                                          </span>
                                        )}
                                      </td>
                                      <td>
                                        {c.alreadyInCommunity ? (
                                          <span style={{ padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 600, background: 'var(--bg-secondary)', color: 'var(--text-tertiary)' }}>
                                            ✅ Already in Group
                                          </span>
                                        ) : (
                                          <span style={{ padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                                            🚀 Ready to Add
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div>
                 {/* Live Status View */}
                 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                   <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                     <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: builderStatus?.status === 'RUNNING' ? '#10b981' : builderStatus?.status === 'RATE_LIMITED' ? '#f59e0b' : '#ef4444', boxShadow: builderStatus?.status === 'RUNNING' ? '0 0 10px #10b981' : 'none' }}></div>
                     <span style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                       {builderStatus?.status === 'RUNNING' ? 'Engine Running' : builderStatus?.status === 'RATE_LIMITED' ? 'Rate Limit Cooldown' : builderStatus?.status === 'PAUSED' ? 'Paused' : 'Idle'}
                     </span>
                   </div>
                   <div style={{ display: 'flex', gap: '0.5rem' }}>
                     {builderStatus?.status === 'PAUSED' || builderStatus?.status === 'IDLE' ? (
                       <button onClick={() => setBuilderTab('ANALYZE')} className="btn btn-secondary">New Analysis</button>
                     ) : (
                       <button onClick={handlePauseBuilder} className="btn" style={{ background: '#ef4444', color: 'white' }}>⏸ Pause</button>
                     )}
                   </div>
                 </div>

                 {/* Active Target Communities (Selected Groups) Banner */}
                 <div style={{
                   marginBottom: '1.5rem',
                   padding: '1.15rem',
                   background: 'var(--bg-secondary)',
                   border: '1px solid var(--border-subtle)',
                   borderRadius: 'var(--radius-md)'
                 }}>
                   <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                     <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                       <Users size={18} color="#10b981" />
                       <span style={{ fontSize: '0.925rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                         Active Target Groups ({effectiveBuilderSelectedGroupIds.length})
                       </span>
                       <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                         — Customer overflow priority order
                       </span>
                     </div>
                     <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                       <button
                         type="button"
                         onClick={() => setBuilderShowEditGroups(!builderShowEditGroups)}
                         className="btn btn-secondary"
                         style={{ padding: '0.35rem 0.75rem', fontSize: '0.775rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                       >
                         <SlidersHorizontal size={13} />
                         <span>{builderShowEditGroups ? 'Hide Group Selector' : 'Modify Groups'}</span>
                       </button>
                       <button
                         type="button"
                         onClick={() => setShowBuilderSettingsModal(true)}
                         className="btn btn-secondary"
                         style={{ padding: '0.35rem 0.75rem', fontSize: '0.775rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                       >
                         <Settings size={13} color="#10b981" />
                         <span>Settings &amp; Templates</span>
                       </button>
                       <button
                         type="button"
                         onClick={() => { setBuilderSourceMode('ANALYTICS'); setBuilderTab('ANALYZE'); fetchBuilderAnalytics(); }}
                         className="btn btn-secondary"
                         style={{ padding: '0.35rem 0.75rem', fontSize: '0.775rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                       >
                         <Activity size={13} color="#8b5cf6" />
                         <span>Health &amp; Analytics</span>
                       </button>
                     </div>
                   </div>

                   {/* Active Group Badges in Priority Order */}
                   {effectiveBuilderSelectedGroupIds.length > 0 ? (
                     <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                       {effectiveBuilderSelectedGroupIds.map((id, idx) => {
                         const groupObj = groups.find(g => g.id === id);
                         const name = groupObj?.name || id;
                         const count = groupObj?.participantsCount;
                         const threshold = builderStatus?.config?.threshold || builderConfig.threshold || 1000;
                         const isFull = typeof count === 'number' && count >= threshold;
                         return (
                           <div
                             key={id}
                             style={{
                               display: 'inline-flex',
                               alignItems: 'center',
                               gap: '0.5rem',
                               padding: '0.4rem 0.75rem',
                               borderRadius: '24px',
                               background: isFull ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-primary)',
                               border: isFull ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.35)',
                               boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                             }}
                           >
                             <span style={{
                               background: isFull ? '#ef4444' : '#10b981',
                               color: 'white',
                               borderRadius: '50%',
                               width: '18px',
                               height: '18px',
                               display: 'inline-flex',
                               alignItems: 'center',
                               justifyContent: 'center',
                               fontSize: '0.7rem',
                               fontWeight: 800
                             }}>
                               {idx + 1}
                             </span>
                             <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                               {name}
                             </span>
                             {typeof count === 'number' && (
                               <span style={{ fontSize: '0.725rem', color: isFull ? '#ef4444' : 'var(--text-secondary)' }}>
                                 ({count} / {threshold})
                               </span>
                             )}
                             {isFull ? (
                               <span style={{ fontSize: '0.65rem', fontWeight: 700, background: '#ef4444', color: 'white', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                                 FULL
                              </span>
                             ) : (
                               <span style={{ fontSize: '0.65rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                                 Target
                               </span>
                             )}
                             <button
                               type="button"
                               onClick={() => handleBuilderGroupToggle(id, false)}
                               style={{
                                 background: 'none',
                                 border: 'none',
                                 cursor: 'pointer',
                                 padding: '0 0.1rem',
                                 color: 'var(--text-tertiary)',
                                 display: 'flex',
                                 alignItems: 'center'
                               }}
                               title="Remove from target groups"
                             >
                               <X size={12} />
                             </button>
                           </div>
                         );
                       })}
                     </div>
                   ) : (
                     <div style={{ color: '#ef4444', fontSize: '0.825rem', fontWeight: 600, padding: '0.5rem 0' }}>
                       ⚠️ No groups currently selected! Please click "Modify Groups" to select target communities for the engine.
                     </div>
                   )}

                   {/* Expandable Group Selector in RUNNING Mode */}
                   {builderShowEditGroups && (
                     <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
                       <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                         <div style={{ position: 'relative', flex: 1, maxWidth: '300px' }}>
                           <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                           <input
                             type="text"
                             placeholder="Filter groups..."
                             value={builderGroupSearch}
                             onChange={(e) => setBuilderGroupSearch(e.target.value)}
                             className="input-field"
                             style={{ width: '100%', paddingLeft: '2rem', height: '32px', fontSize: '0.8rem' }}
                           />
                         </div>
                         <div style={{ display: 'flex', gap: '0.35rem' }}>
                           <button type="button" onClick={handleBuilderSelectAll} className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}>Select All</button>
                           <button type="button" onClick={handleBuilderClearAll} className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}>Clear All</button>
                           <button type="button" onClick={fetchData} className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} title="Refresh Groups"><RefreshCw size={12} /></button>
                         </div>
                       </div>
                       <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', maxHeight: '180px', overflowY: 'auto', padding: '0.5rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)' }}>
                         {groups
                           .filter(g => !builderGroupSearch || g.name?.toLowerCase().includes(builderGroupSearch.toLowerCase()))
                           .slice()
                           .sort((a, b) => {
                             const aSelected = effectiveBuilderSelectedGroupIds.includes(a.id) ? 1 : 0;
                             const bSelected = effectiveBuilderSelectedGroupIds.includes(b.id) ? 1 : 0;
                             return bSelected - aSelected;
                           })
                           .map(g => {
                             const isChecked = effectiveBuilderSelectedGroupIds.includes(g.id);
                             return (
                               <label
                                 key={g.id}
                                 style={{
                                   display: 'flex',
                                   alignItems: 'center',
                                   gap: '0.35rem',
                                   background: isChecked ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-secondary)',
                                   borderColor: isChecked ? '#10b981' : 'var(--border-subtle)',
                                   borderWidth: '1px',
                                   borderStyle: 'solid',
                                   padding: '0.3rem 0.65rem',
                                   borderRadius: '20px',
                                   cursor: 'pointer'
                                 }}
                               >
                                 <input
                                   type="checkbox"
                                   checked={isChecked}
                                   onChange={(e) => handleBuilderGroupToggle(g.id, e.target.checked)}
                                 />
                                 <span style={{ fontSize: '0.75rem', fontWeight: isChecked ? 700 : 500 }}>{g.name}</span>
                                 {typeof g.participantsCount === 'number' && (
                                   <span style={{ fontSize: '0.675rem', color: 'var(--text-tertiary)' }}>({g.participantsCount})</span>
                                 )}
                               </label>
                             );
                           })}
                       </div>
                     </div>
                   )}
                 </div>

                 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Queue Remaining</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{(builderStatus?.queueRemaining || 0).toLocaleString()}</div>
                    </div>
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Direct Added Today</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{builderStatus?.stats?.totalAddedToday || 0} <span style={{fontSize:'0.8rem', color:'var(--text-tertiary)'}}>/ {builderStatus?.config?.dailyCap || 80}</span></div>
                    </div>
                    <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: 600 }}>🚀 Invites Sent (403 Bypass)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b' }}>
                        {builderStatus?.stats?.totalInvitedToday || 0} <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>({builderStatus?.stats?.totalInvited || 0} total)</span>
                      </div>
                    </div>
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Added (All Time)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>{builderStatus?.stats?.totalAdded || 0}</div>
                    </div>
                    <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.75rem', color: '#3b82f6', fontWeight: 600 }}>Next Action At</div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#3b82f6' }}>
                        {builderStatus?.stats?.nextAddAt ? new Date(builderStatus.stats.nextAddAt).toLocaleTimeString() : 'N/A'}
                      </div>
                    </div>
                 </div>

                 {/* Recently Added Table */}
                 {builderStatus?.stats?.recentAdds && builderStatus.stats.recentAdds.length > 0 && (
                   <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                     <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                       <span>Recently Added Contacts</span>
                       <button
                         onClick={async () => {
                           try {
                             await fetch('/api/crm/whatsapp/community-builder/clear-log', { method: 'POST' });
                             showToast('Stored log cleared.');
                             setBuilderStatus(prev => ({
                               ...prev,
                               stats: { ...(prev?.stats || {}), recentAdds: [] }
                             }));
                           } catch {}
                         }}
                         className="btn"
                         style={{ padding: '0.25rem 0.75rem', fontSize: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)' }}
                       >
                         Clear Log
                       </button>
                     </div>
                     <div style={{ overflowX: 'auto' }}>
                       <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.825rem' }}>
                         <thead>
                           <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                             <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>GROUP NAME</th>
                             <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>NAME</th>
                             <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>VILLAGE</th>
                             <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>ACTION / METHOD</th>
                             <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>TIME</th>
                           </tr>
                         </thead>
                         <tbody>
                           {(builderStatus?.stats?.recentAdds || []).map((add, idx) => (
                             <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                               <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: 'var(--accent-primary)' }}>{add.groupName}</td>
                               <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>{add.partyName}</td>
                               <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{add.village || '-'}</td>
                               <td style={{ padding: '0.75rem 1rem' }}>
                                 {add.action === 'INVITE_DM_SENT' ? (
                                   <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.55rem', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', fontSize: '0.72rem', fontWeight: 700, border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                                     📩 Invite DM Sent (403 Bypass)
                                   </span>
                                 ) : (
                                   <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.55rem', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.72rem', fontWeight: 700, border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                                     ✅ Direct Group Add
                                   </span>
                                 )}
                               </td>
                               <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
                                 {new Date(add.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                               </td>
                             </tr>
                           ))}
                         </tbody>
                       </table>
                     </div>
                   </div>
                 )}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
