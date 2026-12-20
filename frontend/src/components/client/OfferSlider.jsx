// // import { useState, useEffect, useCallback, useRef } from 'react';
// // import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
// // import { db } from '../../services/firebase';

// // /* ── Offer Detail Modal ──────────────────────────────────────────────────── */
// // function OfferModal({ offer, onClose }) {
// //   // Close on Escape key
// //   useEffect(() => {
// //     const handler = (e) => { if (e.key === 'Escape') onClose(); };
// //     document.addEventListener('keydown', handler);
// //     return () => document.removeEventListener('keydown', handler);
// //   }, [onClose]);

// //   return (
// //     <div
// //       className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
// //       onClick={onClose}>
// //       <div
// //         className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
// //         onClick={(e) => e.stopPropagation()}>

// //         {/* Close button */}
// //         <button
// //           onClick={onClose}
// //           className="absolute top-3 right-3 z-[50] w-10 h-10 bg-black/50 hover:bg-black/80 text-white rounded-full flex items-center justify-center transition-all shadow-md">
// //           <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
// //           </svg>
// //         </button>

// //         {/* Scrollable image container */}
// //         <div className="overflow-auto flex-1 bg-slate-100 flex justify-center items-start relative">
// //           <div
// //             className="absolute inset-0 bg-cover bg-center blur-2xl scale-110 opacity-50 pointer-events-none"
// //             style={{ backgroundImage: `url(${offer.image_url})` }}
// //           />
// //           <img
// //             src={offer.image_url}
// //             alt={offer.title || 'Offer'}
// //             className="w-full h-auto object-contain relative z-10"
// //             loading="lazy"
// //             style={{ maxWidth: '100%' }}
// //           />
// //         </div>

// //         {/* Content */}
// //         {(offer.title || offer.description) && (
// //           <div className="p-5 border-t border-slate-100 bg-white">
// //             {offer.title && (
// //               <h2 className="text-xl font-bold text-slate-900 mb-1 leading-tight"
// //                 style={{ fontFamily: "'Sora', sans-serif" }}>
// //                 {offer.title}
// //               </h2>
// //             )}
// //             {offer.description && (
// //               <p className="text-slate-600 text-sm leading-relaxed">
// //                 {offer.description}
// //               </p>
// //             )}
// //           </div>
// //         )}
// //       </div>
// //     </div>
// //   );
// // }

// // /* ── Skeleton ────────────────────────────────────────────────────────────── */
// // function OfferSkeleton() {
// //   return (
// //     <div className="w-full h-44 sm:h-52 bg-slate-100 rounded-2xl animate-pulse flex-shrink-0" />
// //   );
// // }

// // let hasShownPopupThisSession = false;

// // /* ── Main Component ──────────────────────────────────────────────────────── */
// // export default function OfferSlider() {
// //   const [offers, setOffers] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [paused, setPaused] = useState(false);
// //   const [selectedOffer, setSelectedOffer] = useState(null);
// //   const scrollRef = useRef(null);

// //   // Real-time active offers with localStorage cache for instant loading
// //   useEffect(() => {
// //     const cached = localStorage.getItem('sv_cached_offers');
// //     if (cached) {
// //       try {
// //         setOffers(JSON.parse(cached));
// //         setLoading(false);
// //       } catch {
// //         // Ignore corrupt cached offers; live data will replace them.
// //       }
// //     }

// //     const q = query(
// //       collection(db, 'offers'),
// //       where('is_active', '==', true)
// //     );
// //     const unsub = onSnapshot(q, (snap) => {
// //       const docs = snap.docs.map((d) => ({ offer_id: d.id, id: d.id, ...d.data() }));
// //       docs.sort((a, b) => {
// //         const tA = a.created_at?.toMillis?.() ?? 0;
// //         const tB = b.created_at?.toMillis?.() ?? 0;
// //         return tB - tA;
// //       });
// //       setOffers(docs);
// //       setLoading(false);
// //       localStorage.setItem('sv_cached_offers', JSON.stringify(docs));
// //     });
// //     return unsub;
// //   }, []);

// //   const handleBannerClick = (offer) => {
// //     setSelectedOffer(offer);
// //     setPaused(true);
// //   };

// //   // Duplicate offers to allow seamless continuous scrolling feel
// //   const displayOffers = offers.length > 0 ? [...offers, ...offers, ...offers, ...offers] : [];

// //   // Auto-advance native scroll every 3s
// //   useEffect(() => {
// //     if (displayOffers.length <= 1 || paused) return;
// //     const timer = setInterval(() => {
// //       if (!scrollRef.current) return;
// //       const el = scrollRef.current;
// //       const children = Array.from(el.children);
// //       if (!children.length) return;

// //       const containerCenter = el.scrollLeft + el.clientWidth / 2;
// //       let currentIndex = 0;
// //       let minDistance = Infinity;

// //       children.forEach((child, index) => {
// //         const childCenter = child.offsetLeft + child.offsetWidth / 2;
// //         const distance = Math.abs(childCenter - containerCenter);
// //         if (distance < minDistance) {
// //           minDistance = distance;
// //           currentIndex = index;
// //         }
// //       });

// //       let nextIndex = currentIndex + 1;

// //       // Reset to start if we reach the end of our duplicated array
// //       if (nextIndex >= displayOffers.length) {
// //         nextIndex = 0;
// //       }

// //       const nextChild = children[nextIndex];
// //       if (nextChild) {
// //         const targetLeft = nextChild.offsetLeft - el.clientWidth / 2 + nextChild.offsetWidth / 2;
// //         // If resetting to the start, disable smooth scrolling so it loops seamlessly
// //         const behavior = (nextIndex === 0 && currentIndex > 0) ? 'auto' : 'smooth';
// //         el.scrollTo({ left: targetLeft, behavior });
// //       }
// //     }, 3000);
// //     return () => clearInterval(timer);
// //   }, [displayOffers.length, paused]);

// //   if (loading) return <OfferSkeleton />;
// //   if (!offers.length) return null;

// //   return (
// //     <>
// //       <div
// //         className="w-full select-none"
// //         onMouseEnter={() => setPaused(true)}
// //         onMouseLeave={() => setPaused(false)}
// //         onTouchStart={() => setPaused(true)}
// //         onTouchEnd={() => { setTimeout(() => setPaused(false), 2000); }}
// //       >
// //         {/* Track */}
// //         <div className="relative w-full">
// //           {/* Slides */}
// //           <div
// //             ref={scrollRef}
// //             className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-4 pb-2 pt-1 px-1"
// //           >
// //             {displayOffers.map((offer, idx) => (
// //               <div
// //                 key={`${offer.offer_id}_${idx}`}
// //                 className="flex-shrink-0 snap-center relative h-52 sm:h-64 rounded-2xl overflow-hidden shadow-sm border border-slate-200 cursor-pointer transition-transform hover:scale-[1.01] bg-slate-100 w-[85vw] sm:w-[60vw] md:w-[45vw] lg:w-[350px] flex items-stretch justify-center"
// //                 onClick={() => handleBannerClick(offer)}
// //               >
// //                 {/* Background blurred image for perfectly filling gaps */}
// //                 <div
// //                   className="absolute inset-0 bg-cover bg-center blur-xl scale-110 opacity-70"
// //                   style={{ backgroundImage: `url(${offer.image_url})` }}
// //                 />
// //                 <div className="absolute inset-0 bg-black/20" /> {/* Slight dark overlay */}

// //                 <img
// //                   src={offer.image_url}
// //                   alt={offer.title || 'Special Offer'}
// //                   draggable={false}
// //                   loading="lazy"
// //                   className="w-full h-full object-cover relative z-10"
// //                   onError={(e) => {
// //                     e.target.style.display = 'none';
// //                     if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
// //                   }}
// //                 />
// //                 {/* Fallback gradient */}
// //                 <div className="absolute inset-0 bg-gradient-to-br from-blue-800 to-indigo-900 items-center justify-center hidden">
// //                   <div className="text-center text-white px-6">
// //                     <div className="text-5xl mb-3">🏗️</div>
// //                     <p className="font-bold text-xl tracking-tight" style={{ fontFamily: "'Sora', sans-serif" }}>
// //                       BHARAT LAND SURVEYORS
// //                     </p>
// //                     {offer.title && <p className="text-blue-200 text-sm mt-1">{offer.title}</p>}
// //                   </div>
// //                 </div>
// //                 {/* Gradient overlay */}
// //                 <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
// //                 {/* Title overlay */}
// //                 {offer.title && (
// //                   <div className="absolute bottom-3 left-4 right-12 pointer-events-none">
// //                     <p className="text-white font-bold text-sm drop-shadow-lg line-clamp-1">
// //                       {offer.title}
// //                     </p>
// //                   </div>
// //                 )}
// //                 {/* Tap to view hint */}
// //                 <div className="absolute bottom-3 right-3 px-2 py-1 bg-black/30 backdrop-blur-sm rounded-full">
// //                   <span className="text-white text-[9px] font-medium uppercase tracking-wider">Tap to view</span>
// //                 </div>
// //               </div>
// //             ))}
// //           </div>
// //         </div>
// //       </div>


// //       {/* Offer detail modal */}
// //       {selectedOffer && (
// //         <OfferModal
// //           offer={selectedOffer}
// //           onClose={() => { setSelectedOffer(null); setPaused(false); }}
// //         />
// //       )}
// //     </>
// //   );
// // }












// import { useState, useEffect, useRef } from 'react';
// import { collection, query, where, onSnapshot } from 'firebase/firestore';
// import { db } from '../../services/firebase';

// function OfferModal({ offer, onClose }) {
//   useEffect(() => {
//     const handler = (e) => { if (e.key === 'Escape') onClose(); };
//     document.addEventListener('keydown', handler);
//     return () => document.removeEventListener('keydown', handler);
//   }, [onClose]);
//   return (
//     <div
//       className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
//       onClick={onClose}
//     >
//       <div
//         className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <button
//           onClick={onClose}
//           className="absolute top-3 right-3 z-[50] w-11 h-11 bg-black/50 hover:bg-black/80 text-white rounded-full"
//           aria-label="Close offer"
//         >
//           X
//         </button>
//         <div className="overflow-auto flex-1 bg-slate-100">
//           <img
//             src={offer.image_url}
//             alt={offer.title || 'Offer'}
//             width="1200"
//             height="800"
//             decoding="async"
//             className="w-full h-auto object-contain"
//           />
//         </div>
//         {(offer.title || offer.description) && (
//           <div className="p-5 border-t border-slate-100 bg-white">
//             {offer.title && <h2 className="text-xl font-bold text-slate-900 mb-1">{offer.title}</h2>}
//             {offer.description && <p className="text-slate-600 text-sm">{offer.description}</p>}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// let hasShownPopupThisSession = false;

// export default function OfferSlider() {
//   const [offers, setOffers] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [paused, setPaused] = useState(false);
//   const [selectedOffer, setSelectedOffer] = useState(null);
//   const scrollRef = useRef(null);

//   useEffect(() => {
//     const cached = localStorage.getItem('sv_cached_offers');
//     if (cached) {
//       try {
//         const parsed = JSON.parse(cached);
//         if (Array.isArray(parsed) && parsed.length) {
//           setOffers(parsed);
//           setLoading(false);
//         }
//       } catch {
//         /* ignore bad cache */
//       }
//     }
//     const q = query(collection(db, 'offers'), where('is_active', '==', true));
//     const unsub = onSnapshot(q, (snap) => {
//       const docs = snap.docs.map((d) => ({ offer_id: d.id, id: d.id, ...d.data() }));
//       docs.sort((a, b) => (b.created_at?.toMillis?.() ?? 0) - (a.created_at?.toMillis?.() ?? 0));
//       setOffers(docs);
//       setLoading(false);
//       const slim = docs.map((o) => ({
//         id: o.id,
//         offer_id: o.offer_id,
//         title: o.title || '',
//         description: o.description || '',
//         image_url: o.image_url || '',
//         show_popup: o.show_popup === true,
//         is_active: true,
//       }));
//       localStorage.setItem('sv_cached_offers', JSON.stringify(slim));
//     });
//     return unsub;
//   }, []);

//   useEffect(() => {
//     if (hasShownPopupThisSession) return;
//     const popup = offers.find((offer) => offer.show_popup === true);
//     if (!popup) return;
//     hasShownPopupThisSession = true;
//     setSelectedOffer(popup);
//     setPaused(true);
//   }, [offers]);

//   const displayOffers = offers.length > 0 ? [...offers, ...offers, ...offers, ...offers] : [];

//   useEffect(() => {
//     if (displayOffers.length <= 1 || paused) return undefined;
//     const timer = setInterval(() => {
//       const el = scrollRef.current;
//       if (!el) return;
//       const children = Array.from(el.children);
//       if (!children.length) return;
//       const containerCenter = el.scrollLeft + el.clientWidth / 2;
//       let currentIndex = 0;
//       let minDistance = Infinity;
//       children.forEach((child, index) => {
//         const childCenter = child.offsetLeft + child.offsetWidth / 2;
//         const distance = Math.abs(childCenter - containerCenter);
//         if (distance < minDistance) {
//           minDistance = distance;
//           currentIndex = index;
//         }
//       });
//       const nextIndex = currentIndex + 1 >= displayOffers.length ? 0 : currentIndex + 1;
//       const nextChild = children[nextIndex];
//       if (!nextChild) return;
//       const targetLeft = nextChild.offsetLeft - el.clientWidth / 2 + nextChild.offsetWidth / 2;
//       el.scrollTo({
//         left: targetLeft,
//         behavior: nextIndex === 0 && currentIndex > 0 ? 'auto' : 'smooth',
//       });
//     }, 3000);
//     return () => clearInterval(timer);
//   }, [displayOffers.length, paused]);

//   if (loading) return <div className="w-full h-44 sm:h-52 bg-slate-100 rounded-2xl animate-pulse" />;
//   if (!offers.length) return null;

//   return (
//     <>
//       <div
//         className="w-full select-none"
//         onMouseEnter={() => setPaused(true)}
//         onMouseLeave={() => setPaused(false)}
//         onTouchStart={() => setPaused(true)}
//         onTouchEnd={() => { setTimeout(() => setPaused(false), 2000); }}
//       >
//         <div
//           ref={scrollRef}
//           className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 pt-1 px-1"
//         >
//           {displayOffers.map((offer, idx) => (
//             <button
//               type="button"
//               key={`${offer.offer_id || offer.id}_${idx}`}
//               className="flex-shrink-0 snap-center relative h-52 sm:h-64 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 w-[85vw] sm:w-[60vw] md:w-[45vw] lg:w-[350px]"
//               onClick={() => { setSelectedOffer(offer); setPaused(true); }}
//             >
//               <img
//                 src={offer.image_url}
//                 alt={offer.title || 'Special Offer'}
//                 width="1200"
//                 height="800"
//                 loading="lazy"
//                 decoding="async"
//                 draggable={false}
//                 className="w-full h-full object-cover"
//               />
//               {offer.title && (
//                 <span className="absolute bottom-3 left-4 right-4 text-left text-white font-bold text-sm line-clamp-1">
//                   {offer.title}
//                 </span>
//               )}
//             </button>
//           ))}
//         </div>
//       </div>
//       {selectedOffer && (
//         <OfferModal
//           offer={selectedOffer}
//           onClose={() => { setSelectedOffer(null); setPaused(false); }}
//         />
//       )}
//     </>
//   );
// }














import { useState, useEffect, useRef } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';

function OfferModal({ offer, onClose }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-[50] w-11 h-11 bg-black/50 hover:bg-black/80 text-white rounded-full"
          aria-label="Close offer"
        >
          X
        </button>
        <div className="overflow-auto flex-1 bg-slate-100">
          <img
            src={offer.image_url}
            alt={offer.title || 'Offer'}
            width="1200"
            height="800"
            decoding="async"
            className="w-full h-auto object-contain"
          />
        </div>
        {(offer.title || offer.description) && (
          <div className="p-5 border-t border-slate-100 bg-white">
            {offer.title && <h2 className="text-xl font-bold text-slate-900 mb-1">{offer.title}</h2>}
            {offer.description && <p className="text-slate-600 text-sm">{offer.description}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

let hasShownPopupThisSession = false;

export default function OfferSlider() {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    const cached = localStorage.getItem('sv_cached_offers');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length) {
          setOffers(parsed);
          setLoading(false);
        }
      } catch {
        /* ignore bad cache */
      }
    }
    const q = query(collection(db, 'offers'), where('is_active', '==', true));
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map((d) => ({ offer_id: d.id, id: d.id, ...d.data() }));
      docs.sort((a, b) => (b.created_at?.toMillis?.() ?? 0) - (a.created_at?.toMillis?.() ?? 0));
      setOffers(docs);
      setLoading(false);
      const slim = docs.map((o) => ({
        id: o.id,
        offer_id: o.offer_id,
        title: o.title || '',
        description: o.description || '',
        image_url: o.image_url || '',
        show_popup: o.show_popup === true,
        is_active: true,
      }));
      try {
        localStorage.setItem('sv_cached_offers', JSON.stringify(slim));
      } catch {
        /* cache is optional */
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (hasShownPopupThisSession) return;
    const popup = offers.find((offer) => offer.show_popup === true);
    if (!popup) return;
    hasShownPopupThisSession = true;
    setSelectedOffer(popup);
    setPaused(true);
  }, [offers]);

  const displayOffers = offers.length > 0 ? [...offers, ...offers, ...offers, ...offers] : [];

  useEffect(() => {
    if (displayOffers.length <= 1 || paused) return undefined;
    const timer = setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;
      const children = Array.from(el.children);
      if (!children.length) return;
      const containerCenter = el.scrollLeft + el.clientWidth / 2;
      let currentIndex = 0;
      let minDistance = Infinity;
      children.forEach((child, index) => {
        const childCenter = child.offsetLeft + child.offsetWidth / 2;
        const distance = Math.abs(childCenter - containerCenter);
        if (distance < minDistance) {
          minDistance = distance;
          currentIndex = index;
        }
      });
      const nextIndex = currentIndex + 1 >= displayOffers.length ? 0 : currentIndex + 1;
      const nextChild = children[nextIndex];
      if (!nextChild) return;
      const targetLeft = nextChild.offsetLeft - el.clientWidth / 2 + nextChild.offsetWidth / 2;
      el.scrollTo({
        left: targetLeft,
        behavior: nextIndex === 0 && currentIndex > 0 ? 'auto' : 'smooth',
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [displayOffers.length, paused]);

  if (loading) return <div className="w-full h-44 sm:h-52 bg-slate-100 rounded-2xl animate-pulse" />;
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
        <div
          ref={scrollRef}
          className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 pt-1 px-1"
        >
          {displayOffers.map((offer, idx) => (
            <button
              type="button"
              key={`${offer.offer_id || offer.id}_${idx}`}
              className="flex-shrink-0 snap-center relative h-52 sm:h-64 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 w-[85vw] sm:w-[60vw] md:w-[45vw] lg:w-[350px]"
              onClick={() => { setSelectedOffer(offer); setPaused(true); }}
            >
              <img
                src={offer.image_url}
                alt={offer.title || 'Special Offer'}
                width="1200"
                height="800"
                loading="lazy"
                decoding="async"
                draggable={false}
                className="w-full h-full object-cover"
              />
              {offer.title && (
                <span className="absolute bottom-3 left-4 right-4 text-left text-white font-bold text-sm line-clamp-1">
                  {offer.title}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      {selectedOffer && (
        <OfferModal
          offer={selectedOffer}
          onClose={() => { setSelectedOffer(null); setPaused(false); }}
        />
      )}
    </>
  );
}