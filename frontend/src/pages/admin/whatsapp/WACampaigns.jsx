import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import {
  BarChart2, ArrowLeft, Plus, Play, RefreshCw, Loader2,
  Users, CheckCircle2, AlertTriangle, X, ChevronRight, Eye,
} from 'lucide-react';
import WAMockBanner from './WAMockBanner';
import {
  listWACampaigns, listWATemplates, createWACampaign, executeCampaign,
} from '../../../services/whatsappService';

const STATUS_STYLES = {
  draft:   'bg-slate-100 text-slate-600',
  running: 'bg-amber-100 text-amber-700',
  done:    'bg-emerald-100 text-emerald-700',
  failed:  'bg-red-100 text-red-700',
};

// ── Step indicators ───────────────────────────────────────────────────────────
const STEPS = ['Select Template', 'Select Recipients', 'Preview & Create'];

export default function WACampaigns() {
  const navigate = useNavigate();

  const [campaigns, setCampaigns]     = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [executing, setExecuting]     = useState(null); // campaignId
  const [execResult, setExecResult]   = useState(null); // { campaignId, sent, failed, mockMode }

  // ── Create-campaign wizard state ──
  const [showWizard, setShowWizard]   = useState(false);
  const [step, setStep]               = useState(0);
  const [templates, setTemplates]     = useState([]);
  const [tmplLoading, setTmplLoading] = useState(false);
  const [clients, setClients]         = useState([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [selectedClients, setSelectedClients]   = useState([]); // array of client objects
  const [campaignName, setCampaignName]         = useState('');
  const [creating, setCreating]       = useState(false);
  const [createError, setCreateError] = useState(null);

  const loadCampaigns = useCallback(() => {
    setLoading(true);
    setError(null);
    listWACampaigns(50)
      .then((d) => setCampaigns(d.campaigns || []))
      .catch((e) => setError(e?.message || 'Failed to load campaigns'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadCampaigns(); }, [loadCampaigns]);

  const openWizard = async () => {
    setStep(0);
    setSelectedTemplate(null);
    setSelectedClients([]);
    setCampaignName('');
    setCreateError(null);
    setShowWizard(true);

    setTmplLoading(true);
    try {
      const d = await listWATemplates(false);
      setTemplates(d.templates || []);
    } catch { setTemplates([]); }
    finally { setTmplLoading(false); }
  };

  const loadClients = async () => {
    setClientsLoading(true);
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'client'));
      const snap = await getDocs(q);
      const data = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.phone && c.whatsapp_consent === true && c.whatsapp_opted_out !== true)
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setClients(data);
    } catch { setClients([]); }
    finally { setClientsLoading(false); }
  };

  const goToStep = async (next) => {
    if (next === 1 && clients.length === 0) await loadClients();
    setStep(next);
  };

  const toggleClient = (c) => {
    setSelectedClients((prev) =>
      prev.find((x) => x.id === c.id) ? prev.filter((x) => x.id !== c.id) : [...prev, c],
    );
  };

  const handleCreate = async () => {
    if (!campaignName.trim()) { setCreateError('Campaign name is required.'); return; }
    if (!selectedTemplate)    { setCreateError('Select a template.'); return; }
    if (selectedClients.length === 0) { setCreateError('Select at least one recipient.'); return; }
    setCreating(true);
    setCreateError(null);
    try {
      await createWACampaign({
        name: campaignName.trim(),
        templateId: selectedTemplate.id,
        recipientUserIds: selectedClients.map((c) => c.id),
      });
      setShowWizard(false);
      loadCampaigns();
    } catch (e) {
      setCreateError(e?.message || 'Failed to create campaign.');
    } finally {
      setCreating(false);
    }
  };

  const handleExecute = async (campaignId) => {
    if (!window.confirm('Execute this campaign? Messages will be sent (or mock-logged) to all pending recipients.')) return;
    setExecuting(campaignId);
    setExecResult(null);
    try {
      const res = await executeCampaign(campaignId);
      setExecResult(res);
      loadCampaigns();
    } catch (e) {
      setExecResult({ error: e?.message || 'Execution failed.' });
    } finally {
      setExecuting(null);
    }
  };

  // Preview rendered template for selected recipients
  const previewMessage = selectedTemplate
    ? selectedTemplate.body.replace(/\{\{name\}\}/g, selectedClients[0]?.name || 'Customer')
    : '';

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
            <BarChart2 size={22} className="text-purple-600" />
            Campaigns
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Bulk WhatsApp Campaigns
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadCampaigns} disabled={loading} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all disabled:opacity-50">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={openWizard}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-primary/90 transition-all"
          >
            <Plus size={16} /> New Campaign
          </button>
        </div>
      </div>

      <WAMockBanner />

      {/* Execution result */}
      {execResult && (
        <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${execResult.error ? 'bg-red-50 border-red-200' : execResult.mockMode ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
          {execResult.error
            ? <X size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
            : execResult.mockMode
              ? <AlertTriangle size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
              : <CheckCircle2 size={15} className="text-emerald-600 flex-shrink-0 mt-0.5" />}
          <div className="text-sm">
            {execResult.error
              ? <span className="text-red-700">{execResult.error}</span>
              : execResult.mockMode
                ? <span className="text-amber-800"><strong>Mock campaign executed.</strong> {execResult.sent} messages mock-logged{execResult.skipped ? `, ${execResult.skipped} skipped` : ''}. No real WhatsApp messages were delivered.</span>
                : <span className="text-emerald-800"><strong>Campaign done.</strong> {execResult.sent} sent, {execResult.failed} failed{execResult.skipped ? `, ${execResult.skipped} skipped` : ''}.</span>}
          </div>
          <button onClick={() => setExecResult(null)} className="ml-auto text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Campaign list */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-8">
          <Loader2 size={16} className="animate-spin" /> Loading campaigns…
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">{error}</div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-slate-400 space-y-2">
          <BarChart2 size={28} className="mx-auto opacity-30" />
          <p className="font-semibold">No campaigns yet</p>
          <p className="text-xs">Create your first campaign to send a bulk WhatsApp message.</p>
          <button onClick={() => navigate('/admin/whatsapp/contacts')} className="text-xs text-primary underline">
            Set up customer consent first →
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-slate-900">{c.name}</p>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg ${STATUS_STYLES[c.status] || STATUS_STYLES.draft}`}>
                      {c.status}
                    </span>
                    {c.mockMode === true && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg bg-amber-100 text-amber-700">
                        mock
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Template: <span className="font-semibold text-slate-600">{c.templateSnapshot?.name}</span>
                    {' · '}
                    {c.recipientCount} recipients
                    {c.skippedCount > 0 && ` · ${c.skippedCount} skipped`}
                    {c.status !== 'draft' && ` · ${c.sentCount} sent · ${c.failedCount} failed`}
                  </p>
                </div>
                {c.status === 'draft' && (
                  <button
                    onClick={() => handleExecute(c.id)}
                    disabled={executing === c.id}
                    className="flex items-center gap-1.5 bg-primary text-white px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50 flex-shrink-0"
                  >
                    {executing === c.id
                      ? <><Loader2 size={13} className="animate-spin" /> Running…</>
                      : <><Play size={13} /> Execute</>}
                  </button>
                )}
              </div>
              {c.status === 'draft' && (
                <p className="text-[10px] text-amber-600 font-semibold mt-2">
                  Server-side mock mode is authoritative. In live mode, only Meta-approved templates
                  are sent and consent is re-checked for every recipient.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Create Campaign Wizard Modal ── */}
      {showWizard && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="font-black text-slate-900 uppercase text-sm tracking-wider">
                New Campaign
              </h2>
              <button onClick={() => setShowWizard(false)} className="p-1.5 hover:bg-slate-100 rounded-lg">
                <X size={16} />
              </button>
            </div>

            {/* Step indicators */}
            <div className="flex gap-0 px-6 pt-4">
              {STEPS.map((s, i) => (
                <div key={s} className="flex items-center flex-1">
                  <div className={`flex items-center gap-1.5 text-xs font-bold ${i <= step ? 'text-primary' : 'text-slate-400'}`}>
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${i < step ? 'bg-primary text-white' : i === step ? 'bg-primary/20 text-primary' : 'bg-slate-100 text-slate-400'}`}>
                      {i < step ? '✓' : i + 1}
                    </span>
                    <span className="hidden sm:inline">{s}</span>
                  </div>
                  {i < STEPS.length - 1 && <ChevronRight size={14} className="text-slate-300 mx-1 flex-shrink-0" />}
                </div>
              ))}
            </div>

            {/* Step body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {createError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-700">{createError}</div>
              )}

              {/* Step 0: Select Template */}
              {step === 0 && (
                <>
                  <p className="text-xs text-slate-500">Choose a message template for this campaign.</p>
                  {tmplLoading ? (
                    <div className="flex items-center gap-2 text-slate-400 text-xs py-4"><Loader2 size={14} className="animate-spin" /> Loading templates…</div>
                  ) : templates.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      No templates found.{' '}
                      <button onClick={() => { setShowWizard(false); navigate('/admin/whatsapp/templates'); }} className="text-primary underline">
                        Create a template first
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {templates.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => setSelectedTemplate(t)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${selectedTemplate?.id === t.id ? 'border-primary bg-primary/5' : 'border-slate-200 hover:border-slate-300'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-sm text-slate-900">{t.name}</p>
                            <div className="flex gap-1 flex-shrink-0">
                              <span className="text-[10px] font-bold uppercase bg-slate-100 text-slate-500 px-2 py-0.5 rounded">{t.category}</span>
                              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                t.metaStatus === 'approved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-700'
                              }`}>
                                {t.metaStatus || 'draft'}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{t.body}</p>
                          {t.metaStatus !== 'approved' && (
                            <p className="text-[10px] text-amber-600 font-semibold mt-1">
                              Not Meta-approved — live execution will skip this template.
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Step 1: Select Recipients */}
              {step === 1 && (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500">Select consented customers to receive this message.</p>
                    <span className="text-xs font-bold text-primary">{selectedClients.length} selected</span>
                  </div>
                  {clientsLoading ? (
                    <div className="flex items-center gap-2 text-slate-400 text-xs py-4"><Loader2 size={14} className="animate-spin" /> Loading clients…</div>
                  ) : clients.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      No consented customers found.{' '}
                      <button onClick={() => { setShowWizard(false); navigate('/admin/whatsapp/contacts'); }} className="text-primary underline">
                        Grant consent first
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => setSelectedClients(selectedClients.length === clients.length ? [] : [...clients])}
                        className="text-xs text-primary font-semibold hover:underline"
                      >
                        {selectedClients.length === clients.length ? 'Deselect all' : 'Select all'}
                      </button>
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {clients.map((c) => {
                          const sel = !!selectedClients.find((x) => x.id === c.id);
                          return (
                            <button
                              key={c.id}
                              onClick={() => toggleClient(c)}
                              className={`w-full text-left p-2.5 rounded-xl border flex items-center gap-3 transition-all ${sel ? 'border-primary bg-primary/5' : 'border-slate-200 hover:border-slate-300'}`}
                            >
                              <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border ${sel ? 'bg-primary border-primary' : 'border-slate-300'}`}>
                                {sel && <span className="text-white text-[10px] font-bold">✓</span>}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                                <p className="text-[10px] text-slate-400">+91 {c.phone}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}

              {/* Step 2: Preview & Create */}
              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                      Campaign Name *
                    </label>
                    <input
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      placeholder="e.g. October Invoice Reminder"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Summary</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold">Template:</span> <span>{selectedTemplate?.name}</span>
                      <span className="font-semibold">Recipients:</span> <span>{selectedClients.length} consented customers</span>
                    </div>
                  </div>

                  {selectedTemplate && selectedClients.length > 0 && (
                    <div>
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2">
                        Message Preview (first recipient)
                      </p>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                        <p className="text-sm text-slate-800 whitespace-pre-line font-mono">{previewMessage}</p>
                      </div>
                    </div>
                  )}

                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2">
                    <AlertTriangle size={13} className="text-amber-500 flex-shrink-0 mt-0.5" />
                    <p className="text-[10px] text-amber-800">
                      The campaign will be saved as a <strong>draft</strong>. No messages are sent until you click Execute on the campaign.
                      In mock mode, execution logs messages without real delivery.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-3 px-6 py-4 border-t border-slate-100">
              {step > 0 && (
                <button
                  onClick={() => setStep((s) => s - 1)}
                  className="px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  Back
                </button>
              )}
              <div className="flex-1" />
              {step < STEPS.length - 1 ? (
                <button
                  onClick={() => goToStep(step + 1)}
                  disabled={(step === 0 && !selectedTemplate) || (step === 1 && selectedClients.length === 0)}
                  className="px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50 flex items-center gap-2"
                >
                  Next <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  onClick={handleCreate}
                  disabled={creating || !campaignName.trim()}
                  className="px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50 flex items-center gap-2"
                >
                  {creating ? <><Loader2 size={14} className="animate-spin" /> Creating…</> : 'Create Campaign'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
