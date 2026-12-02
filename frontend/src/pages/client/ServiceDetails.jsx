import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import ServiceRequestModal from '../../components/client/ServiceRequestModal';

export default function ServiceDetails() {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { user } = useOutletContext();
  const [showModal, setShowModal] = useState(false);
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchService = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'services', serviceId));
        if (docSnap.exists()) {
          setService({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (error) {
        console.error('Error fetching service:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchService();
  }, [serviceId]);

  if (loading) {
    return <div className="px-4 py-20 text-center font-medium text-slate-500">Loading details...</div>;
  }

  if (!service) {
    return (
      <div className="px-4 py-20 text-center">
        <p className="text-slate-500">Service not found.</p>
        <button onClick={() => navigate('/client/services')} className="mt-4 text-amber-500 text-sm">← Back to Services</button>
      </div>
    );
  }

  return (
    <div className="px-4 lg:px-8 py-6 max-w-3xl mx-auto">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 text-sm mb-6 transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden mb-6 shadow-sm">
        <div className="h-48 md:h-64 w-full bg-slate-100 relative">
          {service.image ? (
            <img src={service.image} alt={service.label} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-amber-50 flex items-center justify-center">
              <span className="text-6xl opacity-30">{service.icon || '🌟'}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent"></div>
          <div className="absolute bottom-6 left-6 right-6 flex items-end gap-4">
            <div className="w-14 h-14 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-3xl shadow-lg">
              {service.icon || '🌟'}
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>{service.label}</h1>
              <p className="text-amber-300 font-medium text-sm">{service.label_te}</p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-6 bg-slate-50 border border-slate-100 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-800 mb-2 uppercase tracking-wider">About Service / సేవ గురించి</h3>
            <p className="text-slate-600 text-sm leading-relaxed mb-2">{service.desc}</p>
            {service.desc_te && <p className="text-slate-500 text-xs leading-relaxed">{service.desc_te}</p>}
          </div>


          {service.features && service.features.length > 0 && (
            <div>
              <h3 className="text-slate-900 text-lg font-bold mb-4" style={{ fontFamily: "'Sora', sans-serif" }}>What's Included</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3 gap-x-6">
                {service.features.map((f) => (
                  <div key={f} className="flex items-start gap-3">
                    <div className="w-5 h-5 mt-0.5 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center flex-shrink-0">
                      <svg className="w-3 h-3 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                    </div>
                    <span className="text-slate-600 text-sm leading-relaxed">{f}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-20 lg:static z-40 mt-6 lg:mt-0 bg-background/80 lg:bg-transparent backdrop-blur-md lg:backdrop-blur-none p-4 lg:p-0 -mx-4 lg:mx-0 border-t border-border lg:border-none rounded-t-3xl lg:rounded-none shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.1)] lg:shadow-none transition-all pb-safe">
        <button onClick={() => setShowModal(true)}
          className="w-full py-4 bg-primary text-primary-foreground font-bold rounded-2xl text-base hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl active:scale-95">
          Book The Service / సేవను బుక్ చేయండి
        </button>
      </div>

      {showModal && (
        <ServiceRequestModal
          user={user}
          service={service}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}
