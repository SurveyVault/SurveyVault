import React from 'react';

export default function BrandLogo({ className = '', hideSubtitle = false, collapsed = false }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <img 
        src="/logo.png" 
        alt="SurveyVault Logo" 
        className="w-10 h-10 object-contain drop-shadow-md rounded-xl flex-shrink-0" 
      />
      <div className={`flex flex-col justify-center mt-1 transition-all duration-200 overflow-hidden ${collapsed ? 'opacity-0 w-0 h-0 m-0 pointer-events-none' : 'opacity-100 w-auto h-auto'}`}>
        <div className="text-[1.35rem] font-bold font-sora leading-none flex items-center tracking-tight">
          <span className="text-[#0f172a]">Survey</span>
          <span className="text-[#f59e0b]">Vault</span>
        </div>
        {!hideSubtitle && (
          <span className="text-[0.55rem] font-bold text-slate-500 tracking-[0.08em] mt-0.5 whitespace-nowrap">
            POWERED BY BHARAT LAND SURVEYORS
          </span>
        )}
      </div>
    </div>
  );
}
