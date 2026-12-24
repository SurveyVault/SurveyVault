// // // /**
// // //  * Signup.jsx
// // //  *
// // //  * New user registration — 3 steps:
// // //  *   Step 1: Name + Phone
// // //  *   Step 2: OTP verification (OTP sent to phone)
// // //  *   Step 3: Set 4-digit PIN
// // //  */

// // // import { useState, useEffect, useRef } from 'react';
// // // import { useNavigate, Link } from 'react-router-dom';
// // // import { sendOTP, verifyOTP, createPINAccount, createUserInFirestore, validatePhoneExists, sendEmailOTPApi, verifyEmailOTPApi, getVerifier } from '../../services/authService';
// // // import { User, Award, Shield, Clock, CheckCircle2, Map as MapIcon, X, Fingerprint, Mail } from 'lucide-react';
// // // import useAuth from '../../hooks/useAuth';
// // // import { doc, getDoc } from 'firebase/firestore';
// // // import { db } from '../../services/firebase';

// // // import BiometricService from '../../services/BiometricService';
// // // import { Preferences } from '@capacitor/preferences';
// // // import SEOHead from '../../components/common/SEOHead';

// // // // ── Eye Toggle Icon ────────────────────────────────────────────────────────
// // // const EyeIcon = ({ open }) => open ? (
// // //   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// // //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
// // //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
// // //   </svg>
// // // ) : (
// // //   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// // //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
// // //   </svg>
// // // );



// // // // ─────────────────────────────────────────────────────────────────────────────

// // // const INDIAN_STATES = [
// // //   "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", 
// // //   "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", 
// // //   "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", 
// // //   "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", 
// // //   "Uttar Pradesh", "Uttarakhand", "West Bengal"
// // // ];

// // // const StateSearchableDropdown = ({ value, onChange, placeholder }) => {
// // //   const [isOpen, setIsOpen] = useState(false);
// // //   const [search, setSearch] = useState('');
// // //   const wrapperRef = useRef(null);

// // //   useEffect(() => {
// // //     const handleClickOutside = (e) => {
// // //       if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
// // //         setIsOpen(false);
// // //       }
// // //     };
// // //     document.addEventListener('mousedown', handleClickOutside);
// // //     return () => document.removeEventListener('mousedown', handleClickOutside);
// // //   }, []);

// // //   const filtered = INDIAN_STATES.filter(s => s.toLowerCase().includes(search.toLowerCase()));

// // //   return (
// // //     <div className="relative" ref={wrapperRef}>
// // //       <div 
// // //         className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 cursor-text flex items-center justify-between min-h-[42px] text-sm focus-within:ring-2 focus-within:ring-amber-400/50 focus-within:border-amber-400 transition-all"
// // //         onClick={() => setIsOpen(true)}
// // //       >
// // //         <input 
// // //           type="text"
// // //           className="w-full outline-none bg-transparent"
// // //           placeholder={value || placeholder || "Select State"}
// // //           value={isOpen ? search : (value || '')}
// // //           onChange={(e) => {
// // //             setSearch(e.target.value);
// // //             if (!isOpen) setIsOpen(true);
// // //             onChange(e.target.value); // allow manual typing to propagate if they type partial names
// // //           }}
// // //           onFocus={() => { setIsOpen(true); setSearch(''); }}
// // //         />
// // //         <svg className="w-4 h-4 text-slate-400 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// // //           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
// // //         </svg>
// // //       </div>
// // //       {isOpen && (
// // //         <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
// // //           {filtered.length > 0 ? (
// // //             filtered.map(state => (
// // //               <div 
// // //                 key={state}
// // //                 className="px-3.5 py-2 hover:bg-amber-50 cursor-pointer text-sm text-slate-700"
// // //                 onClick={() => {
// // //                   onChange(state);
// // //                   setSearch('');
// // //                   setIsOpen(false);
// // //                 }}
// // //               >
// // //                 {state}
// // //               </div>
// // //             ))
// // //           ) : (
// // //             <div className="px-3.5 py-2 text-sm text-slate-400">No states found</div>
// // //           )}
// // //         </div>
// // //       )}
// // //     </div>
// // //   );
// // // };

// // // export default function Signup() {
// // //   const navigate = useNavigate();

// // //   const [step, setStep]   = useState(1); // 1: details, 2: OTP, 3: set PIN
// // //   const [form, setForm]   = useState({ phone: '', email: '', referralCode: new URLSearchParams(window.location.search).get('ref') || '' });
// // //   const [appDetails, setAppDetails] = useState({});
// // //   const [dynamicFields, setDynamicFields] = useState([]);
// // //   const [otp, setOtp]     = useState(['', '', '', '', '', '']);
// // //   const [pin, setPin]     = useState('');
// // //   const [confirmPin, setConfirmPin] = useState('');
// // //   const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
// // //   const [showPin, setShowPin] = useState(false);
// // //   const [loading, setLoading] = useState(false);
// // //   const [error, setError]   = useState('');
// // //   const [resendTimer, setResendTimer] = useState(0);


// // //   const [showBioModal, setShowBioModal] = useState(false);
// // //   const [tempUser, setTempUser] = useState(null);
// // //   const [bioAvailable, setBioAvailable] = useState(false);
// // //   const [otpMode, setOtpMode] = useState('phone'); // 'phone' | 'email'
// // //   const [emailHint, setEmailHint] = useState('');

// // //   const otpRefs  = useRef([]);
// // //   const timerRef = useRef(null);

// // //   useEffect(() => {
// // //     BiometricService.isAvailable().then(setBioAvailable);
    
// // //     // Fetch dynamic applicant fields
// // //     const fetchFields = async () => {
// // //       try {
// // //         const formDoc = await getDoc(doc(db, 'settings', 'service_request_form'));
// // //         if (formDoc.exists()) {
// // //           const fields = formDoc.data().applicant_fields || [];
// // //           setDynamicFields(fields.filter(f => f.enabled));
// // //         }
// // //       } catch (err) {
// // //         console.error("Failed to fetch applicant fields", err);
// // //       }
// // //     };
// // //     fetchFields();

// // //     return () => clearInterval(timerRef.current);
// // //   }, []);

// // //   // WebOTP API Integration
// // //   useEffect(() => {
// // //     if (step === 2 && otpMode === 'phone' && 'OTPCredential' in window) {
// // //       const ac = new AbortController();
// // //       navigator.credentials.get({
// // //         otp: { transport: ['sms'] },
// // //         signal: ac.signal
// // //       }).then(otpCode => {
// // //         if (otpCode && otpCode.code) {
// // //           const digits = otpCode.code.split('').slice(0, 6);
// // //           setOtp(digits);
// // //           setTimeout(() => handleVerifyOTP(otpCode.code), 100);
// // //         }
// // //       }).catch(err => {
// // //         console.log('WebOTP error:', err);
// // //       });
// // //       return () => ac.abort();
// // //     }
// // //   }, [step, otpMode]);

// // //   // Auto-redirect removed because new signups are 'pending' and should stay on step 4
// // //   const { isAuthenticated, user: authUser, logout } = useAuth();
  
// // //   const startResendTimer = () => {
// // //     setResendTimer(60);
// // //     clearInterval(timerRef.current);
// // //     timerRef.current = setInterval(() => {
// // //       setResendTimer(t => {
// // //         if (t <= 1) { clearInterval(timerRef.current); return 0; }
// // //         return t - 1;
// // //       });
// // //     }, 1000);
// // //   };

// // //   const handleSendOTP = async (e) => {
// // //     e.preventDefault();
// // //     setError('');
// // //     // Name is now captured via dynamic fields
// // //     if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Please enter a valid email address.');
// // //     if (!/^[6-9]\d{9}$/.test(form.phone)) return setError('Enter a valid 10-digit Indian mobile number.');

// // //     for (const field of dynamicFields) {
// // //       if (field.required && !appDetails[field.id]) {
// // //         return setError(`Please fill the required field: ${field.label}`);
// // //       }
// // //     }

// // //     setLoading(true);
// // //     try {
// // //       try {
// // //         await validatePhoneExists(form.phone);
// // //         setLoading(false);
// // //         return setError('An account with this phone number already exists. Please log in.');
// // //       } catch (err) {
// // //         if (!err.message.includes('No account found')) {
// // //           setLoading(false);
// // //           return setError(err.message);
// // //         }
// // //       }

// // //       if (otpMode === 'email') {
// // //         const res = await sendEmailOTPApi(form.email, true);
// // //         setEmailHint(res.maskedEmail);
// // //       } else {
// // //         await sendOTP(form.phone);
// // //       }
// // //       setStep(2);
// // //       startResendTimer();
// // //       setTimeout(() => otpRefs.current[0]?.focus(), 100);
// // //     } catch (err) {
// // //       setError(err.message || 'Failed to send OTP. Please try again.');
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };



// // //   const handleVerifyOTP = async (otpStr) => {
// // //     const code = otpStr || otp.join('');
// // //     if (code.length !== 6) return setError('Please enter all 6 digits.');
// // //     setError('');
// // //     setLoading(true);
// // //     try {
// // //       if (otpMode === 'email') {
// // //         await verifyEmailOTPApi(form.email, code);
// // //       } else {
// // //         await verifyOTP(code);
// // //       }
// // //       setStep(3);
// // //     } catch (err) {
// // //       const msg = err.code === 'auth/invalid-verification-code'
// // //         ? 'Incorrect OTP. Please try again.'
// // //         : err.message || 'Verification failed.';
// // //       setError(msg);
// // //       setOtp(['', '', '', '', '', '']);
// // //       otpRefs.current[0]?.focus();
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   const handleResend = async () => {
// // //     setError('');
// // //     setOtp(['', '', '', '', '', '']);
// // //     setLoading(true);
// // //     try {
// // //       if (otpMode === 'email') {
// // //         const res = await sendEmailOTPApi(form.email, true);
// // //         setEmailHint(res.maskedEmail);
// // //       } else {
// // //         await sendOTP(form.phone);
// // //       }
// // //       startResendTimer();
// // //       otpRefs.current[0]?.focus();
// // //     } catch (err) {
// // //       setError('Failed to resend OTP. Please try again.');
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   const handleSwitchOtpMode = async () => {
// // //     const newMode = otpMode === 'email' ? 'phone' : 'email';
// // //     setOtpMode(newMode);
// // //     setOtp(['', '', '', '', '', '']);
// // //     setError('');
    
// // //     setLoading(true);
// // //     try {
// // //       if (newMode === 'email') {
// // //         const res = await sendEmailOTPApi(form.email, true);
// // //         setEmailHint(res.maskedEmail);
// // //       } else {
// // //         await sendOTP(form.phone, true); // bypass cooldown when switching modes
// // //       }
// // //       startResendTimer();
// // //       setTimeout(() => otpRefs.current[0]?.focus(), 100);
// // //     } catch (err) {
// // //       setError(err.message || 'Failed to switch OTP method. Please try again.');
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   const handlePINKey = (key) => {
// // //     setError('');
// // //     if (pinMode === 'set') {
// // //       if (key === '⌫') setPin(p => p.slice(0, -1));
// // //       else if (pin.length < 4) {
// // //         const newPin = pin + key;
// // //         setPin(newPin);
// // //         if (newPin.length === 4) setTimeout(() => setPinMode('confirm'), 200);
// // //       }
// // //     } else {
// // //       if (key === '⌫') setConfirmPin(p => p.slice(0, -1));
// // //       else if (confirmPin.length < 4) {
// // //         const newConfirm = confirmPin + key;
// // //         setConfirmPin(newConfirm);
// // //         if (newConfirm.length === 4) setTimeout(() => handleCompleteSignup(newConfirm), 100);
// // //       }
// // //     }
// // //   };

// // //   const handleCompleteSignup = async (confirmedPin) => {
// // //     if (confirmedPin !== pin) {
// // //       setError('PINs do not match. Please try again.');
// // //       setConfirmPin(''); setPin(''); setPinMode('set');
// // //       return;
// // //     }

// // //     setLoading(true);
// // //     try {
// // //       const { uid, pinHash } = await createPINAccount(form.phone, pin);
// // //       const nameField = dynamicFields.find(f => f.label.toLowerCase().includes('name') || f.id.toLowerCase().includes('name'));
// // //       const applicantName = nameField ? appDetails[nameField.id] : (Object.values(appDetails)[0] || 'Applicant');

// // //       const userData = await createUserInFirestore(uid, {
// // //         name:    applicantName.trim(),
// // //         email:   form.email.trim().toLowerCase(),
// // //         phone:   form.phone,
// // //         pinHash,
// // //         applicationDetails: appDetails,
// // //         referredBy: form.referralCode ? form.referralCode.toUpperCase() : null,
// // //         referralCode: null,
// // //         hasTriggeredReferralReward: false,
// // //         totalPointsBalance: 0
// // //       });

// // //       // Send Welcome Email


// // //       if (bioAvailable) {
// // //         setTempUser({ ...userData, pin });
// // //         // Don't show bio modal for pending users, just go to step 4
// // //         setStep(4);
// // //       } else {
// // //         setStep(4);
// // //       }
      
// // //       // Gracefully log the user out so they don't have an active session
// // //       // (My previous bypass allowed them to stay logged in on /signup, but we must log them out now)
// // //       try {
// // //         const { auth } = await import('../../services/firebase');
// // //         await auth.signOut();
// // //         sessionStorage.removeItem('sv_user');
// // //         sessionStorage.removeItem('sv_last_unlocked');
// // //       } catch (e) {
// // //         console.warn('Silent signout failed', e);
// // //       }
// // //     } catch (err) {
// // //       setError(err.message || 'Account creation failed. Please try again.');
// // //       setConfirmPin(''); setPin(''); setPinMode('set');
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   const handleSetupBio = async () => {
// // //     setLoading(true);
// // //     try {
// // //       const success = await BiometricService.saveCredentials(tempUser.phone, tempUser.pin);
// // //       if (success) {
// // //         const plan = new URLSearchParams(window.location.search).get('plan');
// // //         const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
// // //         window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
// // //       } else {
// // //         alert('Failed to set up biometric login.');
// // //       }
// // //     } catch (err) {
// // //       console.error(err);
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   const handleSkipBio = async (dontAskAgain = false) => {
// // //     if (dontAskAgain) {
// // //       await Preferences.set({ key: 'skip_bio_prompt', value: 'true' });
// // //     }
// // //     const plan = new URLSearchParams(window.location.search).get('plan');
// // //     const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
// // //     window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
// // //   };

// // //   const StepIndicator = () => (
// // //     <div className="flex items-center gap-2 mb-7">
// // //       {[1, 2, 3].map((s) => (
// // //         <div key={s} className="flex items-center gap-2 flex-1">
// // //           <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 flex-shrink-0 ${
// // //             s < step ? 'bg-emerald-400 text-white' :
// // //             s === step ? 'bg-amber-400 text-slate-900' :
// // //             'bg-slate-100 text-slate-400'
// // //           }`}>
// // //             {s < step ? (
// // //               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// // //                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
// // //               </svg>
// // //             ) : s}
// // //           </div>
// // //           {s < 3 && (
// // //             <div className={`flex-1 h-0.5 transition-all duration-500 ${s < step ? 'bg-emerald-400' : 'bg-slate-200'}`} />
// // //           )}
// // //         </div>
// // //       ))}
// // //     </div>
// // //   );

// // //   return (
// // //     <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto" style={{ fontFamily: "'DM Sans', sans-serif" }}>
// // //       <SEOHead title="Create Account | The Survey Vault" description="Register for a SurveyVault account." noindex />

// // //       {/* Brand Panel */}
// // //       <div className="flex w-full lg:w-[600px] bg-slate-900 text-white p-8 lg:p-10 flex-col justify-between shrink-0 relative overflow-hidden">
// // //         <div className="absolute inset-0 overflow-hidden pointer-events-none">
// // //           <div className="absolute -top-24 -left-24 w-64 h-64 bg-amber-500/15 rounded-full blur-3xl" />
// // //           <div className="absolute bottom-10 -right-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl" />
// // //         </div>
// // //         <div className="relative z-10">
// // //           <div className="flex items-center gap-3 mb-8 lg:mb-12">
// // //             <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl" />
// // //             <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
// // //               Survey<span className="text-amber-400">Vault</span>
// // //             </span>
// // //           </div>
// // //           <h2 className="text-2xl lg:text-3xl font-bold font-sora mb-3 leading-tight">Welcome To<br/><span className="text-amber-400">SurveyVault</span></h2>
// // //           <p className="text-slate-400 text-sm leading-relaxed">Become a SurveyVault Partner. Register your account and manage your land surveys with ease.</p>
          
// // //           <div className="hidden sm:block mt-8 lg:mt-10 space-y-4 lg:space-y-5">
// // //             <div className="flex items-center gap-3">
// // //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Shield className="w-4 h-4 text-amber-400" /></div>
// // //               <span className="text-slate-300 text-sm">Secure & Reliable Platform</span>
// // //             </div>
// // //             <div className="flex items-center gap-3">
// // //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-amber-400" /></div>
// // //               <span className="text-slate-300 text-sm">Real-time Survey Tracking</span>
// // //             </div>
// // //             <div className="flex items-center gap-3">
// // //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4 text-amber-400" /></div>
// // //               <span className="text-slate-300 text-sm">Professional Deliverables</span>
// // //             </div>
// // //           </div>
// // //         </div>
// // //         <div className="hidden lg:block relative z-10 text-[10px] text-slate-500 mt-8">
// // //           <p>© {new Date().getFullYear()} Bharat Land Surveyors. All rights reserved.</p>
// // //         </div>
// // //       </div>

// // //       {/* Right Form Panel */}
// // //       <div className="flex-1 flex flex-col items-center justify-start px-4 py-8 lg:py-10 lg:px-12 overflow-y-auto" style={{ paddingTop: 'max(env(safe-area-inset-top), 2rem)' }}>

// // //         <div className="w-full max-w-xl">
// // //           <StepIndicator />

// // //           {step === 1 && (
// // //             <>
// // //               <div className="mb-6">
// // //                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Create Account</h1>
// // //                 <p className="text-slate-500 text-sm">Fill in your details to get started</p>
// // //               </div>

// // //               <form onSubmit={handleSendOTP} className="space-y-5">
// // //                 {/* Core fields — 2 column grid */}
// // //                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
// // //                   <div>
// // //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address *</label>
// // //                     <input type="email" value={form.email} onChange={(e) => { setError(''); setForm({ ...form, email: e.target.value.toLowerCase().trim() }); }} placeholder="Enter email address" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" autoComplete="email" />
// // //                   </div>
// // //                   <div>
// // //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mobile Number *</label>
// // //                     <div className="flex">
// // //                       <span className="flex items-center px-3 bg-slate-50 border border-r-0 border-slate-200 rounded-l-lg text-slate-500 text-sm font-medium">+91</span>
// // //                       <input type="tel" value={form.phone} onChange={(e) => { setError(''); setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }); }} placeholder="10-digit number" className="flex-1 bg-white border border-slate-200 rounded-r-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" inputMode="numeric" autoComplete="tel" />
// // //                     </div>
// // //                   </div>
// // //                   <div className="sm:col-span-2">
// // //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Referral Code (Optional)</label>
// // //                     <input type="text" value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value.trim().toUpperCase() })} placeholder="Have a referral code? Enter it here" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm font-bold tracking-widest text-amber-700" />
// // //                   </div>
// // //                 </div>

// // //                 {/* Dynamic applicant fields — 2 column grid */}
// // //                 {dynamicFields.length > 0 && (
// // //                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
// // //                     {dynamicFields.map(field => {
// // //                       const val = appDetails[field.id] || '';
// // //                       const onChange = (e) => {
// // //                         let textVal = e.target.value;
// // //                         if (field.type !== 'email' && field.type !== 'date') {
// // //                           textVal = textVal.toUpperCase();
// // //                         }
// // //                         setAppDetails(p => ({ ...p, [field.id]: textVal }));
// // //                       };
// // //                       const isFullWidth = field.type === 'textarea';
                      
// // //                       return (
// // //                         <div key={field.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
// // //                           <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
// // //                             {field.label} {field.required && <span className="text-red-500">*</span>}
// // //                           </label>
// // //                           {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
// // //                             <select 
// // //                               value={val} 
// // //                               onChange={onChange} 
// // //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
// // //                             >
// // //                               <option value="" disabled hidden>Select...</option>
// // //                               {(field.options?.length > 0 ? field.options : (
// // //                                 field.id === 'gender' ? ['Male', 'Female', 'Others'] :
// // //                                 ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of']
// // //                               )).map(opt => (
// // //                                 <option key={opt} value={opt}>{opt}</option>
// // //                               ))}
// // //                             </select>
// // //                           ) : field.type === 'textarea' ? (
// // //                             <textarea
// // //                               value={val}
// // //                               onChange={onChange}
// // //                               rows={2}
// // //                               placeholder={field.label}
// // //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm resize-none"
// // //                             />
// // //                           ) : (field.id?.toLowerCase().includes('state') || field.label?.toLowerCase().includes('state')) ? (
// // //                             <StateSearchableDropdown 
// // //                               value={val} 
// // //                               onChange={(v) => setAppDetails(p => ({ ...p, [field.id]: v }))} 
// // //                               placeholder={field.label} 
// // //                             />
// // //                           ) : field.type === 'date' ? (
// // //                             <div className="relative flex items-center">
// // //                               <input
// // //                                 type="text"
// // //                                 value={val}
// // //                                 onChange={(e) => {
// // //                                   let newVal = e.target.value.replace(/\D/g, '');
// // //                                   if (newVal.length > 2) newVal = newVal.slice(0, 2) + '-' + newVal.slice(2);
// // //                                   if (newVal.length > 5) newVal = newVal.slice(0, 5) + '-' + newVal.slice(5, 9);
// // //                                   setAppDetails(p => ({ ...p, [field.id]: newVal }));
// // //                                 }}
// // //                                 placeholder="DD-MM-YYYY"
// // //                                 maxLength={10}
// // //                                 className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm pr-12"
// // //                               />
// // //                               <div 
// // //                                 className="absolute right-0 top-0 bottom-0 w-12 flex items-center justify-center cursor-pointer"
// // //                                 onClick={(e) => {
// // //                                   const dateInput = e.currentTarget.querySelector('input[type="date"]');
// // //                                   if (dateInput && dateInput.showPicker) {
// // //                                     try {
// // //                                       dateInput.showPicker();
// // //                                     } catch {
// // //                                       // Ignore browsers that do not support showPicker().
// // //                                     }
// // //                                   }
// // //                                 }}
// // //                               >
// // //                                 <input
// // //                                   type="date"
// // //                                   value={(() => {
// // //                                     if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
// // //                                       const [d, m, y] = val.split('-');
// // //                                       return `${y}-${m}-${d}`;
// // //                                     }
// // //                                     return '';
// // //                                   })()}
// // //                                   onChange={(e) => {
// // //                                     const newVal = e.target.value;
// // //                                     if (newVal && newVal.includes('-')) {
// // //                                       const [y, m, d] = newVal.split('-');
// // //                                       if (y && m && d) {
// // //                                         setAppDetails(p => ({ ...p, [field.id]: `${d}-${m}-${y}` }));
// // //                                       } else {
// // //                                         setAppDetails(p => ({ ...p, [field.id]: newVal }));
// // //                                       }
// // //                                     } else {
// // //                                       setAppDetails(p => ({ ...p, [field.id]: '' }));
// // //                                     }
// // //                                   }}
// // //                                   className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
// // //                                 />
// // //                                 <svg className="w-5 h-5 text-slate-400 pointer-events-none z-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// // //                                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
// // //                                 </svg>
// // //                               </div>
// // //                             </div>
// // //                           ) : (
// // //                             <input
// // //                               type={field.type || 'text'}
// // //                               value={val}
// // //                               onChange={onChange}
// // //                               placeholder={field.label}
// // //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
// // //                             />
// // //                           )}
// // //                         </div>
// // //                       );
// // //                     })}
// // //                   </div>
// // //                 )}

// // //                 {error && (
// // //                   <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
// // //                     <X className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
// // //                     <p className="text-red-600 text-xs font-medium leading-relaxed">{error}</p>
// // //                   </div>
// // //                 )}

// // //                 {/* Submit Button */}
// // //                 <div className="pt-2 relative">
// // //                   <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />
                  
// // //                   {loading && (
// // //                     <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-lg">
// // //                       <svg className="w-6 h-6 animate-spin text-amber-500 mb-1" fill="none" viewBox="0 0 24 24">
// // //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// // //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// // //                       </svg>
// // //                       <p className="text-amber-700 font-bold text-xs">Sending OTP...</p>
// // //                     </div>
// // //                   )}
// // //                   <button type="submit" disabled={loading} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-70 disabled:cursor-not-allowed text-white font-bold rounded-lg py-3 text-sm transition-all shadow-sm flex items-center justify-center mt-2">
// // //                     {loading ? (
// // //                       <>
// // //                         <svg className="w-4 h-4 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
// // //                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// // //                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// // //                         </svg>
// // //                         Sending OTP...
// // //                       </>
// // //                     ) : 'Create Your Account'}
// // //                   </button>
// // //                 </div>
// // //               </form>

// // //               <div className="mt-5 text-center text-sm text-slate-600 font-medium">
// // //                 Already have an account? <Link to={`/login${new URLSearchParams(window.location.search).get('plan') ? '?plan=' + encodeURIComponent(new URLSearchParams(window.location.search).get('plan')) : ''}`} className="text-amber-500 font-bold hover:underline">Sign In</Link>
// // //               </div>
// // //             </>
// // //           )}

// // //           {step === 2 && (
// // //             <div className="max-w-sm mx-auto">
// // //               <div className="mb-6 text-center">
// // //                 <h1 className="text-2xl font-bold text-slate-900 mb-1">Verify {otpMode === 'email' ? 'email' : 'phone'}</h1>
// // //                 <p className="text-slate-500 text-sm">Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint || form.email : '+91 ' + form.phone}</span></p>
// // //                 {otpMode === 'email' && (
// // //                   <p className="text-[11px] text-slate-500 font-medium mt-2 leading-relaxed">
// // //                     Email delivery can take up to 60 seconds.<br/>
// // //                     <span className="text-rose-500">Please check your Spam or Promotions folder if you don't see it.</span>
// // //                   </p>
// // //                 )}
// // //               </div>
// // //               <div className="space-y-5">
// // //                 <div className="relative">
// // //                   <input
// // //                     type="text"
// // //                     inputMode="numeric"
// // //                     autoComplete="one-time-code"
// // //                     maxLength={6}
// // //                     value={otp.join('')}
// // //                     onChange={(e) => {
// // //                       const val = e.target.value.replace(/\D/g, '').slice(0, 6);
// // //                       const arr = val.split('');
// // //                       while (arr.length < 6) arr.push('');
// // //                       setOtp(arr);
// // //                       if (val.length === 6) {
// // //                         clearTimeout(window.otpVerifyTimeout);
// // //                         window.otpVerifyTimeout = setTimeout(() => handleVerifyOTP(val), 100);
// // //                       }
// // //                     }}
// // //                     disabled={loading}
// // //                     className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-text"
// // //                     autoFocus
// // //                   />
// // //                   <div className="flex gap-2 justify-between pointer-events-none">
// // //                     {otp.map((digit, i) => {
// // //                       const currentLength = otp.join('').replace(/\s/g, '').length;
// // //                       const isFocused = currentLength === i || (currentLength === 6 && i === 5);
// // //                       return (
// // //                         <div key={i} className={`w-11 h-13 py-3 flex items-center justify-center text-xl font-bold bg-white border rounded-xl text-slate-900 transition-all ${digit ? 'border-amber-400/60 bg-amber-50' : 'border-slate-200'} ${isFocused ? 'ring-2 ring-amber-400/60 border-amber-400/60' : ''}`}>
// // //                           {digit}
// // //                         </div>
// // //                       );
// // //                     })}
// // //                   </div>
// // //                 </div>
// // //                 {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
// // //                 <button
// // //                   type="button"
// // //                   onClick={() => handleVerifyOTP()}
// // //                   disabled={loading || otp.join('').length !== 6}
// // //                   className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg py-3 text-sm shadow-sm flex items-center justify-center gap-2"
// // //                 >
// // //                   {loading ? (
// // //                     <>
// // //                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
// // //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// // //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// // //                       </svg>
// // //                       Verifying...
// // //                     </>
// // //                   ) : 'Verify Code ✓'}
// // //                 </button>
// // //                 <div className="flex items-center justify-between">
// // //                   <button type="button" onClick={() => setStep(1)} className="text-slate-500 text-sm hover:underline">← Change details</button>
// // //                   {resendTimer > 0 ? <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span> : <button type="button" onClick={handleResend} className="text-amber-600 text-sm font-bold">Resend OTP</button>}
// // //                 </div>
                
// // //                 {/* Fallback Option */}
// // //                 <div className="mt-4 pt-4 border-t border-slate-100 text-center">
// // //                   <p className="text-xs text-slate-500 mb-2">Didn't receive the {otpMode === 'email' ? 'email' : 'SMS'}?</p>
// // //                   <button
// // //                     type="button"
// // //                     onClick={handleSwitchOtpMode}
// // //                     className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
// // //                   >
// // //                     {otpMode === 'email' ? (
// // //                       <>Send OTP via SMS instead</>
// // //                     ) : (
// // //                       <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
// // //                     )}
// // //                   </button>
// // //                 </div>
// // //               </div>
// // //             </div>
// // //           )}

// // //           {step === 3 && (
// // //             <div className="max-w-sm mx-auto text-center space-y-6">
// // //               <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Set your PIN' : 'Confirm PIN'}</h1>
              
// // //               <div className="relative mt-2 mb-4">
// // //                 <input
// // //                   type={showPin ? "text" : "password"}
// // //                   inputMode="numeric"
// // //                   pattern="[0-9]*"
// // //                   value={pinMode === 'set' ? pin : confirmPin}
// // //                   onChange={(e) => {
// // //                     const val = e.target.value.replace(/\D/g, '').slice(0, 4);
// // //                     if (pinMode === 'set') {
// // //                       setPin(val);
// // //                       setError('');
// // //                       if (val.length === 4) setPinMode('confirm');
// // //                     } else {
// // //                       setConfirmPin(val);
// // //                       setError('');
// // //                       if (val.length === 4) handleCompleteSignup(val);
// // //                     }
// // //                   }}
// // //                   placeholder="Enter 4-digit PIN"
// // //                   className="w-full h-14 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold tracking-[0.2em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all pr-12"
// // //                   disabled={loading}
// // //                   autoFocus
// // //                 />
// // //                 <button
// // //                   type="button"
// // //                   onClick={() => setShowPin(!showPin)}
// // //                   className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-500 transition-colors"
// // //                 >
// // //                   <EyeIcon open={showPin} />
// // //                 </button>
// // //               </div>

// // //               {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
              
// // //               {pinMode === 'confirm' && (
// // //                 <button 
// // //                   type="button" 
// // //                   onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }} 
// // //                   className="text-slate-400 text-sm hover:underline"
// // //                 >
// // //                   ← Re-enter PIN
// // //                 </button>
// // //               )}
// // //             </div>
// // //           )}

// // //           {step === 4 && (
// // //             <div className="max-w-sm mx-auto text-center space-y-6">
// // //               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
// // //                 <CheckCircle2 size={40} className="text-amber-500" />
// // //               </div>
// // //               <h1 className="text-2xl font-bold text-slate-900">Registration Successful!</h1>
// // //               <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 text-sm font-medium">
// // //                 <p>Your registration is pending approval. Our team will contact you. Please wait.</p>
// // //                 <p className="mt-3 text-xs opacity-80">మీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.</p>
// // //               </div>
// // //               <Link to="/login" className="inline-block mt-4 text-amber-600 font-bold hover:underline">
// // //                 Return to Login
// // //               </Link>
// // //             </div>
// // //           )}
// // //         </div>

// // //         {/* Footer Links */}
// // //         <div className="flex flex-col items-center mt-8 gap-3 mb-4">
// // //           <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
// // //             <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
// // //             <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
// // //             <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
// // //           </div>
// // //         </div>
// // //       </div>

// // //       {/* Biometric Modal */}
// // //       {showBioModal && (
// // //         <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
// // //           <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
// // //             <div className="p-8 text-center space-y-6">
// // //               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
// // //                 <Fingerprint size={40} className="text-amber-500" />
// // //               </div>
// // //               <h2 className="text-2xl font-bold text-slate-900 font-sora">Fast Login</h2>
// // //               <p className="text-slate-500 text-sm leading-relaxed">Would you like to enable Biometric login for faster access?</p>
// // //               <div className="space-y-3">
// // //                 <button onClick={handleSetupBio} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg">Yes, enable now</button>
// // //                 <button onClick={() => handleSkipBio(false)} className="w-full py-3.5 text-slate-500 font-bold">Maybe later</button>
// // //                 <button onClick={() => handleSkipBio(true)} className="w-full py-2 text-slate-400 text-xs font-semibold">Don't ask again</button>
// // //               </div>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}

// // //       <link rel="preconnect" href="https://fonts.googleapis.com" />
// // //       <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
// // //     </div>
// // //   );
// // // }
































// // /**
// //  * Signup.jsx
// //  *
// //  * New user registration — 3 steps:
// //  *   Step 1: Name + Phone
// //  *   Step 2: OTP verification (OTP sent to phone)
// //  *   Step 3: Set 4-digit PIN
// //  */

// // import { useState, useEffect, useRef } from 'react';
// // import { useNavigate, Link } from 'react-router-dom';
// // import { sendOTP, verifyOTP, createPINAccount, createUserInFirestore, validatePhoneExists, sendEmailOTPApi, verifyEmailOTPApi, getVerifier } from '../../services/authService';
// // import { User, Award, Shield, Clock, CheckCircle2, Map as MapIcon, X, Fingerprint, Mail } from 'lucide-react';
// // import useAuth from '../../hooks/useAuth';
// // import { doc, getDoc } from 'firebase/firestore';
// // import { db } from '../../services/firebase';

// // import BiometricService from '../../services/BiometricService';
// // import { Preferences } from '@capacitor/preferences';
// // import SEOHead from '../../components/common/SEOHead';

// // // ── Eye Toggle Icon ────────────────────────────────────────────────────────
// // const EyeIcon = ({ open }) => open ? (
// //   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
// //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
// //   </svg>
// // ) : (
// //   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
// //   </svg>
// // );

// // const INDIAN_STATES = [
// //   "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
// //   "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
// //   "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
// //   "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
// //   "Uttar Pradesh", "Uttarakhand", "West Bengal"
// // ];

// // const StateSearchableDropdown = ({ value, onChange, placeholder }) => {
// //   const [isOpen, setIsOpen] = useState(false);
// //   const [search, setSearch] = useState('');
// //   const wrapperRef = useRef(null);

// //   useEffect(() => {
// //     const handleClickOutside = (e) => {
// //       if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
// //         setIsOpen(false);
// //       }
// //     };
// //     document.addEventListener('mousedown', handleClickOutside);
// //     return () => document.removeEventListener('mousedown', handleClickOutside);
// //   }, []);

// //   const filtered = INDIAN_STATES.filter(s => s.toLowerCase().includes(search.toLowerCase()));

// //   return (
// //     <div className="relative" ref={wrapperRef}>
// //       <div
// //         className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 cursor-text flex items-center justify-between min-h-[42px] text-sm focus-within:ring-2 focus-within:ring-amber-400/50 focus-within:border-amber-400 transition-all"
// //         onClick={() => setIsOpen(true)}
// //       >
// //         <input
// //           type="text"
// //           className="w-full outline-none bg-transparent"
// //           placeholder={value || placeholder || "Select State"}
// //           value={isOpen ? search : (value || '')}
// //           onChange={(e) => {
// //             setSearch(e.target.value);
// //             if (!isOpen) setIsOpen(true);
// //             onChange(e.target.value);
// //           }}
// //           onFocus={() => { setIsOpen(true); setSearch(''); }}
// //         />
// //         <svg className="w-4 h-4 text-slate-400 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
// //         </svg>
// //       </div>
// //       {isOpen && (
// //         <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
// //           {filtered.length > 0 ? (
// //             filtered.map(state => (
// //               <div
// //                 key={state}
// //                 className="px-3.5 py-2 hover:bg-amber-50 cursor-pointer text-sm text-slate-700"
// //                 onClick={() => {
// //                   onChange(state);
// //                   setSearch('');
// //                   setIsOpen(false);
// //                 }}
// //               >
// //                 {state}
// //               </div>
// //             ))
// //           ) : (
// //             <div className="px-3.5 py-2 text-sm text-slate-400">No states found</div>
// //           )}
// //         </div>
// //       )}
// //     </div>
// //   );
// // };

// // export default function Signup() {
// //   const navigate = useNavigate();

// //   const [step, setStep] = useState(1); // 1: details, 2: OTP, 3: set PIN, 4: pending
// //   const [form, setForm] = useState({ phone: '', email: '', referralCode: new URLSearchParams(window.location.search).get('ref') || '' });
// //   const [appDetails, setAppDetails] = useState({});
// //   const [dynamicFields, setDynamicFields] = useState([]);
// //   const [otp, setOtp] = useState(['', '', '', '', '', '']);
// //   const [pin, setPin] = useState('');
// //   const [confirmPin, setConfirmPin] = useState('');
// //   const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
// //   const [showPin, setShowPin] = useState(false);
// //   const [loading, setLoading] = useState(false);
// //   const [error, setError] = useState('');
// //   const [resendTimer, setResendTimer] = useState(0);

// //   const [showBioModal, setShowBioModal] = useState(false);
// //   const [tempUser, setTempUser] = useState(null);
// //   const [bioAvailable, setBioAvailable] = useState(false);
// //   const [otpMode, setOtpMode] = useState('phone'); // 'phone' | 'email'
// //   const [emailHint, setEmailHint] = useState('');

// //   const otpRefs = useRef([]);
// //   const timerRef = useRef(null);
// //   const verifyingRef = useRef(false);

// //   useEffect(() => {
// //     BiometricService.isAvailable().then(setBioAvailable);

// //     const fetchFields = async () => {
// //       try {
// //         const formDoc = await getDoc(doc(db, 'settings', 'service_request_form'));
// //         if (formDoc.exists()) {
// //           const fields = formDoc.data().applicant_fields || [];
// //           setDynamicFields(fields.filter(f => f.enabled));
// //         }
// //       } catch (err) {
// //         console.error("Failed to fetch applicant fields", err);
// //       }
// //     };
// //     fetchFields();

// //     return () => clearInterval(timerRef.current);
// //   }, []);

// //   // WebOTP API Integration
// //   useEffect(() => {
// //     if (step === 2 && otpMode === 'phone' && 'OTPCredential' in window) {
// //       const ac = new AbortController();
// //       navigator.credentials.get({
// //         otp: { transport: ['sms'] },
// //         signal: ac.signal
// //       }).then(otpCode => {
// //         if (otpCode && otpCode.code) {
// //           const digits = otpCode.code.split('').slice(0, 6);
// //           setOtp(digits);
// //           setTimeout(() => handleVerifyOTP(otpCode.code), 100);
// //         }
// //       }).catch(err => {
// //         console.log('WebOTP error:', err);
// //       });
// //       return () => ac.abort();
// //     }
// //   }, [step, otpMode]);

// //   const { isAuthenticated, user: authUser, logout } = useAuth();

// //   const startResendTimer = () => {
// //     setResendTimer(60);
// //     clearInterval(timerRef.current);
// //     timerRef.current = setInterval(() => {
// //       setResendTimer(t => {
// //         if (t <= 1) { clearInterval(timerRef.current); return 0; }
// //         return t - 1;
// //       });
// //     }, 1000);
// //   };

// //   const handleOtpInput = (e) => {
// //     const val = e.target.value.replace(/\D/g, '').slice(0, 6);
// //     const arr = val.split('');
// //     while (arr.length < 6) arr.push('');
// //     setOtp(arr);
// //     setError('');
// //     if (val.length === 6) {
// //       clearTimeout(window.otpVerifyTimeout);
// //       window.otpVerifyTimeout = setTimeout(() => handleVerifyOTP(val), 100);
// //     }
// //   };

// //   const handleSendOTP = async (e) => {
// //     e.preventDefault();
// //     setError('');
// //     if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Please enter a valid email address.');
// //     if (!/^[6-9]\d{9}$/.test(form.phone)) return setError('Enter a valid 10-digit Indian mobile number.');

// //     for (const field of dynamicFields) {
// //       if (field.required && !appDetails[field.id]) {
// //         return setError(`Please fill the required field: ${field.label}`);
// //       }
// //     }

// //     setLoading(true);
// //     try {
// //       try {
// //         await validatePhoneExists(form.phone);
// //         setLoading(false);
// //         return setError('An account with this phone number already exists. Please log in.');
// //       } catch (err) {
// //         if (!err.message.includes('No account found')) {
// //           setLoading(false);
// //           return setError(err.message);
// //         }
// //       }

// //       if (otpMode === 'email') {
// //         const res = await sendEmailOTPApi(form.email, true);
// //         setEmailHint(res.maskedEmail);
// //       } else {
// //         await sendOTP(form.phone);
// //       }
// //       setStep(2);
// //       startResendTimer();
// //       setTimeout(() => otpRefs.current[0]?.focus(), 100);
// //     } catch (err) {
// //       setError(err.message || 'Failed to send OTP. Please try again.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   const handleVerifyOTP = async (otpStr) => {
// //     if (verifyingRef.current) return;
// //     const code = otpStr || otp.join('');
// //     if (code.length !== 6) return setError('Please enter all 6 digits.');
// //     verifyingRef.current = true;
// //     setError('');
// //     setLoading(true);
// //     try {
// //       if (otpMode === 'email') {
// //         await verifyEmailOTPApi(form.email, code);
// //       } else {
// //         await verifyOTP(code);
// //       }
// //       setStep(3);
// //     } catch (err) {
// //       const msg = err.code === 'auth/invalid-verification-code'
// //         ? 'Incorrect OTP. Please try again.'
// //         : err.message || 'Verification failed.';
// //       setError(msg);
// //       setOtp(['', '', '', '', '', '']);
// //       otpRefs.current[0]?.focus();
// //     } finally {
// //       verifyingRef.current = false;
// //       setLoading(false);
// //     }
// //   };

// //   const handleResend = async () => {
// //     setError('');
// //     setOtp(['', '', '', '', '', '']);
// //     setLoading(true);
// //     try {
// //       if (otpMode === 'email') {
// //         const res = await sendEmailOTPApi(form.email, true);
// //         setEmailHint(res.maskedEmail);
// //       } else {
// //         await sendOTP(form.phone);
// //       }
// //       startResendTimer();
// //       otpRefs.current[0]?.focus();
// //     } catch (err) {
// //       setError('Failed to resend OTP. Please try again.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   const handleSwitchOtpMode = async () => {
// //     const newMode = otpMode === 'email' ? 'phone' : 'email';
// //     setOtpMode(newMode);
// //     setOtp(['', '', '', '', '', '']);
// //     setError('');

// //     setLoading(true);
// //     try {
// //       if (newMode === 'email') {
// //         const res = await sendEmailOTPApi(form.email, true);
// //         setEmailHint(res.maskedEmail);
// //       } else {
// //         await sendOTP(form.phone, true);
// //       }
// //       startResendTimer();
// //       setTimeout(() => otpRefs.current[0]?.focus(), 100);
// //     } catch (err) {
// //       setError(err.message || 'Failed to switch OTP method. Please try again.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   const handlePINKey = (key) => {
// //     setError('');
// //     if (pinMode === 'set') {
// //       if (key === '⌫') setPin(p => p.slice(0, -1));
// //       else if (pin.length < 4) {
// //         const newPin = pin + key;
// //         setPin(newPin);
// //         if (newPin.length === 4) setTimeout(() => setPinMode('confirm'), 200);
// //       }
// //     } else {
// //       if (key === '⌫') setConfirmPin(p => p.slice(0, -1));
// //       else if (confirmPin.length < 4) {
// //         const newConfirm = confirmPin + key;
// //         setConfirmPin(newConfirm);
// //         if (newConfirm.length === 4) setTimeout(() => handleCompleteSignup(newConfirm), 100);
// //       }
// //     }
// //   };

// //   const handleCompleteSignup = async (confirmedPin) => {
// //     if (confirmedPin !== pin) {
// //       setError('PINs do not match. Please try again.');
// //       setConfirmPin(''); setPin(''); setPinMode('set');
// //       return;
// //     }

// //     setLoading(true);
// //     try {
// //       const { uid, pinHash } = await createPINAccount(form.phone, pin);
// //       const nameField = dynamicFields.find(f => f.label.toLowerCase().includes('name') || f.id.toLowerCase().includes('name'));
// //       const applicantName = nameField ? appDetails[nameField.id] : (Object.values(appDetails)[0] || 'Applicant');

// //       const userData = await createUserInFirestore(uid, {
// //         name: applicantName.trim(),
// //         email: form.email.trim().toLowerCase(),
// //         phone: form.phone,
// //         pinHash,
// //         applicationDetails: appDetails,
// //         referredBy: form.referralCode ? form.referralCode.toUpperCase() : null,
// //         referralCode: null,
// //         hasTriggeredReferralReward: false,
// //         totalPointsBalance: 0
// //       });

// //       if (bioAvailable) {
// //         setTempUser({ ...userData, pin });
// //         setStep(4);
// //       } else {
// //         setStep(4);
// //       }

// //       try {
// //         const { auth } = await import('../../services/firebase');
// //         await auth.signOut();
// //         sessionStorage.removeItem('sv_user');
// //         sessionStorage.removeItem('sv_last_unlocked');
// //       } catch (e) {
// //         console.warn('Silent signout failed', e);
// //       }
// //     } catch (err) {
// //       setError(err.message || 'Account creation failed. Please try again.');
// //       setConfirmPin(''); setPin(''); setPinMode('set');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   const handleSetupBio = async () => {
// //     setLoading(true);
// //     try {
// //       const success = await BiometricService.saveCredentials(tempUser.phone, tempUser.pin);
// //       if (success) {
// //         const plan = new URLSearchParams(window.location.search).get('plan');
// //         const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
// //         window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
// //       } else {
// //         alert('Failed to set up biometric login.');
// //       }
// //     } catch (err) {
// //       console.error(err);
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   const handleSkipBio = async (dontAskAgain = false) => {
// //     if (dontAskAgain) {
// //       await Preferences.set({ key: 'skip_bio_prompt', value: 'true' });
// //     }
// //     const plan = new URLSearchParams(window.location.search).get('plan');
// //     const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
// //     window.location.href = tempUser?.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
// //   };

// //   const StepIndicator = () => (
// //     <div className="flex items-center gap-2 mb-7">
// //       {[1, 2, 3].map((s) => (
// //         <div key={s} className="flex items-center gap-2 flex-1">
// //           <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 flex-shrink-0 ${
// //             s < step ? 'bg-emerald-400 text-white' :
// //             s === step ? 'bg-amber-400 text-slate-900' :
// //             'bg-slate-100 text-slate-400'
// //           }`}>
// //             {s < step ? (
// //               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
// //               </svg>
// //             ) : s}
// //           </div>
// //           {s < 3 && (
// //             <div className={`flex-1 h-0.5 transition-all duration-500 ${s < step ? 'bg-emerald-400' : 'bg-slate-200'}`} />
// //           )}
// //         </div>
// //       ))}
// //     </div>
// //   );

// //   return (
// //     <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto" style={{ fontFamily: "'DM Sans', sans-serif" }}>
// //       <SEOHead title="Create Account | The Survey Vault" description="Register for a SurveyVault account." noindex />

// //       {/* Brand Panel */}
// //       <div className="flex w-full lg:w-[600px] bg-slate-900 text-white p-8 lg:p-10 flex-col justify-between shrink-0 relative overflow-hidden">
// //         <div className="absolute inset-0 overflow-hidden pointer-events-none">
// //           <div className="absolute -top-24 -left-24 w-64 h-64 bg-amber-500/15 rounded-full blur-3xl" />
// //           <div className="absolute bottom-10 -right-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl" />
// //         </div>
// //         <div className="relative z-10">
// //           <div className="flex items-center gap-3 mb-8 lg:mb-12">
// //             <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl" />
// //             <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
// //               Survey<span className="text-amber-400">Vault</span>
// //             </span>
// //           </div>
// //           <h2 className="text-2xl lg:text-3xl font-bold font-sora mb-3 leading-tight">Welcome To<br/><span className="text-amber-400">SurveyVault</span></h2>
// //           <p className="text-slate-400 text-sm leading-relaxed">Become a SurveyVault Partner. Register your account and manage your land surveys with ease.</p>

// //           <div className="hidden sm:block mt-8 lg:mt-10 space-y-4 lg:space-y-5">
// //             <div className="flex items-center gap-3">
// //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Shield className="w-4 h-4 text-amber-400" /></div>
// //               <span className="text-slate-300 text-sm">Secure & Reliable Platform</span>
// //             </div>
// //             <div className="flex items-center gap-3">
// //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-amber-400" /></div>
// //               <span className="text-slate-300 text-sm">Real-time Survey Tracking</span>
// //             </div>
// //             <div className="flex items-center gap-3">
// //               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4 text-amber-400" /></div>
// //               <span className="text-slate-300 text-sm">Professional Deliverables</span>
// //             </div>
// //           </div>
// //         </div>
// //         <div className="hidden lg:block relative z-10 text-[10px] text-slate-500 mt-8">
// //           <p>© {new Date().getFullYear()} Bharat Land Surveyors. All rights reserved.</p>
// //         </div>
// //       </div>

// //       {/* Right Form Panel */}
// //       <div className="flex-1 flex flex-col items-center justify-start px-4 py-8 lg:py-10 lg:px-12 overflow-y-auto" style={{ paddingTop: 'max(env(safe-area-inset-top), 2rem)' }}>

// //         <div className="w-full max-w-xl">
// //           <StepIndicator />

// //           {step === 1 && (
// //             <>
// //               <div className="mb-6">
// //                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Create Account</h1>
// //                 <p className="text-slate-500 text-sm">Fill in your details to get started</p>
// //               </div>

// //               <form onSubmit={handleSendOTP} className="space-y-5">
// //                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
// //                   <div>
// //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address *</label>
// //                     <input type="email" value={form.email} onChange={(e) => { setError(''); setForm({ ...form, email: e.target.value.toLowerCase().trim() }); }} placeholder="Enter email address" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" autoComplete="email" />
// //                   </div>
// //                   <div>
// //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mobile Number *</label>
// //                     <div className="flex">
// //                       <span className="flex items-center px-3 bg-slate-50 border border-r-0 border-slate-200 rounded-l-lg text-slate-500 text-sm font-medium">+91</span>
// //                       <input type="tel" value={form.phone} onChange={(e) => { setError(''); setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }); }} placeholder="10-digit number" className="flex-1 bg-white border border-slate-200 rounded-r-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" inputMode="numeric" autoComplete="tel" />
// //                     </div>
// //                   </div>
// //                   <div className="sm:col-span-2">
// //                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Referral Code (Optional)</label>
// //                     <input type="text" value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value.trim().toUpperCase() })} placeholder="Have a referral code? Enter it here" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm font-bold tracking-widest text-amber-700" />
// //                   </div>
// //                 </div>

// //                 {dynamicFields.length > 0 && (
// //                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
// //                     {dynamicFields.map(field => {
// //                       const val = appDetails[field.id] || '';
// //                       const onChange = (e) => {
// //                         let textVal = e.target.value;
// //                         if (field.type !== 'email' && field.type !== 'date') {
// //                           textVal = textVal.toUpperCase();
// //                         }
// //                         setAppDetails(p => ({ ...p, [field.id]: textVal }));
// //                       };
// //                       const isFullWidth = field.type === 'textarea';

// //                       return (
// //                         <div key={field.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
// //                           <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
// //                             {field.label} {field.required && <span className="text-red-500">*</span>}
// //                           </label>
// //                           {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
// //                             <select
// //                               value={val}
// //                               onChange={onChange}
// //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
// //                             >
// //                               <option value="" disabled hidden>Select...</option>
// //                               {(field.options?.length > 0 ? field.options : (
// //                                 field.id === 'gender' ? ['Male', 'Female', 'Others'] :
// //                                 ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of']
// //                               )).map(opt => (
// //                                 <option key={opt} value={opt}>{opt}</option>
// //                               ))}
// //                             </select>
// //                           ) : field.type === 'textarea' ? (
// //                             <textarea
// //                               value={val}
// //                               onChange={onChange}
// //                               rows={2}
// //                               placeholder={field.label}
// //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm resize-none"
// //                             />
// //                           ) : (field.id?.toLowerCase().includes('state') || field.label?.toLowerCase().includes('state')) ? (
// //                             <StateSearchableDropdown
// //                               value={val}
// //                               onChange={(v) => setAppDetails(p => ({ ...p, [field.id]: v }))}
// //                               placeholder={field.label}
// //                             />
// //                           ) : field.type === 'date' ? (
// //                             <div className="relative flex items-center">
// //                               <input
// //                                 type="text"
// //                                 value={val}
// //                                 onChange={(e) => {
// //                                   let newVal = e.target.value.replace(/\D/g, '');
// //                                   if (newVal.length > 2) newVal = newVal.slice(0, 2) + '-' + newVal.slice(2);
// //                                   if (newVal.length > 5) newVal = newVal.slice(0, 5) + '-' + newVal.slice(5, 9);
// //                                   setAppDetails(p => ({ ...p, [field.id]: newVal }));
// //                                 }}
// //                                 placeholder="DD-MM-YYYY"
// //                                 maxLength={10}
// //                                 className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm pr-12"
// //                               />
// //                               <div
// //                                 className="absolute right-0 top-0 bottom-0 w-12 flex items-center justify-center cursor-pointer"
// //                                 onClick={(e) => {
// //                                   const dateInput = e.currentTarget.querySelector('input[type="date"]');
// //                                   if (dateInput && dateInput.showPicker) {
// //                                     try {
// //                                       dateInput.showPicker();
// //                                     } catch {
// //                                       // Ignore browsers that do not support showPicker().
// //                                     }
// //                                   }
// //                                 }}
// //                               >
// //                                 <input
// //                                   type="date"
// //                                   value={(() => {
// //                                     if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
// //                                       const [d, m, y] = val.split('-');
// //                                       return `${y}-${m}-${d}`;
// //                                     }
// //                                     return '';
// //                                   })()}
// //                                   onChange={(e) => {
// //                                     const newVal = e.target.value;
// //                                     if (newVal && newVal.includes('-')) {
// //                                       const [y, m, d] = newVal.split('-');
// //                                       if (y && m && d) {
// //                                         setAppDetails(p => ({ ...p, [field.id]: `${d}-${m}-${y}` }));
// //                                       } else {
// //                                         setAppDetails(p => ({ ...p, [field.id]: newVal }));
// //                                       }
// //                                     } else {
// //                                       setAppDetails(p => ({ ...p, [field.id]: '' }));
// //                                     }
// //                                   }}
// //                                   className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
// //                                 />
// //                                 <svg className="w-5 h-5 text-slate-400 pointer-events-none z-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
// //                                 </svg>
// //                               </div>
// //                             </div>
// //                           ) : (
// //                             <input
// //                               type={field.type || 'text'}
// //                               value={val}
// //                               onChange={onChange}
// //                               placeholder={field.label}
// //                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
// //                             />
// //                           )}
// //                         </div>
// //                       );
// //                     })}
// //                   </div>
// //                 )}

// //                 {error && (
// //                   <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
// //                     <X className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
// //                     <p className="text-red-600 text-xs font-medium leading-relaxed">{error}</p>
// //                   </div>
// //                 )}

// //                 <div className="pt-2 relative">
// //                   <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />

// //                   {loading && (
// //                     <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-lg">
// //                       <svg className="w-6 h-6 animate-spin text-amber-500 mb-1" fill="none" viewBox="0 0 24 24">
// //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                       </svg>
// //                       <p className="text-amber-700 font-bold text-xs">Sending OTP...</p>
// //                     </div>
// //                   )}
// //                   <button type="submit" disabled={loading} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-70 disabled:cursor-not-allowed text-white font-bold rounded-lg py-3 text-sm transition-all shadow-sm flex items-center justify-center mt-2">
// //                     {loading ? (
// //                       <>
// //                         <svg className="w-4 h-4 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
// //                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                         </svg>
// //                         Sending OTP...
// //                       </>
// //                     ) : 'Create Your Account'}
// //                   </button>
// //                 </div>
// //               </form>

// //               <div className="mt-5 text-center text-sm text-slate-600 font-medium">
// //                 Already have an account? <Link to={`/login${new URLSearchParams(window.location.search).get('plan') ? '?plan=' + encodeURIComponent(new URLSearchParams(window.location.search).get('plan')) : ''}`} className="text-amber-500 font-bold hover:underline">Sign In</Link>
// //               </div>
// //             </>
// //           )}

// //           {step === 2 && (
// //             <div className="max-w-sm mx-auto">
// //               <div className="mb-6 text-center">
// //                 <h1 className="text-2xl font-bold text-slate-900 mb-1">Verify {otpMode === 'email' ? 'email' : 'phone'}</h1>
// //                 <p className="text-slate-500 text-sm">Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint || form.email : '+91 ' + form.phone}</span></p>
// //                 {otpMode === 'email' && (
// //                   <p className="text-[11px] text-slate-500 font-medium mt-2 leading-relaxed">
// //                     Email delivery can take up to 60 seconds.<br/>
// //                     <span className="text-rose-500">Please check your Spam or Promotions folder if you don't see it.</span>
// //                   </p>
// //                 )}
// //               </div>
// //               <div className="space-y-5">
// //                 <div className="relative">
// //                   <input
// //                     type="text"
// //                     inputMode="numeric"
// //                     name="one-time-code"
// //                     autoComplete="one-time-code"
// //                     maxLength={6}
// //                     value={otp.join('')}
// //                     onChange={handleOtpInput}
// //                     onInput={handleOtpInput}
// //                     disabled={loading}
// //                     className="absolute inset-0 w-full h-full text-transparent caret-transparent bg-transparent z-10"
// //                     autoFocus
// //                   />
// //                   <div className="flex gap-2 justify-between pointer-events-none">
// //                     {otp.map((digit, i) => {
// //                       const currentLength = otp.join('').replace(/\s/g, '').length;
// //                       const isFocused = currentLength === i || (currentLength === 6 && i === 5);
// //                       return (
// //                         <div key={i} className={`w-11 h-13 py-3 flex items-center justify-center text-xl font-bold bg-white border rounded-xl text-slate-900 transition-all ${digit ? 'border-amber-400/60 bg-amber-50' : 'border-slate-200'} ${isFocused ? 'ring-2 ring-amber-400/60 border-amber-400/60' : ''}`}>
// //                           {digit}
// //                         </div>
// //                       );
// //                     })}
// //                   </div>
// //                 </div>
// //                 {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
// //                 <button
// //                   type="button"
// //                   onClick={() => handleVerifyOTP()}
// //                   disabled={loading || otp.join('').length !== 6}
// //                   className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg py-3 text-sm shadow-sm flex items-center justify-center gap-2"
// //                 >
// //                   {loading ? (
// //                     <>
// //                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
// //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                       </svg>
// //                       Verifying...
// //                     </>
// //                   ) : 'Verify Code ✓'}
// //                 </button>
// //                 <div className="flex items-center justify-between">
// //                   <button type="button" onClick={() => setStep(1)} className="text-slate-500 text-sm hover:underline">← Change details</button>
// //                   {resendTimer > 0 ? <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span> : <button type="button" onClick={handleResend} className="text-amber-600 text-sm font-bold">Resend OTP</button>}
// //                 </div>

// //                 <div className="mt-4 pt-4 border-t border-slate-100 text-center">
// //                   <p className="text-xs text-slate-500 mb-2">Didn't receive the {otpMode === 'email' ? 'email' : 'SMS'}?</p>
// //                   <button
// //                     type="button"
// //                     onClick={handleSwitchOtpMode}
// //                     className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
// //                   >
// //                     {otpMode === 'email' ? (
// //                       <>Send OTP via SMS instead</>
// //                     ) : (
// //                       <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
// //                     )}
// //                   </button>
// //                 </div>
// //               </div>
// //             </div>
// //           )}

// //           {step === 3 && (
// //             <div className="max-w-sm mx-auto text-center space-y-6">
// //               <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Set your PIN' : 'Confirm PIN'}</h1>

// //               <div className="relative mt-2 mb-4">
// //                 <input
// //                   type={showPin ? "text" : "password"}
// //                   inputMode="numeric"
// //                   pattern="[0-9]*"
// //                   value={pinMode === 'set' ? pin : confirmPin}
// //                   onChange={(e) => {
// //                     const val = e.target.value.replace(/\D/g, '').slice(0, 4);
// //                     if (pinMode === 'set') {
// //                       setPin(val);
// //                       setError('');
// //                       if (val.length === 4) setPinMode('confirm');
// //                     } else {
// //                       setConfirmPin(val);
// //                       setError('');
// //                       if (val.length === 4) handleCompleteSignup(val);
// //                     }
// //                   }}
// //                   placeholder="Enter 4-digit PIN"
// //                   className="w-full h-14 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold tracking-[0.2em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all pr-12"
// //                   disabled={loading}
// //                   autoFocus
// //                 />
// //                 <button
// //                   type="button"
// //                   onClick={() => setShowPin(!showPin)}
// //                   className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-500 transition-colors"
// //                 >
// //                   <EyeIcon open={showPin} />
// //                 </button>
// //               </div>

// //               {error && <p className="text-red-500 text-xs font-bold">{error}</p>}

// //               {pinMode === 'confirm' && (
// //                 <button
// //                   type="button"
// //                   onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }}
// //                   className="text-slate-400 text-sm hover:underline"
// //                 >
// //                   ← Re-enter PIN
// //                 </button>
// //               )}
// //             </div>
// //           )}

// //           {step === 4 && (
// //             <div className="max-w-sm mx-auto text-center space-y-6">
// //               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
// //                 <CheckCircle2 size={40} className="text-amber-500" />
// //               </div>
// //               <h1 className="text-2xl font-bold text-slate-900">Registration Successful!</h1>
// //               <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 text-sm font-medium">
// //                 <p>Your registration is pending approval. Our team will contact you. Please wait.</p>
// //                 <p className="mt-3 text-xs opacity-80">మీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.</p>
// //               </div>
// //               <Link to="/login" className="inline-block mt-4 text-amber-600 font-bold hover:underline">
// //                 Return to Login
// //               </Link>
// //             </div>
// //           )}
// //         </div>

// //         {/* Footer Links */}
// //         <div className="flex flex-col items-center mt-8 gap-3 mb-4">
// //           <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
// //             <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
// //             <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
// //             <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
// //           </div>
// //         </div>
// //       </div>

// //       {/* Biometric Modal */}
// //       {showBioModal && (
// //         <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
// //           <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
// //             <div className="p-8 text-center space-y-6">
// //               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
// //                 <Fingerprint size={40} className="text-amber-500" />
// //               </div>
// //               <h2 className="text-2xl font-bold text-slate-900 font-sora">Fast Login</h2>
// //               <p className="text-slate-500 text-sm leading-relaxed">Would you like to enable Biometric login for faster access?</p>
// //               <div className="space-y-3">
// //                 <button onClick={handleSetupBio} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg">Yes, enable now</button>
// //                 <button onClick={() => handleSkipBio(false)} className="w-full py-3.5 text-slate-500 font-bold">Maybe later</button>
// //                 <button onClick={() => handleSkipBio(true)} className="w-full py-2 text-slate-400 text-xs font-semibold">Don't ask again</button>
// //               </div>
// //             </div>
// //           </div>
// //         </div>
// //       )}

// //       <link rel="preconnect" href="https://fonts.googleapis.com" />
// //       <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
// //     </div>
// //   );
// // }



































// /**
//  * Signup.jsx
//  *
//  * New user registration — 3 steps:
//  *   Step 1: Name + Phone
//  *   Step 2: OTP verification (OTP sent to phone)
//  *   Step 3: Set 4-digit PIN
//  */

// import { useState, useEffect, useRef } from 'react';
// import { useNavigate, Link } from 'react-router-dom';
// import { sendOTP, verifyOTP, createPINAccount, createUserInFirestore, validatePhoneExists, sendEmailOTPApi, verifyEmailOTPApi } from '../../services/authService';
// import { Shield, Clock, CheckCircle2, X, Fingerprint, Mail } from 'lucide-react';
// import useAuth from '../../hooks/useAuth';
// import { doc, getDoc } from 'firebase/firestore';
// import { db } from '../../services/firebase';

// import BiometricService from '../../services/BiometricService';
// import { Preferences } from '@capacitor/preferences';
// import SEOHead from '../../components/common/SEOHead';

// const EyeIcon = ({ open }) => open ? (
//   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
//     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
//   </svg>
// ) : (
//   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
//   </svg>
// );

// const INDIAN_STATES = [
//   "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
//   "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
//   "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
//   "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
//   "Uttar Pradesh", "Uttarakhand", "West Bengal"
// ];

// const StateSearchableDropdown = ({ value, onChange, placeholder }) => {
//   const [isOpen, setIsOpen] = useState(false);
//   const [search, setSearch] = useState('');
//   const wrapperRef = useRef(null);

//   useEffect(() => {
//     const handleClickOutside = (e) => {
//       if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
//         setIsOpen(false);
//       }
//     };
//     document.addEventListener('mousedown', handleClickOutside);
//     return () => document.removeEventListener('mousedown', handleClickOutside);
//   }, []);

//   const filtered = INDIAN_STATES.filter(s => s.toLowerCase().includes(search.toLowerCase()));

//   return (
//     <div className="relative" ref={wrapperRef}>
//       <div
//         className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 cursor-text flex items-center justify-between min-h-[42px] text-sm focus-within:ring-2 focus-within:ring-amber-400/50 focus-within:border-amber-400 transition-all"
//         onClick={() => setIsOpen(true)}
//       >
//         <input
//           type="text"
//           className="w-full outline-none bg-transparent"
//           placeholder={value || placeholder || "Select State"}
//           value={isOpen ? search : (value || '')}
//           onChange={(e) => {
//             setSearch(e.target.value);
//             if (!isOpen) setIsOpen(true);
//             onChange(e.target.value);
//           }}
//           onFocus={() => { setIsOpen(true); setSearch(''); }}
//         />
//         <svg className="w-4 h-4 text-slate-400 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
//         </svg>
//       </div>
//       {isOpen && (
//         <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
//           {filtered.length > 0 ? (
//             filtered.map(state => (
//               <div
//                 key={state}
//                 className="px-3.5 py-2 hover:bg-amber-50 cursor-pointer text-sm text-slate-700"
//                 onClick={() => {
//                   onChange(state);
//                   setSearch('');
//                   setIsOpen(false);
//                 }}
//               >
//                 {state}
//               </div>
//             ))
//           ) : (
//             <div className="px-3.5 py-2 text-sm text-slate-400">No states found</div>
//           )}
//         </div>
//       )}
//     </div>
//   );
// };

// export default function Signup() {
//   const navigate = useNavigate();

//   const [step, setStep] = useState(1);
//   const [form, setForm] = useState({ phone: '', email: '', referralCode: new URLSearchParams(window.location.search).get('ref') || '' });
//   const [appDetails, setAppDetails] = useState({});
//   const [dynamicFields, setDynamicFields] = useState([]);
//   const [otp, setOtp] = useState(['', '', '', '', '', '']);
//   const [pin, setPin] = useState('');
//   const [confirmPin, setConfirmPin] = useState('');
//   const [pinMode, setPinMode] = useState('set');
//   const [showPin, setShowPin] = useState(false);
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const [resendTimer, setResendTimer] = useState(0);

//   const [showBioModal, setShowBioModal] = useState(false);
//   const [tempUser, setTempUser] = useState(null);
//   const [bioAvailable, setBioAvailable] = useState(false);
//   const [otpMode, setOtpMode] = useState('phone');
//   const [emailHint, setEmailHint] = useState('');

//   const otpInputRef = useRef(null);
//   const timerRef = useRef(null);
//   const verifyingRef = useRef(false);

//   useEffect(() => {
//     BiometricService.isAvailable().then(setBioAvailable);

//     const fetchFields = async () => {
//       try {
//         const formDoc = await getDoc(doc(db, 'settings', 'service_request_form'));
//         if (formDoc.exists()) {
//           const fields = formDoc.data().applicant_fields || [];
//           setDynamicFields(fields.filter(f => f.enabled));
//         }
//       } catch (err) {
//         console.error("Failed to fetch applicant fields", err);
//       }
//     };
//     fetchFields();

//     return () => clearInterval(timerRef.current);
//   }, []);

//   useEffect(() => {
//     if (step === 2 && otpMode === 'phone' && 'OTPCredential' in window) {
//       const ac = new AbortController();
//       navigator.credentials.get({
//         otp: { transport: ['sms'] },
//         signal: ac.signal
//       }).then(otpCode => {
//         if (otpCode && otpCode.code) {
//           const code = String(otpCode.code).replace(/\D/g, '').slice(0, 6);
//           const digits = code.split('');
//           while (digits.length < 6) digits.push('');
//           setOtp(digits);
//           if (code.length === 6) {
//             setTimeout(() => handleVerifyOTP(code), 100);
//           }
//         }
//       }).catch(err => {
//         if (err?.name !== 'AbortError') console.log('WebOTP error:', err);
//       });
//       return () => ac.abort();
//     }
//   }, [step, otpMode]);

//   const { isAuthenticated, user: authUser, logout } = useAuth();

//   const startResendTimer = () => {
//     setResendTimer(60);
//     clearInterval(timerRef.current);
//     timerRef.current = setInterval(() => {
//       setResendTimer(t => {
//         if (t <= 1) { clearInterval(timerRef.current); return 0; }
//         return t - 1;
//       });
//     }, 1000);
//   };

//   const handleOtpInput = (e) => {
//     const val = e.target.value.replace(/\D/g, '').slice(0, 6);
//     const arr = val.split('');
//     while (arr.length < 6) arr.push('');
//     setOtp(arr);
//     setError('');
//     if (val.length === 6) {
//       clearTimeout(window.otpVerifyTimeout);
//       window.otpVerifyTimeout = setTimeout(() => handleVerifyOTP(val), 100);
//     }
//   };

//   const handleSendOTP = async (e) => {
//     e.preventDefault();
//     setError('');
//     if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Please enter a valid email address.');
//     if (!/^[6-9]\d{9}$/.test(form.phone)) return setError('Enter a valid 10-digit Indian mobile number.');

//     for (const field of dynamicFields) {
//       if (field.required && !appDetails[field.id]) {
//         return setError(`Please fill the required field: ${field.label}`);
//       }
//     }

//     setLoading(true);
//     try {
//       try {
//         await validatePhoneExists(form.phone);
//         setLoading(false);
//         return setError('An account with this phone number already exists. Please log in.');
//       } catch (err) {
//         if (!err.message.includes('No account found')) {
//           setLoading(false);
//           return setError(err.message);
//         }
//       }

//       if (otpMode === 'email') {
//         const res = await sendEmailOTPApi(form.email, true);
//         setEmailHint(res.maskedEmail);
//       } else {
//         await sendOTP(form.phone);
//       }
//       setStep(2);
//       startResendTimer();
//       setTimeout(() => otpInputRef.current?.focus(), 100);
//     } catch (err) {
//       setError(err.message || 'Failed to send OTP. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleVerifyOTP = async (otpStr) => {
//     if (verifyingRef.current) return;
//     const code = otpStr || otp.join('');
//     if (code.length !== 6) return setError('Please enter all 6 digits.');
//     verifyingRef.current = true;
//     setError('');
//     setLoading(true);
//     try {
//       if (otpMode === 'email') {
//         await verifyEmailOTPApi(form.email, code);
//       } else {
//         await verifyOTP(code);
//       }
//       setStep(3);
//     } catch (err) {
//       const msg = err.code === 'auth/invalid-verification-code'
//         ? 'Incorrect OTP. Please try again.'
//         : err.message || 'Verification failed.';
//       setError(msg);
//       setOtp(['', '', '', '', '', '']);
//       otpInputRef.current?.focus();
//     } finally {
//       verifyingRef.current = false;
//       setLoading(false);
//     }
//   };

//   const handleResend = async () => {
//     setError('');
//     setOtp(['', '', '', '', '', '']);
//     setLoading(true);
//     try {
//       if (otpMode === 'email') {
//         const res = await sendEmailOTPApi(form.email, true);
//         setEmailHint(res.maskedEmail);
//       } else {
//         await sendOTP(form.phone);
//       }
//       startResendTimer();
//       otpInputRef.current?.focus();
//     } catch (err) {
//       setError('Failed to resend OTP. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSwitchOtpMode = async () => {
//     const newMode = otpMode === 'email' ? 'phone' : 'email';
//     setOtpMode(newMode);
//     setOtp(['', '', '', '', '', '']);
//     setError('');

//     setLoading(true);
//     try {
//       if (newMode === 'email') {
//         const res = await sendEmailOTPApi(form.email, true);
//         setEmailHint(res.maskedEmail);
//       } else {
//         await sendOTP(form.phone, true);
//       }
//       startResendTimer();
//       setTimeout(() => otpInputRef.current?.focus(), 100);
//     } catch (err) {
//       setError(err.message || 'Failed to switch OTP method. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleCompleteSignup = async (confirmedPin) => {
//     if (confirmedPin !== pin) {
//       setError('PINs do not match. Please try again.');
//       setConfirmPin(''); setPin(''); setPinMode('set');
//       return;
//     }

//     setLoading(true);
//     try {
//       const { uid, pinHash } = await createPINAccount(form.phone, pin);
//       const nameField = dynamicFields.find(f => f.label.toLowerCase().includes('name') || f.id.toLowerCase().includes('name'));
//       const applicantName = nameField ? appDetails[nameField.id] : (Object.values(appDetails)[0] || 'Applicant');

//       const userData = await createUserInFirestore(uid, {
//         name: applicantName.trim(),
//         email: form.email.trim().toLowerCase(),
//         phone: form.phone,
//         pinHash,
//         applicationDetails: appDetails,
//         referredBy: form.referralCode ? form.referralCode.toUpperCase() : null,
//         referralCode: null,
//         hasTriggeredReferralReward: false,
//         totalPointsBalance: 0
//       });

//       if (bioAvailable) {
//         setTempUser({ ...userData, pin });
//         setStep(4);
//       } else {
//         setStep(4);
//       }

//       try {
//         const { auth } = await import('../../services/firebase');
//         await auth.signOut();
//         sessionStorage.removeItem('sv_user');
//         sessionStorage.removeItem('sv_last_unlocked');
//       } catch (e) {
//         console.warn('Silent signout failed', e);
//       }
//     } catch (err) {
//       setError(err.message || 'Account creation failed. Please try again.');
//       setConfirmPin(''); setPin(''); setPinMode('set');
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSetupBio = async () => {
//     setLoading(true);
//     try {
//       const success = await BiometricService.saveCredentials(tempUser.phone, tempUser.pin);
//       if (success) {
//         const plan = new URLSearchParams(window.location.search).get('plan');
//         const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
//         window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
//       } else {
//         alert('Failed to set up biometric login.');
//       }
//     } catch (err) {
//       console.error(err);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSkipBio = async (dontAskAgain = false) => {
//     if (dontAskAgain) {
//       await Preferences.set({ key: 'skip_bio_prompt', value: 'true' });
//     }
//     const plan = new URLSearchParams(window.location.search).get('plan');
//     const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
//     window.location.href = tempUser?.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
//   };

//   const StepIndicator = () => (
//     <div className="flex items-center gap-2 mb-7">
//       {[1, 2, 3].map((s) => (
//         <div key={s} className="flex items-center gap-2 flex-1">
//           <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 flex-shrink-0 ${
//             s < step ? 'bg-emerald-400 text-white' :
//             s === step ? 'bg-amber-400 text-slate-900' :
//             'bg-slate-100 text-slate-400'
//           }`}>
//             {s < step ? (
//               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
//               </svg>
//             ) : s}
//           </div>
//           {s < 3 && (
//             <div className={`flex-1 h-0.5 transition-all duration-500 ${s < step ? 'bg-emerald-400' : 'bg-slate-200'}`} />
//           )}
//         </div>
//       ))}
//     </div>
//   );

//   return (
//     <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto" style={{ fontFamily: "'DM Sans', sans-serif" }}>
//       <SEOHead title="Create Account | The Survey Vault" description="Register for a SurveyVault account." noindex />

//       <div className="flex w-full lg:w-[600px] bg-slate-900 text-white p-8 lg:p-10 flex-col justify-between shrink-0 relative overflow-hidden">
//         <div className="absolute inset-0 overflow-hidden pointer-events-none">
//           <div className="absolute -top-24 -left-24 w-64 h-64 bg-amber-500/15 rounded-full blur-3xl" />
//           <div className="absolute bottom-10 -right-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl" />
//         </div>
//         <div className="relative z-10">
//           <div className="flex items-center gap-3 mb-8 lg:mb-12">
//             <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl" />
//             <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
//               Survey<span className="text-amber-400">Vault</span>
//             </span>
//           </div>
//           <h2 className="text-2xl lg:text-3xl font-bold font-sora mb-3 leading-tight">Welcome To<br/><span className="text-amber-400">SurveyVault</span></h2>
//           <p className="text-slate-400 text-sm leading-relaxed">Become a SurveyVault Partner. Register your account and manage your land surveys with ease.</p>

//           <div className="hidden sm:block mt-8 lg:mt-10 space-y-4 lg:space-y-5">
//             <div className="flex items-center gap-3">
//               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Shield className="w-4 h-4 text-amber-400" /></div>
//               <span className="text-slate-300 text-sm">Secure & Reliable Platform</span>
//             </div>
//             <div className="flex items-center gap-3">
//               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-amber-400" /></div>
//               <span className="text-slate-300 text-sm">Real-time Survey Tracking</span>
//             </div>
//             <div className="flex items-center gap-3">
//               <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4 text-amber-400" /></div>
//               <span className="text-slate-300 text-sm">Professional Deliverables</span>
//             </div>
//           </div>
//         </div>
//         <div className="hidden lg:block relative z-10 text-[10px] text-slate-500 mt-8">
//           <p>© {new Date().getFullYear()} M&N. All rights reserved.</p>
//         </div>
//       </div>

//       <div className="flex-1 flex flex-col items-center justify-start px-4 py-8 lg:py-10 lg:px-12 overflow-y-auto" style={{ paddingTop: 'max(env(safe-area-inset-top), 2rem)' }}>

//         <div className="w-full max-w-xl">
//           <StepIndicator />

//           {step === 1 && (
//             <>
//               <div className="mb-6">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Create Account</h1>
//                 <p className="text-slate-500 text-sm">Fill in your details to get started</p>
//               </div>

//               <form onSubmit={handleSendOTP} className="space-y-5">
//                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
//                   <div>
//                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address *</label>
//                     <input type="email" value={form.email} onChange={(e) => { setError(''); setForm({ ...form, email: e.target.value.toLowerCase().trim() }); }} placeholder="Enter email address" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" autoComplete="email" />
//                   </div>
//                   <div>
//                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mobile Number *</label>
//                     <div className="flex">
//                       <span className="flex items-center px-3 bg-slate-50 border border-r-0 border-slate-200 rounded-l-lg text-slate-500 text-sm font-medium">+91</span>
//                       <input type="tel" value={form.phone} onChange={(e) => { setError(''); setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }); }} placeholder="10-digit number" className="flex-1 bg-white border border-slate-200 rounded-r-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" inputMode="numeric" autoComplete="tel" />
//                     </div>
//                   </div>
//                   <div className="sm:col-span-2">
//                     <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Referral Code (Optional)</label>
//                     <input type="text" value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value.trim().toUpperCase() })} placeholder="Have a referral code? Enter it here" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm font-bold tracking-widest text-amber-700" />
//                   </div>
//                 </div>

//                 {dynamicFields.length > 0 && (
//                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
//                     {dynamicFields.map(field => {
//                       const val = appDetails[field.id] || '';
//                       const onChange = (e) => {
//                         let textVal = e.target.value;
//                         if (field.type !== 'email' && field.type !== 'date') {
//                           textVal = textVal.toUpperCase();
//                         }
//                         setAppDetails(p => ({ ...p, [field.id]: textVal }));
//                       };
//                       const isFullWidth = field.type === 'textarea';

//                       return (
//                         <div key={field.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
//                           <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
//                             {field.label} {field.required && <span className="text-red-500">*</span>}
//                           </label>
//                           {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
//                             <select
//                               value={val}
//                               onChange={onChange}
//                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
//                             >
//                               <option value="" disabled hidden>Select...</option>
//                               {(field.options?.length > 0 ? field.options : (
//                                 field.id === 'gender' ? ['Male', 'Female', 'Others'] :
//                                 ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of']
//                               )).map(opt => (
//                                 <option key={opt} value={opt}>{opt}</option>
//                               ))}
//                             </select>
//                           ) : field.type === 'textarea' ? (
//                             <textarea
//                               value={val}
//                               onChange={onChange}
//                               rows={2}
//                               placeholder={field.label}
//                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm resize-none"
//                             />
//                           ) : (field.id?.toLowerCase().includes('state') || field.label?.toLowerCase().includes('state')) ? (
//                             <StateSearchableDropdown
//                               value={val}
//                               onChange={(v) => setAppDetails(p => ({ ...p, [field.id]: v }))}
//                               placeholder={field.label}
//                             />
//                           ) : field.type === 'date' ? (
//                             <div className="relative flex items-center">
//                               <input
//                                 type="text"
//                                 value={val}
//                                 onChange={(e) => {
//                                   let newVal = e.target.value.replace(/\D/g, '');
//                                   if (newVal.length > 2) newVal = newVal.slice(0, 2) + '-' + newVal.slice(2);
//                                   if (newVal.length > 5) newVal = newVal.slice(0, 5) + '-' + newVal.slice(5, 9);
//                                   setAppDetails(p => ({ ...p, [field.id]: newVal }));
//                                 }}
//                                 placeholder="DD-MM-YYYY"
//                                 maxLength={10}
//                                 className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm pr-12"
//                               />
//                               <div
//                                 className="absolute right-0 top-0 bottom-0 w-12 flex items-center justify-center cursor-pointer"
//                                 onClick={(e) => {
//                                   const dateInput = e.currentTarget.querySelector('input[type="date"]');
//                                   if (dateInput && dateInput.showPicker) {
//                                     try {
//                                       dateInput.showPicker();
//                                     } catch {
//                                       // Ignore browsers that do not support showPicker().
//                                     }
//                                   }
//                                 }}
//                               >
//                                 <input
//                                   type="date"
//                                   value={(() => {
//                                     if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
//                                       const [d, m, y] = val.split('-');
//                                       return `${y}-${m}-${d}`;
//                                     }
//                                     return '';
//                                   })()}
//                                   onChange={(e) => {
//                                     const newVal = e.target.value;
//                                     if (newVal && newVal.includes('-')) {
//                                       const [y, m, d] = newVal.split('-');
//                                       if (y && m && d) {
//                                         setAppDetails(p => ({ ...p, [field.id]: `${d}-${m}-${y}` }));
//                                       } else {
//                                         setAppDetails(p => ({ ...p, [field.id]: newVal }));
//                                       }
//                                     } else {
//                                       setAppDetails(p => ({ ...p, [field.id]: '' }));
//                                     }
//                                   }}
//                                   className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
//                                 />
//                                 <svg className="w-5 h-5 text-slate-400 pointer-events-none z-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
//                                 </svg>
//                               </div>
//                             </div>
//                           ) : (
//                             <input
//                               type={field.type || 'text'}
//                               value={val}
//                               onChange={onChange}
//                               placeholder={field.label}
//                               className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
//                             />
//                           )}
//                         </div>
//                       );
//                     })}
//                   </div>
//                 )}

//                 {error && (
//                   <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
//                     <X className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
//                     <p className="text-red-600 text-xs font-medium leading-relaxed">{error}</p>
//                   </div>
//                 )}

//                 <div className="pt-2 relative">
//                   <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />

//                   {loading && (
//                     <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-lg">
//                       <svg className="w-6 h-6 animate-spin text-amber-500 mb-1" fill="none" viewBox="0 0 24 24">
//                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                       </svg>
//                       <p className="text-amber-700 font-bold text-xs">Sending OTP...</p>
//                     </div>
//                   )}
//                   <button type="submit" disabled={loading} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-70 disabled:cursor-not-allowed text-white font-bold rounded-lg py-3 text-sm transition-all shadow-sm flex items-center justify-center mt-2">
//                     {loading ? (
//                       <>
//                         <svg className="w-4 h-4 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
//                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                         </svg>
//                         Sending OTP...
//                       </>
//                     ) : 'Create Your Account'}
//                   </button>
//                 </div>
//               </form>

//               <div className="mt-5 text-center text-sm text-slate-600 font-medium">
//                 Already have an account? <Link to={`/login${new URLSearchParams(window.location.search).get('plan') ? '?plan=' + encodeURIComponent(new URLSearchParams(window.location.search).get('plan')) : ''}`} className="text-amber-500 font-bold hover:underline">Sign In</Link>
//               </div>
//             </>
//           )}

//           {step === 2 && (
//             <div className="max-w-sm mx-auto">
//               <div className="mb-6 text-center">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1">Verify {otpMode === 'email' ? 'email' : 'phone'}</h1>
//                 <p className="text-slate-500 text-sm">Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint || form.email : '+91 ' + form.phone}</span></p>
//                 {otpMode === 'email' && (
//                   <p className="text-[11px] text-slate-500 font-medium mt-2 leading-relaxed">
//                     Email delivery can take up to 60 seconds.<br/>
//                     <span className="text-rose-500">Please check your Spam or Promotions folder if you don't see it.</span>
//                   </p>
//                 )}
//               </div>
//               <div className="space-y-5">
//                 <input
//                   ref={otpInputRef}
//                   type="text"
//                   inputMode="numeric"
//                   name="one-time-code"
//                   autoComplete="one-time-code"
//                   maxLength={6}
//                   value={otp.join('')}
//                   onChange={handleOtpInput}
//                   onInput={handleOtpInput}
//                   disabled={loading}
//                   autoFocus
//                   placeholder="6-digit code"
//                   className="w-full text-center text-3xl tracking-[0.5em] font-bold py-4 border-2 border-slate-200 rounded-2xl bg-white text-slate-900 focus:outline-none focus:border-amber-400"
//                 />
//                 {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
//                 <button
//                   type="button"
//                   onClick={() => handleVerifyOTP()}
//                   disabled={loading || otp.join('').length !== 6}
//                   className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg py-3 text-sm shadow-sm flex items-center justify-center gap-2"
//                 >
//                   {loading ? (
//                     <>
//                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
//                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                       </svg>
//                       Verifying...
//                     </>
//                   ) : 'Verify Code ✓'}
//                 </button>
//                 <div className="flex items-center justify-between">
//                   <button type="button" onClick={() => setStep(1)} className="text-slate-500 text-sm hover:underline">← Change details</button>
//                   {resendTimer > 0 ? <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span> : <button type="button" onClick={handleResend} className="text-amber-600 text-sm font-bold">Resend OTP</button>}
//                 </div>

//                 <div className="mt-4 pt-4 border-t border-slate-100 text-center">
//                   <p className="text-xs text-slate-500 mb-2">Didn't receive the {otpMode === 'email' ? 'email' : 'SMS'}?</p>
//                   <button
//                     type="button"
//                     onClick={handleSwitchOtpMode}
//                     className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
//                   >
//                     {otpMode === 'email' ? (
//                       <>Send OTP via SMS instead</>
//                     ) : (
//                       <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
//                     )}
//                   </button>
//                 </div>
//               </div>
//             </div>
//           )}

//           {step === 3 && (
//             <div className="max-w-sm mx-auto text-center space-y-6">
//               <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Set your PIN' : 'Confirm PIN'}</h1>

//               <div className="relative mt-2 mb-4">
//                 <input
//                   type={showPin ? "text" : "password"}
//                   inputMode="numeric"
//                   pattern="[0-9]*"
//                   value={pinMode === 'set' ? pin : confirmPin}
//                   onChange={(e) => {
//                     const val = e.target.value.replace(/\D/g, '').slice(0, 4);
//                     if (pinMode === 'set') {
//                       setPin(val);
//                       setError('');
//                       if (val.length === 4) setPinMode('confirm');
//                     } else {
//                       setConfirmPin(val);
//                       setError('');
//                       if (val.length === 4) handleCompleteSignup(val);
//                     }
//                   }}
//                   placeholder="Enter 4-digit PIN"
//                   className="w-full h-14 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold tracking-[0.2em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all pr-12"
//                   disabled={loading}
//                   autoFocus
//                 />
//                 <button
//                   type="button"
//                   onClick={() => setShowPin(!showPin)}
//                   className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-500 transition-colors"
//                 >
//                   <EyeIcon open={showPin} />
//                 </button>
//               </div>

//               {error && <p className="text-red-500 text-xs font-bold">{error}</p>}

//               {pinMode === 'confirm' && (
//                 <button
//                   type="button"
//                   onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }}
//                   className="text-slate-400 text-sm hover:underline"
//                 >
//                   ← Re-enter PIN
//                 </button>
//               )}
//             </div>
//           )}

//           {step === 4 && (
//             <div className="max-w-sm mx-auto text-center space-y-6">
//               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
//                 <CheckCircle2 size={40} className="text-amber-500" />
//               </div>
//               <h1 className="text-2xl font-bold text-slate-900">Registration Successful!</h1>
//               <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 text-sm font-medium">
//                 <p>Your registration is pending approval. Our team will contact you. Please wait.</p>
//                 <p className="mt-3 text-xs opacity-80">మీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.</p>
//               </div>
//               <Link to="/login" className="inline-block mt-4 text-amber-600 font-bold hover:underline">
//                 Return to Login
//               </Link>
//             </div>
//           )}
//         </div>

//         <div className="flex flex-col items-center mt-8 gap-3 mb-4">
//           <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
//             <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
//             <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
//             <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
//           </div>
//         </div>
//       </div>

//       {showBioModal && (
//         <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
//           <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
//             <div className="p-8 text-center space-y-6">
//               <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
//                 <Fingerprint size={40} className="text-amber-500" />
//               </div>
//               <h2 className="text-2xl font-bold text-slate-900 font-sora">Fast Login</h2>
//               <p className="text-slate-500 text-sm leading-relaxed">Would you like to enable Biometric login for faster access?</p>
//               <div className="space-y-3">
//                 <button onClick={handleSetupBio} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg">Yes, enable now</button>
//                 <button onClick={() => handleSkipBio(false)} className="w-full py-3.5 text-slate-500 font-bold">Maybe later</button>
//                 <button onClick={() => handleSkipBio(true)} className="w-full py-2 text-slate-400 text-xs font-semibold">Don't ask again</button>
//               </div>
//             </div>
//           </div>
//         </div>
//       )}

//       <link rel="preconnect" href="https://fonts.googleapis.com" />
//       <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
//     </div>
//   );
// }



































/**
 * Signup.jsx
 *
 * New user registration — 3 steps:
 *   Step 1: Name + Phone
 *   Step 2: OTP verification (OTP sent to phone)
 *   Step 3: Set 4-digit PIN
 */

import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { sendOTP, verifyOTP, createPINAccount, createUserInFirestore, validatePhoneExists, sendEmailOTPApi, verifyEmailOTPApi } from '../../services/authService';
import { Shield, Clock, CheckCircle2, X, Fingerprint, Mail } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';

import BiometricService from '../../services/BiometricService';
import { Preferences } from '@capacitor/preferences';
import SEOHead from '../../components/common/SEOHead';

const EyeIcon = ({ open }) => open ? (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
) : (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
  </svg>
);

const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

const StateSearchableDropdown = ({ value, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = INDIAN_STATES.filter(s => s.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="relative" ref={wrapperRef}>
      <div
        className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 cursor-text flex items-center justify-between min-h-[42px] text-sm focus-within:ring-2 focus-within:ring-amber-400/50 focus-within:border-amber-400 transition-all"
        onClick={() => setIsOpen(true)}
      >
        <input
          type="text"
          className="w-full outline-none bg-transparent"
          placeholder={value || placeholder || "Select State"}
          value={isOpen ? search : (value || '')}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!isOpen) setIsOpen(true);
            onChange(e.target.value);
          }}
          onFocus={() => { setIsOpen(true); setSearch(''); }}
        />
        <svg className="w-4 h-4 text-slate-400 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {filtered.length > 0 ? (
            filtered.map(state => (
              <div
                key={state}
                className="px-3.5 py-2 hover:bg-amber-50 cursor-pointer text-sm text-slate-700"
                onClick={() => {
                  onChange(state);
                  setSearch('');
                  setIsOpen(false);
                }}
              >
                {state}
              </div>
            ))
          ) : (
            <div className="px-3.5 py-2 text-sm text-slate-400">No states found</div>
          )}
        </div>
      )}
    </div>
  );
};

export default function Signup() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ phone: '', email: '', referralCode: new URLSearchParams(window.location.search).get('ref') || '' });
  const [appDetails, setAppDetails] = useState({});
  const [dynamicFields, setDynamicFields] = useState([]);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMode, setPinMode] = useState('set');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  const [showBioModal, setShowBioModal] = useState(false);
  const [tempUser, setTempUser] = useState(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [otpMode, setOtpMode] = useState('phone');
  const [emailHint, setEmailHint] = useState('');

  const otpInputRef = useRef(null);
  const timerRef = useRef(null);
  const verifyingRef = useRef(false);

  useEffect(() => {
    BiometricService.isAvailable().then(setBioAvailable);

    const fetchFields = async () => {
      try {
        const formDoc = await getDoc(doc(db, 'settings', 'service_request_form'));
        if (formDoc.exists()) {
          const fields = formDoc.data().applicant_fields || [];
          setDynamicFields(fields.filter(f => f.enabled));
        }
      } catch (err) {
        console.error("Failed to fetch applicant fields", err);
      }
    };
    fetchFields();

    return () => clearInterval(timerRef.current);
  }, []);

  // WebOTP block REMOVED

  const { isAuthenticated, user: authUser, logout } = useAuth();

  const startResendTimer = () => {
    setResendTimer(60);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendTimer(t => {
        if (t <= 1) { clearInterval(timerRef.current); return 0; }
        return t - 1;
      });
    }, 1000);
  };

  const handleOtpInput = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    const arr = val.split('');
    while (arr.length < 6) arr.push('');
    setOtp(arr);
    setError('');
    if (val.length === 6) {
      clearTimeout(window.otpVerifyTimeout);
      window.otpVerifyTimeout = setTimeout(() => handleVerifyOTP(val), 100);
    }
  };

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Please enter a valid email address.');
    if (!/^[6-9]\d{9}$/.test(form.phone)) return setError('Enter a valid 10-digit Indian mobile number.');

    for (const field of dynamicFields) {
      if (field.required && !appDetails[field.id]) {
        return setError(`Please fill the required field: ${field.label}`);
      }
    }

    setLoading(true);
    try {
      try {
        await validatePhoneExists(form.phone);
        setLoading(false);
        return setError('An account with this phone number already exists. Please log in.');
      } catch (err) {
        if (!err.message.includes('No account found')) {
          setLoading(false);
          return setError(err.message);
        }
      }

      if (otpMode === 'email') {
        const res = await sendEmailOTPApi(form.email, true);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(form.phone);
      }
      setStep(2);
      startResendTimer();
      setTimeout(() => otpInputRef.current?.focus(), 100);
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (otpStr) => {
    if (verifyingRef.current) return;
    const code = otpStr || otp.join('');
    if (code.length !== 6) return setError('Please enter all 6 digits.');
    verifyingRef.current = true;
    setError('');
    setLoading(true);
    try {
      if (otpMode === 'email') {
        await verifyEmailOTPApi(form.email, code);
      } else {
        await verifyOTP(code);
      }
      setStep(3);
    } catch (err) {
      const msg = err.code === 'auth/invalid-verification-code'
        ? 'Incorrect OTP. Please try again.'
        : err.message || 'Verification failed.';
      setError(msg);
      setOtp(['', '', '', '', '', '']);
      otpInputRef.current?.focus();
    } finally {
      verifyingRef.current = false;
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setOtp(['', '', '', '', '', '']);
    setLoading(true);
    try {
      if (otpMode === 'email') {
        const res = await sendEmailOTPApi(form.email, true);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(form.phone);
      }
      startResendTimer();
      otpInputRef.current?.focus();
    } catch (err) {
      setError('Failed to resend OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchOtpMode = async () => {
    const newMode = otpMode === 'email' ? 'phone' : 'email';
    setOtpMode(newMode);
    setOtp(['', '', '', '', '', '']);
    setError('');

    setLoading(true);
    try {
      if (newMode === 'email') {
        const res = await sendEmailOTPApi(form.email, true);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(form.phone, true);
      }
      startResendTimer();
      setTimeout(() => otpInputRef.current?.focus(), 100);
    } catch (err) {
      setError(err.message || 'Failed to switch OTP method. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteSignup = async (confirmedPin) => {
    if (confirmedPin !== pin) {
      setError('PINs do not match. Please try again.');
      setConfirmPin(''); setPin(''); setPinMode('set');
      return;
    }

    setLoading(true);
    try {
      const { uid, pinHash } = await createPINAccount(form.phone, pin);
      const nameField = dynamicFields.find(f => f.label.toLowerCase().includes('name') || f.id.toLowerCase().includes('name'));
      const applicantName = nameField ? appDetails[nameField.id] : (Object.values(appDetails)[0] || 'Applicant');

      const userData = await createUserInFirestore(uid, {
        name: applicantName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone,
        pinHash,
        applicationDetails: appDetails,
        referredBy: form.referralCode ? form.referralCode.toUpperCase() : null,
        referralCode: null,
        hasTriggeredReferralReward: false,
        totalPointsBalance: 0
      });

      if (bioAvailable) {
        setTempUser({ ...userData, pin });
        setStep(4);
      } else {
        setStep(4);
      }

      try {
        const { auth } = await import('../../services/firebase');
        await auth.signOut();
        sessionStorage.removeItem('sv_user');
        sessionStorage.removeItem('sv_last_unlocked');
      } catch (e) {
        console.warn('Silent signout failed', e);
      }
    } catch (err) {
      setError(err.message || 'Account creation failed. Please try again.');
      setConfirmPin(''); setPin(''); setPinMode('set');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupBio = async () => {
    setLoading(true);
    try {
      const success = await BiometricService.saveCredentials(tempUser.phone, tempUser.pin);
      if (success) {
        const plan = new URLSearchParams(window.location.search).get('plan');
        const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
        window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
      } else {
        alert('Failed to set up biometric login.');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSkipBio = async (dontAskAgain = false) => {
    if (dontAskAgain) {
      await Preferences.set({ key: 'skip_bio_prompt', value: 'true' });
    }
    const plan = new URLSearchParams(window.location.search).get('plan');
    const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
    window.location.href = tempUser?.role === 'admin' ? '/admin/dashboard' : `/client/dashboard${suffix}`;
  };

  const StepIndicator = () => (
    <div className="flex items-center gap-2 mb-7">
      {[1, 2, 3].map((s) => (
        <div key={s} className="flex items-center gap-2 flex-1">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 flex-shrink-0 ${
            s < step ? 'bg-emerald-400 text-white' :
            s === step ? 'bg-amber-400 text-slate-900' :
            'bg-slate-100 text-slate-400'
          }`}>
            {s < step ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            ) : s}
          </div>
          {s < 3 && (
            <div className={`flex-1 h-0.5 transition-all duration-500 ${s < step ? 'bg-emerald-400' : 'bg-slate-200'}`} />
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <SEOHead title="Create Account | The Survey Vault" description="Register for a SurveyVault account." noindex />

      <div className="flex w-full lg:w-[600px] bg-slate-900 text-white p-8 lg:p-10 flex-col justify-between shrink-0 relative overflow-hidden">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-24 -left-24 w-64 h-64 bg-amber-500/15 rounded-full blur-3xl" />
          <div className="absolute bottom-10 -right-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-8 lg:mb-12">
            <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl" />
            <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
              Survey<span className="text-amber-400">Vault</span>
            </span>
          </div>
          <h2 className="text-2xl lg:text-3xl font-bold font-sora mb-3 leading-tight">Welcome To<br/><span className="text-amber-400">SurveyVault</span></h2>
          <p className="text-slate-400 text-sm leading-relaxed">Become a SurveyVault Partner. Register your account and manage your land surveys with ease.</p>

          <div className="hidden sm:block mt-8 lg:mt-10 space-y-4 lg:space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Shield className="w-4 h-4 text-amber-400" /></div>
              <span className="text-slate-300 text-sm">Secure & Reliable Platform</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-amber-400" /></div>
              <span className="text-slate-300 text-sm">Real-time Survey Tracking</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4 text-amber-400" /></div>
              <span className="text-slate-300 text-sm">Professional Deliverables</span>
            </div>
          </div>
        </div>
        <div className="hidden lg:block relative z-10 text-[10px] text-slate-500 mt-8">
          <p>© {new Date().getFullYear()} M&N. All rights reserved.</p>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-start px-4 py-8 lg:py-10 lg:px-12 overflow-y-auto" style={{ paddingTop: 'max(env(safe-area-inset-top), 2rem)' }}>

        <div className="w-full max-w-xl">
          <StepIndicator />

          {step === 1 && (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Create Account</h1>
                <p className="text-slate-500 text-sm">Fill in your details to get started</p>
              </div>

              <form onSubmit={handleSendOTP} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address *</label>
                    <input type="email" value={form.email} onChange={(e) => { setError(''); setForm({ ...form, email: e.target.value.toLowerCase().trim() }); }} placeholder="Enter email address" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" autoComplete="email" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mobile Number *</label>
                    <div className="flex">
                      <span className="flex items-center px-3 bg-slate-50 border border-r-0 border-slate-200 rounded-l-lg text-slate-500 text-sm font-medium">+91</span>
                      <input type="tel" value={form.phone} onChange={(e) => { setError(''); setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }); }} placeholder="10-digit number" className="flex-1 bg-white border border-slate-200 rounded-r-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm" inputMode="numeric" autoComplete="tel" />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Referral Code (Optional)</label>
                    <input type="text" value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value.trim().toUpperCase() })} placeholder="Have a referral code? Enter it here" className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm font-bold tracking-widest text-amber-700" />
                  </div>
                </div>

                {dynamicFields.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    {dynamicFields.map(field => {
                      const val = appDetails[field.id] || '';
                      const onChange = (e) => {
                        let textVal = e.target.value;
                        if (field.type !== 'email' && field.type !== 'date') {
                          textVal = textVal.toUpperCase();
                        }
                        setAppDetails(p => ({ ...p, [field.id]: textVal }));
                      };
                      const isFullWidth = field.type === 'textarea';

                      return (
                        <div key={field.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                            {field.label} {field.required && <span className="text-red-500">*</span>}
                          </label>
                          {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
                            <select
                              value={val}
                              onChange={onChange}
                              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
                            >
                              <option value="" disabled hidden>Select...</option>
                              {(field.options?.length > 0 ? field.options : (
                                field.id === 'gender' ? ['Male', 'Female', 'Others'] :
                                ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of']
                              )).map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : field.type === 'textarea' ? (
                            <textarea
                              value={val}
                              onChange={onChange}
                              rows={2}
                              placeholder={field.label}
                              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm resize-none"
                            />
                          ) : (field.id?.toLowerCase().includes('state') || field.label?.toLowerCase().includes('state')) ? (
                            <StateSearchableDropdown
                              value={val}
                              onChange={(v) => setAppDetails(p => ({ ...p, [field.id]: v }))}
                              placeholder={field.label}
                            />
                          ) : field.type === 'date' ? (
                            <div className="relative flex items-center">
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => {
                                  let newVal = e.target.value.replace(/\D/g, '');
                                  if (newVal.length > 2) newVal = newVal.slice(0, 2) + '-' + newVal.slice(2);
                                  if (newVal.length > 5) newVal = newVal.slice(0, 5) + '-' + newVal.slice(5, 9);
                                  setAppDetails(p => ({ ...p, [field.id]: newVal }));
                                }}
                                placeholder="DD-MM-YYYY"
                                maxLength={10}
                                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm pr-12"
                              />
                              <div
                                className="absolute right-0 top-0 bottom-0 w-12 flex items-center justify-center cursor-pointer"
                                onClick={(e) => {
                                  const dateInput = e.currentTarget.querySelector('input[type="date"]');
                                  if (dateInput && dateInput.showPicker) {
                                    try {
                                      dateInput.showPicker();
                                    } catch {
                                      // Ignore browsers that do not support showPicker().
                                    }
                                  }
                                }}
                              >
                                <input
                                  type="date"
                                  value={(() => {
                                    if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
                                      const [d, m, y] = val.split('-');
                                      return `${y}-${m}-${d}`;
                                    }
                                    return '';
                                  })()}
                                  onChange={(e) => {
                                    const newVal = e.target.value;
                                    if (newVal && newVal.includes('-')) {
                                      const [y, m, d] = newVal.split('-');
                                      if (y && m && d) {
                                        setAppDetails(p => ({ ...p, [field.id]: `${d}-${m}-${y}` }));
                                      } else {
                                        setAppDetails(p => ({ ...p, [field.id]: newVal }));
                                      }
                                    } else {
                                      setAppDetails(p => ({ ...p, [field.id]: '' }));
                                    }
                                  }}
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                />
                                <svg className="w-5 h-5 text-slate-400 pointer-events-none z-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                              </div>
                            </div>
                          ) : (
                            <input
                              type={field.type || 'text'}
                              value={val}
                              onChange={onChange}
                              placeholder={field.label}
                              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <X className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                    <p className="text-red-600 text-xs font-medium leading-relaxed">{error}</p>
                  </div>
                )}

                <div className="pt-2 relative">
                  <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />

                  {loading && (
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-lg">
                      <svg className="w-6 h-6 animate-spin text-amber-500 mb-1" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      <p className="text-amber-700 font-bold text-xs">Sending OTP...</p>
                    </div>
                  )}
                  <button type="submit" disabled={loading} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-70 disabled:cursor-not-allowed text-white font-bold rounded-lg py-3 text-sm transition-all shadow-sm flex items-center justify-center mt-2">
                    {loading ? (
                      <>
                        <svg className="w-4 h-4 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Sending OTP...
                      </>
                    ) : 'Create Your Account'}
                  </button>
                </div>
              </form>

              <div className="mt-5 text-center text-sm text-slate-600 font-medium">
                Already have an account? <Link to={`/login${new URLSearchParams(window.location.search).get('plan') ? '?plan=' + encodeURIComponent(new URLSearchParams(window.location.search).get('plan')) : ''}`} className="text-amber-500 font-bold hover:underline">Sign In</Link>
              </div>
            </>
          )}

          {step === 2 && (
            <div className="max-w-sm mx-auto">
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-bold text-slate-900 mb-1">Verify {otpMode === 'email' ? 'email' : 'phone'}</h1>
                <p className="text-slate-500 text-sm">Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint || form.email : '+91 ' + form.phone}</span></p>
                {otpMode === 'email' && (
                  <p className="text-[11px] text-slate-500 font-medium mt-2 leading-relaxed">
                    Email delivery can take up to 60 seconds.<br/>
                    <span className="text-rose-500">Please check your Spam or Promotions folder if you don't see it.</span>
                  </p>
                )}
              </div>
              <div className="space-y-5">
                {/* Single visible OTP input – Chrome autofill works */}
                <input
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  name="one-time-code"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp.join('')}
                  onChange={handleOtpInput}
                  onInput={handleOtpInput}
                  disabled={loading}
                  autoFocus
                  placeholder="6-digit code"
                  className="w-full text-center text-3xl tracking-[0.4em] font-black py-4 border-2 border-slate-200 rounded-2xl bg-white text-slate-900 focus:outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-400/20"
                />
                {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
                <button
                  type="button"
                  onClick={() => handleVerifyOTP()}
                  disabled={loading || otp.join('').length !== 6}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg py-3 text-sm shadow-sm flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Verifying...
                    </>
                  ) : 'Verify Code ✓'}
                </button>
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => setStep(1)} className="text-slate-500 text-sm hover:underline">← Change details</button>
                  {resendTimer > 0 ? <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span> : <button type="button" onClick={handleResend} className="text-amber-600 text-sm font-bold">Resend OTP</button>}
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 text-center">
                  <p className="text-xs text-slate-500 mb-2">Didn't receive the {otpMode === 'email' ? 'email' : 'SMS'}?</p>
                  <button
                    type="button"
                    onClick={handleSwitchOtpMode}
                    className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
                  >
                    {otpMode === 'email' ? (
                      <>Send OTP via SMS instead</>
                    ) : (
                      <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="max-w-sm mx-auto text-center space-y-6">
              <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Set your PIN' : 'Confirm PIN'}</h1>

              <div className="relative mt-2 mb-4">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={pinMode === 'set' ? pin : confirmPin}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                    if (pinMode === 'set') {
                      setPin(val);
                      setError('');
                      if (val.length === 4) setPinMode('confirm');
                    } else {
                      setConfirmPin(val);
                      setError('');
                      if (val.length === 4) handleCompleteSignup(val);
                    }
                  }}
                  placeholder="Enter 4-digit PIN"
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold tracking-[0.2em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all pr-12"
                  disabled={loading}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-500 transition-colors"
                >
                  <EyeIcon open={showPin} />
                </button>
              </div>

              {error && <p className="text-red-500 text-xs font-bold">{error}</p>}

              {pinMode === 'confirm' && (
                <button
                  type="button"
                  onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }}
                  className="text-slate-400 text-sm hover:underline"
                >
                  ← Re-enter PIN
                </button>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="max-w-sm mx-auto text-center space-y-6">
              <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
                <CheckCircle2 size={40} className="text-amber-500" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900">Registration Successful!</h1>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800 text-sm font-medium">
                <p>Your registration is pending approval. Our team will contact you. Please wait.</p>
                <p className="mt-3 text-xs opacity-80">మీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.</p>
              </div>
              <Link to="/login" className="inline-block mt-4 text-amber-600 font-bold hover:underline">
                Return to Login
              </Link>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center mt-8 gap-3 mb-4">
          <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
            <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
            <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
          </div>
        </div>
      </div>

      {showBioModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
            <div className="p-8 text-center space-y-6">
              <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
                <Fingerprint size={40} className="text-amber-500" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 font-sora">Fast Login</h2>
              <p className="text-slate-500 text-sm leading-relaxed">Would you like to enable Biometric login for faster access?</p>
              <div className="space-y-3">
                <button onClick={handleSetupBio} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg">Yes, enable now</button>
                <button onClick={() => handleSkipBio(false)} className="w-full py-3.5 text-slate-500 font-bold">Maybe later</button>
                <button onClick={() => handleSkipBio(true)} className="w-full py-2 text-slate-400 text-xs font-semibold">Don't ask again</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
    </div>
  );
}
