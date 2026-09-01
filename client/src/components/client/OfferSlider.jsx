import { useState, useEffect, useCallback, useRef } from 'react';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../../services/firebase';

/* ── Offer Detail Modal ──────────────────────────────────────────────────── */
function OfferModal({ offer, onClose }) {
  // Close on Escape key
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}>
      <div
        className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}>

        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-10 w-10 h-10 bg-black/50 hover:bg-black/80 text-white rounded-full flex items-center justify-center transition-all">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Scrollable image container */}
        <div className="overflow-auto flex-1 bg-slate-100 flex justify-center items-start">
          <img
            src={offer.image_url}
            alt={offer.title || 'Offer'}
            className="w-full h-auto object-contain"
            loading="lazy"
            style={{ maxWidth: '100%' }}
          />
        </div>

        {/* Content */}
        {(offer.title || offer.description) && (
          <div className="p-5 border-t border-slate-100 bg-white">
            {offer.title && (
              <h2 className="text-xl font-bold text-slate-900 mb-1 leading-tight"
                style={{ fontFamily: "'Sora', sans-serif" }}>
                {offer.title}
              </h2>
            )}
            {offer.description && (
              <p className="text-slate-600 text-sm leading-relaxed">
                {offer.description}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Skeleton ────────────────────────────────────────────────────────────── */
function OfferSkeleton() {
  return (
    <div className="w-full h-44 sm:h-52 bg-slate-100 rounded-2xl animate-pulse flex-shrink-0" />
  );
}

let hasShownPopupThisSession = false;

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function OfferSlider() {
  const [offers, setOffers]       = useState([]);
  const [loading, setLoading]     = useState(true);
  const [paused, setPaused]       = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const scrollRef                 = useRef(null);
  const timerRef                  = useRef(null);
  const hasPoppedUpRef            = useRef(false);

  // Real-time active offers
  useEffect(() => {
    const q = query(
      collection(db, 'offers'),
      where('is_active', '==', true)
    );
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map((d) => ({ offer_id: d.id, id: d.id, ...d.data() }));
      docs.sort((a, b) => {
        const tA = a.created_at?.toMillis?.() ?? 0;
        const tB = b.created_at?.toMillis?.() ?? 0;
        return tB - tA;
      });
      setOffers(docs);
      setLoading(false);
    });
    return unsub;
  }, []);

  // ── Automatic Popup Logic (Rotate through banners on mount) ─────────────────
  useEffect(() => {
    if (loading || !offers.length || hasPoppedUpRef.current) return;
    
    try {
      if (hasShownPopupThisSession) {
        hasPoppedUpRef.current = true;
        return;
      }

      const lastIndexKey = 'sv_last_banner_index';
      let lastIndex = parseInt(localStorage.getItem(lastIndexKey) || '-1', 10);
      let nextIndex = lastIndex + 1;
      
      if (nextIndex >= offers.length) {
        nextIndex = 0;
      }
      
      const offerToShow = offers[nextIndex];
      if (offerToShow) {
        setSelectedOffer(offerToShow);
        setPaused(true);
        localStorage.setItem(lastIndexKey, nextIndex.toString());
        hasShownPopupThisSession = true;
        hasPoppedUpRef.current = true;
      }
    } catch (e) {
      console.warn('Error handling automatic banner popup', e);
    }
  }, [offers, loading]);

  // Auto-advance native scroll every 4s
  useEffect(() => {
    if (offers.length <= 1 || paused) return;
    timerRef.current = setInterval(() => {
      if (!scrollRef.current) return;
      const el = scrollRef.current;
      const children = Array.from(el.children);
      if (!children.length) return;
      
      // Find the currently focused slide
      const containerCenter = el.scrollLeft + el.clientWidth / 2;
      let currentIndex = 0;
      let minDistance = Infinity;
      
      children.forEach((child, index) => {
        // Fallback for Safari/iOS where offsetLeft might behave differently
        // using getBoundingClientRect is usually safer, but since this is scrollable 
        // within a container we can calculate relative to container
        const childCenter = child.offsetLeft + child.offsetWidth / 2;
        const distance = Math.abs(childCenter - containerCenter);
        if (distance < minDistance) {
          minDistance = distance;
          currentIndex = index;
        }
      });
      
      let nextIndex = currentIndex + 1;
      
      // If we've reached the end, go back to 0
      if (nextIndex >= offers.length) {
        nextIndex = 0;
      }
      
      const nextChild = children[nextIndex];
      if (nextChild) {
        const targetLeft = nextChild.offsetLeft - el.clientWidth / 2 + nextChild.offsetWidth / 2;
        el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      }
    }, 4000);
    return () => clearInterval(timerRef.current);
  }, [offers.length, paused]);

  const handleBannerClick = (offer) => {
    setSelectedOffer(offer);
    setPaused(true);
  };

  if (loading) return <OfferSkeleton />;
  if (!offers.length) return null;

  return (
    <>
      <div 
        className="w-full select-none"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => { setTimeout(() => setPaused(false), 2000); }}
      >
        {/* Track */}
        <div className="relative w-full">
          {/* Slides */}
          <div 
            ref={scrollRef}
            className={`flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-4 pb-2 pt-1 px-1 ${offers.length === 1 ? 'justify-center' : ''}`}
          >
            {offers.map((offer) => (
              <div
                key={offer.offer_id}
                className="flex-shrink-0 snap-center relative h-52 sm:h-64 rounded-2xl overflow-hidden shadow-sm border border-slate-200 cursor-pointer transition-transform hover:scale-[1.01] bg-white"
                onClick={() => handleBannerClick(offer)}
              >
                <img
                  src={offer.image_url}
                  alt={offer.title || 'Special Offer'}
                  draggable={false}
                  loading="lazy"
                  className="h-full w-auto block object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                  }}
                />
                {/* Fallback gradient */}
                <div className="absolute inset-0 bg-gradient-to-br from-blue-800 to-indigo-900 items-center justify-center hidden">
                  <div className="text-center text-white px-6">
                    <div className="text-5xl mb-3">🏗️</div>
                    <p className="font-bold text-xl tracking-tight" style={{ fontFamily: "'Sora', sans-serif" }}>
                      BHARAT LAND SURVEYORS
                    </p>
                    {offer.title && <p className="text-blue-200 text-sm mt-1">{offer.title}</p>}
                  </div>
                </div>
                {/* Gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                {/* Title overlay */}
                {offer.title && (
                  <div className="absolute bottom-3 left-4 right-12 pointer-events-none">
                    <p className="text-white font-bold text-sm drop-shadow-lg line-clamp-1">
                      {offer.title}
                    </p>
                  </div>
                )}
                {/* Tap to view hint */}
                <div className="absolute bottom-3 right-3 px-2 py-1 bg-black/30 backdrop-blur-sm rounded-full">
                  <span className="text-white text-[9px] font-medium uppercase tracking-wider">Tap to view</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>


      {/* Offer detail modal */}
      {selectedOffer && (
        <OfferModal
          offer={selectedOffer}
          onClose={() => { setSelectedOffer(null); setPaused(false); }}
        />
      )}
    </>
  );
}
