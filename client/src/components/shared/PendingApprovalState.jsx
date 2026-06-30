import { Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function PendingApprovalState() {
  const navigate = useNavigate();

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="bg-white max-w-md w-full p-8 text-center rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 flex flex-col items-center">
        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mb-6 shadow-inner">
          <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center">
            <Lock strokeWidth={2} className="w-6 h-6 text-amber-500" />
          </div>
        </div>
        
        <h2 className="text-2xl font-bold text-slate-900 mb-3" style={{ fontFamily: "'Sora', sans-serif" }}>
          Pending Approval
        </h2>
        
        <p className="text-slate-500 text-sm leading-relaxed mb-8">
          Your account is currently under review by our administration team. 
          To unlock this feature, please submit a service request or wait until your account is fully activated.
        </p>

        <button 
          onClick={() => navigate('/client/services')}
          className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold py-3.5 px-6 rounded-xl transition-all shadow-md active:scale-[0.98]"
        >
          Book a Service / సేవను బుక్ చేయండి
        </button>
        
        <button 
          onClick={() => navigate('/client/dashboard')}
          className="w-full mt-3 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold py-3.5 px-6 rounded-xl transition-all border border-slate-200 active:scale-[0.98]"
        >
          Return to Dashboard
        </button>
      </div>
    </div>
  );
}
