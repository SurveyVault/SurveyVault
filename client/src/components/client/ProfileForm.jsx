import { useState, useEffect } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useAuth } from "../../hooks/useAuth";
import Input from "../common/Input";
import Button from "../common/Button";

const FIELDS = [
  { key: "name",              label: "Applicant Name",          telugu: "దరఖాస్తుదారు పేరు",            type: "text",  required: true,  placeholder: "Enter applicant name" },
  { key: "name_telugu",       label: "Name in Telugu",     telugu: "తెలుగులో పేరు",           type: "text",  required: false, placeholder: "మీ పేరు నమోదు చేయండి" },
  { key: "survey_no",         label: "Survey Number",      telugu: "సర్వే నంబర్",             type: "text",  required: true,  placeholder: "e.g. 123/A" },
  { key: "village",           label: "Village / Town",     telugu: "గ్రామం / పట్టణం",         type: "text",  required: true,  placeholder: "Enter village or town" },
  { key: "mandal",            label: "Mandal",             telugu: "మండలం",                   type: "text",  required: true,  placeholder: "Enter mandal" },
  { key: "district",         label: "District",           telugu: "జిల్లా",                   type: "text",  required: true,  placeholder: "Enter district" },
  { key: "extent_acres",     label: "Extent (Acres)",     telugu: "విస్తీర్ణం (ఎకరాలు)",     type: "number",required: false, placeholder: "e.g. 2.5" },
  { key: "pattadar_name",    label: "Pattadar Name",      telugu: "పట్టాదారు పేరు",          type: "text",  required: false, placeholder: "Land owner name" },
];

function validate(form) {
  const errors = {};
  FIELDS.forEach(({ key, required, label }) => {
    if (required && !String(form[key] || "").trim()) {
      errors[key] = `${label} is required`;
    }
  });
  return errors;
}

export default function ProfileForm({ onClose, onSaved }) {
  const { user, userProfile } = useAuth();

  const buildInitial = () => {
    const ld = userProfile?.land_details || {};
    return {
      name:          userProfile?.name          || "",
      name_telugu:   userProfile?.name_telugu   || "",
      survey_no:     ld.survey_no              || "",
      village:       ld.village               || "",
      mandal:        ld.mandal                || "",
      district:      ld.district              || "",
      extent_acres:  ld.extent_acres          || "",
      pattadar_name: ld.pattadar_name         || "",
    };
  };

  const [form, setForm]       = useState(buildInitial);
  const [errors, setErrors]   = useState({});
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  useEffect(() => {
    setForm(buildInitial());
  }, [userProfile]);

  const set = (key, value) => {
    setForm((p) => ({ ...p, [key]: value }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: null }));
  };

  const handleSave = async () => {
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        name:              form.name.trim(),
        name_telugu:       form.name_telugu.trim(),
        profile_completed: true,
        updated_at:        serverTimestamp(),
        land_details: {
          survey_no:     form.survey_no.trim(),
          village:       form.village.trim(),
          mandal:        form.mandal.trim(),
          district:      form.district.trim(),
          extent_acres:  form.extent_acres ? Number(form.extent_acres) : null,
          pattadar_name: form.pattadar_name.trim(),
        },
      });
      setSaved(true);
      setTimeout(() => {
        onSaved?.();
        onClose?.();
      }, 1200);
    } catch (err) {
      console.error(err);
      setErrors({ _global: "Failed to save. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-4">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <div className="text-center">
          <p className="text-base font-bold text-slate-800">Profile Saved!</p>
          <p className="text-sm text-slate-400 mt-1">మీ ప్రొఫైల్ సేవ్ చేయబడింది</p>
        </div>
      </div>
    );
  }

  // Group fields into rows of 2
  const rows = [];
  for (let i = 0; i < FIELDS.length; i += 2) {
    rows.push(FIELDS.slice(i, i + 2));
  }

  return (
    <div className="space-y-5">
      {/* Global error */}
      {errors._global && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 flex items-center gap-2">
          <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
          </svg>
          {errors._global}
        </div>
      )}

      {/* Section: Personal */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-blue-600 rounded-full"/>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Personal Info / వ్యక్తిగత వివరాలు
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FIELDS.slice(0, 2).map((f) => (
            <Input
              key={f.key}
              label={f.label}
              labelTelugu={f.telugu}
              type={f.type}
              value={form[f.key]}
              onChange={(e) => {
                const val = f.type === 'number' ? e.target.value.replace(/[^0-9.]/g, '') : e.target.value;
                set(f.key, val);
              }}
              placeholder={f.placeholder}
              required={f.required}
              error={errors[f.key]}
            />
          ))}
        </div>
      </div>

      {/* Section: Land Details */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-green-600 rounded-full"/>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Land Details / భూమి వివరాలు
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FIELDS.slice(2).map((f) => (
            <Input
              key={f.key}
              label={f.label}
              labelTelugu={f.telugu}
              type={f.type}
              value={form[f.key]}
              onChange={(e) => {
                const val = f.type === 'number' ? e.target.value.replace(/[^0-9.]/g, '') : e.target.value;
                set(f.key, val);
              }}
              placeholder={f.placeholder}
              required={f.required}
              error={errors[f.key]}
            />
          ))}
        </div>
      </div>

      {/* Completion notice */}
      {!userProfile?.profile_completed && (
        <div className="flex items-start gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl">
          <span className="text-lg flex-shrink-0">ℹ️</span>
          <div>
            <p className="text-xs font-semibold text-amber-800">Complete your profile to access all features</p>
            <p className="text-xs text-amber-600 mt-0.5">మీ ప్రొఫైల్ పూర్తి చేయండి</p>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 pt-1">
        {onClose && (
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={saving}
            fullWidth
          >
            Cancel / రద్దు
          </Button>
        )}
        <Button
          variant="primary"
          onClick={handleSave}
          loading={saving}
          fullWidth
        >
          {userProfile?.profile_completed ? "Update Profile / అప్‌డేట్" : "Save Profile / సేవ్ చేయండి"}
        </Button>
      </div>
    </div>
  );
}
