import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, query, where, getCountFromServer, getDocs } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import {
  BarChart2, MessageSquare, Send, UserCheck, BookOpen,
  Cake, Star, ClipboardList, Settings2, ArrowLeft, ArrowRight, Smartphone,
} from 'lucide-react';
import WAMockBanner from './WAMockBanner';

const SECTIONS = [
  { to: '/admin/whatsapp/send',      label: 'Send Message',        icon: MessageSquare, desc: 'Direct message to any client',      color: 'text-emerald-600 bg-emerald-50' },
  { to: '/admin/whatsapp/campaigns', label: 'Campaigns',           icon: Send,          desc: 'Bulk message campaigns',            color: 'text-blue-600 bg-blue-50' },
  { to: '/admin/whatsapp/contacts',  label: 'Customer Selection',  icon: UserCheck,     desc: 'Manage consent & recipients',       color: 'text-violet-600 bg-violet-50' },
  { to: '/admin/whatsapp/templates', label: 'Templates',           icon: BookOpen,      desc: 'Reusable message templates',        color: 'text-amber-600 bg-amber-50' },
  { to: '/admin/whatsapp/birthday',  label: 'Birthday Automation', icon: Cake,          desc: 'Auto-send birthday greetings',      color: 'text-pink-600 bg-pink-50' },
  { to: '/admin/whatsapp/festival',  label: 'Festival Automation', icon: Star,          desc: 'Schedule festival messages',        color: 'text-orange-600 bg-orange-50' },
  { to: '/admin/whatsapp/logs',      label: 'Message Logs',        icon: ClipboardList, desc: 'Full audit trail of all sends',     color: 'text-slate-600 bg-slate-50' },
  { to: '/admin/whatsapp/settings',  label: 'WA Settings',         icon: Settings2,     desc: 'API credentials & mock mode',       color: 'text-red-600 bg-red-50' },
  { to: '/admin/whatsapp/embedded-signup', label: 'Embedded Signup', icon: Smartphone, desc: 'Link existing WhatsApp Business number', color: 'text-emerald-600 bg-emerald-50' },
];

// Count today's log entries from whatsapp_send_log (admin direct read is allowed)
async function fetchStats() {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [logsSnap, campaignsSnap, templatesSnap, totalLogsSnap] = await Promise.all([
    // Messages today: read log docs from midnight
    getDocs(query(
      collection(db, 'whatsapp_send_log'),
    )).catch(() => ({ size: 0 })),
    // Active campaigns (draft + running)
    getDocs(query(
      collection(db, 'wa_campaigns'),
      where('status', 'in', ['draft', 'running']),
    )).catch(() => ({ size: 0 })),
    // Templates saved (not archived)
    getDocs(query(
      collection(db, 'wa_templates'),
      where('archived', '==', false),
    )).catch(() => ({ size: 0 })),
    // Total sent
    getDocs(query(
      collection(db, 'whatsapp_send_log'),
      where('status', '==', 'sent'),
    )).catch(() => ({ size: 0 })),
  ]);

  return {
    today: logsSnap.size ?? 0,
    totalSent: totalLogsSnap.size ?? 0,
    activeCampaigns: campaignsSnap.size ?? 0,
    templatesSaved: templatesSnap.size ?? 0,
  };
}

export default function WADashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    fetchStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const tiles = [
    { label: 'Messages Today',   value: stats ? stats.today : '—' },
    { label: 'Total Sent',       value: stats ? stats.totalSent : '—' },
    { label: 'Active Campaigns', value: stats ? stats.activeCampaigns : '—' },
    { label: 'Templates Saved',  value: stats ? stats.templatesSaved : '—' },
  ];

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
            <BarChart2 size={22} className="text-emerald-600" />
            WhatsApp
          </h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
            Dashboard & Quick Access
          </p>
        </div>
      </div>

      <WAMockBanner />

      {/* Stat tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((s) => (
          <div key={s.label} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-3xl font-black text-slate-900 tracking-tight">{s.value}</p>
            <p className="text-sm font-semibold text-slate-700 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Section links */}
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Sections</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SECTIONS.map(({ to, label, icon: Icon, desc, color }) => (
            <Link
              key={to}
              to={to}
              className="group bg-white border border-slate-200 rounded-2xl p-4 hover:shadow-md transition-all flex flex-col gap-3"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${color}`}>
                <Icon size={17} />
              </div>
              <div className="flex-1">
                <p className="font-bold text-slate-900 text-sm">{label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
              </div>
              <ArrowRight size={14} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
