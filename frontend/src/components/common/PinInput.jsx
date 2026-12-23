// import { useState } from 'react';
// import { Eye, EyeOff } from 'lucide-react';

// export default function PinInput({ value, onChange, maxLength = 4, disabled = false, autoFocus = true, placeholder = '••••', autoComplete, isOtp = false }) {
//   const [showPin, setShowPin] = useState(isOtp);

//   const handleChange = (e) => {
//     // Only allow numbers, replace everything else
//     const rawValue = e.target.value.replace(/[^0-9]/g, '');
//     if (rawValue.length <= maxLength) {
//       onChange(rawValue);
//     }
//   };

//   return (
//     <div className="relative w-full max-w-[280px] mx-auto my-4">
//       <input
//         type={showPin ? 'text' : 'password'}
//         inputMode="numeric"
//         pattern="[0-9]*"
//         maxLength={maxLength}
//         value={value}
//         onChange={handleChange}
//         disabled={disabled}
//         autoFocus={autoFocus}
//         placeholder={placeholder}
//         autoComplete={autoComplete}
//         className="w-full text-center text-4xl tracking-[0.5em] font-black py-4 border-2 border-slate-200 rounded-2xl focus:border-amber-400 focus:ring-4 focus:ring-amber-400/20 outline-none transition-all disabled:opacity-50 disabled:bg-slate-50"
//       />
//       {!isOtp && (
//         <button
//           type="button"
//           onClick={() => setShowPin(!showPin)}
//           tabIndex="-1"
//           className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-2 transition-colors disabled:opacity-50"
//           disabled={disabled}
//         >
//           {showPin ? <EyeOff size={24} /> : <Eye size={24} />}
//         </button>
//       )}
//     </div>
//   );
// }











import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PinInput({ value, onChange, maxLength = 4, disabled = false, autoFocus = true, placeholder = '••••', autoComplete, isOtp = false }) {
  const [showPin, setShowPin] = useState(isOtp);

  const handleChange = (e) => {
    // Only allow numbers, replace everything else
    const rawValue = e.target.value.replace(/[^0-9]/g, '');
    if (rawValue.length <= maxLength) {
      onChange(rawValue);
    }
  };

  return (
    <div className="relative w-full max-w-[280px] mx-auto my-4">
      <input
        type={isOtp ? 'text' : (showPin ? 'text' : 'password')}
        inputMode="numeric"
        pattern="[0-9]*"
        name={isOtp ? 'one-time-code' : 'password'}
        maxLength={maxLength}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        autoComplete={isOtp ? 'one-time-code' : (autoComplete || 'current-password')}
        className="w-full text-center text-4xl tracking-[0.5em] font-black py-4 border-2 border-slate-200 rounded-2xl focus:border-amber-400 focus:ring-4 focus:ring-amber-400/20 outline-none transition-all disabled:opacity-50 disabled:bg-slate-50"
      />
      {!isOtp && (
        <button
          type="button"
          onClick={() => setShowPin(!showPin)}
          tabIndex="-1"
          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-2 transition-colors disabled:opacity-50"
          disabled={disabled}
        >
          {showPin ? <EyeOff size={24} /> : <Eye size={24} />}
        </button>
      )}
    </div>
  );
}
