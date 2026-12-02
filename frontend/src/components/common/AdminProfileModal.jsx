import { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';

const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

export default function AdminProfileModal({ onClose }) {
  const [adminPhoto, setAdminPhoto] = useState(null);

  useEffect(() => {
    const fetchAdminPhoto = async () => {
      try {
        const q = query(collection(db, 'users'), where('phone', '==', ADMIN_PHONE), where('role', '==', 'admin'));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const adminDoc = snapshot.docs[0].data();
          if (adminDoc.photo_url) {
            setAdminPhoto(adminDoc.photo_url);
          }
        }
      } catch (err) {
        console.error('Error fetching admin photo:', err);
      }
    };
    fetchAdminPhoto();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-surface border border-border w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200">
        {/* Header / Cover */}
        <div className="h-32 bg-gradient-to-r from-primary to-primary/80 relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white/20 hover:bg-white/30 text-white rounded-full transition-colors backdrop-blur-md"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Profile Content */}
        <div className="px-6 pb-6 relative">
          {/* Avatar */}
          <div className="absolute -top-16 left-6">
            <div className="w-28 h-28 rounded-2xl border-4 border-surface bg-muted overflow-hidden shadow-lg flex items-center justify-center text-3xl">
              {adminPhoto ? (
                <img
                  src={adminPhoto}
                  alt="Admin"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-muted-foreground">👤</span>
              )}
            </div>
          </div>

          <div className="pt-14 pb-4 border-b border-border">
            <h2 className="text-2xl font-bold text-foreground" style={{ fontFamily: "'Sora', sans-serif" }}>
              Gade Mahendra Babu
            </h2>
            <p className="text-primary font-bold text-sm mt-0.5">Founder & CEO, Bharat Land Surveyors</p>
          </div>

          <div className="py-4 space-y-4">
            <div>
              <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Our Vision</h3>
              <p className="text-muted-foreground font-medium text-sm leading-relaxed italic border-l-2 border-primary pl-3">
                "To deliver precise, reliable, and technologically advanced land surveying solutions across India. We believe in building trust through transparency, accuracy, and unwavering dedication to our clients' success."
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Contact Details</h3>
              <div className="flex items-center gap-3 text-sm font-semibold text-foreground mb-2">
                <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.948V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                +91 {ADMIN_PHONE}
              </div>
              <div className="flex items-center gap-3 text-sm font-semibold text-foreground">
                <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                gademahendrababu@gmail.com
              </div>
            </div>
          </div>

          <div className="pt-2">
            <a
              href={`tel:${ADMIN_PHONE}`}
              className="flex items-center justify-center gap-2 w-full py-3.5 bg-foreground hover:bg-foreground/90 text-background font-bold font-sora rounded-xl text-sm transition-all shadow-subtle hover:shadow-lg"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.948V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              Call Now
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
