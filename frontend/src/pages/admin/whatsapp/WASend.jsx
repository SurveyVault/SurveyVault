import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import { sendWhatsApp, listWATemplates } from '../../../services/whatsappService';
import { MessageSquare, ArrowLeft, Search, X, User, CheckCircle2, AlertTriangle, Loader2, BookOpen } from 'lucide-react';
import WAMockBanner from './WAMockBanner';

function makeIdempotencyKey(uid, phone) {
  return `${uid}-${phone}-${Date.now().toString(36)}`;
}

function extractVars(template) {
  if (!template) return [];
  if (Array.isArray(template.variables) && template.variables.length) return template.variables;
  return [...new Set([...String(template.body || '').matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];
}

export default function WASend() {
  const navigate = useNavigate();

  const [clients, setClients]             = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [search, setSearch]               = useState('');
  const [selected, setSelected]           = useState(null);
  const [showDropdown, setShowDropdown]   = useState(false);
  const [mode, setMode]                   = useState('text');
  const [message, setMessage]             = useState('');
  const [templates, setTemplates]         = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateParams, setTemplateParams] = useState({});
  const [sending, setSending]             = useState(false);
  const [result, setResult]               = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'client'));
    getDocs(q)
      .then(snap => {
        const data = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(c => c.phone)
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setClients(data);
      })
      .catch(() => {})
      .finally(() => setClientsLoading(false));

    listWATemplates(false)
      .then(d => setTemplates(d.templates || []))
      .catch(() => setTemplates([]))
      .finally(() => setTemplatesLoading(false));
  }, []);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || null,
    [templates, selectedTemplateId],
  );
  const templateVars = useMemo(() => extractVars(selectedTemplate), [selectedTemplate]);

  const filtered = clients.filter(
    c =>
      !search ||
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search),
  );

  const handleSelect = (client) => {
    setSelected(client);
    setSearch(client.name);
    setShowDropdown(false);
    setResult(null);
  };

  const handleClear = () => {
    setSelected(null);
    setSearch('');
    setResult(null);
  };

  const templateParamsComplete = templateVars.every(
    (v) => String(templateParams[v] || '').trim() !== '',
  );

  const canSend = Boolean(selected) && !sending && (
    mode === 'text'
      ? message.trim() && message.length <= 1024
      : selectedTemplate && templateParamsComplete
  );

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    setResult(null);
    const key = makeIdempotencyKey('admin', selected.phone);
    try {
      const data = mode === 'template'
        ? await sendWhatsApp(selected.phone, null, key, {
          messageType: 'template',
          templateId: selectedTemplate.id,
          templateParams,
        })
        : await sendWhatsApp(selected.phone, message.trim(), key);
      setResult({ ...data, error: null });
      if (!data.mockMode) {
        setMessage('');
        setSelected(null);
        setSearch('');
        setTemplateParams({});
      }
    } catch (err) {
      const msg = err?.message || 'Unknown error';
      setResult({ success: false, error: msg });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
            <MessageSquare size={22} className="text-emerald-600" />
            Send Message
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Direct WhatsApp to a Client
          </p>
        </div>
      </div>

      <WAMockBanner />

      {/* Result banner */}
      {result && (
        <div
          className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${
            result.success
              ? result.mockMode
                ? 'bg-amber-50 border-amber-200'
                : 'bg-emerald-50 border-emerald-200'
              : 'bg-red-50 border-red-200'
          }`}
        >
          {result.success ? (
            result.mockMode ? (
              <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
            )
          ) : (
            <X size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
          )}
          <div className="text-sm">
            {result.success && result.mockMode && (
              <>
                <strong className="text-amber-800">Mock send logged.</strong>
                <span className="text-amber-700">
                  {' '}No real WhatsApp message was delivered. The mock log entry has been recorded.
                  To send real messages, disable mock mode in{' '}
                  <button
                    onClick={() => navigate('/admin/whatsapp/settings')}
                    className="underline font-semibold"
                  >
                    WA Settings
                  </button>
                  .
                </span>
              </>
            )}
            {result.success && !result.mockMode && (
              <>
                <strong className="text-emerald-800">Sent.</strong>
                <span className="text-emerald-700"> Message delivered. ID: {result.messageId}</span>
              </>
            )}
            {!result.success && (
              <>
                <strong className="text-red-700">Error:</strong>
                <span className="text-red-600"> {result.error}</span>
              </>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-3xl">
        {/* Step 1 — Recipient */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-xs font-black text-slate-500 uppercase tracking-wider">
            1 — Select Recipient
          </h2>

          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => { setSearch(e.target.value); setShowDropdown(true); setSelected(null); }}
              onFocus={() => setShowDropdown(true)}
              placeholder={clientsLoading ? 'Loading clients…' : 'Search by name or phone…'}
              disabled={clientsLoading}
              className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 bg-slate-50 focus:bg-white disabled:opacity-60"
            />
          </div>

          {showDropdown && search && !selected && (
            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 shadow-sm max-h-48 overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="text-xs text-slate-400 p-3 text-center">No clients found</p>
              ) : (
                filtered.map(c => (
                  <button
                    key={c.id}
                    onClick={() => handleSelect(c)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 text-left transition-colors"
                  >
                    <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold text-xs flex-shrink-0">
                      {(c.name?.[0] || '?').toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{c.name}</p>
                      <p className="text-xs text-slate-400">+91 {c.phone}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {selected && (
            <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
              <User size={14} className="text-emerald-600 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-emerald-800">{selected.name}</p>
                <p className="text-xs text-emerald-600">+91 {selected.phone}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase text-emerald-700">
                  {selected.whatsapp_consent === true && selected.whatsapp_opted_out !== true
                    ? 'Consented'
                    : 'No consent'}
                </p>
              </div>
              <button
                onClick={handleClear}
                className="text-emerald-400 hover:text-emerald-600 transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => setMode('text')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'text' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <MessageSquare size={13} /> Free-form text
            </button>
            <button
              onClick={() => setMode('template')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'template' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <BookOpen size={13} /> Approved template
            </button>
          </div>
        </div>

        {/* Step 2 — Compose */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-xs font-black text-slate-500 uppercase tracking-wider">
            2 — Compose Message
          </h2>

          {mode === 'text' ? (
            <>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={5}
                placeholder="Type your message here…"
                className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 bg-slate-50 focus:bg-white resize-none"
              />

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{message.length} / 1024 characters</span>
                {message.length > 1024 && (
                  <span className="text-red-500 font-semibold">Too long</span>
                )}
              </div>

              <p className="text-[10px] text-amber-600 font-semibold">
                Live free-form text is only allowed inside the 24-hour customer service window.
                Outside it, use an approved template.
              </p>
            </>
          ) : (
            <>
              <select
                value={selectedTemplateId}
                onChange={(e) => {
                  setSelectedTemplateId(e.target.value);
                  setTemplateParams({});
                }}
                disabled={templatesLoading}
                className="w-full p-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              >
                <option value="">
                  {templatesLoading ? 'Loading templates…' : 'Select an approved template…'}
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.metaStatus || 'draft'})
                  </option>
                ))}
              </select>

              {selectedTemplate && (
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                    Preview
                  </p>
                  <p className="text-xs text-slate-700 font-mono whitespace-pre-line">
                    {selectedTemplate.body}
                  </p>
                  {selectedTemplate.metaStatus !== 'approved' && (
                    <p className="text-[10px] text-amber-600 font-semibold mt-2">
                      This template is not Meta-approved. Live sending will be blocked.
                    </p>
                  )}
                </div>
              )}

              {templateVars.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Template Variables
                  </p>
                  {templateVars.map((v) => (
                    <div key={v}>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1 font-mono">
                        {`{{${v}}}`}
                      </label>
                      <input
                        value={templateParams[v] || ''}
                        onChange={(e) => setTemplateParams((p) => ({ ...p, [v]: e.target.value }))}
                        placeholder={v === 'name' ? selected?.name || '' : ''}
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  ))}
                </div>
              )}
              {!templatesLoading && templates.length === 0 && (
                <p className="text-xs text-amber-600 font-semibold">
                  No templates found.{' '}
                  <button
                    onClick={() => navigate('/admin/whatsapp/templates')}
                    className="underline"
                  >
                    Create one first
                  </button>
                  .
                </p>
              )}
            </>
          )}

          <button
            onClick={handleSend}
            disabled={!canSend}
            className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              canSend
                ? 'bg-primary text-white hover:bg-primary/90 cursor-pointer'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            {sending ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Sending…
              </>
            ) : (
              <>
                <MessageSquare size={15} />
                {mode === 'template' ? 'Send Template' : 'Send Message'}
              </>
            )}
          </button>

          <p className="text-[10px] text-amber-600 font-semibold text-center">
            In mock mode no real messages are delivered — a log entry is created instead.
          </p>
        </div>
      </div>
    </div>
  );
}
