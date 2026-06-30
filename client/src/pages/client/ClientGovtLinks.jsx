import { useState, useEffect } from 'react';
import { collection, query, orderBy, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Globe, ExternalLink, Compass } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import PendingApprovalState from '../../components/shared/PendingApprovalState';

export default function ClientGovtLinks() {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { user } = useOutletContext();

  useEffect(() => {
    // Only fetch active resources, ordered by display_order
    const q = query(
      collection(db, 'government_resources'), 
      orderBy('display_order', 'asc')
    );
    
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ resource_id: doc.id, ...doc.data() }));
      // Filter active resources in memory to avoid composite index requirements
      setLinks(data.filter(link => link.is_active));
      setLoading(false);
      setError(null);
    }, (error) => {
      console.error("Error fetching govt links:", error);
      setError("Unable to load resources. Please try again later.");
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (user?.status === 'new') {
    return <PendingApprovalState />;
  }

  return (
    <div className="max-w-5xl mx-auto pb-20 px-4 sm:px-0">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800" style={{ fontFamily: "'Sora', sans-serif" }}>Government Resources</h1>
        <p className="text-slate-500 text-sm mt-1">Official portals for land and property management</p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
             <span className="text-red-500 font-bold">!</span>
          </div>
          <div>
            <h3 className="text-red-800 font-bold text-sm">Error</h3>
            <p className="text-red-600 text-xs mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {links.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-3xl p-12 text-center shadow-sm">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <Compass className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-2">No Portals Available</h3>
          <p className="text-slate-500 max-w-sm mx-auto">
            Check back later for official land records and government portals.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {links.map((link) => (
            <a 
              key={link.resource_id} 
              href={link.url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col h-full group hover:border-blue-300 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
              
              <div className="relative z-10 flex-1">
                <div className="w-14 h-14 rounded-2xl bg-slate-50 text-slate-600 flex items-center justify-center mb-5 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors border border-slate-100 group-hover:border-blue-100 shadow-inner">
                  {link.icon ? (
                    <img src={link.icon} alt={link.title} className="w-10 h-10 object-contain" />
                  ) : (
                    <Globe className="w-7 h-7" />
                  )}
                </div>
                
                <h3 className="font-bold text-slate-900 text-lg leading-tight mb-2 group-hover:text-blue-700 transition-colors">
                  {link.title}
                </h3>
                
                {link.description && (
                  <p className="text-sm text-slate-500 line-clamp-3 leading-relaxed">
                    {link.description}
                  </p>
                )}
              </div>
              
              <div className="relative z-10 mt-6 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-2 text-sm font-bold text-blue-600 group-hover:text-blue-700 transition-colors">
                  <span>Open Portal</span>
                  <ExternalLink className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
