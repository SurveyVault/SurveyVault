// // /**
// //  * ForgotPassword.jsx
// //  *
// //  * Forgot PIN recovery — 3 steps:
// //  *   Step 1: Enter registered phone number
// //  *   Step 2: OTP verification (confirms phone ownership)
// //  *   Step 3: Set new 4-digit PIN + confirm → update Firebase Auth + Firestore
// //  */

// // import { useState, useRef, useEffect } from 'react';
// // import { useNavigate, Link, useLocation } from 'react-router-dom';
// // import {
// //   sendOTP,
// //   verifyOTP,
// //   validatePhoneExists,
// //   updatePinHashInFirestore,
// //   phoneToEmail,
// //   sendEmailOTPApi,
// //   verifyEmailOTPApi,
// //   hashPIN,
// //   createPINAccount,
// //   getVerifier,
// // } from '../../services/authService';
// // import { Mail } from 'lucide-react';
// // import { signInWithEmailAndPassword, updatePassword } from 'firebase/auth';
// // import { doc, getDoc } from 'firebase/firestore';
// // import { auth, db } from '../../services/firebase';
// // import PinInput from '../../components/common/PinInput';



// // // ─────────────────────────────────────────────────────────────────────────────
// // export default function ForgotPassword() {
// //   const navigate = useNavigate();
// //   const location = useLocation();
// //   const isSetup = location.state?.isSetup === true;
// //   const initialIdentifier = location.state?.identifier || '';

// //   const [step, setStep]     = useState(1); // 1: identifier, 2: otp, 3: new pin
// //   const [identifier, setIdentifier] = useState(initialIdentifier);
// //   const [phone, setPhone]   = useState('');
// //   const [otp, setOtp]       = useState(['', '', '', '', '', '']);
// //   const [pin, setPin]       = useState('');
// //   const [confirmPin, setConfirmPin] = useState('');
// //   const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
// //   const [error, setError]   = useState('');
// //   const [loading, setLoading] = useState(false);
// //   const [resendTimer, setResendTimer] = useState(0);
// //   const [verifiedUid, setVerifiedUid] = useState(null);
// //   const [otpMode, setOtpMode] = useState(initialIdentifier.includes('@') ? 'email' : 'phone'); // 'phone' | 'email'
// //   const [emailHint, setEmailHint] = useState('');

// //   const otpRefs  = useRef([]);
// //   const timerRef = useRef(null);



// //   useEffect(() => () => clearInterval(timerRef.current), []);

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

// //   // ── Step 1: Verify identifier + send OTP ───────────────────────────────────
// //   const handleSendOTP = async (e) => {
// //     e.preventDefault();
// //     setError('');

// //     setLoading(true);
// //     try {
// //       if (otpMode === 'email') {
// //         const trimmedEmail = identifier.trim().toLowerCase();
// //         if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
// //           setLoading(false);
// //           return setError('Enter a valid email address.');
// //         }

// //         const { query, collection, where, getDocs } = await import('firebase/firestore');
// //         const q = query(collection(db, 'auth_users'), where('email', '==', trimmedEmail));
// //         const querySnapshot = await getDocs(q);
        
// //         if (querySnapshot.empty) {
// //           setLoading(false);
// //           return setError('No account found with this email.');
// //         }
        
// //         const userPhone = querySnapshot.docs[0].data().phone;
// //         setPhone(userPhone);

// //         const res = await sendEmailOTPApi(trimmedEmail, false);
// //         setEmailHint(res.maskedEmail || trimmedEmail);
// //       } else {
// //         const cleanedPhone = identifier.replace(/\D/g, '').slice(0, 10);
// //         if (!/^[6-9]\d{9}$/.test(cleanedPhone)) {
// //           setLoading(false);
// //           return setError('Enter a valid 10-digit Indian mobile number.');
// //         }
        
// //         setPhone(cleanedPhone);
// //         await sendOTP(cleanedPhone);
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

// //   // ── Step 2: OTP input handlers ─────────────────────────────────────────


// //   // ── Step 2: Verify OTP ─────────────────────────────────────────────────
// //   const handleVerifyOTP = async (otpStr) => {
// //     const code = otpStr || otp.join('');
// //     if (code.length !== 6) return setError('Please enter all 6 digits.');
// //     setError('');
// //     setLoading(true);
// //     try {
// //       if (otpMode === 'email') {
// //         const fbUser = await verifyEmailOTPApi(identifier.trim().toLowerCase(), code);
// //         // Custom token logs in automatically if available.
// //         if (fbUser) {
// //           setVerifiedUid(fbUser.uid);
// //         } else {
// //           // If verifyEmailOTP returns null, it means no custom token, which is an error in forgot pin
// //           const { getDoc, doc } = await import('firebase/firestore');
// //           const authUserDoc = await getDoc(doc(db, 'auth_users', phone));
// //           if (authUserDoc.exists()) setVerifiedUid(authUserDoc.data().uid);
// //         }
// //       } else {
// //         const fbUser = await verifyOTP(code);
// //         setVerifiedUid(fbUser.uid);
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
// //       setLoading(false);
// //     }
// //   };

// //   const handleResend = async () => {
// //     setError('');
// //     setOtp(['', '', '', '', '', '']);
// //     setLoading(true);
// //     try {
// //       if (otpMode === 'email') {
// //         const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
// //         setEmailHint(res.maskedEmail);
// //       } else {
// //         await sendOTP(phone);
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
// //         const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
// //         setEmailHint(res.maskedEmail);
// //       } else {
// //         await sendOTP(phone, true); // bypass cooldown when switching modes
// //       }
// //       startResendTimer();
// //       setTimeout(() => otpRefs.current[0]?.focus(), 100);
// //     } catch (err) {
// //       setError(err.message || 'Failed to switch OTP method. Please try again.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // ── Step 3: PIN keypad ─────────────────────────────────────────────────
// //   const handlePinChange = (val) => {
// //     setError('');
// //     if (pinMode === 'set') {
// //       setPin(val);
// //       if (val.length === 4) {
// //         setTimeout(() => setPinMode('confirm'), 200);
// //       }
// //     } else {
// //       setConfirmPin(val);
// //       if (val.length === 4) {
// //         setTimeout(() => handleResetPIN(val), 100);
// //       }
// //     }
// //   };

// //   // ── Step 3: Save new PIN ───────────────────────────────────────────────
// //   const handleResetPIN = async (confirmedPin) => {
// //     if (confirmedPin !== pin) {
// //       setError('PINs do not match. Please try again.');
// //       setConfirmPin('');
// //       setPin('');
// //       setPinMode('set');
// //       return;
// //     }

// //     setLoading(true);
// //     try {
// //       // Import the helper (which now securely calls the Cloud Function)
// //       const { resetPINAfterOTP } = await import('../../services/authService');
// //       await resetPINAfterOTP(phone, pin);

// //       navigate('/login', { replace: true, state: { pinReset: true } });
// //     } catch (err) {
// //       setError(err.message || 'Failed to update PIN. Please try again.');
// //       setConfirmPin('');
// //       setPin('');
// //       setPinMode('set');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // ── Step indicator ─────────────────────────────────────────────────────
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
// //     <div
// //       className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
// //       style={{ fontFamily: "'DM Sans', sans-serif", paddingTop: 'max(env(safe-area-inset-top), 2.5rem)' }}
// //     >
// //       {/* Background */}
// //       <div className="absolute inset-0 pointer-events-none z-0">
// //         <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
// //         <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
// //       </div>

// //       <div className="relative w-full max-w-sm z-10">
// //         {/* Logo */}
// //         <div className="flex items-center justify-center gap-3 mb-8">
// //           <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25">
// //             <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
// //             </svg>
// //           </div>
// //           <div>
// //             <span className="text-lg font-bold text-slate-900 tracking-tight block" style={{ fontFamily: "'Sora', sans-serif" }}>
// //               {isSetup ? 'Setup PIN' : 'Reset PIN'}
// //             </span>
// //             <span className="text-xs text-slate-400">Bharat Land Surveyors</span>
// //           </div>
// //         </div>

// //         <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
// //           <StepIndicator />

// //           {/* ── Step 1: Phone ───────────────────────────────────────────── */}
// //           {step === 1 && (
// //             <>
// //               <div className="mb-6">
// //                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
// //                   {isSetup ? 'Set Your PIN' : 'Forgot PIN?'}
// //                 </h1>
// //                 <p className="text-slate-500 text-sm">
// //                   {isSetup ? 'Please verify your number to set up a secure PIN for your account.' : `Enter your registered ${otpMode === 'email' ? 'email address' : 'phone number'} and we'll send a verification code.`}
// //                 </p>
// //               </div>

// //               <form onSubmit={handleSendOTP} className="space-y-4">
// //                 <div>
// //                   <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
// //                     {otpMode === 'email' ? 'Email Address' : 'Mobile Number'}
// //                   </label>
// //                   <div className="flex">
// //                     {otpMode === 'phone' && (
// //                       <span className="flex items-center px-4 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500 text-sm font-medium">
// //                         +91
// //                       </span>
// //                     )}
// //                     <input
// //                       type={otpMode === 'email' ? 'email' : 'tel'}
// //                       value={identifier}
// //                       onChange={(e) => {
// //                         setError('');
// //                         if (otpMode === 'email') {
// //                           setIdentifier(e.target.value);
// //                         } else {
// //                           setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10));
// //                         }
// //                       }}
// //                       placeholder={otpMode === 'email' ? "Enter your email address" : "10-digit mobile number"}
// //                       className={`flex-1 bg-slate-100 border border-slate-200 ${otpMode === 'phone' ? 'rounded-r-xl' : 'rounded-xl'} px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm`}
// //                       inputMode={otpMode === 'email' ? 'email' : 'numeric'}
// //                       autoFocus
// //                     />
// //                   </div>
// //                 </div>

// //                 {error && (
// //                   <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
// //                     <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
// //                     </svg>
// //                     <p className="text-red-500 text-sm">{error}</p>
// //                   </div>
// //                 )}

// //                 <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />
// //                 <button
// //                   id="forgot-send-otp-btn"
// //                   type="submit"
// //                   disabled={loading || (otpMode === 'phone' && identifier.length !== 10) || (otpMode === 'email' && !identifier.includes('@'))}
// //                   className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
// //                 >
// //                   {loading ? (
// //                     <>
// //                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
// //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                       </svg>
// //                       Sending OTP...
// //                     </>
// //                   ) : `Send OTP via ${otpMode === 'email' ? 'Email' : 'SMS'} →`}
// //                 </button>
// //               </form>

// //               <div className="mt-4 pt-4 border-t border-slate-100 text-center">
// //                 <button
// //                   type="button"
// //                   onClick={() => {
// //                     setOtpMode(otpMode === 'email' ? 'phone' : 'email');
// //                     setIdentifier('');
// //                     setError('');
// //                   }}
// //                   className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
// //                 >
// //                   {otpMode === 'email' ? (
// //                     <>Send OTP via SMS instead</>
// //                   ) : (
// //                     <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
// //                   )}
// //                 </button>
// //               </div>
// //             </>
// //           )}

// //           {/* ── Step 2: OTP ─────────────────────────────────────────────── */}
// //           {step === 2 && (
// //             <>
// //               <div className="mb-6">
// //                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
// //                   Verify {otpMode === 'email' ? 'email' : 'phone'}
// //                 </h1>
// //                 <p className="text-slate-500 text-sm">
// //                   Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint : '+91 ' + phone}</span>
// //                 </p>
// //                 {otpMode === 'email' && (
// //                   <p className="text-xs text-rose-500 font-medium mt-2">
// //                     Please check your Spam or Promotions folder if you don't see the email.
// //                   </p>
// //                 )}
// //               </div>

// //               <div className="space-y-5">
// //                 <div>
// //                   <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
// //                     6-digit OTP
// //                   </label>
// //                   <div className="relative">
// //                     <input
// //                       type="text"
// //                       inputMode="numeric"
// //                       autoComplete="one-time-code"
// //                       maxLength={6}
// //                       value={otp.join('')}
// //                       onChange={(e) => {
// //                         const val = e.target.value.replace(/\D/g, '').slice(0, 6);
// //                         const arr = val.split('');
// //                         while (arr.length < 6) arr.push('');
// //                         setOtp(arr);
// //                         if (val.length === 6) {
// //                           clearTimeout(window.otpVerifyTimeout);
// //                           window.otpVerifyTimeout = setTimeout(() => handleVerifyOTP(val), 100);
// //                         }
// //                       }}
// //                       disabled={loading}
// //                       className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-text"
// //                       autoFocus
// //                     />
// //                     <div className="flex gap-2 justify-between pointer-events-none">
// //                       {otp.map((digit, i) => {
// //                         const currentLength = otp.join('').replace(/\s/g, '').length;
// //                         const isFocused = currentLength === i || (currentLength === 6 && i === 5);
// //                         return (
// //                           <div key={i} className={`w-11 py-3 h-13 flex items-center justify-center text-xl font-bold bg-slate-100 border rounded-xl text-slate-900 transition-all ${digit ? 'border-amber-400/60 bg-amber-50' : 'border-slate-200'} ${isFocused ? 'ring-2 ring-amber-400/60 border-amber-400/60' : ''}`}>
// //                             {digit}
// //                           </div>
// //                         );
// //                       })}
// //                     </div>
// //                   </div>
// //                 </div>

// //                 {error && (
// //                   <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
// //                     <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
// //                     </svg>
// //                     <p className="text-red-500 text-sm">{error}</p>
// //                   </div>
// //                 )}

// //                 <button
// //                   type="button"
// //                   onClick={() => handleVerifyOTP()}
// //                   disabled={loading || otp.join('').length !== 6}
// //                   className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
// //                 >
// //                   {loading ? (
// //                     <>
// //                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
// //                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                       </svg>
// //                       Verifying...
// //                     </>
// //                   ) : 'Verify OTP ✓'}
// //                 </button>

// //                 <div className="flex items-center justify-between">
// //                   <button
// //                     type="button"
// //                     onClick={() => { setStep(1); setError(''); setOtp(['','','','','','']); }}
// //                     className="text-slate-500 hover:text-slate-700 text-sm transition-colors"
// //                   >
// //                     ← Go back
// //                   </button>
// //                   {resendTimer > 0 ? (
// //                     <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span>
// //                   ) : (
// //                     <button
// //                       id="resend-forgot-otp-btn"
// //                       type="button"
// //                       onClick={handleResend}
// //                       disabled={loading}
// //                       className="text-amber-500 hover:text-amber-400 text-sm font-semibold transition-colors disabled:opacity-50"
// //                     >
// //                       Resend OTP
// //                     </button>
// //                   )}
// //                 </div>
                
// //                 {/* Fallback Option */}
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
// //             </>
// //           )}

// //           {/* ── Step 3: Set new PIN ─────────────────────────────────────── */}
// //           {step === 3 && (
// //             <>
// //               <div className="mb-4">
// //                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
// //                   {pinMode === 'set' ? 'New PIN' : 'Confirm PIN'}
// //                 </h1>
// //                 <p className="text-slate-500 text-sm">
// //                   {pinMode === 'set'
// //                     ? 'Create a new 4-digit PIN for future logins'
// //                     : 'Re-enter your new PIN to confirm'}
// //                 </p>
// //               </div>

// //               <PinInput 
// //                 value={pinMode === 'set' ? pin : confirmPin} 
// //                 onChange={handlePinChange} 
// //                 disabled={loading} 
// //                 maxLength={4} 
// //               />

// //               {error && (
// //                 <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4">
// //                   <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
// //                   </svg>
// //                   <p className="text-red-500 text-sm">{error}</p>
// //                 </div>
// //               )}

// //               {loading && (
// //                 <div className="flex items-center justify-center py-8">
// //                   <div className="flex flex-col items-center gap-3">
// //                     <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
// //                     <p className="text-slate-400 text-sm">Updating PIN...</p>
// //                   </div>
// //                 </div>
// //               )}

// //               {pinMode === 'confirm' && !loading && (
// //                 <button
// //                   type="button"
// //                   onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); setError(''); }}
// //                   className="w-full text-center text-slate-400 hover:text-slate-600 text-sm mt-3 transition-colors"
// //                 >
// //                   ← Re-enter PIN
// //                 </button>
// //               )}
// //             </>
// //           )}
// //         </div>

// //         {!isSetup && (
// //           <p className="text-center text-slate-400 text-sm mt-6">
// //             Remembered your PIN?{' '}
// //             <Link to="/login" className="text-amber-500 hover:text-amber-400 font-semibold transition-colors">
// //               Sign in
// //             </Link>
// //           </p>
// //         )}
// //       </div>


// //       <link rel="preconnect" href="https://fonts.googleapis.com" />
// //       <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
// //     </div>
// //   );
// // }





















// /**
//  * ForgotPassword.jsx
//  *
//  * Forgot PIN recovery — 3 steps:
//  *   Step 1: Enter registered phone number
//  *   Step 2: OTP verification (confirms phone ownership)
//  *   Step 3: Set new 4-digit PIN + confirm → update Firebase Auth + Firestore
//  */

// import { useState, useRef, useEffect } from 'react';
// import { useNavigate, Link, useLocation } from 'react-router-dom';
// import {
//   sendOTP,
//   verifyOTP,
//   validatePhoneExists,
//   updatePinHashInFirestore,
//   phoneToEmail,
//   sendEmailOTPApi,
//   verifyEmailOTPApi,
//   hashPIN,
//   createPINAccount,
//   getVerifier,
// } from '../../services/authService';
// import { Mail } from 'lucide-react';
// import { signInWithEmailAndPassword, updatePassword } from 'firebase/auth';
// import { doc, getDoc } from 'firebase/firestore';
// import { auth, db } from '../../services/firebase';
// import PinInput from '../../components/common/PinInput';

// // ─────────────────────────────────────────────────────────────────────────────
// export default function ForgotPassword() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const isSetup = location.state?.isSetup === true;
//   const initialIdentifier = location.state?.identifier || '';

//   const [step, setStep] = useState(1); // 1: identifier, 2: otp, 3: new pin
//   const [identifier, setIdentifier] = useState(initialIdentifier);
//   const [phone, setPhone] = useState('');
//   const [otp, setOtp] = useState(['', '', '', '', '', '']);
//   const [pin, setPin] = useState('');
//   const [confirmPin, setConfirmPin] = useState('');
//   const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
//   const [error, setError] = useState('');
//   const [loading, setLoading] = useState(false);
//   const [resendTimer, setResendTimer] = useState(0);
//   const [verifiedUid, setVerifiedUid] = useState(null);
//   const [otpMode, setOtpMode] = useState(initialIdentifier.includes('@') ? 'email' : 'phone'); // 'phone' | 'email'
//   const [emailHint, setEmailHint] = useState('');

//   const otpRefs = useRef([]);
//   const timerRef = useRef(null);
//   const verifyingRef = useRef(false);

//   useEffect(() => () => clearInterval(timerRef.current), []);

//   // WebOTP API Integration
//   useEffect(() => {
//     if (step === 2 && otpMode === 'phone' && 'OTPCredential' in window) {
//       const ac = new AbortController();
//       navigator.credentials.get({
//         otp: { transport: ['sms'] },
//         signal: ac.signal
//       }).then(otpCode => {
//         if (otpCode && otpCode.code) {
//           const digits = otpCode.code.split('').slice(0, 6);
//           setOtp(digits);
//           setTimeout(() => handleVerifyOTP(otpCode.code), 100);
//         }
//       }).catch(err => {
//         console.log('WebOTP error:', err);
//       });
//       return () => ac.abort();
//     }
//   }, [step, otpMode]);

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

//   // ── Step 1: Verify identifier + send OTP ───────────────────────────────────
//   const handleSendOTP = async (e) => {
//     e.preventDefault();
//     setError('');

//     setLoading(true);
//     try {
//       if (otpMode === 'email') {
//         const trimmedEmail = identifier.trim().toLowerCase();
//         if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
//           setLoading(false);
//           return setError('Enter a valid email address.');
//         }

//         const { query, collection, where, getDocs } = await import('firebase/firestore');
//         const q = query(collection(db, 'auth_users'), where('email', '==', trimmedEmail));
//         const querySnapshot = await getDocs(q);

//         if (querySnapshot.empty) {
//           setLoading(false);
//           return setError('No account found with this email.');
//         }

//         const userPhone = querySnapshot.docs[0].data().phone;
//         setPhone(userPhone);

//         const res = await sendEmailOTPApi(trimmedEmail, false);
//         setEmailHint(res.maskedEmail || trimmedEmail);
//       } else {
//         const cleanedPhone = identifier.replace(/\D/g, '').slice(0, 10);
//         if (!/^[6-9]\d{9}$/.test(cleanedPhone)) {
//           setLoading(false);
//           return setError('Enter a valid 10-digit Indian mobile number.');
//         }

//         setPhone(cleanedPhone);
//         await sendOTP(cleanedPhone);
//       }
//       setStep(2);
//       startResendTimer();
//       setTimeout(() => otpRefs.current[0]?.focus(), 100);
//     } catch (err) {
//       setError(err.message || 'Failed to send OTP. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Step 2: Verify OTP ─────────────────────────────────────────────────
//   const handleVerifyOTP = async (otpStr) => {
//     if (verifyingRef.current) return;
//     const code = otpStr || otp.join('');
//     if (code.length !== 6) return setError('Please enter all 6 digits.');
//     verifyingRef.current = true;
//     setError('');
//     setLoading(true);
//     try {
//       if (otpMode === 'email') {
//         const fbUser = await verifyEmailOTPApi(identifier.trim().toLowerCase(), code);
//         if (fbUser) {
//           setVerifiedUid(fbUser.uid);
//         } else {
//           const { getDoc, doc } = await import('firebase/firestore');
//           const authUserDoc = await getDoc(doc(db, 'auth_users', phone));
//           if (authUserDoc.exists()) setVerifiedUid(authUserDoc.data().uid);
//         }
//       } else {
//         const fbUser = await verifyOTP(code);
//         setVerifiedUid(fbUser.uid);
//       }
//       setStep(3);
//     } catch (err) {
//       const msg = err.code === 'auth/invalid-verification-code'
//         ? 'Incorrect OTP. Please try again.'
//         : err.message || 'Verification failed.';
//       setError(msg);
//       setOtp(['', '', '', '', '', '']);
//       otpRefs.current[0]?.focus();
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
//         const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
//         setEmailHint(res.maskedEmail);
//       } else {
//         await sendOTP(phone);
//       }
//       startResendTimer();
//       otpRefs.current[0]?.focus();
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
//         const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
//         setEmailHint(res.maskedEmail);
//       } else {
//         await sendOTP(phone, true);
//       }
//       startResendTimer();
//       setTimeout(() => otpRefs.current[0]?.focus(), 100);
//     } catch (err) {
//       setError(err.message || 'Failed to switch OTP method. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Step 3: PIN keypad ─────────────────────────────────────────────────
//   const handlePinChange = (val) => {
//     setError('');
//     if (pinMode === 'set') {
//       setPin(val);
//       if (val.length === 4) {
//         setTimeout(() => setPinMode('confirm'), 200);
//       }
//     } else {
//       setConfirmPin(val);
//       if (val.length === 4) {
//         setTimeout(() => handleResetPIN(val), 100);
//       }
//     }
//   };

//   // ── Step 3: Save new PIN ───────────────────────────────────────────────
//   const handleResetPIN = async (confirmedPin) => {
//     if (confirmedPin !== pin) {
//       setError('PINs do not match. Please try again.');
//       setConfirmPin('');
//       setPin('');
//       setPinMode('set');
//       return;
//     }

//     setLoading(true);
//     try {
//       const { resetPINAfterOTP } = await import('../../services/authService');
//       await resetPINAfterOTP(phone, pin);

//       navigate('/login', { replace: true, state: { pinReset: true } });
//     } catch (err) {
//       setError(err.message || 'Failed to update PIN. Please try again.');
//       setConfirmPin('');
//       setPin('');
//       setPinMode('set');
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Step indicator ─────────────────────────────────────────────────────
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
//     <div
//       className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
//       style={{ fontFamily: "'DM Sans', sans-serif", paddingTop: 'max(env(safe-area-inset-top), 2.5rem)' }}
//     >
//       {/* Background */}
//       <div className="absolute inset-0 pointer-events-none z-0">
//         <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
//         <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
//       </div>

//       <div className="relative w-full max-w-sm z-10">
//         {/* Logo */}
//         <div className="flex items-center justify-center gap-3 mb-8">
//           <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25">
//             <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
//             </svg>
//           </div>
//           <div>
//             <span className="text-lg font-bold text-slate-900 tracking-tight block" style={{ fontFamily: "'Sora', sans-serif" }}>
//               {isSetup ? 'Setup PIN' : 'Reset PIN'}
//             </span>
//             <span className="text-xs text-slate-400">Bharat Land Surveyors</span>
//           </div>
//         </div>

//         <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
//           <StepIndicator />

//           {/* ── Step 1: Phone ───────────────────────────────────────────── */}
//           {step === 1 && (
//             <>
//               <div className="mb-6">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
//                   {isSetup ? 'Set Your PIN' : 'Forgot PIN?'}
//                 </h1>
//                 <p className="text-slate-500 text-sm">
//                   {isSetup ? 'Please verify your number to set up a secure PIN for your account.' : `Enter your registered ${otpMode === 'email' ? 'email address' : 'phone number'} and we'll send a verification code.`}
//                 </p>
//               </div>

//               <form onSubmit={handleSendOTP} className="space-y-4">
//                 <div>
//                   <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
//                     {otpMode === 'email' ? 'Email Address' : 'Mobile Number'}
//                   </label>
//                   <div className="flex">
//                     {otpMode === 'phone' && (
//                       <span className="flex items-center px-4 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500 text-sm font-medium">
//                         +91
//                       </span>
//                     )}
//                     <input
//                       type={otpMode === 'email' ? 'email' : 'tel'}
//                       value={identifier}
//                       onChange={(e) => {
//                         setError('');
//                         if (otpMode === 'email') {
//                           setIdentifier(e.target.value);
//                         } else {
//                           setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10));
//                         }
//                       }}
//                       placeholder={otpMode === 'email' ? "Enter your email address" : "10-digit mobile number"}
//                       className={`flex-1 bg-slate-100 border border-slate-200 ${otpMode === 'phone' ? 'rounded-r-xl' : 'rounded-xl'} px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm`}
//                       inputMode={otpMode === 'email' ? 'email' : 'numeric'}
//                       autoFocus
//                     />
//                   </div>
//                 </div>

//                 {error && (
//                   <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
//                     <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                     </svg>
//                     <p className="text-red-500 text-sm">{error}</p>
//                   </div>
//                 )}

//                 <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />
//                 <button
//                   id="forgot-send-otp-btn"
//                   type="submit"
//                   disabled={loading || (otpMode === 'phone' && identifier.length !== 10) || (otpMode === 'email' && !identifier.includes('@'))}
//                   className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
//                 >
//                   {loading ? (
//                     <>
//                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
//                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                       </svg>
//                       Sending OTP...
//                     </>
//                   ) : `Send OTP via ${otpMode === 'email' ? 'Email' : 'SMS'} →`}
//                 </button>
//               </form>

//               <div className="mt-4 pt-4 border-t border-slate-100 text-center">
//                 <button
//                   type="button"
//                   onClick={() => {
//                     setOtpMode(otpMode === 'email' ? 'phone' : 'email');
//                     setIdentifier('');
//                     setError('');
//                   }}
//                   className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
//                 >
//                   {otpMode === 'email' ? (
//                     <>Send OTP via SMS instead</>
//                   ) : (
//                     <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
//                   )}
//                 </button>
//               </div>
//             </>
//           )}

//           {/* ── Step 2: OTP ─────────────────────────────────────────────── */}
//           {step === 2 && (
//             <>
//               <div className="mb-6">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
//                   Verify {otpMode === 'email' ? 'email' : 'phone'}
//                 </h1>
//                 <p className="text-slate-500 text-sm">
//                   Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint : '+91 ' + phone}</span>
//                 </p>
//                 {otpMode === 'email' && (
//                   <p className="text-xs text-rose-500 font-medium mt-2">
//                     Please check your Spam or Promotions folder if you don't see the email.
//                   </p>
//                 )}
//               </div>

//               <div className="space-y-5">
//                 <div>
//                   <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
//                     6-digit OTP
//                   </label>
//                   <div className="relative">
//                     <input
//                       type="text"
//                       inputMode="numeric"
//                       name="one-time-code"
//                       autoComplete="one-time-code"
//                       maxLength={6}
//                       value={otp.join('')}
//                       onChange={handleOtpInput}
//                       onInput={handleOtpInput}
//                       disabled={loading}
//                       className="absolute inset-0 w-full h-full text-transparent caret-transparent bg-transparent z-10"
//                       autoFocus
//                     />
//                     <div className="flex gap-2 justify-between pointer-events-none">
//                       {otp.map((digit, i) => {
//                         const currentLength = otp.join('').replace(/\s/g, '').length;
//                         const isFocused = currentLength === i || (currentLength === 6 && i === 5);
//                         return (
//                           <div key={i} className={`w-11 py-3 h-13 flex items-center justify-center text-xl font-bold bg-slate-100 border rounded-xl text-slate-900 transition-all ${digit ? 'border-amber-400/60 bg-amber-50' : 'border-slate-200'} ${isFocused ? 'ring-2 ring-amber-400/60 border-amber-400/60' : ''}`}>
//                             {digit}
//                           </div>
//                         );
//                       })}
//                     </div>
//                   </div>
//                 </div>

//                 {error && (
//                   <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
//                     <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                     </svg>
//                     <p className="text-red-500 text-sm">{error}</p>
//                   </div>
//                 )}

//                 <button
//                   type="button"
//                   onClick={() => handleVerifyOTP()}
//                   disabled={loading || otp.join('').length !== 6}
//                   className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
//                 >
//                   {loading ? (
//                     <>
//                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
//                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                       </svg>
//                       Verifying...
//                     </>
//                   ) : 'Verify OTP ✓'}
//                 </button>

//                 <div className="flex items-center justify-between">
//                   <button
//                     type="button"
//                     onClick={() => { setStep(1); setError(''); setOtp(['','','','','','']); }}
//                     className="text-slate-500 hover:text-slate-700 text-sm transition-colors"
//                   >
//                     ← Go back
//                   </button>
//                   {resendTimer > 0 ? (
//                     <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span>
//                   ) : (
//                     <button
//                       id="resend-forgot-otp-btn"
//                       type="button"
//                       onClick={handleResend}
//                       disabled={loading}
//                       className="text-amber-500 hover:text-amber-400 text-sm font-semibold transition-colors disabled:opacity-50"
//                     >
//                       Resend OTP
//                     </button>
//                   )}
//                 </div>

//                 {/* Fallback Option */}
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
//             </>
//           )}

//           {/* ── Step 3: Set new PIN ─────────────────────────────────────── */}
//           {step === 3 && (
//             <>
//               <div className="mb-4">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
//                   {pinMode === 'set' ? 'New PIN' : 'Confirm PIN'}
//                 </h1>
//                 <p className="text-slate-500 text-sm">
//                   {pinMode === 'set'
//                     ? 'Create a new 4-digit PIN for future logins'
//                     : 'Re-enter your new PIN to confirm'}
//                 </p>
//               </div>

//               <PinInput
//                 value={pinMode === 'set' ? pin : confirmPin}
//                 onChange={handlePinChange}
//                 disabled={loading}
//                 maxLength={4}
//               />

//               {error && (
//                 <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4">
//                   <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                   </svg>
//                   <p className="text-red-500 text-sm">{error}</p>
//                 </div>
//               )}

//               {loading && (
//                 <div className="flex items-center justify-center py-8">
//                   <div className="flex flex-col items-center gap-3">
//                     <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
//                     <p className="text-slate-400 text-sm">Updating PIN...</p>
//                   </div>
//                 </div>
//               )}

//               {pinMode === 'confirm' && !loading && (
//                 <button
//                   type="button"
//                   onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); setError(''); }}
//                   className="w-full text-center text-slate-400 hover:text-slate-600 text-sm mt-3 transition-colors"
//                 >
//                   ← Re-enter PIN
//                 </button>
//               )}
//             </>
//           )}
//         </div>

//         {!isSetup && (
//           <p className="text-center text-slate-400 text-sm mt-6">
//             Remembered your PIN?{' '}
//             <Link to="/login" className="text-amber-500 hover:text-amber-400 font-semibold transition-colors">
//               Sign in
//             </Link>
//           </p>
//         )}
//       </div>

//       <link rel="preconnect" href="https://fonts.googleapis.com" />
//       <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
//     </div>
//   );
// }


















/**
 * ForgotPassword.jsx
 *
 * Forgot PIN recovery — 3 steps:
 *   Step 1: Enter registered phone number
 *   Step 2: OTP verification (confirms phone ownership)
 *   Step 3: Set new 4-digit PIN + confirm → update Firebase Auth + Firestore
 */

import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  sendOTP,
  verifyOTP,
  validatePhoneExists,
  updatePinHashInFirestore,
  phoneToEmail,
  sendEmailOTPApi,
  verifyEmailOTPApi,
  hashPIN,
  createPINAccount,
  getVerifier,
} from '../../services/authService';
import { Mail } from 'lucide-react';
import { signInWithEmailAndPassword, updatePassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import PinInput from '../../components/common/PinInput';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const isSetup = location.state?.isSetup === true;
  const initialIdentifier = location.state?.identifier || '';

  const [step, setStep] = useState(1); // 1: identifier, 2: otp, 3: new pin
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [verifiedUid, setVerifiedUid] = useState(null);
  const [otpMode, setOtpMode] = useState(initialIdentifier.includes('@') ? 'email' : 'phone'); // 'phone' | 'email'
  const [emailHint, setEmailHint] = useState('');

  const otpRefs = useRef([]);
  const timerRef = useRef(null);
  const verifyingRef = useRef(false);

  useEffect(() => () => clearInterval(timerRef.current), []);

  // WebOTP block REMOVED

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

  // ── Step 1: Verify identifier + send OTP ───────────────────────────────────
  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');

    setLoading(true);
    try {
      if (otpMode === 'email') {
        const trimmedEmail = identifier.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
          setLoading(false);
          return setError('Enter a valid email address.');
        }

        const { query, collection, where, getDocs } = await import('firebase/firestore');
        const q = query(collection(db, 'auth_users'), where('email', '==', trimmedEmail));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
          setLoading(false);
          return setError('No account found with this email.');
        }

        const userPhone = querySnapshot.docs[0].data().phone;
        setPhone(userPhone);

        const res = await sendEmailOTPApi(trimmedEmail, false);
        setEmailHint(res.maskedEmail || trimmedEmail);
      } else {
        const cleanedPhone = identifier.replace(/\D/g, '').slice(0, 10);
        if (!/^[6-9]\d{9}$/.test(cleanedPhone)) {
          setLoading(false);
          return setError('Enter a valid 10-digit Indian mobile number.');
        }

        setPhone(cleanedPhone);
        await sendOTP(cleanedPhone);
      }
      setStep(2);
      startResendTimer();
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Verify OTP ─────────────────────────────────────────────────
  const handleVerifyOTP = async (otpStr) => {
    if (verifyingRef.current) return;
    const code = otpStr || otp.join('');
    if (code.length !== 6) return setError('Please enter all 6 digits.');
    verifyingRef.current = true;
    setError('');
    setLoading(true);
    try {
      if (otpMode === 'email') {
        const fbUser = await verifyEmailOTPApi(identifier.trim().toLowerCase(), code);
        if (fbUser) {
          setVerifiedUid(fbUser.uid);
        } else {
          const { getDoc, doc } = await import('firebase/firestore');
          const authUserDoc = await getDoc(doc(db, 'auth_users', phone));
          if (authUserDoc.exists()) setVerifiedUid(authUserDoc.data().uid);
        }
      } else {
        const fbUser = await verifyOTP(code);
        setVerifiedUid(fbUser.uid);
      }
      setStep(3);
    } catch (err) {
      const msg = err.code === 'auth/invalid-verification-code'
        ? 'Incorrect OTP. Please try again.'
        : err.message || 'Verification failed.';
      setError(msg);
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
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
        const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(phone);
      }
      startResendTimer();
      otpRefs.current[0]?.focus();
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
        const res = await sendEmailOTPApi(identifier.trim().toLowerCase(), false);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(phone, true);
      }
      startResendTimer();
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err.message || 'Failed to switch OTP method. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: PIN keypad ─────────────────────────────────────────────────
  const handlePinChange = (val) => {
    setError('');
    if (pinMode === 'set') {
      setPin(val);
      if (val.length === 4) {
        setTimeout(() => setPinMode('confirm'), 200);
      }
    } else {
      setConfirmPin(val);
      if (val.length === 4) {
        setTimeout(() => handleResetPIN(val), 100);
      }
    }
  };

  // ── Step 3: Save new PIN ───────────────────────────────────────────────
  const handleResetPIN = async (confirmedPin) => {
    if (confirmedPin !== pin) {
      setError('PINs do not match. Please try again.');
      setConfirmPin('');
      setPin('');
      setPinMode('set');
      return;
    }

    setLoading(true);
    try {
      const { resetPINAfterOTP } = await import('../../services/authService');
      await resetPINAfterOTP(phone, pin);

      navigate('/login', { replace: true, state: { pinReset: true } });
    } catch (err) {
      setError(err.message || 'Failed to update PIN. Please try again.');
      setConfirmPin('');
      setPin('');
      setPinMode('set');
    } finally {
      setLoading(false);
    }
  };

  // ── Step indicator ─────────────────────────────────────────────────────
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
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif", paddingTop: 'max(env(safe-area-inset-top), 2.5rem)' }}
    >
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
      </div>

      <div className="relative w-full max-w-sm z-10">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900 tracking-tight block" style={{ fontFamily: "'Sora', sans-serif" }}>
              {isSetup ? 'Setup PIN' : 'Reset PIN'}
            </span>
            <span className="text-xs text-slate-400">Bharat Land Surveyors</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
          <StepIndicator />

          {/* ── Step 1: Phone ───────────────────────────────────────────── */}
          {step === 1 && (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
                  {isSetup ? 'Set Your PIN' : 'Forgot PIN?'}
                </h1>
                <p className="text-slate-500 text-sm">
                  {isSetup ? 'Please verify your number to set up a secure PIN for your account.' : `Enter your registered ${otpMode === 'email' ? 'email address' : 'phone number'} and we'll send a verification code.`}
                </p>
              </div>

              <form onSubmit={handleSendOTP} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    {otpMode === 'email' ? 'Email Address' : 'Mobile Number'}
                  </label>
                  <div className="flex">
                    {otpMode === 'phone' && (
                      <span className="flex items-center px-4 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500 text-sm font-medium">
                        +91
                      </span>
                    )}
                    <input
                      type={otpMode === 'email' ? 'email' : 'tel'}
                      value={identifier}
                      onChange={(e) => {
                        setError('');
                        if (otpMode === 'email') {
                          setIdentifier(e.target.value);
                        } else {
                          setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10));
                        }
                      }}
                      placeholder={otpMode === 'email' ? "Enter your email address" : "10-digit mobile number"}
                      className={`flex-1 bg-slate-100 border border-slate-200 ${otpMode === 'phone' ? 'rounded-r-xl' : 'rounded-xl'} px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-sm`}
                      inputMode={otpMode === 'email' ? 'email' : 'numeric'}
                      autoFocus
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-red-500 text-sm">{error}</p>
                  </div>
                )}

                <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />
                <button
                  id="forgot-send-otp-btn"
                  type="submit"
                  disabled={loading || (otpMode === 'phone' && identifier.length !== 10) || (otpMode === 'email' && !identifier.includes('@'))}
                  className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Sending OTP...
                    </>
                  ) : `Send OTP via ${otpMode === 'email' ? 'Email' : 'SMS'} →`}
                </button>
              </form>

              <div className="mt-4 pt-4 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setOtpMode(otpMode === 'email' ? 'phone' : 'email');
                    setIdentifier('');
                    setError('');
                  }}
                  className="flex items-center justify-center gap-2 w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors text-sm border border-slate-200"
                >
                  {otpMode === 'email' ? (
                    <>Send OTP via SMS instead</>
                  ) : (
                    <><Mail className="w-4 h-4 text-amber-500" /> Send OTP to Email instead</>
                  )}
                </button>
              </div>
            </>
          )}

          {/* ── Step 2: OTP ─────────────────────────────────────────────── */}
          {step === 2 && (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
                  Verify {otpMode === 'email' ? 'email' : 'phone'}
                </h1>
                <p className="text-slate-500 text-sm">
                  Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint : '+91 ' + phone}</span>
                </p>
                {otpMode === 'email' && (
                  <p className="text-xs text-rose-500 font-medium mt-2">
                    Please check your Spam or Promotions folder if you don't see the email.
                  </p>
                )}
              </div>

              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                    6-digit OTP
                  </label>
                  {/* Single visible OTP input – Chrome autofill works */}
                  <input
                    type="text"
                    inputMode="numeric"
                    name="one-time-code"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp.join('')}
                    autoFocus
                    disabled={loading}
                    onChange={handleOtpInput}
                    onInput={handleOtpInput}
                    className="w-full text-center text-3xl tracking-[0.4em] font-black py-4 border-2 border-slate-200 rounded-2xl bg-white text-slate-900 focus:outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-400/20"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-red-500 text-sm">{error}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleVerifyOTP()}
                  disabled={loading || otp.join('').length !== 6}
                  className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
                >
                  {loading ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Verifying...
                    </>
                  ) : 'Verify OTP ✓'}
                </button>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => { setStep(1); setError(''); setOtp(['','','','','','']); }}
                    className="text-slate-500 hover:text-slate-700 text-sm transition-colors"
                  >
                    ← Go back
                  </button>
                  {resendTimer > 0 ? (
                    <span className="text-slate-400 text-sm">Resend in {resendTimer}s</span>
                  ) : (
                    <button
                      id="resend-forgot-otp-btn"
                      type="button"
                      onClick={handleResend}
                      disabled={loading}
                      className="text-amber-500 hover:text-amber-400 text-sm font-semibold transition-colors disabled:opacity-50"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>

                {/* Fallback Option */}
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
            </>
          )}

          {/* ── Step 3: Set new PIN ─────────────────────────────────────── */}
          {step === 3 && (
            <>
              <div className="mb-4">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
                  {pinMode === 'set' ? 'New PIN' : 'Confirm PIN'}
                </h1>
                <p className="text-slate-500 text-sm">
                  {pinMode === 'set'
                    ? 'Create a new 4-digit PIN for future logins'
                    : 'Re-enter your new PIN to confirm'}
                </p>
              </div>

              <PinInput
                value={pinMode === 'set' ? pin : confirmPin}
                onChange={handlePinChange}
                disabled={loading}
                maxLength={4}
              />

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4">
                  <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-red-500 text-sm">{error}</p>
                </div>
              )}

              {loading && (
                <div className="flex items-center justify-center py-8">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
                    <p className="text-slate-400 text-sm">Updating PIN...</p>
                  </div>
                </div>
              )}

              {pinMode === 'confirm' && !loading && (
                <button
                  type="button"
                  onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); setError(''); }}
                  className="w-full text-center text-slate-400 hover:text-slate-600 text-sm mt-3 transition-colors"
                >
                  ← Re-enter PIN
                </button>
              )}
            </>
          )}
        </div>

        {!isSetup && (
          <p className="text-center text-slate-400 text-sm mt-6">
            Remembered your PIN?{' '}
            <Link to="/login" className="text-amber-500 hover:text-amber-400 font-semibold transition-colors">
              Sign in
            </Link>
          </p>
        )}
      </div>

      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
    </div>
  );
}
