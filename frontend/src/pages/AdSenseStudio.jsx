import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  Megaphone, Calendar, ArrowUp, ArrowDown, Eye, Plus, Trash2, Edit, 
  Sliders, Image as ImageIcon, UploadCloud, RefreshCw, X, Zap, Layers, 
  Phone, Globe, Sparkles, BarChart3, DollarSign, Download, Printer, CheckCircle2, Award,
  Check
} from 'lucide-react';

const FIT_OPTIONS = [
  {
    id: 'fill',
    label: 'Fill (Cover)',
    desc: 'Scale & fill full banner, preserve aspect ratio (Recommended)',
    cssFit: 'cover'
  },
  {
    id: 'fit',
    label: 'Fit (Contain)',
    desc: 'Whole image visible with clean neutral background borders',
    cssFit: 'contain'
  },
  {
    id: 'stretch',
    label: 'Stretch (Exact)',
    desc: 'Stretch image to exact banner box dimensions',
    cssFit: 'fill'
  },
  {
    id: 'center',
    label: 'Center (1:1)',
    desc: 'Natural resolution centered inside the banner zone',
    cssFit: 'none'
  }
];

const getObjectFitStyle = (fit) => {
  switch (fit) {
    case 'fit': return { objectFit: 'contain' };
    case 'stretch': return { objectFit: 'fill' };
    case 'center': return { objectFit: 'none' };
    default: return { objectFit: 'cover' };
  }
};

const generateClientSvg = (templateKey, options = {}) => {
  const {
    badge = 'FESTIVAL SPECIAL',
    title = 'DIWALI MEGA DHAMAKA OFFER',
    subtitle = 'Special Cash Discount on All Agrochemicals & Seeds',
    highlightNumber = '20% OFF',
    highlightLabel = 'INSTANT SAVINGS',
    footerText = 'Special Promotional Offer — Contact Store Desk'
  } = options;

  let bgGradient = '<stop offset="0%" stop-color="%23fff7ed"/><stop offset="100%" stop-color="%23ffedd5"/>';
  let borderColor = '%23f97316';
  let badgeColor = '%23ea580c';
  let titleColor = '%237c2d12';
  let highlightBg = '%23dc2626';
  let footerBg = '%23431407';
  let footerTextColor = '%23fed7aa';

  if (templateKey === 'kharif_green') {
    bgGradient = '<stop offset="0%" stop-color="%23f0fdf4"/><stop offset="100%" stop-color="%23dcfce7"/>';
    borderColor = '%2316a34a';
    badgeColor = '%2315803d';
    titleColor = '%2314532d';
    highlightBg = '%23059669';
    footerBg = '%23052e16';
    footerTextColor = '%2386efac';
  } else if (templateKey === 'solar_cyan') {
    bgGradient = '<stop offset="0%" stop-color="%23ecfeff"/><stop offset="100%" stop-color="%23cffafe"/>';
    borderColor = '%230891b2';
    badgeColor = '%230e7490';
    titleColor = '%23164e63';
    highlightBg = '%230284c7';
    footerBg = '%23083344';
    footerTextColor = '%23a5f3fc';
  } else if (templateKey === 'drone_blue') {
    bgGradient = '<stop offset="0%" stop-color="%23eff6ff"/><stop offset="100%" stop-color="%23dbeafe"/>';
    borderColor = '%232563eb';
    badgeColor = '%231d4ed8';
    titleColor = '%231e3a8a';
    highlightBg = '%23dc2626';
    footerBg = '%23172554';
    footerTextColor = '%23bfdbfe';
  } else if (templateKey === 'tractor_crimson') {
    bgGradient = '<stop offset="0%" stop-color="%23fff1f2"/><stop offset="100%" stop-color="%23ffe4e6"/>';
    borderColor = '%23e11d48';
    badgeColor = '%23be123c';
    titleColor = '%23881337';
    highlightBg = '%23be123c';
    footerBg = '%234c0519';
    footerTextColor = '%23fecdd3';
  }

  const cleanTitle = String(title).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanSubtitle = String(subtitle).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanBadge = String(badge).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanNumber = String(highlightNumber).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanLabel = String(highlightLabel).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanFooter = String(footerText).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="200" viewBox="0 0 1080 200"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">${bgGradient}</linearGradient></defs><rect width="1080" height="200" rx="10" fill="url(%23bg)" stroke="${borderColor}" stroke-width="2.5"/><rect x="24" y="16" width="220" height="26" rx="5" fill="${badgeColor}"/><text x="134" y="34" fill="%23ffffff" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${cleanBadge}</text><text x="24" y="85" fill="${titleColor}" font-family="sans-serif" font-size="30" font-weight="900">${cleanTitle}</text><text x="24" y="125" fill="${badgeColor}" font-family="sans-serif" font-size="19" font-weight="bold">${cleanSubtitle}</text><rect x="880" y="24" width="176" height="96" rx="8" fill="${highlightBg}"/><text x="968" y="75" fill="%23ffffff" font-family="sans-serif" font-size="36" font-weight="900" text-anchor="middle">${cleanNumber}</text><text x="968" y="105" fill="%23ffffff" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${cleanLabel}</text><rect x="0" y="156" width="1080" height="44" rx="0" fill="${footerBg}"/><text x="540" y="184" fill="${footerTextColor}" font-family="monospace" font-size="14" font-weight="bold" text-anchor="middle">${cleanFooter}</text></svg>`;
};

const getAuthHeaders = (extraHeaders = {}) => {
  const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...extraHeaders
  };
};

const safeApiFetch = async (endpoint, options = {}) => {
  const headers = getAuthHeaders(options.headers);
  const res = await fetch(endpoint, { ...options, headers });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    if (!res.ok) {
      throw new Error(`Server status ${res.status}`);
    }
    throw new Error('Non-JSON response from server');
  }
  return data;
};

const AdSenseStudio = () => {
  const { selectedCompany } = useAuth();
  const [adList, setAdList] = useState([]);
  const [queueList, setQueueList] = useState([]);
  const [currentActiveAd, setCurrentActiveAd] = useState(null);
  const [rotationMode, setRotationMode] = useState('daily_queue'); // 'every_document' | 'daily_queue' | 'manual' | 'date_schedule'
  const [docSendCounter, setDocSendCounter] = useState(0);
  const [upcomingSchedule, setUpcomingSchedule] = useState([]);
  const [adMasterEnabled, setAdMasterEnabled] = useState(true);
  const [adWhatsappEnabled, setAdWhatsappEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [simulatedDate, setSimulatedDate] = useState(new Date().toISOString().split('T')[0]);
  const [toastMessage, setToastMessage] = useState(null);

  // Modal / Editor State
  const [showModal, setShowModal] = useState(false);
  const [editingAdId, setEditingAdId] = useState(null);
  const [formName, setFormName] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formImageData, setFormImageData] = useState('');
  const [formImageFit, setFormImageFit] = useState('fill');
  const [formImgDims, setFormImgDims] = useState(null);
  const [formIsActive, setFormIsActive] = useState(true);
  const [formInQueue, setFormInQueue] = useState(true);
  const [formAdPlacement, setFormAdPlacement] = useState('below_invoice');
  const [formActionUrl, setFormActionUrl] = useState('');
  const [formActionPhone, setFormActionPhone] = useState('');
  const [formActionLabel, setFormActionLabel] = useState('Special Sponsored Offer');
  const [formSponsorName, setFormSponsorName] = useState('');
  const [formSponsorRate, setFormSponsorRate] = useState(1.5);
  const [adPlacement, setAdPlacement] = useState('below_invoice');
  const [saving, setSaving] = useState(false);

  // 🎨 1-Click Festive & Scheme SVG Banner Generator State
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplBadge, setTplBadge] = useState('DIWALI MEGA DHAMAKA');
  const [tplTitle, setTplTitle] = useState('MAHINDRA & SWARAJ TRACTOR FESTIVAL');
  const [tplSubtitle, setTplSubtitle] = useState('0% Interest EMI Scheme + ₹1,50,000 Instant Exchange Bonus');
  const [tplDiscount, setTplDiscount] = useState('20% OFF');
  const [tplPhone, setTplPhone] = useState('+91 98220-12345');
  const [tplTheme, setTplTheme] = useState('diwali_gold');

  // 📊 Sponsor Performance & Monetization Proof Report Modal State
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [performanceReport, setPerformanceReport] = useState(null);

  // Full-view image modal
  const [zoomImg, setZoomImg] = useState(null);

  // Live Invoice Mockup Preview Modal
  const [previewInvoiceAd, setPreviewInvoiceAd] = useState(null);
  const [previewFit, setPreviewFit] = useState('fill');
  const [previewPlacement, setPreviewPlacement] = useState('below_invoice');

  const handleOpenInvoicePreview = (ad, fitOverride, placementOverride) => {
    setPreviewInvoiceAd(ad);
    setPreviewFit(fitOverride || ad.image_fit || 'fill');
    setPreviewPlacement(placementOverride || ad.ad_placement || adPlacement || 'below_invoice');
  };

  const showToast = (msg, type = 'info') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Measure uploaded image dimensions & aspect ratio
  useEffect(() => {
    if (!formImageData) {
      setFormImgDims(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const ratio = (w / (h || 1)).toFixed(1);
      const isOptimal = (w >= 700 && ratio >= 2.2 && ratio <= 5.5);
      setFormImgDims({ width: w, height: h, ratio, isOptimal });
    };
    img.src = formImageData;
  }, [formImageData]);

  // Fetch Ads, Queue & Schedule for current simulated date
  const loadAds = useCallback(async (testDate = simulatedDate) => {
    setLoading(true);
    try {
      const data = await safeApiFetch(`/api/adsense/ads?date=${testDate}`);
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        setCurrentActiveAd(data.activeAd || null);
        if (data.rotationMode) setRotationMode(data.rotationMode);
        if (data.docSendCounter !== undefined) setDocSendCounter(data.docSendCounter);
        if (data.adMasterEnabled !== undefined) setAdMasterEnabled(data.adMasterEnabled);
        if (data.adWhatsappEnabled !== undefined) setAdWhatsappEnabled(data.adWhatsappEnabled);
        if (data.adPlacement) setAdPlacement(data.adPlacement);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
      }
    } catch (err) {
      console.warn('Failed to load ads from SQLite:', err);
    } finally {
      setLoading(false);
    }
  }, [simulatedDate]);

  useEffect(() => {
    loadAds(simulatedDate);
  }, [simulatedDate, loadAds]);

  // Update Ad Placement setting
  const _handleSetAdPlacement = async (placement) => {
    setAdPlacement(placement);
    try {
      const data = await safeApiFetch('/api/adsense/settings', {
        method: 'POST',
        body: JSON.stringify({ ad_placement: placement })
      });
      if (data && data.success) {
        showToast(`Ad Placement set to: ${placement === 'below_invoice' ? 'Below Invoice' : placement}`, 'success');
        loadAds(simulatedDate);
      }
    } catch (err) {
      console.warn('Failed to save ad placement:', err);
    }
  };

  // Toggle master sponsor ads
  const handleToggleMaster = async (enabled) => {
    setAdMasterEnabled(enabled);
    try {
      const data = await safeApiFetch('/api/adsense/settings', {
        method: 'POST',
        body: JSON.stringify({ master_enabled: enabled })
      });
      if (data && data.success) {
        if (data.adMasterEnabled !== undefined) setAdMasterEnabled(data.adMasterEnabled);
        if (data.adWhatsappEnabled !== undefined) setAdWhatsappEnabled(data.adWhatsappEnabled);
        showToast(`Invoice Sponsor Adverts ${enabled ? 'ENABLED' : 'PAUSED'} globally!`, enabled ? 'success' : 'info');
        loadAds(simulatedDate);
      }
    } catch (err) {
      console.warn('Failed to toggle master enabled:', err);
    }
  };

  // Toggle WhatsApp sponsor ads
  const handleToggleChannel = async (channelKey, enabled) => {
    if (channelKey === 'whatsapp_enabled') setAdWhatsappEnabled(enabled);

    try {
      const data = await safeApiFetch('/api/adsense/channels', {
        method: 'POST',
        body: JSON.stringify({
          whatsapp_enabled: enabled,
          master_enabled: adMasterEnabled
        })
      });
      if (data && data.success) {
        if (data.adWhatsappEnabled !== undefined) setAdWhatsappEnabled(data.adWhatsappEnabled);
        showToast(
          `WhatsApp Bill Images ${enabled ? 'ENABLED' : 'DISABLED'}!`,
          enabled ? 'success' : 'info'
        );
        loadAds(simulatedDate);
      }
    } catch (err) {
      console.warn('Failed to update channel setting:', err);
      showToast('Failed to update channel setting', 'error');
    }
  };

  // Switch Rotation Mode
  const handleSetRotationMode = async (mode) => {
    setRotationMode(mode);
    try {
      const data = await safeApiFetch('/api/adsense/settings', {
        method: 'POST',
        body: JSON.stringify({ rotation_mode: mode })
      });
      if (data && data.success) {
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.docSendCounter !== undefined) setDocSendCounter(data.docSendCounter);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        const modeLabel = mode === 'every_document' 
          ? 'Change on Every Document Sent' 
          : (mode === 'daily_queue' ? 'Daily Auto-Rotating Queue' : (mode === 'manual' ? 'Manual Fixed Ad' : 'Date Range Scheduler'));
        showToast(`Rotation Mode: ${modeLabel} activated!`, 'success');
      }
    } catch (err) {
      console.warn('Failed to update rotation mode:', err);
    }
  };

  // Advance Document Counter manually (Test Send / Skip)
  const handleAdvanceDocCounter = async () => {
    try {
      const data = await safeApiFetch('/api/adsense/queue/advance', { method: 'POST' });
      if (data && data.success) {
        setDocSendCounter(data.docSendCounter);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast(`Document banner advanced to #${data.docSendCounter + 1} (${data.activeAd?.name || 'Next Ad'})!`, 'success');
      }
    } catch {
      showToast('Failed to advance banner counter', 'error');
    }
  };

  // Reset Document Counter back to 0
  const handleResetDocCounter = async () => {
    if (!window.confirm('Reset document send counter back to 0? The next document sent will start from Ad #1.')) return;
    try {
      const data = await safeApiFetch('/api/adsense/queue/reset-counter', { method: 'POST' });
      if (data && data.success) {
        setDocSendCounter(0);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast('Document send counter reset to 0. (Ad #1 ready)', 'info');
      }
    } catch {
      showToast('Failed to reset counter', 'error');
    }
  };

  // Re-order Ad in Queue (Move Up / Move Down)
  const handleMoveQueue = async (index, direction) => {
    const newQueue = [...queueList];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= newQueue.length) return;

    const temp = newQueue[index];
    newQueue[index] = newQueue[targetIndex];
    newQueue[targetIndex] = temp;

    setQueueList(newQueue);

    try {
      const orderedIds = newQueue.map(a => a.id);
      const data = await safeApiFetch('/api/adsense/queue/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds })
      });
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast('Ad rotation queue sequence updated!', 'success');
      }
    } catch {
      showToast('Failed to update queue order', 'error');
    }
  };

  // Toggle Ad inclusion in daily queue
  const handleToggleInQueue = async (ad) => {
    const nextInQueue = ad.in_queue === 1 || ad.in_queue === undefined ? 0 : 1;
    try {
      const data = await safeApiFetch('/api/adsense/queue/toggle', {
        method: 'POST',
        body: JSON.stringify({ id: ad.id, in_queue: nextInQueue })
      });
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast(`Ad "${ad.name}" ${nextInQueue ? 'added to' : 'removed from'} queue`, 'info');
      }
    } catch (err) {
      console.warn('Failed to toggle in_queue:', err);
    }
  };

  // Toggle individual Ad enabled / disabled (is_active)
  const handleToggleActive = async (ad) => {
    const isCurrentlyActive = ad.is_active === 1 || ad.is_active === undefined;
    const nextActive = isCurrentlyActive ? 0 : 1;
    try {
      const data = await safeApiFetch('/api/adsense/ads/toggle-active', {
        method: 'POST',
        body: JSON.stringify({ id: ad.id, is_active: nextActive })
      });
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        if (data.activeAd !== undefined) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast(`Ad "${ad.name}" ${nextActive ? 'ENABLED' : 'PAUSED/DISABLED'}`, nextActive ? 'success' : 'info');
      }
    } catch (err) {
      console.warn('Failed to toggle is_active:', err);
    }
  };

  // Pin / Make Ad Active (Manual Mode)
  const handleMakeActive = async (ad) => {
    try {
      const data = await safeApiFetch('/api/adsense/active', {
        method: 'POST',
        body: JSON.stringify({ id: ad.id, is_active: 1 })
      });
      if (data && data.success) {
        setCurrentActiveAd(ad);
        showToast(`Ad "${ad.name}" pinned as active sponsor!`, 'success');
      }
    } catch (err) {
      console.warn('Failed to set active ad:', err);
    }
  };

  // Open Modal for New Ad
  const handleOpenNewModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    setEditingAdId(null);
    setFormName('');
    setFormStartDate(today);
    setFormEndDate(nextMonth);
    setFormImageData('');
    setFormImageFit('fill');
    setFormAdPlacement(adPlacement || 'below_invoice');
    setFormActionUrl('');
    setFormActionPhone('');
    setFormActionLabel('Special Sponsored Offer');
    setFormSponsorName('');
    setFormSponsorRate(1.5);
    setFormImgDims(null);
    setFormIsActive(true);
    setFormInQueue(true);
    setShowModal(true);
  };

  // Open Modal for Editing Ad
  const handleEditAd = (ad) => {
    setEditingAdId(ad.id);
    setFormName(ad.name || '');
    setFormStartDate(ad.start_date || '');
    setFormEndDate(ad.end_date || '');
    setFormImageData(ad.image_data || '');
    setFormImageFit(ad.image_fit || 'fill');
    setFormAdPlacement(ad.ad_placement || adPlacement || 'below_invoice');
    setFormActionUrl(ad.action_url || '');
    setFormActionPhone(ad.action_phone || '');
    setFormActionLabel(ad.action_label || 'Special Sponsored Offer');
    setFormSponsorName(ad.sponsor_name || '');
    setFormSponsorRate(ad.sponsor_rate_per_view || 1.5);
    setFormIsActive(ad.is_active === 1 || ad.is_active === true);
    setFormInQueue(ad.in_queue === 1 || ad.in_queue === undefined);
    setShowModal(true);
  };

  // 🎨 Generate Festive SVG Template and apply to form
  const handleGenerateTemplate = async () => {
    try {
      const options = {
        badge: tplBadge,
        title: tplTitle,
        subtitle: tplSubtitle,
        highlightNumber: tplDiscount,
        highlightLabel: 'SCHEME OFFER',
        footerText: `Helpline: ${tplPhone} | Authorized Agro Dealer`
      };

      let svgData = null;
      try {
        const data = await safeApiFetch('/api/adsense/generate-template', {
          method: 'POST',
          body: JSON.stringify({
            templateKey: tplTheme,
            options
          })
        });
        if (data && data.success && data.imageData) {
          svgData = data.imageData;
        }
      } catch (apiErr) {
        console.warn('[AdSenseStudio] API template generator notice, using instant client SVG generator:', apiErr.message);
      }

      // If backend API returned SVG or client generator fallback
      if (!svgData) {
        svgData = generateClientSvg(tplTheme, options);
      }

      if (svgData) {
        setFormImageData(svgData);
        if (!formName) setFormName(tplTitle);
        if (!formActionPhone) setFormActionPhone(tplPhone);
        if (!formActionLabel) setFormActionLabel(tplBadge);
        setShowTemplateModal(false);
        showToast('Festive/Scheme banner generated and loaded into form!', 'success');
      } else {
        showToast('Failed to generate template', 'error');
      }
    } catch (err) {
      showToast('Error generating banner: ' + err.message, 'error');
    }
  };

  // 📊 Open Sponsor Performance & Proof-of-Broadcast Report
  const handleOpenPerformanceReport = async () => {
    setReportLoading(true);
    setShowReportModal(true);
    try {
      const data = await safeApiFetch('/api/adsense/reports/sponsor-performance');
      if (data && data.success) {
        setPerformanceReport(data.report);
      }
    } catch (err) {
      showToast('Failed to load performance report: ' + err.message, 'error');
    } finally {
      setReportLoading(false);
    }
  };

  // Handle Image File Upload
  const handleImageFile = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Image file is larger than 5MB. Please choose an optimized banner.', 'warning');
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setFormImageData(ev.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Save Ad (Create or Update)
  const handleSaveAd = async (e) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('Please enter an Ad Campaign Name.', 'warning');
      return;
    }
    if (!formImageData) {
      showToast('Please upload or generate an image banner for the ad.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const host = window.location.hostname || 'localhost';
      const payload = {
        id: editingAdId || undefined,
        name: formName.trim(),
        start_date: formStartDate,
        end_date: formEndDate,
        image_data: formImageData,
        image_fit: formImageFit,
        ad_placement: formAdPlacement || 'below_invoice',
        action_url: formActionUrl.trim(),
        action_phone: formActionPhone.trim(),
        action_label: formActionLabel.trim(),
        sponsor_name: formSponsorName.trim(),
        sponsor_rate_per_view: parseFloat(formSponsorRate) || 0,
        is_active: formIsActive ? 1 : 0,
        in_queue: formInQueue ? 1 : 0
      };

      const data = await safeApiFetch('/api/adsense/ads', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        setShowModal(false);
        showToast(`Ad campaign "${formName}" saved successfully!`, 'success');
      } else {
        showToast(data?.error || 'Failed to save ad', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to save ad', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Delete Ad
  const handleDeleteAd = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete ad "${name}"?`)) return;
    try {
      const data = await safeApiFetch(`/api/adsense/ads/${id}`, { method: 'DELETE' });
      if (data && data.success) {
        setAdList(data.ads || []);
        setQueueList(data.queue || []);
        if (data.activeAd) setCurrentActiveAd(data.activeAd);
        if (data.upcomingSchedule) setUpcomingSchedule(data.upcomingSchedule);
        showToast('Ad campaign removed.', 'info');
      }
    } catch {
      showToast('Failed to delete ad', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>

      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 9999,
          background: toastMessage.type === 'error' ? 'var(--accent-danger)' : (toastMessage.type === 'success' ? 'var(--accent-success)' : 'var(--accent-primary)'),
          color: '#fff',
          padding: '0.75rem 1.25rem',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          fontWeight: 600,
          fontSize: '0.85rem'
        }}>
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Full Image Zoom Modal */}
      {zoomImg && (
        <div 
          onClick={() => setZoomImg(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0,0,0,0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem'
          }}
        >
          <div style={{ maxWidth: '90vw', maxHeight: '90vh', position: 'relative' }} onClick={e => e.stopPropagation()}>
            <button 
              onClick={() => setZoomImg(null)}
              style={{
                position: 'absolute',
                top: '-14px',
                right: '-14px',
                background: 'var(--accent-danger)',
                color: '#fff',
                border: 'none',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
            <img src={zoomImg} alt="Banner Preview" style={{ maxWidth: '100%', maxHeight: '85vh', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)' }} />
          </div>
        </div>
      )}

      {/* Interactive Sample Invoice Mockup Preview Modal */}
      {previewInvoiceAd && (
        <div 
          onClick={() => setPreviewInvoiceAd(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            backdropFilter: 'blur(4px)'
          }}
        >
          <div 
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '820px',
              maxHeight: '92vh',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-lg)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            {/* Modal Top Control Bar */}
            <div style={{
              background: '#0f172a',
              color: '#ffffff',
              padding: '0.85rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTopLeftRadius: 'var(--radius-lg)',
              borderTopRightRadius: 'var(--radius-lg)',
              flexWrap: 'wrap',
              gap: '0.6rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Eye size={18} color="#f59e0b" />
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                    Live Invoice Image Preview &bull; {previewInvoiceAd.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    📐 Recommended: 1200 × 300 to 1200 × 380 px (Big High-Impact Banner) &bull; Mode: {previewFit.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Live Fit & Placement Mode Switcher Inside Preview Modal */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700 }}>Placement:</span>
                  {[
                    { id: 'below_invoice', label: '📄 Ad Above Footer (Footer at Last)' },
                    { id: 'below_bill_items', label: '📋 Below Items' },
                    { id: 'above_invoice', label: '📌 Above Invoice' }
                  ].map(plc => (
                    <button
                      key={plc.id}
                      type="button"
                      onClick={() => setPreviewPlacement(plc.id)}
                      style={{
                        background: previewPlacement === plc.id ? '#10b981' : '#1e293b',
                        color: previewPlacement === plc.id ? '#ffffff' : '#94a3b8',
                        border: '1px solid #334155',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {plc.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700 }}>Fit:</span>
                  {FIT_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreviewFit(opt.id)}
                      style={{
                        background: previewFit === opt.id ? '#f59e0b' : '#1e293b',
                        color: previewFit === opt.id ? '#09090b' : '#e2e8f0',
                        border: '1px solid #334155',
                        borderRadius: '4px',
                        padding: '0.2rem 0.45rem',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {opt.label.split(' ')[0]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewInvoiceAd(null)}
                  style={{
                    background: 'rgba(239, 68, 68, 0.2)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: '#ef4444',
                    borderRadius: '4px',
                    padding: '0.2rem 0.6rem',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 700
                  }}
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* Realistic Invoice Preview Body */}
            <div style={{ padding: '1.25rem', background: '#ffffff', color: '#0f172a' }}>
              
              {/* THE ADVERTISEMENT BANNER STRIP (ABOVE INVOICE) */}
              {previewPlacement === 'above_invoice' && (
                <div style={{
                  marginBottom: '12px',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '2px solid #3b82f6',
                  boxShadow: '0 4px 14px rgba(59, 130, 246, 0.15)'
                }}>
                  <div style={{
                    background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                    padding: '4px 10px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    color: '#1e40af',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid #bfdbfe'
                  }}>
                    <span>📢 <strong>SPONSORED ADVERTISEMENT</strong> &bull; 📌 PLACED ABOVE INVOICE</span>
                    <span style={{ fontSize: '0.64rem', background: '#2563eb', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '3px', fontWeight: 800 }}>Fit: {previewFit.toUpperCase()}</span>
                  </div>
                  <div style={{ width: '100%', height: '220px', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    <img src={previewInvoiceAd.image_data} alt={previewInvoiceAd.name} style={{ width: '100%', height: '100%', ...getObjectFitStyle(previewFit) }} />
                  </div>
                </div>
              )}

              {/* Invoice Header */}
              <div style={{
                background: 'linear-gradient(135deg, #0f2744 0%, #1e3a8a 50%, #2563eb 100%)',
                color: '#ffffff',
                padding: '14px 20px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1rem'
              }}>
                <div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900 }}>🏢 {selectedCompany?.name || 'Retail Enterprise'}</div>
                  <div style={{ fontSize: '0.74rem', color: '#bfdbfe', marginTop: '2px' }}>
                    {selectedCompany?.address || 'Main Market Road'} {selectedCompany?.phone ? `| Ph: ${selectedCompany.phone}` : ''} {selectedCompany?.gstin ? `| GSTIN: ${selectedCompany.gstin}` : ''}
                  </div>
                </div>
                <div style={{
                  background: 'rgba(255, 255, 255, 0.18)',
                  padding: '4px 12px',
                  borderRadius: '16px',
                  fontSize: '0.74rem',
                  fontWeight: 800
                }}>
                  ✓ Tax Invoice
                </div>
              </div>

              {/* Invoice Meta Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: '#f8fafc', borderRadius: '6px', fontSize: '0.76rem', marginBottom: '0.75rem', border: '1px solid #e2e8f0' }}>
                <div><strong>Bill No:</strong> BS-2026-9041</div>
                <div><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</div>
                <div><strong>Party:</strong> Sample Customer</div>
              </div>

              {/* Sample Items Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', marginBottom: '0.75rem' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                    <th style={{ padding: '6px 8px' }}>#</th>
                    <th style={{ padding: '6px 8px' }}>Item Description</th>
                    <th style={{ padding: '6px 8px' }}>Batch</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qty</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Rate</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>1</td>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>DAP 18:46:00 (IFFCO 50kg)</td>
                    <td style={{ padding: '6px 8px', color: '#64748b' }}>BT-902</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>2 Bags</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹1,350.00</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹2,700.00</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>2</td>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>Neem Coated Urea (45kg)</td>
                    <td style={{ padding: '6px 8px', color: '#64748b' }}>UR-441</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>1 Bag</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹266.50</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹266.50</td>
                  </tr>
                  <tr style={{ borderBottom: '2px solid #cbd5e1' }}>
                    <td style={{ padding: '6px 8px' }}>3</td>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>Chelated Micronutrient (Zinc 1L)</td>
                    <td style={{ padding: '6px 8px', color: '#64748b' }}>ZN-108</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>1 Can</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹483.50</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹483.50</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr style={{ fontWeight: 800, fontSize: '0.84rem' }}>
                    <td colSpan={4} style={{ padding: '8px', textAlign: 'right' }}>Grand Total (₹):</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: '#1e3a8a' }}>₹3,450.00</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      <span style={{
                        background: '#ecfdf5',
                        border: '1.5px solid #059669',
                        color: '#065f46',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontWeight: 900,
                        fontSize: '0.68rem',
                        display: 'inline-block'
                      }}>
                        ✓ PAID IN FULL
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* 3. ADSENSE IMAGE (PLACED DIRECTLY BELOW INVOICE, BEFORE FOOTER) */}
              {(previewPlacement === 'below_invoice' || !['above_invoice', 'below_bill_items'].includes(previewPlacement)) && (
                <div style={{
                  marginTop: '10px',
                  marginBottom: '10px',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '2px solid #10b981',
                  boxShadow: '0 4px 16px rgba(16, 185, 129, 0.15)'
                }}>
                  <div style={{
                    background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                    padding: '4px 10px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    color: '#065f46',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1.5px solid #a7f3d0'
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      📢 <strong>SPONSORED ADVERTISEMENT</strong> &bull; 📍 <strong>PLACED ABOVE FOOTER (FOOTER AT LAST)</strong>
                    </span>
                    <span style={{ fontSize: '0.64rem', background: '#059669', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '3px', fontWeight: 800 }}>
                      Fit: {previewFit.toUpperCase()}
                    </span>
                  </div>
                  <div style={{
                    width: '100%',
                    height: '240px',
                    background: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden'
                  }}>
                    <img
                      src={previewInvoiceAd.image_data}
                      alt={previewInvoiceAd.name}
                      style={{ width: '100%', height: '100%', ...getObjectFitStyle(previewFit) }}
                    />
                  </div>
                </div>
              )}

              {/* 4. FOOTER (GREETING, TERMS & UPI QR) */}
              <div style={{
                background: '#f8fafc',
                borderTop: '2px dashed #cbd5e1',
                padding: '10px 14px',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.78rem' }}>🙏 Thank you for visiting our store! Please visit again!</div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '2px' }}>
                    Note: Goods once sold can be exchanged within 7 days in good condition.
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#2563eb', fontWeight: 700, marginTop: '2px' }}>
                    #Quality Products & Trusted Service
                  </div>
                </div>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#ffffff',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ fontSize: '0.68rem', textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, color: '#1e3a8a' }}>📲 UPI QR</div>
                    <div style={{ color: '#10b981', fontWeight: 700, fontSize: '0.62rem' }}>Scan &amp; Pay via UPI</div>
                  </div>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    background: '#f1f5f9',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    color: '#64748b',
                    border: '1px solid #cbd5e1'
                  }}>
                    QR
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. Header Card with Master Toggle & Create Button */}
      <div className="content-card">
        <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '1rem', padding: '1.25rem 1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-warning)',
              flexShrink: 0
            }}>
              <Megaphone size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                  AdSense &amp; Daily Sponsor Queue Studio
                </h2>
                <span style={{
                  fontSize: '0.7rem',
                  padding: '0.15rem 0.5rem',
                  borderRadius: '12px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: 'var(--accent-success)',
                  fontWeight: 700,
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}>
                  <RefreshCw size={10} className="spin" /> AUTO-ROTATION ENGINE
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0 0' }}>
                Daily automatic ad changes &bull; Priority Queue arranger (Move Up / Down) &bull; 7-day schedule forecast &bull; High-res invoice banners
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: 700,
              background: 'var(--bg-tertiary)',
              padding: '0.45rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              border: 'var(--border-subtle)'
            }}>
              <input 
                type="checkbox" 
                checked={adMasterEnabled} 
                onChange={(e) => handleToggleMaster(e.target.checked)} 
                style={{ cursor: 'pointer' }}
              />
              <span style={{ color: adMasterEnabled ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                Sponsor Ads: {adMasterEnabled ? 'ENABLED' : 'PAUSED'}
              </span>
            </label>

            <button 
              type="button" 
              className="btn btn-secondary"
              onClick={() => setShowTemplateModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-primary)', borderColor: 'var(--accent-primary)40' }}
            >
              <Sparkles size={14} color="#f59e0b" />
              <span>1-Click Festive Generator</span>
            </button>

            <button 
              type="button" 
              className="btn btn-secondary"
              onClick={handleOpenPerformanceReport}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 700 }}
            >
              <BarChart3 size={14} color="#10b981" />
              <span>Sponsor Monetization Report</span>
            </button>

            <button 
              type="button" 
              className="btn btn-primary"
              onClick={handleOpenNewModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700 }}
            >
              <Plus size={15} />
              <span>Upload New Ad Banner</span>
            </button>
          </div>
        </div>

        {/* 🎛️ CHANNEL-SPECIFIC SPONSOR AD VISIBILITY CONTROLS (PDF, PASSBOOK, WHATSAPP) 🎛️ */}
        <div style={{
          background: 'var(--bg-tertiary)',
          borderTop: 'var(--border-subtle)',
          padding: '0.85rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1rem' }}>🎯</span>
              <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Target Channels &amp; Document Visibility
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                (Enable or disable sponsor ads for WhatsApp bill dispatches)
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              {!adMasterEnabled && (
                <span style={{
                  fontSize: '0.72rem',
                  color: 'var(--accent-warning)',
                  background: 'rgba(245, 158, 11, 0.12)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '6px',
                  fontWeight: 700,
                  border: '1px solid rgba(245, 158, 11, 0.3)'
                }}>
                  ⚠️ Master Switch is PAUSED — Ads suppressed
                </span>
              )}
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '0.75rem'
          }}>
            {/* WhatsApp Bill Images */}
            <div style={{
              background: 'var(--bg-primary)',
              borderRadius: 'var(--radius-md)',
              border: adWhatsappEnabled && adMasterEnabled ? '1.5px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--border-subtle)',
              padding: '0.7rem 0.95rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              transition: 'all var(--transition-fast)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: adWhatsappEnabled && adMasterEnabled ? 'rgba(245, 158, 11, 0.15)' : 'rgba(148, 163, 184, 0.12)',
                  color: adWhatsappEnabled && adMasterEnabled ? '#f59e0b' : '#94a3b8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '1rem',
                  flexShrink: 0
                }}>
                  💬
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span>WhatsApp Bill Images</span>
                    <span style={{
                      fontSize: '0.65rem',
                      padding: '0.1rem 0.4rem',
                      borderRadius: '4px',
                      fontWeight: 800,
                      background: (adWhatsappEnabled && adMasterEnabled) ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                      color: (adWhatsappEnabled && adMasterEnabled) ? 'var(--accent-success)' : 'var(--accent-danger)',
                      border: (adWhatsappEnabled && adMasterEnabled) ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)'
                    }}>
                      {(adWhatsappEnabled && adMasterEnabled) ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                    WhatsApp dispatch images with banner above footer
                  </div>
                </div>
              </div>
              <label style={{
                position: 'relative',
                display: 'inline-block',
                width: '44px',
                height: '24px',
                flexShrink: 0,
                cursor: 'pointer'
              }}>
                <input
                  type="checkbox"
                  checked={adWhatsappEnabled}
                  onChange={(e) => handleToggleChannel('whatsapp_enabled', e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span style={{
                  position: 'absolute',
                  cursor: 'pointer',
                  top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: adWhatsappEnabled ? '#f59e0b' : 'var(--border-subtle)',
                  borderRadius: '24px',
                  transition: '0.2s',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  <span style={{
                    position: 'absolute',
                    content: '""',
                    height: '18px',
                    width: '18px',
                    left: adWhatsappEnabled ? '22px' : '3px',
                    bottom: '3px',
                    backgroundColor: 'white',
                    borderRadius: '50%',
                    transition: '0.2s',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                  }} />
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* 📊 REAL-TIME MONETIZATION & BROADCAST ANALYTICS CARDS 📊 */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.85rem',
          padding: '0.85rem 1.5rem',
          background: 'var(--bg-secondary)',
          borderTop: 'var(--border-subtle)'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
              🏢
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Active Campaigns</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-primary)' }}>
                {adList.filter(a => a.is_active).length}
              </div>
            </div>
          </div>

          <div style={{
            background: 'var(--bg-primary)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
              📢
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Total WhatsApp Broadcasts</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#f59e0b' }}>
                {adList.reduce((acc, a) => acc + (a.impressions_count || 0), 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: '#10b981', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 }}>
              ₹
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: '#047857', fontWeight: 700, textTransform: 'uppercase' }}>Est. Ad Monetization</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#059669' }}>
                ₹{adList.reduce((acc, a) => acc + ((Number(a.sponsor_rate_per_view) || 0) * (a.impressions_count || 0)), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>
        </div>

        {/* Recommended Dimensions, Placement & Aspect Ratio Guide Callout */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(16, 185, 129, 0.08) 100%)',
          borderTop: 'var(--border-subtle)',
          padding: '0.85rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            <span style={{ fontSize: '1.15rem', lineHeight: 1 }}>📍</span>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <span>Ad Placement Zone:</span>
                <span style={{ fontSize: '0.72rem', color: '#10b981', background: 'rgba(16, 185, 129, 0.15)', padding: '0.12rem 0.55rem', borderRadius: '4px', border: '1px solid rgba(16, 185, 129, 0.35)', fontWeight: 800 }}>
                  📄 AD ABOVE FOOTER &bull; FOOTER AT LAST
                </span>
                <span style={{ fontSize: '0.72rem', color: '#f59e0b', background: 'rgba(245, 158, 11, 0.15)', padding: '0.12rem 0.55rem', borderRadius: '4px', border: '1px solid rgba(245, 158, 11, 0.3)', fontWeight: 800 }}>
                  📐 1200 × 320 px (Big Banner)
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.25rem', lineHeight: 1.45 }}>
                &bull; <strong>Layout Hierarchy:</strong> Header Space &rarr; Invoice Body &rarr; <strong>Big AdSense Ad (Below Invoice to Above Footer)</strong> &rarr; <strong>Footer (At Last)</strong> &bull; <strong>Recommended Dimensions:</strong> 1200 × 300 to 1200 × 380 px &bull; <strong>Max Size:</strong> 5MB
              </div>
            </div>
          </div>
          {currentActiveAd && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenInvoicePreview(currentActiveAd, currentActiveAd.image_fit, 'below_invoice')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700 }}
            >
              <Eye size={13} color="var(--accent-warning)" />
              <span>Preview Ad Above Footer</span>
            </button>
          )}
        </div>

        {/* 2. ROTATION MODE SWITCHER BAR */}
        <div style={{
          background: 'var(--bg-secondary)',
          padding: '0.85rem 1.5rem',
          borderTop: 'var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-warning)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Sliders size={14} /> Rotation Mode:
            </span>

            <div style={{ display: 'inline-flex', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)', flexWrap: 'wrap', gap: '2px' }}>
              {[
                { id: 'every_document', label: '📄 Change on Every Document Sent', desc: 'Rotates banner automatically on every single bill, receipt, or document sent (Sequential Round-Robin)' },
                { id: 'daily_queue', label: 'Daily Auto-Rotating Queue', desc: 'Cycles sequentially every day at midnight' },
                { id: 'manual', label: 'Manual Fixed Ad', desc: 'Statically shows single selected ad' },
                { id: 'date_schedule', label: 'Date Range Scheduler', desc: 'Strict start/end calendar dates' }
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSetRotationMode(m.id)}
                  title={m.desc}
                  style={{
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.78rem',
                    fontWeight: rotationMode === m.id ? 800 : 500,
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    background: rotationMode === m.id ? 'var(--accent-warning)' : 'transparent',
                    color: rotationMode === m.id ? '#09090b' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            {rotationMode === 'every_document' && (
              <span style={{ color: 'var(--accent-success)', fontWeight: 700 }}>
                &bull; 🔄 Rotating banner automatically on every document sent across {queueList.length} queued sponsor ads.
              </span>
            )}
            {rotationMode === 'daily_queue' && (
              <span style={{ color: 'var(--accent-success)', fontWeight: 600 }}>
                &bull; Auto-changing daily across {queueList.length} queued sponsor ads.
              </span>
            )}
            {rotationMode === 'manual' && (
              <span style={{ color: 'var(--accent-warning)', fontWeight: 600 }}>
                &bull; Fixed sponsor ad is pinned.
              </span>
            )}
            {rotationMode === 'date_schedule' && (
              <span style={{ color: 'var(--accent-info)', fontWeight: 600 }}>
                &bull; Using active start &amp; end date boundaries.
              </span>
            )}
          </div>
        </div>

        {/* 2b. PER-DOCUMENT REALTIME COUNTER & TEST ADVANCE BAR */}
        {rotationMode === 'every_document' && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(59, 130, 246, 0.1) 100%)',
            borderTop: '1px solid rgba(16, 185, 129, 0.3)',
            padding: '0.85rem 1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.85rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1.5px solid #10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#10b981',
                fontWeight: 900,
                fontSize: '1rem',
                flexShrink: 0
              }}>
                📄
              </div>
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <span>Per-Document Banner Rotation:</span>
                  <span style={{ background: '#10b981', color: '#fff', padding: '0.12rem 0.55rem', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 900 }}>
                    ACTIVE (ROTATES ON EVERY SEND)
                  </span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Total Sent: <strong style={{ color: '#10b981' }}>#{docSendCounter} bills/receipts</strong>
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                  Upcoming Document (Bill/Receipt #{docSendCounter + 1}) will send banner: <strong style={{ color: 'var(--accent-warning)' }}>{currentActiveAd ? currentActiveAd.name : 'Next in Queue'}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAdvanceDocCounter}
                title="Advance to next queued banner (Simulates sending one document)"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700 }}
              >
                <Zap size={13} color="var(--accent-warning)" />
                <span>Next Banner (Test Send)</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleResetDocCounter}
                title="Reset counter back to 0 (Restart from first ad in queue)"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}
              >
                <RefreshCw size={12} />
                <span>Reset to #1</span>
              </button>
            </div>
          </div>
        )}

        {/* 3. 7-DAY OR NEXT-7-DOCUMENTS AD FORECAST TIMELINE */}
        {upcomingSchedule.length > 0 && (
          <div style={{ padding: '1rem 1.5rem', background: 'var(--bg-tertiary)', borderTop: 'var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Calendar size={14} color="var(--accent-info)" />
                {rotationMode === 'every_document' 
                  ? 'Next 7 Documents Sent Banner Rotation Sequence'
                  : '7-Day Daily Ad Rotation Forecast'}
              </span>
              <span style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)' }}>
                {rotationMode === 'every_document'
                  ? 'Showing the banner sequence for upcoming bills/vouchers sent'
                  : 'Click any day to simulate invoice appearance'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
              {upcomingSchedule.map((item) => {
                const isSelected = simulatedDate === item.date;
                return (
                  <div
                    key={item.date}
                    onClick={() => setSimulatedDate(item.date)}
                    style={{
                      background: isSelected ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-secondary)',
                      border: isSelected ? '1px solid var(--accent-warning)' : (item.isToday ? '1px solid rgba(16, 185, 129, 0.4)' : 'var(--border-subtle)'),
                      borderRadius: 'var(--radius-md)',
                      padding: '0.65rem 0.5rem',
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: item.isToday ? 'var(--accent-success)' : 'var(--text-primary)' }}>
                      {rotationMode === 'every_document'
                        ? (item.isToday ? '★ NEXT SEND' : item.date)
                        : (item.isToday ? '★ TODAY' : `${item.dayName}, ${item.date.slice(5)}`)}
                    </div>
                    {item.ad ? (
                      <div style={{ marginTop: '0.35rem' }}>
                        <div style={{ width: '100%', height: '34px', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                          <img 
                            src={item.ad.image_data} 
                            alt={item.ad.name} 
                            style={{ width: '100%', height: '100%', ...getObjectFitStyle(item.ad.image_fit) }}
                          />
                        </div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', marginTop: '0.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.ad.name}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.5rem' }}>No Ad</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. CURRENT ACTIVE AD BANNER PREVIEW */}
        <div style={{ padding: '1rem 1.5rem', borderTop: 'var(--border-subtle)', background: 'var(--bg-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Eye size={15} color="var(--accent-warning)" />
              {rotationMode === 'every_document'
                ? `Active Ad Banner for Next Document Sent (Doc #${docSendCounter + 1}):`
                : `Active Ad Banner for Invoice Bottom Strip (${simulatedDate}):`}
            </span>
            {currentActiveAd && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-warning)' }}>
                  {currentActiveAd.name}
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', background: 'var(--bg-tertiary)', padding: '0.12rem 0.45rem', borderRadius: 'var(--radius-sm)' }}>
                  Fit: {currentActiveAd.image_fit || 'fill'}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleOpenInvoicePreview(currentActiveAd)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', padding: '0.22rem 0.55rem', fontWeight: 700 }}
                  title="Preview this banner on sample invoice"
                >
                  <Eye size={12} color="var(--accent-warning)" /> Preview on Invoice
                </button>
              </div>
            )}
          </div>

          {currentActiveAd && currentActiveAd.image_data ? (
            <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
              <div style={{ width: '100%', height: '160px', background: '#09090b', borderRadius: 'var(--radius-sm)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img 
                  src={currentActiveAd.image_data} 
                  alt={currentActiveAd.name} 
                  onClick={() => setZoomImg(currentActiveAd.image_data)}
                  style={{ width: '100%', height: '100%', ...getObjectFitStyle(currentActiveAd.image_fit || 'fill'), cursor: 'pointer' }}
                  title="Click to view full image"
                />
              </div>
            </div>
          ) : (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
              <Megaphone size={24} style={{ marginBottom: '0.4rem', opacity: 0.5 }} />
              <div style={{ fontSize: '0.82rem' }}>No active ad banner found for this date.</div>
            </div>
          )}
        </div>
      </div>

      {/* 5. DAILY AD ROTATION QUEUE ARRANGER */}
      <div className="content-card">
        <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem', padding: '1rem 1.5rem' }}>
          <div>
            <span className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <Layers size={18} color="var(--accent-warning)" />
              <span>Ad Rotation Queue Arranger ({queueList.length} in Active Queue)</span>
            </span>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
              Arrange the order in which sponsor ads rotate daily. Use <strong>Move Up</strong> and <strong>Move Down</strong> to set queue priority.
            </div>
          </div>

          <button 
            type="button" 
            className="btn btn-secondary btn-sm"
            onClick={() => loadAds(simulatedDate)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh Queue
          </button>
        </div>

        <div className="content-card-body" style={{ padding: '1.25rem 1.5rem' }}>
          {adList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
              <ImageIcon size={36} color="var(--text-tertiary)" style={{ marginBottom: '0.65rem' }} />
              <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>No offers added yet.</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>Click "Upload New Ad Banner" above to create your first sponsor ad.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {adList.map((ad, idx) => {
                const queueIdx = queueList.findIndex(q => q.id === ad.id);
                const isInQueue = ad.in_queue === 1 || ad.in_queue === undefined;
                const isTodayActive = currentActiveAd && currentActiveAd.id === ad.id;

                return (
                  <div
                    key={ad.id}
                    style={{
                      background: isTodayActive ? 'rgba(16, 185, 129, 0.06)' : 'var(--bg-primary)',
                      border: isTodayActive ? '1px solid rgba(16, 185, 129, 0.4)' : (ad.is_active === 0 ? '1px dashed rgba(239, 68, 68, 0.3)' : 'var(--border-subtle)'),
                      borderRadius: 'var(--radius-md)',
                      padding: '0.85rem 1.15rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.85rem',
                      opacity: ad.is_active === 0 ? 0.72 : 1,
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    {/* Left: Queue Number & Thumbnail */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: '260px' }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: 'var(--radius-sm)',
                        background: isInQueue ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
                        color: isInQueue ? 'var(--accent-warning)' : 'var(--text-tertiary)',
                        border: `1px solid ${isInQueue ? 'rgba(245, 158, 11, 0.3)' : 'transparent'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.82rem',
                        fontWeight: 900,
                        flexShrink: 0
                      }}>
                        {isInQueue ? `#${queueIdx >= 0 ? queueIdx + 1 : idx + 1}` : '—'}
                      </div>

                      <div 
                        style={{ width: '85px', height: '44px', background: '#09090b', borderRadius: 'var(--radius-sm)', overflow: 'hidden', flexShrink: 0, border: 'var(--border-subtle)', cursor: 'pointer' }}
                        onClick={() => ad.image_data && setZoomImg(ad.image_data)}
                      >
                        {ad.image_data ? (
                          <img 
                            src={ad.image_data} 
                            alt={ad.name}
                            style={{ width: '100%', height: '100%', ...getObjectFitStyle(ad.image_fit || 'fill') }}
                          />
                        ) : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.65rem' }}>No Img</div>
                        )}
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{ad.name}</span>
                          {ad.is_active === 0 ? (
                            <span style={{
                              fontSize: '0.66rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'rgba(239, 68, 68, 0.15)',
                              color: '#ef4444',
                              fontWeight: 800,
                              border: '1px solid rgba(239, 68, 68, 0.3)'
                            }}>
                              PAUSED
                            </span>
                          ) : (
                            <span style={{
                              fontSize: '0.66rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'rgba(16, 185, 129, 0.12)',
                              color: '#10b981',
                              fontWeight: 800,
                              border: '1px solid rgba(16, 185, 129, 0.25)'
                            }}>
                              ACTIVE
                            </span>
                          )}
                          {isTodayActive && ad.is_active !== 0 && (
                            <span style={{
                              fontSize: '0.68rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'rgba(16, 185, 129, 0.15)',
                              color: 'var(--accent-success)',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}>
                              <Zap size={10} /> {rotationMode === 'every_document' ? 'NEXT TO SEND' : 'ACTIVE TODAY'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ textTransform: 'uppercase', color: 'var(--accent-warning)', fontWeight: 600 }}>Fit: {ad.image_fit || 'fill'}</span>
                          <span>&bull;</span>
                          <span>Dates: {ad.start_date || 'Any'} &rarr; {ad.end_date || 'Ongoing'}</span>
                          <span>&bull;</span>
                          <span style={{ color: '#10b981', fontWeight: 700, background: 'rgba(16, 185, 129, 0.1)', padding: '0.05rem 0.35rem', borderRadius: '4px' }}>
                            👁️ {(ad.impressions_count || 0).toLocaleString('en-IN')} WhatsApp Dispatches
                          </span>
                          {ad.sponsor_name && (
                            <span style={{ color: '#0284c7', fontWeight: 600 }}>
                              &bull; 🏢 {ad.sponsor_name}
                            </span>
                          )}
                          {ad.action_phone && (
                            <span style={{ color: '#475569', fontWeight: 600 }}>
                              &bull; 📞 {ad.action_phone}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions (Move Up, Move Down, Toggle Queue, Edit, Delete) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {isInQueue && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={queueIdx <= 0}
                            onClick={() => handleMoveQueue(queueIdx, -1)}
                            title="Move Up in Queue Priority"
                            style={{ padding: '0.3rem 0.55rem' }}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={queueIdx >= queueList.length - 1 || queueIdx < 0}
                            onClick={() => handleMoveQueue(queueIdx, 1)}
                            title="Move Down in Queue Priority"
                            style={{ padding: '0.3rem 0.55rem' }}
                          >
                            <ArrowDown size={13} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleActive(ad)}
                        className="btn btn-sm"
                        style={{
                          fontSize: '0.74rem',
                          padding: '0.3rem 0.65rem',
                          fontWeight: 700,
                          background: ad.is_active === 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.1)',
                          color: ad.is_active === 0 ? '#10b981' : '#ef4444',
                          border: `1px solid ${ad.is_active === 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.25)'}`
                        }}
                        title={ad.is_active === 0 ? 'Enable this Ad Campaign' : 'Disable / Pause this Ad Campaign'}
                      >
                        {ad.is_active === 0 ? '▶ Enable Ad' : '⏸ Pause Ad'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleInQueue(ad)}
                        className={`btn btn-sm ${isInQueue ? 'btn-secondary' : 'btn-ghost'}`}
                        style={{
                          fontSize: '0.74rem',
                          color: isInQueue ? 'var(--accent-warning)' : 'var(--text-tertiary)',
                          padding: '0.3rem 0.65rem'
                        }}
                      >
                        {isInQueue ? 'In Queue ✓' : '+ Add to Queue'}
                      </button>

                      {rotationMode === 'manual' && !isTodayActive && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleMakeActive(ad)}
                          style={{ fontSize: '0.74rem', padding: '0.3rem 0.65rem' }}
                        >
                          Pin Active
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleOpenInvoicePreview(ad)}
                        title="Preview this Ad on Sample Invoice"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', padding: '0.3rem 0.6rem', fontWeight: 600 }}
                      >
                        <Eye size={12} color="var(--accent-warning)" /> Preview
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleEditAd(ad)}
                        title="Edit Ad Campaign"
                        style={{ padding: '0.3rem 0.55rem' }}
                      >
                        <Edit size={13} />
                      </button>

                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteAd(ad.id, ad.name)}
                        title="Delete Ad"
                        style={{ padding: '0.3rem 0.55rem' }}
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

      {/* MODAL: CREATE / EDIT AD CAMPAIGN */}
      {showModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem'
        }}>
          <div className="content-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="content-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Megaphone size={18} color="var(--accent-warning)" />
                <h3 className="content-card-title" style={{ margin: 0, fontSize: '0.96rem' }}>
                  {editingAdId ? 'Edit Sponsor Ad Campaign' : 'Create New Sponsor Ad Campaign'}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAd} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                  Ad Campaign Name *
                </label>
                <input 
                  type="text" 
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="e.g. Mahashivratri Special Fertilizer Discount"
                  required
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-primary)',
                    border: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>

              {/* Banner Image Upload & Aspect Ratio Analyzer */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                  Banner Graphic Image * (Recommended: ~1200 × 300 to 1200 × 380 px, Big High-Impact Banner)
                </label>

                <div style={{
                  border: '1.5px dashed var(--glass-border-strong)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.25rem',
                  textAlign: 'center',
                  background: 'var(--bg-primary)'
                }}>
                  {formImageData ? (
                    <div>
                      <div style={{ width: '100%', height: '150px', background: '#09090b', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '0.75rem' }}>
                        <img 
                          src={formImageData} 
                          alt="Preview" 
                          style={{ width: '100%', height: '100%', ...getObjectFitStyle(formImageFit) }} 
                        />
                      </div>
                      {formImgDims && (
                        <div style={{ fontSize: '0.72rem', color: formImgDims.isOptimal ? 'var(--accent-success)' : 'var(--accent-warning)', fontWeight: 600, marginBottom: '0.5rem' }}>
                          {formImgDims.width} × {formImgDims.height} px &bull; Aspect Ratio: {formImgDims.ratio}:1 {formImgDims.isOptimal ? '✓ Optimal Wide Banner' : '⚠️ Non-standard ratio'}
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                          <span>Change Image</span>
                          <input type="file" accept="image/*" onChange={handleImageFile} style={{ display: 'none' }} />
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenInvoicePreview({ name: formName || 'Campaign Preview', image_data: formImageData, image_fit: formImageFit }, formImageFit)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}
                        >
                          <Eye size={13} color="var(--accent-warning)" /> Test on Invoice
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
                      <UploadCloud size={28} color="var(--accent-primary)" />
                      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Click to upload banner image (JPG, PNG, WEBP, SVG)
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Wide landscape image works best at the bottom of Busy invoices
                      </span>
                      <input type="file" accept="image/*" onChange={handleImageFile} style={{ display: 'none' }} />
                    </label>
                  )}
                </div>
              </div>

              {/* Fit Option Selector */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                  Image Fit Mode
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem' }}>
                  {FIT_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormImageFit(opt.id)}
                      style={{
                        padding: '0.5rem',
                        borderRadius: 'var(--radius-sm)',
                        border: formImageFit === opt.id ? '1.5px solid var(--accent-primary)' : 'var(--border-subtle)',
                        background: formImageFit === opt.id ? 'var(--glass-bg-active)' : 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all var(--transition-fast)'
                      }}
                    >
                      <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{opt.label}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.15rem', lineHeight: 1.3 }}>{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Ad Placement Zone Selector */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                  Ad Placement Zone
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.5rem' }}>
                  {[
                    { id: 'below_invoice', label: '📄 Above Footer (Footer at Last)', desc: 'Standard layout: Header ➔ Invoice ➔ AdSense Ad ➔ Footer at last' },
                    { id: 'below_bill_items', label: '📋 Below Bill Items', desc: 'Between itemized bill table and footer section' },
                    { id: 'above_invoice', label: '📌 Above Invoice', desc: 'Top banner strip above invoice header' }
                  ].map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormAdPlacement(p.id)}
                      style={{
                        padding: '0.5rem',
                        borderRadius: 'var(--radius-sm)',
                        border: formAdPlacement === p.id ? '1.5px solid var(--accent-success)' : 'var(--border-subtle)',
                        background: formAdPlacement === p.id ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all var(--transition-fast)'
                      }}
                    >
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: formAdPlacement === p.id ? 'var(--accent-success)' : 'var(--text-primary)' }}>
                        {p.label}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.15rem', lineHeight: 1.3 }}>
                        {p.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Pickers */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                    Start Date (Optional)
                  </label>
                  <input 
                    type="date"
                    value={formStartDate}
                    onChange={e => setFormStartDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.65rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-primary)',
                      border: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                    End Date (Optional)
                  </label>
                  <input 
                    type="date"
                    value={formEndDate}
                    onChange={e => setFormEndDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.65rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-primary)',
                      border: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem'
                    }}
                  />
                </div>
              </div>

              {/* 🏢 SPONSOR PROFILE & MONETIZATION FIELDS 🏢 */}
              <div style={{
                background: 'rgba(59, 130, 246, 0.04)',
                border: '1px solid rgba(59, 130, 246, 0.2)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem',
                marginTop: '0.35rem'
              }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent-primary)', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Award size={14} /> Sponsor Profile &amp; Action Link Details (Optional)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Sponsor / Brand Name
                    </label>
                    <input 
                      type="text"
                      value={formSponsorName}
                      onChange={e => setFormSponsorName(e.target.value)}
                      placeholder="e.g. Swaraj Tractors, Bayer CropScience"
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Action Phone (Click to Call)
                    </label>
                    <input 
                      type="text"
                      value={formActionPhone}
                      onChange={e => setFormActionPhone(e.target.value)}
                      placeholder="e.g. +91 98220-12345 or 1800-425-6576"
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Action URL / Landing Page
                    </label>
                    <input 
                      type="url"
                      value={formActionUrl}
                      onChange={e => setFormActionUrl(e.target.value)}
                      placeholder="https://example.com/scheme"
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Banner Header Badge
                    </label>
                    <input 
                      type="text"
                      value={formActionLabel}
                      onChange={e => setFormActionLabel(e.target.value)}
                      placeholder="e.g. 0% Interest EMI Scheme"
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Rate per Broadcast (₹ / impression)
                    </label>
                    <input 
                      type="number"
                      step="0.1"
                      value={formSponsorRate}
                      onChange={e => setFormSponsorRate(e.target.value)}
                      placeholder="1.50"
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Checkboxes */}
              <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.25rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                  <input 
                    type="checkbox"
                    checked={formIsActive}
                    onChange={e => setFormIsActive(e.target.checked)}
                  />
                  <span>Active Campaign</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                  <input 
                    type="checkbox"
                    checked={formInQueue}
                    onChange={e => setFormInQueue(e.target.checked)}
                  />
                  <span>Include in Daily Queue</span>
                </label>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.75rem', borderTop: 'var(--border-subtle)', paddingTop: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary btn-sm"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : (editingAdId ? 'Update Ad Campaign' : 'Create Ad Campaign')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🎨 MODAL: 1-CLICK FESTIVE & SCHEME SVG BANNER GENERATOR 🎨 */}
      {showTemplateModal && (
        <div 
          onClick={() => setShowTemplateModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            backdropFilter: 'blur(4px)'
          }}
        >
          <div 
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '640px',
              maxHeight: '92vh',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-lg)',
              border: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-lg)',
              overflowY: 'auto',
              padding: '1.5rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Sparkles size={20} color="#f59e0b" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                  1-Click Festive &amp; Scheme Banner Generator
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowTemplateModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  Select Scheme / Color Theme Preset:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.45rem' }}>
                  {[
                    { id: 'diwali_gold', label: 'Diwali Dhamaka', color: '#f59e0b' },
                    { id: 'kharif_green', label: 'Kharif Sowing', color: '#10b981' },
                    { id: 'tractor_crimson', label: 'Tractor 0% EMI', color: '#ef4444' },
                    { id: 'solar_cyan', label: 'Solar 90% Subsidy', color: '#06b6d4' },
                    { id: 'drone_blue', label: 'Kisan Drone Grant', color: '#3b82f6' }
                  ].map(thm => (
                    <button
                      key={thm.id}
                      type="button"
                      onClick={() => setTplTheme(thm.id)}
                      style={{
                        padding: '0.45rem',
                        borderRadius: 'var(--radius-sm)',
                        border: tplTheme === thm.id ? `2px solid ${thm.color}` : 'var(--border-subtle)',
                        background: tplTheme === thm.id ? `${thm.color}15` : 'var(--bg-primary)',
                        color: tplTheme === thm.id ? thm.color : 'var(--text-secondary)',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        cursor: 'pointer'
                      }}
                    >
                      {thm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Top Badge Text:</label>
                <input 
                  type="text" 
                  value={tplBadge} 
                  onChange={e => setTplBadge(e.target.value)}
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '4px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Main Offer Headline:</label>
                <input 
                  type="text" 
                  value={tplTitle} 
                  onChange={e => setTplTitle(e.target.value)}
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '4px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 800 }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Sub-Headline / Offer Details:</label>
                <input 
                  type="text" 
                  value={tplSubtitle} 
                  onChange={e => setTplSubtitle(e.target.value)}
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '4px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Discount / Highlight Callout:</label>
                  <input 
                    type="text" 
                    value={tplDiscount} 
                    onChange={e => setTplDiscount(e.target.value)}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '4px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 800 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Helpline Phone / Dealer Contact:</label>
                  <input 
                    type="text" 
                    value={tplPhone} 
                    onChange={e => setTplPhone(e.target.value)}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '4px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.75rem', borderTop: 'var(--border-subtle)', paddingTop: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowTemplateModal(false)}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  className="btn btn-primary btn-sm"
                  onClick={handleGenerateTemplate}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Sparkles size={14} />
                  <span>Generate &amp; Apply to Form</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📊 MODAL: SPONSOR PROOF-OF-PERFORMANCE & MONETIZATION CERTIFICATE 📊 */}
      {showReportModal && (
        <div 
          onClick={() => setShowReportModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            backdropFilter: 'blur(4px)'
          }}
        >
          <div 
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '720px',
              maxHeight: '92vh',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-lg)',
              overflowY: 'auto',
              padding: '2rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Award size={24} color="#059669" />
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900, color: '#0f172a' }}>
                    Sponsor Broadcast Performance Certificate
                  </h2>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Verified Proof of WhatsApp Sponsor Ad Impressions &bull; BusySync ERP Suite
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setShowReportModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {reportLoading ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem' }} />
                <div>Generating Sponsor Performance Metrics...</div>
              </div>
            ) : performanceReport ? (
              <div>
                {/* Metrics Summary Strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
                  <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Campaigns</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#0f172a', marginTop: '0.2rem' }}>{performanceReport.campaignCount}</div>
                  </div>
                  <div style={{ background: '#eff6ff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#1e40af', fontWeight: 700, textTransform: 'uppercase' }}>WhatsApp Impressions</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#2563eb', marginTop: '0.2rem' }}>{performanceReport.totalImpressions.toLocaleString('en-IN')}</div>
                  </div>
                  <div style={{ background: '#fef3c7', padding: '0.85rem', borderRadius: '8px', border: '1px solid #fde68a', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 700, textTransform: 'uppercase' }}>Total Billable</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#d97706', marginTop: '0.2rem' }}>₹{performanceReport.totalEstimatedRevenue.toLocaleString('en-IN')}</div>
                  </div>
                </div>

                {/* Detailed Table */}
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', marginBottom: '1.5rem' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 800 }}>Campaign &amp; Sponsor</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 800, textAlign: 'center' }}>WhatsApp Impressions</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 800, textAlign: 'right' }}>Est. Billable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {performanceReport.campaigns.map(c => (
                      <tr key={c.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '0.6rem 0.75rem' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{c.name}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{c.sponsorName} {c.actionPhone ? `• 📞 ${c.actionPhone}` : ''}</div>
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'center', fontWeight: 900, color: '#0f172a' }}>{c.impressionsCount.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 900, color: '#059669' }}>₹{c.estimatedBillable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed #cbd5e1', paddingTop: '1rem' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    * Verified by BusySync Audit Engine &bull; Report generated on {new Date().toLocaleDateString('en-IN')}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button 
                      type="button" 
                      onClick={() => window.print()}
                      style={{
                        background: '#0f172a',
                        color: '#ffffff',
                        border: 'none',
                        padding: '0.45rem 1rem',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <Printer size={14} /> Print / Save PDF Certificate
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

    </div>
  );
};

export default AdSenseStudio;
