import React, { useState, useEffect, useMemo } from 'react';
import { 
  Database, 
  MapPin, 
  Layers, 
  Building2, 
  Gem, 
  Plus, 
  CheckCircle2, 
  Edit3, 
  Trash2,
  Eye,
  RefreshCw,
  Search,
  Percent,
  X,
  FileText,
  ArrowLeft,
  Globe,
  Navigation,
  FolderTree,
  Clock
} from 'lucide-react';
import { api } from '../services/api.js';
import { canDo } from '../utils/permissions.js';
import RowActionsMenu from './RowActionsMenu.jsx';
import { DEFAULT_GEO_LOCATIONS, setCachedGeoLocations } from '../utils/geoLocations.js';

export default function MastersView({ 
  subModule = 'branches',
  locations = [],
  schemes = [],
  associates = [],
  jewels = [],
  authUser = null,
  onRefreshMasters
}) {
  const canCreateMaster = canDo(authUser, 'masters', 'create');
  const canEditMaster = canDo(authUser, 'masters', 'edit');
  const canDeleteMaster = canDo(authUser, 'masters', 'delete');

  const normalizeTab = (sub) => {
    if (sub === 'locations' || sub === 'branches') return 'branches';
    if (sub === 'geo_locations' || sub === 'locations_master') return 'geo_locations';
    return sub || 'branches';
  };

  const [activeTab, setActiveTab] = useState(normalizeTab(subModule));

  useEffect(() => {
    if (subModule) {
      setActiveTab(normalizeTab(subModule));
    }
  }, [subModule]);

  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [viewingItem, setViewingItem] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Geographical Locations Master State (State -> District -> City -> Taluk)
  const [geoData, setGeoData] = useState(DEFAULT_GEO_LOCATIONS);
  const [geoActiveLevel, setGeoActiveLevel] = useState('all'); // 'all' | 'states' | 'districts' | 'cities' | 'taluks'
  const [geoSelectedState, setGeoSelectedState] = useState('TN');
  const [geoSelectedDistrict, setGeoSelectedDistrict] = useState('TN-CHN');
  const [geoSelectedCity, setGeoSelectedCity] = useState('CITY-CHN');
  const [geoSearch, setGeoSearch] = useState('');
  const [showGeoModal, setShowGeoModal] = useState(false);
  const [editingGeoItem, setEditingGeoItem] = useState(null);
  const [geoForm, setGeoForm] = useState({
    level: 'districts',
    name: '',
    code: '',
    state_id: 'TN',
    state_name: 'Tamil Nadu',
    district_id: 'TN-CHN',
    city_id: 'CITY-CHN'
  });

  const loadGeoLocations = async () => {
    try {
      const data = await api.getGeoLocations();
      if (data && data.states && Array.isArray(data.states)) {
        setGeoData(data);
        setCachedGeoLocations(data);
      }
    } catch (err) {
      console.warn('Using default geo locations hierarchy:', err.message);
    }
  };

  useEffect(() => {
    loadGeoLocations();
  }, []);

  // Forms
  const [locForm, setLocForm] = useState({
    location_name: '',
    location_type: 'branch',
    address: '',
    city: 'Chennai',
    phone: '',
    in_charge: ''
  });

  const defaultMonthlyRates = (months = 3, baseRate = 1.5) =>
    Array.from({ length: Math.max(1, Number(months) || 1) }, (_, idx) => {
      const mRate = Number((Number(baseRate) + idx * 0.25).toFixed(2));
      return {
        month: idx + 1,
        rate_monthly: mRate,
        rate_annual: Number((mRate * 12).toFixed(2))
      };
    });

  const [schemeForm, setSchemeForm] = useState({
    scheme_name: '',
    scheme_code: '',
    scheme_mode: 'single', // 'single' | 'monthly' | 'slab'
    tenure_months: 12,
    total_dues: 12,
    interest_rate_monthly: '1.5',
    interest_rate_annual: '18',
    min_days: 7,
    max_days: 365,
    overdue_penalty_rate: 2.0,
    calc_type: 'Simple Interest',
    slab_days: 15,
    within_slab_calc: 'day_wise', // 'day_wise' | 'half_month' | 'full_month'
    beyond_slab_calc: 'full_month', // 'full_month' | 'day_wise' | 'next_slab'
    interest_rounding: 'nearest_1', // 'none' | 'nearest_1' | 'nearest_10' | 'nearest_100'
    finish_month: 12,
    finish_month_after_int_pct: '',
    monthly_rates: [
      { month: 1, rate_monthly: 1.0, rate_annual: 12.0 },
      { month: 2, rate_monthly: 1.25, rate_annual: 15.0 },
      { month: 3, rate_monthly: 1.5, rate_annual: 18.0 }
    ],
    slab_config: [
      { from_month: 1, to_month: 3, rate_pm: 1.0, rate_pa: 12.0 },
      { from_month: 4, to_month: 6, rate_pm: 1.5, rate_pa: 18.0 },
      { from_month: 7, to_month: 12, rate_pm: 2.0, rate_pa: 24.0 }
    ],
    description: ''
  });

  const [assocForm, setAssocForm] = useState({
    name: '',
    institution_type: 'commercial_bank',
    branch: '',
    ifsc_code: '',
    contact_person: '',
    phone: '',
    email: '',
    base_interest_rate_pa: '8.5',
    max_credit_limit: '10000000'
  });

  const [jewelForm, setJewelForm] = useState({
    category: 'Gold',
    item_name: '',
    standard_purity: '22K (916)',
    deduction_rule: 'Actual Stone Deduction',
    description: ''
  });

  // Open Create
  const handleOpenCreate = () => {
    if (activeTab === 'geo_locations') {
      setEditingGeoItem(null);
      setGeoForm({
        level: geoActiveLevel !== 'all' ? geoActiveLevel : 'districts',
        name: '',
        code: '',
        state_id: geoSelectedState || 'TN',
        state_name: geoData.states.find(s => s.id === geoSelectedState)?.name || 'Tamil Nadu',
        district_id: geoSelectedDistrict || 'TN-CHN',
        city_id: geoSelectedCity || 'CITY-CHN'
      });
      setShowGeoModal(true);
      return;
    }

    setEditingItem(null);
    if (activeTab === 'locations' || activeTab === 'branches') {
      setLocForm({ location_name: '', location_type: 'branch', address: '', city: 'Chennai', phone: '', in_charge: '' });
    } else if (activeTab === 'schemes') {
      setSchemeForm({
        scheme_name: '',
        scheme_code: '',
        scheme_mode: 'single',
        tenure_months: 12,
        total_dues: 12,
        interest_rate_monthly: '1.5',
        interest_rate_annual: '18',
        min_days: 7,
        max_days: 365,
        overdue_penalty_rate: 2.0,
        calc_type: 'Simple Interest',
        slab_days: 15,
        within_slab_calc: 'day_wise',
        beyond_slab_calc: 'full_month',
        interest_rounding: 'nearest_1',
        finish_month: 12,
        finish_month_after_int_pct: '',
        monthly_rates: [
          { month: 1, rate_monthly: 1.0, rate_annual: 12.0 },
          { month: 2, rate_monthly: 1.25, rate_annual: 15.0 },
          { month: 3, rate_monthly: 1.5, rate_annual: 18.0 }
        ],
        slab_config: [
          { from_month: 1, to_month: 3, rate_pm: 1.0, rate_pa: 12.0 },
          { from_month: 4, to_month: 6, rate_pm: 1.5, rate_pa: 18.0 },
          { from_month: 7, to_month: 12, rate_pm: 2.0, rate_pa: 24.0 }
        ],
        description: ''
      });
    } else if (activeTab === 'associates') {
      setAssocForm({ name: '', institution_type: 'commercial_bank', branch: '', ifsc_code: '', contact_person: '', phone: '', email: '', base_interest_rate_pa: '8.5', max_credit_limit: '10000000' });
    } else {
      setJewelForm({ category: 'Gold', item_name: '', standard_purity: '22K (916)', deduction_rule: 'Actual Stone Deduction', description: '' });
    }
    setShowModal(true);
  };

  // Open Edit
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    if (activeTab === 'locations' || activeTab === 'branches') {
      setLocForm({
        location_name: item.location_name || '',
        location_type: item.location_type || 'branch',
        address: item.address || '',
        city: item.city || 'Chennai',
        phone: item.phone || '',
        in_charge: item.in_charge || ''
      });
    } else if (activeTab === 'schemes') {
      const detectedMode =
        item.scheme_mode ||
        (Array.isArray(item.monthly_rates) && item.monthly_rates.length > 0
          ? 'monthly'
          : Array.isArray(item.slab_config) && item.slab_config.length > 0
            ? 'slab'
            : 'single');
      setSchemeForm({
        scheme_name: item.scheme_name || '',
        scheme_code: item.scheme_code || '',
        scheme_mode: detectedMode,
        tenure_months: item.tenure_months || item.max_tenure_months || 12,
        total_dues: item.total_dues || item.tenure_months || 12,
        interest_rate_monthly: item.interest_rate_monthly || '1.5',
        interest_rate_annual: item.interest_rate_annual || '18',
        min_days: item.min_days || 7,
        max_days: item.max_days || 365,
        overdue_penalty_rate: item.overdue_penalty_rate || 2.0,
        calc_type: item.calc_type || 'Simple Interest',
        slab_days: item.slab_days !== undefined ? item.slab_days : 15,
        within_slab_calc: item.within_slab_calc || 'day_wise',
        beyond_slab_calc: item.beyond_slab_calc || 'full_month',
        interest_rounding: item.interest_rounding || 'nearest_1',
        finish_month: item.finish_month || item.tenure_months || item.max_tenure_months || 12,
        finish_month_after_int_pct:
          item.finish_month_after_int_pct !== undefined && Number(item.finish_month_after_int_pct) > 0
            ? String(item.finish_month_after_int_pct)
            : '',
        monthly_rates:
          Array.isArray(item.monthly_rates) && item.monthly_rates.length > 0
            ? item.monthly_rates
            : defaultMonthlyRates(item.tenure_months || 3, Number(item.interest_rate_monthly || 1.25)),
        slab_config:
          Array.isArray(item.slab_config) && item.slab_config.length > 0
            ? item.slab_config
            : [
                { from_month: 1, to_month: 3, rate_pm: 1.0, rate_pa: 12.0 },
                { from_month: 4, to_month: 6, rate_pm: 1.5, rate_pa: 18.0 },
                { from_month: 7, to_month: 12, rate_pm: 2.0, rate_pa: 24.0 }
              ],
        description: item.description || ''
      });
    } else if (activeTab === 'associates') {
      setAssocForm({
        name: item.name || '',
        institution_type: item.institution_type || 'commercial_bank',
        branch: item.branch || '',
        ifsc_code: item.ifsc_code || '',
        contact_person: item.contact_person || '',
        phone: item.phone || '',
        email: item.email || '',
        base_interest_rate_pa: item.base_interest_rate_pa || '8.5',
        max_credit_limit: item.max_credit_limit || '10000000'
      });
    } else {
      setJewelForm({
        category: item.category || 'Gold',
        item_name: item.item_name || '',
        standard_purity: item.standard_purity || '22K (916)',
        deduction_rule: item.deduction_rule || 'Actual Stone Deduction',
        description: item.description || ''
      });
    }
    setShowModal(true);
  };

  // Open View
  const handleOpenView = (item) => {
    setViewingItem(item);
  };

  // Delete Handlers
  const handleDeleteItem = async (id, name) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
      if (activeTab === 'locations' || activeTab === 'branches') await api.deleteLocation(id);
      else if (activeTab === 'schemes') await api.deleteScheme(id);
      else if (activeTab === 'associates') await api.deleteAssociate(id);
      else if (activeTab === 'jewels') await api.deleteJewel(id);
      
      if (viewingItem?.id === id) setViewingItem(null);
      if (onRefreshMasters) onRefreshMasters();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    }
  };

  // Geo Location Handlers
  const handleOpenEditGeo = (item) => {
    setEditingGeoItem(item);
    setGeoForm({
      level: item._level || 'districts',
      name: item.name || '',
      code: item.code || '',
      state_id: item.state_id || 'TN',
      state_name: item.state_name || 'Tamil Nadu',
      district_id: item.district_id || 'TN-CHN',
      city_id: item.city_id || 'CITY-CHN'
    });
    setShowGeoModal(true);
  };

  const handleDeleteGeoItem = async (item) => {
    if (!confirm(`Are you sure you want to delete "${item.name}" from ${item._level}?`)) return;
    try {
      await api.deleteGeoLocation(item._level, item.id);
      setGeoData(prev => {
        const next = {
          ...prev,
          [item._level]: (prev[item._level] || []).filter(x => x.id !== item.id)
        };
        setCachedGeoLocations(next);
        return next;
      });
    } catch (err) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleSaveGeoItem = async (e) => {
    e.preventDefault();
    const entity = geoForm.level;
    const payload = {
      name: geoForm.name.trim(),
      ...(geoForm.code ? { code: geoForm.code.trim().toUpperCase() } : {}),
      ...(entity !== 'states' ? { state_id: geoForm.state_id, state_name: geoData.states.find(s => s.id === geoForm.state_id)?.name || 'Tamil Nadu' } : {}),
      ...(entity === 'cities' || entity === 'taluks' ? { district_id: geoForm.district_id } : {}),
      ...(entity === 'taluks' ? { city_id: geoForm.city_id } : {})
    };

    try {
      if (editingGeoItem) {
        await api.updateGeoLocation(entity, editingGeoItem.id, payload);
        setGeoData(prev => {
          const next = {
            ...prev,
            [entity]: (prev[entity] || []).map(x => x.id === editingGeoItem.id ? { ...x, ...payload } : x)
          };
          setCachedGeoLocations(next);
          return next;
        });
      } else {
        const created = await api.createGeoLocation(entity, payload);
        setGeoData(prev => {
          const next = {
            ...prev,
            [entity]: [...(prev[entity] || []), created]
          };
          setCachedGeoLocations(next);
          return next;
        });
      }
      setShowGeoModal(false);
      setEditingGeoItem(null);
    } catch (err) {
      alert('Failed to save location: ' + err.message);
    }
  };

  // Submit Handler for Create & Edit
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (activeTab === 'locations' || activeTab === 'branches') {
        if (editingItem) {
          await api.updateLocation(editingItem.id, locForm);
        } else {
          await api.createLocation(locForm);
        }
      } else if (activeTab === 'schemes') {
        const mode = schemeForm.scheme_mode || 'single';
        const baseMonthly =
          mode === 'monthly' && schemeForm.monthly_rates.length > 0
            ? Number(schemeForm.monthly_rates[0].rate_monthly || 1.5)
            : mode === 'slab' && schemeForm.slab_config.length > 0
              ? Number(schemeForm.slab_config[0].rate_pm || 1.5)
              : Number(schemeForm.interest_rate_monthly || 1.5);

        const payload = {
          ...schemeForm,
          scheme_mode: mode,
          calc_type:
            mode === 'monthly'
              ? 'Monthly Dynamic'
              : mode === 'slab'
                ? 'Slab Based'
                : schemeForm.calc_type || 'Simple Interest',
          tenure_months:
            mode === 'monthly'
              ? schemeForm.monthly_rates.length
              : Number(schemeForm.tenure_months || 12),
          total_dues:
            mode === 'monthly'
              ? schemeForm.monthly_rates.length
              : Number(schemeForm.total_dues || schemeForm.tenure_months || 12),
          interest_rate_monthly: baseMonthly,
          interest_rate_annual:
            mode === 'single'
              ? Number(schemeForm.interest_rate_annual || (baseMonthly * 12).toFixed(2))
              : Number((baseMonthly * 12).toFixed(2)),
          monthly_rates: mode === 'monthly' ? schemeForm.monthly_rates : [],
          slab_config: mode === 'slab' ? schemeForm.slab_config : null,
          slab_days: Number(schemeForm.slab_days || 15),
          within_slab_calc: schemeForm.within_slab_calc || 'day_wise',
          beyond_slab_calc: schemeForm.beyond_slab_calc || 'full_month',
          interest_rounding: schemeForm.interest_rounding || 'nearest_1',
          finish_month: schemeForm.finish_month ? Number(schemeForm.finish_month) : Number(schemeForm.tenure_months || 12),
          finish_month_after_int_pct: Number(schemeForm.finish_month_after_int_pct || 0)
        };

        if (editingItem) {
          await api.updateScheme(editingItem.id, payload);
        } else {
          await api.createScheme(payload);
        }
      } else if (activeTab === 'associates') {
        if (editingItem) {
          await api.updateAssociate(editingItem.id, assocForm);
        } else {
          await api.createAssociate(assocForm);
        }
      } else if (activeTab === 'jewels') {
        if (editingItem) {
          await api.updateJewel(editingItem.id, jewelForm);
        } else {
          await api.createJewel(jewelForm);
        }
      }

      setShowModal(false);
      setEditingItem(null);
      if (onRefreshMasters) onRefreshMasters();
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const masterMeta = {
    branches: {
      badge: 'BRANCH MASTER',
      title: 'Branch Master',
      subtitle: 'Manage shop branches, regional vault hubs, and safe warehouse capacities.'
    },
    locations: {
      badge: 'BRANCH MASTER',
      title: 'Branch Master',
      subtitle: 'Manage shop branches, regional vault hubs, and safe warehouse capacities.'
    },
    geo_locations: {
      badge: 'LOCATIONS MASTER',
      title: 'Locations Master',
      subtitle: 'Manage cascading administrative locations: State -> District -> City -> Taluk (Area is free-text).'
    },
    schemes: {
      badge: 'SCHEME MASTER',
      title: 'Scheme Master',
      subtitle: 'Configure gold loan interest rates, minimum billing days, tenure, and slab rules.'
    },
    associates: {
      badge: 'ASSOCIATE MASTER',
      title: 'Associate Master (Repledge Tie-up)',
      subtitle: 'Manage partner commercial banks and NBFCs for gold packet repledge refinancing.'
    },
    jewels: {
      badge: 'JEWEL MASTER',
      title: 'Jewel Master',
      subtitle: 'Maintain standardized gold, silver, and ornament types with purity and deduction rules.'
    }
  }[activeTab] || {
    badge: 'BRANCH MASTER',
    title: 'Branch Master',
    subtitle: 'Manage shop branches, regional vault hubs, and safe warehouse capacities.'
  };

  const displayedGeoList = useMemo(() => {
    let list = [];
    const q = (geoSearch || '').toLowerCase();

    if (geoActiveLevel === 'all' || geoActiveLevel === 'states') {
      const states = (geoData.states || []).map(s => ({
        ...s,
        _level: 'states',
        _parent: 'National (India)'
      }));
      list.push(...states);
    }

    if (geoActiveLevel === 'all' || geoActiveLevel === 'districts') {
      const districts = (geoData.districts || [])
        .filter(d => geoSelectedState === 'all' || d.state_id === geoSelectedState)
        .map(d => ({
          ...d,
          _level: 'districts',
          _parent: `State: ${d.state_name || d.state_id}`
        }));
      list.push(...districts);
    }

    if (geoActiveLevel === 'all' || geoActiveLevel === 'cities') {
      const cities = (geoData.cities || [])
        .filter(c => (geoSelectedState === 'all' || c.state_id === geoSelectedState) && (geoSelectedDistrict === 'all' || c.district_id === geoSelectedDistrict))
        .map(c => {
          const parentDist = (geoData.districts || []).find(d => d.id === c.district_id);
          return {
            ...c,
            _level: 'cities',
            _parent: `District: ${parentDist?.name || c.district_id}`
          };
        });
      list.push(...cities);
    }

    if (geoActiveLevel === 'all' || geoActiveLevel === 'taluks') {
      const taluks = (geoData.taluks || [])
        .filter(t => (geoSelectedState === 'all' || t.state_id === geoSelectedState) && (geoSelectedDistrict === 'all' || t.district_id === geoSelectedDistrict) && (geoSelectedCity === 'all' || t.city_id === geoSelectedCity))
        .map(t => {
          const parentCity = (geoData.cities || []).find(c => c.id === t.city_id);
          return {
            ...t,
            _level: 'taluks',
            _parent: `City: ${parentCity?.name || t.city_id}`
          };
        });
      list.push(...taluks);
    }

    if (q) {
      list = list.filter(item =>
        item.name?.toLowerCase().includes(q) ||
        item.id?.toLowerCase().includes(q) ||
        item.code?.toLowerCase().includes(q) ||
        item._parent?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [geoData, geoActiveLevel, geoSelectedState, geoSelectedDistrict, geoSelectedCity, geoSearch]);

  return (
    <div className="space-y-6">
      {/* Clean Header Banner with Top Create Button Only */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {masterMeta.badge}
            </span>
            <span className="text-slate-500 text-xs">MRT Gold Master Setup</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            {masterMeta.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {masterMeta.subtitle}
          </p>
        </div>

        {/* Standard Top Create Button */}
        {canCreateMaster && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all hover:scale-[1.01] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create {activeTab === 'branches' || activeTab === 'locations' ? 'Branch' : activeTab === 'geo_locations' ? 'Location' : activeTab === 'schemes' ? 'Scheme' : activeTab === 'associates' ? 'Associate Bank' : 'Jewel Item'}</span>
          </button>
        )}
      </div>

      {/* 1. BRANCH MASTER TAB (BRANCHES & WAREHOUSES) */}
      {(activeTab === 'locations' || activeTab === 'branches') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">Branch & Warehouse Registry</h3>
            <span className="text-xs text-slate-500 font-mono">Found {locations.length} branches</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Location Code</th>
                  <th className="p-3">Branch / Warehouse Name</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Address & City</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">In-Charge</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {locations.map(loc => (
                  <tr key={loc.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-amber-900">{loc.location_code}</td>
                    <td className="p-3 font-bold text-slate-900">{loc.location_name}</td>
                    <td className="p-3 capitalize">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {loc.location_type?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">{loc.address}, {loc.city}</td>
                    <td className="p-3 font-mono">{loc.phone}</td>
                    <td className="p-3 font-medium text-slate-800">{loc.in_charge}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active
                      </span>
                    </td>
                    {/* Standardized Actions Column (RowActionsMenu with ONLY View, Edit, Delete) */}
                    <td className="p-3 text-center">
                      <RowActionsMenu
                        onView={() => handleOpenView(loc)}
                        onEdit={canEditMaster ? () => handleOpenEdit(loc) : null}
                        onDelete={canDeleteMaster ? () => handleDeleteItem(loc.id, loc.location_name) : null}
                        viewTitle={`View ${loc.location_name} details`}
                        editTitle={`Edit ${loc.location_name}`}
                        deleteTitle={`Delete ${loc.location_name}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 1B. LOCATIONS MASTER TAB (CASCADING GEOGRAPHICAL LOCATIONS) */}
      {(activeTab === 'geo_locations' || activeTab === 'locations_master') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5">
          {/* Cascading Explanation & Quick Stats */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-amber-50/80 border border-blue-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-white border border-blue-200 shadow-xs text-blue-700 shrink-0 mt-0.5">
                <FolderTree className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <span>Cascading Geographical Hierarchy</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                    State → District → City → Taluk
                  </span>
                </h4>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                  Configures the dependent address dropdowns across <span className="font-bold text-slate-800">Customer Registration</span> and <span className="font-bold text-slate-800">Gold Loan Entry</span>.
                  Selecting a State automatically filters Districts; selecting a District filters Cities; selecting a City filters Taluks. <span className="font-bold text-amber-800">Area</span> is a free-text manual input field.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                {geoData.states?.length || 0} States
              </span>
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                {geoData.districts?.length || 0} Districts
              </span>
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                {geoData.cities?.length || 0} Cities
              </span>
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                {geoData.taluks?.length || 0} Taluks
              </span>
            </div>
          </div>

          {/* Level Filter Tabs & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold">
              {[
                { id: 'all', label: `All Locations (${(geoData.states?.length || 0) + (geoData.districts?.length || 0) + (geoData.cities?.length || 0) + (geoData.taluks?.length || 0)})` },
                { id: 'states', label: `States (${geoData.states?.length || 0})` },
                { id: 'districts', label: `Districts (${geoData.districts?.length || 0})` },
                { id: 'cities', label: `Cities (${geoData.cities?.length || 0})` },
                { id: 'taluks', label: `Taluks (${geoData.taluks?.length || 0})` }
              ].map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setGeoActiveLevel(lvl.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    geoActiveLevel === lvl.id
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search state, district, city, taluk..."
                value={geoSearch}
                onChange={(e) => setGeoSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Interactive Cascading Filter Preview */}
          <div className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                Filter By State
              </label>
              <select
                value={geoSelectedState}
                onChange={(e) => {
                  setGeoSelectedState(e.target.value);
                  const firstDist = (geoData.districts || []).find(d => d.state_id === e.target.value)?.id || 'all';
                  setGeoSelectedDistrict(firstDist);
                  const firstCity = (geoData.cities || []).find(c => c.district_id === firstDist)?.id || 'all';
                  setGeoSelectedCity(firstCity);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All States</option>
                {(geoData.states || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code || s.id})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                Filter By District
              </label>
              <select
                value={geoSelectedDistrict}
                onChange={(e) => {
                  setGeoSelectedDistrict(e.target.value);
                  const firstCity = (geoData.cities || []).find(c => c.district_id === e.target.value)?.id || 'all';
                  setGeoSelectedCity(firstCity);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Districts</option>
                {(geoData.districts || [])
                  .filter(d => geoSelectedState === 'all' || d.state_id === geoSelectedState)
                  .map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.state_name || d.state_id})</option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                Filter By City
              </label>
              <select
                value={geoSelectedCity}
                onChange={(e) => setGeoSelectedCity(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Cities</option>
                {(geoData.cities || [])
                  .filter(c => (geoSelectedDistrict === 'all' || c.district_id === geoSelectedDistrict) && (geoSelectedState === 'all' || c.state_id === geoSelectedState))
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
              </select>
            </div>
          </div>

          {/* Locations Registry Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Level / Type</th>
                  <th className="p-3">Location Name</th>
                  <th className="p-3">Parent Geography</th>
                  <th className="p-3">Code / ID</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {displayedGeoList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-400">
                      No matching locations found for current filters.
                    </td>
                  </tr>
                ) : (
                  displayedGeoList.map((item) => (
                    <tr key={`${item._level}-${item.id}`} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                          item._level === 'states'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : item._level === 'districts'
                              ? 'bg-blue-50 text-blue-900 border-blue-200'
                              : item._level === 'cities'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-purple-50 text-purple-900 border-purple-200'
                        }`}>
                          {item._level.slice(0, -1)}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-slate-900">{item.name}</td>
                      <td className="p-3 text-slate-600">
                        {item._parent || 'India'}
                      </td>
                      <td className="p-3 font-mono font-semibold text-slate-700">{item.code || item.id}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <RowActionsMenu
                          onView={() => handleOpenView(item)}
                          onEdit={canEditMaster ? () => handleOpenEditGeo(item) : null}
                          onDelete={canDeleteMaster ? () => handleDeleteGeoItem(item) : null}
                          viewTitle={`View ${item.name} details`}
                          editTitle={`Edit ${item.name}`}
                          deleteTitle={`Delete ${item.name}`}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. SCHEMES MASTER TAB (STANDARDIZED LIST VIEW TABLE) */}
      {activeTab === 'schemes' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">Interest Calculation Schemes</h3>
            <span className="text-xs text-slate-500 font-mono">Total {schemes.length} Schemes Active</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Scheme Code</th>
                  <th className="p-3">Scheme Name</th>
                  <th className="p-3">Scheme Mode</th>
                  <th className="p-3">Tenure / Dues</th>
                  <th className="p-3">Rate Structure</th>
                  <th className="p-3">Slab &amp; Post-Slab Rule</th>
                  <th className="p-3 text-right">Overdue Penalty</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {schemes.map(s => {
                  const mode =
                    s.scheme_mode ||
                    (Array.isArray(s.monthly_rates) && s.monthly_rates.length > 0
                      ? 'monthly'
                      : Array.isArray(s.slab_config) && s.slab_config.length > 0
                        ? 'slab'
                        : 'single');
                  return (
                  <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-amber-900">{s.scheme_code}</td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 block">{s.scheme_name}</span>
                      <span className="text-[11px] text-slate-500 block max-w-xs truncate">
                        {s.description || 'Standard Pawn Scheme'}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded font-mono text-[10px] font-bold border ${
                          mode === 'monthly'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : mode === 'slab'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        {mode === 'monthly' ? 'Monthly Dynamic' : mode === 'slab' ? 'Slab / Tiered' : 'Single Scheme'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-800 font-semibold">
                      {s.tenure_months || s.max_tenure_months || 12} Months
                      <span className="block text-[10px] text-slate-500">
                        {s.total_dues || s.tenure_months || 12} Total Dues
                      </span>
                    </td>
                    <td className="p-3 font-mono">
                      {mode === 'monthly' && Array.isArray(s.monthly_rates) && s.monthly_rates.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {s.monthly_rates.slice(0, 4).map((mr) => (
                            <span
                              key={mr.month}
                              className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200 text-[10px] font-bold"
                            >
                              M{mr.month}: {mr.rate_monthly}%
                            </span>
                          ))}
                          {s.monthly_rates.length > 4 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                              +{s.monthly_rates.length - 4} mos
                            </span>
                          )}
                        </div>
                      ) : mode === 'slab' && Array.isArray(s.slab_config) && s.slab_config.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {s.slab_config.map((sl, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-bold"
                            >
                              M{sl.from_month}-{sl.to_month}: {sl.rate_pm}%/mo
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <span className="font-bold text-amber-800 block">
                            {s.interest_rate_monthly}% / mo
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {s.interest_rate_annual}% p.a.
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-[11px]">
                      <div className="font-semibold text-slate-800">
                        Slab: <strong>{s.slab_days !== undefined ? s.slab_days : 15} Days</strong>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        &le;{s.slab_days !== undefined ? s.slab_days : 15}d: {s.within_slab_calc === 'half_month' ? 'Half Month' : s.within_slab_calc === 'full_month' ? 'Full Month' : 'Day-wise'} &bull; &gt;{s.slab_days !== undefined ? s.slab_days : 15}d: {s.beyond_slab_calc === 'day_wise' ? 'Day-wise' : s.beyond_slab_calc === 'next_slab' ? 'Next Slab' : 'Full Month'}
                      </div>
                      <div className="text-[10px] text-amber-800 font-mono">
                        Rounding: {s.interest_rounding === 'none' ? 'None' : s.interest_rounding === 'nearest_10' ? '₹10' : s.interest_rounding === 'nearest_100' ? '₹100' : '₹1'}
                      </div>
                      {Number(s.finish_month_after_int_pct || 0) > 0 && (
                        <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-800 font-mono">
                          After M{s.finish_month || s.tenure_months || 12}: {Number(s.finish_month_after_int_pct).toFixed(2)}%/mo
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono text-red-600 font-semibold">
                      +{s.overdue_penalty_rate}% p.a.
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active
                      </span>
                    </td>
                    {/* Standardized Actions Column (RowActionsMenu with ONLY View, Edit, Delete) */}
                    <td className="p-3 text-center">
                      <RowActionsMenu
                        onView={() => handleOpenView(s)}
                        onEdit={canEditMaster ? () => handleOpenEdit(s) : null}
                        onDelete={canDeleteMaster ? () => handleDeleteItem(s.id, s.scheme_name) : null}
                        viewTitle={`View ${s.scheme_name} details`}
                        editTitle={`Edit ${s.scheme_name}`}
                        deleteTitle={`Delete ${s.scheme_name}`}
                      />
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. ASSOCIATES MASTER TAB (STANDARD LIST VIEW) */}
      {activeTab === 'associates' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">Commercial Bank & NBFC Repledge Partners</h3>
            <span className="text-xs text-slate-500 font-mono">Total {associates.length} Associates Registered</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Associate Code</th>
                  <th className="p-3">Bank / Institution Name</th>
                  <th className="p-3">Branch & IFSC</th>
                  <th className="p-3">Contact Person & Mobile</th>
                  <th className="p-3 font-mono">Base Refinance Rate</th>
                  <th className="p-3 text-right">Credit Limit</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {associates.map(assoc => (
                  <tr key={assoc.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-blue-900">{assoc.associate_code}</td>
                    <td className="p-3 font-bold text-slate-900">
                      {assoc.name}
                      <span className="block text-[10px] text-slate-500 uppercase">{assoc.institution_type?.replace('_', ' ')}</span>
                    </td>
                    <td className="p-3 text-slate-600">
                      <span>{assoc.branch}</span>
                      <span className="block font-mono text-[10px] text-slate-500">IFSC: {assoc.ifsc_code}</span>
                    </td>
                    <td className="p-3">
                      <span className="font-medium text-slate-800">{assoc.contact_person}</span>
                      <span className="block font-mono text-[10px] text-slate-500">{assoc.phone}</span>
                    </td>
                    <td className="p-3 font-mono font-bold text-amber-900">
                      {assoc.base_interest_rate_pa}% p.a.
                    </td>
                    <td className="p-3 text-right font-mono text-slate-800 font-semibold">
                      ₹{Number(assoc.max_credit_limit).toLocaleString()}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active Tie-up
                      </span>
                    </td>
                    {/* Standardized Actions Column (RowActionsMenu with ONLY View, Edit, Delete) */}
                    <td className="p-3 text-center">
                      <RowActionsMenu
                        onView={() => handleOpenView(assoc)}
                        onEdit={canEditMaster ? () => handleOpenEdit(assoc) : null}
                        onDelete={canDeleteMaster ? () => handleDeleteItem(assoc.id, assoc.name) : null}
                        viewTitle={`View ${assoc.name} details`}
                        editTitle={`Edit ${assoc.name}`}
                        deleteTitle={`Delete ${assoc.name}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. JEWEL MASTER TAB (STANDARD LIST VIEW) */}
      {activeTab === 'jewels' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">Jewelry Item Classification & Purity Standard</h3>
            <span className="text-xs text-slate-500 font-mono">Total {jewels.length} Jewel Types Configured</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                  <th className="p-3">Item Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Standard Karat Purity</th>
                  <th className="p-3">Deduction Rule</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {jewels.map(j => (
                  <tr key={j.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-bold text-slate-900">{j.item_name}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {j.category}
                      </span>
                    </td>
                    <td className="p-3 font-mono font-semibold text-slate-800">{j.standard_purity}</td>
                    <td className="p-3 text-slate-600">{j.deduction_rule}</td>
                    <td className="p-3 text-slate-500">{j.description || '-'}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active
                      </span>
                    </td>
                    {/* Standardized Actions Column (RowActionsMenu with ONLY View, Edit, Delete) */}
                    <td className="p-3 text-center">
                      <RowActionsMenu
                        onView={() => handleOpenView(j)}
                        onEdit={canEditMaster ? () => handleOpenEdit(j) : null}
                        onDelete={canDeleteMaster ? () => handleDeleteItem(j.id, j.item_name) : null}
                        viewTitle={`View ${j.item_name} details`}
                        editTitle={`Edit ${j.item_name}`}
                        deleteTitle={`Delete ${j.item_name}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW ITEM MODAL */}
      {viewingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className={`bg-white border border-slate-200 rounded-2xl w-full p-6 shadow-2xl space-y-4 ${activeTab === 'schemes' ? 'max-w-4xl' : 'max-w-md'}`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-600" />
                <h3 className="font-extrabold text-base text-slate-900">
                  {viewingItem.location_name || viewingItem.scheme_name || viewingItem.name || viewingItem.item_name}
                </h3>
              </div>
              <button onClick={() => setViewingItem(null)} className="text-slate-400 hover:text-slate-700 p-1">✕</button>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs max-h-[60vh] overflow-y-auto">
              {Object.entries(viewingItem)
                .filter(([k]) => !['id', 'monthly_rates', 'slab_config'].includes(k))
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
                    <span className="capitalize text-slate-500 font-semibold">{k.replace(/_/g, ' ')}:</span>
                    <span className="font-mono font-bold text-slate-800 text-right">{String(v ?? '—')}</span>
                  </div>
                ))}

              {Array.isArray(viewingItem.monthly_rates) && viewingItem.monthly_rates.length > 0 && (
                <div className="pt-2 mt-2 border-t border-slate-200 space-y-1.5">
                  <span className="text-[11px] font-extrabold uppercase text-blue-900 block">
                    Dynamic Month-by-Month Interest Schedule
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {viewingItem.monthly_rates.map((mr) => (
                      <div
                        key={mr.month}
                        className="flex justify-between px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 font-mono text-[11px]"
                      >
                        <span className="font-bold text-slate-700">Month {mr.month}:</span>
                        <span className="font-extrabold text-blue-900">
                          {mr.rate_monthly}%/mo ({mr.rate_annual}% p.a.)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(viewingItem.slab_config) && viewingItem.slab_config.length > 0 && (
                <div className="pt-2 mt-2 border-t border-slate-200 space-y-1.5">
                  <span className="text-[11px] font-extrabold uppercase text-purple-900 block">
                    Multi-Slab Tiered Interest Schedule
                  </span>
                  <div className="space-y-1">
                    {viewingItem.slab_config.map((sl, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between px-2.5 py-1.5 rounded-lg bg-white border border-purple-200 font-mono text-[11px]"
                      >
                        <span className="font-bold text-slate-700">
                          Month {sl.from_month} to Month {sl.to_month}:
                        </span>
                        <span className="font-extrabold text-purple-900">
                          {sl.rate_pm}%/mo ({sl.rate_pa}% p.a.)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MASTER MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div
            className={`bg-white border border-slate-200 rounded-2xl w-full shadow-2xl flex flex-col overflow-hidden my-auto ${
              activeTab === 'schemes'
                ? 'max-w-6xl max-h-[94vh] p-0'
                : 'max-w-lg p-6 space-y-4'
            }`}
          >
            <div
              className={`flex items-center justify-between ${
                activeTab === 'schemes'
                  ? 'px-5 py-3.5 bg-[#0B1B3B] text-white border-b border-blue-900/60 shrink-0'
                  : 'pb-3 border-b border-slate-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    activeTab === 'schemes'
                      ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                  title="Return to Masters List"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to List</span>
                </button>
                <div>
                  <h3 className={`font-extrabold text-base ${activeTab === 'schemes' ? 'text-white' : 'text-slate-900'}`}>
                    {editingItem ? 'Edit' : 'Create'} {(activeTab === 'locations' || activeTab === 'branches') ? 'Branch Master' : activeTab === 'schemes' ? 'Scheme Master' : activeTab === 'associates' ? 'Associate Bank Master' : 'Jewel Master Item'}
                  </h3>
                  {activeTab === 'schemes' && (
                    <p className="text-[11px] text-blue-200/80 hidden sm:block">
                      Landscape configuration for Interest Flow, 15-Day Slab, Finish Month Step-Up, and Rounding &amp; Charges
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'schemes'
                    ? 'text-blue-200 hover:text-white hover:bg-white/10'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                ✕
              </button>
            </div>

            {/* Branch / Location Form */}
            {(activeTab === 'locations' || activeTab === 'branches') && (
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch / Location Name *</label>
                  <input
                    type="text"
                    value={locForm.location_name}
                    onChange={(e) => setLocForm({ ...locForm, location_name: e.target.value })}
                    placeholder="e.g. Guindy Sub-Branch"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Address *</label>
                  <textarea
                    value={locForm.address}
                    onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
                    rows={2}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">City *</label>
                    <input
                      type="text"
                      value={locForm.city}
                      onChange={(e) => setLocForm({ ...locForm, city: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Phone *</label>
                    <input
                      type="text"
                      value={locForm.phone}
                      onChange={(e) => setLocForm({ ...locForm, phone: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">In-Charge</label>
                  <input
                    type="text"
                    value={locForm.in_charge}
                    onChange={(e) => setLocForm({ ...locForm, in_charge: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                    {editingItem ? 'Update Branch' : 'Save Branch'}
                  </button>
                </div>
              </form>
            )}

            {/* Scheme Form (Landscape Multi-Column Tenure & Interest Configuration) */}
            {activeTab === 'schemes' && (() => {
              const effMonthlyRate =
                schemeForm.scheme_mode === 'monthly' && schemeForm.monthly_rates.length > 0
                  ? Number(schemeForm.monthly_rates[0].rate_monthly || 1.5)
                  : schemeForm.scheme_mode === 'slab' && schemeForm.slab_config.length > 0
                    ? Number(schemeForm.slab_config[0].rate_pm || 1.5)
                    : Number(schemeForm.interest_rate_monthly || 1.5);
              const effAnnualRate = (effMonthlyRate * 12).toFixed(2);
              const effFinishMonth = Number(schemeForm.finish_month || schemeForm.tenure_months || 12);
              const effAfterPct = Number(schemeForm.finish_month_after_int_pct || 0);
              const effDues =
                schemeForm.scheme_mode === 'monthly'
                  ? schemeForm.monthly_rates.length
                  : Number(schemeForm.total_dues || schemeForm.tenure_months || 12);

              return (
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs bg-slate-50/70">
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                    {/* Top Horizontal Identity & Mode Selector Strip */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
                      <div className="lg:col-span-5">
                        <label className="block font-bold text-slate-700 text-[11px] mb-1.5">
                          Scheme Type / Interest Flow *
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'single', title: 'Single Scheme', desc: 'Fixed Rate' },
                            { id: 'monthly', title: 'Monthly', desc: 'M1, M2, M3...' },
                            { id: 'slab', title: 'Slab / Tiered', desc: 'From–To Mos' }
                          ].map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                setSchemeForm((prev) => ({
                                  ...prev,
                                  scheme_mode: m.id,
                                  calc_type:
                                    m.id === 'monthly'
                                      ? 'Monthly Dynamic'
                                      : m.id === 'slab'
                                        ? 'Slab Based'
                                        : 'Simple Interest'
                                }))
                              }
                              className={`text-left px-2.5 py-2 rounded-xl border transition-all cursor-pointer ${
                                schemeForm.scheme_mode === m.id
                                  ? 'bg-amber-50 border-amber-500 text-amber-950 shadow-2xs ring-1 ring-amber-400'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <span className="font-extrabold block text-[11px] leading-tight">{m.title}</span>
                              <span className="text-[10px] opacity-80 block mt-0.5 truncate">{m.desc}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-5">
                        <label className="block font-bold text-slate-700 text-[11px] mb-1.5">
                          Scheme Name *
                        </label>
                        <input
                          type="text"
                          value={schemeForm.scheme_name}
                          onChange={(e) => setSchemeForm({ ...schemeForm, scheme_name: e.target.value })}
                          placeholder="e.g. Gold Flexi Step-Up 6M"
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:bg-white focus:border-amber-500 focus:outline-none"
                          required
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block font-bold text-slate-700 text-[11px] mb-1.5">
                          Scheme Code
                        </label>
                        <input
                          type="text"
                          value={schemeForm.scheme_code}
                          onChange={(e) => setSchemeForm({ ...schemeForm, scheme_code: e.target.value })}
                          placeholder="Auto"
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* 3-Column Landscape Configuration Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 items-start">
                      {/* COLUMN 1: Basic Info & Rate / Slab Schedule (5 cols on xl) */}
                      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
                        {/* MODE 1: SINGLE SCHEME */}
                        {schemeForm.scheme_mode === 'single' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                              <div>
                                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                                  Rate &amp; Tenure Rules (Single Scheme)
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  Fixed dues count and flat monthly interest percentage.
                                </p>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Total Dues *</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="60"
                                  value={schemeForm.total_dues}
                                  onChange={(e) =>
                                    setSchemeForm({
                                      ...schemeForm,
                                      total_dues: e.target.value,
                                      tenure_months: e.target.value
                                    })
                                  }
                                  className="w-full bg-amber-50/40 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                                  required
                                />
                              </div>
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Tenure (Months) *</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="60"
                                  value={schemeForm.tenure_months}
                                  onChange={(e) =>
                                    setSchemeForm({ ...schemeForm, tenure_months: e.target.value })
                                  }
                                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                                  required
                                />
                              </div>
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Monthly Rate (%/mo) *</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.1"
                                  value={schemeForm.interest_rate_monthly}
                                  onChange={(e) => {
                                    const m = e.target.value;
                                    setSchemeForm({
                                      ...schemeForm,
                                      interest_rate_monthly: m,
                                      interest_rate_annual: (Number(m) * 12).toFixed(2)
                                    });
                                  }}
                                  className="w-full bg-amber-50/60 border border-amber-300 rounded-xl px-3 py-2 font-mono font-black text-amber-950 focus:bg-white focus:border-amber-500 focus:outline-none"
                                  required
                                />
                              </div>
                              <div>
                                <label className="block font-bold text-slate-700 mb-1">Annual Yield (% p.a.)</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={schemeForm.interest_rate_annual}
                                  onChange={(e) =>
                                    setSchemeForm({ ...schemeForm, interest_rate_annual: e.target.value })
                                  }
                                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-semibold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {/* MODE 2: MONTHLY SCHEME */}
                        {schemeForm.scheme_mode === 'monthly' && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-blue-100">
                              <div>
                                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-900 block">
                                  Monthly Schedule (Month-by-Month)
                                </span>
                                <span className="text-[10px] text-blue-700">
                                  Customize monthly rate tiers for Month 1, Month 2, etc.
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-slate-600">Mos:</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="36"
                                  value={schemeForm.monthly_rates.length}
                                  onChange={(e) => {
                                    const count = Math.max(1, Math.min(36, Number(e.target.value) || 1));
                                    setSchemeForm((prev) => {
                                      const current = [...prev.monthly_rates];
                                      if (count > current.length) {
                                        const lastRate = current[current.length - 1]?.rate_monthly || 1.5;
                                        for (let i = current.length + 1; i <= count; i++) {
                                          current.push({
                                            month: i,
                                            rate_monthly: lastRate,
                                            rate_annual: Number((lastRate * 12).toFixed(2))
                                          });
                                        }
                                      } else {
                                        current.length = count;
                                      }
                                      return {
                                        ...prev,
                                        tenure_months: count,
                                        total_dues: count,
                                        monthly_rates: current
                                      };
                                    });
                                  }}
                                  className="w-14 bg-blue-50 border border-blue-300 rounded-lg px-1.5 py-1 font-mono font-bold text-center text-blue-950"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSchemeForm((prev) => {
                                      const nextMonth = prev.monthly_rates.length + 1;
                                      const lastRate = prev.monthly_rates[prev.monthly_rates.length - 1]?.rate_monthly || 1.5;
                                      const updated = [
                                        ...prev.monthly_rates,
                                        {
                                          month: nextMonth,
                                          rate_monthly: lastRate,
                                          rate_annual: Number((lastRate * 12).toFixed(2))
                                        }
                                      ];
                                      return {
                                        ...prev,
                                        tenure_months: updated.length,
                                        total_dues: updated.length,
                                        monthly_rates: updated
                                      };
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  + Month
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                              {schemeForm.monthly_rates.map((row, idx) => (
                                <div
                                  key={row.month}
                                  className="grid grid-cols-12 items-center gap-2 bg-blue-50/40 border border-blue-200/80 rounded-lg px-2.5 py-1.5"
                                >
                                  <span className="col-span-3 font-extrabold text-blue-950">
                                    Month {row.month}
                                  </span>
                                  <div className="col-span-4 flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="0.05"
                                      min="0.1"
                                      value={row.rate_monthly}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setSchemeForm((prev) => ({
                                          ...prev,
                                          monthly_rates: prev.monthly_rates.map((r, i) =>
                                            i === idx
                                              ? { ...r, rate_monthly: val, rate_annual: Number((val * 12).toFixed(2)) }
                                              : r
                                          )
                                        }));
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono font-bold text-slate-900"
                                      required
                                    />
                                    <span className="text-[10px] text-slate-500 whitespace-nowrap">%/mo</span>
                                  </div>
                                  <div className="col-span-4 font-mono text-[11px] text-slate-600 text-right">
                                    = <strong>{Number(row.rate_annual || row.rate_monthly * 12).toFixed(2)}%</strong> p.a.
                                  </div>
                                  <div className="col-span-1 text-right">
                                    {schemeForm.monthly_rates.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSchemeForm((prev) => {
                                            const filtered = prev.monthly_rates
                                              .filter((_, i) => i !== idx)
                                              .map((r, i) => ({ ...r, month: i + 1 }));
                                            return {
                                              ...prev,
                                              tenure_months: filtered.length,
                                              total_dues: filtered.length,
                                              monthly_rates: filtered
                                            };
                                          })
                                        }
                                        className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer"
                                        title="Remove Month"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* MODE 3: SLAB / TIERED INTERVAL SCHEME */}
                        {schemeForm.scheme_mode === 'slab' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-purple-100">
                              <div>
                                <span className="text-xs font-extrabold uppercase tracking-wider text-purple-900 block">
                                  Tiered Slab Intervals (From–To Mos)
                                </span>
                                <span className="text-[10px] text-purple-700">
                                  Configure ascending or promotional month tiers.
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setSchemeForm((prev) => {
                                    const last = prev.slab_config[prev.slab_config.length - 1];
                                    const nextFrom = last ? Number(last.to_month) + 1 : 1;
                                    const nextTo = nextFrom + 2;
                                    return {
                                      ...prev,
                                      tenure_months: nextTo,
                                      total_dues: nextTo,
                                      slab_config: [
                                        ...prev.slab_config,
                                        { from_month: nextFrom, to_month: nextTo, rate_pm: 2.0, rate_pa: 24.0 }
                                      ]
                                    };
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px] cursor-pointer"
                              >
                                + Add Tier
                              </button>
                            </div>

                            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                              {schemeForm.slab_config.map((tier, idx) => (
                                <div
                                  key={idx}
                                  className="grid grid-cols-12 items-center gap-2 bg-purple-50/40 border border-purple-200/80 rounded-lg px-2.5 py-1.5"
                                >
                                  <div className="col-span-3 flex items-center gap-1">
                                    <span className="text-[10px] text-slate-500">From</span>
                                    <input
                                      type="number"
                                      min="1"
                                      value={tier.from_month}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setSchemeForm((prev) => ({
                                          ...prev,
                                          slab_config: prev.slab_config.map((s, i) =>
                                            i === idx ? { ...s, from_month: val } : s
                                          )
                                        }));
                                      }}
                                      className="w-12 bg-white border border-slate-300 rounded px-1.5 py-1 font-mono font-bold"
                                    />
                                  </div>
                                  <div className="col-span-3 flex items-center gap-1">
                                    <span className="text-[10px] text-slate-500">To</span>
                                    <input
                                      type="number"
                                      min={tier.from_month}
                                      value={tier.to_month}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setSchemeForm((prev) => ({
                                          ...prev,
                                          slab_config: prev.slab_config.map((s, i) =>
                                            i === idx ? { ...s, to_month: val } : s
                                          )
                                        }));
                                      }}
                                      className="w-12 bg-white border border-slate-300 rounded px-1.5 py-1 font-mono font-bold"
                                    />
                                  </div>
                                  <div className="col-span-3 flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="0.05"
                                      min="0.1"
                                      value={tier.rate_pm}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setSchemeForm((prev) => ({
                                          ...prev,
                                          slab_config: prev.slab_config.map((s, i) =>
                                            i === idx ? { ...s, rate_pm: val, rate_pa: Number((val * 12).toFixed(2)) } : s
                                          )
                                        }));
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono font-bold text-purple-900"
                                    />
                                    <span className="text-[10px] text-slate-500">%/m</span>
                                  </div>
                                  <div className="col-span-2 font-mono text-[10px] text-slate-600 text-right">
                                    {Number(tier.rate_pa || tier.rate_pm * 12).toFixed(1)}%
                                  </div>
                                  <div className="col-span-1 text-right">
                                    {schemeForm.slab_config.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSchemeForm((prev) => ({
                                            ...prev,
                                            slab_config: prev.slab_config.filter((_, i) => i !== idx)
                                          }))
                                        }
                                        className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer"
                                        title="Remove Tier"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Short Scheme Description */}
                        <div className="pt-2 border-t border-slate-100">
                          <label className="block font-bold text-slate-700 mb-1">Scheme Description / Counter Notes</label>
                          <input
                            type="text"
                            value={schemeForm.description}
                            onChange={(e) => setSchemeForm({ ...schemeForm, description: e.target.value })}
                            placeholder="Short scheme summary visible to counter staff"
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* COLUMN 2: 15-Day Slab & Finish Month After Int % Settings (4 cols on xl) */}
                      <div className="xl:col-span-4 space-y-4">
                        {/* 15-DAY SLAB & POST-SLAB RULES */}
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/10 via-white to-amber-50/40 border border-amber-300/60 shadow-2xs space-y-3">
                          <div>
                            <h4 className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-amber-700" />
                              15-Day Slab &amp; Post-Slab Rules
                            </h4>
                            <p className="text-[10.5px] text-slate-600 mt-0.5">
                              Minimum slab cutoff, within-slab proration, and beyond-slab charge rule.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-2.5">
                            <div>
                              <label className="block font-bold text-slate-800 text-[11px] mb-1">
                                Slab Threshold (Days) *
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="1"
                                  max="90"
                                  value={schemeForm.slab_days}
                                  onChange={(e) => setSchemeForm({ ...schemeForm, slab_days: e.target.value })}
                                  placeholder="15"
                                  className="w-24 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-amber-950 focus:border-amber-500 focus:outline-none"
                                  required
                                />
                                <span className="text-[10px] text-slate-500">e.g. 15 Days</span>
                              </div>
                            </div>

                            <div>
                              <label className="block font-bold text-slate-800 text-[11px] mb-1">
                                Within Slab (Days &le; {schemeForm.slab_days || 15}) *
                              </label>
                              <select
                                value={schemeForm.within_slab_calc}
                                onChange={(e) => setSchemeForm({ ...schemeForm, within_slab_calc: e.target.value })}
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                              >
                                <option value="day_wise">Day-wise Interest (Days / 30)</option>
                                <option value="half_month">Fixed Half Month (15 Days)</option>
                                <option value="full_month">Minimum 1 Month Interest</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-slate-800 text-[11px] mb-1">
                                Beyond Slab (Days &gt; {schemeForm.slab_days || 15}) *
                              </label>
                              <select
                                value={schemeForm.beyond_slab_calc}
                                onChange={(e) => setSchemeForm({ ...schemeForm, beyond_slab_calc: e.target.value })}
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                              >
                                <option value="full_month">Full Month Interest (Even 1 day past slab)</option>
                                <option value="day_wise">Day-wise After Slab</option>
                                <option value="next_slab">Next Half-Month Block (30 Days)</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* FINISH MONTH AFTER INT % RULE */}
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50/90 via-white to-amber-50/40 border border-rose-200 shadow-2xs space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-rose-950 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-rose-700" />
                              Finish Month After Int %
                            </h4>
                            {effAfterPct > 0 && (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300">
                                &gt; M{effFinishMonth}: {effAfterPct.toFixed(2)}%/mo
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] text-slate-600">
                            Automatically steps up rate after Finish Month passes across Billing, Reports &amp; Accounts.
                          </p>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-slate-800 text-[11px] mb-1">
                                Finish Month (Cutoff)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="60"
                                value={schemeForm.finish_month}
                                onChange={(e) => setSchemeForm({ ...schemeForm, finish_month: e.target.value })}
                                placeholder="e.g. 6"
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                              />
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                Up to Month {effFinishMonth}
                              </span>
                            </div>

                            <div>
                              <label className="block font-bold text-rose-950 text-[11px] mb-1">
                                After Int % (%/mo)
                              </label>
                              <input
                                type="number"
                                step="0.05"
                                min="0"
                                value={schemeForm.finish_month_after_int_pct}
                                onChange={(e) => setSchemeForm({ ...schemeForm, finish_month_after_int_pct: e.target.value })}
                                placeholder="0 = Off"
                                className="w-full bg-white border border-rose-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-rose-900 focus:border-rose-500 focus:outline-none"
                              />
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                {effAfterPct > 0 ? `${(effAfterPct * 12).toFixed(2)}% p.a.` : 'Disabled if 0'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* COLUMN 3: Rounding, Charges & Live Summary (3 cols on xl) */}
                      <div className="xl:col-span-3 md:col-span-2 space-y-4">
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 pb-2 border-b border-slate-100">
                            Rounding &amp; Penalty Charges
                          </h4>
                          <div>
                            <label className="block font-bold text-slate-800 text-[11px] mb-1">
                              Interest Rounding Rule *
                            </label>
                            <select
                              value={schemeForm.interest_rounding}
                              onChange={(e) => setSchemeForm({ ...schemeForm, interest_rounding: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                            >
                              <option value="nearest_1">Nearest ₹1 (Math.round)</option>
                              <option value="nearest_10">Nearest ₹10 (Multiple of 10)</option>
                              <option value="nearest_100">Nearest ₹100 (Multiple of 100)</option>
                              <option value="none">None (Exact Decimals)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-bold text-slate-800 text-[11px] mb-1">
                              Overdue Penalty (% p.a.)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={schemeForm.overdue_penalty_rate}
                              onChange={(e) => setSchemeForm({ ...schemeForm, overdue_penalty_rate: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold focus:bg-white focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Live Royal Blue Summary Panel */}
                        <div className="bg-[#0B1B3B] text-white rounded-2xl p-4 shadow-sm border border-blue-900/70 space-y-2.5">
                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                              Live Scheme Summary
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] font-bold">
                              {(schemeForm.scheme_mode || 'single').toUpperCase()}
                            </span>
                          </div>
                          <div className="space-y-1.5 text-[11px]">
                            <div className="flex justify-between gap-2">
                              <span className="text-blue-200/80">Base Rate:</span>
                              <span className="font-mono font-bold text-amber-300">
                                {effMonthlyRate}%/mo ({effAnnualRate}% p.a.)
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-blue-200/80">Tenure / Dues:</span>
                              <span className="font-mono font-bold">{effDues} Months</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-blue-200/80">Slab Threshold:</span>
                              <span className="font-mono font-bold">{schemeForm.slab_days || 15} Days</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-blue-200/80">After Finish (M{effFinishMonth}):</span>
                              <span className="font-mono font-bold text-rose-300">
                                {effAfterPct > 0 ? `${effAfterPct}%/mo` : 'Standard Rate'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-blue-200/80">Rounding:</span>
                              <span className="font-mono font-semibold capitalize">
                                {String(schemeForm.interest_rounding || 'nearest_1').replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sticky Landscape Footer */}
                  <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <span className="text-[11px] text-slate-500">
                      Scheme calculation rules sync automatically across Loan Entry, Billing, Reports &amp; Accounts.
                    </span>
                    <div className="flex items-center gap-2.5 ml-auto">
                      <button
                        type="button"
                        onClick={() => setShowModal(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                      >
                        {editingItem ? 'Update Scheme' : 'Save Scheme'}
                      </button>
                    </div>
                  </div>
                </form>
              );
            })()}

            {/* Associate Form */}
            {activeTab === 'associates' && (
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank / Associate Name *</label>
                  <input
                    type="text"
                    value={assocForm.name}
                    onChange={(e) => setAssocForm({ ...assocForm, name: e.target.value })}
                    placeholder="e.g. Bank of Baroda"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Branch Name *</label>
                    <input
                      type="text"
                      value={assocForm.branch}
                      onChange={(e) => setAssocForm({ ...assocForm, branch: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Base Interest Rate (% p.a.) *</label>
                    <input
                      type="number"
                      step="0.05"
                      value={assocForm.base_interest_rate_pa}
                      onChange={(e) => setAssocForm({ ...assocForm, base_interest_rate_pa: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Contact Person</label>
                    <input
                      type="text"
                      value={assocForm.contact_person}
                      onChange={(e) => setAssocForm({ ...assocForm, contact_person: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                    <input
                      type="text"
                      value={assocForm.phone}
                      onChange={(e) => setAssocForm({ ...assocForm, phone: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                    {editingItem ? 'Update Associate' : 'Save Associate'}
                  </button>
                </div>
              </form>
            )}

            {/* Jewel Form */}
            {activeTab === 'jewels' && (
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Item Name *</label>
                  <input
                    type="text"
                    value={jewelForm.item_name}
                    onChange={(e) => setJewelForm({ ...jewelForm, item_name: e.target.value })}
                    placeholder="e.g. Kasu Malai (காசு மாலை)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Category</label>
                    <select
                      value={jewelForm.category}
                      onChange={(e) => setJewelForm({ ...jewelForm, category: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                      <option value="Diamond">Diamond</option>
                      <option value="Platinum">Platinum</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Standard Purity</label>
                    <select
                      value={jewelForm.standard_purity}
                      onChange={(e) => setJewelForm({ ...jewelForm, standard_purity: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none font-bold"
                    >
                      <option value="22K (916)">22K (916 Hallmark)</option>
                      <option value="24K (999)">24K (999 Pure)</option>
                      <option value="18K (750)">18K (750 Studded)</option>
                      <option value="925 Silver">925 Silver</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Deduction Rule</label>
                  <input
                    type="text"
                    value={jewelForm.deduction_rule}
                    onChange={(e) => setJewelForm({ ...jewelForm, deduction_rule: e.target.value })}
                    placeholder="e.g. Wax/Lac Dross 1.5% or Actual Stone"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
                    {editingItem ? 'Update Item' : 'Save Item'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* CREATE / EDIT GEO LOCATION MODAL */}
      {showGeoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-600" />
                <h3 className="font-extrabold text-base text-slate-900">
                  {editingGeoItem ? 'Edit Location' : 'Add New Location'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowGeoModal(false);
                  setEditingGeoItem(null);
                }}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveGeoItem} className="space-y-3.5 text-xs">
              {/* Level Selector */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Location Level *</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'states', label: 'State' },
                    { id: 'districts', label: 'District' },
                    { id: 'cities', label: 'City' },
                    { id: 'taluks', label: 'Taluk' }
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      disabled={Boolean(editingGeoItem)}
                      onClick={() => setGeoForm({ ...geoForm, level: lvl.id })}
                      className={`py-1.5 px-2 rounded-lg font-bold border transition-all text-center ${
                        geoForm.level === lvl.id
                          ? 'bg-[#0B1B3B] text-amber-300 border-[#0B1B3B] shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      } disabled:opacity-60 cursor-pointer`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Parent Selector based on Level */}
              {geoForm.level !== 'states' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State *</label>
                  <select
                    value={geoForm.state_id}
                    onChange={(e) => {
                      const sId = e.target.value;
                      const sName = geoData.states.find(s => s.id === sId)?.name || 'Tamil Nadu';
                      const firstDist = (geoData.districts || []).find(d => d.state_id === sId)?.id || '';
                      const firstCity = (geoData.cities || []).find(c => c.district_id === firstDist)?.id || '';
                      setGeoForm({
                        ...geoForm,
                        state_id: sId,
                        state_name: sName,
                        district_id: firstDist,
                        city_id: firstCity
                      });
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  >
                    {(geoData.states || []).map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.code || s.id})</option>
                    ))}
                  </select>
                </div>
              )}

              {(geoForm.level === 'cities' || geoForm.level === 'taluks') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">District *</label>
                  <select
                    value={geoForm.district_id}
                    onChange={(e) => {
                      const dId = e.target.value;
                      const firstCity = (geoData.cities || []).find(c => c.district_id === dId)?.id || '';
                      setGeoForm({
                        ...geoForm,
                        district_id: dId,
                        city_id: firstCity
                      });
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  >
                    {(geoData.districts || [])
                      .filter(d => !geoForm.state_id || d.state_id === geoForm.state_id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                  </select>
                </div>
              )}

              {geoForm.level === 'taluks' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City *</label>
                  <select
                    value={geoForm.city_id}
                    onChange={(e) => setGeoForm({ ...geoForm, city_id: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  >
                    {(geoData.cities || [])
                      .filter(c => !geoForm.district_id || c.district_id === geoForm.district_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                  </select>
                </div>
              )}

              {/* Location Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {geoForm.level === 'states' ? 'State Name' : geoForm.level === 'districts' ? 'District Name' : geoForm.level === 'cities' ? 'City Name' : 'Taluk Name'} *
                </label>
                <input
                  type="text"
                  value={geoForm.name}
                  onChange={(e) => setGeoForm({ ...geoForm, name: e.target.value })}
                  placeholder={`e.g. ${geoForm.level === 'states' ? 'Tamil Nadu' : geoForm.level === 'districts' ? 'Chennai' : geoForm.level === 'cities' ? 'Tambaram' : 'Mambalam'}`}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none font-semibold"
                  required
                />
              </div>

              {/* Code (for State) */}
              {geoForm.level === 'states' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State Code (2-Letters) *</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={geoForm.code}
                    onChange={(e) => setGeoForm({ ...geoForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. TN, KA, AP"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold uppercase focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              )}

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900">
                <span className="font-bold block">💡 Note on Area / Street:</span>
                <span>Area is kept as a free-text manual input field in Customer Profile and Pledge Form so customers can enter specific street, building, or village names without restriction.</span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowGeoModal(false);
                    setEditingGeoItem(null);
                  }}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                >
                  {editingGeoItem ? 'Update Location' : 'Save Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
