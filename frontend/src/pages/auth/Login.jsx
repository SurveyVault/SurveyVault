// /**
//  * Login.jsx
//  *
//  * Normal login — Phone + 4-digit PIN only.
//  * NO OTP. NO reCAPTCHA. NO Firebase Phone Auth.
//  *
//  * Flow:
//  *   1. User enters phone number
//  *   2. User taps digits on PIN keypad
//  *   3. signInWithPIN() → Firebase Auth (email/password with hashed PIN)
//  *   4. Redirect to dashboard
//  */

// import { useState, useEffect } from 'react';
// import { useNavigate, Link, useLocation } from 'react-router-dom';
// import { signInAnonymously } from 'firebase/auth';
// import { doc, setDoc, collection, query, where, getDocs, deleteDoc } from 'firebase/firestore';
// import { Shield, Clock, CheckCircle2, Fingerprint, Map as MapIcon, X, Info, Eye, EyeOff, Mail, MessageSquare, KeyRound, Smartphone } from 'lucide-react';
// import { auth, db } from '../../services/firebase';
// import { signInWithPIN, hashPIN, validatePhoneExists, getUserDataByAuthUser, verifyOTP, verifyEmailOTPApi, getVerifier } from '../../services/authService';
// import useAuth from '../../hooks/useAuth';
// import AdminProfileModal from '../../components/common/AdminProfileModal';
// import BiometricService from '../../services/BiometricService';
// import { Preferences } from '@capacitor/preferences';
// import BrandLogo from '../../components/common/BrandLogo';
// import { sendWelcomeEmail } from '../../services/emailService';
// import PinInput from '../../components/common/PinInput';
// import SEOHead from '../../components/common/SEOHead';

// function AppLock({ onUnlock }) {
//   console.log('[TRACE] AppLock: Mounting');
//   const { user, logout } = useAuth();
//   const [pin, setPin] = useState('');
//   const [showPin, setShowPin] = useState(false);
//   const [error, setError] = useState('');
//   const [loading, setLoading] = useState(false);

//   useEffect(() => {
//     // Try biometric immediately
//     const tryBio = async () => {
//       console.log('[TRACE] AppLock: Checking biometrics');
//       const enabled = await BiometricService.isEnabled();
//       if (enabled) {
//         try {
//           console.log('[TRACE] AppLock: Attempting biometric auth');
//           const creds = await BiometricService.authenticate();
//           if (creds) {
//             console.log('[TRACE] AppLock: Biometric auth success');
//             onUnlock();
//           }
//         } catch (e) {
//           console.error('[TRACE] AppLock: Biometric auth error', e);
//         }
//       }
//     };
//     tryBio();
//   }, []);



//   const handlePINKey = (key) => {
//     setError('');
//     if (key === '⌫') setPin(p => p.slice(0, -1));
//     else if (pin.length < 4) {
//       const next = pin + key;
//       setPin(next);
//       if (next.length === 4) verify(next);
//     }
//   };

//   const verify = async (val) => {
//     if (loading) return;
//     console.log('[TRACE] AppLock verify: PIN length =', val.length);
//     setLoading(true);
//     setError('');

//     try {
//       // INSTAGRAM-STYLE INSTANT OFFLINE VERIFICATION
//       // We check the PIN instantly and locally without network requests.
//       if ((user?.pinHash || user?.pin_hash) && user?.phone) {
//         console.log('[TRACE] AppLock verify: Performing offline hash check');
//         // We have the user's PIN hash stored securely from their initial login
//         const enteredHash = await hashPIN(user.phone, val);
//         const hashToMatch = user.pinHash || user.pin_hash;

//         if (enteredHash === hashToMatch) {
//           console.log('[TRACE] AppLock verify: Offline check SUCCESS');
//           onUnlock();
//           return;
//         } else {
//           console.log('[TRACE] AppLock verify: Offline check FAIL, attempting online fallback...');
//           // Offline check failed (could be salt mismatch). Attempt true Firebase Auth online!
//           try {
//             await signInWithPIN(user.phone, val);
//             console.log('[TRACE] AppLock verify: Online fallback SUCCESS');
//             onUnlock();
//             return;
//           } catch (onlineErr) {
//             console.log('[TRACE] AppLock verify: Online fallback FAIL', onlineErr);
//             setError('Invalid PIN');
//             setPin('');
//             setLoading(false);
//             return;
//           }
//         }
//       }

//       console.log('[TRACE] AppLock verify: No pinHash/phone found, falling back to instant unlock');
//       // Fallback: If user is logged in but doesn't have a pinHash (e.g., Google Sign-In)
//       // or legacy users before pinHash was added to the profile, we trust the device lock.
//       // They don't have a PIN to verify against anyway.
//       onUnlock();

//     } catch (e) {
//       console.error('[TRACE] AppLock verify: Error:', e);
//       setError('Invalid PIN');
//       setPin('');
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center p-6">
//       <div className="w-full max-w-xs space-y-8 text-center">
//         <div className="flex flex-col items-center gap-3">
//           <img src="/logo.png" alt="SurveyVault" className="w-16 h-16 object-contain drop-shadow-xl rounded-2xl" />
//           <div className="flex flex-col items-center text-center">
//             <div className="text-2xl font-bold font-sora leading-none flex items-center tracking-tight mb-1">
//               <span className="text-[#0f172a]">Survey</span>
//               <span className="text-[#f59e0b]">Vault</span>
//             </div>
//             <p className="text-slate-500 text-sm">Enter PIN to continue</p>
//           </div>
//         </div>

//         <div className="relative mt-2 mb-4">
//           <input
//             type={showPin ? "text" : "password"}
//             inputMode="numeric"
//             pattern="[0-9]*"
//             value={pin}
//             onChange={(e) => {
//               const val = e.target.value.replace(/\D/g, '').slice(0, 4);
//               setPin(val);
//               setError('');
//               if (val.length === 4) verify(val);
//             }}
//             placeholder="Enter 4-digit PIN"
//             className="w-full h-14 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold tracking-[0.2em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all pr-12"
//             disabled={loading}
//             autoFocus
//           />
//           <button
//             type="button"
//             onClick={() => setShowPin(!showPin)}
//             className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-500 transition-colors"
//           >
//             {showPin ? <EyeOff size={22} /> : <Eye size={22} />}
//           </button>
//         </div>

//         {error && <p className="text-red-500 text-xs font-bold -mt-4">{error}</p>}

//         <div className="flex flex-col gap-5 pt-2">
//           <button onClick={async () => {
//             console.log('[TRACE] AppLock: Biometric button clicked');
//             const creds = await BiometricService.authenticate();
//             if (creds) {
//               console.log('[TRACE] AppLock: Manual biometric auth success');
//               onUnlock();
//             }
//           }} className="flex items-center justify-center gap-2 text-primary font-bold text-sm mx-auto hover:text-amber-600 transition-colors">
//             <Fingerprint size={20} /> Use Biometrics
//           </button>

//           <button
//             onClick={async () => {
//               if (logout) {
//                 await logout();
//                 window.location.reload();
//               } else {
//                 sessionStorage.removeItem('sv_user');
//                 sessionStorage.removeItem('sv_last_unlocked');
//                 window.location.reload();
//               }
//             }}
//             className="text-slate-600 hover:text-red-600 text-sm font-bold underline underline-offset-4 transition-colors"
//           >
//             Forgot PIN? (Log out)
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

// // ─────────────────────────────────────────────────────────────────────────────
// // Main Login Component
// // ─────────────────────────────────────────────────────────────────────────────
// export { AppLock };
// export default function Login() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const pinReset = location.state?.pinReset === true;

//   const [identifier, setIdentifier] = useState('');
//   const [authData, setAuthData] = useState(null);
//   const [pin, setPin] = useState('');
//   const [showPin, setShowPin] = useState(false);
//   const [otp, setOtp] = useState('');
//   const [step, setStep] = useState('phone'); // 'phone' | 'method-selection' | 'pin' | 'sms-otp' | 'email-otp'
//   const [loading, setLoading] = useState(false);
//   const [loadingMethod, setLoadingMethod] = useState('');
//   const [checkingAuth, setCheckingAuth] = useState(true);
//   const [error, setError] = useState('');
//   const [showAdminModal, setShowAdminModal] = useState(false);
//   const [biometricAvailable, setBiometricAvailable] = useState(false);
//   const [biometricEnabled, setBiometricEnabled] = useState(false);
//   const [showBioPrompt, setShowBioPrompt] = useState(false);
//   const [lastLoggedInUser, setLastLoggedInUser] = useState(null);

//   // ── Auto-redirect if already logged in ───────────────────────────────────
//   const { isAuthenticated, user: authUser, sendPhoneOTP, sendEmailOTP, loginWithSMSOTP, loginWithEmailOTP } = useAuth();

//   useEffect(() => {
//     if (isAuthenticated && authUser) {
//       const plan = new URLSearchParams(window.location.search).get('plan');
//       const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
//       const role = authUser.role;
//       if (role === 'admin') navigate('/admin/dashboard', { replace: true });
//       else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
//       else navigate(`/client/dashboard${suffix}`, { replace: true });
//     } else {
//       setCheckingAuth(false);
//     }
//   }, [isAuthenticated, authUser, navigate]);

//   // Check biometric availability
//   useEffect(() => {
//     const checkBiometric = async () => {
//       const available = await BiometricService.isAvailable();
//       setBiometricAvailable(available);
//       if (available) {
//         const enabled = await BiometricService.isEnabled();
//         setBiometricEnabled(enabled);
//       }
//     };
//     checkBiometric();
//   }, []);

//   // WebOTP API Integration
//   useEffect(() => {
//     if (step === 'sms-otp' && 'OTPCredential' in window) {
//       const ac = new AbortController();
//       navigator.credentials.get({
//         otp: { transport: ['sms'] },
//         signal: ac.signal
//       }).then(otpCode => {
//         if (otpCode && otpCode.code) {
//           const digits = otpCode.code.slice(0, 6);
//           setOtp(digits);
//           handleOtpChange(digits, 'sms');
//         }
//       }).catch(err => {
//         console.log('WebOTP error:', err);
//       });
//       return () => ac.abort();
//     }
//   }, [step]);



//   const getClientRedirect = () => {
//     const plan = new URLSearchParams(window.location.search).get('plan');
//     return plan ? `/client/dashboard?plan=${encodeURIComponent(plan)}` : '/client/dashboard';
//   };

//   const handleBiometricLogin = async () => {
//     setError('');
//     setLoading(true);
//     try {
//       const creds = await BiometricService.authenticate();
//       if (creds && creds.identifier && creds.pin) {
//         setIdentifier(creds.identifier);
//         await handlePINLogin(creds.pin, creds.identifier);
//       }
//     } catch (err) {
//       setError('Biometric authentication failed or cancelled.');
//       setLoading(false);
//     }
//   };

//   // We want to format the phone nicely if it's purely digits, but allow generic text for email.
//   const handleIdentifierChange = (e) => {
//     setError('');
//     const val = e.target.value;
//     // If they start typing a number, restrict to 10 digits
//     if (/^\d*$/.test(val) && val.length > 0) {
//       setIdentifier(val.slice(0, 10));
//     } else {
//       setIdentifier(val);
//     }
//   };

//   // ── Step 1: Validate identifier exists ─────────────────────────────────────────
//   const handlePhoneSubmit = async (e) => {
//     e.preventDefault();
//     setError('');

//     // If it's a number, ensure 10 digits
//     if (/^\d+$/.test(identifier) && identifier.length !== 10) {
//       return setError('Enter a valid 10-digit mobile number.');
//     }
//     if (!identifier.trim()) return setError('Please enter your email or mobile number.');
//     setLoading(true);

//     try {
//       const authData = await validatePhoneExists(identifier);

//       // auth_users stores a boolean `has_pin` flag (never the credential itself).
//       // Legacy documents may still carry `pin_hash`, so fall back to that.
//       const pinIsSet = authData.has_pin !== undefined ? authData.has_pin : !!authData.pin_hash;
//       if (!pinIsSet) {
//         navigate('/forgot-password', { state: { isSetup: true, identifier: identifier } });
//         return;
//       }

//       setAuthData(authData);
//       setStep('method-selection');
//     } catch (err) {
//       // If phone not found in auth_users, check if it belongs to a Google user
//       // whose onboarding didn't fully complete (auth_users doc wasn't created)
//       if (err.message.includes('No account found') && /^\d{10}$/.test(identifier)) {
//         try {
//           const { collection, query, where, getDocs } = await import('firebase/firestore');
//           const q = query(collection(db, 'users'), where('phone', '==', identifier));
//           const snap = await getDocs(q);
//           if (!snap.empty) {
//             setError('This phone number is registered but account setup is incomplete. Please contact support.');
//             setLoading(false);
//             return;
//           }
//         } catch (innerErr) {
//           console.warn('[Login] Fallback users query failed:', innerErr);
//         }
//       }
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Step 2: Authenticate with PIN ────────────────────────────────────────
//   const handlePINLogin = async (pinValue, customIdentifier = null) => {
//     const loginId = customIdentifier || identifier;
//     setError('');
//     setLoading(true);
//     try {
//       const fbUser = await signInWithPIN(loginId, pinValue);
//       const userData = await getUserDataByAuthUser(fbUser);

//       if (!userData) throw new Error('Account setup incomplete. Please sign up again.');

//       sessionStorage.setItem('sv_user', JSON.stringify({ ...userData, uid: fbUser.uid }));

//       // Biometric Prompt Logic for Existing Users
//       const isBioEnabled = await BiometricService.isEnabled();
//       const skipPrompt = await Preferences.get({ key: 'skip_bio_prompt' });

//       if (biometricAvailable && !isBioEnabled && skipPrompt.value !== 'true') {
//         setLastLoggedInUser({ ...userData, pin: pinValue });
//         setShowBioPrompt(true);
//         setLoading(false);
//       } else {
//         navigate(userData.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
//       }
//     } catch (err) {
//       if (err.message === 'NEEDS_PIN_SETUP') {
//         setError('PIN not set up. Please click "Forgot PIN?" below to create one.');
//       } else {
//         setError(err.message || 'Incorrect PIN. Please try again.');
//       }
//       setPin('');
//       setLoading(false);
//     }
//   };

//   // ── Handlers for Method Selection ──────────────────────────────────────────
//   const handleSelectPIN = () => {
//     setStep('pin');
//   };

//   const handleSelectSMSOTP = async () => {
//     setError(''); setLoading(true); setLoadingMethod('sms');
//     const success = await sendPhoneOTP(authData.phone);
//     setLoading(false); setLoadingMethod('');
//     if (success) {
//       setStep('sms-otp');
//     }
//   };

//   const handleSelectEmailOTP = async () => {
//     setError(''); setLoading(true); setLoadingMethod('email');
//     const success = await sendEmailOTP(authData.email);
//     setLoading(false); setLoadingMethod('');
//     if (success) {
//       setStep('email-otp');
//     }
//   };

//   const handleOtpChange = (newOtp, method) => {
//     setOtp(newOtp);
//     setError('');
//     if (newOtp.length === 6) {
//       if (method === 'sms') handleSMSOTPLogin(newOtp);
//       else handleEmailOTPLogin(newOtp);
//     }
//   };

//   const handleSMSOTPLogin = async (otpValue) => {
//     setError(''); setLoading(true);
//     const res = await loginWithSMSOTP(otpValue);
//     if (res.success) {
//       // OTP logins skip biometric prompt because PIN is not provided
//       navigate(res.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
//     } else {
//       setError(res.error); setOtp(''); setLoading(false);
//     }
//   };

//   const handleEmailOTPLogin = async (otpValue) => {
//     setError(''); setLoading(true);
//     const res = await loginWithEmailOTP(authData.email, otpValue);
//     if (res.success) {
//       navigate(res.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
//     } else {
//       setError(res.error); setOtp(''); setLoading(false);
//     }
//   };

//   const handleSetupBio = async () => {
//     setLoading(true);
//     try {
//       const success = await BiometricService.saveCredentials(lastLoggedInUser.phone, lastLoggedInUser.pin);
//       if (success) {
//         navigate(lastLoggedInUser.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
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
//     navigate(lastLoggedInUser.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
//   };

//   // ── Loading screen ─────────────────────────────────────────────────────────
//   if (checkingAuth) {
//     return (
//       <div className="min-h-screen bg-slate-50 flex items-center justify-center">
//         <div className="flex flex-col items-center gap-4">
//           <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/30 animate-pulse">
//             <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
//             </svg>
//           </div>
//           <div className="w-6 h-6 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
//         </div>
//       </div>
//     );
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   return (
//     <div
//       className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto"
//       style={{ fontFamily: "'DM Sans', sans-serif" }}
//     >
//       <SEOHead title="Login | The Survey Vault" description="Sign in to your SurveyVault account." noindex />
//       {/* Left Sidebar / Quick Links — PayPoint-style cards */}
//       <div className="lg:w-[600px] w-full bg-white lg:bg-slate-50 p-6 lg:p-10 flex flex-col justify-between relative z-20 border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0 lg:min-h-screen">
//         {/* Brand */}
//         <div className="mb-8 lg:mb-0">
//           <div className="flex items-center gap-3 mb-8">
//             <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl shadow-sm" />
//             <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
//               <span className="text-slate-900">Survey</span><span className="text-amber-500">Vault</span>
//             </span>
//           </div>

//           {/* Action Cards */}
//           <div className="flex flex-col gap-4">
//             {/* Register Card */}
//             <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
//               <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
//                 <svg className="w-6 h-6 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
//               </div>
//               <div className="flex-1 min-w-0">
//                 <p className="font-bold text-slate-900 text-sm">Create an account for FREE!</p>
//                 <p className="text-xs text-slate-500 mt-0.5">Register and start managing your land surveys today.</p>
//               </div>
//               <Link to="/signup" className="shrink-0 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
//                 Register
//               </Link>
//             </div>

//             {/* Download App Card */}
//             <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
//               <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
//                 <svg className="w-6 h-6 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
//               </div>
//               <div className="flex-1 min-w-0">
//                 <p className="font-bold text-slate-900 text-sm">Download Mobile App</p>
//                 <p className="text-xs text-slate-500 mt-0.5">Get 100+ services on the go. Download it now!</p>
//               </div>
//               <a href="https://play.google.com/store/apps/details?id=com.thesurveyvault.app" target="_blank" rel="noopener noreferrer" className="shrink-0 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
//                 Download App
//               </a>
//             </div>

//             {/* Visit Website Card */}
//             <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
//               <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
//                 <svg className="w-6 h-6 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" /></svg>
//               </div>
//               <div className="flex-1 min-w-0">
//                 <p className="font-bold text-slate-900 text-sm">Visit our website</p>
//                 <p className="text-xs text-slate-500 mt-0.5">Learn more about our services and company.</p>
//               </div>
//               <a href="https://thesurveyvault.com" target="_blank" rel="noopener noreferrer" className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
//                 Visit Site
//               </a>
//             </div>
//           </div>
//         </div>

//         {/* Footer */}
//         <div className="hidden lg:block mt-8 text-[10px] text-slate-400">
//           <p>© {new Date().getFullYear()} Bharat Land Surveyors. All rights reserved.</p>
//         </div>
//       </div>

//       {/* Main Login Area */}
//       <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 relative">
//         {/* Background image */}
//         <div className="absolute inset-0 pointer-events-none z-0">
//           <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
//           <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
//         </div>

//         {/* PIN Reset success banner */}
//         {pinReset && (
//           <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm">
//             <div className="flex items-center gap-3 px-4 py-3 bg-emerald-500 text-white rounded-2xl shadow-xl shadow-emerald-500/30 animate-bounce-once">
//               <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
//               </svg>
//               <p className="text-sm font-semibold">PIN reset successfully! Please sign in with your new PIN.</p>
//             </div>
//           </div>
//         )}

//         {/* Admin avatar */}
//         <div className="absolute right-4 z-40 flex flex-col items-center" style={{ top: 'max(env(safe-area-inset-top), 3rem)' }}>
//           <button
//             onClick={() => setShowAdminModal(true)}
//             className="w-12 h-12 rounded-full border-2 border-amber-400 p-0.5 hover:scale-105 transition-transform shadow-md bg-white"
//           >
//             <img
//               src="https://ui-avatars.com/api/?name=Gade+Mahendra+Babu&background=0f172a&color=fff&size=128"
//               alt="Admin"
//               className="w-full h-full rounded-full object-cover"
//             />
//           </button>
//           <span className="text-[9px] font-bold text-slate-500 mt-1 uppercase tracking-wider whitespace-nowrap">
//             Gade Mahendra Babu
//           </span>
//         </div>

//         <div className="relative w-full max-w-sm z-10">
//           {/* Logo */}
//           <div className="flex items-center justify-center mb-8">
//             <BrandLogo />
//           </div>

//           {/* ── STEP 1: Phone entry ─────────────────────────────────────────── */}
//           {step === 'phone' && (
//             <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">

//               <div className="mb-6">
//                 <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
//                   Welcome back
//                 </h1>
//                 <p className="text-slate-500 text-sm">Sign in with your mobile number</p>
//               </div>

//               {biometricEnabled && (
//                 <button
//                   type="button"
//                   onClick={handleBiometricLogin}
//                   disabled={loading}
//                   className="w-full mb-6 bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-semibold rounded-xl py-3.5 text-sm transition-all duration-200 flex items-center justify-center gap-3 shadow-sm"
//                 >
//                   <Fingerprint className="w-5 h-5 text-amber-500" />
//                   Sign in with Biometrics
//                 </button>
//               )}

//               <form onSubmit={handlePhoneSubmit} className="space-y-5">
//                 <div>
//                   <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
//                     Email or Mobile Number
//                   </label>
//                   <div className="flex">
//                     <input
//                       id="login-identifier"
//                       type="text"
//                       value={identifier}
//                       onChange={handleIdentifierChange}
//                       placeholder="Enter email or 10-digit number"
//                       className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-base"
//                       autoComplete="username"
//                       autoFocus
//                     />
//                   </div>
//                 </div>

//                 {error && (
//                   <div className="flex items-center gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl">
//                     <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                     </svg>
//                     <p className="text-red-500 text-sm">{error}</p>
//                   </div>
//                 )}

//                 <button
//                   id="continue-btn"
//                   type="submit"
//                   disabled={loading || (!identifier.includes('@') && identifier.length !== 10) || (identifier.includes('@') && identifier.length < 5)}
//                   className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-base transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
//                 >
//                   {loading ? (
//                     <>
//                       <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
//                         <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                         <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                       </svg>
//                       Checking...
//                     </>
//                   ) : 'Continue →'}
//                 </button>
//               </form>

//               <div className="mt-6 flex flex-col items-center gap-4 text-sm font-medium">
//                 <Link to="/forgot-password" className="text-amber-500 font-bold hover:underline">
//                   Forgot PIN?
//                 </Link>
//                 <div className="text-slate-600">
//                   Don't have an account? <Link to="/signup" className="text-amber-500 font-bold hover:underline">Create account</Link>
//                 </div>
//               </div>
//             </div>
//           )}

//           {/* ── STEP 1.5: Method Selection ──────────────────────────────────────────── */}
//           {step === 'method-selection' && authData && (
//             <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
//               <div className="flex items-center gap-3 mb-6">
//                 <button onClick={() => { setStep('phone'); setError(''); }} className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors">
//                   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
//                 </button>
//                 <div>
//                   <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Choose Login Method</h1>
//                   <p className="text-slate-400 text-sm">{identifier}</p>
//                 </div>
//               </div>

//               {error && (
//                 <div className="flex items-center gap-2.5 p-3 mb-5 bg-red-50 border border-red-200 rounded-xl">
//                   <Info className="w-4 h-4 text-red-500" />
//                   <p className="text-red-600 text-sm">{error}</p>
//                 </div>
//               )}

//               <div className="flex flex-col gap-3">
//                 <button onClick={handleSelectPIN} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group">
//                   <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
//                     <KeyRound className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
//                   </div>
//                   <div>
//                     <h3 className="font-bold text-slate-900 group-hover:text-amber-900">Login with PIN</h3>
//                     <p className="text-xs text-slate-500 group-hover:text-amber-700">Use your 4-digit security PIN</p>
//                   </div>
//                 </button>

//                 {authData.phone && (
//                   <button onClick={handleSelectSMSOTP} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed">
//                     <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
//                       {loadingMethod === 'sms' ? (
//                         <svg className="w-5 h-5 text-slate-600 animate-spin" fill="none" viewBox="0 0 24 24">
//                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                         </svg>
//                       ) : (
//                         <Smartphone className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
//                       )}
//                     </div>
//                     <div>
//                       <h3 className="font-bold text-slate-900 group-hover:text-amber-900">OTP via SMS</h3>
//                       <p className="text-xs text-slate-500 group-hover:text-amber-700">
//                         {loadingMethod === 'sms' ? 'Sending...' : `Send code to ${authData.phone.replace(/.(?=.{4})/g, '*')}`}
//                       </p>
//                     </div>
//                   </button>
//                 )}

//                 {authData.email && (
//                   <button onClick={handleSelectEmailOTP} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed">
//                     <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
//                       {loadingMethod === 'email' ? (
//                         <svg className="w-5 h-5 text-slate-600 animate-spin" fill="none" viewBox="0 0 24 24">
//                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                         </svg>
//                       ) : (
//                         <Mail className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
//                       )}
//                     </div>
//                     <div>
//                       <h3 className="font-bold text-slate-900 group-hover:text-amber-900">OTP via Email</h3>
//                       <p className="text-xs text-slate-500 group-hover:text-amber-700">
//                         {loadingMethod === 'email' ? 'Sending...' : `Send code to ${authData.email.split('@')[0].slice(0, 3)}***@${authData.email.split('@')[1]}`}
//                       </p>
//                     </div>
//                   </button>
//                 )}
//               </div>

//               <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />

//               {loading && loadingMethod && (
//                 <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-xl">
//                   <svg className="w-10 h-10 animate-spin text-amber-500 mb-2" fill="none" viewBox="0 0 24 24">
//                     <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                     <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
//                   </svg>
//                   <p className="text-amber-700 font-bold text-sm">Loading...</p>
//                 </div>
//               )}
//             </div>
//           )}

//           {/* ── STEP 2: PIN keypad ──────────────────────────────────────────── */}
//           {step === 'pin' && (
//             <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
//               {/* Header */}
//               <div className="flex items-center gap-3 mb-6">
//                 <button
//                   onClick={() => { setStep('method-selection'); setPin(''); setError(''); }}
//                   className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
//                 >
//                   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
//                   </svg>
//                 </button>
//                 <div>
//                   <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>
//                     Enter PIN
//                   </h1>
//                   <p className="text-slate-400 text-sm">{identifier}</p>
//                 </div>
//               </div>

//               {/* Lock icon */}
//               <div className="flex justify-center mb-4">
//                 <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${pin.length === 4 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
//                   <svg className={`w-7 h-7 transition-colors ${pin.length === 4 ? 'text-amber-500' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={pin.length === 4 ? "M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" : "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zM10 9a2 2 0 114 0v1H10V9z"} />
//                   </svg>
//                 </div>
//               </div>

//               {/* PIN Input */}
//               <div className="relative mt-2 mb-4">
//                 <input
//                   type={showPin ? "text" : "password"}
//                   inputMode="numeric"
//                   pattern="[0-9]*"
//                   value={pin}
//                   onChange={(e) => {
//                     const val = e.target.value.replace(/\D/g, '').slice(0, 4);
//                     setPin(val);
//                     setError('');
//                     if (val.length === 4) {
//                       handlePINLogin(val);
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
//                   {showPin ? <EyeOff size={22} /> : <Eye size={22} />}
//                 </button>
//               </div>

//               {/* Error */}
//               {error && (
//                 <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
//                   <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                   </svg>
//                   <p className="text-red-500 text-sm">{error}</p>
//                 </div>
//               )}

//               {/* Loader */}
//               {loading && (
//                 <div className="flex items-center justify-center py-6">
//                   <div className="flex flex-col items-center gap-3">
//                     <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
//                     <p className="text-slate-400 text-sm">Signing in...</p>
//                   </div>
//                 </div>
//               )}

//               {/* Forgot PIN & Recover Account */}
//               <div className="flex flex-col items-center gap-3 mt-5">
//                 <Link
//                   to="/forgot-password"
//                   className="text-amber-500 hover:text-amber-400 text-sm font-medium transition-colors"
//                 >
//                   Forgot PIN?
//                 </Link>
//                 <div className="w-full h-px bg-slate-100" />
//                 <Link
//                   to="/recover-account"
//                   className="text-slate-400 hover:text-slate-600 text-xs font-medium transition-colors"
//                 >
//                   Lost your phone number? Recover with Email
//                 </Link>
//               </div>
//             </div>
//           )}

//           {/* ── STEP 3: SMS OTP ────────────────────────────────────────────── */}
//           {step === 'sms-otp' && (
//             <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
//               <div className="flex items-center gap-3 mb-6">
//                 <button
//                   onClick={() => { setStep('method-selection'); setOtp(''); setError(''); }}
//                   className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
//                 >
//                   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
//                 </button>
//                 <div>
//                   <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Enter SMS OTP</h1>
//                   <p className="text-slate-400 text-sm">Sent to {authData?.phone}</p>
//                 </div>
//               </div>

//               <div className="flex justify-center mb-4">
//                 <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${otp.length === 6 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
//                   <Smartphone className={`w-7 h-7 transition-colors ${otp.length === 6 ? 'text-amber-500' : 'text-slate-400'}`} />
//                 </div>
//               </div>

//               <PinInput value={otp} onChange={(val) => handleOtpChange(val, 'sms')} disabled={loading} maxLength={6} placeholder="••••••" autoComplete="one-time-code" isOtp={true} />

//               {error && (
//                 <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
//                   <Info className="w-4 h-4 text-red-500 flex-shrink-0" />
//                   <p className="text-red-500 text-sm">{error}</p>
//                 </div>
//               )}

//               <div className="mt-5">
//                 {loading && (
//                   <div className="flex items-center justify-center py-10">
//                     <div className="flex flex-col items-center gap-3">
//                       <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
//                       <p className="text-slate-400 text-sm">Verifying OTP...</p>
//                     </div>
//                   </div>
//                 )}
//               </div>
//             </div>
//           )}

//           {/* ── STEP 4: Email OTP ──────────────────────────────────────────── */}
//           {step === 'email-otp' && (
//             <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
//               <div className="flex items-center gap-3 mb-6">
//                 <button
//                   onClick={() => { setStep('method-selection'); setOtp(''); setError(''); }}
//                   className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
//                 >
//                   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
//                 </button>
//                 <div>
//                   <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Enter Email OTP</h1>
//                   <p className="text-slate-400 text-sm">Sent to {authData?.email}</p>
//                 </div>
//               </div>

//               <div className="flex justify-center mb-4">
//                 <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${otp.length === 6 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
//                   <Mail className={`w-7 h-7 transition-colors ${otp.length === 6 ? 'text-amber-500' : 'text-slate-400'}`} />
//                 </div>
//               </div>

//               <PinInput value={otp} onChange={(val) => handleOtpChange(val, 'email')} disabled={loading} maxLength={6} placeholder="••••••" autoComplete="one-time-code" isOtp={true} />

//               {error && (
//                 <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
//                   <Info className="w-4 h-4 text-red-500 flex-shrink-0" />
//                   <p className="text-red-500 text-sm">{error}</p>
//                 </div>
//               )}

//               <div className="mt-5">
//                 {loading && (
//                   <div className="flex items-center justify-center py-10">
//                     <div className="flex flex-col items-center gap-3">
//                       <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
//                       <p className="text-slate-400 text-sm">Verifying OTP...</p>
//                     </div>
//                   </div>
//                 )}
//               </div>
//             </div>
//           )}
//         </div>

//         {/* Trust Icons (Bottom) */}
//         <div className="relative z-10 w-full max-w-sm mt-12 grid grid-cols-3 gap-2">
//           <div className="flex flex-col items-center text-center">
//             <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
//               <Shield className="w-5 h-5 text-amber-500" />
//             </div>
//             <span className="text-[10px] font-bold text-slate-600 leading-tight">Secure<br />& Reliable</span>
//           </div>
//           <div className="flex flex-col items-center text-center">
//             <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
//               <Clock className="w-5 h-5 text-amber-500" />
//             </div>
//             <span className="text-[10px] font-bold text-slate-600 leading-tight">Real-time<br />Tracking</span>
//           </div>
//           <div className="flex flex-col items-center text-center">
//             <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
//               <CheckCircle2 className="w-5 h-5 text-amber-500" />
//             </div>
//             <span className="text-[10px] font-bold text-slate-600 leading-tight">Accurate<br />Deliverables</span>
//           </div>
//         </div>

//         {/* Footer Links */}
//         <div className="relative z-10 flex flex-col items-center mt-10 gap-4 mb-4">
//           <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
//             <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
//             <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
//             <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
//           </div>
//         </div>

//         {/* Admin Profile Modal */}
//         {showAdminModal && (
//           <AdminProfileModal onClose={() => setShowAdminModal(false)} />
//         )}

//         {/* Biometric Prompt Modal */}
//         {showBioPrompt && (
//           <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
//             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
//               <div className="p-8 text-center">
//                 <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-100">
//                   <Fingerprint size={40} className="text-amber-500" />
//                 </div>
//                 <h2 className="text-2xl font-bold text-slate-900 mb-2 font-sora">Enable Biometrics?</h2>
//                 <p className="text-slate-500 text-sm leading-relaxed mb-8">
//                   Log in faster next time using your fingerprint or face ID.
//                 </p>

//                 <div className="space-y-3">
//                   <button
//                     onClick={handleSetupBio}
//                     disabled={loading}
//                     className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
//                   >
//                     {loading ? 'Setting up...' : 'Enable Biometrics'}
//                   </button>
//                   <button
//                     onClick={() => handleSkipBio(false)}
//                     className="w-full py-3.5 text-slate-500 font-bold hover:bg-slate-50 rounded-2xl transition-all"
//                   >
//                     Not now
//                   </button>
//                   <button
//                     onClick={() => handleSkipBio(true)}
//                     className="w-full py-2 text-slate-400 text-xs font-semibold hover:text-slate-600 transition-colors"
//                   >
//                     Don't ask again
//                   </button>
//                 </div>
//               </div>
//             </div>
//           </div>
//         )}

//         <link rel="preconnect" href="https://fonts.googleapis.com" />
//         <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
//       </div>
//     </div>
//   );
// }




























/**
 * Login.jsx
 *
 * Normal login — Phone + 4-digit PIN only.
 * NO OTP. NO reCAPTCHA. NO Firebase Phone Auth.
 *
 * Flow:
 *   1. User enters phone number
 *   2. User taps digits on PIN keypad
 *   3. signInWithPIN() → Firebase Auth (email/password with hashed PIN)
 *   4. Redirect to dashboard
 */

import { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { signInAnonymously } from 'firebase/auth';
import { doc, setDoc, collection, query, where, getDocs, deleteDoc } from 'firebase/firestore';
import { Shield, Clock, CheckCircle2, Fingerprint, Map as MapIcon, X, Info, Eye, EyeOff, Mail, MessageSquare, KeyRound, Smartphone } from 'lucide-react';
import { auth, db } from '../../services/firebase';
import { signInWithPIN, hashPIN, validatePhoneExists, getUserDataByAuthUser, verifyOTP, verifyEmailOTPApi, getVerifier } from '../../services/authService';
import useAuth from '../../hooks/useAuth';
import AdminProfileModal from '../../components/common/AdminProfileModal';
import BiometricService from '../../services/BiometricService';
import { Preferences } from '@capacitor/preferences';
import BrandLogo from '../../components/common/BrandLogo';
import { sendWelcomeEmail } from '../../services/emailService';
import PinInput from '../../components/common/PinInput';
import SEOHead from '../../components/common/SEOHead';

function AppLock({ onUnlock }) {
  console.log('[TRACE] AppLock: Mounting');
  const { user, logout } = useAuth();
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Try biometric immediately
    const tryBio = async () => {
      console.log('[TRACE] AppLock: Checking biometrics');
      const enabled = await BiometricService.isEnabled();
      if (enabled) {
        try {
          console.log('[TRACE] AppLock: Attempting biometric auth');
          const creds = await BiometricService.authenticate();
          if (creds) {
            console.log('[TRACE] AppLock: Biometric auth success');
            onUnlock();
          }
        } catch (e) {
          console.error('[TRACE] AppLock: Biometric auth error', e);
        }
      }
    };
    tryBio();
  }, []);

  const handlePINKey = (key) => {
    setError('');
    if (key === '⌫') setPin(p => p.slice(0, -1));
    else if (pin.length < 4) {
      const next = pin + key;
      setPin(next);
      if (next.length === 4) verify(next);
    }
  };

  const verify = async (val) => {
    if (loading) return;
    console.log('[TRACE] AppLock verify: PIN length =', val.length);
    setLoading(true);
    setError('');

    try {
      // INSTAGRAM-STYLE INSTANT OFFLINE VERIFICATION
      if ((user?.pinHash || user?.pin_hash) && user?.phone) {
        console.log('[TRACE] AppLock verify: Performing offline hash check');
        const enteredHash = await hashPIN(user.phone, val);
        const hashToMatch = user.pinHash || user.pin_hash;

        if (enteredHash === hashToMatch) {
          console.log('[TRACE] AppLock verify: Offline check SUCCESS');
          onUnlock();
          return;
        } else {
          console.log('[TRACE] AppLock verify: Offline check FAIL, attempting online fallback...');
          try {
            await signInWithPIN(user.phone, val);
            console.log('[TRACE] AppLock verify: Online fallback SUCCESS');
            onUnlock();
            return;
          } catch (onlineErr) {
            console.log('[TRACE] AppLock verify: Online fallback FAIL', onlineErr);
            setError('Invalid PIN');
            setPin('');
            setLoading(false);
            return;
          }
        }
      }

      console.log('[TRACE] AppLock verify: No pinHash/phone found, falling back to instant unlock');
      onUnlock();

    } catch (e) {
      console.error('[TRACE] AppLock verify: Error:', e);
      setError('Invalid PIN');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xs space-y-8 text-center">
        <div className="flex flex-col items-center gap-3">
          <img src="/logo.png" alt="SurveyVault" className="w-16 h-16 object-contain drop-shadow-xl rounded-2xl" />
          <div className="flex flex-col items-center text-center">
            <div className="text-2xl font-bold font-sora leading-none flex items-center tracking-tight mb-1">
              <span className="text-[#0f172a]">Survey</span>
              <span className="text-[#f59e0b]">Vault</span>
            </div>
            <p className="text-slate-500 text-sm">Enter PIN to continue</p>
          </div>
        </div>

        <div className="relative mt-2 mb-4">
          <input
            type={showPin ? "text" : "password"}
            inputMode="numeric"
            pattern="[0-9]*"
            value={pin}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(val);
              setError('');
              if (val.length === 4) verify(val);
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
            {showPin ? <EyeOff size={22} /> : <Eye size={22} />}
          </button>
        </div>

        {error && <p className="text-red-500 text-xs font-bold -mt-4">{error}</p>}

        <div className="flex flex-col gap-5 pt-2">
          <button onClick={async () => {
            console.log('[TRACE] AppLock: Biometric button clicked');
            const creds = await BiometricService.authenticate();
            if (creds) {
              console.log('[TRACE] AppLock: Manual biometric auth success');
              onUnlock();
            }
          }} className="flex items-center justify-center gap-2 text-primary font-bold text-sm mx-auto hover:text-amber-600 transition-colors">
            <Fingerprint size={20} /> Use Biometrics
          </button>

          <button
            onClick={async () => {
              if (logout) {
                await logout();
                window.location.reload();
              } else {
                sessionStorage.removeItem('sv_user');
                sessionStorage.removeItem('sv_last_unlocked');
                window.location.reload();
              }
            }}
            className="text-slate-600 hover:text-red-600 text-sm font-bold underline underline-offset-4 transition-colors"
          >
            Forgot PIN? (Log out)
          </button>
        </div>
      </div>
    </div>
  );
}

export { AppLock };
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const pinReset = location.state?.pinReset === true;

  const [identifier, setIdentifier] = useState('');
  const [authData, setAuthData] = useState(null);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('phone'); // 'phone' | 'method-selection' | 'pin' | 'sms-otp' | 'email-otp'
  const [loading, setLoading] = useState(false);
  const [loadingMethod, setLoadingMethod] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState('');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [showBioPrompt, setShowBioPrompt] = useState(false);
  const [lastLoggedInUser, setLastLoggedInUser] = useState(null);

  const { isAuthenticated, user: authUser, sendPhoneOTP, sendEmailOTP, loginWithSMSOTP, loginWithEmailOTP } = useAuth();

  useEffect(() => {
    if (isAuthenticated && authUser) {
      const plan = new URLSearchParams(window.location.search).get('plan');
      const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
      const role = authUser.role;
      if (role === 'admin') navigate('/admin/dashboard', { replace: true });
      else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
      else navigate(`/client/dashboard${suffix}`, { replace: true });
    } else {
      setCheckingAuth(false);
    }
  }, [isAuthenticated, authUser, navigate]);

  useEffect(() => {
    const checkBiometric = async () => {
      const available = await BiometricService.isAvailable();
      setBiometricAvailable(available);
      if (available) {
        const enabled = await BiometricService.isEnabled();
        setBiometricEnabled(enabled);
      }
    };
    checkBiometric();
  }, []);

  // WebOTP block REMOVED

  const getClientRedirect = () => {
    const plan = new URLSearchParams(window.location.search).get('plan');
    return plan ? `/client/dashboard?plan=${encodeURIComponent(plan)}` : '/client/dashboard';
  };

  const handleBiometricLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const creds = await BiometricService.authenticate();
      if (creds && creds.identifier && creds.pin) {
        setIdentifier(creds.identifier);
        await handlePINLogin(creds.pin, creds.identifier);
      }
    } catch (err) {
      setError('Biometric authentication failed or cancelled.');
      setLoading(false);
    }
  };

  const handleIdentifierChange = (e) => {
    setError('');
    const val = e.target.value;
    if (/^\d*$/.test(val) && val.length > 0) {
      setIdentifier(val.slice(0, 10));
    } else {
      setIdentifier(val);
    }
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (/^\d+$/.test(identifier) && identifier.length !== 10) {
      return setError('Enter a valid 10-digit mobile number.');
    }
    if (!identifier.trim()) return setError('Please enter your email or mobile number.');
    setLoading(true);

    try {
      const authData = await validatePhoneExists(identifier);

      const pinIsSet = authData.has_pin !== undefined ? authData.has_pin : !!authData.pin_hash;
      if (!pinIsSet) {
        navigate('/forgot-password', { state: { isSetup: true, identifier: identifier } });
        return;
      }

      setAuthData(authData);
      setStep('method-selection');
    } catch (err) {
      if (err.message.includes('No account found') && /^\d{10}$/.test(identifier)) {
        try {
          const { collection, query, where, getDocs } = await import('firebase/firestore');
          const q = query(collection(db, 'users'), where('phone', '==', identifier));
          const snap = await getDocs(q);
          if (!snap.empty) {
            setError('This phone number is registered but account setup is incomplete. Please contact support.');
            setLoading(false);
            return;
          }
        } catch (innerErr) {
          console.warn('[Login] Fallback users query failed:', innerErr);
        }
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePINLogin = async (pinValue, customIdentifier = null) => {
    const loginId = customIdentifier || identifier;
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInWithPIN(loginId, pinValue);
      const userData = await getUserDataByAuthUser(fbUser);

      if (!userData) throw new Error('Account setup incomplete. Please sign up again.');

      sessionStorage.setItem('sv_user', JSON.stringify({ ...userData, uid: fbUser.uid }));

      const isBioEnabled = await BiometricService.isEnabled();
      const skipPrompt = await Preferences.get({ key: 'skip_bio_prompt' });

      if (biometricAvailable && !isBioEnabled && skipPrompt.value !== 'true') {
        setLastLoggedInUser({ ...userData, pin: pinValue });
        setShowBioPrompt(true);
        setLoading(false);
      } else {
        navigate(userData.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
      }
    } catch (err) {
      if (err.message === 'NEEDS_PIN_SETUP') {
        setError('PIN not set up. Please click "Forgot PIN?" below to create one.');
      } else {
        setError(err.message || 'Incorrect PIN. Please try again.');
      }
      setPin('');
      setLoading(false);
    }
  };

  const handleSelectPIN = () => {
    setStep('pin');
  };

  const handleSelectSMSOTP = async () => {
    setError(''); setLoading(true); setLoadingMethod('sms');
    const success = await sendPhoneOTP(authData.phone);
    setLoading(false); setLoadingMethod('');
    if (success) {
      setStep('sms-otp');
    }
  };

  const handleSelectEmailOTP = async () => {
    setError(''); setLoading(true); setLoadingMethod('email');
    const success = await sendEmailOTP(authData.email);
    setLoading(false); setLoadingMethod('');
    if (success) {
      setStep('email-otp');
    }
  };

  const handleOtpChange = (newOtp, method) => {
    setOtp(newOtp);
    setError('');
    if (newOtp.length === 6) {
      if (method === 'sms') handleSMSOTPLogin(newOtp);
      else handleEmailOTPLogin(newOtp);
    }
  };

  const handleSMSOTPLogin = async (otpValue) => {
    setError(''); setLoading(true);
    const res = await loginWithSMSOTP(otpValue);
    if (res.success) {
      navigate(res.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
    } else {
      setError(res.error); setOtp(''); setLoading(false);
    }
  };

  const handleEmailOTPLogin = async (otpValue) => {
    setError(''); setLoading(true);
    const res = await loginWithEmailOTP(authData.email, otpValue);
    if (res.success) {
      navigate(res.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
    } else {
      setError(res.error); setOtp(''); setLoading(false);
    }
  };

  const handleSetupBio = async () => {
    setLoading(true);
    try {
      const success = await BiometricService.saveCredentials(lastLoggedInUser.phone, lastLoggedInUser.pin);
      if (success) {
        navigate(lastLoggedInUser.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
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
    navigate(lastLoggedInUser.role === 'admin' ? '/admin/dashboard' : getClientRedirect(), { replace: true });
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/30 animate-pulse">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
          </div>
          <div className="w-6 h-6 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col lg:flex-row relative overflow-x-hidden overflow-y-auto"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <SEOHead title="Login | The Survey Vault" description="Sign in to your SurveyVault account." noindex />
      {/* Left Sidebar */}
      <div className="lg:w-[600px] w-full bg-white lg:bg-slate-50 p-6 lg:p-10 flex flex-col justify-between relative z-20 border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0 lg:min-h-screen">
        <div className="mb-8 lg:mb-0">
          <div className="flex items-center gap-3 mb-8">
            <img src="/logo.png" alt="SurveyVault" className="w-10 h-10 object-contain rounded-xl shadow-sm" />
            <span className="text-xl font-extrabold tracking-tight font-sora leading-none">
              <span className="text-slate-900">Survey</span><span className="text-amber-500">Vault</span>
            </span>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-900 text-sm">Create an account for FREE!</p>
                <p className="text-xs text-slate-500 mt-0.5">Register and start managing your land surveys today.</p>
              </div>
              <Link to="/signup" className="shrink-0 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
                Register
              </Link>
            </div>

            <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-900 text-sm">Download Mobile App</p>
                <p className="text-xs text-slate-500 mt-0.5">Get 100+ services on the go. Download it now!</p>
              </div>
              <a href="https://play.google.com/store/apps/details?id=com.thesurveyvault.app" target="_blank" rel="noopener noreferrer" className="shrink-0 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
                Download App
              </a>
            </div>

            <div className="flex items-center gap-4 p-4 bg-white lg:bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" /></svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-900 text-sm">Visit our website</p>
                <p className="text-xs text-slate-500 mt-0.5">Learn more about our services and company.</p>
              </div>
              <a href="https://thesurveyvault.com" target="_blank" rel="noopener noreferrer" className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
                Visit Site
              </a>
            </div>
          </div>
        </div>

        <div className="hidden lg:block mt-8 text-[10px] text-slate-400">
          <p>© {new Date().getFullYear()} Bharat Land Surveyors. All rights reserved.</p>
        </div>
      </div>

      {/* Main Login Area */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 relative">
        <div className="absolute inset-0 pointer-events-none z-0">
          <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
        </div>

        {pinReset && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm">
            <div className="flex items-center gap-3 px-4 py-3 bg-emerald-500 text-white rounded-2xl shadow-xl shadow-emerald-500/30 animate-bounce-once">
              <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <p className="text-sm font-semibold">PIN reset successfully! Please sign in with your new PIN.</p>
            </div>
          </div>
        )}

        <div className="absolute right-4 z-40 flex flex-col items-center" style={{ top: 'max(env(safe-area-inset-top), 3rem)' }}>
          <button
            onClick={() => setShowAdminModal(true)}
            className="w-12 h-12 rounded-full border-2 border-amber-400 p-0.5 hover:scale-105 transition-transform shadow-md bg-white"
          >
            <img
              src="https://ui-avatars.com/api/?name=Gade+Mahendra+Babu&background=0f172a&color=fff&size=128"
              alt="Admin"
              className="w-full h-full rounded-full object-cover"
            />
          </button>
          <span className="text-[9px] font-bold text-slate-500 mt-1 uppercase tracking-wider whitespace-nowrap">
            Gade Mahendra Babu
          </span>
        </div>

        <div className="relative w-full max-w-sm z-10">
          <div className="flex items-center justify-center mb-8">
            <BrandLogo />
          </div>

          {step === 'phone' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
                  Welcome back
                </h1>
                <p className="text-slate-500 text-sm">Sign in with your mobile number</p>
              </div>

              {biometricEnabled && (
                <button
                  type="button"
                  onClick={handleBiometricLogin}
                  disabled={loading}
                  className="w-full mb-6 bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-semibold rounded-xl py-3.5 text-sm transition-all duration-200 flex items-center justify-center gap-3 shadow-sm"
                >
                  <Fingerprint className="w-5 h-5 text-amber-500" />
                  Sign in with Biometrics
                </button>
              )}

              <form onSubmit={handlePhoneSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Email or Mobile Number
                  </label>
                  <div className="flex">
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={handleIdentifierChange}
                      placeholder="Enter email or 10-digit number"
                      className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-base"
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-red-500 text-sm">{error}</p>
                  </div>
                )}

                <button
                  id="continue-btn"
                  type="submit"
                  disabled={loading || (!identifier.includes('@') && identifier.length !== 10) || (identifier.includes('@') && identifier.length < 5)}
                  className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-base transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
                >
                  {loading ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Checking...
                    </>
                  ) : 'Continue →'}
                </button>
              </form>

              <div className="mt-6 flex flex-col items-center gap-4 text-sm font-medium">
                <Link to="/forgot-password" className="text-amber-500 font-bold hover:underline">
                  Forgot PIN?
                </Link>
                <div className="text-slate-600">
                  Don't have an account? <Link to="/signup" className="text-amber-500 font-bold hover:underline">Create account</Link>
                </div>
              </div>
            </div>
          )}

          {step === 'method-selection' && authData && (
            <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
              <div className="flex items-center gap-3 mb-6">
                <button onClick={() => { setStep('phone'); setError(''); }} className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <div>
                  <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Choose Login Method</h1>
                  <p className="text-slate-400 text-sm">{identifier}</p>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2.5 p-3 mb-5 bg-red-50 border border-red-200 rounded-xl">
                  <Info className="w-4 h-4 text-red-500" />
                  <p className="text-red-600 text-sm">{error}</p>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <button onClick={handleSelectPIN} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group">
                  <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 group-hover:text-amber-900">Login with PIN</h3>
                    <p className="text-xs text-slate-500 group-hover:text-amber-700">Use your 4-digit security PIN</p>
                  </div>
                </button>

                {authData.phone && (
                  <button onClick={handleSelectSMSOTP} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed">
                    <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
                      {loadingMethod === 'sms' ? (
                        <svg className="w-5 h-5 text-slate-600 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                      ) : (
                        <Smartphone className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 group-hover:text-amber-900">OTP via SMS</h3>
                      <p className="text-xs text-slate-500 group-hover:text-amber-700">
                        {loadingMethod === 'sms' ? 'Sending...' : `Send code to ${authData.phone.replace(/.(?=.{4})/g, '*')}`}
                      </p>
                    </div>
                  </button>
                )}

                {authData.email && (
                  <button onClick={handleSelectEmailOTP} disabled={loading} className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed">
                    <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center shrink-0">
                      {loadingMethod === 'email' ? (
                        <svg className="w-5 h-5 text-slate-600 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                      ) : (
                        <Mail className="w-5 h-5 text-slate-600 group-hover:text-amber-600" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 group-hover:text-amber-900">OTP via Email</h3>
                      <p className="text-xs text-slate-500 group-hover:text-amber-700">
                        {loadingMethod === 'email' ? 'Sending...' : `Send code to ${authData.email.split('@')[0].slice(0, 3)}***@${authData.email.split('@')[1]}`}
                      </p>
                    </div>
                  </button>
                )}
              </div>

              <div id="recaptcha-container" className="flex justify-center w-full my-4 empty:hidden" />

              {loading && loadingMethod && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-xl">
                  <svg className="w-10 h-10 animate-spin text-amber-500 mb-2" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <p className="text-amber-700 font-bold text-sm">Loading...</p>
                </div>
              )}
            </div>
          )}

          {step === 'pin' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
              <div className="flex items-center gap-3 mb-6">
                <button
                  onClick={() => { setStep('method-selection'); setPin(''); setError(''); }}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <div>
                  <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>
                    Enter PIN
                  </h1>
                  <p className="text-slate-400 text-sm">{identifier}</p>
                </div>
              </div>

              <div className="flex justify-center mb-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${pin.length === 4 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
                  <svg className={`w-7 h-7 transition-colors ${pin.length === 4 ? 'text-amber-500' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={pin.length === 4 ? "M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" : "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zM10 9a2 2 0 114 0v1H10V9z"} />
                  </svg>
                </div>
              </div>

              <div className="relative mt-2 mb-4">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={pin}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setPin(val);
                    setError('');
                    if (val.length === 4) {
                      handlePINLogin(val);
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
                  {showPin ? <EyeOff size={22} /> : <Eye size={22} />}
                </button>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
                  <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-red-500 text-sm">{error}</p>
                </div>
              )}

              {loading && (
                <div className="flex items-center justify-center py-6">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
                    <p className="text-slate-400 text-sm">Signing in...</p>
                  </div>
                </div>
              )}

              <div className="flex flex-col items-center gap-3 mt-5">
                <Link
                  to="/forgot-password"
                  className="text-amber-500 hover:text-amber-400 text-sm font-medium transition-colors"
                >
                  Forgot PIN?
                </Link>
                <div className="w-full h-px bg-slate-100" />
                <Link
                  to="/recover-account"
                  className="text-slate-400 hover:text-slate-600 text-xs font-medium transition-colors"
                >
                  Lost your phone number? Recover with Email
                </Link>
              </div>
            </div>
          )}

          {step === 'sms-otp' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
              <div className="flex items-center gap-3 mb-6">
                <button
                  onClick={() => { setStep('method-selection'); setOtp(''); setError(''); }}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <div>
                  <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Enter SMS OTP</h1>
                  <p className="text-slate-400 text-sm">Sent to {authData?.phone}</p>
                </div>
              </div>

              <div className="flex justify-center mb-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${otp.length === 6 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
                  <Smartphone className={`w-7 h-7 transition-colors ${otp.length === 6 ? 'text-amber-500' : 'text-slate-400'}`} />
                </div>
              </div>

              <PinInput value={otp} onChange={(val) => handleOtpChange(val, 'sms')} disabled={loading} maxLength={6} placeholder="••••••" autoComplete="one-time-code" isOtp={true} />

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
                  <Info className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <p className="text-red-500 text-sm">{error}</p>
                </div>
              )}

              <div className="mt-5">
                {loading && (
                  <div className="flex items-center justify-center py-10">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
                      <p className="text-slate-400 text-sm">Verifying OTP...</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 'email-otp' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
              <div className="flex items-center gap-3 mb-6">
                <button
                  onClick={() => { setStep('method-selection'); setOtp(''); setError(''); }}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <div>
                  <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>Enter Email OTP</h1>
                  <p className="text-slate-400 text-sm">Sent to {authData?.email}</p>
                </div>
              </div>

              <div className="flex justify-center mb-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${otp.length === 6 ? 'bg-amber-400/20 border-2 border-amber-400/50' : 'bg-slate-100'}`}>
                  <Mail className={`w-7 h-7 transition-colors ${otp.length === 6 ? 'text-amber-500' : 'text-slate-400'}`} />
                </div>
              </div>

              <PinInput value={otp} onChange={(val) => handleOtpChange(val, 'email')} disabled={loading} maxLength={6} placeholder="••••••" autoComplete="one-time-code" isOtp={true} />

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4 mt-3">
                  <Info className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <p className="text-red-500 text-sm">{error}</p>
                </div>
              )}

              <div className="mt-5">
                {loading && (
                  <div className="flex items-center justify-center py-10">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-8 h-8 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
                      <p className="text-slate-400 text-sm">Verifying OTP...</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 w-full max-w-sm mt-12 grid grid-cols-3 gap-2">
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
              <Shield className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-[10px] font-bold text-slate-600 leading-tight">Secure<br />& Reliable</span>
          </div>
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
              <Clock className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-[10px] font-bold text-slate-600 leading-tight">Real-time<br />Tracking</span>
          </div>
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-2 border border-amber-100/50">
              <CheckCircle2 className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-[10px] font-bold text-slate-600 leading-tight">Accurate<br />Deliverables</span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center mt-10 gap-4 mb-4">
          <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
            <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
            <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
          </div>
        </div>

        {showAdminModal && (
          <AdminProfileModal onClose={() => setShowAdminModal(false)} />
        )}

        {showBioPrompt && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
              <div className="p-8 text-center">
                <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-100">
                  <Fingerprint size={40} className="text-amber-500" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-2 font-sora">Enable Biometrics?</h2>
                <p className="text-slate-500 text-sm leading-relaxed mb-8">
                  Log in faster next time using your fingerprint or face ID.
                </p>

                <div className="space-y-3">
                  <button
                    onClick={handleSetupBio}
                    disabled={loading}
                    className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
                  >
                    {loading ? 'Setting up...' : 'Enable Biometrics'}
                  </button>
                  <button
                    onClick={() => handleSkipBio(false)}
                    className="w-full py-3.5 text-slate-500 font-bold hover:bg-slate-50 rounded-2xl transition-all"
                  >
                    Not now
                  </button>
                  <button
                    onClick={() => handleSkipBio(true)}
                    className="w-full py-2 text-slate-400 text-xs font-semibold hover:text-slate-600 transition-colors"
                  >
                    Don't ask again
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
      </div>
    </div>
  );
}
