import { useState, useEffect, useRef } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { updateUserProfile, updateUserIdentifiers, issuePhoneIdentifierProof } from '../../services/userService';
import { getStatusConfig, formatDate } from '../../utils/helpers';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc, getDoc, deleteField } from 'firebase/firestore';
import { storage, db } from '../../services/firebase';
import ClientDataTabs from '../../components/shared/ClientDataTabs';
import { updatePIN, updatePinHashInFirestore, sendOTP, verifyOTP, sendEmailOTPApi, verifyEmailOTPApi } from '../../services/authService';
import BiometricService from '../../services/BiometricService';
import { Fingerprint, X, Camera, User, BadgeCheck, CheckCircle2, AlertCircle, Pencil, ShieldCheck } from 'lucide-react';
import PinInput from '../../components/common/PinInput';

const FIELDS = [
  { key: 'email', label: 'Email Address', labelTe: 'ఈమెయిల్ అడ్రస్', type: 'email', required: false },
  { key: 'phone', label: 'Phone Number', labelTe: 'ఫోన్ నంబర్', type: 'tel', required: true, readonly: true },
];



function ChangePINModal({ user, onClose }) {
  const [step, setStep] = useState('old'); // 'old' | 'new' | 'confirm'
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const currentVal = step === 'old' ? oldPin : step === 'new' ? newPin : confirm;

  const handlePinChange = (val) => {
    setError('');
    const setter = step === 'old' ? setOldPin : step === 'new' ? setNewPin : setConfirm;
    setter(val);
    if (val.length === 4) {
      setTimeout(() => advance(val), 150);
    }
  };

  const advance = async (val) => {
    if (step === 'old') {
      setStep('new');
    } else if (step === 'new') {
      setStep('confirm');
    } else {
      // Confirm — execute update
      if (val !== newPin) {
        setError('PINs do not match. Please try again.');
        setNewPin(''); setConfirm(''); setStep('new');
        return;
      }
      setLoading(true);
      try {
        const newHash = await updatePIN(user.phone, oldPin, newPin);
        await updatePinHashInFirestore(user.uid, newHash);
        
        // Update session storage to prevent AppLock from using old PIN
        const stored = sessionStorage.getItem('sv_user');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            sessionStorage.setItem('sv_user', JSON.stringify({ ...parsed, pin_hash: newHash, pinHash: newHash }));
          } catch (e) { /* ignore */ }
        }

        // Update biometrics if enabled
        const isBio = await BiometricService.isEnabled();
        if (isBio) {
           await BiometricService.saveCredentials(user.phone, newPin);
        }

        setDone(true);
        setTimeout(onClose, 1500);
      } catch (err) {
        setError(err.message || 'Failed to update PIN.');
        setOldPin(''); setNewPin(''); setConfirm(''); setStep('old');
      } finally {
        setLoading(false);
      }
    }
  };

  const labels = {
    old: { title: 'Current PIN', sub: 'Enter your current 4-digit PIN' },
    new: { title: 'New PIN', sub: 'Choose a new 4-digit PIN' },
    confirm: { title: 'Confirm PIN', sub: 'Re-enter your new PIN to confirm' },
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="bg-surface rounded-3xl p-6 w-full max-w-xs shadow-2xl border border-border">
        {done ? (
          <div className="flex flex-col items-center py-6 gap-3">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <svg className="w-7 h-7 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="text-center">
              <p className="font-bold text-foreground font-sora">PIN Updated!</p>
              <p className="text-muted-foreground text-sm mt-1">Use your new PIN next time you log in.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-bold text-foreground font-sora">{labels[step].title}</h3>
                <p className="text-muted-foreground text-xs mt-0.5">{labels[step].sub}</p>
              </div>
              <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <PinInput 
              value={currentVal} 
              onChange={handlePinChange} 
              disabled={loading} 
              maxLength={4} 
            />

            {error && (
              <div className="text-destructive text-xs text-center mb-3 bg-destructive/10 border border-destructive/20 rounded-lg p-2 font-medium">{error}</div>
            )}

            {loading && (
              <div className="flex justify-center py-6">
                <div className="w-7 h-7 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              </div>
            )}

            {step !== 'old' && !loading && (
              <button type="button"
                onClick={() => { setStep(step === 'confirm' ? 'new' : 'old'); setNewPin(''); setConfirm(''); setError(''); }}
                className="w-full text-center text-muted-foreground hover:text-foreground text-xs mt-3 transition-colors font-medium">
                ← Go back
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Update Phone Modal ───────────────────────────────────────────────────
function UpdatePhoneModal({ user, onClose, onUpdate }) {
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const otpRefs = useRef([]);

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '').slice(0, 10);
    if (digits.length !== 10) return setError('Enter a valid 10-digit number.');
    setLoading(true);
    try {
      await sendOTP(digits);
      setStep(2);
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
    setError('');
    try {
      await verifyOTP(code, true);
      const digits = phone.replace(/\D/g, '').slice(0, 10);
      const proofResult = await issuePhoneIdentifierProof(digits);
      await updateUserIdentifiers(digits, null, { phone: proofResult.proof });
      
      const stored = sessionStorage.getItem('sv_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          sessionStorage.setItem('sv_user', JSON.stringify({ ...parsed, phone: digits }));
        } catch (e) { /* ignore */ }
      }
      
      onUpdate(digits);
    } catch (err) {
      setError(err.message || 'Verification failed');
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold text-foreground font-sora">Update Phone Number</h3>
            <p className="text-muted-foreground text-xs mt-0.5">You will need to verify the new number.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="recaptcha-container" className="flex justify-center w-full mb-4 empty:hidden" />

        {step === 1 ? (
          <form onSubmit={handleSendOTP} className="space-y-4">
            <div className="flex">
              <span className="flex items-center px-3 bg-muted border border-r-0 border-border rounded-l-xl text-muted-foreground text-sm">+91</span>
              <input type="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit number" className="flex-1 bg-background border border-border rounded-r-xl px-3 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" autoFocus />
            </div>
            {error && <p className="text-destructive text-xs font-bold">{error}</p>}
            <button type="submit" disabled={loading || phone.length !== 10} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all">
              {loading ? 'Sending...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex justify-between gap-2">
              {otp.map((d, i) => (
                <input key={i} ref={el => otpRefs.current[i] = el} type="tel" maxLength={1} value={d} onChange={e => {
                  const updated = [...otp]; updated[i] = e.target.value.slice(-1); setOtp(updated);
                  if (e.target.value && i < 5) otpRefs.current[i + 1]?.focus();
                  if (i === 5 && updated.every(v => v)) setTimeout(() => { handleVerifyOTP() }, 100);
                }} onKeyDown={e => {
                  if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus();
                }} className="w-10 h-12 text-center text-lg font-bold bg-background border border-border rounded-xl focus:border-primary focus:ring-1 focus:ring-primary" />
              ))}
            </div>
            {error && <p className="text-destructive text-xs text-center font-bold">{error}</p>}
            <button onClick={() => { setStep(1); setOtp(['', '', '', '', '', '']); setError(''); }} className="text-muted-foreground hover:text-foreground text-xs w-full text-center mt-2 transition-colors">
              ← Change number
            </button>
            <button onClick={handleVerifyOTP} disabled={loading || otp.join('').length !== 6} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all">
              {loading ? 'Verifying...' : 'Verify & Update'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function UpdateEmailModal({ user, initialEmail, onClose, onUpdate }) {
  const [email, setEmail] = useState(initialEmail);
  const [step, setStep] = useState(1);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return setError('Enter a valid email address.');
    if (normalized === String(user.email || '').toLowerCase()) return setError('This is already your email address.');
    setLoading(true);
    try {
      await sendEmailOTPApi(normalized, false, { issueIdentifierProof: true });
      setStep(2);
    } catch (err) {
      setError(err.message || 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    const value = code.replace(/\D/g, '').slice(0, 6);
    if (value.length !== 6) return;
    setLoading(true);
    setError('');
    try {
      const normalized = email.trim().toLowerCase();
      const result = await verifyEmailOTPApi(normalized, value, false, { issueIdentifierProof: true });
      await updateUserIdentifiers(null, normalized, { email: result.identifierProof });
      const stored = sessionStorage.getItem('sv_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          sessionStorage.setItem('sv_user', JSON.stringify({ ...parsed, email: normalized }));
        } catch (e) { /* ignore */ }
      }
      onUpdate(normalized);
    } catch (err) {
      setError(err.message || 'Verification failed');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold text-foreground font-sora">Update Email Address</h3>
            <p className="text-muted-foreground text-xs mt-0.5">Verify the new address to complete the change.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        {step === 1 ? (
          <form onSubmit={handleSendOTP} className="space-y-4">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="New email address" className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" autoFocus />
            {error && <p className="text-destructive text-xs font-bold">{error}</p>}
            <button type="submit" disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all">
              {loading ? 'Sending...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <input type="text" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-center text-lg font-bold tracking-widest focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" autoFocus />
            {error && <p className="text-destructive text-xs text-center font-bold">{error}</p>}
            <button onClick={() => { setStep(1); setCode(''); setError(''); }} className="text-muted-foreground hover:text-foreground text-xs w-full text-center transition-colors">
              ← Change email
            </button>
            <button onClick={handleVerifyOTP} disabled={loading || code.length !== 6} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all">
              {loading ? 'Verifying...' : 'Verify & Update'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Profile() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [form, setForm] = useState({});
  const [loading, setSaving] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'success'|'error', msg: string }
  const [showPINModal, setShowPINModal] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [editing, setEditing] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [deleteImage, setDeleteImage] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [appLockEnabled, setAppLockEnabled] = useState(() => {
    const val = localStorage.getItem('applock_enabled');
    return val !== 'false'; // Default to true unless explicitly disabled
  });
  const [showBioSetup, setShowBioSetup] = useState(false);
  const [setupPin, setSetupPin] = useState('');
  const [setupError, setSetupError] = useState('');
  const fileInputRef = useRef(null);

  const [dynamicFields, setDynamicFields] = useState([]);
  const [appDetails, setAppDetails] = useState({});

  useEffect(() => {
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
  }, []);

  const showToast = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || '',
      name_telugu: user.name_telugu || '',
      email: user.email || '',
      phone: user.phone || '',
    });
    setAppDetails(user.applicationDetails || {});
    setImagePreview(user.photo_url || null);
    setDeleteImage(false);
    if (!user.profile_completed) setEditing(true);

    // Check biometric availability and status
    const checkBiometric = async () => {
      const available = await BiometricService.isAvailable();
      setBiometricAvailable(available);
      if (available) {
        const enabled = await BiometricService.isEnabled();
        setBiometricEnabled(enabled);
      }
    };
    checkBiometric();
  }, [user]);

  const handleBiometricToggle = async () => {
    if (biometricEnabled) {
      if (!window.confirm('Disable biometric login?')) return;
      const success = await BiometricService.deleteCredentials();
      if (success) {
        setBiometricEnabled(false);
        showToast('success', 'Biometric login disabled.');
      }
    } else {
      setShowBioSetup(true);
    }
  };

  const handleFinishBioSetup = async () => {
    if (setupPin.length !== 4) return setSetupError('Enter 4-digit PIN');
    setSaving(true);
    try {
      const success = await BiometricService.saveCredentials(user.phone, setupPin);
      if (success) {
        setBiometricEnabled(true);
        setShowBioSetup(false);
        setSetupPin('');
        showToast('success', 'Biometric login enabled!');
      } else {
        setSetupError('Biometric verification failed.');
      }
    } catch (err) {
      setSetupError('Setup failed. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setDeleteImage(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name?.trim()) return showToast('error', 'Full name is required.');
    setSaving(true);
    try {
      let photo_url = user.photo_url || null;
      if (imageFile) {
        const fileRef = ref(storage, `profiles/${user.uid}/${Date.now()}_${imageFile.name}`);
        
        // Fix for Capacitor Android WebView where raw File object might fail Firebase upload
        let uploadData = imageFile;
        try {
          if (imageFile.arrayBuffer) {
            uploadData = await imageFile.arrayBuffer();
          } else {
            uploadData = new Blob([imageFile], { type: imageFile.type || 'application/octet-stream' });
          }
        } catch (e) {
          console.warn('Fallback file conversion failed', e);
        }

        await uploadBytes(fileRef, uploadData, { contentType: imageFile.type || 'application/octet-stream' });
        photo_url = await getDownloadURL(fileRef);
      } else if (deleteImage) {
        photo_url = deleteField();
      }

      const updatePayload = { name: form.name.trim(), applicationDetails: appDetails };
      if (form.name_telugu?.trim()) updatePayload.name_telugu = form.name_telugu.trim();
      if (imageFile || deleteImage) updatePayload.photo_url = photo_url;

      await updateUserProfile(user.uid, updatePayload);
      if (form.email?.trim() && form.email.trim() !== user.email) {
        setShowEmailModal(true);
        showToast('success', 'Profile saved. Verify your new email to complete the change.');
      } else {
        showToast('success', 'Profile saved successfully!');
        setEditing(false);
      }
    } catch (err) {
      console.error('[Profile] Save error:', err);
      showToast('error', err.message?.includes('permission') ? 'Permission denied. Please log in again.' : 'Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!user) return <div className="p-8 animate-pulse"><div className="h-8 w-48 bg-slate-100 rounded mb-4" /></div>;

  const statusCfg = getStatusConfig(user.status || 'new');
  const personalFields = FIELDS.filter((f) => !f.group);

  const handleUpdateTabs = async (data) => {
    try {
      // Sanitize before writing
      const sanitized = Object.fromEntries(
        Object.entries(data).filter(([, v]) => v !== undefined && v !== null)
      );
      await updateDoc(doc(db, 'users', user.uid), sanitized);
      showToast('success', 'Details saved successfully!');
    } catch (error) {
      console.error('[Profile] Tab save error:', error);
      showToast('error', 'Failed to save details. Please try again.');
    }
  };


  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 lg:px-8">
      {/* Toast notification */}
      {toast && (
        <div className={`fixed right-4 top-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg transition-all duration-300 ${toast.type === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-red-200 bg-red-50 text-red-800'
          }`}>
          {toast.type === 'success'
            ? <svg className="h-4 w-4 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
            : <svg className="h-4 w-4 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          }
          {toast.msg}
        </div>
      )}

      {/* Page header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="min-w-0">
            <h1 className="font-sora text-xl font-bold text-foreground sm:text-2xl">Profile</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              ప్రొఫైల్ <span className="mx-1 text-muted-foreground/40">·</span> Manage your account details
            </p>
          </div>
        </div>
        {!editing && (
          <button
            onClick={() => setEditing(true)}
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted sm:self-auto"
          >
            <Pencil className="h-4 w-4" /> Edit Profile
          </button>
        )}
      </div>

      {!user.profile_completed && !editing && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="text-sm font-bold text-amber-600">Profile incomplete</p>
            <p className="mt-0.5 text-xs font-medium text-muted-foreground">Please fill in your details to complete your profile.</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left column — identity, status, account metadata */}
          <div className="space-y-6 lg:col-span-1">
            {/* Avatar card */}
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
              <div className="flex items-center gap-4 lg:flex-col lg:gap-3 lg:text-center">
                <div className="relative shrink-0">
                  <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted text-3xl lg:h-24 lg:w-24">
                    {imagePreview ? (
                      <img src={imagePreview} alt="Profile" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-10 w-10 text-muted-foreground/40" />
                    )}
                  </div>
                  {editing && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Change profile photo"
                      className="absolute -bottom-1 -right-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-primary text-primary-foreground shadow-md transition-colors hover:bg-primary/90"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="min-w-0 lg:w-full">
                  <p className="truncate text-base font-bold text-foreground">{user.name || 'Your Name'}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">+91 {user.phone}</p>
                  {user.client_id && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-lg border border-primary/15 bg-primary/5 px-2 py-0.5 font-sora text-[11px] font-bold tracking-wide text-primary">
                      <BadgeCheck className="h-3.5 w-3.5" /> {user.client_id}
                    </span>
                  )}
                </div>
              </div>

              <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageChange} className="hidden" />

              {editing && (
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground transition-colors hover:bg-muted"
                  >
                    <Camera className="h-3.5 w-3.5" /> {imagePreview ? 'Change photo' : 'Upload photo'}
                  </button>
                  {imagePreview && (
                    <button
                      type="button"
                      title="Remove photo"
                      aria-label="Remove profile photo"
                      onClick={() => { setImageFile(null); setImagePreview(null); setDeleteImage(true); }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact status card */}
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-subtle">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Account status</p>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold text-foreground ${statusCfg.bg} ${statusCfg.border}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dot}`} />
                  {statusCfg.label}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-foreground">{statusCfg.labelTe}</p>
              <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-xs font-semibold">
                {user.profile_completed ? (
                  <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /><span className="text-emerald-600">Profile complete</span></>
                ) : (
                  <><AlertCircle className="h-3.5 w-3.5 text-amber-500" /><span className="text-amber-600">Profile incomplete</span></>
                )}
              </div>
            </div>

            {/* Account metadata */}
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-subtle">
              <h3 className="mb-4 text-sm font-bold text-foreground">Account Info</h3>
              <dl className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Member since</dt>
                  <dd className="text-right text-sm font-semibold text-foreground">{formatDate(user.created_at)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Role</dt>
                  <dd className="text-right text-sm font-semibold capitalize text-foreground">{user.role}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Right column — editable details and security */}
          <div className="space-y-6 lg:col-span-2">
            {/* Personal details */}
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-subtle">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-sm font-bold text-foreground">Personal Details</h2>
                <p className="mt-0.5 text-xs font-medium text-muted-foreground">వ్యక్తిగత వివరాలు</p>
              </div>
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                {personalFields.map(({ key, label, labelTe, type, required, readonly }) => {
                  const isPhone = key === 'phone';
                  const emailChanged = key === 'email' && Boolean(form.email?.trim()) && form.email.trim() !== user.email;
                  const hasAction = isPhone || (emailChanged && editing);
                  return (
                    <div key={key}>
                      <label className="mb-1.5 flex flex-wrap items-baseline gap-x-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        <span>{label}{required && <span className="ml-0.5 text-destructive">*</span>}</span>
                        <span className="font-semibold normal-case tracking-normal text-muted-foreground/80">/ {labelTe}</span>
                      </label>
                      <div className="relative">
                        <input
                          type={type}
                          value={form[key] || ''}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                          disabled={!editing || readonly}
                          className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium transition-all focus:outline-none ${!editing || readonly
                              ? 'cursor-not-allowed border-border bg-muted text-muted-foreground'
                              : 'border-border bg-background text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15'
                            } ${hasAction ? 'pr-24' : ''}`}
                        />
                        {isPhone && (
                          <button
                            type="button"
                            onClick={() => setShowPhoneModal(true)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-primary/10 px-2.5 py-1.5 text-[11px] font-bold text-primary transition-colors hover:bg-primary/20"
                          >
                            Update
                          </button>
                        )}
                        {emailChanged && editing && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!form.name?.trim()) return showToast('error', 'Full name is required.');
                              setShowEmailModal(true);
                            }}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-primary/10 px-2.5 py-1.5 text-[11px] font-bold text-primary transition-colors hover:bg-primary/20"
                          >
                            Verify
                          </button>
                        )}
                      </div>
                      {isPhone && (
                        <p className="mt-1 text-[11px] font-medium text-muted-foreground">Login number · update with OTP verification</p>
                      )}
                      {key === 'email' && editing && (
                        <p className="mt-1 text-[11px] font-medium text-muted-foreground">Changing your email requires verification.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Security */}
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-subtle">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-sm font-bold text-foreground">Security &amp; Login</h2>
                <p className="mt-0.5 text-xs font-medium text-muted-foreground">భద్రత మరియు లాగిన్</p>
              </div>
              <div className="divide-y divide-border">
                <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <ShieldCheck className="h-4 w-4 text-primary" /> Login PIN
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Update your 4-digit login PIN</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPINModal(true)}
                    className="shrink-0 rounded-lg border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/20"
                  >
                    Change
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">AppLock PIN</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Require PIN after 5 minutes of inactivity</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appLockEnabled}
                    onClick={() => {
                      const newVal = !appLockEnabled;
                      setAppLockEnabled(newVal);
                      localStorage.setItem('applock_enabled', newVal ? 'true' : 'false');
                      showToast('success', newVal ? 'AppLock PIN enabled.' : 'AppLock PIN disabled.');
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${appLockEnabled ? 'bg-primary' : 'bg-muted'}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${appLockEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>

                {biometricAvailable && (
                  <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <Fingerprint className="h-4 w-4 text-primary" /> Biometric Login
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Fingerprint / Face ID</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={biometricEnabled}
                      onClick={handleBiometricToggle}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${biometricEnabled ? 'bg-primary' : 'bg-muted'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${biometricEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Applicant details */}
            {(Object.keys(appDetails).length > 0 || dynamicFields.length > 0) && (
              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-subtle">
                <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Applicant Details</h2>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">అప్లికెంట్ వివరాలు</p>
                  </div>
                  {!editing && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(true);
                        setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
                      }}
                      className="shrink-0 text-xs font-bold text-primary hover:underline"
                    >
                      Edit Details
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                  {editing ? (
                    (dynamicFields.length > 0 ? dynamicFields : Object.keys(appDetails).map(k => ({ id: k, label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }))).map(field => {
                      const val = appDetails[field.id] || '';
                      const onChange = (e) => setAppDetails(p => ({ ...p, [field.id]: e.target.value }));
                      const lowerId = field.id.toLowerCase();
                      const lowerLabel = field.label?.toLowerCase() || '';
                      const isDisabled = lowerId.includes('name') || lowerLabel.includes('name') ||
                                         lowerId.includes('relationship') || lowerLabel.includes('relationship') ||
                                         lowerId.includes('dob') || lowerLabel.includes('dob') ||
                                         lowerId.includes('date of birth') || lowerLabel.includes('date of birth') ||
                                         lowerId.includes('c/o') || lowerLabel.includes('c/o') ||
                                         lowerId.includes('care of') || lowerLabel.includes('care of') ||
                                         lowerId.includes('gender') || lowerLabel.includes('gender');
                      const isFullWidth = field.type === 'textarea';

                      return (
                        <div key={field.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
                          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            {field.label}
                          </label>
                          {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
                            <select
                              value={val}
                              onChange={onChange}
                              disabled={isDisabled}
                              className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium transition-all focus:outline-none ${isDisabled ? 'cursor-not-allowed border-border bg-muted text-muted-foreground' : 'border-border bg-background text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15'}`}
                            >
                              <option value="">Select...</option>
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
                              disabled={isDisabled}
                              rows={2}
                              className={`w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all focus:outline-none ${isDisabled ? 'cursor-not-allowed border-border bg-muted text-muted-foreground' : 'border-border bg-background text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15'}`}
                            />
                          ) : (
                            <input
                              type={field.type || 'text'}
                              value={val}
                              onChange={onChange}
                              disabled={isDisabled}
                              className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium transition-all focus:outline-none ${isDisabled ? 'cursor-not-allowed border-border bg-muted text-muted-foreground' : 'border-border bg-background text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15'}`}
                            />
                          )}
                        </div>
                      );
                    })
                  ) : (
                    Object.entries(user.applicationDetails || {}).map(([key, value]) => {
                      if (!value) return null;
                      const label = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                      return (
                        <div key={key} className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
                          <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {editing && (
          <div className="flex flex-col-reverse gap-3 rounded-2xl border border-border bg-surface p-3 shadow-subtle sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-background px-5 text-sm font-bold text-foreground transition-colors hover:bg-muted sm:w-32"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-subtle transition-colors hover:bg-primary/90 disabled:opacity-50 sm:w-44"
            >
              {loading ? (
                <><svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>Saving...</>
              ) : (
                <><CheckCircle2 className="h-4 w-4" /> Save Profile</>
              )}
            </button>
          </div>
        )}
      </form>

      {/* PIN Change Modal */}
      {showPINModal && (
        <ChangePINModal user={user} onClose={() => setShowPINModal(false)} />
      )}

      {/* Phone Update Modal */}
      {showPhoneModal && (
        <UpdatePhoneModal 
          user={user} 
          onClose={() => setShowPhoneModal(false)} 
          onUpdate={(newPhone) => {
            setForm({ ...form, phone: newPhone });
            setShowPhoneModal(false);
            showToast('success', 'Phone number updated successfully!');
            // Optional: reload page to ensure all contexts pick up the new phone,
            // or rely on firestore snapshot listener which handles it.
            window.location.reload();
          }} 
        />
      )}

      {showEmailModal && (
        <UpdateEmailModal
          user={user}
          initialEmail={form.email || ''}
          onClose={() => setShowEmailModal(false)}
          onUpdate={(newEmail) => {
            setForm({ ...form, email: newEmail });
            setShowEmailModal(false);
            setEditing(false);
            showToast('success', 'Email address updated successfully!');
            window.location.reload();
          }}
        />
      )}

      {/* Biometric Setup Modal */}
      {showBioSetup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-slide-up">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-slate-900">Setup Biometrics</h3>
              <button onClick={() => setShowBioSetup(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200 transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-8 space-y-6">
              <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto border border-amber-100">
                <Fingerprint size={32} className="text-amber-500" />
              </div>
              <div className="text-center">
                <p className="text-slate-600 text-sm font-medium">Verify your 4-digit PIN to enable biometric login.</p>
              </div>

              <div className="space-y-4">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={setupPin}
                  onChange={e => { setSetupError(''); setSetupPin(e.target.value.replace(/\D/g, '')); }}
                  placeholder="Enter 4-digit PIN"
                  className="w-full py-4 text-center text-2xl font-bold tracking-[1rem] bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
                {setupError && <p className="text-red-500 text-xs text-center font-bold">{setupError}</p>}

                <button
                  onClick={handleFinishBioSetup}
                  disabled={loading || setupPin.length !== 4}
                  className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : 'Enable Fingerprint'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
