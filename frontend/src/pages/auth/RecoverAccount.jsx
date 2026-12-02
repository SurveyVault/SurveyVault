import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendSignInLinkToEmail } from 'firebase/auth';
import { auth } from '../../services/firebase';

export default function RecoverAccount() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSendLink = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
      return setError('Please enter a valid email address.');
    }

    setLoading(true);
    try {
      const actionCodeSettings = {
        url: 'https://thesurveyvault.com/verify-email-link',
        handleCodeInApp: true,
      };

      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      window.localStorage.setItem('emailForSignIn', email);
      setSuccess(true);
    } catch (err) {
      console.error(err);
      setError('Failed to send recovery link. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif", paddingTop: 'max(env(safe-area-inset-top), 2.5rem)' }}
    >
      <div className="absolute inset-0 pointer-events-none z-0">
        <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent" />
      </div>

      <div className="relative w-full max-w-sm z-10">
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <span className="text-xl font-bold text-slate-900 tracking-tight block" style={{ fontFamily: "'Sora', sans-serif" }}>
              RECOVER <span className="text-amber-500">ACCOUNT</span>
            </span>
            <span className="text-xs text-slate-400 tracking-wide">SurveyVault Client Portal</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl shadow-slate-200/60">
          {success ? (
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Check your email</h2>
              <p className="text-slate-500 text-sm mb-6">
                We've sent a magic link to <span className="font-semibold text-slate-700">{email}</span>. Click the link to securely sign in to your account.
              </p>
              <button
                onClick={() => setSuccess(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl py-3.5 text-sm transition-all duration-200"
              >
                Send again
              </button>
            </div>
          ) : (
            <form onSubmit={handleSendLink} className="space-y-5">
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
                  Lost your phone?
                </h1>
                <p className="text-slate-500 text-sm">Enter your email address and we'll send you a secure link to sign in instantly.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setError(''); setEmail(e.target.value); }}
                  placeholder="name@example.com"
                  className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all text-base"
                  autoComplete="email"
                  autoFocus
                />
              </div>

              {error && (
                <div className="flex items-center gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-red-500 text-sm">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !email}
                className="w-full bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-semibold rounded-xl py-4 text-base transition-all duration-200 shadow-lg shadow-amber-500/20"
              >
                {loading ? 'Sending...' : 'Send Magic Link'}
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            <Link to="/login" className="text-amber-500 hover:text-amber-400 text-sm font-semibold transition-colors">
              ← Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
