import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';

export default function Services() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'services'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs
        .map(d => {
          const service = { id: d.id, ...d.data() };
          if (service.id === 'call_experts') {
            service.isCustomRoute = true;
            service.route = '/client/call-experts';
            if (!service.image) {
              service.image = 'https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=800&q=80'; // Customer service/expert image
            }
            service.category = 'Premium & Support';
          }
          return service;
        });

      // Inject Subscriptions as a virtual service card
      data.push({
        id: 'subscriptions_virtual',
        label: 'Subscriptions',
        label_te: 'చందాలు',
        image: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=80',
        icon: '📦',
        order: 999,
        category: 'Premium & Support',
        isCustomRoute: true,
        route: '/client/subscriptions'
      });
      data.sort((a, b) => {
        if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
        return (a.label || '').localeCompare(b.label || '');
      });
      setServices(data);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching services:", error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return <div className="p-10 text-center text-slate-500 font-medium">Loading Services...</div>;
  }

  if (services.length === 0 && !loading) {
    return (
      <div className="px-4 py-20 text-center">
        <div className="text-5xl mb-4">⚙️</div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Services Not Configured</h2>
        <p className="text-slate-500 max-w-md mx-auto">
          The services list is currently empty. If you are an Admin, please go to the "Manage Services" tab and click "Sync Defaults".<br/>
          (Note: Make sure your Firebase Rules are updated as instructed).
        </p>
        <button onClick={() => navigate(-1)} className="mt-6 px-6 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-bold">
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="px-4 lg:px-8 py-6 max-w-5xl mx-auto pb-32 isolate relative min-h-screen">
      {/* Subtle SaaS Background Depth */}
      <div className="absolute inset-0 -z-10 bg-background" />
      <div className="absolute inset-x-0 top-0 -z-10 h-[500px] bg-gradient-to-b from-primary/5 via-primary/[0.02] to-transparent rounded-b-[60px] blur-3xl opacity-70" />
      
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm mb-6 transition-colors font-semibold bg-surface border border-border px-4 py-2 rounded-xl shadow-sm active:scale-95">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      {/* Premium Header */}
      <div className="mb-10 text-center sm:text-left relative z-10">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-foreground mb-3 tracking-tight font-sora">
          Service Catalog
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base max-w-2xl font-medium leading-relaxed">
          Select a service below to view details and submit a booking request. We provide industry-leading surveying solutions tailored to your needs.
        </p>
      </div>

      {/* Premium Dynamic Grid - Grouped by Category */}
      <div className="space-y-12">
        {Object.entries(services.reduce((acc, svc) => {
          const cat = svc.category || 'General Services';
          if (!acc[cat]) acc[cat] = [];
          acc[cat].push(svc);
          return acc;
        }, {})).map(([category, catServices]) => (
          <div key={category}>
            <div className="flex items-center gap-4 mb-6">
              <h2 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight font-sora">
                {category}
              </h2>
              <div className="h-px bg-slate-200 flex-1"></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
              {catServices.map((svc) => {
                return (
                  <div key={svc.id}
                    onClick={() => navigate(svc.isCustomRoute ? svc.route : `/client/services/${svc.id}`)}
                    className="group relative bg-surface rounded-[24px] border border-border shadow-subtle hover:shadow-md hover:border-primary/30 cursor-pointer overflow-hidden transition-all duration-300 active:scale-[0.98] flex flex-col"
                  >
                    {/* Card Image Header */}
                    <div className="relative h-40 w-full overflow-hidden bg-muted">
                      <div 
                        className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105"
                        style={{ backgroundImage: `url('${svc.image || 'https://images.unsplash.com/photo-1541888081622-5a24cb4af262?auto=format&fit=crop&w=800&q=80'}')` }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />
                      <div className="absolute bottom-4 left-4 w-12 h-12 rounded-xl bg-surface/90 backdrop-blur-sm border border-white/20 flex items-center justify-center text-2xl shadow-lg transform group-hover:scale-110 group-hover:-rotate-3 transition-all duration-300">
                        {svc.icon || '📍'}
                      </div>
                    </div>
                    
                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-foreground font-bold text-lg md:text-xl mb-1 tracking-wide font-sora">
                          {svc.label}
                        </h3>
                        <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest mb-3">
                          {svc.label_te}
                        </p>
                        
                        <p className="text-slate-600 text-xs leading-relaxed mb-4 font-medium line-clamp-2">
                          {svc.desc}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold text-primary transition-colors mt-auto pt-2 border-t border-border/50">
                        <span>Explore Details</span>
                        <svg className="w-4 h-4 transform group-hover:translate-x-1.5 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                        </svg>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
