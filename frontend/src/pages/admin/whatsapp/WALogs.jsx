import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, ArrowLeft, Search, Filter, RefreshCw, Loader2 } from 'lucide-react';
import WAMockBanner from './WAMockBanner';
import { getWALogs } from '../../../services/whatsappService';

const STATUS_STYLES = {
  sent:   'bg-emerald-100 text-emerald-700',
  mock:   'bg-amber-100 text-amber-700',
  failed: 'bg-red-100 text-red-700',
};

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function WALogs() {
  const navigate = useNavigate();

  const [logs, setLogs]                   = useState([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState(null);
  const [search, setSearch]               = useState('');
  const [filterStatus, setFilterStatus]   = useState('all');

  const loadLogs = useCallback(() => {
    setLoading(true);
    setError(null);
    getWALogs(100)
      .then(d => setLogs(d.logs || []))
      .catch(err => setError(err?.message || 'Failed to load logs'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  const filtered = logs.filter(l => {
    const matchStatus = filterStatus === 'all' || l.status === filterStatus;
    const matchSearch =
      !search ||
      (l.phone || '').includes(search) ||
      (l.messagePreview || '').toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
            <ClipboardList size={22} className="text-slate-600" />
            Message Logs
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Full Audit Trail
          </p>
        </div>
        <button
          onClick={loadLogs}
          disabled={loading}
          className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all disabled:opacity-50"
          title="Refresh"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <WAMockBanner />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by masked phone or message…"
            className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 bg-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={15} className="text-slate-400 flex-shrink-0" />
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="py-2.5 px-3 border border-slate-200 rounded-xl text-sm focus:outline-none bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="sent">Sent</option>
            <option value="mock">Mock</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-400 text-sm">
          <Loader2 size={16} className="animate-spin" />
          Loading logs…
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Phone (masked)
                  </th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider hidden md:table-cell">
                    Message
                  </th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-left px-5 py-3 text-[10px] font-black text-slate-500 uppercase tracking-wider hidden lg:table-cell">
                    Sent At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-slate-400 text-sm">
                      {logs.length === 0 ? 'No log entries yet.' : 'No entries match the current filter.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map(l => (
                    <tr key={l.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-mono text-sm text-slate-700">{l.phone}</p>
                        {l.callerUid && (
                          <p className="text-[10px] text-slate-400 mt-0.5">uid: {l.callerUid}</p>
                        )}
                      </td>
                      <td className="px-5 py-3 hidden md:table-cell">
                        <p className="text-slate-600 text-xs line-clamp-2 max-w-xs">
                          {l.messagePreview || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg ${STATUS_STYLES[l.status] || 'bg-slate-100 text-slate-500'}`}>
                          {l.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 hidden lg:table-cell">
                        <span className="text-xs text-slate-400">{formatDate(l.sentAt)}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
            <p className="text-xs text-slate-400">
              {filtered.length} of {logs.length} entries
            </p>
            <p className="text-[10px] text-slate-400">
              Phone numbers are masked to last 4 digits by the server.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
