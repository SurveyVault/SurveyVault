import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendOTP, verifyOTP, validatePhoneExists, hashPIN, sendEmailOTPApi, verifyEmailOTPApi } from '../../services/authService';
import { Shield, Map as MapIcon, Fingerprint, Mail } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import BiometricService from '../../services/BiometricService';
import { Preferences } from '@capacitor/preferences';
import { doc, updateDoc, setDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';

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

export default function GoogleOnboarding() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  
  const [step, setStep] = useState(1); // 1: phone, 2: otp, 3: pin
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMode, setPinMode] = useState('set');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [showBioModal, setShowBioModal] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [otpMode, setOtpMode] = useState('phone'); // 'phone' | 'email'
  const [emailHint, setEmailHint] = useState('');

  const otpRefs = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    BiometricService.isAvailable().then(setBioAvailable);
    return () => clearInterval(timerRef.current);
  }, []);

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
    if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit Indian mobile number.');

    setLoading(true);
    try {
      try {
        const existingAuth = await validatePhoneExists(phone);
        // If the phone is already linked to THIS user (retry scenario), allow it
        const currentUid = user.uid || user.id;
        if (existingAuth.uid !== currentUid) {
          setLoading(false);
          return setError('An account with this phone number already exists.');
        }
        // Same user retrying — proceed to send OTP
      } catch (err) {
        if (!err.message.includes('No account found')) {
          setLoading(false);
          return setError(err.message);
        }
      }

      if (otpMode === 'email') {
        const res = await sendEmailOTPApi(user.email, false);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(phone);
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

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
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

  const handleVerifyOTP = async (otpStr) => {
    const code = otpStr || otp.join('');
    if (code.length !== 6) return setError('Please enter all 6 digits.');
    setError('');
    setLoading(true);
    try {
      if (otpMode === 'email') {
        await verifyEmailOTPApi(user.email, code);
      } else {
        await verifyOTP(code, true);
      }
      setStep(3);
    } catch (err) {
      setError(err.code === 'auth/invalid-verification-code' ? 'Incorrect OTP.' : err.message || 'Verification failed.');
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
        const res = await sendEmailOTPApi(user.email, false);
        setEmailHint(res.maskedEmail);
      } else {
        await sendOTP(phone);
      }
      startResendTimer();
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError('Failed to resend OTP.');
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
        const newPin = confirmPin + key;
        setConfirmPin(newPin);
        if (newPin.length === 4) setTimeout(() => handleCreateAccount(pin, newPin), 200);
      }
    }
  };

  const handleCreateAccount = async (p1, p2) => {
    if (p1 !== p2) {
      setError('PINs do not match. Please try again.');
      setPin('');
      setConfirmPin('');
      setPinMode('set');
      return;
    }
    setLoading(true);
    try {
      // For Google-authenticated users, we do NOT call createPINAccount.
      // createPINAccount tries to create a Firebase Auth email/password account
      // using the user's real email — but that email already belongs to the
      // Google Auth provider, causing auth/email-already-in-use then auth/invalid-credential.
      // Instead, we just hash the PIN and store it directly in Firestore.
      const pinHash = await hashPIN(phone, p1);

      // Update Firestore profile with phone + PIN hash
      const userId = user.uid || user.id;
      const userRef = doc(db, 'users', userId);
      await setDoc(userRef, {
        phone: phone,
        pin_hash: pinHash,
        profile_completed: true,
        status: 'active'
      }, { merge: true });

      // Update auth_users with phone linking
      try {
        await updateDoc(doc(db, 'auth_users', user.email), {
          status: 'active'
        });
      } catch (e) {
        console.warn('[GoogleOnboarding] Could not update auth_users for email:', e);
      }

      // Link phone in auth_users as well
      await setDoc(doc(db, 'auth_users', phone), {
        email: user.email,
        uid: userId,
        role: 'client',
        status: 'active'
      }, { merge: true });

      // Update local storage so that reload doesn't fall back to old data
      const stored = sessionStorage.getItem('sv_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          const updated = { ...parsed, phone, pin_hash: pinHash, profile_completed: true, status: 'active' };
          sessionStorage.setItem('sv_user', JSON.stringify(updated));
        } catch (e) { /* ignore */ }
      }

      // Check biometrics
      const skipPrompt = await Preferences.get({ key: 'skip_bio_prompt' });
      if (bioAvailable && skipPrompt.value !== 'true') {
        setShowBioModal(true);
      } else {
        finishOnboarding();
      }
    } catch (err) {
      console.error('[GoogleOnboarding] handleCreateAccount error:', err);
      setError(err.message || 'Failed to complete setup.');
    } finally {
      setLoading(false);
    }
  };

  const finishOnboarding = () => {
    navigate('/client/dashboard', { replace: true });
    window.location.reload(); // Refresh auth state
  };

  const handleBioSetup = async () => {
    setLoading(true);
    try {
      await BiometricService.saveCredentials(phone, pin);
      finishOnboarding();
    } catch (e) {
      console.error(e);
      finishOnboarding();
    }
  };

  if (!isAuthenticated || !user) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <div id="recaptcha-container"></div>
      
      <div className="relative w-full max-w-sm z-10">
        <div className="flex items-center justify-center gap-3.5 mb-8">
          <img src="/logo.png" alt="Logo" className="w-12 h-12" />
          <div className="flex flex-col">
            <span className="text-2xl font-extrabold text-slate-900 font-sora leading-none">Survey<span className="text-amber-500">Vault</span></span>
            <span className="text-[9px] font-bold text-slate-500 tracking-widest mt-1">Complete Profile</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-7 shadow-2xl shadow-slate-200/60 border border-slate-200">
          
          {step === 1 && (
            <form onSubmit={handleSendOTP} className="space-y-5 animate-fade-in">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 font-sora">Add Mobile Number</h1>
                <p className="text-sm text-slate-500 mt-1">Required to secure your account.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Mobile Number</label>
                <div className="relative flex items-center">
                  <span className="absolute left-4 font-semibold text-slate-400">+91</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3.5 pl-14 pr-4 font-medium focus:ring-2 focus:ring-amber-400/50 outline-none"
                    placeholder="Enter 10-digit number"
                    autoFocus
                  />
                </div>
              </div>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <button type="submit" disabled={loading || phone.length !== 10} className="w-full bg-primary hover:bg-primary/90 text-white font-bold rounded-xl py-4 shadow-lg shadow-primary/20 transition-all">
                {loading ? 'Sending OTP...' : 'Continue'}
              </button>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-fade-in text-center">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 font-sora">Verify {otpMode === 'email' ? 'email' : 'OTP'}</h1>
                <p className="text-sm text-slate-500 mt-1">Code sent to {otpMode === 'email' ? emailHint || user.email : '+91 ' + phone}</p>
                {otpMode === 'email' && (
                  <p className="text-xs text-rose-500 font-medium mt-2">
                    Please check your Spam or Promotions folder if you don't see the email.
                  </p>
                )}
              </div>
              <div className="flex justify-between gap-2 max-w-[280px] mx-auto">
                {otp.map((d, i) => (
                  <input
                    key={i}
                    ref={el => otpRefs.current[i] = el}
                    type="tel"
                    value={d}
                    onChange={e => handleOtpChange(i, e.target.value)}
                    onKeyDown={e => handleOtpKeyDown(i, e)}
                    className="w-11 h-12 text-center font-bold text-lg rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none bg-slate-50"
                  />
                ))}
              </div>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <button type="button" onClick={() => handleVerifyOTP()} disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-white font-bold rounded-xl py-4 shadow-lg shadow-primary/20 transition-all">
                {loading ? 'Verifying...' : 'Verify OTP'}
              </button>
              <div className="flex items-center justify-between text-sm font-semibold">
                <button onClick={() => { setStep(1); setOtp(['','','','','','']); setError(''); }} className="text-slate-400 hover:text-slate-600">Change number</button>
                <button onClick={handleResend} disabled={resendTimer > 0 || loading} className={resendTimer > 0 ? "text-slate-400" : "text-amber-500 hover:text-amber-600"}>
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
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
          )}

          {step === 3 && (
            <div className="text-center animate-fade-in">
              <h1 className="text-2xl font-bold text-slate-900 font-sora mb-1">
                {pinMode === 'set' ? 'Set AppLock PIN' : 'Confirm PIN'}
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                {pinMode === 'set' ? 'Create a 4-digit PIN for quick access.' : 'Re-enter to confirm.'}
              </p>
              <PINDots value={pinMode === 'set' ? pin : confirmPin} />
              {error && <p className="text-red-500 text-sm mt-2 mb-4">{error}</p>}
              <div className="mt-6">
                <PINKeypad onKey={handlePINKey} disabled={loading} />
              </div>
            </div>
          )}
        </div>
        
        <div className="mt-6 text-center">
          <button onClick={async () => { await logout(); navigate('/login'); }} className="text-sm text-slate-400 font-bold hover:text-slate-600 transition-colors">
            Cancel & Logout
          </button>
        </div>
      </div>

      {showBioModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-slide-up">
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Fingerprint size={32} className="text-amber-500" />
            </div>
            <h2 className="text-xl font-bold font-sora mb-2">Enable Biometrics?</h2>
            <p className="text-slate-500 text-sm mb-8">Unlock the app with your fingerprint or face instead of PIN.</p>
            <div className="space-y-3">
              <button onClick={handleBioSetup} disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-3.5 rounded-xl transition-all">
                {loading ? 'Setting up...' : 'Enable Biometrics'}
              </button>
              <button onClick={async () => { await Preferences.set({ key: 'skip_bio_prompt', value: 'true' }); finishOnboarding(); }} className="w-full text-slate-400 font-bold py-2 hover:text-slate-600 transition-colors">
                Skip for now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
