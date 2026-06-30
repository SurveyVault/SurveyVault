import React, { useEffect } from 'react';
import { ShieldAlert, Trash2, Mail, Phone, ArrowRight, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../../components/common/Footer';

export default function DeleteAccount() {
  useEffect(() => {
    document.title = "Delete Account | SurveyVault";
    let metaDescription = document.querySelector('meta[name="description"]');
    if (!metaDescription) {
      metaDescription = document.createElement('meta');
      metaDescription.name = "description";
      document.head.appendChild(metaDescription);
    }
    metaDescription.content = "Request deletion of your SurveyVault account and learn how your personal data is removed from our platform.";
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <div className="bg-white border-b border-slate-200 py-6 px-6">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/" className="text-amber-500 hover:text-amber-600 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Trash2 className="w-6 h-6 text-red-500" />
            Delete Your SurveyVault Account
          </h1>
        </div>
      </div>
      
      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-12">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
          
          <div className="bg-slate-900 text-white p-8 md:p-12 text-center border-b-4 border-amber-500">
            <ShieldAlert className="w-16 h-16 text-amber-500 mx-auto mb-4" />
            <h2 className="text-3xl font-bold font-sora mb-3">Account Deletion Policy</h2>
            <p className="text-slate-300 max-w-2xl mx-auto text-lg">
              Learn how to permanently delete your SurveyVault account and associated data.
            </p>
          </div>

          <div className="p-8 md:p-12 space-y-12">
            
            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">1</span>
                Account Deletion Overview
              </h3>
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 text-slate-700 leading-relaxed">
                <p className="mb-4">
                  Users may request deletion of their SurveyVault account directly from within the application or by contacting SurveyVault support.
                </p>
                <p>
                  <strong>Warning:</strong> Deleting your account will permanently disable access to SurveyVault services and associated project records.
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">2</span>
                How To Delete Your Account
              </h3>
              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                  <h4 className="font-bold text-slate-900 mb-4">Self-Service Deletion</h4>
                  <ol className="space-y-3 text-slate-700 list-decimal list-inside">
                    <li>Login to SurveyVault.</li>
                    <li>Navigate to Profile.</li>
                    <li>Open Account Settings.</li>
                    <li>Select Delete Account.</li>
                    <li>Confirm deletion request.</li>
                    <li>Account will be scheduled for deletion.</li>
                  </ol>
                </div>
                
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col justify-center">
                  <h4 className="font-bold text-slate-900 mb-4">Alternative Method</h4>
                  <p className="text-slate-700 mb-4">If unable to access the account, contact support directly:</p>
                  <div className="space-y-3">
                    <a href="mailto:mahendrababu2026@gmail.com" className="flex items-center gap-3 text-primary hover:underline">
                      <Mail className="w-5 h-5 text-amber-500" />
                      mahendrababu2026@gmail.com
                    </a>
                    <a href="tel:+919494466849" className="flex items-center gap-3 text-primary hover:underline">
                      <Phone className="w-5 h-5 text-amber-500" />
                      +91 94944 66849
                    </a>
                  </div>
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">3</span>
                Data Deleted
              </h3>
              <p className="text-slate-700 mb-4">The following information will be permanently deleted:</p>
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                <ul className="grid md:grid-cols-2 gap-y-3 gap-x-6 text-slate-700">
                  {[
                    "User profile information",
                    "Name",
                    "Email address",
                    "Phone number",
                    "Login credentials",
                    "Notification preferences",
                    "Survey request history",
                    "Uploaded survey documents",
                    "Generated invoices",
                    "Internal wallet transaction history",
                    "Device notification tokens"
                  ].map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded-full bg-green-100 text-green-600 flex items-center justify-center shrink-0">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                      </div>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">4</span>
                Data That May Be Retained
              </h3>
              <div className="bg-blue-50/50 p-6 rounded-2xl border border-blue-100 text-slate-700">
                <p className="mb-4">
                  Certain information may be retained where required by law, accounting obligations, fraud prevention requirements, payment reconciliation requirements, or dispute resolution processes.
                </p>
                <p className="font-bold text-slate-900 mb-2">Examples of retained data:</p>
                <ul className="list-disc list-inside space-y-1 mb-4 text-slate-700">
                  <li>Payment transaction references</li>
                  <li>Financial audit records</li>
                  <li>Legal compliance records</li>
                </ul>
                <div className="flex items-start gap-3 bg-blue-100/50 p-4 rounded-xl">
                  <Shield className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <p className="text-sm text-blue-900">
                    <strong>Note:</strong> Retained data is highly restricted, securely stored, and not used for marketing or promotional purposes.
                  </p>
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">5</span>
                Retention Period
              </h3>
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 text-slate-700 space-y-3">
                <p className="flex items-start gap-3">
                  <ArrowRight className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  Account deletion requests are processed within 15 days.
                </p>
                <p className="flex items-start gap-3">
                  <ArrowRight className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  Associated personal data is permanently removed after the deletion process is completed.
                </p>
                <p className="flex items-start gap-3">
                  <ArrowRight className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  Legal, accounting, or payment records may be retained for up to 90 days or longer if required by applicable laws or regulatory obligations.
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="bg-amber-100 text-amber-700 w-8 h-8 rounded-full flex items-center justify-center text-sm">6</span>
                Contact Support
              </h3>
              <div className="bg-slate-900 text-white p-6 md:p-8 rounded-2xl">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <div>
                      <p className="text-slate-400 text-sm">Company Name</p>
                      <p className="font-bold text-lg">BHARAT LAND SURVEYORS</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-sm">Platform</p>
                      <p className="font-bold">SurveyVault</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-sm">Owner</p>
                      <p className="font-bold">Gade Mahendra Babu</p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <p className="text-slate-400 text-sm">Email</p>
                      <a href="mailto:mahendrababu2026@gmail.com" className="font-bold hover:text-amber-400 transition-colors">mahendrababu2026@gmail.com</a>
                    </div>
                    <div>
                      <p className="text-slate-400 text-sm">Office Number</p>
                      <p className="font-bold">76599 75952</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-sm">Mobile</p>
                      <a href="tel:+919494466849" className="font-bold hover:text-amber-400 transition-colors">+91 94944 66849</a>
                    </div>
                    <div>
                      <p className="text-slate-400 text-sm">Website</p>
                      <a href="https://thesurveyvault.com" target="_blank" rel="noopener noreferrer" className="font-bold hover:text-amber-400 transition-colors">https://thesurveyvault.com</a>
                    </div>
                  </div>
                </div>
              </div>
            </section>

          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
