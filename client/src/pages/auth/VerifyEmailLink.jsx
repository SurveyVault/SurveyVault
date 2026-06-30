import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSignInWithEmailLink, signInWithEmailLink } from 'firebase/auth';
import { auth } from '../../services/firebase';
import { getUserDataByAuthUser } from '../../services/authService';

export default function VerifyEmailLink() {
  const [status, setStatus] = useState('verifying'); // verifying, success, error
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const verifyLink = async () => {
      if (isSignInWithEmailLink(auth, window.location.href)) {
        let email = window.localStorage.getItem('emailForSignIn');
        if (!email) {
          // User opened the link on a different device. Prompt for email.
          email = window.prompt('Please provide your email for confirmation');
        }

        if (!email) {
          setStatus('error');
          setErrorMsg('Email is required to verify the link.');
          return;
        }

        try {
          const result = await signInWithEmailLink(auth, email, window.location.href);
          window.localStorage.removeItem('emailForSignIn');
          
          const userData = await getUserDataByAuthUser(result.user);
          if (userData) {
            window.localStorage.setItem('sv_user', JSON.stringify({ uid: result.user.uid, role: userData.role }));
            setStatus('success');
            setTimeout(() => {
              navigate(userData.role === 'admin' ? '/admin/dashboard' : '/client/dashboard', { replace: true });
            }, 2000);
          } else {
            setStatus('error');
            setErrorMsg('Account data not found. Please contact support.');
          }
        } catch (error) {
          console.error(error);
          setStatus('error');
          setErrorMsg('Failed to verify the link. It may have expired or already been used.');
        }
      } else {
        setStatus('error');
        setErrorMsg('Invalid verification link.');
      }
    };

    verifyLink();
  }, [navigate]);

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl shadow-slate-200/60 max-w-sm w-full text-center">
        {status === 'verifying' && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-amber-400/30 border-t-amber-400 animate-spin" />
            <h2 className="text-xl font-bold text-slate-900">Verifying Link</h2>
            <p className="text-slate-500 text-sm">Please wait while we securely log you in...</p>
          </div>
        )}

        {status === 'success' && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Success!</h2>
            <p className="text-slate-500 text-sm">You are now logged in. Redirecting to your dashboard...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Verification Failed</h2>
            <p className="text-red-500 text-sm">{errorMsg}</p>
            <button
              onClick={() => navigate('/login')}
              className="mt-4 w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl py-3.5 text-sm transition-all"
            >
              Back to Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
