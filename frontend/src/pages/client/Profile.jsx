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
import { Fingerprint, X } from 'lucide-react';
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
    <div className="px-4 lg:px-8 py-6 max-w-3xl mx-auto pb-20">
      {/* Toast notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold transition-all duration-300 ${toast.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-red-50 border-red-200 text-red-800'
          }`}>
          {toast.type === 'success'
            ? <svg className="w-4 h-4 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
            : <svg className="w-4 h-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          }
          {toast.msg}
        </div>
      )}

      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm mb-6 transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-1 font-sora">Profile</h1>
          <p className="text-muted-foreground text-sm">ప్రొఫైల్ · Your account details</p>
        </div>
        {!editing && (
          <button onClick={() => setEditing(true)}
            className="flex items-center gap-2 px-4 py-2 bg-surface border border-border text-foreground rounded-xl text-sm font-medium hover:bg-muted/50 transition-all">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
            Edit
          </button>
        )}
      </div>

      {/* Status Card */}
      <div className={`flex items-center gap-4 p-4 mb-6 rounded-2xl border ${statusCfg.bg} ${statusCfg.border}`}>
        <div className={`w-10 h-10 rounded-xl ${statusCfg.bg} border ${statusCfg.border} flex items-center justify-center`}>
          <span className={`w-3 h-3 rounded-full ${statusCfg.dot} animate-pulse`} />
        </div>
        <div>
          <p className={`font-semibold text-sm ${statusCfg.color}`}>{statusCfg.label} · {statusCfg.labelTe}</p>
          <p className="text-muted-foreground text-xs">Account status</p>
        </div>
        {user.profile_completed ? (
          <div className="ml-auto flex items-center gap-1.5 text-emerald-600 text-xs font-medium">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
            Profile complete
          </div>
        ) : (
          <div className="ml-auto text-amber-600 text-xs font-medium">⚠ Incomplete</div>
        )}
      </div>

      {!user.profile_completed && !editing && (
        <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
          <p className="text-amber-600 text-sm font-bold mb-1">Profile incomplete</p>
          <p className="text-muted-foreground text-xs font-medium">Please fill in your details to complete your profile.</p>
        </div>
      )}

      <div className="space-y-6">
        <form onSubmit={handleSave} className="space-y-6">
          {/* Profile Avatar */}
          <div className="flex flex-col items-center justify-center bg-surface border border-border rounded-2xl p-5 shadow-subtle">
            <div className="relative mb-3">
              <div className="w-20 h-20 rounded-full bg-muted border-4 border-surface shadow-sm overflow-hidden flex items-center justify-center text-3xl">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-muted-foreground">👤</span>
                )}
              </div>
              {editing && (
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-7 h-7 bg-primary text-primary-foreground rounded-full flex items-center justify-center shadow-md hover:bg-primary/90 transition-colors border-2 border-surface z-10">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </button>
              )}
              {editing && imagePreview && (
                <button type="button" onClick={() => { setImageFile(null); setImagePreview(null); setDeleteImage(true); }}
                  className="absolute top-0 right-0 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow-md hover:bg-red-600 transition-colors border-2 border-surface z-10"
                  title="Remove photo">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              )}
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageChange} className="hidden" />
            </div>
            <p className="text-foreground font-bold text-sm">
              {user.name || 'Your Name'} {user.client_id ? `(${user.client_id})` : ''}
            </p>
            <p className="text-muted-foreground text-xs">+91 {user.phone}</p>
          </div>

          {/* Personal Info */}
          <div className="bg-surface border border-border rounded-2xl p-5 shadow-subtle">
            <h3 className="text-foreground font-bold text-sm mb-4 flex items-center gap-2">
              <span className="w-6 h-6 bg-primary/10 border border-primary/20 rounded-lg flex items-center justify-center text-xs">👤</span>
              Personal Details / వ్యక్తిగత వివరాలు
            </h3>
            <div className="space-y-4">
              {personalFields.map(({ key, label, labelTe, type, required, readonly }) => (
                <div key={key}>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                    {label} <span className="text-slate-300 font-medium">/ {labelTe}</span>
                    {required && <span className="text-destructive ml-1">*</span>}
                  </label>
                  <div className="relative">
                    <input
                      type={type}
                      value={form[key] || ''}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      disabled={!editing || readonly}
                      className={`w-full border rounded-xl px-4 py-2.5 text-sm font-medium transition-all focus:outline-none ${!editing || readonly
                          ? 'bg-muted border-border text-muted-foreground cursor-not-allowed'
                          : 'bg-background border-border text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary'
                        } ${key === 'phone' || key === 'email' ? 'pr-20' : ''}`}
                    />
                    {key === 'phone' && editing && (
                      <button
                        type="button"
                        onClick={() => setShowPhoneModal(true)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 bg-primary/10 text-primary text-xs font-bold rounded-lg hover:bg-primary/20 transition-colors"
                      >
                        Update
                      </button>
                    )}
                    {key === 'email' && editing && form.email?.trim() && form.email.trim() !== user.email && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!form.name?.trim()) return showToast('error', 'Full name is required.');
                          setShowEmailModal(true);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 bg-primary/10 text-primary text-xs font-bold rounded-lg hover:bg-primary/20 transition-colors"
                      >
                        Verify
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {/* Change PIN */}
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-foreground flex items-center gap-2">
                    <span className="w-4 h-4 text-primary bg-primary/10 rounded flex items-center justify-center text-[10px]">#</span>
                    Change PIN
                  </p>
                  <p className="text-[10px] font-medium text-muted-foreground mt-0.5 tracking-wider">
                    Update your 4-digit login PIN
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPINModal(true)}
                  className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold rounded-lg transition-colors border border-primary/20"
                >
                  Change
                </button>
              </div>

              {/* AppLock PIN Toggle */}
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-foreground flex items-center gap-2">
                    <span className="w-4 h-4 text-primary bg-primary/10 rounded flex items-center justify-center text-[10px]">#</span>
                    AppLock PIN
                  </p>
                  <p className="text-[10px] font-medium text-muted-foreground mt-0.5 tracking-wider">
                    Require PIN after 5 minutes of inactivity
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newVal = !appLockEnabled;
                    setAppLockEnabled(newVal);
                    localStorage.setItem('applock_enabled', newVal ? 'true' : 'false');
                    showToast('success', newVal ? 'AppLock PIN enabled.' : 'AppLock PIN disabled.');
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${appLockEnabled ? 'bg-primary' : 'bg-muted'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${appLockEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>

              {/* Biometric Toggle */}
              {biometricAvailable && (
                <div className="pt-4 border-t border-border flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Fingerprint className="w-4 h-4 text-primary" />
                      Biometric Login
                    </p>
                    <p className="text-[10px] font-medium text-muted-foreground mt-0.5 uppercase tracking-wider">
                      Fingerprint / Face ID
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleBiometricToggle}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${biometricEnabled ? 'bg-primary' : 'bg-muted'}`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${biometricEnabled ? 'translate-x-6' : 'translate-x-1'}`}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Account Info (read-only) */}
        <div className="bg-muted/30 border border-border rounded-2xl p-5">
          <h3 className="text-foreground font-bold text-sm mb-4">Account Info</h3>
          <div className="grid grid-cols-2 gap-4">
            {user.client_id && (
              <div className="col-span-2 mb-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Client ID</p>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                  <span className="text-primary font-bold text-sm font-sora tracking-wide">{user.client_id}</span>
                </div>
              </div>
            )}
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Member Since</p>
              <p className="text-foreground font-semibold text-sm">{formatDate(user.created_at)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Role</p>
              <p className="text-foreground font-semibold text-sm capitalize">{user.role}</p>
            </div>
            {user.email && (
              <div className="col-span-2 pt-4 border-t border-border mt-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Email</p>
                <p className="text-foreground font-semibold text-sm truncate">{user.email}</p>
              </div>
            )}
          </div>
        </div>

        {/* Application Details */}
        {(Object.keys(appDetails).length > 0 || dynamicFields.length > 0) && (
          <div className="bg-muted/30 border border-border rounded-2xl p-5">
            <h3 className="text-foreground font-bold text-sm mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center justify-center text-xs">📋</span>
                Applicant Details
              </div>
              {!editing && (
                <button type="button" onClick={() => {
                  setEditing(true);
                  setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
                }} className="text-primary text-xs font-bold hover:underline">
                  Edit Details
                </button>
              )}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                        {field.label}
                      </label>
                      {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
                        <select 
                          value={val} 
                          onChange={onChange}
                          disabled={isDisabled}
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm font-medium transition-all focus:outline-none ${isDisabled ? 'bg-muted border-border text-muted-foreground cursor-not-allowed' : 'bg-background border-border text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary'}`}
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
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm font-medium transition-all focus:outline-none resize-none ${isDisabled ? 'bg-muted border-border text-muted-foreground cursor-not-allowed' : 'bg-background border-border text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary'}`}
                        />
                      ) : (
                        <input
                          type={field.type || 'text'}
                          value={val}
                          onChange={onChange}
                          disabled={isDisabled}
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm font-medium transition-all focus:outline-none ${isDisabled ? 'bg-muted border-border text-muted-foreground cursor-not-allowed' : 'bg-background border-border text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary'}`}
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
                    <div key={key}>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{label}</p>
                      <p className="text-foreground font-semibold text-sm">{value}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}



        {editing && (
          <div className="flex gap-3">
            <button type="button" onClick={() => setEditing(false)}
              className="flex-1 py-3.5 bg-surface border border-border text-foreground rounded-xl text-sm font-bold hover:bg-muted transition-all">
              Cancel
            </button>
            <button type="button" disabled={loading} onClick={handleSave}
              className="flex-1 py-3.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-all shadow-subtle">
              {loading ? <><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>Saving...</> : 'Save Profile ✓'}
            </button>
          </div>
        )}
      </div>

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
