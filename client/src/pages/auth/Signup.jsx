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
import { User, Award, Shield, Map as MapIcon, X, Fingerprint, Mail } from 'lucide-react';
import useAuth from '../../hooks/useAuth';

import BiometricService from '../../services/BiometricService';
import { Preferences } from '@capacitor/preferences';

// ── Eye Toggle Icon ────────────────────────────────────────────────────────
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

// ── PIN Keypad ─────────────────────────────────────────────────────────────
const KEYS = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

function PINKeypad({ onKey, disabled }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {KEYS.map((key, i) => {
        if (key === '') return <div key={i} />;
        const isBackspace = key === '⌫';
        return (
          <button
            key={i}
            type="button"
            onClick={() => onKey(key)}
            disabled={disabled}
            className={`h-13 py-3.5 rounded-2xl text-xl font-semibold transition-all duration-150 active:scale-95 disabled:opacity-40 ${
              isBackspace
                ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                : 'bg-white border border-slate-200 text-slate-800 hover:bg-amber-50 hover:border-amber-300 shadow-sm'
            }`}
          >
            {key}
          </button>
        );
      })}
    </div>
  );
}

function PINDots({ value, maxLen = 4 }) {
  return (
    <div className="flex items-center justify-center gap-4 my-3">
      {Array.from({ length: maxLen }).map((_, i) => (
        <div
          key={i}
          className={`w-4 h-4 rounded-full border-2 transition-all duration-200 ${
            i < value.length ? 'bg-amber-400 border-amber-400 scale-110' : 'bg-transparent border-slate-300'
          }`}
        />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function Signup() {
  const navigate = useNavigate();
  const { handleGoogleSignIn } = useAuth();

  const [step, setStep]   = useState(1); // 1: details, 2: OTP, 3: set PIN
  const [form, setForm]   = useState({ name: '', phone: '', email: '' });
  const [otp, setOtp]     = useState(['', '', '', '', '', '']);
  const [pin, setPin]     = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMode, setPinMode] = useState('set'); // 'set' | 'confirm'
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [showBioModal, setShowBioModal] = useState(false);
  const [tempUser, setTempUser] = useState(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [otpMode, setOtpMode] = useState('phone'); // 'phone' | 'email'
  const [emailHint, setEmailHint] = useState('');

  const otpRefs  = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    BiometricService.isAvailable().then(setBioAvailable);
    return () => clearInterval(timerRef.current);
  }, []);

  // Auto-redirect if already logged in (handles Google Redirect loops)
  const { isAuthenticated, user: authUser } = useAuth();
  useEffect(() => {
    if (isAuthenticated && authUser) {
      const role = authUser.role;
      if (role === 'admin') navigate('/admin/dashboard', { replace: true });
      else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
      else navigate('/client/dashboard', { replace: true });
    }
  }, [isAuthenticated, authUser, navigate]);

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

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Please enter your full name.');
    if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Please enter a valid email address.');
    if (!/^[6-9]\d{9}$/.test(form.phone)) return setError('Enter a valid 10-digit Indian mobile number.');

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
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const updated = [...otp];
    updated[index] = value.slice(-1);
    setOtp(updated);
    if (value && index < 5) otpRefs.current[index + 1]?.focus();
    if (index === 5 && value && updated.every(d => d !== '')) {
      setTimeout(() => handleVerifyOTP(updated.join('')), 100);
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOTP = async (otpStr) => {
    const code = otpStr || otp.join('');
    if (code.length !== 6) return setError('Please enter all 6 digits.');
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
      otpRefs.current[0]?.focus();
    } finally {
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
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError('Failed to resend OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePINKey = (key) => {
    setError('');
    if (pinMode === 'set') {
      if (key === '⌫') setPin(p => p.slice(0, -1));
      else if (pin.length < 4) {
        const newPin = pin + key;
        setPin(newPin);
        if (newPin.length === 4) setTimeout(() => setPinMode('confirm'), 200);
      }
    } else {
      if (key === '⌫') setConfirmPin(p => p.slice(0, -1));
      else if (confirmPin.length < 4) {
        const newConfirm = confirmPin + key;
        setConfirmPin(newConfirm);
        if (newConfirm.length === 4) setTimeout(() => handleCompleteSignup(newConfirm), 100);
      }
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
      const userData = await createUserInFirestore(uid, {
        name:    form.name.trim(),
        email:   form.email.trim().toLowerCase(),
        phone:   form.phone,
        pinHash,
      });

      // Send Welcome Email


      localStorage.setItem('sv_user', JSON.stringify({ uid, role: userData.role }));

      if (bioAvailable) {
        setTempUser({ ...userData, pin });
        setShowBioModal(true);
      } else {
        window.location.href = userData.role === 'admin' ? '/admin/dashboard' : '/client/dashboard';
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
        window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : '/client/dashboard';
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
    window.location.href = tempUser.role === 'admin' ? '/admin/dashboard' : '/client/dashboard';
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
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-x-hidden overflow-y-auto" style={{ fontFamily: "'DM Sans', sans-serif", paddingTop: 'max(env(safe-area-inset-top), 2.5rem)' }}>
      <div className="absolute inset-0 pointer-events-none z-0">
        <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
      </div>

      <div className="relative w-full max-w-sm z-10">
        <div className="flex items-center justify-center gap-3.5 mb-8">
          <img src="/logo.png" alt="SurveyVault Logo" className="w-12 h-12 object-contain drop-shadow-sm" />
          <div className="flex flex-col justify-center text-left">
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight block font-sora leading-none">
              Survey<span className="text-amber-500">Vault</span>
            </span>
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-1.5">Powered by Bharat Land Surveyors</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
          <StepIndicator />

          {step === 1 && (
            <>
              {/* Login / Signup Tabs */}
              <div className="flex bg-slate-100 p-1 rounded-xl mb-6 shadow-inner">
                <Link to="/login" className="flex-1 text-center py-2.5 rounded-lg text-slate-500 font-bold hover:text-slate-700 hover:bg-slate-200/50 transition-colors text-sm">
                  Login
                </Link>
                <Link to="/signup" className="flex-1 text-center py-2.5 rounded-lg bg-white shadow-sm font-bold text-slate-900 text-sm">
                  Sign Up
                </Link>
              </div>

              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Create Account</h1>
                <p className="text-slate-500 text-sm">Sign up with Google or your mobile number</p>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const res = await handleGoogleSignIn();
                  if (res.success) {
                    navigate(res.role === 'admin' ? '/admin/dashboard' : '/client/dashboard', { replace: true });
                  } else {
                    setError(res.error);
                  }
                }}
                disabled={loading}
                className="w-full bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-semibold rounded-xl py-3.5 text-sm transition-all duration-200 flex items-center justify-center gap-3 shadow-sm mb-6"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
                Continue with Google
              </button>

              <div className="flex items-center gap-3 mb-6">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">or sign up with phone</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <form onSubmit={handleSendOTP} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Full Name</label>
                  <input type="text" value={form.name} onChange={(e) => { setError(''); setForm({ ...form, name: e.target.value }); }} placeholder="Enter your full name" className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition-all text-sm" autoComplete="name" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Email Address</label>
                  <input type="email" value={form.email} onChange={(e) => { setError(''); setForm({ ...form, email: e.target.value }); }} placeholder="Enter your email address" className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition-all text-sm" autoComplete="email" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Mobile Number</label>
                  <div className="flex">
                    <span className="flex items-center px-4 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500 text-sm font-medium">+91</span>
                    <input type="tel" value={form.phone} onChange={(e) => { setError(''); setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }); }} placeholder="10-digit mobile number" className="flex-1 bg-slate-100 border border-slate-200 rounded-r-xl px-4 py-3.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition-all text-sm" inputMode="numeric" autoComplete="tel" />
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <X className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                    <p className="text-red-600 text-xs font-medium leading-relaxed">{error}</p>
                  </div>
                )}

                <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 text-slate-900 font-semibold rounded-xl py-4 text-sm transition-all shadow-lg shadow-amber-500/20 mt-2">
                  {loading ? 'Sending OTP...' : 'Send Verification Code →'}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-slate-600 font-medium">
                Already have an account? <Link to="/login" className="text-amber-500 font-bold hover:underline">Login here</Link>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-bold text-slate-900 mb-1">Verify {otpMode === 'email' ? 'email' : 'phone'}</h1>
                <p className="text-slate-500 text-sm">Code sent to <span className="text-amber-500 font-semibold">{otpMode === 'email' ? emailHint || form.email : '+91 ' + form.phone}</span></p>
                {otpMode === 'email' && (
                  <p className="text-xs text-rose-500 font-medium mt-2">
                    Please check your Spam or Promotions folder if you don't see the email.
                  </p>
                )}
              </div>
              <div className="space-y-5">
                <div className="flex gap-2 justify-between">
                  {otp.map((digit, i) => (
                    <input key={i} ref={(el) => (otpRefs.current[i] = el)} type="text" inputMode="numeric" maxLength={1} value={digit} onChange={(e) => handleOtpChange(i, e.target.value)} onKeyDown={(e) => handleOtpKeyDown(i, e)} disabled={loading} className={`w-11 h-13 py-3 text-center text-xl font-bold bg-slate-100 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/60 transition-all ${digit ? 'border-amber-400/60 bg-amber-50' : 'border-slate-200'}`} />
                  ))}
                </div>
                {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
                <button
                  type="button"
                  onClick={() => handleVerifyOTP()}
                  disabled={loading || otp.join('').length !== 6}
                  className="w-full bg-primary text-white font-bold rounded-xl py-4 text-sm shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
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
                
                {/* Fallback Option */}
                <div className="mt-4 pt-4 border-t border-slate-100 text-center">
                  <p className="text-xs text-slate-500 mb-2">Didn't receive the {otpMode === 'email' ? 'email' : 'SMS'}?</p>
                  <button
                    type="button"
                    onClick={() => {
                      const newMode = otpMode === 'email' ? 'phone' : 'email';
                      setOtpMode(newMode);
                      setOtp(['', '', '', '', '', '']);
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
              </div>
            </>
          )}

          {step === 3 && (
            <div className="text-center space-y-6">
              <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Set your PIN' : 'Confirm PIN'}</h1>
              <PINDots value={pinMode === 'set' ? pin : confirmPin} />
              {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
              <PINKeypad onKey={handlePINKey} disabled={loading} />
              {pinMode === 'confirm' && <button type="button" onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }} className="text-slate-400 text-sm hover:underline">← Re-enter PIN</button>}
            </div>
          )}
        </div>
      </div>

      {/* Footer Links */}
      <div className="relative z-10 flex flex-col items-center mt-10 gap-4 mb-4">
        <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400 font-medium">
          <Link to="/privacy-policy" className="hover:text-amber-500 transition-colors">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-amber-500 transition-colors">Terms & Conditions</Link>
          <Link to="/delete-account" className="hover:text-amber-500 transition-colors">Delete Account</Link>
        </div>
        <div className="text-[10px] sm:text-xs text-slate-400 mt-2">
          Designed & developed by <a href="https://virtechnologies.in" target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-500 hover:text-amber-500 transition-colors">VIR Technologies</a>
        </div>
      </div>

      {/* Biometric Modal */}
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
