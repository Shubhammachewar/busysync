import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Layers, Plus, Trash2, Edit3, Check, X, RotateCcw, 
  Sparkles, Tag, ShieldCheck, ChevronRight, HelpCircle,
  Search, Hash, BookmarkCheck, Package, Box, Database, Save, RefreshCw,
  Building2, ArrowUpDown, ChevronUp, ChevronDown, CheckCircle2, Download, Upload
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
  fetchLiquorSettingsFromDb,
  saveLiquorSettingsToDb
} from '../liquorCategories';
import ScmCodeMappingComponent from './ScmCodeMapping';

export default function LiquorCategorySettingsComponent() {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';

  const [activeTab, setActiveTab] = useState('BRANDS'); // 'BRANDS', 'CATEGORIES', or 'PACK_SIZES'
  const [savingDb, setSavingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState('Loaded from Database');
  const [lastSavedTime, setLastSavedTime] = useState(null);

  // Categories state
  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [subInputs, setSubInputs] = useState({});
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingSub, setEditingSub] = useState(null); // { catId, oldName, newName }

  // Brands state
  const [brands, setBrands] = useState([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [showAddBrandModal, setShowAddBrandModal] = useState(false);
  const [newBrandForm, setNewBrandForm] = useState({
    name: '',
    shortName: '',
    category: 'Beer',
    subcategory: 'Fermented Beer',
    alcoholPercentage: 7.5
  });
  const [editingBrandId, setEditingBrandId] = useState(null);
  const [editBrandData, setEditBrandData] = useState({ name: '', shortName: '', category: '', subcategory: '', alcoholPercentage: 42.8 });
  // Sorting state for Brand Master
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState('asc'); // 'asc' or 'desc'

  // Pack Sizes / Pcs Per Case state
  const [packSizes, setPackSizes] = useState([]);
  const [editingPackId, setEditingPackId] = useState(null);
  const [editPackData, setEditPackData] = useState({ size: '', inCase: 12, label: '' });
  const [showAddPackModal, setShowAddPackModal] = useState(false);
  const [newPackForm, setNewPackForm] = useState({ size: '', inCase: 12, label: '' });

  useEffect(() => {
    // 1. Initial fast load from local cache
    setCategories(loadLiquorCategories(companyKey));
    setBrands(loadLiquorBrands(companyKey));
    setPackSizes(loadLiquorPackSizes(companyKey));

    // 2. Hydrate from permanent backend database
    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((dbData) => {
      if (!isMounted || !dbData) return;
      if (dbData.categories) setCategories(dbData.categories);
      if (dbData.brands) setBrands(dbData.brands);
      if (dbData.packSizes) setPackSizes(dbData.packSizes);
      setDbStatus('Synced with Database');
      if (dbData.updatedAt) {
        setLastSavedTime(new Date(dbData.updatedAt).toLocaleTimeString());
      }
    });

    const handleCatUpdate = (e) => {
      if (e.detail?.categories) setCategories(e.detail.categories);
    };
    const handleBrandUpdate = (e) => {
      if (e.detail?.brands) setBrands(e.detail.brands);
    };
    const handlePackUpdate = (e) => {
      if (e.detail?.packSizes) setPackSizes(e.detail.packSizes);
    };

    window.addEventListener('liquor_categories_updated', handleCatUpdate);
    window.addEventListener('liquor_brands_updated', handleBrandUpdate);
    window.addEventListener('liquor_pack_sizes_updated', handlePackUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('liquor_categories_updated', handleCatUpdate);
      window.removeEventListener('liquor_brands_updated', handleBrandUpdate);
      window.removeEventListener('liquor_pack_sizes_updated', handlePackUpdate);
    };
  }, [companyKey]);

  // Categories Handlers
  const handleAddCategory = (e) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      toast.error('Category name is required');
      return;
    }
    const trimmed = newCatName.trim();
    if (categories.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('This category already exists');
      return;
    }

    const newCat = {
      id: `cat-${Date.now()}`,
      name: trimmed,
      color: '#3b82f6',
      subcategories: []
    };

    const updated = [...categories, newCat];
    setCategories(updated);
    saveLiquorCategories(companyKey, updated);
    setNewCatName('');
    setShowAddCat(false);
    toast.success(`Category "${trimmed}" added!`);
  };

  const handleDeleteCategory = (catId, catName) => {
    if (window.confirm(`Delete category "${catName}" and all its subcategories?`)) {
      const updated = categories.filter(c => c.id !== catId);
      setCategories(updated);
      saveLiquorCategories(companyKey, updated);
      toast.success(`Category "${catName}" removed.`);
    }
  };

  const handleStartEditCat = (cat) => {
    setEditingCatId(cat.id);
    setEditingCatName(cat.name);
  };

  const handleSaveEditCat = (catId) => {
    if (!editingCatName.trim()) return;
    const updated = categories.map(c => 
      c.id === catId ? { ...c, name: editingCatName.trim() } : c
    );
    setCategories(updated);
    saveLiquorCategories(companyKey, updated);
    setEditingCatId(null);
    toast.success('Category updated!');
  };

  const handleAddSubcategory = (catId) => {
    const text = (subInputs[catId] || '').trim();
    if (!text) {
      toast.error('Enter subcategory name');
      return;
    }

    const updated = categories.map(c => {
      if (c.id === catId) {
        if (c.subcategories.some(s => s.toLowerCase() === text.toLowerCase())) {
          toast.error('Subcategory already exists under this category');
          return c;
        }
        return {
          ...c,
          subcategories: [...c.subcategories, text]
        };
      }
      return c;
    });

    setCategories(updated);
    saveLiquorCategories(companyKey, updated);
    setSubInputs({ ...subInputs, [catId]: '' });
    toast.success(`Subcategory "${text}" added!`);
  };

  const handleDeleteSubcategory = (catId, subName) => {
    const updated = categories.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          subcategories: c.subcategories.filter(s => s !== subName)
        };
      }
      return c;
    });

    setCategories(updated);
    saveLiquorCategories(companyKey, updated);
    toast.success(`Subcategory "${subName}" removed.`);
  };

  // Subcategory Change / Rename Handlers
  const handleStartEditSub = (catId, subName) => {
    setEditingSub({ catId, oldName: subName, newName: subName });
  };

  const handleSaveEditSub = () => {
    if (!editingSub || !editingSub.newName.trim()) return;
    const trimmed = editingSub.newName.trim();
    const { catId, oldName } = editingSub;

    if (trimmed === oldName) {
      setEditingSub(null);
      return;
    }

    const updated = categories.map(c => {
      if (c.id === catId) {
        if (c.subcategories.some(s => s.toLowerCase() === trimmed.toLowerCase() && s !== oldName)) {
          toast.error('A subcategory with this name already exists in this category');
          return c;
        }
        return {
          ...c,
          subcategories: c.subcategories.map(s => s === oldName ? trimmed : s)
        };
      }
      return c;
    });

    setCategories(updated);
    saveLiquorCategories(companyKey, updated);

    // Synchronize with Brand Master
    const updatedBrands = brands.map(b => 
      b.subcategory === oldName ? { ...b, subcategory: trimmed } : b
    );
    setBrands(updatedBrands);
    saveLiquorBrands(companyKey, updatedBrands);

    // Synchronize with saved item configurations
    try {
      const itemConfigKey = `busysync_liquor_item_config_${companyKey}`;
      const raw = localStorage.getItem(itemConfigKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        let changed = false;
        Object.keys(parsed).forEach(k => {
          if (parsed[k].subcategory === oldName) {
            parsed[k].subcategory = trimmed;
            changed = true;
          }
        });
        if (changed) localStorage.setItem(itemConfigKey, JSON.stringify(parsed));
      }
    } catch (e) {
      console.warn('Error syncing subcategory rename:', e);
    }

    setEditingSub(null);
    toast.success(`Subcategory changed to "${trimmed}" across all masters!`);
  };

  // Pack Sizes / Pcs Per Case Handlers
  const handleStartEditPack = (pack) => {
    setEditingPackId(pack.id || pack.size);
    setEditPackData({
      size: pack.size,
      inCase: pack.inCase || 12,
      label: pack.label || `${pack.size} (${pack.inCase} Pcs/Case)`
    });
  };

  const handleSaveEditPack = (packId) => {
    const inCaseNum = parseInt(editPackData.inCase);
    if (!inCaseNum || inCaseNum < 1) {
      toast.error('Pcs per case must be at least 1');
      return;
    }
    const cleanSize = editPackData.size.trim().toUpperCase();
    const updated = packSizes.map(p => {
      if ((p.id || p.size) === packId) {
        return {
          ...p,
          size: cleanSize,
          inCase: inCaseNum,
          label: editPackData.label.trim() || `${cleanSize} (${inCaseNum} Pcs/Case)`
        };
      }
      return p;
    });
    setPackSizes(updated);
    saveLiquorPackSizes(companyKey, updated);
    setEditingPackId(null);
    toast.success(`Pack size ${cleanSize} updated to ${inCaseNum} pcs/case!`);
  };

  const handleAddPack = (e) => {
    e.preventDefault();
    if (!newPackForm.size.trim()) {
      toast.error('Bottle size is required (e.g. 750 ML)');
      return;
    }
    const inCaseNum = parseInt(newPackForm.inCase);
    if (!inCaseNum || inCaseNum < 1) {
      toast.error('Pcs per case must be at least 1');
      return;
    }
    const cleanSize = newPackForm.size.trim().toUpperCase();
    if (packSizes.some(p => p.size.toUpperCase() === cleanSize)) {
      toast.error(`Pack size "${cleanSize}" already exists!`);
      return;
    }
    const newPack = {
      id: `size-${Date.now()}`,
      size: cleanSize,
      inCase: inCaseNum,
      label: newPackForm.label.trim() || `${cleanSize} (${inCaseNum} Pcs/Case)`
    };
    const updated = [...packSizes, newPack];
    setPackSizes(updated);
    saveLiquorPackSizes(companyKey, updated);
    setNewPackForm({ size: '', inCase: 12, label: '' });
    setShowAddPackModal(false);
    toast.success(`Pack size ${cleanSize} (${inCaseNum} pcs/case) added!`);
  };

  const handleDeletePack = (packId, size) => {
    if (window.confirm(`Delete bottle pack size "${size}"?`)) {
      const updated = packSizes.filter(p => (p.id || p.size) !== packId);
      setPackSizes(updated);
      saveLiquorPackSizes(companyKey, updated);
      toast.success(`Pack size "${size}" removed.`);
    }
  };

  const handleResetPackSizes = () => {
    if (window.confirm('Reset all Bottle Sizes and Pcs Per Case to standard state excise defaults?')) {
      setPackSizes(DEFAULT_BOTTLE_PACK_SIZES);
      saveLiquorPackSizes(companyKey, DEFAULT_BOTTLE_PACK_SIZES);
      toast.success('Reset to standard excise bottle pack sizes!');
    }
  };

  // Brands Handlers
  const handleAddBrand = (e) => {
    e.preventDefault();
    if (!newBrandForm.name.trim()) {
      toast.error('Brand name is required');
      return;
    }

    const name = newBrandForm.name.trim().toUpperCase();
    let shortName = newBrandForm.shortName.trim().toUpperCase();
    if (!shortName) {
      // Auto generate short name from initials or first word characters
      const words = name.split(/\s+/).filter(Boolean);
      if (words.length > 1) {
        shortName = words.map(w => w[0]).join('').substring(0, 5);
      } else {
        shortName = name.substring(0, 4);
      }
    }

    if (brands.some(b => b.name.toUpperCase() === name)) {
      toast.error(`Brand "${name}" already exists in Brand Master!`);
      return;
    }

    const newBrand = {
      id: `b-${Date.now()}`,
      name,
      shortName,
      category: newBrandForm.category,
      subcategory: newBrandForm.subcategory,
      alcoholPercentage: Number(newBrandForm.alcoholPercentage) || (newBrandForm.category === 'Beer' ? 7.5 : 42.8)
    };

    const updated = [...brands, newBrand];
    setBrands(updated);
    saveLiquorBrands(companyKey, updated);

    setNewBrandForm({
      name: '',
      shortName: '',
      category: 'Beer',
      subcategory: 'Fermented Beer',
      alcoholPercentage: 7.5
    });
    setShowAddBrandModal(false);
    toast.success(`Brand "${name}" (Short code: ${shortName}) configured!`);
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleSaveSortedOrder = () => {
    setBrands(filteredBrands);
    saveLiquorBrands(companyKey, filteredBrands);
    toast.success('Current sort order saved permanently as default brand order!');
  };

  const handleStartEditBrand = (brand) => {
    setEditingBrandId(brand.id);
    setEditBrandData({
      name: brand.name,
      shortName: brand.shortName || '',
      category: brand.category || 'Country Liquor (C.L.)',
      subcategory: brand.subcategory || '',
      alcoholPercentage: brand.alcoholPercentage !== undefined ? brand.alcoholPercentage : (brand.category === 'Beer' ? 7.5 : 42.8)
    });
  };

  const handleSaveEditBrand = (brandId) => {
    if (!editBrandData.name.trim()) return;
    const updated = brands.map(b => 
      b.id === brandId ? {
        ...b,
        name: editBrandData.name.trim().toUpperCase(),
        shortName: (editBrandData.shortName || '').trim().toUpperCase(),
        category: editBrandData.category,
        subcategory: editBrandData.subcategory,
        alcoholPercentage: Number(editBrandData.alcoholPercentage) || b.alcoholPercentage || 42.8
      } : b
    );
    setBrands(updated);
    saveLiquorBrands(companyKey, updated);
    setEditingBrandId(null);
    toast.success('Brand and short code updated!');
  };

  const handleDeleteBrand = (brandId, brandName) => {
    if (window.confirm(`Delete brand "${brandName}" from Brand Master?`)) {
      const updated = brands.filter(b => b.id !== brandId);
      setBrands(updated);
      saveLiquorBrands(companyKey, updated);
      toast.success(`Brand "${brandName}" removed.`);
    }
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset Categories, Brand Master and Case Packing sizes to official State Excise defaults?')) {
      setCategories(DEFAULT_LIQUOR_CATEGORIES);
      saveLiquorCategories(companyKey, DEFAULT_LIQUOR_CATEGORIES);
      setBrands(DEFAULT_LIQUOR_BRANDS);
      saveLiquorBrands(companyKey, DEFAULT_LIQUOR_BRANDS);
      setPackSizes(DEFAULT_BOTTLE_PACK_SIZES);
      saveLiquorPackSizes(companyKey, DEFAULT_BOTTLE_PACK_SIZES);
      toast.success('Reset to standard excise categories, brands, and pack sizes!');
    }
  };

  // Filtered & Sorted brands
  const filteredBrands = useMemo(() => {
    let list = [...brands];
    if (brandSearch.trim()) {
      const q = brandSearch.toLowerCase().trim();
      list = list.filter(b => 
        (b.name && b.name.toLowerCase().includes(q)) || 
        (b.shortName && b.shortName.toLowerCase().includes(q)) ||
        (b.category && b.category.toLowerCase().includes(q)) ||
        (b.subcategory && b.subcategory.toLowerCase().includes(q))
      );
    }

    // Apply sorting
    list.sort((a, b) => {
      let valA = '';
      let valB = '';
      if (sortField === 'name') {
        valA = a.name || '';
        valB = b.name || '';
      } else if (sortField === 'shortName') {
        valA = a.shortName || '';
        valB = b.shortName || '';
      } else if (sortField === 'category') {
        valA = a.category || '';
        valB = b.category || '';
      } else if (sortField === 'subcategory') {
        valA = a.subcategory || '';
        valB = b.subcategory || '';
      } else if (sortField === 'alcoholPercentage') {
        const pA = a.alcoholPercentage !== undefined ? Number(a.alcoholPercentage) : (a.category === 'Beer' ? 7.5 : 42.8);
        const pB = b.alcoholPercentage !== undefined ? Number(b.alcoholPercentage) : (b.category === 'Beer' ? 7.5 : 42.8);
        return sortDirection === 'asc' ? pA - pB : pB - pA;
      } else if (sortField === 'id') {
        valA = a.id || '';
        valB = b.id || '';
      }
      const comp = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? comp : -comp;
    });

    return list;
  }, [brands, brandSearch, sortField, sortDirection]);

  const activeSubcategoriesForNewBrand = useMemo(() => {
    const found = categories.find(c => c.name.toLowerCase() === newBrandForm.category.toLowerCase());
    return found ? found.subcategories : [];
  }, [categories, newBrandForm.category]);

  const handleSaveAllToDatabase = async () => {
    setSavingDb(true);
    const toastId = toast.loading('Saving Liquor Settings, Brand Master, Subcategories & Pack Sizes to Database...');
    try {
      const res = await saveLiquorSettingsToDb(companyKey, {
        categories,
        brands,
        packSizes
      });
      if (res && res.success) {
        setDbStatus('Synced with Database');
        setLastSavedTime(new Date().toLocaleTimeString());
        toast.success('Successfully saved permanently in SQLite database!', { id: toastId });
      } else {
        toast.success('Saved to local cache and sync queued to database.', { id: toastId });
      }
    } catch (e) {
      toast.error('Error saving to database: ' + e.message, { id: toastId });
    } finally {
      setSavingDb(false);
    }
  };

  const handleReloadFromDatabase = async () => {
    const toastId = toast.loading('Reloading fresh settings from database...');
    try {
      const data = await fetchLiquorSettingsFromDb(companyKey);
      if (data && data.success) {
        if (data.categories) setCategories(data.categories);
        if (data.brands) setBrands(data.brands);
        if (data.packSizes) setPackSizes(data.packSizes);
        setDbStatus('Synced with Database');
        if (data.updatedAt) setLastSavedTime(new Date(data.updatedAt).toLocaleTimeString());
        toast.success('Settings reloaded from database!', { id: toastId });
      } else {
        toast.error('Could not reload from database', { id: toastId });
      }
    } catch (e) {
      toast.error('Reload error: ' + e.message, { id: toastId });
    }
  };

  // 1-Click JSON Backup Export
  const handleExportBackup = () => {
    const backupData = {
      version: 1,
      establishment: selectedCompany?.name || 'LIQUOR STORE',
      exportedAt: new Date().toISOString(),
      categories,
      brands,
      packSizes
    };
    const jsonStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', jsonStr);
    dlAnchor.setAttribute('download', `BusySync_Liquor_Master_Backup_${companyKey}_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
    toast.success('Master configuration backup exported successfully!');
  };

  // 1-Click Backup Restore
  const handleImportBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed.categories && Array.isArray(parsed.categories)) {
          setCategories(parsed.categories);
          saveLiquorCategories(companyKey, parsed.categories);
        }
        if (parsed.brands && Array.isArray(parsed.brands)) {
          setBrands(parsed.brands);
          saveLiquorBrands(companyKey, parsed.brands);
        }
        if (parsed.packSizes && Array.isArray(parsed.packSizes)) {
          setPackSizes(parsed.packSizes);
          saveLiquorPackSizes(companyKey, parsed.packSizes);
        }
        await saveLiquorSettingsToDb(companyKey, {
          categories: parsed.categories || categories,
          brands: parsed.brands || brands,
          packSizes: parsed.packSizes || packSizes
        });
        toast.success('Master configuration restored successfully from backup!');
      } catch (err) {
        toast.error('Invalid backup file format: ' + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Banner (System UI) */}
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
              background: 'var(--badge-purple-bg)',
              border: '1px solid rgba(139, 92, 246, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--badge-purple-text)'
            }}>
              <Layers size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Liquor Master Configuration
                </h3>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dbStatus} {lastSavedTime ? `(${lastSavedTime})` : ''}
                </span>
                <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                  {brands.length} BRANDS
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  {packSizes.length} PACK SIZES
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Brand Master, Subcategories, and Bottle Pack Sizes are saved permanently in SQLite database for reuse across reports and item mapping.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleExportBackup}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              title="Export JSON backup of categories, brands and pack sizes"
            >
              <Download size={14} /> Export Backup
            </button>
            <label
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', margin: 0 }}
              title="Restore masters from a previous JSON backup file"
            >
              <Upload size={14} /> Restore Backup
              <input
                type="file"
                accept=".json"
                onChange={handleImportBackup}
                style={{ display: 'none' }}
              />
            </label>
            <button
              type="button"
              onClick={handleReloadFromDatabase}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              title="Reload fresh masters from database"
            >
              <RefreshCw size={14} /> Reload DB
            </button>
            <button
              type="button"
              onClick={handleSaveAllToDatabase}
              disabled={savingDb}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
              title="Save all changes permanently to SQLite database"
            >
              <Save size={14} /> {savingDb ? 'Saving DB...' : 'Save to Database'}
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              title="Reset to default categories and brand master"
            >
              <RotateCcw size={14} /> Reset Defaults
            </button>
          </div>
        </div>
      </div>

      {/* Tabs Switcher: System UI Segmented Navigation */}
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        flexWrap: 'wrap',
        marginBottom: '0.5rem'
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('BRANDS')}
          className={`btn btn-sm ${activeTab === 'BRANDS' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}
        >
          <Tag size={15} /> Brand Master &amp; Short Names
          <span style={{
            fontSize: '0.68rem',
            padding: '0.05rem 0.45rem',
            borderRadius: '999px',
            background: activeTab === 'BRANDS' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
            fontWeight: 700
          }}>
            {brands.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('CATEGORIES')}
          className={`btn btn-sm ${activeTab === 'CATEGORIES' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}
        >
          <Layers size={15} /> Categories &amp; Subcategories
          <span style={{
            fontSize: '0.68rem',
            padding: '0.05rem 0.45rem',
            borderRadius: '999px',
            background: activeTab === 'CATEGORIES' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
            fontWeight: 700
          }}>
            {categories.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('PACK_SIZES')}
          className={`btn btn-sm ${activeTab === 'PACK_SIZES' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}
        >
          <Package size={15} /> Bottle Sizes &amp; Pcs Per Case
          <span style={{
            fontSize: '0.68rem',
            padding: '0.05rem 0.45rem',
            borderRadius: '999px',
            background: activeTab === 'PACK_SIZES' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
            fontWeight: 700
          }}>
            {packSizes.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SCM_MAPPING')}
          className={`btn btn-sm ${activeTab === 'SCM_MAPPING' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}
        >
          <Building2 size={15} /> SCM Code Mapping
          <span style={{
            fontSize: '0.68rem',
            padding: '0.05rem 0.45rem',
            borderRadius: '999px',
            background: activeTab === 'SCM_MAPPING' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
            fontWeight: 700
          }}>
            56
          </span>
        </button>
      </div>

      {/* ── TAB 1: BRAND MASTER & SHORT NAMES ── */}
      {activeTab === 'BRANDS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Controls Bar */}
          <div className="card" style={{
            padding: '0.85rem 1.15rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', flex: 1, minWidth: 280 }}>
              <div style={{ position: 'relative', width: 260 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search Brand or Short Code..."
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.4rem 0.6rem 0.4rem 2rem',
                    fontSize: '0.8rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
              </div>

              {/* Quick Sort Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Sort:
                </span>

                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: sortField === 'name' ? 'rgba(245, 158, 11, 0.18)' : 'var(--bg-primary)',
                    border: `1px solid ${sortField === 'name' ? '#f59e0b' : 'var(--border-subtle)'}`,
                    color: sortField === 'name' ? '#f59e0b' : 'var(--text-secondary)'
                  }}
                  title="Sort by Brand Name"
                >
                  Brand Name {sortField === 'name' && (sortDirection === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                </button>

                <button
                  type="button"
                  onClick={() => handleSort('shortName')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: sortField === 'shortName' ? 'rgba(245, 158, 11, 0.18)' : 'var(--bg-primary)',
                    border: `1px solid ${sortField === 'shortName' ? '#f59e0b' : 'var(--border-subtle)'}`,
                    color: sortField === 'shortName' ? '#f59e0b' : 'var(--text-secondary)'
                  }}
                  title="Sort by Short Name / Code"
                >
                  Short Code {sortField === 'shortName' && (sortDirection === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                </button>

                <button
                  type="button"
                  onClick={() => handleSort('category')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: sortField === 'category' ? 'rgba(59, 130, 246, 0.18)' : 'var(--bg-primary)',
                    border: `1px solid ${sortField === 'category' ? '#3b82f6' : 'var(--border-subtle)'}`,
                    color: sortField === 'category' ? '#3b82f6' : 'var(--text-secondary)'
                  }}
                  title="Sort by Liquor Category"
                >
                  Category {sortField === 'category' && (sortDirection === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                </button>

                <button
                  type="button"
                  onClick={() => handleSort('alcoholPercentage')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: sortField === 'alcoholPercentage' ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-primary)',
                    border: `1px solid ${sortField === 'alcoholPercentage' ? '#10b981' : 'var(--border-subtle)'}`,
                    color: sortField === 'alcoholPercentage' ? '#10b981' : 'var(--text-secondary)'
                  }}
                  title="Sort by Alcohol Strength % (v/v)"
                >
                  Strength % {sortField === 'alcoholPercentage' && (sortDirection === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                </button>

                <button
                  type="button"
                  onClick={handleSaveSortedOrder}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: 'var(--bg-primary)',
                    border: '1px dashed var(--border-subtle)',
                    color: 'var(--text-secondary)'
                  }}
                  title="Save current sorted order as default"
                >
                  <Save size={12} /> Save Order
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                {filteredBrands.length} Brand{filteredBrands.length === 1 ? '' : 's'}
              </span>

              <button
                type="button"
                onClick={() => setShowAddBrandModal(true)}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.82rem',
                  padding: '0.5rem 0.95rem',
                  background: '#f59e0b',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 800
                }}
              >
                <Plus size={15} /> + Add New Brand
              </button>
            </div>
          </div>

          {/* Brands Table */}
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
                    <th 
                      onClick={() => handleSort('id')}
                      style={{ padding: '0.75rem 0.9rem', fontWeight: 800, width: 60, cursor: 'pointer', userSelect: 'none' }}
                      title="Sort by original order"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span>#</span>
                        {sortField === 'id' ? (sortDirection === 'asc' ? <ChevronUp size={12} color="#f59e0b" /> : <ChevronDown size={12} color="#f59e0b" />) : <ArrowUpDown size={11} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('name')}
                      style={{ 
                        padding: '0.75rem 0.9rem', 
                        fontWeight: 800, 
                        minWidth: 200, 
                        color: sortField === 'name' ? '#f59e0b' : 'var(--text-primary)', 
                        cursor: 'pointer', 
                        userSelect: 'none' 
                      }}
                      title="Click to sort by Brand Name (A-Z / Z-A)"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span>Brand Name</span>
                        {sortField === 'name' ? (sortDirection === 'asc' ? <ChevronUp size={13} color="#f59e0b" /> : <ChevronDown size={13} color="#f59e0b" />) : <ArrowUpDown size={12} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('shortName')}
                      style={{ 
                        padding: '0.75rem 0.9rem', 
                        fontWeight: 800, 
                        width: 155, 
                        color: '#f59e0b', 
                        cursor: 'pointer', 
                        userSelect: 'none' 
                      }}
                      title="Click to sort by Short Name / Code"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span>Short Name / Code</span>
                        {sortField === 'shortName' ? (sortDirection === 'asc' ? <ChevronUp size={13} color="#f59e0b" /> : <ChevronDown size={13} color="#f59e0b" />) : <ArrowUpDown size={12} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('category')}
                      style={{ 
                        padding: '0.75rem 0.9rem', 
                        fontWeight: 800, 
                        minWidth: 160, 
                        color: sortField === 'category' ? '#3b82f6' : 'var(--text-primary)', 
                        cursor: 'pointer', 
                        userSelect: 'none' 
                      }}
                      title="Click to sort by Category"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span>Liquor Category</span>
                        {sortField === 'category' ? (sortDirection === 'asc' ? <ChevronUp size={13} color="#3b82f6" /> : <ChevronDown size={13} color="#3b82f6" />) : <ArrowUpDown size={12} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('subcategory')}
                      style={{ 
                        padding: '0.75rem 0.9rem', 
                        fontWeight: 800, 
                        minWidth: 160, 
                        color: sortField === 'subcategory' ? '#3b82f6' : 'var(--text-primary)', 
                        cursor: 'pointer', 
                        userSelect: 'none' 
                      }}
                      title="Click to sort by Subcategory"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span>Subcategory</span>
                        {sortField === 'subcategory' ? (sortDirection === 'asc' ? <ChevronUp size={13} color="#3b82f6" /> : <ChevronDown size={13} color="#3b82f6" />) : <ArrowUpDown size={12} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('alcoholPercentage')}
                      style={{ 
                        padding: '0.75rem 0.9rem', 
                        fontWeight: 800, 
                        minWidth: 130, 
                        color: sortField === 'alcoholPercentage' ? '#10b981' : 'var(--text-primary)', 
                        cursor: 'pointer', 
                        userSelect: 'none' 
                      }}
                      title="Click to sort by Alcohol Strength % (v/v)"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span>Alcohol % (v/v)</span>
                        {sortField === 'alcoholPercentage' ? (sortDirection === 'asc' ? <ChevronUp size={13} color="#10b981" /> : <ChevronDown size={13} color="#10b981" />) : <ArrowUpDown size={12} style={{ opacity: 0.35 }} />}
                      </div>
                    </th>
                    <th style={{ padding: '0.75rem 0.9rem', fontWeight: 800, textAlign: 'right', width: 110 }}>
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredBrands.map((b, idx) => (
                    <tr
                      key={b.id}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'
                      }}
                    >
                      <td style={{ padding: '0.65rem 0.9rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                        {idx + 1}
                      </td>

                      {/* Brand Name */}
                      <td style={{ padding: '0.65rem 0.9rem' }}>
                        {editingBrandId === b.id ? (
                          <input
                            type="text"
                            value={editBrandData.name}
                            onChange={(e) => setEditBrandData({ ...editBrandData, name: e.target.value })}
                            style={{
                              padding: '0.35rem 0.55rem',
                              borderRadius: '0.35rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: '0.82rem',
                              fontWeight: 800,
                              width: '100%'
                            }}
                          />
                        ) : (
                          <div style={{ fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <Tag size={13} color="#f59e0b" />
                            {b.name}
                          </div>
                        )}
                      </td>

                      {/* Short Name */}
                      <td style={{ padding: '0.65rem 0.9rem' }}>
                        {editingBrandId === b.id ? (
                          <input
                            type="text"
                            value={editBrandData.shortName}
                            onChange={(e) => setEditBrandData({ ...editBrandData, shortName: e.target.value })}
                            placeholder="e.g. VDB / KF"
                            style={{
                              padding: '0.35rem 0.55rem',
                              borderRadius: '0.35rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              color: '#f59e0b',
                              fontSize: '0.82rem',
                              fontWeight: 800,
                              fontFamily: 'monospace',
                              width: '100px'
                            }}
                          />
                        ) : (
                          <code style={{
                            background: 'rgba(245, 158, 11, 0.12)',
                            color: '#f59e0b',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            fontWeight: 800,
                            fontSize: '0.78rem'
                          }}>
                            {b.shortName || '-'}
                          </code>
                        )}
                      </td>

                      {/* Category */}
                      <td style={{ padding: '0.65rem 0.9rem' }}>
                        {editingBrandId === b.id ? (
                          <select
                            value={editBrandData.category}
                            onChange={(e) => {
                              const newCat = e.target.value;
                              const found = categories.find(c => c.name.toLowerCase() === newCat.toLowerCase());
                              setEditBrandData({
                                ...editBrandData,
                                category: newCat,
                                subcategory: (found && found.subcategories[0]) || ''
                              });
                            }}
                            style={{
                              padding: '0.35rem 0.5rem',
                              borderRadius: '0.35rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: '0.78rem'
                            }}
                          >
                            {categories.map(c => (
                              <option key={c.id} value={c.name}>{c.name}</option>
                            ))}
                          </select>
                        ) : (
                          <span style={{
                            display: 'inline-block',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)'
                          }}>
                            {b.category || 'Country Liquor (C.L.)'}
                          </span>
                        )}
                      </td>

                      {/* Subcategory */}
                      <td style={{ padding: '0.65rem 0.9rem' }}>
                        {editingBrandId === b.id ? (
                          <select
                            value={editBrandData.subcategory}
                            onChange={(e) => setEditBrandData({ ...editBrandData, subcategory: e.target.value })}
                            style={{
                              padding: '0.35rem 0.5rem',
                              borderRadius: '0.35rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: '0.78rem'
                            }}
                          >
                            <option value="">-- Select Subcategory --</option>
                            {(categories.find(c => c.name.toLowerCase() === editBrandData.category.toLowerCase())?.subcategories || []).map(s => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                            {editBrandData.subcategory && !(categories.find(c => c.name.toLowerCase() === editBrandData.category.toLowerCase())?.subcategories || []).includes(editBrandData.subcategory) && (
                              <option value={editBrandData.subcategory}>{editBrandData.subcategory}</option>
                            )}
                          </select>
                        ) : (
                          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {b.subcategory || '-'}
                          </span>
                        )}
                      </td>

                      {/* Alcohol Strength % (v/v) */}
                      <td style={{ padding: '0.65rem 0.9rem' }}>
                        {editingBrandId === b.id ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              value={editBrandData.alcoholPercentage}
                              onChange={(e) => setEditBrandData({ ...editBrandData, alcoholPercentage: e.target.value })}
                              placeholder="e.g. 42.8"
                              style={{
                                padding: '0.35rem 0.45rem',
                                borderRadius: '0.35rem',
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-subtle)',
                                color: '#10b981',
                                fontSize: '0.8rem',
                                fontWeight: 800,
                                fontFamily: 'monospace',
                                width: '70px'
                              }}
                            />
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>%</span>
                          </div>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            background: 'rgba(16, 185, 129, 0.1)',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                            color: '#10b981'
                          }}>
                            {b.alcoholPercentage !== undefined ? b.alcoholPercentage : (b.category === 'Beer' ? 7.5 : 42.8)}% v/v
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>
                        {editingBrandId === b.id ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            <button
                              type="button"
                              onClick={() => handleSaveEditBrand(b.id)}
                              style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', padding: 2 }}
                              title="Save Changes"
                            >
                              <Check size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBrandId(null)}
                              style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 2 }}
                              title="Cancel"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            <button
                              type="button"
                              onClick={() => handleStartEditBrand(b)}
                              style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2 }}
                              title="Edit Brand & Short Name"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBrand(b.id, b.name)}
                              style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 2 }}
                              title="Delete Brand"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: CATEGORIES & SUBCATEGORIES ── */}
      {activeTab === 'CATEGORIES' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setShowAddCat(true)}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.5rem 0.95rem', background: '#3b82f6', border: 'none', color: '#fff' }}
            >
              <Plus size={15} /> + Add New Category
            </button>
          </div>

          {/* Add Category Drawer */}
          {showAddCat && (
            <div className="card" style={{
              padding: '1.25rem',
              background: 'var(--bg-elevated)',
              border: '1.5px solid #3b82f6',
              borderRadius: '0.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  + Create New Liquor Category
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddCat(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleAddCategory} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="e.g. Craft Beer / Draught Beer / Fortified Liqueur..."
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  autoFocus
                  style={{
                    flex: 1,
                    minWidth: 260,
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem', fontWeight: 800 }}
                >
                  Add Category
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCat(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
              </form>
            </div>
          )}

          {/* Categories Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.15rem' }}>
            {categories.map((cat) => {
              const isBeer = cat.name.toLowerCase() === 'beer';
              const subCount = cat.subcategories.length;

              return (
                <div
                  key={cat.id}
                  className="card"
                  style={{
                    padding: '1.25rem',
                    background: 'var(--bg-elevated)',
                    border: isBeer ? '2px solid #f59e0b' : '1px solid var(--border-subtle)',
                    borderRadius: '0.85rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem',
                    boxShadow: isBeer ? '0 4px 18px rgba(245, 158, 11, 0.15)' : 'none'
                  }}
                >
                  {/* Category Header */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
                      <div style={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        background: cat.color || '#3b82f6'
                      }} />
                      {editingCatId === cat.id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flex: 1 }}>
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            style={{
                              padding: '0.3rem 0.5rem',
                              borderRadius: '0.3rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              fontSize: '0.85rem',
                              color: 'var(--text-primary)'
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditCat(cat.id)}
                            style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer' }}
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {cat.name}
                          </h4>
                          {isBeer && (
                            <span style={{
                              background: '#f59e0b22',
                              color: '#f59e0b',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '0.1rem 0.4rem',
                              borderRadius: '3px'
                            }}>
                              FERMENTED / MILD
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', background: 'var(--bg-primary)', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                        {subCount} Subcategories
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartEditCat(cat)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '2px' }}
                        title="Rename Category"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id, cat.name)}
                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                        title="Delete Category"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Subcategories Chips */}
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
                      Subcategories ({cat.name}):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', minHeight: 36 }}>
                      {cat.subcategories.length === 0 ? (
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                          No subcategories defined yet. Add one below.
                        </span>
                      ) : (
                        cat.subcategories.map((sub) => {
                          const isHighlighted = (sub === 'Fermented Beer' || sub === 'Mild Beer');
                          const isEditingThisSub = editingSub && editingSub.catId === cat.id && editingSub.oldName === sub;

                          if (isEditingThisSub) {
                            return (
                              <div
                                key={sub}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  padding: '0.15rem 0.4rem',
                                  borderRadius: '0.45rem',
                                  background: 'var(--bg-primary)',
                                  border: '1.5px solid #3b82f6'
                                }}
                              >
                                <input
                                  type="text"
                                  value={editingSub.newName}
                                  onChange={(e) => setEditingSub({ ...editingSub, newName: e.target.value })}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveEditSub();
                                    } else if (e.key === 'Escape') {
                                      setEditingSub(null);
                                    }
                                  }}
                                  autoFocus
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    color: 'var(--text-primary)',
                                    width: 140,
                                    outline: 'none'
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveEditSub}
                                  style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', padding: 1 }}
                                  title="Save subcategory rename"
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSub(null)}
                                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 1 }}
                                  title="Cancel"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={sub}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.25rem 0.65rem',
                                borderRadius: '0.5rem',
                                background: isHighlighted ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-primary)',
                                border: isHighlighted ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid var(--border-subtle)',
                                color: isHighlighted ? '#f59e0b' : 'var(--text-primary)',
                                fontSize: '0.78rem',
                                fontWeight: isHighlighted ? 800 : 600
                              }}
                            >
                              <Tag size={11} color={isHighlighted ? '#f59e0b' : 'var(--text-tertiary)'} />
                              <span>{sub}</span>
                              <button
                                type="button"
                                onClick={() => handleStartEditSub(cat.id, sub)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-tertiary)',
                                  cursor: 'pointer',
                                  padding: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  marginLeft: 2
                                }}
                                title="Change / Rename subcategory"
                              >
                                <Edit3 size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubcategory(cat.id, sub)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-tertiary)',
                                  cursor: 'pointer',
                                  padding: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  marginLeft: 2
                                }}
                                title="Remove subcategory"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Add Subcategory Input Form */}
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px dashed var(--border-subtle)' }}>
                    <input
                      type="text"
                      placeholder={isBeer ? "e.g. Fermented Beer / Mild Beer..." : `+ Add subcategory to ${cat.name}...`}
                      value={subInputs[cat.id] || ''}
                      onChange={(e) => setSubInputs({ ...subInputs, [cat.id]: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubcategory(cat.id);
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '0.4rem 0.6rem',
                        borderRadius: '0.4rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSubcategory(cat.id)}
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '0.4rem 0.75rem', fontSize: '0.76rem', fontWeight: 700 }}
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 3: BOTTLE SIZES & PCS PER CASE ── */}
      {activeTab === 'PACK_SIZES' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Controls Bar */}
          <div className="card" style={{
            padding: '1rem 1.25rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={18} color="#10b981" />
                <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Bottle Capacities &amp; Pcs Per Case Configuration
                </h4>
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Configure how many pieces/bottles make a full carton case (e.g. 750 ML = 12 pcs, 180 ML = 48 pcs, 650 ML = 12 pcs).
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={handleResetPackSizes}
                className="btn btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', padding: '0.5rem 0.85rem' }}
                title="Restore default state excise case sizes"
              >
                <RotateCcw size={14} /> Restore Standard Cases
              </button>
              <button
                type="button"
                onClick={() => setShowAddPackModal(true)}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.8rem',
                  padding: '0.5rem 1rem',
                  background: '#10b981',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 800
                }}
              >
                <Plus size={15} /> + Add Bottle Pack Size
              </button>
            </div>
          </div>

          {/* Pack Sizes Table */}
          <div className="card" style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.75rem',
            overflow: 'hidden'
          }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 800, color: 'var(--text-secondary)', width: 140 }}>BOTTLE SIZE</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#10b981', width: 200 }}>PCS PER CASE (CASE PACK)</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 800, color: 'var(--text-secondary)' }}>PACKAGING LABEL / NOTES</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 800, color: 'var(--text-secondary)', width: 180 }}>EXCISE BULK LITRES</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 800, color: 'var(--text-secondary)', textAlign: 'right', width: 120 }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {packSizes.map((pack) => {
                    const packKey = pack.id || pack.size;
                    const isEditing = editingPackId === packKey;
                    const numSize = parseInt(pack.size.replace(/\D/g, '')) || 0;
                    const blPerCase = ((numSize * (pack.inCase || 1)) / 1000).toFixed(2);

                    return (
                      <tr key={packKey} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        {/* Bottle Size */}
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 800 }}>
                          {isEditing ? (
                            <input
                              type="text"
                              value={editPackData.size}
                              onChange={(e) => setEditPackData({ ...editPackData, size: e.target.value })}
                              style={{
                                width: '100%',
                                padding: '0.35rem 0.5rem',
                                borderRadius: '0.35rem',
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-primary)',
                                fontSize: '0.8rem',
                                fontWeight: 800
                              }}
                            />
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.6rem',
                              borderRadius: '0.4rem',
                              background: 'rgba(59, 130, 246, 0.1)',
                              color: '#3b82f6',
                              fontWeight: 800,
                              fontFamily: 'monospace'
                            }}>
                              {pack.size}
                            </span>
                          )}
                        </td>

                        {/* Pcs Per Case */}
                        <td style={{ padding: '0.75rem 1rem' }}>
                          {isEditing ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <input
                                type="number"
                                min="1"
                                max="500"
                                value={editPackData.inCase}
                                onChange={(e) => setEditPackData({ ...editPackData, inCase: e.target.value })}
                                autoFocus
                                style={{
                                  width: 80,
                                  padding: '0.35rem 0.5rem',
                                  borderRadius: '0.35rem',
                                  background: 'var(--bg-primary)',
                                  border: '1.5px solid #10b981',
                                  color: '#10b981',
                                  fontSize: '0.85rem',
                                  fontWeight: 800
                                }}
                              />
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Pcs / Case</span>
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              padding: '0.25rem 0.65rem',
                              borderRadius: '0.45rem',
                              background: 'rgba(16, 185, 129, 0.12)',
                              border: '1px solid rgba(16, 185, 129, 0.3)',
                              color: '#10b981',
                              fontWeight: 800,
                              fontSize: '0.84rem'
                            }}>
                              📦 {pack.inCase} Pcs / Case
                            </span>
                          )}
                        </td>

                        {/* Label */}
                        <td style={{ padding: '0.75rem 1rem' }}>
                          {isEditing ? (
                            <input
                              type="text"
                              value={editPackData.label}
                              onChange={(e) => setEditPackData({ ...editPackData, label: e.target.value })}
                              placeholder="e.g. Quart - 12 Pcs/Case"
                              style={{
                                width: '100%',
                                padding: '0.35rem 0.55rem',
                                borderRadius: '0.35rem',
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-primary)',
                                fontSize: '0.8rem'
                              }}
                            />
                          ) : (
                            <span style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.8rem' }}>
                              {pack.label || `${pack.size} (${pack.inCase} Pcs/Case)`}
                            </span>
                          )}
                        </td>

                        {/* Bulk Litres */}
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                            {blPerCase} BL / Case
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          {isEditing ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                              <button
                                type="button"
                                onClick={() => handleSaveEditPack(packKey)}
                                style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', padding: 2 }}
                                title="Save changes"
                              >
                                <Check size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPackId(null)}
                                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 2 }}
                                title="Cancel"
                              >
                                <X size={17} />
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                              <button
                                type="button"
                                onClick={() => handleStartEditPack(pack)}
                                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2 }}
                                title="Change Pcs Per Case"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePack(packKey, pack.size)}
                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 2 }}
                                title="Delete Pack Size"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: STATE EXCISE SCM CODE MAPPING ── */}
      {activeTab === 'SCM_MAPPING' && (
        <ScmCodeMappingComponent />
      )}

      {/* ── MODAL: ADD BOTTLE PACK SIZE & PCS PER CASE ── */}
      {showAddPackModal && (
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
          zIndex: 10001,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 480,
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
                <Package size={18} color="#10b981" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Add Bottle Size &amp; Pcs Per Case
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPackModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddPack} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    BOTTLE SIZE (ML) *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 275 ML or 2000 ML"
                    value={newPackForm.size}
                    onChange={(e) => setNewPackForm({ ...newPackForm, size: e.target.value })}
                    required
                    autoFocus
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      fontWeight: 700
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#10b981', marginBottom: 4 }}>
                    PCS PER CASE *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    placeholder="e.g. 12, 24, 48"
                    value={newPackForm.inCase}
                    onChange={(e) => setNewPackForm({ ...newPackForm, inCase: e.target.value })}
                    required
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1.5px solid #10b981',
                      color: '#10b981',
                      fontSize: '0.84rem',
                      fontWeight: 800
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  PACKAGING DESCRIPTION / LABEL
                </label>
                <input
                  type="text"
                  placeholder="e.g. 275 ML (RTD Breezer - 24 Pcs/Case)"
                  value={newPackForm.label}
                  onChange={(e) => setNewPackForm({ ...newPackForm, label: e.target.value })}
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddPackModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800, background: '#10b981', border: 'none', color: '#fff' }}
                >
                  Save Pack Size
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD NEW BRAND ── */}
      {showAddBrandModal && (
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
          zIndex: 10001,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 540,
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
                <Plus size={18} color="#f59e0b" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Add Brand to Master Catalog
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBrandModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddBrand} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    BRAND NAME *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TUBORG / OLD MONK / BREEZER"
                    value={newBrandForm.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      const words = val.trim().split(/\s+/).filter(Boolean);
                      const autoShort = words.length > 1 ? words.map(w => w[0]).join('').substring(0, 5) : val.substring(0, 4);
                      setNewBrandForm(prev => ({
                        ...prev,
                        name: val,
                        shortName: prev.shortNameEdited ? prev.shortName : autoShort.toUpperCase()
                      }));
                    }}
                    required
                    autoFocus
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

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                    SHORT CODE / ABBR.
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TBG / KF / BP"
                    value={newBrandForm.shortName}
                    onChange={(e) => setNewBrandForm(prev => ({ ...prev, shortName: e.target.value.toUpperCase(), shortNameEdited: true }))}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: '#f59e0b',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      fontFamily: 'monospace'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    DEFAULT CATEGORY
                  </label>
                  <select
                    value={newBrandForm.category}
                    onChange={(e) => {
                      const newCat = e.target.value;
                      const found = categories.find(c => c.name.toLowerCase() === newCat.toLowerCase());
                      const defaultAlc = newCat.toLowerCase().includes('beer') ? 7.5 : (newCat.toLowerCase().includes('wine') ? 12.0 : 42.8);
                      setNewBrandForm({
                        ...newBrandForm,
                        category: newCat,
                        subcategory: (found && found.subcategories[0]) || '',
                        alcoholPercentage: defaultAlc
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
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    DEFAULT SUBCATEGORY
                  </label>
                  <select
                    value={newBrandForm.subcategory}
                    onChange={(e) => setNewBrandForm({ ...newBrandForm, subcategory: e.target.value })}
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
                    {activeSubcategoriesForNewBrand.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Alcohol % (v/v) & Proof Strength */}
              <div style={{
                padding: '0.75rem',
                borderRadius: '0.5rem',
                background: 'rgba(16, 185, 129, 0.05)',
                border: '1px solid rgba(16, 185, 129, 0.2)'
              }}>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#10b981', marginBottom: 4 }}>
                  ALCOHOL % (V/V) &bull; PROOF STRENGTH (PL CALCULATION)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      placeholder="e.g. 42.8"
                      value={newBrandForm.alcoholPercentage}
                      onChange={(e) => setNewBrandForm(prev => ({ ...prev, alcoholPercentage: e.target.value }))}
                      style={{
                        width: '90px',
                        padding: '0.45rem',
                        borderRadius: '0.4rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        fontFamily: 'monospace'
                      }}
                    />
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#10b981' }}>% v/v</span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setNewBrandForm(prev => ({ ...prev, alcoholPercentage: 42.8 }))}
                      style={{
                        fontSize: '0.7rem',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '0.3rem',
                        background: Number(newBrandForm.alcoholPercentage) === 42.8 ? 'rgba(16, 185, 129, 0.25)' : 'var(--bg-primary)',
                        border: `1px solid ${Number(newBrandForm.alcoholPercentage) === 42.8 ? '#10b981' : 'var(--border-subtle)'}`,
                        color: Number(newBrandForm.alcoholPercentage) === 42.8 ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontWeight: 700
                      }}
                    >
                      42.8% (Spirits / 25° U.P.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewBrandForm(prev => ({ ...prev, alcoholPercentage: 7.5 }))}
                      style={{
                        fontSize: '0.7rem',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '0.3rem',
                        background: Number(newBrandForm.alcoholPercentage) === 7.5 ? 'rgba(16, 185, 129, 0.25)' : 'var(--bg-primary)',
                        border: `1px solid ${Number(newBrandForm.alcoholPercentage) === 7.5 ? '#10b981' : 'var(--border-subtle)'}`,
                        color: Number(newBrandForm.alcoholPercentage) === 7.5 ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontWeight: 700
                      }}
                    >
                      7.5% (Strong Beer)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewBrandForm(prev => ({ ...prev, alcoholPercentage: 5.0 }))}
                      style={{
                        fontSize: '0.7rem',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '0.3rem',
                        background: Number(newBrandForm.alcoholPercentage) === 5.0 ? 'rgba(16, 185, 129, 0.25)' : 'var(--bg-primary)',
                        border: `1px solid ${Number(newBrandForm.alcoholPercentage) === 5.0 ? '#10b981' : 'var(--border-subtle)'}`,
                        color: Number(newBrandForm.alcoholPercentage) === 5.0 ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontWeight: 700
                      }}
                    >
                      5.0% (Mild Beer)
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddBrandModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800, background: '#f59e0b', border: 'none', color: '#fff' }}
                >
                  Save Brand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
