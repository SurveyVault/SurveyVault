import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import { updateWAConsent } from '../../../services/whatsappService';
import { UserCheck, ArrowLeft, Search, CheckCircle2, XCircle, Loader2, AlertTriangle } from 'lucide-react';
import WAMockBanner from './WAMockBanner';

const STATUS_STYLES = {
  active:   'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-500',
  new:      'bg-blue-100 text-blue-700',
  blocked:  'bg-red-100 text-red-700',
};

export default function WAContacts() {
  const navigate = useNavigate();
  const [clients, setClients]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  // Map of userId → 'saving' | 'ok' | 'error'
  const [consentStates, setConsentStates] = useState({});

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'client'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setClients(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = clients.filter(
    (c) =>
      !search ||
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search),
  );

  const consentedCount = clients.filter(
    (c) => c.whatsapp_consent === true && c.whatsapp_opted_out !== true,
  ).length;

  const handleConsentToggle = async (client) => {
    const next = !(client.whatsapp_consent === true && client.whatsapp_opted_out !== true);
    setConsentStates((s) => ({ ...s, [client.id]: 'saving' }));
    try {
      await updateWAConsent(client.id, next);
      setConsentStates((s) => ({ ...s, [client.id]: 'ok' }));
      setTimeout(
        () => setConsentStates((s) => { const n = { ...s }; delete n[client.id]; return n; }),
        2000,
      );
    } catch {
      setConsentStates((s) => ({ ...s, [client.id]: 'error' }));
      setTimeout(
        () => setConsentStates((s) => { const n = { ...s }; delete n[client.id]; return n; }),
        3000,
      );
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
            <UserCheck size={22} className="text-violet-600" />
            Customer Selection
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            WhatsApp Consent Management
          </p>
        </div>
      </div>

      <WAMockBanner />

      {/* Consent summary */}
      <div className="flex flex-wrap gap-3">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
          <CheckCircle2 size={15} className="text-emerald-600" />
          <span className="text-sm font-bold text-emerald-800">{consentedCount} consented</span>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
          <XCircle size={15} className="text-slate-400" />
          <span className="text-sm font-bold text-slate-600">{clients.length - consentedCount} not consented</span>
        </div>
      </div>

      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
        <AlertTriangle size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800">
          Only customers who have explicitly consented will be included in campaigns.
          Do not assume consent from phone number storage alone.
        </p>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or phone…"
          className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 bg-white"
        />
      </div>

      {/* Client table */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-8">
          <Loader2 size={16} className="animate-spin" /> Loading clients…
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider">Customer</th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider hidden sm:table-cell">Phone</th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider hidden md:table-cell">Status</th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider">WA Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-slate-400 text-sm">
                      {clients.length === 0 ? 'No clients found.' : 'No clients match the search.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => {
                    const consented = c.whatsapp_consent === true && c.whatsapp_opted_out !== true;
                    const saving    = consentStates[c.id] === 'saving';
                    const hasError  = consentStates[c.id] === 'error';

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold text-xs flex-shrink-0">
                              {(c.name?.[0] || '?').toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{c.name || '—'}</p>
                              <p className="text-xs text-slate-400 sm:hidden">+91 {c.phone}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 hidden sm:table-cell">
                          <span className="font-mono text-xs text-slate-600">+91 {c.phone}</span>
                        </td>
                        <td className="px-5 py-3 hidden md:table-cell">
                          <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg ${STATUS_STYLES[c.status] || STATUS_STYLES.new}`}>
                            {c.status || 'new'}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleConsentToggle(c)}
                              disabled={saving}
                              title={consented ? 'Remove consent' : 'Grant consent'}
                              className={`w-11 h-6 rounded-full transition-colors relative flex-shrink-0 disabled:opacity-60 ${
                                consented ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                                  consented ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                            {saving && <Loader2 size={13} className="animate-spin text-slate-400" />}
                            {hasError && <span className="text-[10px] text-red-500 font-semibold">Error</span>}
                            {consented && !saving && (
                              <CheckCircle2 size={13} className="text-emerald-500" />
                            )}
                          </div>
                          {c.whatsapp_opted_out === true && (
                            <p className="text-[10px] text-red-500 mt-0.5 font-semibold">Opted out</p>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>{filtered.length} of {clients.length} clients</span>
            <span>{consentedCount} eligible for campaigns</span>
          </div>
        </div>
      )}
    </div>
  );
}
