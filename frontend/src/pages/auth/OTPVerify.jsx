/**
 * OTPVerify.jsx
 *
 * DEPRECATED — This standalone OTP page is no longer used.
 *
 * OTP verification is now handled inline within:
 *   - Signup.jsx     (step 2 of the signup flow)
 *   - ForgotPassword.jsx (step 2 of PIN reset)
 *
 * Normal login (Phone + PIN) does NOT use OTP at all.
 *
 * This component now redirects to /login as a safety fallback.
 */

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export default function OTPVerify() {
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect immediately — this route is no longer active
    navigate('/login', { replace: true });
  }, [navigate]);

  // Brief loading state while redirect fires
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg animate-pulse">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
        </div>
        <div className="w-5 h-5 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
      </div>
    </div>
  );
}
