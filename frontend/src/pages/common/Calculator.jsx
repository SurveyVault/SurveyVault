import { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import PendingApprovalState from '../../components/shared/PendingApprovalState';

const CATEGORIES = {
  AREA: 'Area',
  LENGTH: 'Length'
};

const UNITS = {
  Area: {
    sq_meter: { name: 'Square Meters (sq m)', toBase: 1 },
    sq_foot: { name: 'Square Feet (sq ft)', toBase: 0.092903 },
    sq_yard: { name: 'Square Yards (sq yd)', toBase: 0.836127 },
    acre: { name: 'Acres', toBase: 4046.86 },
    hectare: { name: 'Hectares', toBase: 10000 },
    cent: { name: 'Cents', toBase: 40.4686 },
    gunta: { name: 'Guntas', toBase: 101.171 },
    ankanam: { name: 'Ankanams', toBase: 6.68902 },
  },
  Length: {
    meter: { name: 'Meters (m)', toBase: 1 },
    foot: { name: 'Feet (ft)', toBase: 0.3048 },
    inch: { name: 'Inches (in)', toBase: 0.0254 },
    yard: { name: 'Yards (yd)', toBase: 0.9144 },
    kilometer: { name: 'Kilometers (km)', toBase: 1000 },
    mile: { name: 'Miles (mi)', toBase: 1609.34 },
    chain: { name: 'Chains', toBase: 20.1168 },
    link: { name: 'Links', toBase: 0.201168 }
  }
};

export default function Calculator() {
  const [category, setCategory] = useState(CATEGORIES.AREA);
  const [fromUnit, setFromUnit] = useState('acre');
  const [toUnit, setToUnit] = useState('sq_foot');
  const [inputValue, setInputValue] = useState('1');
  const [result, setResult] = useState('');
  const outletContext = useOutletContext() || {};
  const { user } = outletContext;

  // Reset units when category changes
  useEffect(() => {
    if (category === CATEGORIES.AREA) {
      setFromUnit('acre');
      setToUnit('sq_foot');
    } else {
      setFromUnit('meter');
      setToUnit('foot');
    }
  }, [category]);

  // Perform calculation
  useEffect(() => {
    if (!inputValue || isNaN(inputValue)) {
      setResult('');
      return;
    }

    const val = parseFloat(inputValue);
    const unitsList = UNITS[category];
    
    if (unitsList[fromUnit] && unitsList[toUnit]) {
      // Convert fromUnit to Base unit
      const inBase = val * unitsList[fromUnit].toBase;
      // Convert Base unit to toUnit
      const finalResult = inBase / unitsList[toUnit].toBase;
      
      // Format to handle long decimals nicely
      setResult(finalResult.toLocaleString('en-IN', { maximumFractionDigits: 4 }));
    }
  }, [category, fromUnit, toUnit, inputValue]);

  if (user?.role === 'client' && user?.status === 'new') {
    return <PendingApprovalState />;
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto pb-24 isolate relative">
      <div className="mb-6 text-center">
        <h1 className="text-xl lg:text-2xl font-bold text-foreground font-sora tracking-tight">
          Unit Converter
        </h1>
        <p className="text-muted-foreground text-xs mt-1">Precise land measurement tool</p>
      </div>

      <div className="bg-surface rounded-[24px] shadow-subtle border border-border p-4 sm:p-5 relative overflow-hidden">
        {/* iOS-style Segmented Control */}
        <div className="flex p-1 bg-muted/50 rounded-xl mb-6 border border-border/50">
          {Object.values(CATEGORIES).map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-300 ${
                category === cat 
                  ? 'bg-surface text-foreground shadow-sm scale-[0.98]' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="space-y-3 relative">
          {/* From Container */}
          <div className="p-4 bg-background rounded-2xl border border-border focus-within:border-primary/40 focus-within:ring-1 focus-within:ring-primary/20 transition-all flex flex-col group">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Convert From</label>
            </div>
            <div className="flex items-center justify-between gap-3">
              <input
                type="number"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="0"
                className="w-1/2 bg-transparent text-3xl font-bold text-foreground font-sora placeholder-muted focus:outline-none tracking-tight"
              />
              <select
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="flex-1 bg-transparent text-right text-sm font-semibold text-foreground focus:outline-none appearance-none cursor-pointer text-ellipsis overflow-hidden whitespace-nowrap"
                style={{ direction: 'rtl' }}
              >
                {Object.entries(UNITS[category]).map(([key, unit]) => (
                  <option key={key} value={key} style={{ direction: 'ltr' }}>{unit.name.split(' (')[0]}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Swap Button Wrapper */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
            <button
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              className="w-10 h-10 bg-surface border border-border rounded-full flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-muted transition-all shadow-md active:scale-95"
              title="Swap units"
            >
              <svg className="w-4 h-4 transform rotate-90 sm:rotate-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
            </button>
          </div>

          {/* To Container */}
          <div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 flex flex-col">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-bold text-primary/70 uppercase tracking-widest">Result</label>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="w-1/2 flex items-center overflow-x-auto custom-scrollbar">
                <span className="text-3xl font-bold text-primary font-sora tracking-tight truncate">
                  {result || '0'}
                </span>
              </div>
              <select
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="flex-1 bg-transparent text-right text-sm font-semibold text-primary focus:outline-none appearance-none cursor-pointer text-ellipsis overflow-hidden whitespace-nowrap"
                style={{ direction: 'rtl' }}
              >
                {Object.entries(UNITS[category]).map(([key, unit]) => (
                  <option key={key} value={key} style={{ direction: 'ltr' }}>{unit.name.split(' (')[0]}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
      
      {/* Quick References */}
      <div className="mt-6 bg-surface rounded-2xl p-5 border border-border shadow-subtle">
        <h3 className="text-xs font-bold text-foreground mb-4 uppercase tracking-widest flex items-center gap-2">
          Reference Guide
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs text-muted-foreground font-medium">
          <div className="flex justify-between border-b border-border pb-2"><span>1 Acre</span> <span className="text-foreground">40 Guntas / 100 Cents</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Acre</span> <span className="text-foreground">43,560 Sq Feet</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Cent</span> <span className="text-foreground">435.6 Sq Feet</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Gunta</span> <span className="text-foreground">1,089 Sq Feet</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Hectare</span> <span className="text-foreground">2.471 Acres</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Square Yard</span> <span className="text-foreground">9 Sq Feet</span></div>
          <div className="flex justify-between border-b border-border pb-2"><span>1 Ankanam</span> <span className="text-foreground">72 Sq Feet</span></div>
          <div className="flex justify-between border-b border-border pb-2 sm:border-0 sm:pb-0"><span>1 Chain</span> <span className="text-foreground">66 Feet</span></div>
        </div>
      </div>
    </div>
  );
}
