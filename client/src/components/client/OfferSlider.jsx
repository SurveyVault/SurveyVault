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
      className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}>
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}>

        {/* Banner image */}
        <div className="relative w-full h-52 sm:h-64 bg-slate-100">
          <img
            src={offer.image_url}
            alt={offer.title || 'Offer'}
            className="w-full h-full object-cover"
            loading="lazy"
          />
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-9 h-9 bg-black/40 backdrop-blur-sm hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-all">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {offer.title && (
            <h2 className="text-xl font-bold text-slate-900 mb-2 leading-tight"
              style={{ fontFamily: "'Sora', sans-serif" }}>
              {offer.title}
            </h2>
          )}
          {offer.description && (
            <p className="text-slate-600 text-sm leading-relaxed">
              {offer.description}
            </p>
          )}
          {!offer.title && !offer.description && (
            <p className="text-slate-500 text-sm text-center py-2">Bharat Land Surveyors — Special Offer</p>
          )}
          <button
            onClick={onClose}
            className="mt-5 w-full py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-900 font-semibold rounded-2xl text-sm transition-all shadow-sm shadow-amber-500/20">
            Close
          </button>
        </div>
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

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function OfferSlider() {
  const [offers, setOffers]       = useState([]);
  const [loading, setLoading]     = useState(true);
  const [current, setCurrent]     = useState(0);
  const [paused, setPaused]       = useState(false);
  const [dragging, setDragging]   = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const dragStart                 = useRef(null);
  const timerRef                  = useRef(null);

  // Real-time active offers — query for BOTH field names for compatibility
  // (Offers.jsx was saving `active: true` but query was `is_active == true`)
  // Fixed: now query is_active (canonical) and Offers.jsx will save is_active
  useEffect(() => {
    const q = query(
      collection(db, 'offers'),
      where('is_active', '==', true)
    );
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map((d) => ({ offer_id: d.id, id: d.id, ...d.data() }));
      // Sort newest-first client-side (avoids composite index requirement)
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

  // ── Automatic Popup Logic (Once per session per banner) ─────────────────
  useEffect(() => {
    if (loading || !offers.length) return;
    
    try {
      const shownKey = 'sv_shown_banners';
      let shownIds = JSON.parse(sessionStorage.getItem(shownKey) || '[]');
      
      const unshownOffer = offers.find(o => !shownIds.includes(o.id));
      
      if (unshownOffer) {
        setSelectedOffer(unshownOffer);
        setPaused(true);
        shownIds.push(unshownOffer.id);
        sessionStorage.setItem(shownKey, JSON.stringify(shownIds));
      }
    } catch (e) {
      console.warn('Error handling automatic banner popup', e);
    }
  }, [offers, loading]);

  const goTo = useCallback((idx) => {
    setCurrent((idx + offers.length) % offers.length);
  }, [offers.length]);

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  // Auto-advance every 4s
  useEffect(() => {
    if (offers.length <= 1 || paused) return;
    timerRef.current = setInterval(next, 4000);
    return () => clearInterval(timerRef.current);
  }, [offers.length, paused, next]);

  // Touch / drag support
  const onPointerDown = (e) => {
    dragStart.current = e.clientX ?? e.touches?.[0]?.clientX;
    setDragging(false);
    setPaused(true);
  };
  const onPointerMove = (e) => {
    if (dragStart.current === null) return;
    const dx = (e.clientX ?? e.touches?.[0]?.clientX) - dragStart.current;
    if (Math.abs(dx) > 8) setDragging(true);
  };
  const onPointerUp = (e) => {
    if (dragStart.current === null) return;
    const dx = (e.clientX ?? e.changedTouches?.[0]?.clientX) - dragStart.current;
    if (Math.abs(dx) > 40) dx < 0 ? next() : prev();
    dragStart.current = null;
    setPaused(false);
  };

  const handleBannerClick = (offer) => {
    if (dragging) return;     // ignore if user was swiping
    setSelectedOffer(offer);
    setPaused(true);
  };

  if (loading) return <OfferSkeleton />;
  if (!offers.length) return null;

  return (
    <>
      <div className="w-full select-none">
        {/* Track */}
        <div
          className="relative overflow-hidden rounded-2xl cursor-pointer"
          onMouseDown={onPointerDown}
          onMouseMove={onPointerMove}
          onMouseUp={onPointerUp}
          onMouseLeave={onPointerUp}
          onTouchStart={onPointerDown}
          onTouchMove={onPointerMove}
          onTouchEnd={onPointerUp}
          onMouseEnter={() => setPaused(true)}
        >
          {/* Slides */}
          <div
            className="flex transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${current * 100}%)` }}
          >
            {offers.map((offer) => (
              <div
                key={offer.offer_id}
                className="w-full flex-shrink-0 relative h-44 sm:h-52"
                onClick={() => handleBannerClick(offer)}
              >
                <img
                  src={offer.image_url}
                  alt={offer.title || 'Special Offer'}
                  draggable={false}
                  loading="lazy"
                  className="w-full h-full object-cover"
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
                  <div className="absolute bottom-4 left-4 right-12 pointer-events-none">
                    <p className="text-white font-bold text-sm drop-shadow-lg line-clamp-1">
                      {offer.title}
                    </p>
                  </div>
                )}
                {/* Tap to view hint */}
                <div className="absolute bottom-4 right-4 px-2 py-1 bg-black/30 backdrop-blur-sm rounded-full">
                  <span className="text-white text-[10px] font-medium">Tap to view</span>
                </div>
              </div>
            ))}
          </div>

          {/* Prev / Next arrows */}
          {offers.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); prev(); setPaused(false); }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/80 hover:bg-white backdrop-blur-sm shadow-md flex items-center justify-center transition-all active:scale-90 z-10"
                aria-label="Previous">
                <svg className="w-4 h-4 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); next(); setPaused(false); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/80 hover:bg-white backdrop-blur-sm shadow-md flex items-center justify-center transition-all active:scale-90 z-10"
                aria-label="Next">
                <svg className="w-4 h-4 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </>
          )}

          {/* Slide counter */}
          {offers.length > 1 && (
            <div className="absolute top-3 right-3 px-2 py-1 bg-black/30 backdrop-blur-sm rounded-full z-10">
              <span className="text-white text-[11px] font-semibold">{current + 1}/{offers.length}</span>
            </div>
          )}
        </div>

        {/* Dot indicators */}
        {offers.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 mt-3">
            {offers.map((_, i) => (
              <button
                key={i}
                onClick={() => { goTo(i); setPaused(false); }}
                className={`rounded-full transition-all duration-300 ${
                  i === current
                    ? 'w-5 h-1.5 bg-blue-600'
                    : 'w-1.5 h-1.5 bg-slate-300 hover:bg-slate-400'
                }`}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        )}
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
