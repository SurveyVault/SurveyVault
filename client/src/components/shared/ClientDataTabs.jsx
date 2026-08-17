import { useState, useEffect } from 'react';
import { db } from '../../services/firebase';
import { doc, getDoc } from 'firebase/firestore';
import RequestDocumentManager from './RequestDocumentManager';

export const APP_FIELDS = [
  { key: 'applicant_name', label: 'Applicant Name / దరఖాస్తుదారుని పేరు', required: true },
  { key: 'father_husband_name', label: 'Father/Husband Name / తండ్రి / భర్త పేరు', required: true },
  { key: 'relationship', label: 'Relationship / బంధుత్వం', required: true },
  { key: 'gender', label: 'Gender / లింగము', type: 'select', options: ['Male / పురుషుడు', 'Female / స్త్రీ', 'Other / ఇతరులు'], required: true },
  { key: 'dob', label: 'Date of Birth / పుట్టిన తేది', type: 'date', required: true },
  { key: 'door_no', label: 'Door Number / డోర్ నెంబరు', required: true },
  { key: 'locality', label: 'Locality/Landmark / లొకాలిటి / ల్యాండ్‌మార్క్', required: true },
  { key: 'pin_code', label: 'Pincode / పిన్‌కోడ్', required: true },
  { key: 'village', label: 'Residential Village / నివాస గ్రామము', required: true },
  { key: 'mandal', label: 'Mandal Name / మండలము పేరు', required: true },
  { key: 'district', label: 'District Name / జిల్లా పేరు', required: true },
];

export const LOC_FIELDS = [
  { key: 'land_village', label: 'Land Village / పొలము గల గ్రామము పేరు', required: true },
  { key: 'land_mandal', label: 'Land Mandal / పొలము గల మండలము', required: true },
  { key: 'survey_no', label: 'Survey & Sub-division No / సర్వే నెంబరు మరియు సబ్‌డివిజన్ నెంబరు', required: true },
  { key: 'extent', label: 'Extent/Area / విస్తీర్ణము', required: true },
  { key: 'document_no_year', label: 'Document Number & Year / దస్తావేజు నెంబరు మరియు సంవత్సరము', required: true },
];

export const DIRECTIONS = [
  { key: 'east', label: 'East / తూర్పు' },
  { key: 'west', label: 'West / పడమర' },
  { key: 'north', label: 'North / ఉత్తరము' },
  { key: 'south', label: 'South / దక్షిణము' }
];

export default function ClientDataTabs({ user, onSave, isSaving, readOnly = false, isAdmin = false, currentUserId, hideUploads = false, hideLocation = false }) {
  const [activeTab, setActiveTab] = useState('application');
  
  const [appData, setAppData] = useState(user?.applicationDetails || {});
  const [locData, setLocData] = useState(user?.locationDetails || {});
  
  const [dynamicAppFields, setDynamicAppFields] = useState(APP_FIELDS); // fallback to hardcoded
  const [dynamicLocFields, setDynamicLocFields] = useState(LOC_FIELDS); // fallback to hardcoded
  const [enableBoundaries, setEnableBoundaries] = useState(true);
  
  const [boundaryRows, setBoundaryRows] = useState([
    { id: 'east', label: 'East / తూర్పు', order: 1 },
    { id: 'west', label: 'West / పడమర', order: 2 },
    { id: 'north', label: 'North / ఉత్తరము', order: 3 },
    { id: 'south', label: 'South / దక్షిణము', order: 4 }
  ]);
  
  const [boundaryColumns, setBoundaryColumns] = useState([
    { id: 'survey_no', label: 'Survey No/LPM Number / సర్వే నెం/LPM', type: 'text', order: 1 },
    { id: 'name', label: 'Name / పేరు', type: 'text', order: 2 },
    { id: 'father', label: 'Father/Husband / తండ్రి/భర్త', type: 'text', order: 3 },
    { id: 'address', label: 'Address / చిరునామా', type: 'text', order: 4 }
  ]);

  useEffect(() => {
    const fetchFields = async () => {
      try {
        const dSnap = await getDoc(doc(db, 'settings', 'service_request_form'));
        if (dSnap.exists()) {
          const data = dSnap.data();
          // Map applicant fields
          const appFields = data.applicant_fields || [];
          const enabledAppFields = appFields.filter(f => f.enabled).sort((a, b) => a.order - b.order).map(f => ({
            key: f.id,
            label: f.label,
            type: f.type || 'text',
            required: f.required,
            options: f.options || []
          }));
          if (enabledAppFields.length > 0) {
            setDynamicAppFields(enabledAppFields);
          }

          // Map land fields
          const locFields = data.land_fields || [];
          // Ensure state field exists in land_fields (matching ServiceRequestModal behavior)
          if (!locFields.find(f => f.id === 'land_state' || f.id === 'state')) {
            locFields.push({
              id: 'land_state',
              label: 'State / రాష్ట్రం',
              type: 'text',
              enabled: true,
              required: true
            });
          }
          const enabledLocFields = locFields.filter(f => f.enabled).sort((a, b) => a.order - b.order).map(f => ({
            key: f.id,
            label: f.label,
            type: f.type || 'text',
            required: f.required,
            options: f.options || []
          }));
          if (enabledLocFields.length > 0) {
            setDynamicLocFields(enabledLocFields);
          }
          if (data.enable_land_boundaries !== undefined) {
            setEnableBoundaries(data.enable_land_boundaries);
          }
          if (data.boundary_rows && data.boundary_rows.length > 0) {
            setBoundaryRows(data.boundary_rows);
          }
          if (data.boundary_columns && data.boundary_columns.length > 0) {
            setBoundaryColumns(data.boundary_columns);
          }
        }
      } catch (err) {
        console.error("Failed to fetch applicant fields", err);
      }
    };
    fetchFields();
  }, []);

  const handleAppChange = (k, v) => setAppData(p => ({ ...p, [k]: v }));
  const handleLocChange = (k, v) => setLocData(p => ({ ...p, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSave) onSave({ applicationDetails: appData, locationDetails: locData, dynamicAppFields, dynamicLocFields });
  };

  const renderFields = (fields, data, onChange) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {fields.map(f => (
        <div key={f.key}>
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
            {f.label} {f.required && <span className="text-red-500">*</span>}
          </label>
          {f.type === 'select' ? (
            <select
              value={data[f.key] || f.defaultValue || ''}
              onChange={(e) => onChange(f.key, e.target.value)}
              disabled={readOnly}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-400 focus:border-transparent transition-all disabled:opacity-60"
            >
              <option value="">Select...</option>
              {f.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
            </select>
          ) : f.key === 'extent' ? (
            (() => {
              const valStr = data[f.key] || f.defaultValue || '';
              const match = valStr.match(/^([\d.]+)\s*(.*)$/);
              const amount = match ? match[1] : valStr;
              const defaultUnits = ['Acres', 'Guntas', 'Sq.Yards', 'Sq.Mts', 'Cents', 'Hectares'];
              const unitsList = (f.options && f.options.length > 0) ? f.options : defaultUnits;
              const unit = (match && match[2]) ? match[2] : unitsList[0];
              return (
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => {
                      const newVal = e.target.value.replace(/[^0-9.]/g, '');
                      onChange(f.key, newVal ? `${newVal} ${unit}` : '');
                    }}
                    disabled={readOnly}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-400 focus:border-transparent transition-all disabled:opacity-60 flex-1"
                    placeholder={f.label}
                  />
                  <select
                    value={unit}
                    onChange={(e) => {
                      onChange(f.key, amount ? `${amount} ${e.target.value}` : '');
                    }}
                    disabled={readOnly}
                    className="w-[100px] sm:w-[120px] shrink-0 border border-slate-200 rounded-xl px-2 py-2.5 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-400 focus:border-transparent transition-all disabled:opacity-60"
                  >
                    {unitsList.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              );
            })()
          ) : f.type === 'date' ? (
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                value={data[f.key] || f.defaultValue || ''}
                onChange={(e) => {
                  let val = e.target.value.replace(/\D/g, '');
                  if (val.length > 2) val = val.slice(0, 2) + '-' + val.slice(2);
                  if (val.length > 5) val = val.slice(0, 5) + '-' + val.slice(5, 9);
                  onChange(f.key, val);
                }}
                disabled={readOnly}
                placeholder="DD-MM-YYYY"
                maxLength={10}
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-400 focus:border-transparent transition-all disabled:opacity-60 pr-12"
              />
              <div className="absolute right-0 top-0 bottom-0 w-12 flex items-center justify-center overflow-hidden">
                <input
                  type="date"
                  value={(() => {
                    const val = data[f.key] || f.defaultValue || '';
                    if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
                      const [d, m, y] = val.split('-');
                      return `${y}-${m}-${d}`;
                    }
                    return '';
                  })()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val && val.includes('-')) {
                      const [y, m, d] = val.split('-');
                      if (y && m && d) {
                        onChange(f.key, `${d}-${m}-${y}`);
                      } else {
                        onChange(f.key, val);
                      }
                    } else {
                      onChange(f.key, '');
                    }
                  }}
                  disabled={readOnly}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <svg className="w-5 h-5 text-slate-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            </div>
          ) : (
            <input
              type={f.type || 'text'}
              value={data[f.key] || f.defaultValue || ''}
              onChange={(e) => onChange(f.key, e.target.value)}
              disabled={readOnly}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-400 focus:border-transparent transition-all disabled:opacity-60"
            />
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex overflow-x-auto border-b border-slate-200">
        <button
          onClick={() => setActiveTab('application')}
          className={`flex-1 py-4 px-6 text-sm font-bold whitespace-nowrap transition-colors ${
            activeTab === 'application' ? 'bg-amber-50 text-amber-600 border-b-2 border-amber-500' : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          Applicant Details
        </button>
        {!hideLocation && (
          <button
            onClick={() => setActiveTab('location')}
            className={`flex-1 py-4 px-6 text-sm font-bold whitespace-nowrap transition-colors ${
              activeTab === 'location' ? 'bg-amber-50 text-amber-600 border-b-2 border-amber-500' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            Location Details
          </button>
        )}
        {!hideUploads && (
          <button
            onClick={() => setActiveTab('uploads')}
            className={`flex-1 py-4 px-6 text-sm font-bold whitespace-nowrap transition-colors ${
              activeTab === 'uploads' ? 'bg-amber-50 text-amber-600 border-b-2 border-amber-500' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            Uploaded Documents
          </button>
        )}
      </div>

      <div className="p-6">
        {activeTab === 'application' && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {renderFields(dynamicAppFields, appData, handleAppChange)}
            {!readOnly && (
              <div className="flex justify-end pt-4">
                <button type="submit" disabled={isSaving} className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-all shadow-sm shadow-amber-500/20 disabled:opacity-50">
                  {isSaving ? 'Saving...' : 'Save Application Details'}
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'location' && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {renderFields(dynamicLocFields, locData, handleLocChange)}
            
            {enableBoundaries && (
              <>
                <h4 className="text-sm font-bold text-slate-800 mt-8 mb-4">Land Boundaries / ల్యాండ్ బౌండరీస్</h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200 mb-6">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3 whitespace-nowrap">Direction / దిక్కు</th>
                    {[...boundaryColumns].sort((a,b) => a.order - b.order).map(col => (
                      <th key={col.id} className="p-3 whitespace-nowrap border-l border-slate-200">{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[...boundaryRows].sort((a,b) => a.order - b.order).map(row => (
                    <tr key={row.id} className="bg-white">
                      <td className="p-3 font-bold text-slate-700 whitespace-nowrap bg-slate-50">{row.label}</td>
                      {[...boundaryColumns].sort((a,b) => a.order - b.order).map(col => (
                        <td key={col.id} className="p-0 border-l border-slate-200">
                          <input
                            type={col.type || 'text'}
                            value={locData[`boundary_${row.id}_${col.id}`] || ''}
                            onChange={(e) => handleLocChange(`boundary_${row.id}_${col.id}`, e.target.value)}
                            disabled={readOnly}
                            className="w-full h-full p-3 min-w-[120px] border-none focus:ring-2 focus:ring-amber-400 focus:outline-none bg-transparent disabled:opacity-60"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
            )}

            {!readOnly && (
              <div className="flex justify-end pt-4">
                <button type="submit" disabled={isSaving} className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-all shadow-sm shadow-amber-500/20 disabled:opacity-50">
                  {isSaving ? 'Saving...' : 'Save Location Details'}
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'uploads' && (
          <RequestDocumentManager
            clientId={user?.uid || user?.id}
            readOnly={false}
            isAdmin={isAdmin}
            currentUserId={currentUserId || user?.uid || user?.id}
            userStatus={user?.status}
          />
        )}
      </div>
    </div>
  );
}
