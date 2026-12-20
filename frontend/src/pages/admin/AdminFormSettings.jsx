import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, collection, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Plus, Edit2, Trash2, Save, X, Settings as SettingsIcon, ArrowLeft } from 'lucide-react';
import Button from '../../components/common/Button';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { DOCUMENT_CATEGORIES } from '../../components/shared/DocumentManager';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';

const DEFAULT_PACKAGES = [
  {
    id: 'nri_property_management',
    title: 'NRI Property Management',
    price: '₹5,000 / month',
    amount: 5000,
    yearly_price: '₹50,000 / year',
    yearly_amount: 50000,
    iconName: 'ShieldCheck',
    gradient: 'from-blue-500 to-indigo-600',
    desc: 'Complete peace of mind for NRIs. Monthly visits, legal checks, boundary monitoring, and full video reports.',
    features: ['Monthly detailed video reports', 'Boundary stone verification', 'Legal status monitoring', 'Dedicated account manager']
  },
  {
    id: 'monthly_land_monitoring',
    title: 'Monthly Land Monitoring',
    price: '₹2,500 / month',
    amount: 2500,
    yearly_price: '₹25,000 / year',
    yearly_amount: 25000,
    iconName: 'Camera',
    gradient: 'from-teal-500 to-emerald-600',
    desc: 'Regular check-ups on your land to prevent encroachment and ensure safety.',
    features: ['1 Physical visit per month', 'Live video confirmation', 'Drone overview images', 'Encroachment alerts']
  },
  {
    id: 'land_cleaning_maintenance',
    title: 'Land Cleaning & Maintenance',
    price: '₹3,000 / month',
    amount: 3000,
    yearly_price: '₹30,000 / year',
    yearly_amount: 30000,
    iconName: 'Sparkles',
    gradient: 'from-orange-500 to-amber-600',
    desc: 'Keep your property clean and well-maintained. Includes bush clearing and garbage removal.',
    features: ['Monthly bush & weed clearing', 'Garbage removal', 'Fence maintenance', 'Before/After photos']
  }
];

export default function AdminFormSettings() {
  const { user } = useAuth();
  const canEdit = isMasterAdmin(user);
  const [activeTab, setActiveTab] = useState('global'); // global, fields, documents, statuses
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  // Data States
  const [globalConfig, setGlobalConfig] = useState({
    token_amount: 500,
    applicant_fields: [],
    land_fields: [],
    enable_land_boundaries: true,
    boundary_rows: [],
    boundary_columns: []
  });
  
  const [documentRules, setDocumentRules] = useState([]);
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);

  // Editing States
  const [editField, setEditField] = useState(null);
  const [editStatus, setEditStatus] = useState(null);
  const [editDocRule, setEditDocRule] = useState(null);

  const [referralConfig, setReferralConfig] = useState({
    expiryDurationMonths: 3,
    conversionRateToCash: 1,
    gifts: []
  });

  const [paymentConfig, setPaymentConfig] = useState({
    use_global_token_amount: true,
    global_token_amount: 500,
    min_wallet_topup: 500
  });

  const [subscriptionConfig, setSubscriptionConfig] = useState({ packages: DEFAULT_PACKAGES });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [
        formDoc,
        paymentDoc,
        referralDoc,
        statusDoc,
        svcSnap,
        rulesSnap,
        subsDoc,
        catDoc
      ] = await Promise.all([
        getDoc(doc(db, 'settings', 'service_request_form')),
        getDoc(doc(db, 'settings', 'payment')),
        getDoc(doc(db, 'settings', 'referrals')),
        getDoc(doc(db, 'settings', 'request_statuses')),
        getDocs(collection(db, 'services')),
        getDocs(collection(db, 'service_document_rules')),
        getDoc(doc(db, 'settings', 'subscriptions')),
        getDoc(doc(db, 'settings', 'service_categories'))
      ]);

      if (formDoc.exists()) {
        const data = formDoc.data();
        setGlobalConfig({
          token_amount: data.token_amount || 500,
          applicant_fields: data.applicant_fields || [],
          land_fields: data.land_fields || [],
          enable_land_boundaries: data.enable_land_boundaries !== undefined ? data.enable_land_boundaries : true,
          boundary_rows: data.boundary_rows || [
            { id: 'east', label: 'East / తూర్పు', order: 1 },
            { id: 'west', label: 'West / పడమర', order: 2 },
            { id: 'north', label: 'North / ఉత్తరము', order: 3 },
            { id: 'south', label: 'South / దక్షిణము', order: 4 }
          ],
          boundary_columns: data.boundary_columns || [
            { id: 'survey_no', label: 'Survey No / LPM Number', type: 'text', order: 1, required: false },
            { id: 'name', label: 'Name / పేరు', type: 'text', order: 2, required: false },
            { id: 'address', label: 'Address / చిరునామా', type: 'text', order: 3, required: false },
            { id: 'measurement', label: 'Measurements', type: 'text', order: 4, required: false }
          ]
        });
      }

      if (paymentDoc.exists()) setPaymentConfig(paymentDoc.data());
      if (referralDoc.exists()) setReferralConfig(referralDoc.data());
      if (statusDoc.exists()) setRequestStatuses(statusDoc.data().statuses || []);
      if (subsDoc.exists() && subsDoc.data().packages && subsDoc.data().packages.length > 0) {
        setSubscriptionConfig(subsDoc.data());
      }
      if (catDoc.exists() && catDoc.data().categories) {
        setCategories(catDoc.data().categories);
      } else {
        setCategories(["General Services", "Premium & Support"]);
      }

      setServices(svcSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      setDocumentRules(rulesSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const saveAll = async () => {
    if (!canEdit) {
      alert('Only the Master Admin can edit form settings.');
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'service_request_form'), globalConfig);
      await setDoc(doc(db, 'settings', 'payment'), paymentConfig);
      await setDoc(doc(db, 'settings', 'referrals'), referralConfig);
      await setDoc(doc(db, 'settings', 'subscriptions'), subscriptionConfig);
      // Let's ensure we also save statuses if they weren't saved inline, but they are.
      alert('Global configuration saved.');
    } catch (err) {
      alert('Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const handleFieldSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return alert('Only the Master Admin can edit form settings.');
    const { section, isNew, data } = editField;
    const current = [...globalConfig[section]];
    
    // Parse options if it's a select field and options is a string
    let finalData = { ...data };
    if (finalData.type === 'select' || finalData.id === 'extent') {
      if (typeof finalData.options === 'string') {
        finalData.options = finalData.options.split(',').map(s => s.trim()).filter(Boolean);
      } else if (!Array.isArray(finalData.options)) {
        finalData.options = [];
      }
    }

    if (isNew) {
      current.push(finalData);
    } else {
      const idx = current.findIndex(x => x.id === finalData.id);
      if (idx !== -1) current[idx] = finalData;
    }
    
    const newConfig = { ...globalConfig, [section]: current.sort((a,b) => a.order - b.order) };
    setGlobalConfig(newConfig);
    setEditField(null);
    
    // Auto-save to database
    try {
      await setDoc(doc(db, 'settings', 'service_request_form'), newConfig);
    } catch(err) {
      console.error(err);
      alert('Failed to save field to database.');
    }
  };

  const handleStatusSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return alert('Only the Master Admin can edit form settings.');
    const current = [...requestStatuses];
    let toSave = editStatus;
    if (editStatus.isNew) {
      const newId = editStatus.label.toLowerCase().replace(/\s/g, '_');
      toSave = { ...editStatus, id: newId };
      delete toSave.isNew;
      current.push(toSave);
    } else {
      delete toSave.isNew;
      const idx = current.findIndex(x => x.id === editStatus.id);
      if (idx !== -1) current[idx] = toSave;
    }
    const sorted = current.sort((a,b) => a.order - b.order);
    setRequestStatuses(sorted);
    setEditStatus(null);
    try {
      await setDoc(doc(db, 'settings', 'request_statuses'), { statuses: sorted });
    } catch(err) { 
      console.error(err);
      alert('Failed to save status.'); 
    }
  };

  const handleDocRuleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return alert('Only the Master Admin can edit form settings.');
    const current = [...documentRules];
    const idx = current.findIndex(x => x.id === editDocRule.id);
    if (idx !== -1) current[idx] = { id: editDocRule.id, rules: editDocRule.rules };
    else current.push({ id: editDocRule.id, rules: editDocRule.rules });
    
    setDocumentRules(current);
    try {
      await setDoc(doc(db, 'service_document_rules', editDocRule.id), { rules: editDocRule.rules });
    } catch(err) { 
      console.error(err);
      alert('Failed to save rules.'); 
    }
    setEditDocRule(null);
  };

  const FieldRow = ({ f, idx, section }) => (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between group">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
          {f.label}
          {f.required && <span className="text-[10px] text-red-500 font-bold bg-red-50 px-1.5 rounded border border-red-100">REQ</span>}
          {!f.enabled && <span className="text-[10px] text-slate-400 font-bold bg-white px-1.5 rounded border border-slate-100">DISABLED</span>}
        </p>
        <p className="text-[10px] font-mono text-slate-400 mt-1 uppercase">ID: {f.id} | TYPE: {f.type}</p>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => setEditField({ section, section_label: section === 'applicant_fields' ? 'Applicant' : section === 'land_fields' ? 'Land' : section === 'boundary_rows' ? 'Boundary Row' : 'Boundary Column', isNew: false, data: f })} className="p-2 text-slate-400 hover:text-amber-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all"><Edit2 size={16} /></button>
        <button onClick={() => {
           if (!canEdit) return;
           const newArr = globalConfig[section].filter(x => x.id !== f.id);
           const newConfig = {...globalConfig, [section]: newArr};
           setGlobalConfig(newConfig);
           setDoc(doc(db, 'settings', 'service_request_form'), newConfig).catch(console.error);
        }} className="p-2 text-slate-400 hover:text-red-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all"><Trash2 size={16} /></button>
      </div>
    </div>
  );

  if (loading) return <div className="p-20 text-center font-bold text-slate-400">Loading Configuration...</div>;

  if (!canEdit) {
    return (
      <div className="p-8 max-w-xl mx-auto">
        <h1 className="text-2xl font-black text-slate-900">Form Settings</h1>
        <p className="text-sm text-slate-500 mt-2">Only the Master Admin can change prices, GST, statuses, documents, referrals, and subscriptions.</p>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 max-w-5xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Form <span className="text-amber-500">Settings</span></h1>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Dynamic Form Architecture</p>
          </div>
        </div>
        <Button onClick={saveAll} loading={saving} className="bg-slate-900 text-white font-bold h-11 px-6 rounded-2xl shadow-lg shadow-slate-900/10">
          <Save size={18} className="mr-2" /> Save Changes
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit overflow-x-auto no-scrollbar max-w-full">
        {['global', 'fields', 'documents', 'statuses', 'referrals', 'subscriptions'].map(t => (
          <button key={t} onClick={() => setActiveTab(t)} className={`shrink-0 whitespace-nowrap px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{t}</button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-subtle min-h-[400px]">
        {activeTab === 'global' && (
          <div className="space-y-8 animate-fade-in">
             <div className="space-y-4">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">Global Deposit Amount</label>
                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl p-5 gap-5 focus-within:bg-white focus-within:border-amber-400 transition-all max-w-md">
                  <span className="text-2xl font-bold text-slate-400">₹</span>
                  <input type="number" value={paymentConfig.global_token_amount} onChange={e => setPaymentConfig({...paymentConfig, global_token_amount: Number(e.target.value)})} className="bg-transparent text-2xl font-black text-slate-900 outline-none w-full" />
                </div>
                <label className="flex items-center gap-3 cursor-pointer select-none mt-4 mb-6">
                  <input type="checkbox" checked={paymentConfig.use_global_token_amount} onChange={e => setPaymentConfig({...paymentConfig, use_global_token_amount: e.target.checked})} className="w-5 h-5 rounded text-amber-500" />
                  <span className="text-sm font-bold text-slate-700 uppercase">Override Service-Specific Rates</span>
                </label>

                <div className="pt-6 border-t border-slate-200">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">Minimum Wallet Top-up Amount</label>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl p-5 gap-5 focus-within:bg-white focus-within:border-amber-400 transition-all max-w-md mt-2">
                    <span className="text-2xl font-bold text-slate-400">₹</span>
                    <input type="number" value={paymentConfig.min_wallet_topup !== undefined ? paymentConfig.min_wallet_topup : 500} onChange={e => setPaymentConfig({...paymentConfig, min_wallet_topup: e.target.value === '' ? '' : Number(e.target.value)})} className="bg-transparent text-2xl font-black text-slate-900 outline-none w-full" />
                  </div>
                </div>
             </div>
          </div>
        )}

        {activeTab === 'fields' && (
          <div className="space-y-10 animate-fade-in">
            {/* Applicant Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-black text-slate-900 uppercase tracking-wider text-sm">Applicant Details</h2>
                <button onClick={() => setEditField({ section: 'applicant_fields', section_label: 'Applicant', isNew: true, data: { label: '', id: '', type: 'text', required: true, enabled: true, order: globalConfig.applicant_fields.length + 1 } })} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Field</button>
              </div>
              <div className="space-y-2">
                {globalConfig.applicant_fields.map((f, i) => <FieldRow key={f.id || i} f={f} idx={i} section="applicant_fields" />)}
              </div>
            </div>

            {/* Land Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-black text-slate-900 uppercase tracking-wider text-sm">Land Details</h2>
                <button onClick={() => setEditField({ section: 'land_fields', section_label: 'Land', isNew: true, data: { label: '', id: '', type: 'text', required: true, enabled: true, order: globalConfig.land_fields.length + 1 } })} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Field</button>
              </div>
              <div className="space-y-2">
                {globalConfig.land_fields.map((f, i) => <FieldRow key={f.id || i} f={f} idx={i} section="land_fields" />)}
              </div>
            </div>

            {/* Boundary Rows Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-black text-slate-900 uppercase tracking-wider text-sm">Land Boundary Directions (Rows)</h2>
                <button onClick={() => setEditField({ section: 'boundary_rows', section_label: 'Boundary Row', isNew: true, data: { label: '', id: '', type: 'text', required: false, enabled: true, order: globalConfig.boundary_rows.length + 1 } })} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Row</button>
              </div>
              <div className="space-y-2">
                {globalConfig.boundary_rows.map((f, i) => <FieldRow key={f.id || i} f={f} idx={i} section="boundary_rows" />)}
              </div>
            </div>

            {/* Boundary Columns Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-black text-slate-900 uppercase tracking-wider text-sm">Land Boundary Fields (Columns)</h2>
                <button onClick={() => setEditField({ section: 'boundary_columns', section_label: 'Boundary Column', isNew: true, data: { label: '', id: '', type: 'text', required: false, enabled: true, order: globalConfig.boundary_columns.length + 1 } })} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Column</button>
              </div>
              <div className="space-y-2">
                {globalConfig.boundary_columns.map((f, i) => <FieldRow key={f.id || i} f={f} idx={i} section="boundary_columns" />)}
              </div>
            </div>

            {/* Boundaries Settings */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-black text-slate-900 uppercase tracking-wider text-sm">Land Boundaries Table</h2>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">Land Boundaries / భూమి హద్దులు</p>
                  <p className="text-[10px] text-slate-500 mt-1">Show or hide the complex boundaries table (North, South, East, West) in the request form.</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={globalConfig.enable_land_boundaries !== false} onChange={async e => {
                    const newConfig = { ...globalConfig, enable_land_boundaries: e.target.checked };
                    setGlobalConfig(newConfig);
                    await setDoc(doc(db, 'settings', 'service_request_form'), newConfig);
                  }} className="w-5 h-5 rounded text-amber-500" /> <span className="text-xs font-bold text-slate-700">Enabled</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in">
            {/* Global Default Document Rules */}
            <div className="p-5 border border-amber-200 rounded-2xl bg-amber-50/30 flex flex-col justify-between md:col-span-2">
              <div className="mb-4">
                <h3 className="font-bold text-amber-900">Global / Default Documents</h3>
                <p className="text-xs text-amber-700 mt-1">These documents will be requested for any service that doesn't have specific rules defined below.</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {(() => {
                     const globalRule = documentRules.find(r => r.id === 'global');
                     if (!globalRule) return <span className="text-[10px] text-amber-600/70 italic">Will use system defaults. Modify rules to override.</span>;
                     if (globalRule.rules.length === 0) return <span className="text-[10px] text-amber-600/70 italic">No global rules.</span>;
                     return globalRule.rules.map((r, i) => (
                        <span key={i} className={`text-[9px] font-bold px-2 py-1 rounded border uppercase ${r.required ? 'bg-amber-100 text-amber-700 border-amber-300' : 'bg-white text-slate-500'}`}>{r.label}</span>
                     ));
                  })()}
                </div>
              </div>
              <button onClick={() => {
                const existing = documentRules.find(r => r.id === 'global')?.rules;
                let rulesToEdit = [];
                if (existing && existing.length > 0) rulesToEdit = existing;
                else rulesToEdit = DOCUMENT_CATEGORIES.map(c => ({ id: c.id, label: c.label, accepts: c.accepts, required: false }));
                setEditDocRule({ id: 'global', serviceName: 'Global Defaults', rules: rulesToEdit });
              }} className="w-full py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-amber-700 hover:bg-amber-50 transition-colors uppercase tracking-widest">Modify Global Rules</button>
            </div>

            {/* Category-Level Document Rules */}
            {categories.map(cat => {
              const catId = `category_${cat.replace(/\s+/g, '_').toLowerCase()}`;
              const rule = documentRules.find(r => r.id === catId) || { rules: [] };
              return (
                <div key={catId} className="p-5 border border-indigo-200 rounded-2xl bg-indigo-50/50 flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="font-bold text-indigo-900">Category: {cat}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {rule.rules.length > 0 ? rule.rules.map((r, i) => (
                        <span key={i} className={`text-[9px] font-bold px-2 py-1 rounded border uppercase ${r.required ? 'bg-indigo-100 text-indigo-700 border-indigo-300' : 'bg-white text-slate-500'}`}>{r.label}</span>
                      )) : <span className="text-[10px] text-indigo-600/70 italic">No category rules.</span>}
                    </div>
                  </div>
                  <button onClick={() => {
                    let rulesToEdit = rule.rules;
                    if (!rulesToEdit || rulesToEdit.length === 0) {
                      const globalRules = documentRules.find(r => r.id === 'global')?.rules;
                      rulesToEdit = globalRules && globalRules.length > 0 ? [...globalRules] : DOCUMENT_CATEGORIES.map(c => ({ id: c.id, label: c.label, accepts: c.accepts, required: false }));
                    }
                    setEditDocRule({ id: catId, serviceName: `Category: ${cat}`, rules: rulesToEdit });
                  }} className="w-full py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-indigo-700 hover:bg-indigo-50 transition-colors uppercase tracking-widest">Modify Category Rules</button>
                </div>
              );
            })}

            {/* Service-Specific Rules */}
            {services.map(svc => {
              const rule = documentRules.find(r => r.id === svc.id) || { rules: [] };
              return (
                <div key={svc.id} className="p-5 border border-slate-200 rounded-2xl bg-slate-50/50 flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="font-bold text-slate-900">{svc.label}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {rule.rules.length > 0 ? rule.rules.map((r, i) => (
                        <span key={i} className={`text-[9px] font-bold px-2 py-1 rounded border uppercase ${r.required ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-white text-slate-400'}`}>{r.label}</span>
                      )) : <span className="text-[10px] text-slate-400 italic">No custom rules.</span>}
                    </div>
                  </div>
                  <button onClick={() => {
                    let rulesToEdit = rule.rules;
                    if (!rulesToEdit || rulesToEdit.length === 0) {
                      if (svc.category) {
                        const catId = `category_${svc.category.replace(/\s+/g, '_').toLowerCase()}`;
                        const catRules = documentRules.find(r => r.id === catId)?.rules;
                        if (catRules && catRules.length > 0) {
                          rulesToEdit = [...catRules];
                        } else {
                          const globalRules = documentRules.find(r => r.id === 'global')?.rules;
                          rulesToEdit = globalRules && globalRules.length > 0 ? [...globalRules] : DOCUMENT_CATEGORIES.map(c => ({ id: c.id, label: c.label, accepts: c.accepts, required: false }));
                        }
                      } else {
                        const globalRules = documentRules.find(r => r.id === 'global')?.rules;
                        rulesToEdit = globalRules && globalRules.length > 0 ? [...globalRules] : DOCUMENT_CATEGORIES.map(c => ({ id: c.id, label: c.label, accepts: c.accepts, required: false }));
                      }
                    }
                    setEditDocRule({ id: svc.id, serviceName: svc.label, rules: rulesToEdit });
                  }} className="w-full py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors uppercase tracking-widest">Modify Rules</button>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'statuses' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in">
             {requestStatuses.map((s, i) => (
               <div key={s.id || i} className="p-4 border border-slate-200 rounded-2xl bg-white shadow-sm flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold" style={{ backgroundColor: `${s.color}20`, color: s.color }}>{s.label[0]}</div>
                    <div>
                      <p className="text-sm font-bold" style={{ color: s.color }}>{s.label}</p>
                      <p className="text-[10px] font-mono text-slate-400 uppercase">ORDER: {s.order}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => setEditStatus({ ...s, isNew: false })} className="p-2 text-slate-400 hover:text-amber-600"><Edit2 size={16}/></button>
                  </div>
               </div>
             ))}
             <button onClick={() => setEditStatus({ id: '', label: '', color: '#3b82f6', order: requestStatuses.length + 1, isNew: true })} className="p-6 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-slate-400 hover:border-amber-400 hover:text-amber-500 transition-all uppercase font-black text-xs tracking-widest gap-2">
                <Plus size={24} /> New Status
             </button>
          </div>
        )}

        {activeTab === 'referrals' && (
          <div className="space-y-8 animate-fade-in">
             <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Expiry (Months)</label>
                    <input type="number" value={referralConfig.expiryDurationMonths} onChange={e => setReferralConfig({...referralConfig, expiryDurationMonths: Number(e.target.value)})} className="w-full p-4 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none font-bold" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Conversion (1 Point = ? Rs)</label>
                    <input type="number" value={referralConfig.conversionRateToCash} onChange={e => setReferralConfig({...referralConfig, conversionRateToCash: Number(e.target.value)})} className="w-full p-4 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none font-bold" />
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-200">
                  <div className="flex justify-between items-center mb-4">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">Gifts Configuration</label>
                    <button onClick={() => setReferralConfig({...referralConfig, gifts: [...(referralConfig.gifts || []), { id: Date.now().toString(), name: '', pointsRequired: 0, imageUrl: '' }]})} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Gift</button>
                  </div>
                  <div className="space-y-4">
                    {referralConfig.gifts && referralConfig.gifts.length === 0 && (
                       <p className="text-sm text-slate-500 italic">No gifts added. Users will see "Admin will contact you" when redeeming as gift.</p>
                    )}
                    {referralConfig.gifts && referralConfig.gifts.map((gift, i) => (
                      <div key={gift.id || i} className="flex flex-col sm:flex-row gap-4 p-4 border border-slate-200 rounded-xl bg-slate-50 relative">
                        <button onClick={() => setReferralConfig({...referralConfig, gifts: referralConfig.gifts.filter((_, idx) => idx !== i)})} className="absolute top-2 right-2 text-slate-400 hover:text-red-500"><X size={16}/></button>
                        <div className="flex-1">
                          <label className="block text-[8px] font-black text-slate-400 uppercase mb-1">Gift Name</label>
                          <input type="text" value={gift.name} onChange={e => {
                            const newGifts = referralConfig.gifts.map((g, idx) =>
                              idx === i ? { ...g, name: e.target.value } : g
                            );
                            setReferralConfig({ ...referralConfig, gifts: newGifts });
                          }} className="w-full p-2 border border-slate-200 rounded outline-none text-sm" placeholder="e.g. Amazon Voucher" />
                        </div>
                        <div className="w-32">
                          <label className="block text-[8px] font-black text-slate-400 uppercase mb-1">Points Req</label>
                          <input type="number" value={gift.pointsRequired} onChange={e => {
                            const newGifts = referralConfig.gifts.map((g, idx) =>
                              idx === i ? { ...g, pointsRequired: Number(e.target.value) } : g
                            );
                            setReferralConfig({ ...referralConfig, gifts: newGifts });
                          }} className="w-full p-2 border border-slate-200 rounded outline-none text-sm" />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[8px] font-black text-slate-400 uppercase mb-1">Image URL (Optional)</label>
                          <input type="text" value={gift.imageUrl} onChange={e => {
                            const newGifts = referralConfig.gifts.map((g, idx) =>
                              idx === i ? { ...g, imageUrl: e.target.value } : g
                            );
                            setReferralConfig({ ...referralConfig, gifts: newGifts });
                          }} className="w-full p-2 border border-slate-200 rounded outline-none text-sm" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
             </div>
          </div>
        )}
        {activeTab === 'subscriptions' && (
          <div className="space-y-8 animate-fade-in">
             <div className="flex justify-between items-center mb-4">
               <div>
                 <h2 className="text-xl font-black text-slate-900 tracking-tight">Subscription Packages</h2>
                 <p className="text-xs text-slate-500 mt-1">Manage the monthly plans available to clients.</p>
               </div>
               <button onClick={() => setSubscriptionConfig({...subscriptionConfig, packages: [...(subscriptionConfig.packages || []), { id: Date.now().toString(), title: '', price: '', amount: 0, yearly_price: '', yearly_amount: 0, desc: '', features: [], iconName: 'Star' }]})} className="text-[10px] font-black bg-blue-600 text-white px-3 py-1.5 rounded-lg uppercase tracking-widest">+ Add Package</button>
             </div>
             <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 mb-4">
               <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Global Subscription GST (%)</label>
               <input type="number" value={subscriptionConfig.gst_percent || 0} onChange={e => setSubscriptionConfig({...subscriptionConfig, gst_percent: Number(e.target.value)})} className="w-full max-w-xs p-3 border border-slate-200 rounded-xl outline-none font-bold text-sm bg-white focus:border-amber-400" />
               <p className="text-xs text-slate-500 mt-2">This tax rate will be applied to all subscription invoices.</p>
             </div>
             <div className="space-y-4">
               {(!subscriptionConfig.packages || subscriptionConfig.packages.length === 0) && (
                  <p className="text-sm text-slate-500 italic">No subscription packages found.</p>
               )}
               {subscriptionConfig.packages && subscriptionConfig.packages.map((pkg, i) => (
                 <div key={pkg.id || i} className="flex flex-col gap-4 p-5 border border-slate-200 rounded-2xl bg-slate-50 relative">
                   <button onClick={() => setSubscriptionConfig({...subscriptionConfig, packages: subscriptionConfig.packages.filter((_, idx) => idx !== i)})} className="absolute top-4 right-4 text-slate-400 hover:text-red-500 bg-white p-1 rounded-md border border-slate-200 shadow-sm"><X size={16}/></button>
                   
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div>
                       <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Package Title</label>
                       <input type="text" value={pkg.title} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, title: e.target.value } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                       }} className="w-full p-3 border border-slate-200 rounded-xl outline-none font-bold text-sm bg-white" placeholder="e.g. Monthly Land Monitoring" />
                     </div>
                     <div className="grid grid-cols-2 gap-4">
                       <div>
                         <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Price Label</label>
                         <input type="text" value={pkg.price} onChange={e => {
                           const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, price: e.target.value } : p);
                           setSubscriptionConfig({...subscriptionConfig, packages: copy});
                         }} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm bg-white" placeholder="e.g. ₹2,500 / month" />
                       </div>
                       <div>
                         <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Monthly Amt (₹)</label>
                         <input type="number" value={pkg.amount} onChange={e => {
                           const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, amount: Number(e.target.value) } : p);
                           setSubscriptionConfig({...subscriptionConfig, packages: copy});
                         }} className="w-full p-3 border border-slate-200 rounded-xl outline-none font-bold text-sm bg-white" />
                       </div>
                     </div>
                   </div>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div>
                       <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Yearly Price Label</label>
                       <input type="text" value={pkg.yearly_price || ''} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, yearly_price: e.target.value } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                       }} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm bg-white" placeholder="e.g. ₹27,000 / year" />
                     </div>
                     <div>
                       <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Yearly Amt (₹)</label>
                       <input type="number" value={pkg.yearly_amount === undefined ? '' : pkg.yearly_amount} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, yearly_amount: Number(e.target.value) } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                       }} className="w-full p-3 border border-slate-200 rounded-xl outline-none font-bold text-sm bg-white" />
                     </div>
                   </div>

                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div>
                       <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Description</label>
                       <textarea value={pkg.desc} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, desc: e.target.value } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                       }} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm resize-none h-24 bg-white" placeholder="Description of the package..."></textarea>
                     </div>
                     <div>
                       <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Features (Comma Separated)</label>
                       <textarea value={(pkg.features || []).join(', ')} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, features: e.target.value.split(',').map(s => s.trim()).filter(Boolean) } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                       }} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm resize-none h-24 bg-white" placeholder="Feature 1, Feature 2, ..."></textarea>
                     </div>
                   </div>

                   <div>
                     <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Icon Selection</label>
                     <select value={pkg.iconName || 'Star'} onChange={e => {
                         const copy = subscriptionConfig.packages.map((p, idx) => idx === i ? { ...p, iconName: e.target.value } : p);
                         setSubscriptionConfig({...subscriptionConfig, packages: copy});
                     }} className="w-full sm:w-1/2 p-3 border border-slate-200 rounded-xl outline-none text-sm font-bold bg-white cursor-pointer">
                        <option value="Star">Star (Default)</option>
                        <option value="ShieldCheck">Shield Check (Security)</option>
                        <option value="Camera">Camera (Monitoring)</option>
                        <option value="Sparkles">Sparkles (Cleaning/Premium)</option>
                        <option value="Map">Map (Land)</option>
                        <option value="Home">Home (Property)</option>
                     </select>
                   </div>
                 </div>
               ))}
             </div>
          </div>
        )}
      </div>

      {/* MODALS - Fixed Centering */}
      <AnimatePresence>
        {editField && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto relative overflow-hidden animate-slide-up">
               <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{editField.isNew ? 'New' : 'Edit'} {editField.section_label} Field</h3>
                  <button onClick={() => setEditField(null)} className="text-slate-400"><X size={20}/></button>
               </div>
               <form onSubmit={handleFieldSave} className="p-6 space-y-5">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Label</label>
                      <input required value={editField.data.label} onChange={e => setEditField({...editField, data: {...editField.data, label: e.target.value}})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                    </div>
                    {editField.isNew && (
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Unique ID (Lowercase)</label>
                        <input required value={editField.data.id} onChange={e => setEditField({...editField, data: {...editField.data, id: e.target.value.toLowerCase().replace(/\s/g, '_')}})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none font-mono text-xs" />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Type</label>
                        <select value={editField.data.type} onChange={e => setEditField({...editField, data: {...editField.data, type: e.target.value}})} className="w-full p-3 border border-slate-200 rounded-xl bg-white outline-none">
                          <option value="text">Text</option>
                          <option value="number">Number</option>
                          <option value="tel">Phone</option>
                          <option value="date">Date</option>
                          <option value="textarea">Long Text</option>
                          <option value="select">Dropdown</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Sort Order</label>
                        <input type="number" value={editField.data.order} onChange={e => setEditField({...editField, data: {...editField.data, order: Number(e.target.value)}})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 outline-none" />
                      </div>
                    </div>
                    {(editField.data.type === 'select' || editField.data.id === 'extent') && (
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                          {editField.data.id === 'extent' ? 'Extent Units (Comma Separated)' : 'Dropdown Options (Comma Separated)'}
                        </label>
                        <input 
                           type="text" 
                           placeholder={editField.data.id === 'extent' ? 'e.g. Acres, Guntas, Sq.Yards' : 'e.g. Option 1, Option 2, Option 3'} 
                           value={Array.isArray(editField.data.options) ? editField.data.options.join(', ') : (editField.data.options || '')} 
                           onChange={e => setEditField({...editField, data: {...editField.data, options: e.target.value}})} 
                           className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" 
                        />
                      </div>
                    )}
                    <div className="flex gap-6 pt-2">
                       <label className="flex items-center gap-3 font-bold text-xs text-slate-700 cursor-pointer">
                         <input type="checkbox" checked={editField.data.required} onChange={e => setEditField({...editField, data: {...editField.data, required: e.target.checked}})} className="w-5 h-5 rounded text-amber-500" /> Mandatory
                       </label>
                       <label className="flex items-center gap-3 font-bold text-xs text-slate-700 cursor-pointer">
                         <input type="checkbox" checked={editField.data.enabled} onChange={e => setEditField({...editField, data: {...editField.data, enabled: e.target.checked}})} className="w-5 h-5 rounded text-amber-500" /> Enabled
                       </label>
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 uppercase tracking-widest">Apply Configuration</Button>
               </form>
            </div>
          </div>
        )}

        {editStatus && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm my-auto relative overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{editStatus.isNew ? 'New' : 'Edit'} Status</h3>
                  <button onClick={() => setEditStatus(null)} className="text-slate-400"><X size={20}/></button>
                </div>
                <form onSubmit={handleStatusSave} className="p-6 space-y-5">
                   <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Status Label</label>
                      <input required value={editStatus.label} onChange={e => setEditStatus({...editStatus, label: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                   </div>
                   <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Color Hex</label>
                        <input type="color" value={editStatus.color} onChange={e => setEditStatus({...editStatus, color: e.target.value})} className="w-full h-12 bg-white border border-slate-200 rounded-xl p-1 cursor-pointer" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Sort Order</label>
                        <input type="number" value={editStatus.order} onChange={e => setEditStatus({...editStatus, order: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 outline-none" />
                      </div>
                   </div>
                   <Button type="submit" className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 uppercase tracking-widest">Update Status</Button>
                </form>
            </div>
          </div>
        )}

        {editDocRule && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl my-auto relative overflow-hidden animate-slide-up">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm truncate pr-4">Documents: {editDocRule.serviceName}</h3>
                <button onClick={() => setEditDocRule(null)} className="text-slate-400 shrink-0"><X size={20}/></button>
              </div>
              <form onSubmit={handleDocRuleSave} className="p-6 space-y-6">
                <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2 no-scrollbar">
                  {editDocRule.rules.map((r, i) => (
                    <div key={r.id || i} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl relative flex flex-col gap-4">
                       <button type="button" onClick={() => setEditDocRule({...editDocRule, rules: editDocRule.rules.filter((_, idx)=>idx!==i)})} className="absolute top-3 right-3 p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"><X size={16}/></button>
                       
                       <div className="pr-8">
                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Document Name</label>
                         <input value={r.label} onChange={e => {
                           const copy = editDocRule.rules.map((item, idx) => idx === i ? { ...item, label: e.target.value } : item);
                           setEditDocRule({...editDocRule, rules: copy});
                         }} placeholder="e.g. Aadhar Card" className="w-full p-2.5 text-xs font-bold border border-slate-200 rounded-xl outline-none focus:border-amber-400 bg-white" />
                       </div>

                       <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                         <div className="flex-1">
                           <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Accepted File Types</label>
                           <div className="flex flex-wrap gap-1.5">
                              {[
                                { label: 'Any (*)', value: '*' },
                                { label: 'Images', value: 'image/*' },
                                { label: 'Video', value: 'video/*' },
                                { label: 'PDF', value: '.pdf' },
                                { label: 'Word', value: '.doc,.docx' },
                                { label: 'Excel', value: '.xls,.xlsx' },
                                { label: 'DWG', value: '.dwg' },
                                { label: 'DXF', value: '.dxf' },
                                { label: 'KML', value: '.kml' }
                              ].map(opt => {
                                const currentAccepts = r.accepts ? r.accepts.split(',').map(s => s.trim()) : ['*'];
                                let isSelected = false;
                                if (opt.value === '*') isSelected = currentAccepts.includes('*') || currentAccepts.length === 0;
                                else {
                                  // For complex values like '.doc,.docx', check if all parts are in currentAccepts
                                  const parts = opt.value.split(',');
                                  isSelected = parts.every(p => currentAccepts.includes(p)) && !currentAccepts.includes('*');
                                }
                                
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      let newAccepts = [...currentAccepts];
                                      if (opt.value === '*') {
                                        newAccepts = ['*'];
                                      } else {
                                        // Remove '*' if it exists
                                        newAccepts = newAccepts.filter(a => a !== '*');
                                        const parts = opt.value.split(',');
                                        
                                        if (isSelected) {
                                          newAccepts = newAccepts.filter(a => !parts.includes(a));
                                          if (newAccepts.length === 0) newAccepts = ['*'];
                                        } else {
                                          newAccepts = [...newAccepts, ...parts];
                                        }
                                      }
                                      const copy = editDocRule.rules.map((item, idx) =>
                                        idx === i ? { ...item, accepts: Array.from(new Set(newAccepts)).join(',') } : item
                                      );
                                      setEditDocRule({...editDocRule, rules: copy});
                                    }}
                                    className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition-colors ${isSelected ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-white border-slate-200 text-slate-500 hover:border-amber-200'}`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                           </div>
                         </div>
                         <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer sm:pb-2.5">
                           <input type="checkbox" checked={r.required} onChange={e => {
                              const copy = editDocRule.rules.map((item, idx) => idx === i ? { ...item, required: e.target.checked } : item);
                              setEditDocRule({...editDocRule, rules: copy});
                           }} className="w-5 h-5 rounded text-amber-500" /> Mandatory
                         </label>
                       </div>
                    </div>
                  ))}
                  <button type="button" onClick={() => setEditDocRule({...editDocRule, rules: [...editDocRule.rules, { label: '', id: `rule_${Date.now()}`, required: true, accepts: '*' }]})} className="w-full py-4 border-2 border-dashed border-slate-200 rounded-2xl text-[10px] font-black text-slate-400 hover:border-amber-400 hover:text-amber-600 transition-all uppercase tracking-widest">+ New Requirement</button>
                </div>
                <Button type="submit" className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 uppercase tracking-widest">Apply Doc Rules</Button>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
