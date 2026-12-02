import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, ArrowLeft, Plus, Edit2, Archive, RefreshCw,
  Loader2, CheckCircle2, AlertTriangle, X, Tag,
} from 'lucide-react';
import WAMockBanner from './WAMockBanner';
import {
  listWATemplates, createWATemplate, updateWATemplate, archiveWATemplate, syncWATemplateStatus,
} from '../../../services/whatsappService';

const CATEGORIES = ['transactional', 'promotional', 'birthday', 'festival', 'utility'];

const META_STATUS_STYLES = {
  draft:    'bg-slate-100 text-slate-500',
  pending:  'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
};

const EMPTY_FORM = { name: '', body: '', category: 'transactional', language: 'en', metaName: '' };

export default function WATemplates() {
  const navigate = useNavigate();

  const [templates, setTemplates]   = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [showForm, setShowForm]     = useState(false);
  const [editTarget, setEditTarget] = useState(null); // template being edited
  const [form, setForm]             = useState(EMPTY_FORM);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState(null);
  const [archiving, setArchiving]   = useState(null); // id being archived
  const [syncing, setSyncing]       = useState(false);
  const [syncResult, setSyncResult] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    listWATemplates(false)
      .then((d) => setTemplates(d.templates || []))
      .catch((e) => setError(e?.message || 'Failed to load templates'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openNew = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (t) => {
    setEditTarget(t);
    setForm({
      name: t.name,
      body: t.body,
      category: t.category,
      language: t.language,
      metaName: t.metaName || '',
    });
    setFormError(null);
    setShowForm(true);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const result = await syncWATemplateStatus();
      setSyncResult({ success: true, ...result });
      load();
    } catch (e) {
      setSyncResult({ success: false, error: e?.message || 'Sync failed.' });
    } finally {
      setSyncing(false);
    }
  };

  const closeForm = () => { setShowForm(false); setEditTarget(null); setFormError(null); };

  const handleSave = async () => {
    if (!form.name.trim() || !form.body.trim()) {
      setFormError('Name and message body are required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editTarget) {
        await updateWATemplate({ id: editTarget.id, ...form });
      } else {
        await createWATemplate(form);
      }
      closeForm();
      load();
    } catch (e) {
      setFormError(e?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id) => {
    if (!window.confirm('Archive this template? It will no longer be available for campaigns.')) return;
    setArchiving(id);
    try {
      await archiveWATemplate(id);
      load();
    } catch {
      // keep going
    } finally {
      setArchiving(null);
    }
  };

  // Extract {{variable}} tokens from the body for preview
  const previewVars = [...new Set([...form.body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
            <BookOpen size={22} className="text-indigo-600" />
            Templates
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Message Templates
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all disabled:opacity-50"
            title="Reload templates"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-slate-700 transition-all disabled:opacity-50"
            title="Pull approval statuses from Meta"
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} /> Sync Meta
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-primary/90 transition-all"
          >
            <Plus size={16} /> New Template
          </button>
        </div>
      </div>

      <WAMockBanner />

      {syncResult && (
        <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${syncResult.success ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
          {syncResult.success
            ? <CheckCircle2 size={14} className="text-emerald-600 flex-shrink-0 mt-0.5" />
            : <AlertTriangle size={14} className="text-red-500 flex-shrink-0 mt-0.5" />}
          <p className={`text-xs ${syncResult.success ? 'text-emerald-800' : 'text-red-700'}`}>
            {syncResult.success
              ? `Meta sync complete: ${syncResult.matched} matched, ${syncResult.updated} updated.`
              : `Meta sync failed: ${syncResult.error}`}
          </p>
          <button onClick={() => setSyncResult(null)} className="ml-auto text-slate-400 hover:text-slate-600">
            <X size={13} />
          </button>
        </div>
      )}

      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <AlertTriangle size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-700">
          <strong>Local drafts</strong> are stored in Firestore. Only templates marked
          <strong> Meta Approved</strong> can be sent in live mode. Create/submit the template in
          WhatsApp Manager, then use <strong>Sync Meta</strong> to pull the real approval status.
          Approval status cannot be edited manually here.
        </p>
      </div>

      {/* Template Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-slate-900 uppercase text-sm tracking-wider">
                {editTarget ? 'Edit Template' : 'New Template'}
              </h2>
              <button onClick={closeForm} className="p-1.5 hover:bg-slate-100 rounded-lg">
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Template Name *
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Invoice Overdue Reminder"
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Meta Template Name <span className="normal-case font-normal">(optional, lowercase + underscores)</span>
                </label>
                <input
                  value={form.metaName}
                  onChange={(e) => setForm((f) => ({ ...f, metaName: e.target.value }))}
                  placeholder={form.name ? form.name.toLowerCase().replace(/[^a-z0-9_]+/g, '_') : 'invoice_overdue_reminder'}
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Must match the template name submitted in WhatsApp Manager exactly.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                    Language
                  </label>
                  <select
                    value={form.language}
                    onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none bg-white"
                  >
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Message Body * <span className="normal-case font-normal">(use {'{{name}}'}, {'{{amount}}'}, etc.)</span>
                </label>
                <textarea
                  value={form.body}
                  onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                  rows={5}
                  placeholder="Hi {{name}}, your invoice of ₹{{amount}} is due in {{days}} days."
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                />
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-slate-400">{form.body.length} / 1024</span>
                  {previewVars.length > 0 && (
                    <span className="text-[10px] text-indigo-600 font-semibold">
                      Variables: {previewVars.map((v) => `{{${v}}}`).join(', ')}
                    </span>
                  )}
                </div>
              </div>

              {editTarget && editTarget.metaStatus !== 'draft' && form.body !== editTarget.body && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-700">
                  Editing the message body will reset Meta approval status to Draft.
                  Re-submit to Meta for approval after saving.
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={closeForm}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.name.trim() || !form.body.trim() || form.body.length > 1024}
                className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template list */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-8">
          <Loader2 size={16} className="animate-spin" /> Loading templates…
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">{error}</div>
      ) : templates.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-slate-400 space-y-2">
          <BookOpen size={28} className="mx-auto opacity-30" />
          <p className="font-semibold">No templates yet</p>
          <p className="text-xs">Click "New Template" to create your first message template.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((t) => (
            <div key={t.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 truncate">{t.name}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[10px] font-bold uppercase bg-slate-100 text-slate-500 px-2 py-0.5 rounded-lg">
                      {t.category}
                    </span>
                    <span className="text-[10px] font-bold uppercase bg-slate-100 text-slate-500 px-2 py-0.5 rounded-lg">
                      {t.language}
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg ${META_STATUS_STYLES[t.metaStatus] || META_STATUS_STYLES.draft}`}>
                      {t.metaStatus === 'approved' ? '✓ Meta Approved' : t.metaStatus}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => openEdit(t)}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
                    title="Edit"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => handleArchive(t.id)}
                    disabled={archiving === t.id}
                    className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"
                    title="Archive"
                  >
                    {archiving === t.id ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />}
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 font-mono leading-relaxed">
                {t.body}
              </p>

              {t.variables?.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Tag size={11} className="text-indigo-400" />
                  {t.variables.map((v) => (
                    <span key={v} className="text-[10px] font-mono bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">
                      {`{{${v}}}`}
                    </span>
                  ))}
                </div>
              )}

              {t.metaStatus !== 'approved' && (
                <p className="text-[10px] text-amber-600 font-semibold">
                  Local draft — not yet approved by Meta for real WhatsApp sending.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
