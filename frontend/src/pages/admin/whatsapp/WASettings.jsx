import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings2, ArrowLeft, Shield, AlertTriangle, CheckCircle2, Loader2, CheckCheck, XCircle, Smartphone, ExternalLink } from 'lucide-react';
import { getWAStatus, setWAMockMode } from '../../../services/whatsappService';

export default function WASettings() {
  const navigate = useNavigate();

  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);
  const [mockMode, setMockMode]   = useState(true);
  const [credentialsConfigured, setCredentialsConfigured] = useState(false);
  const [status, setStatus]       = useState({});
  const [saving, setSaving]       = useState(false);
  const [saveResult, setSaveResult] = useState(null); // 'ok' | 'error'

  useEffect(() => {
    getWAStatus()
      .then(d => {
        setMockMode(d.mockMode);
        setCredentialsConfigured(d.credentialsConfigured);
        setStatus(d || {});
      })
      .catch(err => setError(err?.message || 'Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async () => {
    const next = !mockMode;
    setSaving(true);
    setSaveResult(null);
    try {
      await setWAMockMode(next);
      setMockMode(next);
      setSaveResult('ok');
    } catch (err) {
      setSaveResult('error');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveResult(null), 3000);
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
            <Settings2 size={22} className="text-red-600" />
            WA Settings
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            API Credentials & Configuration
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-8">
          <Loader2 size={16} className="animate-spin" />
          Loading settings…
        </div>
      ) : error ? (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <XCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      ) : (
        <>
          {/* Mode status banner */}
          {mockMode ? (
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800">
                <strong>Mock mode is ON.</strong> No real WhatsApp messages will be sent. Safe to
                test the full UI workflow.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
              <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-emerald-800">
                <strong>Live mode is ON.</strong> Messages will be sent via the WhatsApp Cloud API.
              </p>
            </div>
          )}

          <div className="max-w-lg space-y-5">
            {/* Mock mode toggle */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Shield size={14} className="text-slate-500" />
                  Mock Mode
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  When on, logs messages without sending them
                </p>
              </div>
              <div className="flex items-center gap-2">
                {saving && <Loader2 size={14} className="animate-spin text-slate-400" />}
                {saveResult === 'ok' && <CheckCheck size={14} className="text-emerald-500" />}
                {saveResult === 'error' && <XCircle size={14} className="text-red-500" />}
                <button
                  onClick={handleToggle}
                  disabled={saving}
                  className={`w-12 h-6 rounded-full transition-colors relative flex-shrink-0 disabled:opacity-60 ${
                    mockMode ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      mockMode ? 'translate-x-0' : 'translate-x-6'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Credentials status */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
                API Credentials
              </p>
              <div className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm ${
                credentialsConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}>
                {credentialsConfigured ? (
                  <CheckCircle2 size={15} className="text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertTriangle size={15} className="text-amber-500 flex-shrink-0" />
                )}
                <span>
                  {credentialsConfigured
                    ? 'Credentials are configured (WHATSAPP_API_TOKEN + WHATSAPP_PHONE_NUMBER_ID).'
                    : 'Credentials are not configured. Real sends require both secrets set via Firebase CLI.'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Credentials are stored as Firebase Functions secrets — not accessible from this UI.
                Set them via the Firebase CLI:
              </p>
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-1">
                <p className="text-xs text-slate-500 font-mono">
                  firebase functions:secrets:set WHATSAPP_API_TOKEN
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  firebase functions:secrets:set WHATSAPP_PHONE_NUMBER_ID
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  firebase functions:secrets:set WHATSAPP_APP_SECRET
                </p>
              </div>
            </div>

            {/* Account configuration */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
                WhatsApp Business Account
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <span className="text-slate-500 font-semibold">Graph API version</span>
                <span className="font-mono text-slate-700">{status.graphApiVersion || 'v25.0'}</span>
                <span className="text-slate-500 font-semibold">WABA configured</span>
                <span className={status.wabaConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {status.wabaConfigured ? 'Yes' : 'No'}
                </span>
                <span className="text-slate-500 font-semibold">Phone number configured</span>
                <span className={status.phoneNumberConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {status.phoneNumberConfigured ? 'Yes' : 'No'}
                </span>
                <span className="text-slate-500 font-semibold">Coexistence</span>
                <span className={status.coexistenceEnabled ? 'text-emerald-700 font-bold' : 'text-slate-600 font-bold'}>
                  {status.coexistenceEnabled ? 'Enabled' : 'Not enabled'}
                </span>
                <span className="text-slate-500 font-semibold">Webhook signature secret</span>
                <span className={status.appSecretConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {status.appSecretConfigured ? 'Configured' : 'Missing'}
                </span>
                <span className="text-slate-500 font-semibold">Verify token</span>
                <span className={status.verifyTokenConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {status.verifyTokenConfigured ? 'Configured' : 'Missing'}
                </span>
              </div>
              <button
                onClick={() => navigate('/admin/whatsapp/embedded-signup')}
                className="w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 bg-emerald-600 text-white hover:bg-emerald-700 transition-all"
              >
                <Smartphone size={15} /> Embedded Signup (Coexistence)
                <ExternalLink size={13} />
              </button>
              <p className="text-[10px] text-slate-400">
                Use Embedded Signup to link the existing WhatsApp Business number. Template approval
                statuses are synced from Meta on the Templates page.
              </p>
            </div>

            {/* Webhook URL */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <p className="text-xs font-black text-slate-500 uppercase tracking-wider">Webhook</p>
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  Webhook URL
                </label>
                <input
                  readOnly
                  value="https://asia-south1-vault-f3d47.cloudfunctions.net/whatsappWebhook"
                  className="w-full p-3 border border-slate-200 rounded-xl text-xs bg-slate-50 text-slate-500 font-mono"
                />
              </div>
              <p className="text-xs text-slate-400">
                Register this URL in your Meta App Dashboard under WhatsApp → Configuration.
                Signature verification uses <code>WHATSAPP_APP_SECRET</code>.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
