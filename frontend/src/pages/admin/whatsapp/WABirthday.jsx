import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cake, ArrowLeft, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import WAMockBanner from './WAMockBanner';
import { getBirthdaySettings, setBirthdaySettings } from '../../../services/whatsappService';
import { listWATemplates } from '../../../services/whatsappService';

export default function WABirthday() {
  const navigate = useNavigate();

  const [loading, setLoading]       = useState(true);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState(null);
  const [saved, setSaved]           = useState(false);
  const [templates, setTemplates]   = useState([]);

  const [enabled, setEnabled]       = useState(false);
  const [templateId, setTemplateId] = useState('');
  const [daysBefore, setDaysBefore] = useState('0');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settings, tmpl] = await Promise.all([
        getBirthdaySettings(),
        listWATemplates(false),
      ]);
      setEnabled(settings.enabled);
      setTemplateId(settings.templateId || '');
      setDaysBefore(String(settings.daysBefore ?? 0));
      setTemplates((tmpl.templates || []).filter(t => !t.archived));
    } catch (e) {
      setError(e?.message || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await setBirthdaySettings({
        enabled,
        templateId: templateId || null,
        daysBefore: parseInt(daysBefore, 10),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(e?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 lg:p-8 max-w-7xl mx-auto flex items-center gap-2 text-slate-400 text-sm py-16">
        <Loader2 size={16} className="animate-spin" /> Loading birthday settings…
      </div>
    );
  }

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
            <Cake size={22} className="text-pink-600" />
            Birthday Automation
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Auto-Send Birthday Greetings
          </p>
        </div>
      </div>

      <WAMockBanner />

      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <AlertTriangle size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-700">
          The scheduled Cloud Function runs daily at <strong>8:00 AM IST</strong> and sends greetings
          to clients whose <strong>Date of Birth</strong> (dob) field matches the target date.
          Add a client&apos;s date of birth in their <strong>Client Profile → Overview</strong> tab.
          Clients must also have WhatsApp consent enabled.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {saved && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={14} /> Settings saved successfully.
        </div>
      )}

      <div className="max-w-lg space-y-5">
        {/* Enable toggle */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-4">
          <div>
            <p className="font-bold text-slate-900 text-sm">Enable Birthday Messages</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically send a greeting on each client&apos;s birthday
            </p>
          </div>
          <button
            onClick={() => setEnabled(e => !e)}
            className={`w-12 h-6 rounded-full transition-colors relative flex-shrink-0 ${
              enabled ? 'bg-emerald-500' : 'bg-slate-200'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Template */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Message Template
          </label>
          <select
            value={templateId}
            onChange={e => setTemplateId(e.target.value)}
            className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:outline-none bg-slate-50"
          >
            <option value="">— Default greeting (no template) —</option>
            {templates.filter(t => t.category === 'birthday' || t.category === 'promotional').map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
            {templates.filter(t => t.category !== 'birthday' && t.category !== 'promotional').length > 0 && (
              <optgroup label="Other templates">
                {templates.filter(t => t.category !== 'birthday' && t.category !== 'promotional').map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </optgroup>
            )}
          </select>
          <p className="text-xs text-slate-400">
            Use <strong>{'{{name}}'}</strong> in the template body to personalise the greeting.
            Manage templates in the{' '}
            <button
              onClick={() => navigate('/admin/whatsapp/templates')}
              className="text-primary underline font-semibold"
            >
              Templates section
            </button>
            .
          </p>
        </div>

        {/* Timing */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <p className="text-xs font-black text-slate-500 uppercase tracking-wider">Timing</p>
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
              Send Days Before Birthday
            </label>
            <select
              value={daysBefore}
              onChange={e => setDaysBefore(e.target.value)}
              className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:outline-none bg-slate-50"
            >
              <option value="0">On the birthday (same day)</option>
              <option value="1">1 day before</option>
              <option value="2">2 days before</option>
            </select>
            <p className="text-xs text-slate-400 mt-2">
              The function always runs at <strong>8:00 AM IST</strong>. The send-time field is cosmetic only.
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-3 bg-primary text-white rounded-2xl font-bold text-sm hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2 transition-all"
        >
          {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Configuration'}
        </button>
      </div>
    </div>
  );
}
