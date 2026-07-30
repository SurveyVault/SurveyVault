import { useState, useEffect } from 'react';
import { subscribeToGlobalUpdates } from '../../services/updateService';

export default function UpdateBanner() {
  const [updateText, setUpdateText] = useState('');

  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToGlobalUpdates((text) => {
      setUpdateText(text);
      if (text) setIsDismissed(false); // Reset dismissal on new text
    });
    return () => {
      try {
        if (typeof unsubscribe === 'function') unsubscribe();
      } catch (err) {
        console.warn('Firestore unsubscribe warning:', err);
      }
    };
  }, []);

  if (!updateText || isDismissed) return null;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 md:px-6 lg:px-8 mt-4 mb-2 animate-fade-in">
      <div className="bg-amber-500/10 backdrop-blur-sm border border-amber-500/20 shadow-subtle rounded-2xl w-full flex items-center overflow-hidden py-3 px-4">
        <div className="flex-shrink-0 flex items-center gap-2 pr-3 border-r border-amber-500/20">
          <span className="font-bold uppercase tracking-widest text-[10px] flex items-center gap-2 text-amber-700 whitespace-nowrap">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
            </span>
            Announcement
          </span>
        </div>
        <div className="flex-1 overflow-hidden relative pl-4 flex items-center justify-between gap-3">
          <div className="animate-marquee inline-block whitespace-nowrap will-change-transform pr-8 w-full">
            <span className="text-xs sm:text-sm font-semibold text-amber-900/90 tracking-wide">{updateText}</span>
          </div>
          <button 
            onClick={() => setIsDismissed(true)} 
            className="flex-shrink-0 p-1.5 rounded-full hover:bg-amber-500/10 text-amber-700/60 hover:text-amber-700 transition-colors ml-2 bg-background/50 border border-amber-500/10 shadow-sm"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
