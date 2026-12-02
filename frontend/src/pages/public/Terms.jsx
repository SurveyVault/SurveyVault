import React from 'react';
import { FileText } from 'lucide-react';
import Footer from '../../components/common/Footer';
import { Link } from 'react-router-dom';
import SEOHead from '../../components/common/SEOHead';

export default function Terms() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SEOHead
        title="Terms & Conditions | The Survey Vault"
        description="Read the terms and conditions for using The Survey Vault platform and land surveying services."
        canonical="/terms"
      />
      <div className="bg-white border-b border-slate-200 py-6 px-6">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/" className="text-amber-500 hover:text-amber-600 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-500" />
            Terms & Conditions
          </h1>
        </div>
      </div>
      
      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-12">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 md:p-12 prose prose-slate max-w-none">
          <p className="text-sm text-slate-500">Last Updated: {new Date().toLocaleDateString()}</p>
          
          <h2>1. Agreement to Terms</h2>
          <p>By accessing or using SurveyVault, you agree to be bound by these Terms and Conditions and our Privacy Policy. If you disagree with any part of the terms, you may not access the service.</p>

          <h2>2. Services Provided</h2>
          <p>SurveyVault facilitates the request, management, and delivery of professional land surveying services. All estimates, timelines, and deliverables are subject to the specific conditions of each site and requirement.</p>

          <h2>3. User Responsibilities</h2>
          <p>As a user, you agree to provide accurate, current, and complete information during the registration and service request process. You are responsible for safeguarding your account PIN and maintaining the security of your device.</p>

          <h2>4. Payments & Billing</h2>
          <p>Payments for services are processed securely via third-party gateways (e.g., Cashfree). Service requests require an initial processing fee or full payment as stipulated in the specific service agreement before work commences.</p>

          <h2>5. Limitation of Liability</h2>
          <p>In no event shall Bharat Land Surveyors be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or related to your use of the service or deliverables provided.</p>

          <h2>6. Changes to Terms</h2>
          <p>We reserve the right to modify or replace these terms at any time. Material changes will be communicated via the app or email.</p>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
