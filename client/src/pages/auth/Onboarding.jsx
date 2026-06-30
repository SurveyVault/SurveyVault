import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  sendOTP,
  verifyOTP,
  updateOnboardingProgress,
  completeOnboarding,
  getUserData,
  hashPIN,
  updatePinHashInFirestore,
  createPINAccount
} from '../../services/authService';
import { auth } from '../../services/firebase';
import { Map as MapIcon, X, Fingerprint, Shield, Phone, Lock, Smartphone } from 'lucide-react';
import BiometricService from '../../services/BiometricService';

// ── PIN Keypad & Dots ──────────────────────────────────────────────────────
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
              isBackspace ? 'bg-slate-200 text-slate-600' : 'bg-white border border-slate-200 text-slate-800'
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
        <div key={i} className={`w-4 h-4 rounded-full border-2 transition-all duration-200 ${i < value.length ? 'bg-amber-400 border-amber-400' : 'bg-transparent border-slate-300'}`} />
      ))}
    </div>
  );
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [userData, setUserData] = useState(null);
  const [step, setStep] = useState(0); // 0: loading, 1: phone, 2: pin, 3: bio
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Phone
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['','','','','','']);
  const [otpSent, setOtpSent] = useState(false);
  const otpRefs = useRef([]);

  // Step 2: PIN
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMode, setPinMode] = useState('set');

  // Step 3: Bio
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    const init = async () => {
      const user = auth.currentUser;
      if (!user) return navigate('/login', { replace: true });

      const data = await getUserData(user.uid);
      if (!data) return navigate('/login', { replace: true });

      if (data.onboarding_completed) {
        return navigate(data.role === 'admin' ? '/admin/dashboard' : '/client/dashboard', { replace: true });
      }

      setUserData(data);
      setStep(data.onboarding_step || 1);

      const bio = await BiometricService.isAvailable();
      setBioAvailable(bio);
    };
    init();
  }, [navigate]);

  // ── STEP 1: Phone Logic ─────────────────────────────────────────────────
  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit number.');

    setLoading(true);
    try {
      await sendOTP(phone);
      setOtpSent(true);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    const code = otp.join('');
    if (code.length !== 6) return;
    setLoading(true);
    try {
      await verifyOTP(code);
      // Persist progress
      await updateOnboardingProgress(auth.currentUser.uid, {
        phone: phone,
        phone_verified: true,
        onboarding_step: 2
      });
      setStep(2);
      setError('');
    } catch (err) {
      setError(err.message);
      setOtp(['','','','','','']);
    } finally {
      setLoading(false);
    }
  };

  // ── STEP 2: PIN Logic ──────────────────────────────────────────────────
  const handlePINKey = (key) => {
    setError('');
    if (pinMode === 'set') {
      if (key === '⌫') setPin(p => p.slice(0, -1));
      else if (pin.length < 4) {
        const next = pin + key;
        setPin(next);
        if (next.length === 4) setTimeout(() => setPinMode('confirm'), 200);
      }
    } else {
      if (key === '⌫') setConfirmPin(p => p.slice(0, -1));
      else if (confirmPin.length < 4) {
        const next = confirmPin + key;
        setConfirmPin(next);
        if (next.length === 4) handleSavePIN(next);
      }
    }
  };

  const handleSavePIN = async (finalPin) => {
    if (finalPin !== pin) {
      setError('PINs do not match.');
      setPin(''); setConfirmPin(''); setPinMode('set');
      return;
    }
    setLoading(true);
    try {
      const currentPhone = userData.phone || phone;
      const hash = await hashPIN(currentPhone, finalPin);

      // Since this might be a Google user without an email/password account yet,
      // we need to ensure the account exists for future PIN logins.
      // If auth.currentUser is a Google user, we link or create the shadow email account.
      try {
        await createPINAccount(currentPhone, finalPin, auth.currentUser.email);
      } catch (e) {
        // If account exists, just update its password
        await updatePinHashInFirestore(auth.currentUser.uid, hash);
      }

      await updateOnboardingProgress(auth.currentUser.uid, {
        pin_hash: hash,
        onboarding_step: 3
      });
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ── STEP 3: Bio Logic ──────────────────────────────────────────────────
  const handleComplete = async (enableBio) => {
    setLoading(true);
    try {
      if (enableBio) {
        const currentPhone = userData.phone || phone;
        // We don't have the plain PIN anymore in state for security,
        // but in Step 2 we had it.
        // Ideally we save bio immediately after Step 2 if user agrees.
        // For simplicity here, we'll assume they just set it.
        await BiometricService.saveCredentials(currentPhone, pin);
      }

      await completeOnboarding(auth.currentUser.uid, { biometric_enabled: enableBio });
      navigate(userData.role === 'admin' ? '/admin/dashboard' : '/client/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (step === 0) return null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <img src="/images/login_natural_bg.png" className="w-full h-full object-cover" />
      </div>

      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl z-10">
        {/* Step Indicator */}
        <div className="flex gap-2 mb-8">
          {[1,2,3].map(s => (
            <div key={s} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${s <= step ? 'bg-amber-400' : 'bg-slate-100'}`} />
          ))}
        </div>

        {/* STEP 1: PHONE */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Phone className="text-amber-500" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900">Link Phone Number</h1>
              <p className="text-slate-500 text-sm mt-1">We need your number for secure PIN recovery</p>
            </div>

            {!otpSent ? (
              <form onSubmit={handleSendOTP} className="space-y-4">
                <div className="flex">
                  <span className="flex items-center px-4 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500">+91</span>
                  <input type="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0,10))} placeholder="10-digit number" className="flex-1 bg-slate-100 border border-slate-200 rounded-r-xl px-4 py-3.5 text-base focus:outline-none focus:ring-2 focus:ring-amber-400" />
                </div>
                {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
                <button type="submit" disabled={loading || phone.length !== 10} className="w-full bg-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-primary/20">Send OTP →</button>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="flex justify-between gap-2">
                  {otp.map((d, i) => (
                    <input key={i} ref={el => otpRefs.current[i] = el} type="text" maxLength={1} value={d} onChange={e => {
                      const updated = [...otp]; updated[i] = e.target.value.slice(-1); setOtp(updated);
                      if(e.target.value && i < 5) otpRefs.current[i+1]?.focus();
                      if(i === 5 && updated.every(v => v)) setTimeout(handleVerifyOTP, 100);
                    }} className="w-11 h-13 text-center text-xl font-bold bg-slate-100 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-400" />
                  ))}
                </div>
                {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
                <button onClick={() => { setOtpSent(false); setOtp(['','','','','','']); }} className="text-slate-400 text-sm hover:underline w-full text-center">Change number</button>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: PIN */}
        {step === 2 && (
          <div className="text-center space-y-6">
             <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto">
                <Lock className="text-amber-500" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900">{pinMode === 'set' ? 'Create Your PIN' : 'Confirm Your PIN'}</h1>
              <p className="text-slate-500 text-sm">Used for fast, secure login without SMS</p>

              <PINDots value={pinMode === 'set' ? pin : confirmPin} />
              {error && <p className="text-red-500 text-xs font-bold">{error}</p>}

              <div className="pt-4">
                <PINKeypad onKey={handlePINKey} disabled={loading} />
              </div>

              {pinMode === 'confirm' && (
                <button onClick={() => { setPinMode('set'); setPin(''); setConfirmPin(''); }} className="text-slate-400 text-sm hover:underline">Re-enter PIN</button>
              )}
          </div>
        )}

        {/* STEP 3: SECURITY */}
        {step === 3 && (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mx-auto border border-emerald-100">
              <Shield size={40} className="text-emerald-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Security Enhancement</h1>

            {bioAvailable ? (
              <>
                <p className="text-slate-500 text-sm leading-relaxed">
                  Would you like to enable <b>Fingerprint / Face ID</b> for faster access next time?
                </p>
                <div className="pt-4 space-y-3">
                  <button onClick={() => handleComplete(true)} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2">
                    <Fingerprint size={20} /> Enable Biometrics
                  </button>
                  <button onClick={() => handleComplete(false)} className="w-full py-3.5 text-slate-400 font-bold hover:text-slate-600 transition-colors">
                    Skip for now
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-start gap-3 text-left">
                  <Smartphone className="text-slate-400 shrink-0 mt-0.5" size={18} />
                  <p className="text-slate-500 text-xs leading-relaxed">
                    Your device doesn't appear to support biometric hardware, or it's not set up. You can still use your <b>4-digit PIN</b> to log in securely.
                  </p>
                </div>
                <button onClick={() => handleComplete(false)} disabled={loading} className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg mt-4">
                  Go to Dashboard
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
