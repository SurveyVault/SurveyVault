import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Search, ChevronRight, MapPin, User, FileText, CheckCircle2, Clock } from 'lucide-react';
import { resolveTimestamp } from '../../utils/helpers';

export default function SubAdminDashboard() {
  const [requests, setRequests] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    let unsubs = [];

    getDoc(doc(db, 'users', user.uid)).then(d => {
      if (d.exists()) {
        const profileData = d.data();
        setProfile(profileData);

        const possibleIdsSet = new Set([user.uid]);
        if (profileData.phone) possibleIdsSet.add(`phone_${profileData.phone}`);
        if (profileData.clientId) possibleIdsSet.add(profileData.clientId);
        if (profileData.client_id) possibleIdsSet.add(profileData.client_id);
        const possibleIds = Array.from(possibleIdsSet).filter(Boolean);

        // Fail-safe timeout to ensure loading spinner doesn't stay forever
        const fallbackTimer = setTimeout(() => {
          setLoading(false);
        }, 3000);

        // 1. Fetch directly assigned requests
        const qDirect = query(
          collection(db, 'service_requests'),
          where('assigned_subadmin_id', 'in', possibleIds)
        );

        unsubs.push(onSnapshot(qDirect, (snap) => {
          clearTimeout(fallbackTimer);
          const data = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data(), _source: 'direct' }));
          setRequests(prev => {
            const merged = [...prev.filter(r => r._source !== 'direct'), ...data];
            merged.sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a));
            return merged;
          });
          setLoading(false);
        }, (err) => {
          console.error("Dashboard direct snap error:", err);
          clearTimeout(fallbackTimer);
          setLoading(false);
        }));

        // 2. Fetch clients assigned to this subadmin, then fetch their requests
        const qClients = query(
          collection(db, 'users'),
          where('assigned_subadmins', 'array-contains-any', possibleIds)
        );

        unsubs.push(onSnapshot(qClients, (clientSnap) => {
          const clientIds = clientSnap.docs.map(docSnap => docSnap.id);
          
          if (clientIds.length === 0) {
            setRequests(prev => prev.filter(r => r._source === 'direct'));
            setLoading(false);
            return;
          }

          // Chunk clientIds to max 10 for 'in' queries
          const chunks = [];
          for (let i = 0; i < clientIds.length; i += 10) {
            chunks.push(clientIds.slice(i, i + 10));
          }

          // Fetch requests for each chunk
          unsubs.slice(2).forEach(u => typeof u === 'function' && u());
          unsubs = unsubs.slice(0, 2);

          chunks.forEach(chunk => {
            const qChunk = query(
              collection(db, 'service_requests'),
              where('client_id', 'in', chunk)
            );
            unsubs.push(onSnapshot(qChunk, (reqSnap) => {
              const data = reqSnap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data(), _source: 'client' }));
              setRequests(prev => {
                const existingDirect = prev.filter(r => r._source === 'direct');
                const existingClient = prev.filter(r => r._source === 'client' && !chunk.includes(r.client_id));
                const merged = [...existingDirect, ...existingClient, ...data];
                
                const unique = Array.from(new Map(merged.map(item => [item.id, item])).values());
                unique.sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a));
                return unique;
              });
              setLoading(false);
            }, (err) => {
              console.error("Dashboard chunk snap error:", err);
              setLoading(false);
            }));
          });
        }, (err) => {
           console.error("Dashboard clients snap error:", err);
           setLoading(false);
        }));

      } else {
        setLoading(false);
      }
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });

    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, []);

  const filteredRequests = requests.filter(r => 
    (r.clientName || r.client_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.id || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const completedCount = requests.filter(r => r.status === 'completed' || r.status === 'converted').length;
  const pendingCount = requests.filter(r => r.status === 'pending' || !r.status).length;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800" style={{ fontFamily: "'Sora', sans-serif" }}>
            Welcome, {profile?.name || 'Sub-Admin'}
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {profile?.phone ? `Phone: ${profile.phone}` : 'Manage and upload documents for your assigned service requests.'}
          </p>
        </div>
        
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name or request ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full md:w-64 pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <ClipboardList size={24} className="mb-4 text-indigo-100" />
          <p className="text-sm font-bold text-indigo-100 uppercase tracking-wider mb-1">Total Assigned</p>
          <p className="text-4xl font-black">{requests.length}</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <CheckCircle2 size={24} className="mb-4 text-emerald-100" />
          <p className="text-sm font-bold text-emerald-100 uppercase tracking-wider mb-1">Completed</p>
          <p className="text-4xl font-black">{completedCount}</p>
        </div>
        <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <Clock size={24} className="mb-4 text-amber-100" />
          <p className="text-sm font-bold text-amber-100 uppercase tracking-wider mb-1">Pending</p>
          <p className="text-4xl font-black">{pendingCount}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 flex justify-center"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-12 text-center text-slate-500 bg-slate-50">
            {searchTerm ? 'No requests found matching your search.' : 'You have no requests assigned to you yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRequests.map(req => {
              return (
                <div 
                  key={req.id}
                  onClick={() => navigate(`/subadmin/client/${req.client_id || req.clientId}`)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-5 hover:bg-slate-50 cursor-pointer transition-colors gap-4 group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-500 font-bold flex items-center justify-center shrink-0 border border-indigo-100 shadow-sm group-hover:scale-105 transition-transform">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors flex items-center gap-2">
                        {req.clientName || req.client_name || 'Unnamed Client'}
                      </h3>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 font-medium">
                        <span className="flex items-center gap-1"><MapPin size={12} /> {req.locationDetails?.land_village || req.locationDetails?.land_district || 'Location not specified'}</span>
                        <span className="opacity-50">•</span>
                        <span className="uppercase tracking-wider font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {req.serviceType || req.service_type || 'Service'}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-0.5">Status</p>
                      <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                        {req.status || 'Pending'}
                      </span>
                    </div>
                    <ChevronRight size={20} className="text-slate-300 group-hover:text-indigo-500 transition-colors shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
