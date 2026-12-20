import { useState, useEffect, useRef, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { createServiceRequest } from '../../services/requestService';
import { fileMetadata } from '../../services/storageMetadata';
import { createTokenInvoice } from '../../services/invoiceService';
import { db, storage, auth } from '../../services/firebase';
import { doc, updateDoc, collection, getDocs, getDoc, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { initializePayment, payViaWallet } from '../../services/paymentService';
import { processVaultTransaction } from '../../services/vaultService'; // Keep for now in case it's used elsewhere in the file
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import imageCompression from 'browser-image-compression';
import { DOCUMENT_CATEGORIES } from '../shared/DocumentManager';
import { ConfirmModal } from '../common/Modal';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { NativeSettings, AndroidSettings, IOSSettings } from 'capacitor-native-settings';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function LocationPicker({ onLocationSelect, onClose }) {
  const [pos, setPos] = useState({ lat: 17.3850, lng: 78.4867 });
  const [loading, setLoading] = useState(false);

  const MapEvents = () => {
    useMapEvents({
      click(e) { setPos(e.latlng); },
    });
    return null;
  };

  const handleConfirm = async () => {
    setLoading(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.lat}&lon=${pos.lng}&accept-language=en`);
      const data = await res.json();
      onLocationSelect(data.address || {});
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onClick={e => e.stopPropagation()}>
      <div className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden flex flex-col h-[70vh]">
        <div className="p-4 border-b flex justify-between items-center bg-muted">
          <div>
            <h3 className="font-bold text-slate-900">Drop a Pin on Your Land</h3>
            <p className="text-xs text-muted-foreground">Tap anywhere on the map to place the pin.</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-slate-900 w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200">&times;</button>
        </div>
        <div className="flex-1 relative">
          <MapContainer center={[pos.lat, pos.lng]} zoom={7} style={{ height: '100%', width: '100%', zIndex: 10 }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <Marker position={pos} />
            <MapEvents />
          </MapContainer>
        </div>
        <div className="p-4 border-t flex justify-end gap-3 bg-white">
          <button type="button" onClick={onClose} className="px-4 py-2 text-slate-600 font-bold hover:bg-muted rounded-xl">Cancel</button>
          <button type="button" onClick={handleConfirm} disabled={loading} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl">{loading ? 'Fetching...' : 'Confirm Location'}</button>
        </div>
      </div>
    </div>
  );
}

const DIR_KEYS = ['east', 'west', 'north', 'south'];
const DIR_LABELS = ['East / తూర్పు', 'West / పడమర', 'North / ఉత్తరము', 'South / దక్షిణము'];

const Field = ({ label, htmlFor, children, className = '' }) => (
  <div className={className}>
    <label htmlFor={htmlFor} className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">{label}</label>
    {children}
  </div>
);

const inputCls = "w-full border border-border rounded-xl px-4 py-2.5 text-sm bg-muted focus:bg-white focus:ring-2 focus:ring-inactive focus:outline-none";

export default function ServiceRequestModal({ user, service, onClose, isAdmin = false, isSubAdmin = false }) {
  const contextUser = useOutletContext()?.user;
  const actualUser = user || contextUser;
  const [services, setServices] = useState([]);
  const [formConfig, setFormConfig] = useState({ token_amount: 500, applicant_fields: [], land_fields: [] });
  const [documentRules, setDocumentRules] = useState([]);
  const [paymentConfig, setPaymentConfig] = useState({ use_global_token_amount: true, global_token_amount: 500 });

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch all required data concurrently
        const [snap, formDoc, paymentDoc] = await Promise.all([
          getDocs(collection(db, 'services')),
          getDoc(doc(db, 'settings', 'service_request_form')),
          getDoc(doc(db, 'settings', 'payment'))
        ]);

        // Process Services
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const enabledServices = data.filter(s => s.enabled !== false).sort((a, b) => {
          if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
          return (a.label || '').localeCompare(b.label || '');
        });
        setServices(enabledServices);

        // Process Form Config
        if (formDoc.exists()) {
          const config = formDoc.data();
          // Ensure state field exists in land_fields
          if (config.land_fields && !config.land_fields.find(f => f.id === 'land_state' || f.id === 'state')) {
            config.land_fields.push({
              id: 'land_state',
              label: 'State / రాష్ట్రం',
              type: 'text',
              enabled: true,
              required: true
            });
          }
          // Ensure boundary config exists
          if (!config.boundary_rows) {
            config.boundary_rows = [
              { id: 'east', label: 'East / తూర్పు', order: 1 },
              { id: 'west', label: 'West / పడమర', order: 2 },
              { id: 'north', label: 'North / ఉత్తరము', order: 3 },
              { id: 'south', label: 'South / దక్షిణము', order: 4 }
            ];
          }
          if (!config.boundary_columns) {
            config.boundary_columns = [
              { id: 'survey_no', label: 'Survey No / LPM Number', type: 'text', order: 1, required: false },
              { id: 'name', label: 'Name / పేరు', type: 'text', order: 2, required: false },
              { id: 'address', label: 'Address / చిరునామా', type: 'text', order: 3, required: false },
              { id: 'measurement', label: 'Measurements', type: 'text', order: 4, required: false }
            ];
          }
          setFormConfig(config);
        }

        // Process Payment Config
        if (paymentDoc.exists()) {
          setPaymentConfig(paymentDoc.data());
        }

      } catch (err) {
        console.error('Error fetching modal config', err);
      }
    };
    fetchData();

    const unsubRules = onSnapshot(collection(db, 'service_document_rules'), (snap) => {
      setDocumentRules(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    return () => unsubRules();
  }, []);

  const draftKey = `draft_service_request_${actualUser?.uid || 'guest'}`;
  const loadDraft = () => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore an unreadable draft; the form falls back to its defaults.
    }
    return null;
  };
  const draft = loadDraft();

  const [requestType, setRequestType] = useState('token');
  const [serviceType, setServiceType] = useState(service ? service.id : (draft?.serviceType || ''));
  const [subserviceType, setSubserviceType] = useState(draft?.subserviceType || '');
  const [realEstate, setRealEstate] = useState(draft?.realEstate || {
    approval: '',
    estimationCost: '',
    deal: '',
    cutoff: '',
    placeDetails: '',
  });
  const setRealEstateField = (key, value) => {
    setRealEstate((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const activeService = service || services.find(s => s.id === serviceType);
  const calculatedTokenAmount = (() => {
    if (serviceType === 'call_experts' && activeService?.tokenAmount) {
      return Number(activeService.tokenAmount);
    }
    if (paymentConfig.use_global_token_amount) {
      return Number(paymentConfig.global_token_amount || formConfig.token_amount || 500);
    }
    return Number(activeService?.tokenAmount || formConfig.token_amount || 500);
  })();
  
  const isDrawingCategory = activeService?.category?.replace(/[^a-z0-9]/gi, '').toLowerCase().includes('drawing');
  const isRealEstateCategory = activeService?.category?.replace(/[^a-z0-9]/gi, '').toLowerCase().includes('realestate');
  const isRealEstateBuy = isRealEstateCategory && subserviceType?.toLowerCase().includes('buy');
  // Start Message fresh every time, do not pre-fill previous data
  const [message, setMessage] = useState('');

  const [app, setAppRaw] = useState(draft?.app || user?.applicationDetails || {});
  const setApp = (k, v) => setAppRaw(p => {
    let finalV = v;
    if (typeof v === 'string' && k !== 'email' && k !== 'google_maps_link') finalV = v.toUpperCase();
    return { ...p, [k]: finalV };
  });

  // Start Land Details fresh every time, do not pre-fill previous data
  const [loc, setLocRaw] = useState({});
  const setLoc = (k, v) => setLocRaw(p => {
    let finalV = v;
    if (typeof v === 'string' && k !== 'email' && k !== 'google_maps_link') finalV = v.toUpperCase();
    return { ...p, [k]: finalV };
  });

  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (isDirty || message || serviceType || subserviceType || Object.keys(app).length > 0 || Object.keys(loc).length > 0) {
      localStorage.setItem(draftKey, JSON.stringify({
        requestType, serviceType, subserviceType, realEstate, message, app, loc
      }));
    }
  }, [requestType, serviceType, subserviceType, realEstate, message, app, loc, isDirty, draftKey]);

  const [categoryFiles, setCategoryFiles] = useState({});
  const filePickerRef = useRef(null);
  const uploadKeyRef = useRef(null);
  const uploadAppendRef = useRef(false);

  // Trigger file picker
  const openFilePicker = (ruleId, accept, append = false) => {
    uploadKeyRef.current = ruleId;
    uploadAppendRef.current = append;
    if (filePickerRef.current) {
      filePickerRef.current.accept = accept || '*';
      filePickerRef.current.click();
    }
  };

  const handleFilePickerChange = (e) => {
    if (!e.target.files || !e.target.files.length || !uploadKeyRef.current) return;
    const key = uploadKeyRef.current;
    const append = uploadAppendRef.current;
    const newFiles = Array.from(e.target.files);
    setCategoryFiles(prev => ({
      ...prev,
      [key]: append ? [...(prev[key] || []), ...newFiles] : newFiles,
    }));
    e.target.value = '';
  };


  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const [showConfirmClear, setShowConfirmClear] = useState(false);

  const currentStepRef = useRef(1);
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = isRealEstateBuy ? 1 : 4;

  const handleAttemptClose = () => {
    if (isDirty) setShowConfirmClose(true);
    else onClose();
  };

  const getActiveDocumentRules = () => {
    // 1. Check Service-Specific Rules
    const specificRuleDoc = documentRules.find(r => r.id === serviceType);
    if (specificRuleDoc && specificRuleDoc.rules && specificRuleDoc.rules.length > 0) {
      return specificRuleDoc.rules;
    }

    // 2. Check Category Rules
    const activeSvc = services.find(s => s.id === serviceType);
    if (activeSvc && activeSvc.category) {
      const catId = `category_${activeSvc.category.replace(/\s+/g, '_').toLowerCase()}`;
      const catRuleDoc = documentRules.find(r => r.id === catId);
      if (catRuleDoc && catRuleDoc.rules && catRuleDoc.rules.length > 0) {
        return catRuleDoc.rules;
      }
    }

    // 3. Fallback to Global Rules
    const globalRuleDoc = documentRules.find(r => r.id === 'global');
    if (globalRuleDoc && globalRuleDoc.rules && globalRuleDoc.rules.length > 0) {
      return globalRuleDoc.rules;
    }

    // 4. Default
    return DOCUMENT_CATEGORIES || [];
  };

  // Focus trap & Escape key
  const modalRef = useRef(null);
  useEffect(() => {
    if (!modalRef.current) return;

    const focusable = modalRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        handleAttemptClose();
        return;
      }
      if (e.key === 'Tab') {
        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === modalRef.current) {
            last?.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === last) {
            first?.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKey);
    modalRef.current.focus();
    return () => document.removeEventListener('keydown', handleKey);
  }, [isDirty]);

  const handleNext = () => {
    setError('');

    // Validation
    if (currentStep === 1) {
      if (!serviceType) {
        document.getElementById('serviceTypeSelect')?.focus();
        return setError('Please select a service type.');
      }
      if (isRealEstateCategory) {
        if (!realEstate.approval) return setError('Select approval: Unapproved or Approved.');
        if (realEstate.estimationCost === '' || Number.isNaN(Number(realEstate.estimationCost)) || Number(realEstate.estimationCost) < 0) {
          return setError('Enter the estimation cost.');
        }
        if (!['buy', 'sell', 'lease'].includes(realEstate.deal)) {
          return setError('Select Buying, Selling, or Lease.');
        }
        if (realEstate.deal === 'sell' && !String(realEstate.cutoff || '').trim()) {
          return setError('Enter the cutoff for a sale.');
        }
        if ((realEstate.deal === 'sell' || realEstate.deal === 'lease') && !String(realEstate.placeDetails || '').trim()) {
          return setError('Enter the place details.');
        }
      }
    } else if (currentStep === 2) {
      if (isDrawingCategory || isRealEstateCategory) {
        // Skip validation entirely
      } else {
        // Validate dynamic Land fields
        for (const field of formConfig.land_fields.filter(f => f.enabled)) {
          if (field.required && !loc[field.id]) {
            document.getElementById(field.id)?.focus();
            return setError(`Please fill the required field: ${field.label}`);
          }
        }
      }
    } else if (currentStep === 3) {
      // Validate dynamic Document Rules
      let serviceRules = getActiveDocumentRules();

      for (let i = 0; i < serviceRules.length; i++) {
        const rule = serviceRules[i];
        const ruleId = rule.id || String(i);
        if (rule.required && (!categoryFiles[ruleId] || categoryFiles[ruleId].length === 0)) {
          return setError(`Please upload required document: ${rule.label}`);
        }
      }
    }

    if (currentStep === 1 && (isDrawingCategory || isRealEstateCategory)) {
      setCurrentStep(3);
    } else {
      setCurrentStep(p => Math.min(p + 1, totalSteps));
    }
  };

  const handleBack = () => {
    setError('');
    if (currentStep === 3 && (isDrawingCategory || isRealEstateCategory)) {
      setCurrentStep(1);
    } else {
      setCurrentStep(p => Math.max(p - 1, 1));
    }
  };

  const handleFetchGPS = async () => {
    setLoading(true);
    setError('');
    try {
      let latitude, longitude;
      if (Capacitor.getPlatform() === 'web') {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true });
        });
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
      } else {
        let perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted') {
          perm = await Geolocation.requestPermissions();
          if (perm.location !== 'granted') {
            setError('Please allow location access in your app settings to use this feature.');
            setLoading(false);
            return;
          }
        }
        let position;
        try {
          position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
        } catch (e) {
          console.warn("High accuracy GPS failed, falling back to lower accuracy", e);
          try {
            position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
          } catch (lowErr) {
            console.error('GPS fetch error (both high & low accuracy):', lowErr);
            if (window.confirm("Location services appear to be disabled. Do you want to open settings to enable them?")) {
              NativeSettings.open({
                optionAndroid: AndroidSettings.Location,
                optionIOS: IOSSettings.App
              }).catch(console.error);
            }
            setError('Failed to fetch address from GPS. Make sure location is enabled.');
            setLoading(false);
            return;
          }
        }
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
      }

      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=en`);
      const data = await res.json();
      const addr = data.address || {};

      const state = addr.state || '';
      const district = addr.state_district || addr.county || '';
      const mandal = addr.county || addr.suburb || addr.city_district || '';
      const village = addr.village || addr.suburb || addr.town || addr.city || '';

      setLoc('latitude', latitude);
      setLoc('longitude', longitude);
      if (state) { setLoc('state', state); setLoc('land_state', state); }
      if (district) { setLoc('district', district); setLoc('land_district', district); }
      if (mandal) { setLoc('mandal', mandal); setLoc('land_mandal', mandal); }
      if (village) { setLoc('village', village); setLoc('land_village', village); }
      setError('');
    } catch (err) {
      console.error('GPS fetch error:', err);
      setError('Failed to fetch address from GPS. Make sure location is enabled.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Guard: do nothing - payment is triggered by the explicit Pay button
  };

  const locationForSubmit = () => {
    if (!isRealEstateCategory) return loc;
    return {
      ...loc,
      re_approval: realEstate.approval,
      re_estimation_cost: String(realEstate.estimationCost),
      re_deal: realEstate.deal,
      re_cutoff: realEstate.deal === 'sell' ? realEstate.cutoff : '',
      re_place_details: realEstate.deal === 'sell' || realEstate.deal === 'lease' ? realEstate.placeDetails : '',
    };
  };
  const realEstateForSubmit = isRealEstateCategory ? {
    approval: realEstate.approval,
    estimationCost: Number(realEstate.estimationCost) || 0,
    deal: realEstate.deal,
    cutoff: realEstate.deal === 'sell' ? realEstate.cutoff.trim() : '',
    placeDetails: realEstate.deal === 'sell' || realEstate.deal === 'lease' ? realEstate.placeDetails.trim() : '',
  } : null;

  const handlePayment = async () => {
    if (currentStep !== totalSteps) return;

    // Validate phone number
    let clientPhone = (user?.phone || '').replace(/\D/g, '');
    if (clientPhone.startsWith('91') && clientPhone.length > 10) clientPhone = clientPhone.substring(2);
    if (!/^[6-9]\d{9}$/.test(clientPhone)) {
      return setError('Please provide a valid 10-digit mobile number in your profile.');
    }

    setLoading(true);
    setError('');

    // Token from global settings or service fallback
    const tokenAmountToPay = calculatedTokenAmount;

    // Use dynamic name/phone if available, else user default
    const clientName = user?.name || 'Client';

    // 1. Upload files first
    const attachments = [];
    try {
      for (const [catId, filesArr] of Object.entries(categoryFiles)) {
        for (let i = 0; i < filesArr.length; i++) {
          let file = filesArr[i];
          if (file.type.startsWith('image/')) {
            try {
              file = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true });
            } catch (error) { console.error('Image compression failed:', error); }
          }
          const fileRef = ref(storage, `service_requests/${actualUser.uid}/${Date.now()}_${file.name}`);

          // Fix for Capacitor Android WebView where raw File object might fail Firebase upload
          let uploadData = file;
          try {
            if (file.arrayBuffer) {
              uploadData = await file.arrayBuffer();
            } else {
              uploadData = new Blob([file], { type: file.type || 'application/octet-stream' });
            }
          } catch (e) {
            console.warn('Fallback file conversion failed', e);
          }

          await uploadBytes(fileRef, uploadData, {
            contentType: file.type || 'application/octet-stream',
            ...fileMetadata(actualUser.uid, 'client', actualUser.uid),
          });
          const url = await getDownloadURL(fileRef);
          attachments.push({ name: file.name, url, category: catId, storage_path: fileRef.fullPath });
        }
      }
    } catch (err) {
      console.error("File upload failed", err);
      setError('Failed to upload files. Please try again.');
      setLoading(false);
      return;
    }

    // 2. Admin Bypass OR Drawing/Real Estate Services Bypass: Create request directly and skip payment
    if (isAdmin || isDrawingCategory || isRealEstateCategory) {
      const resultData = await createServiceRequest({
        clientId: actualUser.uid,
        client_id: actualUser.uid,
        clientName: clientName,
        phone: clientPhone.replace(/\D/g, ''),
        serviceType,
        service_type: serviceType,
        subservice: subserviceType,
        message: message.trim(),
        token_amount: isAdmin ? tokenAmountToPay : 0, // No token for drawing bypass
        applicationDetails: app,
        locationDetails: locationForSubmit(),
        realEstate: realEstateForSubmit,
        attachments,
        paymentId: isAdmin ? 'ADMIN_BYPASS' : (isRealEstateCategory ? 'REAL_ESTATE_BYPASS' : 'DRAWING_BYPASS'),
        orderId: isAdmin ? 'ADMIN_BYPASS' : (isRealEstateCategory ? 'REAL_ESTATE_BYPASS' : 'DRAWING_BYPASS'),
        initialStatus: 'pending', // automatically place in pending
        isDrawing: isDrawingCategory,
        isRealEstate: isRealEstateCategory
      });

      // Update user status if they are 'new'
      if (user.status === 'new' || user.status === 'pending') {
        try {
          await updateDoc(doc(db, 'users', actualUser.uid), {
            status: 'in-progress'
          });
        } catch (e) {
          console.error("Failed to update user status:", e);
        }
      }

      setSuccess(true);
      localStorage.removeItem(draftKey);
      setTimeout(() => { setSuccess(false); onClose(); }, 2500);
      return;
    }

    // 3. Client Flow: Create pending service request, then a server-priced invoice
    let resultData;
    let tokenInvoice;
    try {
      resultData = await createServiceRequest({
        clientId: actualUser.uid,
        client_id: actualUser.uid,
        clientName: clientName,
        phone: clientPhone.replace(/\D/g, ''),
        serviceType,
        service_type: serviceType,
        subservice: subserviceType,
        message: message.trim(),
        token_amount: tokenAmountToPay,
        applicationDetails: app,
        locationDetails: locationForSubmit(),
        realEstate: realEstateForSubmit,
        attachments,
        pendingPayment: true
      });

      tokenInvoice = await createTokenInvoice(resultData.req_doc_id);

      if (tokenInvoice.already_paid) {
        setSuccess(true);
        localStorage.removeItem(draftKey);
        setTimeout(() => { setSuccess(false); onClose(); }, 2500);
        return;
      }
    } catch (err) {
      console.error("Failed to create pending request/invoice", err);
      setError(err.message || 'Failed to create request. Please try again.');
      setLoading(false);
      return;
    }

    // 4. Initiate payment against the backend-created invoice
    await initializePayment(
      { docId: tokenInvoice.invoice_id },
      { uid: actualUser.uid, name: clientName, phone: clientPhone.replace(/\D/g, '') },
      async () => {
        // Payment successful
        await updateDoc(doc(db, 'users', actualUser.uid), {
          name: clientName,
          applicationDetails: app,
          locationDetails: loc
        });
        setSuccess(true);
        localStorage.removeItem(draftKey);
        setTimeout(() => { setSuccess(false); onClose(); }, 2500);
      },
      (errorMsg) => {
        setError(errorMsg);
        setLoading(false);
      }
    );
  };

  const handleWalletPayment = async () => {
    if (currentStep !== totalSteps) return;

    // Validate phone number
    let clientPhone = (user?.phone || '').replace(/\D/g, '');
    if (clientPhone.startsWith('91') && clientPhone.length > 10) clientPhone = clientPhone.substring(2);
    if (!/^[6-9]\d{9}$/.test(clientPhone)) {
      return setError('Please provide a valid 10-digit mobile number in your profile.');
    }

    const tokenAmountToPay = calculatedTokenAmount;

    if ((user?.vault_balance || 0) < tokenAmountToPay) {
      return setError('Insufficient wallet balance.');
    }

    setLoading(true);
    setError('');

    const clientName = user?.name || 'Client';

    // 1. Upload files first
    const attachments = [];
    try {
      for (const [catId, filesArr] of Object.entries(categoryFiles)) {
        for (let i = 0; i < filesArr.length; i++) {
          let file = filesArr[i];
          if (file.type.startsWith('image/')) {
            try {
              file = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true });
            } catch (error) { console.error('Image compression failed:', error); }
          }
          const fileRef = ref(storage, `service_requests/${actualUser.uid}/${Date.now()}_${file.name}`);

          // Fix for Capacitor Android WebView where raw File object might fail Firebase upload
          let uploadData = file;
          try {
            if (file.arrayBuffer) {
              uploadData = await file.arrayBuffer();
            } else {
              uploadData = new Blob([file], { type: file.type || 'application/octet-stream' });
            }
          } catch (e) {
            console.warn('Fallback file conversion failed', e);
          }

          await uploadBytes(fileRef, uploadData, {
            contentType: file.type || 'application/octet-stream',
            ...fileMetadata(actualUser.uid, 'client', actualUser.uid),
          });
          const url = await getDownloadURL(fileRef);
          attachments.push({ name: file.name, url, category: catId, storage_path: fileRef.fullPath });
        }
      }
    } catch (err) {
      console.error("File upload failed", err);
      setError('Failed to upload files. Please try again.');
      setLoading(false);
      return;
    }

    let resultData;
    let tokenInvoice;
    try {
      resultData = await createServiceRequest({
        clientId: actualUser.uid,
        client_id: actualUser.uid,
        clientName: clientName,
        phone: clientPhone.replace(/\D/g, ''),
        serviceType,
        service_type: serviceType,
        subservice: subserviceType,
        message: message.trim(),
        token_amount: tokenAmountToPay,
        applicationDetails: app,
        locationDetails: locationForSubmit(),
        realEstate: realEstateForSubmit,
        attachments,
        assigned_subadmin_id: isSubAdmin && auth.currentUser ? auth.currentUser.uid : '',
        pendingPayment: true
      });

      tokenInvoice = await createTokenInvoice(resultData.req_doc_id);

      if (tokenInvoice.already_paid) {
        setSuccess(true);
        localStorage.removeItem(draftKey);
        setTimeout(() => { setSuccess(false); onClose(); }, 3500);
        return;
      }

      // Process wallet deduction via Cloud Function to bypass security rules
      await new Promise((resolve, reject) => {
        payViaWallet(
          tokenInvoice.invoice_id,
          (data) => resolve(data),
          (err) => reject(new Error(err))
        );
      });

      // Update user & request. Expert access is granted server-side by the
      // wallet payment function (after a successful payment) — never here.
      const updateData = {
        name: clientName,
        applicationDetails: app,
        locationDetails: loc
      };

      await updateDoc(doc(db, 'users', actualUser.uid), updateData);

      setSuccess(true);
      localStorage.removeItem(draftKey);
      setTimeout(() => { setSuccess(false); onClose(); }, 3500);

    } catch (err) {
      console.error("Failed to process wallet payment", err);
      setError(err.message || 'Failed to process payment. Please try again.');
      setLoading(false);
    }
  };

  const renderDynamicInput = (field, state, setState) => {
    const val = state[field.id] || '';
    const onChange = (e) => {
      setState(field.id, e.target.value);
      setIsDirty(true);
    };

    const isInvalid = field.required && !val;

    if (field.id === 'extent') {
      const valStr = state[field.id] || '';
      const match = valStr.match(/^([\d.]+)\s*(.*)$/);
      const amount = match ? match[1] : valStr;
      const defaultUnits = ['Acres', 'Guntas', 'Sq.Yards', 'Sq.Mts', 'Cents', 'Hectares'];
      const unitsList = (field.options && field.options.length > 0) ? field.options : defaultUnits;
      const unit = (match && match[2]) ? match[2] : '';

      return (
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={amount}
            onChange={(e) => {
              const newVal = e.target.value.replace(/[^0-9.]/g, '');
              setState(field.id, newVal ? `${newVal} ${unit}` : '');
              setIsDirty(true);
            }}
            className={`${inputCls} flex-1`}
            placeholder={field.label}
          />
          <select
            value={unit}
            onChange={(e) => {
              setState(field.id, amount ? `${amount} ${e.target.value}` : '');
              setIsDirty(true);
            }}
            className={`${inputCls} w-[100px] sm:w-[120px] shrink-0 !px-2`}
          >
            <option value="" disabled hidden>Select</option>
            {unitsList.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      );
    }

    if (field.type === 'textarea') {
      return <textarea id={field.id} aria-invalid={isInvalid} aria-required={field.required} value={val} onChange={onChange} className={`${inputCls} resize-none`} rows={2} placeholder={field.label} />;
    } else if (field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship')) {
      let options = field.options || [];
      if (options.length === 0) {
        if (field.id === 'gender') {
          options = ['Male', 'Female', 'Others'];
        } else if (field.id === 'relationship' || field.label?.toLowerCase().includes('relationship')) {
          options = ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of'];
        }
      }
      return (
        <select id={field.id} aria-invalid={isInvalid} aria-required={field.required} value={val} onChange={onChange} className={inputCls}>
          <option value="" disabled hidden>Select...</option>
          {options.map(opt => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      );
    } else if (field.type === 'number') {
      return (
        <input
          id={field.id}
          aria-invalid={isInvalid}
          aria-required={field.required}
          type="text"
          inputMode="numeric"
          value={val}
          onChange={(e) => {
            const newVal = e.target.value.replace(/[^0-9.]/g, '');
            setState(field.id, newVal);
            setIsDirty(true);
          }}
          className={inputCls}
          placeholder={field.label}
        />
      );
    }
    if (field.type === 'date') {
      return (
        <input
          id={field.id}
          aria-invalid={isInvalid}
          aria-required={field.required}
          type="date"
          value={(() => {
            if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
              const [d, m, y] = val.split('-');
              return `${y}-${m}-${d}`;
            }
            return val;
          })()}
          onChange={(e) => {
            const newVal = e.target.value;
            if (newVal && newVal.includes('-')) {
              const [y, m, d] = newVal.split('-');
              if (y && m && d && y.length === 4) {
                setState(field.id, `${d}-${m}-${y}`);
              } else {
                setState(field.id, newVal);
              }
            } else {
              setState(field.id, '');
            }
            setIsDirty(true);
          }}
          className={inputCls}
        />
      );
    }

    return <input id={field.id} aria-invalid={isInvalid} aria-required={field.required} type={field.type} value={val} onChange={onChange} className={inputCls} placeholder={field.label} />;
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-start p-4 pt-[5vh] bg-black/60 backdrop-blur-sm overflow-y-auto" onClick={handleAttemptClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        tabIndex="-1"
        aria-labelledby="service-modal-title"
        className="w-full max-w-3xl bg-surface border border-border rounded-2xl shadow-2xl flex flex-col max-h-[90vh] my-auto"
        onClick={e => e.stopPropagation()}
      >

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0 bg-muted/30">
          <div>
            <h3 id="service-modal-title" className="font-bold text-foreground text-lg" style={{ fontFamily: "'Sora', sans-serif" }}>Book a Service / సేవను బుక్ చేయండి</h3>
            <p className="text-muted-foreground text-xs mt-0.5">Fields marked <span className="text-red-500 font-bold">*</span> are required</p>
          </div>
          <div className="flex items-center gap-3">
            {!success && (
              <button
                type="button"
                onClick={() => setShowConfirmClear(true)}
                className="text-[10px] font-bold text-red-600 uppercase tracking-wider bg-red-50 hover:bg-red-100 px-3 py-2 rounded-lg transition-colors border border-red-100"
              >
                Clear Details
              </button>
            )}
            <button onClick={handleAttemptClose} aria-label="Close modal" className="w-11 h-11 flex items-center justify-center text-muted-foreground hover:bg-muted rounded-lg transition-colors">
              <svg aria-hidden="true" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {success ? (
          <div className="flex flex-col items-center py-20 gap-4">
            <div className="w-16 h-16 rounded-full bg-active/20 border border-emerald-200 flex items-center justify-center">
              <svg className="w-8 h-8 text-active" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            </div>
            <div className="text-center">
              <p className="text-slate-900 font-bold text-lg">Request Submitted!</p>
              <p className="text-muted-foreground text-sm mt-1">మీ అభ్యర్థన పంపబడింది · Our team will contact you soon.</p>
            </div>
          </div>
        ) : (
          <>
            {/* PROGRESS BAR */}
            {!isRealEstateBuy && (
              <div className="px-6 py-5 bg-white border-b border-border hidden sm:block">
                <div className="flex items-center justify-between relative">
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-200 rounded-full"></div>
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-inactive rounded-full transition-all duration-300"
                    style={{
                      width: (isDrawingCategory || isRealEstateCategory)
                        ? (currentStep === 1 ? '0%' : currentStep === 3 ? '50%' : '100%')
                        : `${((currentStep - 1) / (totalSteps - 1)) * 100}%`
                    }}></div>
                  {((isDrawingCategory || isRealEstateCategory) ? [1, 3, 4] : [1, 2, 3, 4]).map((step, idx) => (
                    <div key={step} className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${currentStep >= step ? 'bg-inactive text-white shadow-md' : 'bg-white border-2 border-border text-muted-foreground/80'}`}>
                      {idx + 1}
                    </div>
                  ))}
                </div>
                <div className="flex justify-between mt-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  <span className={currentStep >= 1 ? 'text-inactive' : ''}>Service</span>
                  {!(isDrawingCategory || isRealEstateCategory) && <span className={currentStep >= 2 ? 'text-inactive' : ''}>Land</span>}
                  <span className={currentStep >= 3 ? 'text-inactive' : ''}>Files</span>
                  <span className={currentStep >= 4 ? 'text-inactive' : ''}>Preview</span>
                </div>
              </div>
            )}

            {/* Mobile Progress Text */}
            {!isRealEstateBuy && (
              <div className="sm:hidden px-4 py-3 bg-white border-b border-border flex justify-between items-center text-xs font-bold text-slate-600">
                <span>Step {currentStep} of {totalSteps === 4 && (isDrawingCategory || isRealEstateCategory) ? 3 : totalSteps}</span>
                <span className="text-inactive">
                  {currentStep === 1 ? 'Service Details'
                    : currentStep === 2 ? ((isDrawingCategory || isRealEstateCategory) ? 'Files' : 'Land Details')
                      : currentStep === 3 ? ((isDrawingCategory || isRealEstateCategory) ? 'Preview' : 'Files')
                        : 'Preview'}
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
              <form id="svc-req-form" onSubmit={handleSubmit} autoComplete="off" className="space-y-7">

                {/* STEP 1: SERVICE */}
                <div className={currentStep === 1 ? 'block space-y-7' : 'hidden'}>
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-6 h-6 rounded-full bg-inactive text-white text-xs font-bold flex items-center justify-center">1</span>
                      <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Service Details</h4>
                    </div>
                    {console.log('[DEBUG] serviceType:', serviceType, 'found service:', services.find(s => s.id === serviceType), 'subservices:', services.find(s => s.id === serviceType)?.subservices)}
                    {!service && (
                      <Field label={<>Service Type / సేవ రకం <span className="text-red-500">*</span></>}>
                        <select value={serviceType} onChange={e => { setServiceType(e.target.value); setSubserviceType(''); setCategoryFiles({}); setIsDirty(true); }} className={inputCls} required>
                          <option value="">Select a service...</option>
                          {services.map(s => <option key={s.id} value={s.id}>{s.label}{s.label_te ? ` · ${s.label_te}` : ''}</option>)}
                        </select>
                      </Field>
                    )}

                    {activeService?.subservices?.length > 0 && (
                      <Field label={<>Sub Service / ఉప సేవ <span className="text-red-500">*</span></>}>
                        <select value={subserviceType} onChange={e => { setSubserviceType(e.target.value); setIsDirty(true); }} className={inputCls} required>
                          <option value="">Select a sub-service...</option>
                          {activeService.subservices.map(sub => (
                            <option key={sub} value={sub}>{sub}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                    {isRealEstateCategory && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-blue-50/60 border border-blue-100 rounded-2xl">
                        <Field label={<>Approval / అప్రూవల్ <span className="text-red-500">*</span></>}>
                          <select value={realEstate.approval} onChange={(e) => setRealEstateField('approval', e.target.value)} className={inputCls} required>
                            <option value="">Select...</option>
                            <option value="unapproved">Unapproved</option>
                            <option value="approved">Approved</option>
                          </select>
                        </Field>
                        <Field label={<>Estimation cost (₹) <span className="text-red-500">*</span></>}>
                          <input type="number" min="0" value={realEstate.estimationCost} onChange={(e) => setRealEstateField('estimationCost', e.target.value)} className={inputCls} placeholder="0" required />
                        </Field>
                        <Field label={<>Buying, selling, or lease <span className="text-red-500">*</span></>} className="sm:col-span-2">
                          <select value={realEstate.deal} onChange={(e) => setRealEstateField('deal', e.target.value)} className={inputCls} required>
                            <option value="">Select...</option>
                            <option value="buy">Buying</option>
                            <option value="sell">Selling</option>
                            <option value="lease">Lease for that place</option>
                          </select>
                        </Field>
                        {realEstate.deal === 'sell' && (
                          <Field label={<>Cutoff <span className="text-red-500">*</span></>} className="sm:col-span-2">
                            <input value={realEstate.cutoff} onChange={(e) => setRealEstateField('cutoff', e.target.value)} className={inputCls} placeholder="Cutoff price or date" required />
                          </Field>
                        )}
                        {(realEstate.deal === 'sell' || realEstate.deal === 'lease') && (
                          <Field label={<>Place details <span className="text-red-500">*</span></>} className="sm:col-span-2">
                            <textarea value={realEstate.placeDetails} onChange={(e) => setRealEstateField('placeDetails', e.target.value)} rows={3} className={`${inputCls} resize-none`} placeholder="Village, survey number, landmarks" required />
                          </Field>
                        )}
                      </div>
                    )}
                    <Field label="Message / సందేశం (optional)">
                      <textarea value={message} onChange={e => setMessage(e.target.value.toUpperCase())}
                        placeholder="Any additional details about your requirement..."
                        rows={2} className={`${inputCls} resize-none uppercase`} />
                    </Field>
                  </div>
                </div>

                {/* STEP 2: LAND DETAILS */}
                <div className={currentStep === 2 ? 'block space-y-7' : 'hidden'}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-inactive text-white text-xs font-bold flex items-center justify-center">2</span>
                        <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Land Details</h4>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={handleFetchGPS} className="flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-muted px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg hover:bg-slate-200 transition-colors">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                          <span className="hidden sm:inline">My Location</span>
                        </button>
                        {/* <button type="button" onClick={() => setShowMap(true)} className="flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg hover:bg-blue-100 transition-colors">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg>
                          <span className="hidden sm:inline">Map</span>
                        </button> */}
                      </div>
                    </div>
                    {(isDrawingCategory || isRealEstateCategory) ? (
                      <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl">
                        <p className="text-slate-600 font-bold">Land details are not required for {isDrawingCategory ? 'Drawing' : 'Real Estate'} Services.</p>
                        <p className="text-sm text-slate-400 mt-2">Please click Next to proceed to Documents.</p>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {formConfig.land_fields.filter(f => f.enabled).map(field => (
                            <Field key={field.id} label={<>{field.label} {field.required && <span className="text-red-500">*</span>}</>}>
                              {renderDynamicInput(field, loc, setLoc)}
                            </Field>
                          ))}
                        </div>

                        {/* Boundaries */}
                        {formConfig.enable_land_boundaries !== false && (
                          <div className="pt-4 border-t border-border/50">
                            <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider mb-3 px-1">Land Boundaries / భూమి హద్దులు (Optional)</h4>

                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto border border-border rounded-xl">
                              <table className="w-full text-sm min-w-[540px]">
                                <thead className="bg-muted border-b border-border">
                                  <tr>
                                    <th className="p-3 text-left text-[10px] font-bold text-muted-foreground uppercase border-r border-border">Direction / దిశ</th>
                                    {(formConfig.boundary_columns || []).sort((a, b) => a.order - b.order).map(col => (
                                      <th key={col.id} className="p-3 text-left text-[10px] font-bold text-muted-foreground uppercase border-r border-border last:border-0">{col.label}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {(formConfig.boundary_rows || []).sort((a, b) => a.order - b.order).map(row => (
                                    <tr key={row.id} className="hover:bg-inactive/10/30 transition-colors">
                                      <td className="p-3 font-bold text-slate-700 bg-muted border-r border-border whitespace-nowrap text-xs">{row.label}</td>
                                      {(formConfig.boundary_columns || []).sort((a, b) => a.order - b.order).map(col => (
                                        <td key={col.id} className="p-0 border-r border-border last:border-0">
                                          <input type={col.type || 'text'}
                                            value={loc[`boundary_${row.id}_${col.id}`] || ''}
                                            onChange={e => setLoc(`boundary_${row.id}_${col.id}`, e.target.value.toUpperCase())}
                                            className="w-full p-2.5 text-sm border-none focus:ring-1 focus:ring-inactive focus:outline-none bg-transparent min-w-[90px]"
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {/* Mobile Card View */}
                            <div className="md:hidden space-y-4">
                              {(formConfig.boundary_rows || []).sort((a, b) => a.order - b.order).map(row => (
                                <div key={row.id} className="bg-muted border border-border rounded-xl p-4">
                                  <p className="font-bold text-slate-700 text-xs uppercase tracking-widest mb-3 pb-2 border-b border-border flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-inactive"></span>
                                    {row.label}
                                  </p>
                                  <div className="grid grid-cols-2 gap-3">
                                    {(formConfig.boundary_columns || []).sort((a, b) => a.order - b.order).map(col => (
                                      <div key={col.id} className={col.id === 'address' || col.id === 'measurement' ? 'col-span-2' : ''}>
                                        <label className="block text-[10px] font-bold text-muted-foreground/80 uppercase mb-1">{col.label}</label>
                                        <input type={col.type || 'text'}
                                          value={loc[`boundary_${row.id}_${col.id}`] || ''}
                                          onChange={e => setLoc(`boundary_${row.id}_${col.id}`, e.target.value)}
                                          className="w-full bg-white border border-border rounded-lg px-3 py-1.5 text-sm focus:ring-1 focus:ring-inactive outline-none"
                                          placeholder={col.label}
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* STEP 3: DOCUMENTS */}
                <div className={currentStep === 3 ? 'block space-y-7' : 'hidden'}>
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-6 h-6 rounded-full bg-inactive text-white text-xs font-bold flex items-center justify-center">3</span>
                      <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Supporting Documents</h4>
                    </div>

                    <div className="space-y-3">
                      {(() => {
                        const rulesToUse = getActiveDocumentRules();

                        if (!rulesToUse || rulesToUse.length === 0) {
                          return <div className="text-sm text-muted-foreground italic p-4 bg-muted rounded-xl text-center">No specific documents required for this service.</div>;
                        }

                        return rulesToUse.map((rule, idx) => {
                          const ruleId = rule.id || String(idx);
                          const accept = rule.accepts || rule.accept || '*';
                          const uploadedFiles = categoryFiles[ruleId] || [];
                          return (
                            <div key={ruleId} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-white border border-border rounded-xl shadow-sm gap-3">
                              <div className="flex flex-col gap-1 pr-4">
                                <span className="text-sm font-bold text-slate-800 leading-tight">{rule.label} {rule.required && <span className="text-red-500">*</span>}</span>
                                <span className="text-[10px] text-muted-foreground/80 font-medium">Accepts: {accept}</span>
                              </div>
                              <div className="shrink-0 w-full sm:w-auto">
                                {uploadedFiles.length > 0 ? (
                                  <div className="flex flex-col gap-2">
                                    {uploadedFiles.map((f, i) => (
                                      <div key={i} className="flex items-center justify-between gap-2 bg-muted px-3 py-1.5 rounded-lg border border-border/50">
                                        <span className="text-xs font-medium text-slate-600 truncate max-w-[150px]">{f.name}</span>
                                        <button type="button" onClick={() => {
                                          setCategoryFiles(prev => {
                                            const updated = { ...prev };
                                            updated[ruleId] = updated[ruleId].filter((_, index) => index !== i);
                                            if (updated[ruleId].length === 0) delete updated[ruleId];
                                            return updated;
                                          });
                                        }} className="text-muted-foreground/80 hover:text-red-600 shrink-0"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                                      </div>
                                    ))}
                                    <button type="button" onClick={() => openFilePicker(ruleId, accept, true)}
                                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 text-center mt-1 cursor-pointer">
                                      + Add another
                                    </button>
                                  </div>
                                ) : (
                                  <button type="button" onClick={() => openFilePicker(ruleId, accept, false)}
                                    className="cursor-pointer px-4 py-2 bg-muted border border-border text-slate-700 hover:bg-muted rounded-lg text-xs font-bold w-full sm:w-auto flex items-center justify-center gap-2 shadow-sm">
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                                    Upload
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>

                    {/* Real Estate specific Location Option inside Step 3 */}
                    {isRealEstateCategory && (
                      <div className="mt-8 p-5 bg-blue-50/50 border border-blue-100 rounded-xl">
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Property Location</h4>
                          <span className="text-xs bg-emerald-50 text-emerald-600 border border-emerald-100 px-2 py-0.5 rounded-md font-bold">Optional</span>
                        </div>
                        <p className="text-xs text-slate-600 mb-4">Paste a Google Maps link or exact coordinates for the property.</p>

                        <div>
                          <input type="text"
                            value={loc['google_maps_link'] || ''}
                            onChange={e => setLoc('google_maps_link', e.target.value)}
                            className="w-full bg-white border border-blue-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-300 focus:border-blue-300 outline-none transition-all placeholder-slate-400 shadow-sm"
                            placeholder="e.g., https://maps.app.goo.gl/... or 17.3850, 78.4867"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* STEP 4: PREVIEW */}
                <div className={currentStep === 4 ? 'block space-y-6' : 'hidden'}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-6 h-6 rounded-full bg-active text-white text-xs font-bold flex items-center justify-center">4</span>
                    <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Preview & Confirm</h4>
                  </div>

                  <div className="bg-muted rounded-xl p-4 border border-border space-y-4">
                    {/* Summary Blocks */}
                    <div>
                      <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-1 mb-2">Service Details</h5>
                      <p className="text-sm font-semibold text-slate-800">
                        {activeService?.label}
                        {subserviceType && ` - ${subserviceType}`}
                      </p>
                      {message && <p className="text-xs text-slate-600 mt-1 italic">Note: {message}</p>}
                    </div>

                    <div>
                      <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-1 mb-2">Applicant Details</h5>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {formConfig.applicant_fields.filter(f => f.enabled && app[f.id]).map(f => (
                          <div key={f.id}><span className="text-muted-foreground/80 text-[10px] block uppercase">{f.label}</span><span className="font-semibold text-slate-700">{app[f.id]}</span></div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-1 mb-2">Land Details</h5>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {formConfig.land_fields.filter(f => f.enabled && loc[f.id]).map(f => (
                          <div key={f.id}><span className="text-muted-foreground/80 text-[10px] block uppercase">{f.label}</span><span className="font-semibold text-slate-700">{loc[f.id]}</span></div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-1 mb-2">Documents ({Object.values(categoryFiles).flat().length})</h5>
                      <ul className="text-xs text-slate-600 list-disc list-inside">
                        {Object.values(categoryFiles).flat().map((f, i) => (
                          <li key={i} className="truncate">{f.name}</li>
                        ))}
                      </ul>
                    </div>
                  </div>



                  {/* Payment Warning Box */}
                  {!isAdmin && !isDrawingCategory && !isRealEstateCategory ? (
                    <div className="p-4 bg-active/10 border border-emerald-200 rounded-xl shadow-sm">
                      <div className="flex items-start gap-3">
                        <svg className="w-5 h-5 text-active shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <div className="flex-1">
                          <h4 className="text-sm font-bold text-emerald-900 flex justify-between items-center border-b border-emerald-200/50 pb-2 mb-2">
                            <span>Token Amount / టోకెన్ మొత్తం</span>
                            <span className="text-lg text-emerald-600 bg-white px-2 py-0.5 rounded-lg border border-emerald-100 shadow-sm">
                              ₹{calculatedTokenAmount}
                            </span>
                          </h4>
                          <div className="flex justify-between items-center text-sm font-bold text-slate-800 mt-2 mb-2">
                            <span>Final Payable Amount:</span>
                            <span>₹{calculatedTokenAmount}</span>
                          </div>
                          <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                            Slot changing is only available <strong>two times</strong>. If you attempt to change your slot more than two times, your request will be <strong>automatically cancelled</strong> and your token amount <strong>will not be refunded</strong>.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : isAdmin ? (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl shadow-sm">
                      <div className="flex items-start gap-3">
                        <svg className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <div className="flex-1">
                          <h4 className="text-sm font-bold text-amber-900 border-b border-amber-200/50 pb-2 mb-2">
                            Admin Submission
                          </h4>
                          <p className="text-xs text-amber-800 leading-relaxed font-medium">
                            You are submitting this request on behalf of the client. <strong>No payment will be collected now.</strong> The request will be saved and visible to the client when they log in to their account.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

              </form>
            </div>

            {/* Footer */}
            <div className="px-4 py-4 border-t border-border flex-shrink-0 bg-white sm:bg-muted/30 rounded-b-2xl shadow-[0_-8px_30px_-15px_rgba(0,0,0,0.1)] sm:shadow-none z-10 relative">
              {error && (
                <div className="flex items-center gap-2 p-3 mb-3 bg-red-50 border border-red-200 rounded-xl">
                  <svg className="w-4 h-4 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <p className="text-red-600 text-xs sm:text-sm">{error}</p>
                </div>
              )}

              <div className="flex gap-3 justify-between items-center">
                <button type="button" onClick={currentStep === 1 ? onClose : handleBack}
                  className="px-4 py-2 sm:px-5 sm:py-2.5 bg-muted text-slate-700 rounded-xl text-sm font-bold hover:bg-slate-200 transition-all active:scale-95">
                  {currentStep === 1 ? 'Cancel' : 'Back'}
                </button>
                <div className="flex gap-2">
                  {currentStep < totalSteps ? (
                    <button type="button" onClick={handleNext}
                      className="px-6 py-2 sm:px-8 sm:py-2.5 bg-inactive text-white font-bold rounded-xl text-sm hover:bg-inactive/100 transition-all shadow-sm active:scale-95">
                      Next Step
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      {!isAdmin && Number(user?.vault_balance || 0) >= calculatedTokenAmount && (
                        <button type="button" disabled={loading} onClick={handleWalletPayment}
                          className="px-6 py-2 sm:px-8 sm:py-2.5 bg-slate-900 text-white font-bold rounded-xl text-sm disabled:opacity-50 flex items-center gap-2 hover:bg-slate-800 transition-all shadow-sm active:scale-95">
                          {loading ? 'Processing...' : `Pay with Wallet (₹${Number(user?.vault_balance || 0).toLocaleString('en-IN')})`}
                        </button>
                      )}
                      <button type="button" disabled={loading} onClick={handlePayment}
                        className="px-6 py-2 sm:px-8 sm:py-2.5 bg-primary text-primary-foreground font-bold rounded-xl text-sm disabled:opacity-50 flex items-center gap-2 hover:bg-primary/90 transition-all shadow-sm active:scale-95">
                        {loading
                          ? <><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg><span className="hidden sm:inline">Processing...</span></>
                          : (isAdmin || isDrawingCategory || isRealEstateCategory ? <>Submit Request</> : <>Proceed with Payment</>)}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
        {/* Single shared file input - triggered programmatically via ref */}
        <input
          ref={filePickerRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFilePickerChange}
        />
      </div>

      {showMap && <LocationPicker onClose={() => setShowMap(false)} onLocationSelect={addr => {
        const d = addr.state_district || addr.county || '';
        const m = addr.suburb || addr.city_district || addr.town || '';
        const v = addr.village || addr.city || addr.town || '';
        if (d) { setLoc('district', d); setLoc('land_district', d); }
        if (m) { setLoc('mandal', m); setLoc('land_mandal', m); }
        if (v) { setLoc('village', v); setLoc('land_village', v); }
        setShowMap(false);
      }} />}

      <ConfirmModal
        open={showConfirmClose}
        onClose={() => setShowConfirmClose(false)}
        onConfirm={() => {
          setShowConfirmClose(false);
          onClose();
        }}
        title="Discard Changes?"
        message="You have unsaved changes. Are you sure you want to discard them?"
        confirmLabel="Discard"
        cancelLabel="Cancel"
        variant="danger"
      />

      <ConfirmModal
        open={showConfirmClear}
        onClose={() => setShowConfirmClear(false)}
        onConfirm={() => {
          setAppRaw({});
          setLocRaw({});
          setCategoryFiles({});
          setMessage('');
          setServiceType(service ? service.id : '');
          setSubserviceType('');
          setError('');
          setIsDirty(true);
          setShowConfirmClear(false);
        }}
        title="Clear Details"
        message="Are you sure you want to clear all form details? This will remove all entered data."
        confirmLabel="Clear Details"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
}
