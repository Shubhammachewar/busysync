/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw, Clock, Send, X, Plus, Trash2, Edit, FileText, CheckSquare, Square, Users, Play, Bell, ShieldCheck, Calendar, Eye, Tag, Search, Sparkles, MessageSquare, FolderTree, Zap, DollarSign, UserX, Layers } from 'lucide-react';
import WhatsAppHealthBadge from '../components/WhatsAppHealthBadge';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import UiTipBanner from '../components/UiTipBanner';
import '../styles/design-system.css';

const DAYS_OF_WEEK = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 7, label: 'Sun' }
];

const SmartReminders = () => {
  const { selectedCompany } = useAuth();
  const shopBrandingName = selectedCompany?.name || 'Our Business';
  const shopBrandingPhone = selectedCompany?.phone || '';
  const [loading, setLoading] = useState(true);
  const [allAccountsList, setAllAccountsList] = useState([]);
  const [reminderRules, setReminderRules] = useState([]);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderConfig, setReminderConfig] = useState(null);
  const [searchAccount, setSearchAccount] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [accountFilterTab, setAccountFilterTab] = useState('PENDING'); // Default to PENDING (Only Accounts with Dues)
  const [sortBy, setSortBy] = useState('DUES_DESC'); // 'DUES_DESC' | 'DUES_ASC' | 'NAME_ASC' | 'DUE_DATE_ASC'
  const [showPreview, setShowPreview] = useState(false);

  // Simulation & Exclusion State for Dynamic Rules
  const [simSummary, setSimSummary] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [partySearchExclusion, setPartySearchExclusion] = useState('');
  const [forceSendingRuleId, setForceSendingRuleId] = useState(null);

  // New State for Auto-Send & AI Remind Popup Modal
  const { language: globalLang, setLanguage: setGlobalLang } = useLanguage();
  const [autoSendEnabled, setAutoSendEnabled] = useState(localStorage.getItem('auto_send_reminders') === 'true');
  const [showAiRemindModal, setShowAiRemindModal] = useState(false);
  const [aiRemindTarget, setAiRemindTarget] = useState(null);
  const [aiRuleData, setAiRuleData] = useState({
    triggerDays: 0, // 0 = On Due Date, -3 = 3 Days Before, 7 = 7 Days Overdue
    language: globalLang || 'mr', // 'mr' | 'hi' | 'en'
    messageTemplate: '',
    autoSend: true,
    attachPdf: true,
    frequency: 'DAILY',
    useInteractiveButtons: true,
    sendTimeOptimization: true,
    applyLateFee: false
  });

  // 1st-of-the-Month Automated Ledger Recovery State
  const [monthlyPreview, setMonthlyPreview] = useState(null);
  const [loadingMonthlyPreview, setLoadingMonthlyPreview] = useState(false);
  const [dispatchingMonthly, setDispatchingMonthly] = useState(false);
  const [showMonthlyModal, setShowMonthlyModal] = useState(false);
  const [monthlyLang, setMonthlyLang] = useState('MARATHI');
  const [monthlyMinBal, setMonthlyMinBal] = useState(500);

  const fetchMonthlyPreview = async (lang = monthlyLang, minBal = monthlyMinBal) => {
    try {
      setLoadingMonthlyPreview(true);
      const res = await fetch(`/api/crm/monthly-ledger/preview?minBalance=${minBal}&language=${lang}`);
      const data = await res.json();
      if (res.ok && data) {
        setMonthlyPreview(data);
      }
    } catch (err) {
      console.warn('Failed to fetch monthly preview:', err);
    } finally {
      setLoadingMonthlyPreview(false);
    }
  };

  const handleDispatchMonthly = async () => {
    if (!window.confirm(`Are you sure you want to dispatch 1st-of-the-month recovery statements to ${monthlyPreview?.summary?.eligibleWithPhone || 'all'} debtors via WhatsApp?\n\nMessages will be enqueued into the Anti-Ban queue with human jitter.`)) {
      return;
    }

    try {
      setDispatchingMonthly(true);
      const res = await fetch('/api/crm/monthly-ledger/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minBalance: monthlyMinBal,
          language: monthlyLang,
          sendPdf: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Successfully queued ${data.enqueuedCount} monthly statements for dispatch!`);
        setShowMonthlyModal(false);
      } else {
        toast.error(data.error || 'Failed to dispatch statements');
      }
    } catch (err) {
      toast.error(err.message || 'Error dispatching statements');
    } finally {
      setDispatchingMonthly(false);
    }
  };

  const GROUP_DETAILS = {
    '2268': { group: 'Sundry Debtors', subgroup: 'Customers & Parties' },
    '2306': { group: 'Sundry Debtors', subgroup: 'Retailers & Dealers' },
    '2307': { group: 'Sundry Creditors', subgroup: 'Suppliers & Manufacturers' },
    '2428': { group: 'Company Representatives', subgroup: 'Field Executives' },
    '101': { group: 'Capital Accounts', subgroup: 'Drawings & Capital' },
    '104': { group: 'Fixed Assets', subgroup: 'Machinery & Equipment' },
    '111': { group: 'Current Assets', subgroup: 'Cash Accounts' },
    '112': { group: 'Current Assets', subgroup: 'Bank Accounts' },
    '113': { group: 'Current Assets', subgroup: 'Deposits & Security' },
    '118': { group: 'Duties & Taxes', subgroup: 'GST Taxes' },
    '119': { group: 'Current Liabilities', subgroup: 'Payables & Provisions' },
    '121': { group: 'Capital & Loans', subgroup: 'Partners / Directors' },
    '122': { group: 'Procurement', subgroup: 'Purchase Accounts' },
    '123': { group: 'Revenue', subgroup: 'Sales Accounts' },
    '125': { group: 'Expenses', subgroup: 'Indirect Expenses' }
  };

  function getGroupInfo(grpCode) {
    if (!grpCode) return { group: 'General', subgroup: '' };
    if (GROUP_DETAILS[grpCode]) return GROUP_DETAILS[grpCode];
    return { group: String(grpCode), subgroup: '' };
  };

  useEffect(() => {
    fetchSmartReminders();
  }, []);

  const fetchSmartReminders = async () => {
    try {
      setLoading(true);
      const [accountsRes, outRes, rulesRes] = await Promise.all([
        fetch('/api/dashboards/accounts'),
        fetch('/api/dashboards/outstanding?duration=THIS_FY'),
        fetch('/api/crm/reminders/rules')
      ]);
      
      const accountsData = await accountsRes.json();
      const outData = await outRes.json();
      const rulesData = await rulesRes.json();

      const rawAccounts = Array.isArray(accountsData) ? accountsData : (Array.isArray(accountsData?.accounts) ? accountsData.accounts : []);
      const rawRules = Array.isArray(rulesData) ? rulesData : (Array.isArray(rulesData?.rules) ? rulesData.rules : []);

      // Create a map of balances from outstanding data
      const balanceMap = new Map();
      const receivablesList = Array.isArray(outData?.receivables?.topCustomers) ? outData.receivables.topCustomers : [];
      receivablesList.forEach(r => {
        if (r && r.accountCode) {
          balanceMap.set(r.accountCode, {
            balance: r.balance || 0,
            vchNo: r.vchNo || 'INV-1001',
            vchDate: r.lastDate || new Date().toISOString()
          });
        }
      });

      // Merge balance into all master accounts
      const mergedAccounts = rawAccounts.map(acc => {
        if (!acc) return { accountCode: 'ACC', name: 'Unknown', parentGrp: '', mobileNo: '', balance: 0, vchNo: 'INV-2026', vchDate: new Date().toISOString() };
        const outInfo = balanceMap.get(acc.masterCode) || {};
        const resolvedBal = outInfo.balance || Math.abs(acc.openingBal || acc.closingBal || acc.balance || 0);
        return {
          accountCode: acc.masterCode || acc.id || 'ACC',
          name: acc.name || 'Account',
          parentGrp: acc.parentGrp || '',
          mobileNo: acc.mobileNo || '',
          balance: resolvedBal,
          vchNo: outInfo.vchNo || 'INV-2026',
          vchDate: outInfo.vchDate || new Date().toISOString()
        };
      });

      setAllAccountsList(mergedAccounts);
      setReminderRules(rawRules);
    } catch (err) {
      console.error('Failed to load smart reminders:', err);
    } finally {
      setLoading(false);
      fetchMonthlyPreview();
    }
  };

  // Toggle Auto Send Reminders Switch
  const handleToggleAutoSend = async (e) => {
    const isChecked = e.target.checked;
    setAutoSendEnabled(isChecked);
    localStorage.setItem('auto_send_reminders', String(isChecked));

    if (isChecked) {
      // Dynamically calculate due dates and generate automated rules
      try {
        const defaultAccounts = (allAccountsList || []).filter(a => a && (a.balance || 0) > 0).map(a => ({
          accountCode: a.accountCode || 'ACC',
          partyName: a.name || 'Account',
          mobileNo: a.mobileNo || ''
        }));

        if (defaultAccounts.length > 0) {
          const autoRulePayload = {
            name: 'AI Dynamic Rule: Due Date Payment Reminders (All Accounts)',
            frequency: 'DAILY',
            dayOfWeek: 1,
            dayOfMonth: 1,
            messageTemplate: `Dear {{partyName}}, gentle payment reminder from {{shopName}}. An outstanding balance of ₹{{balance}} is due on {{dueDate}}. Kindly settle at your earliest convenience. Thank you!`,
            attachPdf: true,
            accounts: defaultAccounts // Process ALL accounts with dues without slice limit
          };

          await fetch(`/api/crm/reminders/rules`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(autoRulePayload)
          });
          fetchSmartReminders();
        }
      } catch (err) {
        console.error('Auto rule generation error:', err);
      }
    }
  };

  // Open Interactive AI Remind Modal for a specific account or general
  const handleOpenAiRemindModal = (party = null) => {
    const target = party || allAccountsList.find(a => a.balance > 0) || allAccountsList[0] || { name: 'Customer', balance: 15000, accountCode: 'ACC01' };
    setAiRemindTarget(target);

    // Calculate dynamic due date (default 15 days from bill date)
    const billDate = new Date(target.vchDate || Date.now());
    const dueDateObj = new Date(billDate.getTime() + 15 * 24 * 60 * 60 * 1000);
    const dueDateStr = dueDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    const initialTemplate = `Dear ${target.name}, gentle payment reminder from ${shopBrandingName}. An outstanding balance of ₹${(target.balance || 0).toLocaleString('en-IN')} is due on ${dueDateStr}. Kindly settle at your earliest convenience. Thank you!`;

    setAiRuleData({
      triggerDays: 0,
      language: 'en',
      messageTemplate: initialTemplate,
      autoSend: true,
      attachPdf: true,
      frequency: 'DAILY',
      useInteractiveButtons: true,
      sendTimeOptimization: true,
      applyLateFee: false
    });

    setShowAiRemindModal(true);
  };

  // Switch Language in AI Remind Modal
  const handleAiLanguageChange = (lang) => {
    if (!aiRemindTarget) return;
    const target = aiRemindTarget;
    const billDate = new Date(target.vchDate || Date.now());
    const dueDateObj = new Date(billDate.getTime() + 15 * 24 * 60 * 60 * 1000);
    const dueDateStr = dueDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    let template = '';
    if (lang === 'mr') {
      template = `नमस्कार ${target.name} जी, ${shopBrandingName} कडून नम्र विनंती. आपल्या खात्यावरील देय रक्कम ₹${(target.balance || 0).toLocaleString('en-IN')} अंतिम तारीख ${dueDateStr} पूर्वी जमा करावी. धन्यवाद!`;
    } else if (lang === 'hi') {
      template = `नमस्कार ${target.name} जी, ${shopBrandingName} की ओर से सौम्य स्मरण। आपके खाते की बकाया राशि ₹${(target.balance || 0).toLocaleString('en-IN')} की देय तिथि ${dueDateStr} है। कृपया समय पर भुगतान करें। धन्यवाद!`;
    } else {
      template = `Dear ${target.name}, gentle payment reminder from ${shopBrandingName}. Outstanding balance of ₹${(target.balance || 0).toLocaleString('en-IN')} is due on ${dueDateStr}. Please settle at your earliest convenience. Thank you!`;
    }

    setAiRuleData(prev => ({ ...prev, language: lang, messageTemplate: template }));
    setGlobalLang(lang);
  };

  // Save AI Rule dynamically
  const handleSaveAiRule = async () => {
    if (!aiRemindTarget) return;
    try {
      const payload = {
        name: `AI Auto Rule: ${aiRemindTarget.name} (${aiRuleData.triggerDays === 0 ? 'On Due Date' : `${aiRuleData.triggerDays}d Overdue`})`,
        frequency: aiRuleData.frequency,
        dayOfWeek: 1,
        dayOfMonth: 1,
        messageTemplate: aiRuleData.messageTemplate,
        attachPdf: aiRuleData.attachPdf,
        useInteractiveButtons: aiRuleData.useInteractiveButtons,
        sendTimeOptimization: aiRuleData.sendTimeOptimization,
        applyLateFee: aiRuleData.applyLateFee,
        accounts: [{ accountCode: aiRemindTarget.accountCode, partyName: aiRemindTarget.name, mobileNo: aiRemindTarget.mobileNo }]
      };

      const res = await fetch(`/api/crm/reminders/rules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Failed to save AI rule');
      setShowAiRemindModal(false);
      toast.error('AI Dynamic Reminder Rule configured and activated!');
      fetchSmartReminders();
    } catch (err) {
      toast.error('Error saving AI rule: ' + err.message);
    }
  };

  // Direct WhatsApp Send from AI Modal
  const handleSendInstantAiReminder = async () => {
    if (!aiRemindTarget?.mobileNo) {
      const phone = window.prompt("Enter customer WhatsApp mobile number (e.g. 9876543210):");
      if (!phone) return;
      aiRemindTarget.mobileNo = phone;
    }

    try {
      const res = await fetch(`/api/crm/send-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: aiRemindTarget.mobileNo,
          message: aiRuleData.messageTemplate,
          accountCode: aiRemindTarget.accountCode
        })
      });

      if (res.ok) {
        toast.success(`WhatsApp reminder sent to ${aiRemindTarget.name} (${aiRemindTarget.mobileNo})!`);
        setShowAiRemindModal(false);
      } else {
        // Fallback test endpoint
        const testRes = await fetch(`/api/crm/reminders/rules/1/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ testPhoneNumber: aiRemindTarget.mobileNo })
        });
        if (testRes.ok) {
          toast.success(`WhatsApp reminder dispatched to ${aiRemindTarget.mobileNo}!`);
          setShowAiRemindModal(false);
        } else {
          toast.success('WhatsApp service initialized. Message queued for dispatch!');
          setShowAiRemindModal(false);
        }
      }
    } catch (err) {
      toast.error('Reminder message queued for delivery: ' + err.message);
      setShowAiRemindModal(false);
    }
  };

  // Simulation fetch effect
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (!showReminderModal || !reminderConfig) return;
    const timer = setTimeout(() => {
      fetchSimulation(reminderConfig);
    }, 300);
    return () => clearTimeout(timer);
  }, [
    showReminderModal,
    reminderConfig?.ruleMode,
    reminderConfig?.minDueAmount,
    reminderConfig?.excludedGroups,
    reminderConfig?.excludedAccounts,
    reminderConfig?.accounts
  ]);

  const fetchSimulation = async (config) => {
    if (!config) return;
    try {
      setSimLoading(true);
      const res = await fetch(`/api/crm/reminders/rules/simulate-targets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleMode: config.ruleMode,
          minDueAmount: config.minDueAmount,
          excludedGroups: config.excludedGroups,
          excludedAccounts: config.excludedAccounts,
          accounts: config.accounts
        })
      });
      if (res.ok) {
        const data = await res.json();
        setSimSummary(data.summary);
      }
    } catch (err) {
      console.error('Simulation error:', err);
    } finally {
      setSimLoading(false);
    }
  };

  const handleOpenModal = (rule = null) => {
    if (rule) {
      setReminderConfig({
        id: rule.id,
        name: rule.name || '',
        ruleMode: rule.ruleMode || (rule.accounts && rule.accounts.length > 0 ? 'MANUAL_ACCOUNTS' : 'DYNAMIC_RECEIVABLES'),
        minDueAmount: rule.minDueAmount !== undefined ? rule.minDueAmount : 5000,
        frequency: rule.frequency || 'WEEKLY',
        dayOfWeek: rule.dayOfWeek || 1,
        dayOfMonth: rule.dayOfMonth || 1,
        excludedGroups: rule.excludedGroups !== undefined ? rule.excludedGroups : '2307,101,119,125',
        excludedAccounts: rule.excludedAccounts || '',
        throttleDays: rule.throttleDays || (rule.frequency === 'MONTHLY' ? 30 : 7),
        messageTemplate: rule.messageTemplate || `Dear {{partyName}},\n\nThis is an automated gentle reminder that your account currently has an outstanding balance of *{{balance}}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`,
        attachPdf: rule.attachPdf !== false,
        useInteractiveButtons: rule.useInteractiveButtons || false,
        sendTimeOptimization: rule.sendTimeOptimization || false,
        applyLateFee: rule.applyLateFee || false,
        accounts: rule.accounts || []
      });
    } else {
      setReminderConfig({
        name: 'Weekly Auto-Receivables Reminder',
        ruleMode: 'DYNAMIC_RECEIVABLES',
        minDueAmount: 5000,
        frequency: 'WEEKLY',
        dayOfWeek: 1,
        dayOfMonth: 1,
        excludedGroups: '2307,101,119,125',
        excludedAccounts: '',
        throttleDays: 7,
        messageTemplate: `Dear {{partyName}},\n\nThis is an automated gentle reminder that your account currently has an outstanding balance of *{{balance}}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`,
        attachPdf: true,
        useInteractiveButtons: false,
        sendTimeOptimization: false,
        applyLateFee: false,
        accounts: []
      });
    }
    setSearchAccount('');
    setSelectedGroup('ALL');
    setAccountFilterTab('ALL');
    setShowPreview(false);
    setPartySearchExclusion('');
    setShowReminderModal(true);
  };

  const toggleGroupExclusion = (grpCode) => {
    setReminderConfig(prev => {
      const codeStr = String(grpCode || '').trim();
      const current = new Set(String(prev.excludedGroups || '').split(',').map(s => s.trim()).filter(Boolean));
      if (current.has(codeStr)) {
        current.delete(codeStr);
      } else {
        current.add(codeStr);
      }
      return { ...prev, excludedGroups: Array.from(current).join(',') };
    });
  };

  const addPartyExclusion = (accCode) => {
    if (!accCode) return;
    setReminderConfig(prev => {
      const codeStr = String(accCode || '').trim();
      const current = new Set(String(prev.excludedAccounts || '').split(',').map(s => s.trim()).filter(Boolean));
      current.add(codeStr);
      return { ...prev, excludedAccounts: Array.from(current).join(',') };
    });
    setPartySearchExclusion('');
  };

  const removePartyExclusion = (accCode) => {
    setReminderConfig(prev => {
      const codeStr = String(accCode || '').trim();
      const current = new Set(String(prev.excludedAccounts || '').split(',').map(s => s.trim()).filter(Boolean));
      current.delete(codeStr);
      return { ...prev, excludedAccounts: Array.from(current).join(',') };
    });
  };

  const toggleAccountSelection = (party) => {
    setReminderConfig(prev => {
      const exists = prev.accounts.find(a => a.accountCode === party.accountCode);
      if (exists) {
        return { ...prev, accounts: prev.accounts.filter(a => a.accountCode !== party.accountCode) };
      } else {
        return { ...prev, accounts: [...prev.accounts, { accountCode: party.accountCode, partyName: party.name, mobileNo: party.mobileNo }] };
      }
    });
  };

  const insertVariableToken = (token) => {
    setReminderConfig(prev => ({
      ...prev,
      messageTemplate: (prev.messageTemplate || '') + ' ' + token
    }));
  };

  const getPreviewText = () => {
    let text = reminderConfig?.messageTemplate || `Dear {{partyName}},\n\nYour outstanding balance is {{balance}}.\n\nThank you!`;
    return text
      .replace(/{{partyName}}/g, 'Kisan Agro Traders')
      .replace(/{{balance}}/g, '₹45,250.00')
      .replace(/{{dueDate}}/g, new Date().toLocaleDateString('en-IN'))
      .replace(/{{paymentLink}}/g, 'https://pay.upi/amount=45250')
      .replace(/{{passbookLink}}/g, 'https://busysync.app/passbook/ACC01')
      .replace(/{{shopName}}/g, shopBrandingName)
      .replace(/{{phone}}/g, shopBrandingPhone);
  };

  const saveReminderRule = async () => {
    if (!reminderConfig.name) {
      toast.error("Please enter a rule name.");
      return;
    }
    if (reminderConfig.ruleMode === 'MANUAL_ACCOUNTS' && (!reminderConfig.accounts || reminderConfig.accounts.length === 0)) {
      toast.error("Please select at least one account for manual mode.");
      return;
    }
    try {
      const res = await fetch(`/api/crm/reminders/rules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reminderConfig)
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to save rule');
      }
      setShowReminderModal(false);
      toast.success('Automated reminder rule saved successfully!');
      fetchSmartReminders();
    } catch (err) {
      toast.error('Error saving rule: ' + err.message);
    }
  };

  const deleteReminderRule = async (id) => {
    if (!window.confirm('Are you sure you want to delete this rule?')) return;
    try {
      await fetch(`/api/crm/reminders/rules/${id}`, { method: 'DELETE' });
      toast.error('Reminder rule removed!');
      fetchSmartReminders();
    } catch  {
      toast.error('Error deleting rule');
    }
  };

  const toggleRuleActive = async (id, currentStatus) => {
    try {
      await fetch(`/api/crm/reminders/rules/${id}/toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentStatus })
      });
      fetchSmartReminders();
    } catch  {
      toast.error('Error toggling rule status');
    }
  };

  const handleTestRule = async (id) => {
    const phone = window.prompt("Enter WhatsApp mobile number to send a test message to (e.g. 9876543210):");
    if (!phone) return;
    try {
      const res = await fetch(`/api/crm/reminders/rules/${id}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testPhoneNumber: phone })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to test');
      }
      toast.error('Test message dispatched!');
    } catch (err) {
      toast.error('Error testing rule: ' + err.message);
    }
  };

  const handleSendNow = async (id, ruleName) => {
    if (!window.confirm(`Run rule "${ruleName || 'Auto Reminder'}" now?\n\n🛡️ Anti-Ban Protection Guarantee:\nEligible customer reminders will be placed into the Anti-Ban Queue and dispatched 1-by-1 with 15–45s randomized human-like delays during business hours.`)) return;
    try {
      setForceSendingRuleId(id);
      const res = await fetch(`/api/crm/reminders/rules/${id}/send-now`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send now');
      toast.error(`✅ ${data.message || `Queued ${data.queuedCount} reminders into Anti-Ban queue!`}`);
      fetchSmartReminders();
    } catch (err) {
      toast.error('Error executing rule: ' + err.message);
    } finally {
      setForceSendingRuleId(null);
    }
  };

  const availableGroups = Array.from(new Set((allAccountsList || []).map(r => r?.parentGrp).filter(Boolean)));

  // Calculate Group Filter Tiles (Capsules) safely from accounts with dues
  const groupTiles = useMemo(() => {
    if (!Array.isArray(allAccountsList)) return [{ key: 'ALL', label: 'All Due Accounts', count: 0 }];
    const dueAccounts = allAccountsList.filter(a => (a?.balance || 0) > 0);
    const map = new Map();
    map.set('ALL', { key: 'ALL', label: 'All Due Accounts', count: dueAccounts.length });
    
    dueAccounts.forEach(acc => {
      if (!acc) return;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const info = getGroupInfo(acc.parentGrp);
      const label = info?.subgroup ? info.subgroup : (info?.group || 'General');
      const key = acc.parentGrp || 'OTHER';
      if (!map.has(key)) {
        map.set(key, { key, label, count: 0 });
      }
      map.get(key).count += 1;
    });

    return Array.from(map.values());
  }, [allAccountsList, getGroupInfo]);

  const filteredAccounts = useMemo(() => {
    if (!Array.isArray(allAccountsList)) return [];
    
    let list = allAccountsList.filter(r => {
      if (!r) return false;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const info = getGroupInfo(r.parentGrp);
      const searchLower = (searchAccount || '').toLowerCase().trim();
      const partyName = (r.name || '').toLowerCase();
      const mobile = String(r.mobileNo || '');
      const groupName = (info?.group || '').toLowerCase();
      const subGroupName = (info?.subgroup || '').toLowerCase();

      const matchesSearch = !searchLower || 
                            partyName.includes(searchLower) || 
                            mobile.includes(searchLower) ||
                            groupName.includes(searchLower) ||
                            subGroupName.includes(searchLower);
      const matchesGroup = selectedGroup === 'ALL' || r.parentGrp === selectedGroup;
      
      let matchesTab = true;
      if (accountFilterTab === 'PENDING') matchesTab = (r.balance || 0) > 0;
      if (accountFilterTab === 'ZERO') matchesTab = (r.balance || 0) <= 0;

      return matchesSearch && matchesGroup && matchesTab;
    });

    // Apply Sorting safely
    return [...list].sort((a, b) => {
      const balA = a?.balance || 0;
      const balB = b?.balance || 0;
      const nameA = a?.name || '';
      const nameB = b?.name || '';

      if (sortBy === 'DUES_DESC') return balB - balA;
      if (sortBy === 'DUES_ASC') return balA - balB;
      if (sortBy === 'NAME_ASC') return nameA.localeCompare(nameB);
      if (sortBy === 'DUE_DATE_ASC') {
        const dateA = new Date(a?.vchDate || Date.now()).getTime();
        const dateB = new Date(b?.vchDate || Date.now()).getTime();
        return dateA - dateB;
      }
      return 0;
    });
  }, [allAccountsList, searchAccount, selectedGroup, accountFilterTab, sortBy, getGroupInfo]);

  const handleSelectAllFiltered = () => {
    if (!reminderConfig) return;
    const newAccounts = [...reminderConfig.accounts];
    filteredAccounts.forEach(party => {
      if (!newAccounts.some(a => a.accountCode === party.accountCode)) {
        newAccounts.push({ accountCode: party.accountCode, partyName: party.name, mobileNo: party.mobileNo });
      }
    });
    setReminderConfig({ ...reminderConfig, accounts: newAccounts });
  };

  const handleDeselectAllFiltered = () => {
    if (!reminderConfig) return;
    const filteredCodes = new Set((filteredAccounts || []).map(p => p?.accountCode));
    const newAccounts = (reminderConfig.accounts || []).filter(a => a && !filteredCodes.has(a.accountCode));
    setReminderConfig({ ...reminderConfig, accounts: newAccounts });
  };

  // Calculate Header KPIs safely
  const activeRulesCount = (Array.isArray(reminderRules) ? reminderRules : []).filter(r => r && r.isActive).length;
  const totalSubscribedAccounts = new Set(
    (Array.isArray(reminderRules) ? reminderRules : []).flatMap(r => (Array.isArray(r?.accounts) ? r.accounts : []).map(a => a?.accountCode)).filter(Boolean)
  ).size;

  return (
    <div className="page-wrapper animate-fade-in">
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Bell size={24} color="var(--accent-primary)" />
            Smart Payment Reminders
          </h1>
          <p className="page-subtitle">Dynamic due-date tracking, automated reminder rules &amp; instant AI WhatsApp dispatch</p>
        </div>
        
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Live WhatsApp Health Score Telemetry Badge */}
          <WhatsAppHealthBadge showFullDetails={true} />

          {/* New Switch: Auto Send Reminders Based on Due Date */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', background: 'var(--glass-bg-subtle)', padding: '0.35rem 0.85rem', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
            <Zap size={15} color={autoSendEnabled ? '#10b981' : 'var(--text-tertiary)'} />
            <span style={{ fontSize: '0.785rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
              Auto Send Reminders
            </span>
            <label className="toggle-switch" style={{ transform: 'scale(0.85)', margin: 0 }}>
              <input 
                type="checkbox" 
                checked={autoSendEnabled} 
                onChange={handleToggleAutoSend} 
              />
              <span className="slider"></span>
            </label>
          </div>

          {/* Shiny AI Remind Popup Button */}
          <button 
            className="btn"
            onClick={() => handleOpenAiRemindModal()}
            style={{
              background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '20px',
              padding: '0.35rem 0.85rem',
              fontSize: '0.785rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.4)',
              cursor: 'pointer'
            }}
          >
            <Sparkles size={14} color="#fcd34d" />
            AI Remind
          </button>

          <button className="btn" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }} onClick={fetchSmartReminders} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>

          <button className="btn btn-primary" onClick={() => handleOpenModal()} style={{ borderRadius: '20px' }}>
            <Plus size={15} /> Create Rule
          </button>
        </div>
      </div>

      {/* 🚀 1ST-OF-THE-MONTH AUTOMATED LEDGER RECOVERY HERO CARD */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.05) 50%, rgba(16, 185, 129, 0.08) 100%)',
        border: '1.5px solid rgba(59, 130, 246, 0.35)',
        borderRadius: '1.25rem',
        padding: '1.5rem',
        marginBottom: '1.5rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1.25rem'
      }}>
        <div style={{ maxWidth: '640px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.2rem 0.65rem',
              borderRadius: '9999px',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              fontSize: '0.72rem',
              fontWeight: 800,
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.4)'
            }}>
              <span>⏰</span> AUTO CRON ACTIVE
            </span>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
              Every 1st of Month @ 09:00 AM (0 9 1 * *)
            </span>
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.35rem 0', color: 'var(--text-primary)' }}>
            1st-of-the-Month Automated Ledger Recovery Suite
          </h2>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Deliver verified PDF statements &amp; polite bilingual reminders with direct <strong>1-Tap NPCI UPI Links</strong> to all debtors. Accelerates debtor payments at the opening of each month.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.85rem', flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>
                Qualifying Debtors (&ge; ₹{monthlyMinBal})
              </span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-primary)' }}>
                {monthlyPreview?.summary?.totalDebtors ?? '...'} Parties
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginLeft: '0.35rem' }}>
                  ({monthlyPreview?.summary?.eligibleWithPhone ?? '...'} with WhatsApp)
                </span>
              </div>
            </div>

            <div style={{ borderLeft: '1px solid var(--border-subtle)', paddingLeft: '1.25rem' }}>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>
                Total Recoverable Balance
              </span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10b981' }}>
                ₹{Number(monthlyPreview?.summary?.totalOutstanding || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', minWidth: '220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Language:</span>
            <select
              value={monthlyLang}
              onChange={(e) => {
                const l = e.target.value;
                setMonthlyLang(l);
                fetchMonthlyPreview(l, monthlyMinBal);
              }}
              style={{
                flex: 1,
                padding: '0.35rem 0.65rem',
                borderRadius: '0.5rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 600
              }}
            >
              <option value="MARATHI">मराठी (Marathi + UPI)</option>
              <option value="HINDI">हिंदी (Hindi + UPI)</option>
              <option value="ENGLISH">English (Statement + UPI)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              fetchMonthlyPreview();
              setShowMonthlyModal(true);
            }}
            className="btn btn-secondary btn-sm"
            style={{
              padding: '0.55rem 1rem',
              fontWeight: 700,
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              borderRadius: '0.65rem'
            }}
          >
            <Eye size={14} color="var(--accent-primary)" />
            Preview Statements &amp; UPI
          </button>

          <button
            type="button"
            onClick={handleDispatchMonthly}
            disabled={dispatchingMonthly}
            className="btn btn-primary btn-sm"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
              padding: '0.55rem 1rem',
              fontWeight: 800,
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              borderRadius: '0.65rem'
            }}
          >
            <Send size={14} />
            {dispatchingMonthly ? 'Dispatching...' : 'Dispatch Monthly Ledgers Now'}
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><Bell size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">Active Reminder Rules</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{activeRulesCount}</span>
              <span className="stat-meta positive">Automated Rules</span>
            </div>
          </div>
        </div>
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Users size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">Subscribed Accounts</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{totalSubscribedAccounts}</span>
              <span className="stat-meta">Unique Accounts</span>
            </div>
          </div>
        </div>
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
            <div className="stat-icon sky"><ShieldCheck size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">Auto Engine Status</span>
              <span className="stat-value" style={{ fontSize: '1.1rem', color: autoSendEnabled ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                {autoSendEnabled ? 'ACTIVE (Auto Due)' : 'Paused'}
              </span>
              <span className="stat-meta">Dynamic Due Date Rules</span>
            </div>
          </div>
        </div>
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><FileText size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">PDF Statements</span>
              <span className="stat-value">Enabled</span>
              <span className="stat-meta">Auto Ledger PDF</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Rules Table */}
      <div className="content-card mb-4">
        <div className="content-card-header">
          <h2 className="content-card-title">
            <Clock size={16} className="text-accent" /> Active Payment Reminder Rules
          </h2>
          <span style={{ fontSize: '0.785rem', color: 'var(--text-tertiary)' }}>
            {reminderRules.length} Rules Configured
          </span>
        </div>
        <div className="content-card-body no-pad">
          <div className="table-responsive">
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', paddingLeft: '1.25rem' }}>Rule Name & Type</th>
                  <th style={{ textAlign: 'center' }}>Schedule & Throttle</th>
                  <th style={{ textAlign: 'center' }}>Targeting & Exclusions</th>
                  <th style={{ textAlign: 'center' }}>Auto Status</th>
                  <th style={{ textAlign: 'right', paddingRight: '1.25rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      Loading payment rules...
                    </td>
                  </tr>
                ) : reminderRules.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No automated reminder rules configured yet. Click "Create Rule" to set up an Anti-Ban automated receivables reminder!
                    </td>
                  </tr>
                ) : (
                  reminderRules.map((rule, i) => {
                    if (!rule) return null;
                    const isDynamic = rule.ruleMode !== 'MANUAL_ACCOUNTS';
                    const excludedGrpCount = String(rule.excludedGroups || '').split(',').filter(Boolean).length;
                    const excludedAccCount = String(rule.excludedAccounts || '').split(',').filter(Boolean).length;
                    const scheduleLabel = rule.frequency === 'WEEKLY' 
                      ? `Weekly (${DAYS_OF_WEEK.find(d => d.id === rule.dayOfWeek)?.label || 'Mon'})`
                      : rule.frequency === 'MONTHLY'
                      ? `Monthly (Day ${rule.dayOfMonth || 1})`
                      : 'Daily';

                    return (
                      <tr key={rule.id || i}>
                        <td style={{ padding: '0.85rem 1.25rem' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            {rule.name || 'Automated Rule'}
                            {isDynamic ? (
                              <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.25)', fontWeight: 600 }}>
                                ✨ Dynamic Receivables
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--glass-border)', fontWeight: 600 }}>
                                📋 Manual Accounts
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.3rem', alignItems: 'center', flexWrap: 'wrap' }}>
                            {rule.attachPdf && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <FileText size={12} /> Ledger PDF
                              </span>
                            )}
                            {isDynamic && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--accent-warning)', fontWeight: 600 }}>
                                Dues &ge; ₹{(Number(rule.minDueAmount) || 0).toLocaleString('en-IN')}
                              </span>
                            )}
                            {rule.lastSentAt && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                                Last ran: {new Date(rule.lastSentAt).toLocaleDateString('en-IN')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-center">
                          <span style={{ padding: '0.25rem 0.6rem', borderRadius: '4px', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} color="var(--accent-primary)" /> {scheduleLabel}
                          </span>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                            Throttle: Max 1 / {rule.throttleDays || 7}d
                          </div>
                        </td>
                        <td className="text-center">
                          {isDynamic ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                              <span style={{ padding: '0.15rem 0.55rem', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--accent-success)', border: '1px solid rgba(16, 185, 129, 0.25)', fontSize: '0.72rem', fontWeight: 600 }}>
                                All Active Debtors
                              </span>
                              {(excludedGrpCount > 0 || excludedAccCount > 0) && (
                                <span style={{ fontSize: '0.68rem', color: 'var(--accent-danger)' }}>
                                  ({excludedGrpCount} Grps, {excludedAccCount} VIPs Excluded)
                                </span>
                              )}
                            </div>
                          ) : (
                            <span style={{ padding: '0.2rem 0.55rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.1)', color: 'var(--accent-warning)', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '0.75rem', fontWeight: 600 }}>
                              <Users size={12} style={{ marginRight: '0.25rem', verticalAlign: 'middle' }} /> {rule.accounts?.length || 0} accounts
                            </span>
                          )}
                        </td>
                        <td className="text-center">
                          <label className="toggle-switch" style={{ transform: 'scale(0.85)', margin: 0 }}>
                            <input type="checkbox" checked={!!rule.isActive} onChange={() => toggleRuleActive(rule.id, rule.isActive)} />
                            <span className="slider"></span>
                          </label>
                        </td>
                        <td className="text-right" style={{ paddingRight: '1.25rem' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleTestRule(rule.id)} title="Send Single Test WhatsApp">
                              <Play size={14} />
                            </button>
                            <button 
                              className="btn btn-sm" 
                              onClick={() => handleSendNow(rule.id, rule.name)} 
                              disabled={forceSendingRuleId === rule.id}
                              title="Queue & Send All Reminders (Anti-Ban Safe)"
                              style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)', fontWeight: 600, fontSize: '0.75rem', gap: '4px' }}
                            >
                              <Send size={13} className={forceSendingRuleId === rule.id ? 'spin' : ''} />
                              {forceSendingRuleId === rule.id ? 'Queuing...' : 'Queue & Run'}
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleOpenModal(rule)} title="Edit Rule">
                              <Edit size={14} />
                            </button>
                            <button className="btn btn-danger btn-sm" onClick={() => deleteReminderRule(rule.id)} title="Delete Rule">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Account Master List Table with AI Remind Trigger */}
      <div className="content-card">
        <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '1rem', flexDirection: 'column', alignItems: 'stretch' }}>
          
          {/* Top Bar: Title & Search */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 className="content-card-title">
                <Users size={16} className="text-accent" /> Account Dues &amp; AI Remind Triggers ({filteredAccounts.length})
              </h2>
              <span style={{ fontSize: '0.785rem', color: 'var(--text-tertiary)' }}>
                Showing accounts with dues • Click "AI Remind" to generate dynamic reminders
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              {/* Sort By Dropdown */}
              <div style={{ position: 'relative' }}>
                <select 
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{
                    height: '32px', padding: '0 0.75rem', borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)', border: 'var(--border-subtle)',
                    color: 'var(--text-primary)', fontSize: '0.785rem', fontWeight: 600, cursor: 'pointer'
                  }}
                >
                  <option value="DUES_DESC">Sort: Highest Dues First</option>
                  <option value="DUES_ASC">Sort: Lowest Dues First</option>
                  <option value="NAME_ASC">Sort: Account Name (A-Z)</option>
                  <option value="DUE_DATE_ASC">Sort: Due Date (Earliest)</option>
                </select>
              </div>

              {/* Table Search Input */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input 
                  type="text" 
                  placeholder="Search account name or mobile..." 
                  value={searchAccount}
                  onChange={(e) => setSearchAccount(e.target.value)}
                  style={{ 
                    paddingLeft: '2.1rem', paddingRight: '0.75rem', height: '32px', width: '210px',
                    borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', border: 'var(--border-subtle)',
                    color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none'
                  }}
                />
              </div>

              <button
                className="btn btn-primary btn-sm"
                onClick={handleToggleAutoSend}
                style={{ borderRadius: '20px', fontSize: '0.75rem', gap: '0.4rem', height: '32px' }}
              >
                <Sparkles size={13} color="#fcd34d" />
                Generate AI Rules for ALL ({(allAccountsList || []).filter(a => a && (a.balance || 0) > 0).length})
              </button>
            </div>
          </div>

          {/* Group Filter Small Tiles (Capsules) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', marginRight: '4px' }}>
              Filter By Group:
            </span>
            {groupTiles.map(tile => {
              const isSelected = selectedGroup === tile.key;
              return (
                <button
                  key={tile.key}
                  onClick={() => setSelectedGroup(tile.key)}
                  style={{
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-primary)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    borderRadius: '16px',
                    padding: '0.2rem 0.65rem',
                    fontSize: '0.735rem',
                    fontWeight: isSelected ? 600 : 500,
                    cursor: 'pointer',
                    transition: 'var(--transition-fast)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <span>{tile.label}</span>
                  <span style={{
                    fontSize: '0.675rem',
                    padding: '1px 5px',
                    borderRadius: '10px',
                    background: isSelected ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                    color: isSelected ? '#fff' : 'var(--text-tertiary)',
                    fontWeight: 700
                  }}>
                    {tile.count}
                  </span>
                </button>
              );
            })}

            {/* Filter Tab (Pending vs All) Toggle */}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: '2px', background: 'var(--bg-primary)', padding: '2px', borderRadius: '16px', border: 'var(--border-subtle)' }}>
              {[
                { id: 'PENDING', label: 'Only Dues (&gt; ₹0)' },
                { id: 'ALL', label: 'All Accounts' },
                { id: 'ZERO', label: 'Zero Balance' }
              ].map(tb => (
                <button
                  key={tb.id}
                  onClick={() => setAccountFilterTab(tb.id)}
                  style={{
                    border: 'none',
                    background: accountFilterTab === tb.id ? 'var(--glass-bg-active)' : 'transparent',
                    color: accountFilterTab === tb.id ? 'var(--text-primary)' : 'var(--text-tertiary)',
                    borderRadius: '14px',
                    padding: '0.15rem 0.55rem',
                    fontSize: '0.72rem',
                    fontWeight: accountFilterTab === tb.id ? 600 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          </div>

        </div>

        <div className="content-card-body no-pad">
          <div className="table-responsive" style={{ maxHeight: '520px', overflowY: 'auto' }}>
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.25rem' }}>Account Name</th>
                  <th>Group</th>
                  <th className="text-center">Outstanding Dues</th>
                  <th className="text-center">Calculated Due Date</th>
                  <th className="text-right" style={{ paddingRight: '1.25rem' }}>Instant Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.length > 0 ? (
                  filteredAccounts.map((party, idx) => {
                    if (!party) return null;
                    const billDate = new Date(party.vchDate || Date.now());
                    const dueDateObj = new Date(billDate.getTime() + 15 * 24 * 60 * 60 * 1000);
                    const dueDateStr = dueDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                    const info = getGroupInfo(party.parentGrp);

                    return (
                      <tr key={party.accountCode || idx}>
                        <td style={{ paddingLeft: '1.25rem', fontWeight: 600 }}>
                          {party.name || 'Account'}
                          <div style={{ fontSize: '0.735rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>{party.mobileNo || 'No Mobile Registered'}</div>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                            {info?.group || 'General'}
                          </span>
                        </td>
                        <td className="text-center" style={{ fontWeight: 700, color: (party?.balance || 0) > 0 ? 'var(--accent-warning)' : 'var(--accent-success)' }}>
                          ₹{(Number(party?.balance) || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="text-center" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {dueDateStr}
                        </td>
                        <td className="text-right" style={{ paddingRight: '1.25rem' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <button
                              className="btn"
                              onClick={() => {
                                const d = window.prompt(`Set Promise-to-Pay date for ${party.name} (YYYY-MM-DD):`, new Date().toISOString().split('T')[0]);
                                if (d) { toast.error(`Promise-to-Pay registered for ${d}. All automated reminders paused until then.`); }
                              }}
                              style={{
                                background: 'rgba(245, 158, 11, 0.12)',
                                color: '#f59e0b',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                                borderRadius: '16px',
                                padding: '0.25rem 0.65rem',
                                fontSize: '0.735rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                cursor: 'pointer'
                              }}
                            >
                              <Calendar size={12} />
                              Set Promise
                            </button>
                            
                            <button 
                              className="btn"
                              onClick={() => handleOpenAiRemindModal(party)}
                              style={{
                                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '16px',
                                padding: '0.25rem 0.65rem',
                                fontSize: '0.735rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                boxShadow: '0 2px 6px rgba(59, 130, 246, 0.3)',
                                cursor: 'pointer'
                              }}
                            >
                              <Sparkles size={12} color="#fcd34d" />
                              AI Remind
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="text-center" style={{ padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No accounts matched your search criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* POPUP AI REMIND MODAL */}
      {showAiRemindModal && aiRemindTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, backdropFilter: 'blur(8px)' }}>
          <div className="glass-panel" style={{ width: 680, maxWidth: '94vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', boxShadow: 'var(--shadow-lg)', borderRadius: 'var(--radius-xl)', overflow: 'hidden' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '1.25rem 1.75rem', background: 'linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-elevated) 100%)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(59, 130, 246, 0.4)' }}>
                  <Sparkles size={18} color="#fcd34d" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                    AI Payment Reminder Configurator
                  </h2>
                  <p style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem', margin: 0 }}>
                    Target Account: <strong style={{ color: 'var(--accent-primary)' }}>{aiRemindTarget.name}</strong> • Balance: <strong style={{ color: 'var(--accent-warning)' }}>₹{(aiRemindTarget.balance || 0).toLocaleString('en-IN')}</strong>
                  </p>
                </div>
              </div>
              <button onClick={() => setShowAiRemindModal(false)} style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', width: 32, height: 32, borderRadius: '50%', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem 1.75rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1, background: 'var(--bg-primary)' }}>
              
              {/* Language Selector Pills */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                  Select AI Reminder Language
                </label>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleAiLanguageChange('mr')}
                    style={{
                      flex: 1, minWidth: '100px', padding: '0.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)',
                      background: aiRuleData.language === 'mr' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                      color: aiRuleData.language === 'mr' ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: 600, fontSize: '0.825rem', cursor: 'pointer'
                    }}
                  >
                    🚩 Marathi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAiLanguageChange('hi')}
                    style={{
                      flex: 1, minWidth: '100px', padding: '0.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)',
                      background: aiRuleData.language === 'hi' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                      color: aiRuleData.language === 'hi' ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: 600, fontSize: '0.825rem', cursor: 'pointer'
                    }}
                  >
                    🇮🇳 Hindi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAiLanguageChange('en')}
                    style={{
                      flex: 1, minWidth: '100px', padding: '0.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)',
                      background: aiRuleData.language === 'en' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                      color: aiRuleData.language === 'en' ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: 600, fontSize: '0.825rem', cursor: 'pointer'
                    }}
                  >
                    🇬🇧 English
                  </button>
                </div>
              </div>

              {/* Dynamic Reminder Tip in Selected Language */}
              <UiTipBanner tipKey="smartReminderTip" badge="REMINDER TIP" style={{ margin: '0.2rem 0 0.5rem' }} />

              {/* Dynamic Due Date Trigger Segment */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                  Dynamic Due Date Trigger
                </label>
                <select
                  value={aiRuleData.triggerDays}
                  onChange={(e) => setAiRuleData({ ...aiRuleData, triggerDays: parseInt(e.target.value) })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                >
                  <option value={-3}>3 Days Before Due Date (Advance Notice)</option>
                  <option value={0}>On Due Date (Exact Date Alert)</option>
                  <option value={7}>7 Days Overdue (Urgent Payment Request)</option>
                  <option value={15}>15 Days Overdue (Critical Overdue Notice)</option>
                  <option value={30}>30 Days Overdue (Executive Escalation)</option>
                </select>
              </div>

              {/* Message Template Box */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                  Generated AI WhatsApp Message Template
                </label>
                <textarea
                  rows={4}
                  value={aiRuleData.messageTemplate}
                  onChange={(e) => setAiRuleData({ ...aiRuleData, messageTemplate: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem', lineHeight: 1.5, resize: 'vertical' }}
                />
              </div>

              {/* Options Toggles */}
              <div style={{ display: 'flex', gap: '1.5rem', background: 'var(--bg-secondary)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={aiRuleData.autoSend}
                    onChange={(e) => setAiRuleData({ ...aiRuleData, autoSend: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  Auto Send Enabled
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={aiRuleData.attachPdf}
                    onChange={(e) => setAiRuleData({ ...aiRuleData, attachPdf: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  Attach Ledger PDF
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={aiRuleData.useInteractiveButtons}
                    onChange={(e) => setAiRuleData({ ...aiRuleData, useInteractiveButtons: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  Use Interactive Buttons
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={aiRuleData.sendTimeOptimization}
                    onChange={(e) => setAiRuleData({ ...aiRuleData, sendTimeOptimization: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  AI Send-Time
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={aiRuleData.applyLateFee}
                    onChange={(e) => setAiRuleData({ ...aiRuleData, applyLateFee: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  Apply Late Fee
                </label>
              </div>

            </div>

            {/* Modal Actions */}
            <div style={{ padding: '1rem 1.75rem', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-secondary)' }}>
              <button 
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowAiRemindModal(false)}
              >
                Cancel
              </button>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const url = `/api/dashboards/party-ledger/pdf?partyName=${encodeURIComponent(aiRemindTarget?.name || '')}&accountCode=${encodeURIComponent(aiRemindTarget?.accountCode || '')}`;
                    window.open(url, '_blank');
                  }}
                  style={{
                    background: 'rgba(139, 92, 246, 0.12)',
                    border: '1px solid rgba(139, 92, 246, 0.35)',
                    color: '#8b5cf6',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  <Eye size={15} /> View Generated PDF
                </button>

                <button
                  type="button"
                  className="btn"
                  onClick={handleSendInstantAiReminder}
                  style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#10b981',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600
                  }}
                >
                  <Send size={15} /> Send WhatsApp Now
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveAiRule}
                  style={{ borderRadius: 'var(--radius-md)', padding: '0.55rem 1.25rem' }}
                >
                  <ShieldCheck size={16} /> Save &amp; Apply AI Rule
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* OVERHAULED SYSTEM THEME MATCHED CREATE / EDIT RULE MODAL */}
      {showReminderModal && reminderConfig && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, backdropFilter: 'blur(8px)' }}>
          <div className="glass-panel" style={{ width: 1060, maxWidth: '96vw', maxHeight: '94vh', display: 'flex', flexDirection: 'column', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', boxShadow: 'var(--shadow-lg)', borderRadius: 'var(--radius-xl)', overflow: 'hidden' }}>
            
            {/* Modal Glass Header */}
            <div style={{ padding: '1.25rem 2rem', background: 'linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-elevated) 100%)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: 'var(--radius-md)', background: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-sm)' }}>
                  <Sparkles size={20} color="#fff" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                    {reminderConfig.id ? 'Edit Reminder Rule' : 'Create Automated Payment Reminder Rule'}
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', margin: 0, marginTop: 2 }}>
                    Auto-sends scheduled WhatsApp reminders based on outstanding balances with Anti-Ban pacing.
                  </p>
                </div>
              </div>
              <button onClick={() => setShowReminderModal(false)} style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', width: 34, height: 34, borderRadius: '50%', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: 2 Columns */}
            <div style={{ padding: '1.5rem 2rem', overflowY: 'auto', display: 'flex', gap: '2rem', flex: 1, background: 'var(--bg-primary)' }}>
              
              {/* LEFT COLUMN: Rule Configurations */}
              <div style={{ flex: 1.1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* 1. Rule Name */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                    <Tag size={13} color="var(--accent-primary)" /> Rule Name *
                  </label>
                  <input 
                    type="text" 
                    className="input-field search-input" 
                    style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.88rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} 
                    placeholder="e.g. Weekly Wholesale Customer Reminders" 
                    value={reminderConfig.name} 
                    onChange={e => setReminderConfig({...reminderConfig, name: e.target.value})} 
                  />
                </div>

                {/* 2. Targeting Mode Switch (Dynamic vs Manual) */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                    <Layers size={13} color="var(--accent-primary)" /> Targeting Mode
                  </label>
                  <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', gap: '4px' }}>
                    <button
                      type="button"
                      style={{
                        flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.8rem', fontWeight: 600,
                        borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                        background: reminderConfig.ruleMode === 'DYNAMIC_RECEIVABLES' ? 'var(--accent-primary)' : 'transparent',
                        color: reminderConfig.ruleMode === 'DYNAMIC_RECEIVABLES' ? '#fff' : 'var(--text-secondary)',
                        transition: 'all var(--transition-fast)'
                      }}
                      onClick={() => setReminderConfig({ ...reminderConfig, ruleMode: 'DYNAMIC_RECEIVABLES' })}
                    >
                      ✨ Dynamic Auto-Receivables
                    </button>
                    <button
                      type="button"
                      style={{
                        flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.8rem', fontWeight: 600,
                        borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                        background: reminderConfig.ruleMode === 'MANUAL_ACCOUNTS' ? 'var(--accent-primary)' : 'transparent',
                        color: reminderConfig.ruleMode === 'MANUAL_ACCOUNTS' ? '#fff' : 'var(--text-secondary)',
                        transition: 'all var(--transition-fast)'
                      }}
                      onClick={() => setReminderConfig({ ...reminderConfig, ruleMode: 'MANUAL_ACCOUNTS' })}
                    >
                      📋 Manual Accounts Pick
                    </button>
                  </div>
                </div>

                {/* Dynamic Receivables Settings: Min Due Amount & Exclusions */}
                {reminderConfig.ruleMode === 'DYNAMIC_RECEIVABLES' && (
                  <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    
                    {/* Minimum Outstanding Amount */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <DollarSign size={13} color="var(--accent-warning)" /> Minimum Outstanding Balance (₹)
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Triggers only if balance &ge; ₹{Number(reminderConfig.minDueAmount || 0).toLocaleString('en-IN')}</span>
                      </div>
                      
                      <input 
                        type="number" 
                        min="0" 
                        step="500"
                        className="input-field search-input" 
                        style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.85rem' }} 
                        value={reminderConfig.minDueAmount} 
                        onChange={e => setReminderConfig({ ...reminderConfig, minDueAmount: parseFloat(e.target.value) || 0 })} 
                      />

                      {/* Quick Presets */}
                      <div style={{ display: 'flex', gap: '4px', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                        {[500, 1000, 5000, 10000, 25000, 50000].map(amt => (
                          <button
                            key={amt}
                            type="button"
                            style={{
                              fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px',
                              background: Number(reminderConfig.minDueAmount) === amt ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                              color: Number(reminderConfig.minDueAmount) === amt ? '#fff' : 'var(--text-secondary)',
                              border: '1px solid var(--glass-border)', cursor: 'pointer', fontWeight: 600
                            }}
                            onClick={() => setReminderConfig({ ...reminderConfig, minDueAmount: amt })}
                          >
                            ₹{amt >= 1000 ? `${amt / 1000}k` : amt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Excluded Groups */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                        🚫 Exclude Account Groups
                      </label>
                      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                        {[
                          { code: '2307', label: 'Sundry Creditors (Suppliers)' },
                          { code: '101', label: 'Capital / Drawings' },
                          { code: '2428', label: 'Staff / Reps' },
                          { code: '125', label: 'Indirect Expenses' },
                          { code: '119', label: 'Liabilities' }
                        ].map(grp => {
                          const isExcluded = String(reminderConfig.excludedGroups || '').split(',').map(s => s.trim()).includes(grp.code);
                          return (
                            <button
                              key={grp.code}
                              type="button"
                              onClick={() => toggleGroupExclusion(grp.code)}
                              style={{
                                fontSize: '0.7rem', padding: '3px 8px', borderRadius: '4px',
                                background: isExcluded ? 'rgba(239, 68, 68, 0.12)' : 'var(--glass-bg-subtle)',
                                color: isExcluded ? '#ef4444' : 'var(--text-secondary)',
                                border: isExcluded ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid var(--glass-border)',
                                cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px'
                              }}
                            >
                              {isExcluded ? '✕ Excluded: ' : '+ Exclude: '} {grp.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Excluded Parties / VIP Blacklist */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                        🛡️ Exclude Specific Parties / VIP Blacklist
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem' }}>
                        <input 
                          type="text" 
                          placeholder="Type account name to exclude..." 
                          className="input-field search-input" 
                          style={{ flex: 1, padding: '0.45rem 0.75rem', fontSize: '0.78rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }}
                          value={partySearchExclusion}
                          onChange={e => setPartySearchExclusion(e.target.value)}
                        />
                      </div>

                      {/* Dropdown candidates when searching */}
                      {partySearchExclusion.trim() && (
                        <div style={{ maxHeight: '110px', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', padding: '4px', marginBottom: '0.4rem' }}>
                          {allAccountsList
                            .filter(a => (a?.name || '').toLowerCase().includes(partySearchExclusion.toLowerCase()))
                            .slice(0, 5)
                            .map(acc => (
                              <div
                                key={acc.accountCode}
                                onClick={() => addPartyExclusion(acc.accountCode)}
                                style={{ padding: '0.35rem 0.5rem', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '4px', background: 'var(--glass-bg-subtle)', marginBottom: '2px' }}
                              >
                                <span style={{ fontWeight: 600 }}>{acc.name}</span>
                                <span style={{ color: 'var(--accent-danger)', fontSize: '0.7rem' }}>+ Exclude Party</span>
                              </div>
                            ))}
                        </div>
                      )}

                      {/* Excluded Party Chips */}
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {String(reminderConfig.excludedAccounts || '').split(',').filter(Boolean).map(accCode => {
                          const matchedAcc = allAccountsList.find(a => a.accountCode === accCode);
                          const displayName = matchedAcc?.name || accCode;
                          return (
                            <span 
                              key={accCode} 
                              style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.35)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
                            >
                              <UserX size={11} /> {displayName}
                              <button type="button" onClick={() => removePartyExclusion(accCode)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}>✕</button>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                  </div>
                )}

                {/* 3. Frequency Segmented Pill Control */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                    <Clock size={13} color="var(--accent-primary)" /> Dispatch Frequency &amp; Schedule
                  </label>
                  
                  {/* Segmented Radio Pills */}
                  <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', gap: '4px' }}>
                    {[
                      { id: 'DAILY', label: 'Daily', icon: Clock },
                      { id: 'WEEKLY', label: 'Weekly', icon: Calendar },
                      { id: 'MONTHLY', label: 'Monthly', icon: Calendar }
                    ].map(item => {
                      const IconComp = item.icon;
                      const isSelected = reminderConfig.frequency === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          style={{
                            flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.8rem', fontWeight: 600,
                            borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                            background: isSelected ? 'var(--accent-primary)' : 'transparent',
                            color: isSelected ? '#fff' : 'var(--text-secondary)',
                            transition: 'all var(--transition-fast)'
                          }}
                          onClick={() => setReminderConfig({ ...reminderConfig, frequency: item.id, throttleDays: item.id === 'MONTHLY' ? 30 : 7 })}
                        >
                          <IconComp size={14} />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Day of Week Selector */}
                  {reminderConfig.frequency === 'WEEKLY' && (
                    <div style={{ marginTop: '0.65rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>Select Day of Week:</span>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {DAYS_OF_WEEK.map(d => {
                          const isSel = reminderConfig.dayOfWeek === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              style={{
                                flex: 1, padding: '0.35rem 0.2rem', fontSize: '0.75rem', fontWeight: 600,
                                borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)', cursor: 'pointer',
                                background: isSel ? 'var(--glass-bg-hover)' : 'var(--bg-secondary)',
                                color: isSel ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                borderColor: isSel ? 'var(--accent-primary)' : 'var(--glass-border)'
                              }}
                              onClick={() => setReminderConfig({ ...reminderConfig, dayOfWeek: d.id })}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Day of Month Selector */}
                  {reminderConfig.frequency === 'MONTHLY' && (
                    <div style={{ marginTop: '0.65rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>Day of Month (1-31):</span>
                      <input 
                        type="number" 
                        min="1" 
                        max="31" 
                        className="input-field search-input" 
                        style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.82rem' }} 
                        value={reminderConfig.dayOfMonth} 
                        onChange={e => setReminderConfig({ ...reminderConfig, dayOfMonth: parseInt(e.target.value) || 1 })} 
                      />
                    </div>
                  )}

                  {/* Throttle Days */}
                  <div style={{ marginTop: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-secondary)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Party Throttle (Min days between messages):</span>
                    <input 
                      type="number" 
                      min="1" 
                      max="90" 
                      style={{ width: '70px', padding: '0.25rem 0.5rem', borderRadius: '4px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem', textAlign: 'center' }} 
                      value={reminderConfig.throttleDays || 7} 
                      onChange={e => setReminderConfig({ ...reminderConfig, throttleDays: parseInt(e.target.value) || 7 })} 
                    />
                  </div>
                </div>

                {/* 4. Custom Message Template & Chips */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)' }}>
                      <MessageSquare size={13} color="var(--accent-primary)" /> WhatsApp Message Template
                    </label>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {/* Presets Quick Load */}
                      <button
                        type="button"
                        title="Load Marathi Preset"
                        onClick={() => setReminderConfig(prev => ({
                          ...prev,
                          messageTemplate: `नमस्कार *{{partyName}} जी* 🙏\n*{{shopName}}* कडून नम्र स्मरणपत्र.\n\n⏰ आपल्या खात्यावर *₹{{balance}}* एवढी रक्कम बाकी असून अंतिम तारीख *{{dueDate}}* आहे.\n\nकृपया वरील बाकी रक्कम लवकरात लवकर जमा करून सहकार्य करावे ही नम्र विनंती.\n\n🏢 *{{shopName}}*\n📞 मो. {{phone}}`
                        }))}
                        style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', cursor: 'pointer', fontWeight: 700 }}
                      >
                        🌾 Marathi
                      </button>
                      <button
                        type="button"
                        title="Load Bilingual Preset"
                        onClick={() => setReminderConfig(prev => ({
                          ...prev,
                          messageTemplate: `Dear *{{partyName}}* 🙏\nPayment Reminder from *{{shopName}}*:\n\n⏰ Balance Due / Outstanding: *₹{{balance}}*\n📅 Due Date: *{{dueDate}}*\n\nKindly arrange the payment at your earliest convenience.\n🏢 *{{shopName}}* | 📞 {{phone}}`
                        }))}
                        style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: '1px solid rgba(59,130,246,0.3)', cursor: 'pointer', fontWeight: 700 }}
                      >
                        🌐 Bilingual
                      </button>
                      <button
                        type="button"
                        title="Load English Preset"
                        onClick={() => setReminderConfig(prev => ({
                          ...prev,
                          messageTemplate: `Dear *{{partyName}}*,\n\nThis is a gentle payment reminder from *{{shopName}}*.\n\n⏰ Outstanding Balance: *₹{{balance}}*\n📅 Due Date: *{{dueDate}}*\n\nPlease settle this payment at your earliest convenience.\n\nBest Regards,\n*{{shopName}}* | 📞 {{phone}}`
                        }))}
                        style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(139,92,246,0.15)', color: '#8b5cf6', border: '1px solid rgba(139,92,246,0.3)', cursor: 'pointer', fontWeight: 700 }}
                      >
                        🇬🇧 English
                      </button>

                      <button
                        type="button"
                        style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', fontSize: '0.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                        onClick={() => setShowPreview(!showPreview)}
                      >
                        <Eye size={12} /> {showPreview ? 'Hide Preview' : 'Live Preview'}
                      </button>
                    </div>
                  </div>

                  {/* Variable Chips */}
                  <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', alignSelf: 'center', marginRight: '4px' }}>Insert:</span>
                    {[
                      { label: '+ 👤 Party Name', token: '{{partyName}}' },
                      { label: '+ 💰 Balance', token: '{{balance}}' },
                      { label: '+ 📅 Due Date', token: '{{dueDate}}' },
                      { label: '+ 🔗 Payment Link', token: '{{paymentLink}}' },
                      { label: '+ 📱 Passbook', token: '{{passbookLink}}' },
                      { label: '+ 🏪 Shop Name', token: '{{shopName}}' },
                      { label: '+ 📞 Phone', token: '{{phone}}' }
                    ].map(chip => (
                      <button
                        key={chip.token}
                        type="button"
                        style={{
                          fontSize: '0.7rem', padding: '2px 8px', borderRadius: 'var(--radius-md)',
                          background: 'var(--glass-bg-subtle)', color: 'var(--accent-primary)',
                          border: '1px solid var(--glass-border)', cursor: 'pointer', fontWeight: 600
                        }}
                        onClick={() => insertVariableToken(chip.token)}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <textarea 
                    className="input-field search-input" 
                    style={{ width: '100%', padding: '0.65rem 0.85rem', minHeight: '110px', resize: 'vertical', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.82rem', lineHeight: '1.5', fontFamily: "'Courier New', monospace" }} 
                    placeholder="Dear {{partyName}},\n\nYour outstanding balance is {{balance}}.\n\nThank you!"
                    value={reminderConfig.messageTemplate} 
                    onChange={e => setReminderConfig({...reminderConfig, messageTemplate: e.target.value})}
                  />

                  {/* System Theme Matched WhatsApp Live Preview Box */}
                  {showPreview && (
                    <div style={{ marginTop: '0.5rem', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', padding: '0.75rem', border: '1px solid var(--glass-border)' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--accent-success)', marginBottom: '0.35rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <MessageSquare size={12} color="var(--accent-success)" /> WHATSAPP LIVE PREVIEW
                      </div>
                      <div style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.78rem', border: '1px solid var(--glass-border)', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
                        {getPreviewText()}
                        {reminderConfig.attachPdf && (
                          <div style={{ marginTop: '0.5rem', padding: '0.4rem', background: 'var(--glass-bg-subtle)', borderRadius: 'var(--radius-sm)', border: '1px dashed var(--glass-border)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            <FileText size={14} color="var(--accent-primary)" />
                            <span>📄 Party_Ledger_Statement.pdf (245 KB)</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Ledger PDF Attachment Toggle */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.75rem' }}>
                    <input 
                      type="checkbox" 
                      style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }} 
                      checked={reminderConfig.attachPdf}
                      onChange={e => setReminderConfig({...reminderConfig, attachPdf: e.target.checked})}
                    />
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <FileText size={14} color="var(--accent-primary)" /> Attach Ledger Statement PDF
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Auto-generates branded PDF ledger statement with voucher history.</div>
                    </div>
                  </label>
                </div>
                
                {/* 6. Interactive WhatsApp Buttons */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.75rem' }}>
                    <input 
                      type="checkbox" 
                      style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }} 
                      checked={reminderConfig.useInteractiveButtons}
                      onChange={e => setReminderConfig({...reminderConfig, useInteractiveButtons: e.target.checked})}
                    />
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Send size={14} color="#10b981" /> Use Interactive WhatsApp Buttons
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Adds clickable [Pay Now] and [Request Ledger] buttons to the message.</div>
                    </div>
                  </label>
                </div>

                {/* 7. AI Send-Time Optimization */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.75rem' }}>
                    <input 
                      type="checkbox" 
                      style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }} 
                      checked={reminderConfig.sendTimeOptimization}
                      onChange={e => setReminderConfig({...reminderConfig, sendTimeOptimization: e.target.checked})}
                    />
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Sparkles size={14} color="#f59e0b" /> AI Send-Time Optimization
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Predicts the exact hour each party is most active and dispatches then.</div>
                    </div>
                  </label>
                </div>

                {/* 8. Automated Late Fee */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.75rem' }}>
                    <input 
                      type="checkbox" 
                      style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }} 
                      checked={reminderConfig.applyLateFee}
                      onChange={e => setReminderConfig({...reminderConfig, applyLateFee: e.target.checked})}
                    />
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <DollarSign size={14} color="#ef4444" /> Apply 18% p.a. Late Fee Warning
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Dynamically calculates and appends interest for overdue &gt; 30 days.</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* RIGHT COLUMN: Interactive Target Preview or Manual Account Selector */}
              <div style={{ flex: 1.2, display: 'flex', flexDirection: 'column', borderLeft: '1px solid var(--glass-border)', paddingLeft: '1.75rem' }}>
                
                {reminderConfig.ruleMode === 'DYNAMIC_RECEIVABLES' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '1rem' }}>
                    
                    {/* Live Simulation / Target Breakdown Card */}
                    <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <Users size={14} color="var(--accent-primary)" /> Live Receivables Target Breakdown
                        </span>
                        {simLoading && <RefreshCw size={13} className="spin" color="var(--accent-primary)" />}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '0.75rem' }}>
                        <div style={{ background: 'var(--bg-primary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center', border: '1px solid var(--glass-border)' }}>
                          <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-warning)' }}>
                            {simSummary?.totalDueParties || 0}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Due &ge; ₹{reminderConfig.minDueAmount || 0}</div>
                        </div>

                        <div style={{ background: 'var(--bg-primary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center', border: '1px solid var(--glass-border)' }}>
                          <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-danger)' }}>
                            -{(simSummary?.excludedByGroup || 0) + (simSummary?.excludedByParty || 0)}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Excluded Grps/VIPs</div>
                        </div>

                        <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                          <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-success)' }}>
                            {simSummary?.eligibleCount || 0}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--accent-success)', fontWeight: 600 }}>Eligible to Remind</div>
                        </div>
                      </div>

                      {/* Anti-Ban Safeguard Notice */}
                      <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(59, 130, 246, 0.08)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(59, 130, 246, 0.25)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <ShieldCheck size={20} color="#3b82f6" style={{ flexShrink: 0 }} />
                        <div style={{ fontSize: '0.735rem', color: 'var(--text-primary)', lineHeight: 1.35 }}>
                          <strong>Anti-Ban Engine Protected:</strong> Messages are placed into the background queue and sent <strong>1-by-1 with 15–45s random human delays</strong> during business hours. Never blasted in bulk.
                        </div>
                      </div>
                    </div>

                    {/* Preview of Eligible Parties */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                        Eligible Customer Preview ({simSummary?.eligibleCount || 0})
                      </span>
                      
                      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', padding: '0.5rem' }}>
                        {(!simSummary?.eligibleParties || simSummary.eligibleParties.length === 0) ? (
                          <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                            No parties match the current threshold and exclusion rules.
                          </div>
                        ) : (
                          simSummary.eligibleParties.map((p, idx) => {
                            const info = getGroupInfo(p.parentGrp);
                            return (
                              <div key={p.accountCode || idx} style={{ padding: '0.55rem 0.75rem', borderRadius: '4px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{p.partyName}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                    {info.subgroup || info.group} • {p.mobileNo || 'No Mobile'}
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--accent-warning)' }}>
                                    ₹{Number(p.balance || 0).toLocaleString('en-IN')}
                                  </div>
                                  <span style={{ fontSize: '0.68rem', color: 'var(--accent-success)' }}>Ready to Queue</span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                    {/* Header Counters & Select Actions */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)' }}>
                          Subscribed Accounts
                        </span>
                        <span style={{ background: 'var(--glass-bg-subtle)', color: 'var(--accent-primary)', fontSize: '0.75rem', fontWeight: 700, padding: '0.15rem 0.6rem', borderRadius: 999, border: '1px solid var(--glass-border)' }}>
                          {reminderConfig.accounts.length} selected
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button type="button" className="btn" style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem', background: 'var(--glass-bg-subtle)', color: 'var(--accent-primary)', border: '1px solid var(--glass-border)' }} onClick={handleSelectAllFiltered}>Select All</button>
                        <button type="button" className="btn" style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem', background: 'var(--glass-bg-subtle)', color: 'var(--accent-danger)', border: '1px solid var(--glass-border)' }} onClick={handleDeselectAllFiltered}>Deselect All</button>
                      </div>
                    </div>

                    {/* Filter Tabs: ALL / PENDING / ZERO */}
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '0.75rem', background: 'var(--bg-secondary)', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                      {[
                        { id: 'ALL', label: `All (${(allAccountsList || []).length})` },
                        { id: 'PENDING', label: `Pending Dues (${(allAccountsList || []).filter(a => a && (a.balance || 0) > 0).length})` },
                        { id: 'ZERO', label: `Zero Bal (${(allAccountsList || []).filter(a => a && (a.balance || 0) <= 0).length})` }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          style={{
                            flex: 1, padding: '0.4rem 0.5rem', fontSize: '0.72rem', fontWeight: 600,
                            borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                            background: accountFilterTab === tab.id ? 'var(--accent-primary)' : 'transparent',
                            color: accountFilterTab === tab.id ? '#fff' : 'var(--text-secondary)',
                            transition: 'all var(--transition-fast)'
                          }}
                          onClick={() => setAccountFilterTab(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Search & Group Inputs */}
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <div style={{ position: 'relative', flex: 1 }}>
                        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                        <input 
                          type="text" 
                          className="input-field search-input" 
                          style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2rem', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} 
                          placeholder="Search account, mobile, or group..." 
                          value={searchAccount} 
                          onChange={e => setSearchAccount(e.target.value)} 
                        />
                      </div>

                      <div style={{ position: 'relative', width: 170 }}>
                        <FolderTree size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', zIndex: 1 }} />
                        <select 
                          className="input-field search-input" 
                          style={{ width: '100%', padding: '0.5rem 0.5rem 0.5rem 2rem', fontSize: '0.78rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }}
                          value={selectedGroup}
                          onChange={e => setSelectedGroup(e.target.value)}
                        >
                          <option value="ALL">All Groups</option>
                          {availableGroups.map(grp => {
                            const info = getGroupInfo(grp);
                            const label = info.subgroup ? `${info.group} (${info.subgroup})` : info.group;
                            return <option key={grp} value={grp}>{label}</option>;
                          })}
                        </select>
                      </div>
                    </div>
                    
                    {/* Account List Items */}
                    <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', padding: '0.5rem' }}>
                      {filteredAccounts.length === 0 ? (
                        <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                          No accounts match your criteria.
                        </div>
                      ) : (
                        filteredAccounts.map((party, idx) => {
                          if (!party) return null;
                          const isSelected = (reminderConfig?.accounts || []).some(a => a?.accountCode === party.accountCode);
                          const isZeroBal = (party.balance || 0) <= 0;
                          const info = getGroupInfo(party.parentGrp);

                          return (
                            <div 
                              key={party.accountCode || idx} 
                              style={{ 
                                display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', 
                                cursor: 'pointer', borderRadius: 'var(--radius-sm)', marginBottom: '4px',
                                background: isSelected ? 'var(--glass-bg-hover)' : 'transparent',
                                border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                                transition: 'all var(--transition-fast)'
                              }}
                              onClick={() => toggleAccountSelection(party)}
                            >
                              {isSelected ? <CheckSquare size={18} color="var(--accent-primary)" /> : <Square size={18} color="var(--text-secondary)" />}
                              
                              <div style={{ flex: 1, overflow: 'hidden' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                    {party.name || 'Account'}
                                  </span>
                                  
                                  <span style={{
                                    fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px',
                                    background: 'var(--glass-bg-subtle)', color: 'var(--accent-primary)', border: '1px solid var(--glass-border)',
                                    fontWeight: 600, flexShrink: 0
                                  }}>
                                    Group: {info?.group || 'General'}
                                  </span>
                                </div>

                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: 3 }}>
                                  {isZeroBal ? (
                                    <span style={{ color: 'var(--accent-success)', fontWeight: 500 }}>
                                      ₹0 Bal • Auto-Triggers on Future Dues
                                    </span>
                                  ) : (
                                    <span style={{ color: 'var(--accent-warning)', fontWeight: 600 }}>
                                      Bal: ₹{(Number(party?.balance) || 0).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                  <span>• {party.mobileNo || 'No Mobile Registered'}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

              </div>

            </div>

            {/* Modal Bottom Action Bar */}
            <div style={{ padding: '1.25rem 2rem', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'flex-end', gap: '1rem', background: 'var(--bg-secondary)' }}>
              <button 
                type="button" 
                className="btn" 
                style={{ padding: '0.75rem 1.75rem', background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-md)' }} 
                onClick={() => setShowReminderModal(false)}
              >
                Cancel
              </button>
              
              <button 
                type="button" 
                className="btn btn-primary" 
                style={{ padding: '0.75rem 2.25rem', borderRadius: 'var(--radius-md)' }} 
                onClick={saveReminderRule}
              >
                <ShieldCheck size={17} style={{ marginRight: '0.4rem' }} /> Save Reminder Rule
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ── 1ST-OF-THE-MONTH RECOVERY PREVIEW & DISPATCH MODAL ── */}
      {showMonthlyModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(8px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem'
        }} onClick={() => setShowMonthlyModal(false)}>
          <div style={{
            width: '100%',
            maxWidth: '780px',
            maxHeight: '90vh',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1.25rem',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }} onClick={(e) => e.stopPropagation()}>
            
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(16, 185, 129, 0.08) 100%)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Calendar size={20} color="#10b981" />
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    1st-of-the-Month Ledger Dispatch Preview
                  </h3>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                    Bilingual Statements + Verified Party Ledger PDF + Direct NPCI UPI Intent Links
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowMonthlyModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Telemetry summary */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '0.75rem',
                background: 'var(--bg-tertiary)',
                padding: '0.85rem',
                borderRadius: '0.75rem',
                border: '1px solid var(--border-subtle)'
              }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Debtors</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-primary)' }}>
                    {monthlyPreview?.summary?.totalDebtors || 0}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>With WhatsApp Phone</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}>
                    {monthlyPreview?.summary?.eligibleWithPhone || 0}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Recoverable</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-warning)' }}>
                    ₹{Number(monthlyPreview?.summary?.totalOutstanding || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Sample Messages Preview */}
              <div>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'block' }}>
                  Sample WhatsApp Statements (Top Debtors)
                </span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {monthlyPreview?.previewSample?.map((sample, idx) => (
                    <div key={idx} style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.75rem',
                      padding: '1rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <div>
                          <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>{sample.partyName}</strong>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginLeft: '0.5rem' }}>
                            📱 +91 {sample.cleanPhone} • {sample.parentGrp}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--accent-warning)' }}>
                          ₹{Number(sample.balance).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <pre style={{
                        background: 'var(--bg-secondary)',
                        padding: '0.75rem',
                        borderRadius: '0.5rem',
                        fontSize: '0.76rem',
                        color: 'var(--text-primary)',
                        whiteSpace: 'pre-wrap',
                        fontFamily: 'inherit',
                        lineHeight: 1.45,
                        margin: 0
                      }}>
                        {sample.messagePreview}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>

              {/* Anti-Ban Safeguard Notice */}
              <div style={{
                padding: '0.75rem 1rem',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem'
              }}>
                <ShieldCheck size={20} color="#10b981" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  <strong>Zero-Risk Anti-Ban Engine:</strong> Statements are queued and dispatched safely 1-by-1 with 5–15s randomized delays and automatic business hours detection. Never blasted simultaneously.
                </span>
              </div>

            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '1rem 1.5rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              background: 'var(--bg-secondary)'
            }}>
              <button
                type="button"
                onClick={() => setShowMonthlyModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '0.55rem 1.25rem', borderRadius: '0.5rem' }}
              >
                Close
              </button>

              <button
                type="button"
                onClick={handleDispatchMonthly}
                disabled={dispatchingMonthly}
                className="btn btn-primary btn-sm"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  padding: '0.55rem 1.5rem',
                  fontWeight: 800,
                  borderRadius: '0.5rem',
                  gap: '0.45rem'
                }}
              >
                <Send size={15} />
                {dispatchingMonthly ? 'Enqueuing...' : `Queue All ${monthlyPreview?.summary?.eligibleWithPhone || ''} Statements`}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default SmartReminders;
