import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Smartphone, CheckCircle2, AlertTriangle, Loader2, ShieldCheck, ExternalLink,
} from 'lucide-react';
import { exchangeWhatsAppEmbeddedSignup } from '../../../services/whatsappService';
import { isAllowedFacebookOrigin } from '../../../services/whatsappOrigins';

const FB_SCRIPT_ID = 'facebook-jssdk';
const GRAPH_VERSION = String(import.meta.env.VITE_WHATSAPP_GRAPH_VERSION || 'v25.0').trim();
const APP_ID = String(import.meta.env.VITE_WHATSAPP_APP_ID || '').trim();
const CONFIG_ID = String(import.meta.env.VITE_WHATSAPP_CONFIG_ID || '').trim();

const REQUIRED_CONFIG = [
  { name: 'VITE_WHATSAPP_APP_ID', value: APP_ID },
  { name: 'VITE_WHATSAPP_CONFIG_ID', value: CONFIG_ID },
];
const MISSING_CONFIG = REQUIRED_CONFIG
  .filter(({ value }) => !value)
  .map(({ name }) => name);
const CONFIGURED = MISSING_CONFIG.length === 0;

function configurationErrorMessage(missing = MISSING_CONFIG) {
  return `Embedded Signup is not configured. Missing ${missing.join(', ')}. ` +
    'Set the Vite environment values at build time and redeploy the frontend.';
}

function parseMessageData(raw) {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw && typeof raw === 'object' ? raw : null;
}

export default function WAEmbeddedSignup() {
  const navigate = useNavigate();
  const [sdkReady, setSdkReady] = useState(Boolean(window.FB));
  const [sdkError, setSdkError] = useState(null);
  const [sessionInfo, setSessionInfo] = useState(null);
  const [code, setCode] = useState(null);
  const [linking, setLinking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const exchangingRef = useRef(false);

  useEffect(() => {
    if (!APP_ID) return undefined;

    const init = () => {
      try {
        window.FB.init({
          appId: APP_ID,
          autoLogAppEvents: true,
          xfbml: true,
          version: GRAPH_VERSION,
        });
        setSdkReady(true);
      } catch (e) {
        setSdkError(e?.message || 'Failed to initialise the Facebook SDK.');
      }
    };

    if (window.FB) {
      init();
      return undefined;
    }

    window.fbAsyncInit = init;
    if (!document.getElementById(FB_SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = FB_SCRIPT_ID;
      script.async = true;
      script.defer = true;
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.onerror = () => setSdkError('Could not load the Facebook SDK. Check your network and Content Security Policy.');
      document.body.appendChild(script);
    }
    return undefined;
  }, []);

  useEffect(() => {
    function onMessage(event) {
      if (!isAllowedFacebookOrigin(event.origin)) return;
      const data = parseMessageData(event.data);
      if (!data || data.type !== 'WA_EMBEDDED_SIGNUP') return;

      const info = data.data || {};
      if (info.event === 'CANCEL') {
        setError('Embedded Signup was cancelled. No changes were made.');
        return;
      }
      if (info.event === 'ERROR') {
        setError(info.error_message || 'Meta reported an error during Embedded Signup.');
        return;
      }
      if (info.event === 'FINISH' || info.event === 'FINISH_ONLY_WABA') {
        const next = {
          wabaId: info.waba_id || info.wabaId,
          phoneNumberId: info.phone_number_id || info.phoneNumberId,
          businessId: info.business_id || info.businessId,
        };
        if (next.wabaId) setSessionInfo(next);
      }
    }

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!code || !sessionInfo || exchangingRef.current) return;
    exchangingRef.current = true;
    setLinking(true);
    setError(null);
    exchangeWhatsAppEmbeddedSignup({ code, sessionInfo })
      .then((data) => setResult(data))
      .catch((err) => setError(err?.message || 'Failed to link the WhatsApp Business account.'))
      .finally(() => {
        exchangingRef.current = false;
        setLinking(false);
        setCode(null);
      });
  }, [code, sessionInfo]);

  const handleConnect = () => {
    setError(null);
    setResult(null);
    setSessionInfo(null);
    setCode(null);

    if (!CONFIGURED) {
      setError(configurationErrorMessage());
      return;
    }

    if (!window.FB) {
      setError('Facebook SDK is not ready yet. Wait a moment and try again.');
      return;
    }

    window.FB.login((response) => {
      const authCode = response?.authResponse?.code;
      if (!authCode) {
        setError('Meta did not return an authorization code. Please try again.');
        return;
      }
      setCode(authCode);
    }, {
      config_id: CONFIG_ID,
      response_type: 'code',
      override_default_response_type: true,
      extras: {
        featureType: 'whatsapp_business_app_onboarding',
        sessionInfoVersion: '3',
        setup: {},
      },
    });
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
            <Smartphone size={22} className="text-emerald-600" />
            Embedded Signup
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Coexistence — keep the existing WhatsApp Business number
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <ShieldCheck size={15} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-blue-800 space-y-1">
          <p>
            This flow uses Meta Embedded Signup with
            <code className="mx-1 bg-white/60 px-1 rounded">whatsapp_business_app_onboarding</code>
            (Coexistence). It does not register a new number, does not send OTPs, and does not
            disconnect the WhatsApp Business app.
          </p>
          <p>
            The authorization code is exchanged server-side. The temporary token is used once to
            subscribe the app and is never stored. A permanent system-user token must still be set
            as the <code className="bg-white/60 px-1 rounded">WHATSAPP_API_TOKEN</code> secret.
          </p>
          <p>
            This page does not verify Coexistence. Confirm the onboarding result in the Meta
            dashboard before treating the existing WhatsApp Business number as linked.
          </p>
        </div>
      </div>

      {!CONFIGURED && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-amber-800 space-y-1">
            <p className="font-bold">Frontend configuration is incomplete.</p>
            <p>Missing at build time: <span className="font-mono">{MISSING_CONFIG.join(', ')}</span></p>
            <p>Set these Vite environment variables and rebuild the frontend:</p>
            <p className="font-mono">VITE_WHATSAPP_APP_ID</p>
            <p className="font-mono">VITE_WHATSAPP_CONFIG_ID</p>
            <p className="font-mono">VITE_WHATSAPP_GRAPH_VERSION (optional, default v25.0)</p>
          </div>
        </div>
      )}

      {sdkError && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-700">{sdkError}</p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}

      {result && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={17} className="text-emerald-600" />
            <p className="font-bold text-emerald-900 text-sm">WhatsApp Business account linked</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-emerald-800">
            <span className="font-semibold">WABA ID:</span>
            <span className="font-mono">{result.wabaId}</span>
            <span className="font-semibold">Phone Number ID:</span>
            <span className="font-mono">{result.phoneNumberId}</span>
            <span className="font-semibold">Display number:</span>
            <span>{result.phoneDisplayNumber || '—'}</span>
            <span className="font-semibold">Backend coexistence flag:</span>
            <span>{result.coexistence ? 'Recorded — verify in Meta' : 'Not recorded'}</span>
          </div>
          <p className="text-xs text-emerald-700">
            {result.nextStep || 'Set the WHATSAPP_API_TOKEN secret before enabling live mode.'}
          </p>
          <p className="text-[10px] text-emerald-600">
            This page only reports that Meta accepted the link. Test a real send only after the
            permanent token secret is configured and mock mode is disabled intentionally.
          </p>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 max-w-xl">
        <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
          Link existing WhatsApp Business number
        </p>
        <p className="text-xs text-slate-500">
          Continue in the Meta popup and approve access for this business. This page never calls
          register, migrate, deregister, or disconnect endpoints for the existing WhatsApp Business
          app number. Confirm Coexistence status in Meta before live sends.
        </p>

        <button
          onClick={handleConnect}
          disabled={!sdkReady || !CONFIGURED || linking}
          className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-400"
        >
          {linking || (code && !result) ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Linking…
            </>
          ) : (
            <>
              <ExternalLink size={15} />
              Continue with Facebook
            </>
          )}
        </button>

        {sessionInfo && (
          <div className="text-[10px] text-slate-400 font-mono">
            Session: WABA {sessionInfo.wabaId || '—'} · Phone {sessionInfo.phoneNumberId || '—'}
          </div>
        )}

        <div className="border-t border-slate-100 pt-3 space-y-1">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Required backend secrets
          </p>
          <p className="text-xs text-slate-500 font-mono">WHATSAPP_APP_ID</p>
          <p className="text-xs text-slate-500 font-mono">WHATSAPP_APP_SECRET</p>
          <p className="text-xs text-slate-500 font-mono">WHATSAPP_API_TOKEN (permanent)</p>
          <p className="text-xs text-slate-500 font-mono">WHATSAPP_PHONE_NUMBER_ID</p>
          <p className="text-xs text-slate-500 font-mono">WHATSAPP_VERIFY_TOKEN</p>
        </div>
      </div>
    </div>
  );
}
