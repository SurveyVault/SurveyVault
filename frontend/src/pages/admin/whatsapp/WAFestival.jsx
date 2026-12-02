import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Star, ArrowLeft, Plus, Trash2, Edit2, Calendar,
  Loader2, RefreshCw, X, AlertTriangle,
} from 'lucide-react';
import WAMockBanner from './WAMockBanner';
import {
  listFestivalEvents, createFestivalEvent,
  updateFestivalEvent, archiveFestivalEvent,
} from '../../../services/whatsappService';
import { listWATemplates } from '../../../services/whatsappService';

const EMPTY_FORM = { name: '', date: '', templateId: '' };

export default function WAFestival() {
  const navigate = useNavigate();

  const [events, setEvents]         = useState([]);
  const [templates, setTemplates]   = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [showForm, setShowForm]     = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm]             = useState(EMPTY_FORM);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState(null);
  const [archiving, setArchiving]   = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ev, tmpl] = await Promise.all([
        listFestivalEvents(false),
        listWATemplates(false),
      ]);
      setEvents(ev.events || []);
      setTemplates((tmpl.templates || []).filter(t => !t.archived));
    } catch (e) {
      setError(e?.message || 'Failed to load festival events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openNew = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (ev) => {
    setEditTarget(ev);
    setForm({ name: ev.name, date: ev.date, templateId: ev.templateId || '' });
    setFormError(null);
    setShowForm(true);
  };

  const closeForm = () => { setShowForm(false); setEditTarget(null); setFormError(null); };

  const handleSave = async () => {
    if (!form.name.trim() || !form.date) {
      setFormError('Festival name and date are required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: form.name.trim(),
        date: form.date,
        templateId: form.templateId || null,
      };
      if (editTarget) {
        await updateFestivalEvent({ id: editTarget.id, ...payload });
      } else {
        await createFestivalEvent(payload);
      }
      closeForm();
      load();
    } catch (e) {
      setFormError(e?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id, name) => {
    if (!window.confirm(`Archive "${name}"? It will no longer trigger automatic messages.`)) return;
    setArchiving(id);
    try {
      await archiveFestivalEvent(id);
      load();
    } catch {
      // keep going
    } finally {
      setArchiving(null);
    }
  };

  const isPast = (dateStr) => dateStr && dateStr < new Date().toISOString().slice(0, 10);
  const isToday = (dateStr) => dateStr === new Date().toISOString().slice(0, 10);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
              <Star size={22} className="text-orange-500" />
              Festival Automation
            </h1>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
              Schedule Festival Messages
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-2xl font-bold text-sm hover:bg-primary/90 transition-all shadow-sm"
          >
            <Plus size={16} />
            Add Festival
          </button>
        </div>
      </div>

      <WAMockBanner />

      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <AlertTriangle size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-700">
          Festival events are saved to Firestore. The scheduled function runs daily at{' '}
          <strong>8:00 AM IST</strong> and sends the configured message to all consented clients
          when a festival event date matches today. All sends are idempotency-protected — each
          recipient receives at most one message per event per day.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Festival Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-slate-900 uppercase text-sm tracking-wider">
                {editTarget ? 'Edit Festival Event' : 'Add Festival Event'}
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

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Festival Name *
                </label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Diwali"
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  <Calendar size={11} className="inline mr-1" /> Date * (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  value={form.date}
                  onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Message Template (optional)
                </label>
                <select
                  value={form.templateId}
                  onChange={e => setForm(f => ({ ...f, templateId: e.target.value }))}
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none bg-white"
                >
                  <option value="">— Default greeting (no template) —</option>
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name} [{t.category}]</option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Use <strong>{'{{name}}'}</strong> and <strong>{'{{festival}}'}</strong> as variables.
                </p>
              </div>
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
                disabled={saving || !form.name.trim() || !form.date}
                className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Event'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Events list */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-8">
          <Loader2 size={16} className="animate-spin" /> Loading events…
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
              Scheduled Festival Events
            </p>
            <span className="text-xs font-bold text-slate-400">{events.length} event{events.length !== 1 ? 's' : ''}</span>
          </div>

          {events.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm space-y-2">
              <Star size={28} className="mx-auto opacity-20" />
              <p className="font-semibold">No festival events yet</p>
              <p className="text-xs">Click &ldquo;Add Festival&rdquo; to schedule your first event.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-50">
              {events.map(ev => {
                const past = isPast(ev.date);
                const today = isToday(ev.date);
                return (
                  <div key={ev.id} className={`px-5 py-4 flex items-center gap-4 ${past ? 'opacity-50' : ''}`}>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      today ? 'bg-orange-100' : 'bg-orange-50'
                    }`}>
                      <Star size={16} className="text-orange-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-900 text-sm">{ev.name}</p>
                        {today && (
                          <span className="text-[10px] font-bold bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full uppercase">
                            Today
                          </span>
                        )}
                        {past && !today && (
                          <span className="text-[10px] font-bold bg-slate-100 text-slate-400 px-2 py-0.5 rounded-full uppercase">
                            Past
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-slate-400 flex items-center gap-1">
                          <Calendar size={10} /> {ev.date}
                        </span>
                        {ev.templateId ? (
                          <span className="text-xs text-indigo-500 font-semibold">
                            {templates.find(t => t.id === ev.templateId)?.name || 'Template set'}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Default greeting</span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => openEdit(ev)}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors"
                        title="Edit"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleArchive(ev.id, ev.name)}
                        disabled={archiving === ev.id}
                        className="p-1.5 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 transition-colors disabled:opacity-50"
                        title="Archive"
                      >
                        {archiving === ev.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
