import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';

export default function SplashScreen() {
  console.log('[TRACE] SplashScreen: Rendering');
  return (
    <div className="fixed inset-0 z-[10000] bg-background flex flex-col items-center justify-center">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="flex flex-col items-center"
      >
        <div className="relative mb-6">
          <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full" />
          <ShieldCheck className="w-24 h-24 text-primary relative z-10" />
        </div>
        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="flex flex-col items-center mb-2"
        >
          <div className="text-4xl font-bold font-sora leading-none flex items-center tracking-tight mb-2">
            <span className="text-[#0f172a]">Survey</span>
            <span className="text-[#f59e0b]">Vault</span>
          </div>
          <span className="text-[0.7rem] font-bold text-slate-500 tracking-[0.08em] uppercase">
            POWERED BY BHARAT LAND SURVEYORS
          </span>
        </motion.div>
      </motion.div>

      {/* Loading indicator */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.5 }}
        className="absolute bottom-12 flex flex-col items-center gap-3"
      >
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        <span className="text-xs text-muted-foreground animate-pulse">Initializing...</span>
      </motion.div>
    </div>
  );
}
