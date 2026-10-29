import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Settings2, Search, Plus, Trash2, Save, Download, 
  Upload, Wand2, CheckCircle2, AlertCircle, Edit3, 
  RotateCcw, Sparkles, Filter, Layers, Check, X, Tag,
  SlidersHorizontal, ChevronRight, Hash, BookmarkCheck, Database
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorCategories, 
  saveLiquorCategories, 
  DEFAULT_LIQUOR_CATEGORIES,
  loadLiquorBrands,
  saveLiquorBrands,
  DEFAULT_LIQUOR_BRANDS,
  loadLiquorPackSizes,
  saveLiquorPackSizes,
  DEFAULT_BOTTLE_PACK_SIZES,
  loadLiquorScmCodes,
  saveLiquorScmCodes,
  fetchLiquorSettingsFromDb,
  saveLiquorSettingsToDb
} from '../liquorCategories';
import LiquorCategorySettingsComponent from './LiquorCategorySettings';

export default function ItemConfigureComponent() {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const storageKey = `busysync_liquor_item_config_${companyKey}`;

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [packSizes, setPackSizes] = useState([]);
  const [scmCodes, setScmCodes] = useState([]);
  const [busyItems, setBusyItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [configs, setConfigs] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterSubcategory, setFilterSubcategory] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL'); // ALL, CONFIGURED, PENDING

  // Category & Brand Settings Modal
  const [showCategorySettingsModal, setShowCategorySettingsModal] = useState(false);

  // Editing modal state
  const [editingItem, setEditingItem] = useState(null);

  // Add modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    busyItemName: '',
    brandName: '',
    category: 'Beer',
    subcategory: 'Fermented Beer',
    bottleSize: '650 ML',
    inCase: 12,
    scmCode: ''
  });

  // Initial default configurations
  const initialDefaultConfigs = {};

  // Load categories and brands, and listen to custom updates
  useEffect(() => {
    setCategories(loadLiquorCategories(companyKey));
    setBrands(loadLiquorBrands(companyKey));
    setPackSizes(loadLiquorPackSizes(companyKey));
    setScmCodes(loadLiquorScmCodes(companyKey));

    const handleCatUpdate = (e) => {
      if (e.detail?.categories) setCategories(e.detail.categories);
    };
    const handleBrandUpdate = (e) => {
      if (e.detail?.brands) setBrands(e.detail.brands);
    };
    const handlePackUpdate = (e) => {
      if (e.detail?.packSizes) setPackSizes(e.detail.packSizes);
    };
    const handleScmUpdate = (e) => {
      if (e.detail?.scmCodes) setScmCodes(e.detail.scmCodes);
    };

    window.addEventListener('liquor_categories_updated', handleCatUpdate);
    window.addEventListener('liquor_brands_updated', handleBrandUpdate);
    window.addEventListener('liquor_pack_sizes_updated', handlePackUpdate);
    window.addEventListener('liquor_scm_codes_updated', handleScmUpdate);
    return () => {
      window.removeEventListener('liquor_categories_updated', handleCatUpdate);
      window.removeEventListener('liquor_brands_updated', handleBrandUpdate);
      window.removeEventListener('liquor_pack_sizes_updated', handlePackUpdate);
      window.removeEventListener('liquor_scm_codes_updated', handleScmUpdate);
    };
  }, [companyKey]);

  // Load configs from storage & database on mount
  const [savingDb, setSavingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState('Loaded from Database');
  const [lastSavedTime, setLastSavedTime] = useState(null);

  useEffect(() => {
    // 1. Instant local cache load
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setConfigs(JSON.parse(saved));
      } else {
        setConfigs({});
      }
    } catch (err) {
      console.warn('Error reading liquor item config:', err);
      setConfigs({});
    }

    // 2. Hydrate from permanent backend database
    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((dbData) => {
      if (!isMounted || !dbData) return;
      if (dbData.itemConfigs && typeof dbData.itemConfigs === 'object') {
        setConfigs(dbData.itemConfigs);
      }
      setDbStatus('Synced with Database');
      if (dbData.updatedAt) {
        setLastSavedTime(new Date(dbData.updatedAt).toLocaleTimeString());
      }
    });

    const handleUpdate = (e) => {
      if (e.detail?.itemConfigs && typeof e.detail.itemConfigs === 'object') {
        setConfigs(e.detail.itemConfigs);
      }
    };
    window.addEventListener('liquor_item_configs_updated', handleUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('liquor_item_configs_updated', handleUpdate);
    };
  }, [storageKey, companyKey]);

  // Load items from Busy ERP via /api/dashboards/items (Real items only)
  useEffect(() => {
    setLoadingItems(true);
    fetch(`/api/dashboards/items?companyId=${encodeURIComponent(companyKey)}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setBusyItems(data);
        } else {
          setBusyItems([]);
        }
      })
      .catch(err => {
        console.warn('Error fetching items from busy:', err);
        setBusyItems([]);
      })
      .finally(() => {
        setLoadingItems(false);
      });
  }, [companyKey]);

  const saveConfigsToStorage = (updated) => {
    setConfigs(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {
      console.error('Storage write error:', e);
    }
    // Save permanently to SQLite database
    saveLiquorSettingsToDb(companyKey, { itemConfigs: updated }).then((res) => {
      if (res && res.success) {
        setDbStatus('Synced with Database');
        setLastSavedTime(new Date().toLocaleTimeString());
      }
    });
  };

  const getSubcategoriesForCategory = (catName) => {
    const found = categories.find(c => c.name.toLowerCase() === (catName || '').toLowerCase());
    return found ? found.subcategories : [];
  };

  // Find short name for a brand
  const getBrandShortName = (brandName) => {
    const found = brands.find(b => b.name.toUpperCase() === (brandName || '').toUpperCase());
    return found ? found.shortName : '';
  };

  // Helper to ensure brand is saved in Brand Master
  const ensureBrandInMaster = (brandName, shortName, category, subcategory) => {
    const cleanName = (brandName || '').trim().toUpperCase();
    if (!cleanName) return;
    const exists = brands.some(b => b.name.toUpperCase() === cleanName);
    if (!exists) {
      let finalShort = (shortName || '').trim().toUpperCase();
      if (!finalShort) {
        const words = cleanName.split(/\s+/).filter(Boolean);
        finalShort = words.length > 1 ? words.map(w => w[0]).join('').substring(0, 5) : cleanName.substring(0, 4);
      }
      const newB = {
        id: `b-${Date.now()}`,
        name: cleanName,
        shortName: finalShort,
        category: category || 'Beer',
        subcategory: subcategory || ''
      };
      const updated = [...brands, newB];
      setBrands(updated);
      saveLiquorBrands(companyKey, updated);
    }
  };

  // Auto parser logic for a Busy Item Name (detects brand, short name & Beer subcategories)
  const parseBusyItemName = (name) => {
    if (!name) return {};
    const upper = name.toUpperCase();

    // 1. Detect Size & Case Pack
    let bottleSize = '180 ML';
    let inCase = 48;
    if (upper.includes('750') || upper.includes('QTS') || upper.includes('QUART')) {
      bottleSize = '750 ML';
    } else if (upper.includes('375') || upper.includes('PTS') || upper.includes('PINT')) {
      bottleSize = '375 ML';
    } else if (upper.includes('90') || upper.includes('HALF NIP') || upper.includes('MINI')) {
      bottleSize = '90 ML';
    } else if (upper.includes('650')) {
      bottleSize = '650 ML';
    } else if (upper.includes('500') || upper.includes('CAN')) {
      bottleSize = '500 ML';
    } else if (upper.includes('330')) {
      bottleSize = '330 ML';
    } else if (upper.includes('1000') || upper.includes('1 LTR') || upper.includes('1L')) {
      bottleSize = '1000 ML';
    }

    // Lookup inCase from active Pack Sizes configuration
    const foundPack = packSizes.find(p => p.size === bottleSize);
    if (foundPack && foundPack.inCase) {
      inCase = foundPack.inCase;
    }

    // 2. Detect Category & Subcategory
    let category = 'Country Liquor (C.L.)';
    let subcategory = 'Plain Country Liquor';

    if (upper.includes('BEER') || upper.includes('LAGER') || upper.includes('DRAUGHT')) {
      category = 'Beer';
      if (upper.includes('STRONG') || upper.includes('SUPER') || upper.includes('FERMENTED') || upper.includes('POWER') || upper.includes('EXTRA') || upper.includes('HIGH GRAVITY')) {
        subcategory = 'Fermented Beer';
      } else {
        subcategory = 'Mild Beer';
      }
    } else if (upper.includes('WHISKY') || upper.includes('RUM') || upper.includes('BRANDY') || upper.includes('GIN') || upper.includes('VODKA') || upper.includes('IMFL') || upper.includes('SCOTCH')) {
      category = 'IMFL (Foreign Liquor)';
      if (upper.includes('WHISKY') || upper.includes('SCOTCH')) subcategory = 'Whisky';
      else if (upper.includes('RUM')) subcategory = 'Rum';
      else if (upper.includes('VODKA')) subcategory = 'Vodka';
      else if (upper.includes('GIN')) subcategory = 'Gin';
      else if (upper.includes('BRANDY')) subcategory = 'Brandy';
      else subcategory = 'Whisky';
    } else if (upper.includes('WINE') || upper.includes('CHAMPAGNE')) {
      category = 'Wine';
      subcategory = 'Table Wine';
    } else if (upper.includes('BREEZER') || upper.includes('RTD')) {
      category = 'Ready to Drink (RTD)';
      subcategory = 'Flavoured RTD';
    } else {
      if (upper.includes('SPICE') || upper.includes('MASALA') || upper.includes('MANGO') || upper.includes('JAMUN') || upper.includes('SANTH') || upper.includes('TANGO')) {
        subcategory = 'Spiced Country Liquor';
      } else {
        subcategory = 'Plain Country Liquor';
      }
    }

    // 3. Match against configured Brand Master (full brand name OR short brand code)
    let matchedBrand = brands.find(b => {
      const bUpper = (b.name || '').toUpperCase();
      if (bUpper && upper.includes(bUpper)) return true;
      if (b.shortName && b.shortName.trim()) {
        const sUpper = b.shortName.trim().toUpperCase();
        // Match whole word for short brand (e.g. "KF", "TBG", "BP", "RC") to avoid false sub-word matches
        const regex = new RegExp(`(^|[\\s\\-_./])${sUpper}([\\s\\-_./]|$)`, 'i');
        return regex.test(upper);
      }
      return false;
    });
    let brandName = '';
    let shortName = '';

    if (matchedBrand) {
      brandName = matchedBrand.name;
      shortName = matchedBrand.shortName || '';
      // Category & Subcategory linked automatically with Brand Name
      if (matchedBrand.category) category = matchedBrand.category;
      if (matchedBrand.subcategory) subcategory = matchedBrand.subcategory;
    }

    // 4. Resolve State Excise SCM Code (replaces arbitrary local item code)
    const sizeNum = bottleSize.replace(/\D/g, '');
    let matchedScm = scmCodes.find(s => {
      const sBrand = (s.brandName || '').toUpperCase();
      const sSize = (s.size || '').toUpperCase();
      return (brandName && sBrand.includes(brandName.toUpperCase())) && (sSize.includes(bottleSize.toUpperCase()) || sSize.includes(sizeNum));
    });
    const scmCode = matchedScm ? matchedScm.scmCode : '';

    return {
      brandName,
      category,
      subcategory,
      bottleSize,
      inCase,
      scmCode,
      localItemCode: scmCode // Keep synced for compatibility
    };
  };

  // Bulk Auto-Detect & Map All Busy Items
  const handleAutoConfigureAll = () => {
    let count = 0;
    const updated = { ...configs };

    busyItems.forEach(item => {
      const key = item.itemCode || String(item.id);
      if (!updated[key] || !updated[key].brandName) {
        const parsed = parseBusyItemName(item.name);
        const mappedScm = scmCodes.find(s => String(s.mappedItemCode) === String(key));
        const finalScm = mappedScm?.scmCode || parsed.scmCode || '';

        updated[key] = {
          busyItemName: item.name,
          brandName: parsed.brandName,
          category: parsed.category,
          subcategory: parsed.subcategory,
          bottleSize: parsed.bottleSize,
          inCase: parsed.inCase,
          scmCode: finalScm,
          localItemCode: finalScm
        };
        count++;
      }
    });

    saveConfigsToStorage(updated);
    toast.success(`Auto-configured ${count} Busy items with Brand, Category & SCM Codes!`);
  };

  // ⚡ One-Click Auto-Link Brands with Categories, Subcategories & SCM Codes
  const handleAutoLinkBrandsAndScm = () => {
    let updatedCount = 0;
    const updated = { ...configs };

    const brandMap = new Map(brands.map(b => [b.name.toUpperCase(), b]));
    const scmByMappedItem = new Map(scmCodes.filter(s => s.mappedItemCode).map(s => [String(s.mappedItemCode), s.scmCode]));

    Object.keys(updated).forEach(key => {
      const conf = updated[key];
      if (!conf) return;

      let changed = false;
      const brandName = conf.brandName || '';
      let category = conf.category;
      let subcategory = conf.subcategory;
      let scmCode = conf.scmCode || (conf.localItemCode && conf.localItemCode.startsWith('SCM') ? conf.localItemCode : '');

      // 1. Link Category & Subcategory directly from Brand Master
      if (brandName) {
        const matchedBrand = brandMap.get(brandName.toUpperCase());
        if (matchedBrand) {
          if (matchedBrand.category && matchedBrand.category !== category) {
            category = matchedBrand.category;
            changed = true;
          }
          if (matchedBrand.subcategory && matchedBrand.subcategory !== subcategory) {
            subcategory = matchedBrand.subcategory;
            changed = true;
          }
        }
      }

      // 2. Link SCM Code from SCM master
      if (!scmCode) {
        if (scmByMappedItem.has(String(key))) {
          scmCode = scmByMappedItem.get(String(key));
          changed = true;
        } else if (brandName && conf.bottleSize) {
          const sizeNum = conf.bottleSize.replace(/\D/g, '');
          const foundScm = scmCodes.find(s => {
            const sb = (s.brandName || '').toUpperCase();
            const ss = (s.size || '').toUpperCase();
            return sb.includes(brandName.toUpperCase()) && (ss.includes(conf.bottleSize.toUpperCase()) || ss.includes(sizeNum));
          });
          if (foundScm) {
            scmCode = foundScm.scmCode;
            changed = true;
          }
        }
      }

      if (changed) {
        updated[key] = {
          ...conf,
          category,
          subcategory,
          scmCode,
          localItemCode: scmCode
        };
        updatedCount++;
      }
    });

    saveConfigsToStorage(updated);
    toast.success(`⚡ Auto-linked Category, Subcategory & SCM Code for ${updatedCount} items!`);
  };

  // Open edit modal for an item
  const handleStartEdit = (busyItem) => {
    const key = busyItem.itemCode || String(busyItem.id);
    const existing = configs[key] || parseBusyItemName(busyItem.name);
    let currentBrand = existing.brandName || '';

    // Match against master brands
    const matched = brands.find(b => b.name.toUpperCase() === currentBrand.toUpperCase());
    if (matched) {
      currentBrand = matched.name;
    }

    const mappedScm = scmCodes.find(s => String(s.mappedItemCode) === String(key));
    const scmCode = mappedScm?.scmCode || existing.scmCode || ((existing.localItemCode && existing.localItemCode.startsWith('SCM')) ? existing.localItemCode : '');

    setEditingItem({
      key,
      busyItemName: busyItem.name,
      brandName: currentBrand,
      category: matched?.category || existing.category || 'Beer',
      subcategory: matched?.subcategory || existing.subcategory || 'Fermented Beer',
      bottleSize: existing.bottleSize || '650 ML',
      inCase: existing.inCase || 12,
      scmCode: scmCode || ''
    });
  };

  // Unique Busy Parent Groups for Bulk Configuration
  const uniqueParentGrps = useMemo(() => {
    const set = new Set();
    busyItems.forEach(i => {
      if (i.parentGrp && i.parentGrp.trim()) set.add(i.parentGrp.trim());
    });
    return Array.from(set).sort();
  }, [busyItems]);

  const [selectedBulkGroup, setSelectedBulkGroup] = useState('');
  const [bulkCategory, setBulkCategory] = useState('Beer');
  const [bulkSubcategory, setBulkSubcategory] = useState('Fermented Beer');
  const [bulkInCase, setBulkInCase] = useState(12);

  // Bulk Group Assign Action
  const handleBulkGroupAssign = () => {
    if (!selectedBulkGroup) {
      toast.error('Please select a Busy parent group');
      return;
    }
    let count = 0;
    const updated = { ...configs };
    busyItems.forEach(item => {
      if (item.parentGrp && item.parentGrp.trim() === selectedBulkGroup) {
        const key = item.itemCode || String(item.id);
        const existing = updated[key] || parseBusyItemName(item.name);
        updated[key] = {
          ...existing,
          busyItemName: item.name,
          category: bulkCategory,
          subcategory: bulkSubcategory,
          inCase: Number(bulkInCase) || existing.inCase || 12
        };
        count++;
      }
    });
    saveConfigsToStorage(updated);
    toast.success(`⚡ Bulk Group Assign: Updated ${count} items in group "${selectedBulkGroup}"!`);
  };

  // Save single edit
  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingItem) return;

    if (!editingItem.brandName || !editingItem.brandName.trim()) {
      toast.error('Please select a Brand Name from the dropdown');
      return;
    }

    const brandName = editingItem.brandName.trim().toUpperCase();
    const scmCode = (editingItem.scmCode || '').trim().toUpperCase();

    const updated = {
      ...configs,
      [editingItem.key]: {
        busyItemName: editingItem.busyItemName,
        brandName,
        category: editingItem.category,
        subcategory: editingItem.subcategory || '',
        bottleSize: editingItem.bottleSize,
        inCase: parseInt(editingItem.inCase) || 12,
        scmCode,
        localItemCode: scmCode // Keep synced for compatibility
      }
    };

    saveConfigsToStorage(updated);

    // If SCM Code is assigned, sync back to SCM Codes Master automatically!
    if (scmCode) {
      const updatedScmList = scmCodes.map(s => {
        if (s.scmCode.toUpperCase() === scmCode) {
          return {
            ...s,
            mappedItemCode: editingItem.key,
            mappedItemName: editingItem.busyItemName,
            mappedAt: new Date().toISOString()
          };
        }
        return s;
      });
      saveLiquorScmCodes(companyKey, updatedScmList);
    }

    setEditingItem(null);
    toast.success(`Liquor config & SCM Code saved for ${brandName}!`);
  };

  // Handle Add New Custom Item
  const handleAddNewItem = (e) => {
    e.preventDefault();
    if (!newItemForm.busyItemName.trim() || !newItemForm.brandName.trim()) {
      toast.error('Busy Item Name and Brand Name (from dropdown) are required');
      return;
    }

    const brandName = newItemForm.brandName.trim().toUpperCase();
    const scmCode = (newItemForm.scmCode || '').trim().toUpperCase();

    const customKey = `CUSTOM-${Date.now()}`;
    const newRecord = {
      busyItemName: newItemForm.busyItemName.trim(),
      brandName,
      category: newItemForm.category,
      subcategory: newItemForm.subcategory || '',
      bottleSize: newItemForm.bottleSize,
      inCase: parseInt(newItemForm.inCase) || 12,
      scmCode,
      localItemCode: scmCode
    };

    const updated = { ...configs, [customKey]: newRecord };
    saveConfigsToStorage(updated);

    // Sync to SCM master if SCM code provided
    if (scmCode) {
      const updatedScmList = scmCodes.map(s => {
        if (s.scmCode.toUpperCase() === scmCode) {
          return {
            ...s,
            mappedItemCode: customKey,
            mappedItemName: newRecord.busyItemName,
            mappedAt: new Date().toISOString()
          };
        }
        return s;
      });
      saveLiquorScmCodes(companyKey, updatedScmList);
    }

    setBusyItems([
      { id: customKey, itemCode: customKey, name: newRecord.busyItemName, parentGrp: newRecord.category },
      ...busyItems
    ]);

    setNewItemForm({
      busyItemName: '',
      brandName: '',
      category: 'Beer',
      subcategory: 'Fermented Beer',
      bottleSize: '650 ML',
      inCase: 12,
      scmCode: ''
    });
    setShowAddModal(false);
    toast.success(`Configured custom item ${newRecord.brandName} (${newRecord.subcategory})!`);
  };

  const handleDeleteConfig = (key) => {
    const updated = { ...configs };
    delete updated[key];
    saveConfigsToStorage(updated);
    toast.success('Configuration removed');
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Busy Item Code', 'Item Name from Busy', 'Brand Name', 'Short Code', 'Liquor Category', 'Subcategory', 'Bottle Size', 'In Case', 'State Excise SCM Code'];
    const rows = busyItems.map(item => {
      const key = item.itemCode || String(item.id);
      const conf = configs[key] || {};
      const shortCode = getBrandShortName(conf.brandName);
      const mappedScm = scmCodes.find(s => String(s.mappedItemCode) === String(key));
      const scmCode = mappedScm?.scmCode || conf.scmCode || conf.localItemCode || '';
      return [
        `"${item.itemCode || item.id}"`,
        `"${item.name || ''}"`,
        `"${conf.brandName || ''}"`,
        `"${shortCode}"`,
        `"${conf.category || ''}"`,
        `"${conf.subcategory || ''}"`,
        `"${conf.bottleSize || ''}"`,
        conf.inCase || '',
        `"${scmCode}"`
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Liquor_Item_Configurations_${companyKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Liquor Item Configuration CSV exported!');
  };

  // Filtered rows computation with Auto-Linked Categories & SCM Code
  const tableData = useMemo(() => {
    return busyItems.map(item => {
      const key = item.itemCode || String(item.id);
      const conf = configs[key];
      const isConfigured = Boolean(conf && conf.brandName);
      const shortCode = getBrandShortName(conf?.brandName);

      // Auto-link Category and Subcategory with Brand Master
      const brandMasterObj = conf?.brandName ? brands.find(b => b.name.toUpperCase() === conf.brandName.toUpperCase()) : null;
      const category = brandMasterObj?.category || conf?.category || '';
      const subcategory = brandMasterObj?.subcategory || conf?.subcategory || '';

      // Resolve official State Excise SCM Code (replaces localItemCode)
      const mappedScm = scmCodes.find(s => String(s.mappedItemCode) === String(key));
      const scmCode = mappedScm?.scmCode || conf?.scmCode || ((conf?.localItemCode && conf.localItemCode.startsWith('SCM')) ? conf.localItemCode : '');

      return {
        key,
        itemCode: item.itemCode || item.id,
        busyName: item.name,
        group: item.parentGrp || 'General',
        isConfigured,
        brandName: conf?.brandName || '',
        shortCode,
        category,
        subcategory,
        bottleSize: conf?.bottleSize || '',
        inCase: conf?.inCase || '',
        scmCode
      };
    }).filter(row => {
      if (filterCategory !== 'ALL' && row.category !== filterCategory) return false;
      if (filterSubcategory !== 'ALL' && row.subcategory !== filterSubcategory) return false;
      if (filterStatus === 'CONFIGURED' && !row.isConfigured) return false;
      if (filterStatus === 'PENDING' && row.isConfigured) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const m1 = row.busyName.toLowerCase().includes(q);
        const m2 = row.brandName.toLowerCase().includes(q);
        const m3 = row.shortCode.toLowerCase().includes(q);
        const m4 = row.subcategory.toLowerCase().includes(q);
        const m5 = (row.scmCode || '').toLowerCase().includes(q);
        const m6 = String(row.itemCode).toLowerCase().includes(q);
        return m1 || m2 || m3 || m4 || m5 || m6;
      }
      return true;
    });
  }, [busyItems, configs, brands, scmCodes, filterCategory, filterSubcategory, filterStatus, searchTerm]);

  const activeSubcategoryFilterOptions = useMemo(() => {
    if (filterCategory === 'ALL') {
      const set = new Set();
      categories.forEach(c => c.subcategories.forEach(s => set.add(s)));
      return Array.from(set);
    }
    return getSubcategoriesForCategory(filterCategory);
  }, [categories, filterCategory]);

  const stats = useMemo(() => {
    const total = busyItems.length;
    let configured = 0;
    let fermentedBeerCount = 0;
    let mildBeerCount = 0;
    const brandSet = new Set();

    busyItems.forEach(item => {
      const key = item.itemCode || String(item.id);
      const conf = configs[key];
      if (conf && conf.brandName) {
        configured++;
        brandSet.add(conf.brandName);
        if (conf.category === 'Beer') {
          if (conf.subcategory === 'Fermented Beer') fermentedBeerCount++;
          if (conf.subcategory === 'Mild Beer') mildBeerCount++;
        }
      }
    });

    return {
      total,
      configured,
      pending: Math.max(0, total - configured),
      brandsCount: brandSet.size,
      fermentedBeerCount,
      mildBeerCount
    };
  }, [busyItems, configs]);

  const handleManualSaveDb = async () => {
    setSavingDb(true);
    const toastId = toast.loading('Saving all Item Configurations permanently to SQLite database...');
    try {
      const res = await saveLiquorSettingsToDb(companyKey, { itemConfigs: configs });
      if (res && res.success) {
        setDbStatus('Synced with Database');
        setLastSavedTime(new Date().toLocaleTimeString());
        toast.success(`Successfully saved ${Object.keys(configs).length} item configurations permanently to database!`, { id: toastId });
      } else {
        toast.success('Configurations saved to local cache.', { id: toastId });
      }
    } catch (e) {
      toast.error('Error saving configurations: ' + e.message, { id: toastId });
    } finally {
      setSavingDb(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Banner & Control Bar (System UI) */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-body" style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'var(--badge-blue-bg)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--badge-blue-text)'
            }}>
              <Settings2 size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Liquor Item Configuration &amp; Busy Mapping
                </h3>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dbStatus} {lastSavedTime ? `(${lastSavedTime})` : ''}
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  {Object.keys(configs).length} CONFIGURED
                </span>
                <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                  BRAND DROPDOWN &amp; SHORT CODES
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Item mappings and configuration rules are saved permanently in SQLite database for reuse across reports and syncs.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleManualSaveDb}
              disabled={savingDb}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
              title="Save all configured items to SQLite database"
            >
              <Save size={14} /> {savingDb ? 'Saving DB...' : 'Save to DB'}
            </button>
            <button
              type="button"
              onClick={() => setShowCategorySettingsModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              title="Configure Brand Master, Short Names, Categories and Subcategories"
            >
              <Tag size={14} /> Brand &amp; Category Settings
            </button>
            <button
              type="button"
              onClick={handleAutoLinkBrandsAndScm}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-success)', fontWeight: 600 }}
              title="Auto-link Category, Subcategory from Brand Master and fill official SCM Codes"
            >
              <Sparkles size={14} /> Auto-Link SCM
            </button>
            <button
              type="button"
              onClick={handleAutoConfigureAll}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              title="Auto-detect brand names, short codes, and Beer subcategories"
            >
              <Wand2 size={14} /> Auto-Detect
            </button>
            <button
              type="button"
              onClick={() => {
                setAddIsCustomBrand(false);
                setAddCustomShortName('');
                setShowAddModal(true);
              }}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Plus size={14} /> + Add Mapping
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #3b82f6' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Items from Busy</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--text-primary)' }}>
            {stats.total} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>SKUs</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Synced from Busy ERP database
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #10b981' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Configured for Liquor</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: '#10b981' }}>
            {stats.configured} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Mapped</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#10b981' }}>
            ✓ Ready for State Excise &amp; POS
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #f59e0b' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Beer Subcategories</span>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.25rem', color: '#f59e0b' }}>
            {stats.fermentedBeerCount + stats.mildBeerCount} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Beers</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Fermented: {stats.fermentedBeerCount} | Mild: {stats.mildBeerCount}
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #8b5cf6' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Brand Master Catalog</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: '#8b5cf6' }}>
            {brands.length} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Brands</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Available in dropdown with short codes
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{
        padding: '1rem 1.25rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.85rem'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', width: 300 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          <input
            type="text"
            placeholder="Search Busy Name, Brand, Short Code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.6rem 0.45rem 2.1rem',
              fontSize: '0.82rem',
              borderRadius: '0.4rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          />
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {/* Status Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Status:</span>
            {['ALL', 'CONFIGURED', 'PENDING'].map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                style={{
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.35rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: filterStatus === st ? '1px solid #3b82f6' : '1px solid var(--border-subtle)',
                  background: filterStatus === st ? '#3b82f6' : 'var(--bg-primary)',
                  color: filterStatus === st ? '#fff' : 'var(--text-secondary)'
                }}
              >
                {st === 'ALL' ? 'All' : st === 'CONFIGURED' ? 'Configured' : 'Pending'}
              </button>
            ))}
          </div>

          {/* Category Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Category:</span>
            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setFilterSubcategory('ALL');
              }}
              style={{
                padding: '0.3rem 0.6rem',
                borderRadius: '0.35rem',
                fontSize: '0.75rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Categories</option>
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Subcategory Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Subcategory:</span>
            <select
              value={filterSubcategory}
              onChange={(e) => setFilterSubcategory(e.target.value)}
              style={{
                padding: '0.3rem 0.6rem',
                borderRadius: '0.35rem',
                fontSize: '0.75rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Subcategories</option>
              {activeSubcategoryFilterOptions.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── Bulk Group Assign Toolbar ── */}
      {uniqueParentGrps.length > 0 && (
        <div className="card" style={{
          padding: '0.85rem 1.25rem',
          background: 'var(--bg-elevated)',
          border: '1.5px solid rgba(59, 130, 246, 0.3)',
          borderRadius: '0.75rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: '6px',
              background: 'rgba(59, 130, 246, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#3b82f6'
            }}>
              <Layers size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                Bulk Configure by Busy Parent Group
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                Select a Busy item group &amp; apply Category, Subcategory &amp; Case Pack to all items in that group in 1-click
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <select
              value={selectedBulkGroup}
              onChange={(e) => setSelectedBulkGroup(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 700,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              <option value="">-- Select Busy Group --</option>
              {uniqueParentGrps.map(grp => (
                <option key={grp} value={grp}>{grp}</option>
              ))}
            </select>

            <select
              value={bulkCategory}
              onChange={(e) => {
                setBulkCategory(e.target.value);
                const subs = getSubcategoriesForCategory(e.target.value);
                setBulkSubcategory(subs[0] || '');
              }}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                fontSize: '0.78rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>

            <select
              value={bulkSubcategory}
              onChange={(e) => setBulkSubcategory(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                fontSize: '0.78rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              {getSubcategoriesForCategory(bulkCategory).map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleBulkGroupAssign}
              disabled={!selectedBulkGroup}
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontWeight: 800,
                fontSize: '0.78rem'
              }}
            >
              <Sparkles size={13} /> Apply to All in Group
            </button>
          </div>
        </div>
      )}

      {/* Main Configuration Table */}
      <div className="card" style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.75rem',
        overflow: 'hidden'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.82rem',
            textAlign: 'left'
          }}>
            <thead>
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '2px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, width: 45 }}>#</th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 230 }}>
                  Item Name (from Busy)
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 160, color: '#3b82f6' }}>
                  Brand Name &amp; Short Code
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 150 }}>
                  Liquor Category
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 140, color: '#f59e0b' }}>
                  Subcategory
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 100, textAlign: 'center' }}>
                  Bottle Size
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 90, textAlign: 'center' }}>
                  In Case
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, minWidth: 150, color: '#f59e0b' }}>
                  🏛️ State Excise SCM Code
                </th>
                <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, textAlign: 'right', width: 110 }}>
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {tableData.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No matching items found. Click "+ Add Item Mapping" or "Auto-Detect All".
                  </td>
                </tr>
              ) : (
                tableData.map((row, idx) => {
                  const isBeer = row.category.toLowerCase() === 'beer';
                  const isFermented = row.subcategory === 'Fermented Beer';
                  const isMild = row.subcategory === 'Mild Beer';

                  return (
                    <tr
                      key={row.key}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'
                      }}
                    >
                      <td style={{ padding: '0.7rem 0.9rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                        {idx + 1}
                      </td>

                      {/* Busy Item Name */}
                      <td style={{ padding: '0.7rem 0.9rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span>{row.busyName}</span>
                          {isBeer && (
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: 'rgba(245, 158, 11, 0.15)',
                              color: '#d97706',
                              border: '1px solid rgba(245, 158, 11, 0.3)'
                            }}>
                              🍺 180d Shelf-Life Watch
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '2px', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <span>Code: <code style={{ color: 'var(--text-secondary)' }}>{row.itemCode}</code></span>
                          {row.group && (
                            <span style={{ background: 'var(--bg-primary)', padding: '1px 6px', borderRadius: '3px', border: '1px solid var(--border-subtle)' }}>
                              {row.group}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Brand Name with Short Code */}
                      <td style={{ padding: '0.7rem 0.9rem' }}>
                        {row.isConfigured ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                              {row.brandName}
                            </span>
                            {row.shortCode && (
                              <code style={{
                                background: 'rgba(245, 158, 11, 0.12)',
                                color: '#f59e0b',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                                padding: '0.1rem 0.35rem',
                                borderRadius: '3px',
                                fontSize: '0.72rem',
                                fontWeight: 800
                              }}>
                                {row.shortCode}
                              </code>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: '0.78rem' }}>
                            Not configured
                          </span>
                        )}
                      </td>

                      {/* Liquor Category */}
                      <td style={{ padding: '0.7rem 0.9rem' }}>
                        {row.isConfigured ? (
                          <span style={{
                            display: 'inline-block',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            padding: '0.15rem 0.55rem',
                            borderRadius: '4px',
                            background: isBeer ? 'rgba(245, 158, 11, 0.12)' :
                                        row.category.startsWith('Country') ? 'rgba(59, 130, 246, 0.12)' :
                                        'rgba(139, 92, 246, 0.12)',
                            color: isBeer ? '#f59e0b' :
                                   row.category.startsWith('Country') ? '#3b82f6' :
                                   '#8b5cf6',
                            border: '1px solid var(--border-subtle)'
                          }}>
                            {row.category}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>-</span>
                        )}
                      </td>

                      {/* Subcategory */}
                      <td style={{ padding: '0.7rem 0.9rem' }}>
                        {row.isConfigured && row.subcategory ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            fontSize: '0.75rem',
                            fontWeight: (isFermented || isMild) ? 800 : 600,
                            padding: '0.15rem 0.55rem',
                            borderRadius: '4px',
                            background: isFermented ? 'rgba(239, 68, 68, 0.12)' :
                                        isMild ? 'rgba(16, 185, 129, 0.12)' :
                                        'var(--bg-primary)',
                            color: isFermented ? '#ef4444' :
                                   isMild ? '#10b981' :
                                   'var(--text-primary)',
                            border: '1px solid var(--border-subtle)'
                          }}>
                            {isFermented && '🍺 '}
                            {isMild && '🌾 '}
                            {row.subcategory}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>-</span>
                        )}
                      </td>

                      {/* Bottle Size */}
                      <td style={{ padding: '0.7rem 0.9rem', textAlign: 'center' }}>
                        {row.isConfigured ? (
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                            {row.bottleSize}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>-</span>
                        )}
                      </td>

                      {/* In Case */}
                      <td style={{ padding: '0.7rem 0.9rem', textAlign: 'center' }}>
                        {row.isConfigured ? (
                          <span style={{ fontWeight: 800, color: '#10b981' }}>
                            {row.inCase} <span style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>btl/cs</span>
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>-</span>
                        )}
                      </td>

                      {/* State Excise SCM Code (replaces Local Item Code) */}
                      <td style={{ padding: '0.7rem 0.9rem' }}>
                        {row.scmCode ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <code style={{
                              background: 'rgba(245, 158, 11, 0.12)',
                              color: '#b45309',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                              padding: '0.2rem 0.45rem',
                              borderRadius: '5px',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              letterSpacing: '0.5px',
                              fontFamily: 'monospace'
                            }}>
                              {row.scmCode}
                            </code>
                          </div>
                        ) : (
                          <span style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-tertiary)',
                            background: 'var(--bg-tertiary)',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            border: '1px dashed var(--border-subtle)'
                          }}>
                            No SCM Code
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '0.7rem 0.9rem', textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                          <button
                            type="button"
                            onClick={() => handleStartEdit({ name: row.busyName, itemCode: row.itemCode, id: row.key })}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.76rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              color: row.isConfigured ? 'var(--text-primary)' : '#3b82f6',
                              fontWeight: 700
                            }}
                          >
                            <Edit3 size={13} /> {row.isConfigured ? 'Edit' : 'Configure'}
                          </button>
                          {row.isConfigured && (
                            <button
                              type="button"
                              onClick={() => handleDeleteConfig(row.key)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-tertiary)',
                                cursor: 'pointer',
                                padding: '4px'
                              }}
                              title="Reset configuration"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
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

      {/* ── EDIT CONFIGURATION MODAL ── */}
      {editingItem && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 640,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <SlidersHorizontal size={18} color="#3b82f6" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Configure Liquor Parameters &amp; Subcategory
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Item Name from Busy (Read Only) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ITEM NAME (SHOWS FROM BUSY)
                </label>
                <div style={{
                  padding: '0.6rem 0.75rem',
                  borderRadius: '0.4rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.85rem'
                }}>
                  {editingItem.busyItemName}
                </div>
              </div>

              {/* Brand Name Selection Dropdown (No Manual Entry) */}
              <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b' }}>
                    BRAND NAME (CHOOSE FROM DROPDOWN) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCategorySettingsModal(true)}
                    style={{ background: 'transparent', border: 'none', color: '#3b82f6', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    title="Configure brands, categories and short codes in settings"
                  >
                    ⚙️ + Manage / Add Brands in Settings
                  </button>
                </div>

                <select
                  value={editingItem.brandName}
                  onChange={(e) => {
                    const val = e.target.value;
                    const matched = brands.find(b => b.name === val);
                    if (matched) {
                      const targetCat = matched.category || editingItem.category || 'Beer';
                      const validSubs = getSubcategoriesForCategory(targetCat);
                      const targetSub = (matched.subcategory && validSubs.includes(matched.subcategory))
                        ? matched.subcategory
                        : (validSubs[0] || editingItem.subcategory);

                      // Look up SCM Code for this brand & size
                      const sizeNum = (editingItem.bottleSize || '').replace(/\D/g, '');
                      const foundScm = scmCodes.find(s => 
                        (s.mappedItemCode === editingItem.key) ||
                        ((s.brandName || '').toUpperCase().includes(matched.name.toUpperCase()) && ((s.size || '').includes(editingItem.bottleSize) || (s.size || '').includes(sizeNum)))
                      );

                      setEditingItem({
                        ...editingItem,
                        brandName: matched.name,
                        category: targetCat,
                        subcategory: targetSub,
                        scmCode: foundScm ? foundScm.scmCode : (editingItem.scmCode || '')
                      });
                    } else {
                      setEditingItem({ ...editingItem, brandName: val });
                    }
                  }}
                  required
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}
                >
                  <option value="">-- Choose Brand Name ({brands.length} Brands Available) --</option>
                  {editingItem.brandName && !brands.some(b => b.name === editingItem.brandName) && (
                    <option value={editingItem.brandName}>
                      {editingItem.brandName} (Current)
                    </option>
                  )}
                  {brands.map(b => (
                    <option key={b.id} value={b.name}>
                      {b.name} {b.shortName ? `[${b.shortName}]` : ''} — {b.category} {b.subcategory ? `(${b.subcategory})` : ''}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: 5 }}>
                  * No manual entry: Choose brand from master dropdown. Short code, category &amp; subcategory are linked automatically.
                </div>
              </div>

              {/* Category & Subcategory */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    LIQUOR CATEGORY
                  </label>
                  <select
                    value={editingItem.category}
                    onChange={(e) => {
                      const newCat = e.target.value;
                      const subs = getSubcategoriesForCategory(newCat);
                      setEditingItem({
                        ...editingItem,
                        category: newCat,
                        subcategory: subs[0] || ''
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                    SUBCATEGORY (Fermented / Mild)
                  </label>
                  <select
                    value={editingItem.subcategory}
                    onChange={(e) => setEditingItem({ ...editingItem, subcategory: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {getSubcategoriesForCategory(editingItem.category).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                    {!getSubcategoriesForCategory(editingItem.category).includes(editingItem.subcategory) && editingItem.subcategory && (
                      <option value={editingItem.subcategory}>{editingItem.subcategory}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Bottle Size & In Case */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    BOTTLE SIZE
                  </label>
                  <select
                    value={editingItem.bottleSize}
                    onChange={(e) => {
                      const selectedSize = e.target.value;
                      const matchedPreset = packSizes.find(p => p.size === selectedSize);
                      const sizeNum = selectedSize.replace(/\D/g, '');
                      const foundScm = scmCodes.find(s => 
                        (editingItem.brandName && (s.brandName || '').toUpperCase().includes(editingItem.brandName.toUpperCase()) && ((s.size || '').includes(selectedSize) || (s.size || '').includes(sizeNum)))
                      );
                      setEditingItem({
                        ...editingItem,
                        bottleSize: selectedSize,
                        inCase: matchedPreset ? matchedPreset.inCase : editingItem.inCase,
                        scmCode: foundScm ? foundScm.scmCode : (editingItem.scmCode || '')
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {packSizes.map(p => (
                      <option key={p.id || p.size} value={p.size}>
                        {p.label || `${p.size} (${p.inCase} Pcs/Case)`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    IN CASE (PACKING)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 12"
                    value={editingItem.inCase}
                    onChange={(e) => setEditingItem({ ...editingItem, inCase: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
              </div>

              {/* State Excise SCM Code (replaces Local Item Code) */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b' }}>
                    🏛️ STATE EXCISE SCM CODE
                  </label>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                    {scmCodes.length} Government SCM Codes in Master
                  </span>
                </div>
                <input
                  type="text"
                  list="scm-codes-datalist"
                  placeholder="e.g. SCMBR0027088 (Select from list or type official SCM code)"
                  value={editingItem.scmCode || ''}
                  onChange={(e) => {
                    const val = e.target.value.trim().toUpperCase();
                    const matchedScm = scmCodes.find(s => s.scmCode.toUpperCase() === val);
                    if (matchedScm) {
                      setEditingItem({
                        ...editingItem,
                        scmCode: matchedScm.scmCode,
                        brandName: matchedScm.brandName || editingItem.brandName,
                        category: matchedScm.category || editingItem.category,
                        subcategory: matchedScm.subcategory || editingItem.subcategory,
                        bottleSize: matchedScm.size || editingItem.bottleSize,
                        inCase: matchedScm.inCase || editingItem.inCase
                      });
                    } else {
                      setEditingItem({ ...editingItem, scmCode: val });
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1.5px solid rgba(245, 158, 11, 0.5)',
                    color: '#b45309',
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    fontSize: '0.84rem'
                  }}
                />
                <datalist id="scm-codes-datalist">
                  {scmCodes.map(s => (
                    <option key={s.scmCode} value={s.scmCode}>
                      {s.scmCode} — {s.brandName} ({s.size})
                    </option>
                  ))}
                </datalist>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                  * Official government State Excise item code used for daily SCM sale returns &amp; automated TP inward matching.
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800 }}
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ADD NEW CUSTOM ITEM MODAL ── */}
      {showAddModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 640,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Plus size={18} color="#3b82f6" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Configure Liquor Parameters &amp; Subcategory (Add Item)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddNewItem} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ITEM NAME (AS SHOWN IN BUSY ERP) *
                </label>
                <input
                  type="text"
                  placeholder="e.g. TUBORG STRONG FERMENTED BEER 650ML"
                  value={newItemForm.busyItemName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const parsed = parseBusyItemName(name);
                    setNewItemForm({
                      ...newItemForm,
                      busyItemName: name,
                      brandName: newItemForm.brandName || parsed.brandName,
                      category: newItemForm.category || parsed.category,
                      subcategory: parsed.subcategory,
                      bottleSize: parsed.bottleSize,
                      inCase: parsed.inCase,
                      localItemCode: newItemForm.localItemCode || parsed.localItemCode
                    });
                  }}
                  required
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>

              {/* Brand Name Selection Dropdown (No Manual Entry) */}
              <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b' }}>
                    BRAND NAME (CHOOSE FROM DROPDOWN) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCategorySettingsModal(true)}
                    style={{ background: 'transparent', border: 'none', color: '#3b82f6', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    title="Configure brands, categories and short codes in settings"
                  >
                    ⚙️ + Manage / Add Brands in Settings
                  </button>
                </div>

                <select
                  value={newItemForm.brandName}
                  onChange={(e) => {
                    const val = e.target.value;
                    const matched = brands.find(b => b.name === val);
                    if (matched) {
                      const targetCat = matched.category || newItemForm.category || 'Beer';
                      const validSubs = getSubcategoriesForCategory(targetCat);
                      const targetSub = (matched.subcategory && validSubs.includes(matched.subcategory))
                        ? matched.subcategory
                        : (validSubs[0] || newItemForm.subcategory);

                      const sizeNum = (newItemForm.bottleSize || '').replace(/\D/g, '');
                      const foundScm = scmCodes.find(s => 
                        (s.brandName || '').toUpperCase().includes(matched.name.toUpperCase()) && ((s.size || '').includes(newItemForm.bottleSize) || (s.size || '').includes(sizeNum))
                      );

                      setNewItemForm({
                        ...newItemForm,
                        brandName: matched.name,
                        category: targetCat,
                        subcategory: targetSub,
                        scmCode: foundScm ? foundScm.scmCode : (newItemForm.scmCode || '')
                      });
                    } else {
                      setNewItemForm({ ...newItemForm, brandName: val });
                    }
                  }}
                  required
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}
                >
                  <option value="">-- Choose Brand Name ({brands.length} Brands Available) --</option>
                  {newItemForm.brandName && !brands.some(b => b.name === newItemForm.brandName) && (
                    <option value={newItemForm.brandName}>
                      {newItemForm.brandName}
                    </option>
                  )}
                  {brands.map(b => (
                    <option key={b.id} value={b.name}>
                      {b.name} {b.shortName ? `[${b.shortName}]` : ''} — {b.category} {b.subcategory ? `(${b.subcategory})` : ''}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: 5 }}>
                  * No manual entry: Choose brand from master dropdown. Short code, category &amp; subcategory are linked automatically.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    LIQUOR CATEGORY
                  </label>
                  <select
                    value={newItemForm.category}
                    onChange={(e) => {
                      const newCat = e.target.value;
                      const subs = getSubcategoriesForCategory(newCat);
                      setNewItemForm({
                        ...newItemForm,
                        category: newCat,
                        subcategory: subs[0] || ''
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                    SUBCATEGORY (Fermented / Mild)
                  </label>
                  <select
                    value={newItemForm.subcategory}
                    onChange={(e) => setNewItemForm({ ...newItemForm, subcategory: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {getSubcategoriesForCategory(newItemForm.category).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    BOTTLE SIZE
                  </label>
                  <select
                    value={newItemForm.bottleSize}
                    onChange={(e) => {
                      const selectedSize = e.target.value;
                      const matchedPreset = packSizes.find(p => p.size === selectedSize);
                      const shortCode = getBrandShortName(newItemForm.brandName);
                      setNewItemForm({
                        ...newItemForm,
                        bottleSize: selectedSize,
                        inCase: matchedPreset ? matchedPreset.inCase : newItemForm.inCase,
                        localItemCode: shortCode ? `${shortCode}-${selectedSize.replace(/\D/g, '')}` : newItemForm.localItemCode
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    {packSizes.map(p => (
                      <option key={p.id || p.size} value={p.size}>
                        {p.label || `${p.size} (${p.inCase} Pcs/Case)`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    IN CASE (PACKING)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 12"
                    value={newItemForm.inCase}
                    onChange={(e) => setNewItemForm({ ...newItemForm, inCase: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                  🏛️ STATE EXCISE SCM CODE
                </label>
                <input
                  type="text"
                  list="scm-codes-datalist-new"
                  placeholder="e.g. SCMBR0027088 (Select official SCM code)"
                  value={newItemForm.scmCode}
                  onChange={(e) => setNewItemForm({ ...newItemForm, scmCode: e.target.value.trim().toUpperCase() })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1.5px solid rgba(245, 158, 11, 0.5)',
                    color: '#b45309',
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    fontSize: '0.84rem'
                  }}
                />
                <datalist id="scm-codes-datalist-new">
                  {scmCodes.map(s => (
                    <option key={s.scmCode} value={s.scmCode}>
                      {s.scmCode} — {s.brandName} ({s.size})
                    </option>
                  ))}
                </datalist>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800 }}
                >
                  Save Item Mapping
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CATEGORY & BRAND SETTINGS MODAL ── */}
      {showCategorySettingsModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000,
          padding: '1.5rem'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: 960,
            maxHeight: '92vh',
            overflowY: 'auto',
            padding: '1.5rem',
            boxShadow: '0 25px 50px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Tag size={22} color="#f59e0b" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Liquor Settings: Brand Master &amp; Categories
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCategorySettingsModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '0.35rem 0.65rem' }}
              >
                <X size={16} /> Close
              </button>
            </div>

            <LiquorCategorySettingsComponent />
          </div>
        </div>
      )}
    </div>
  );
}
