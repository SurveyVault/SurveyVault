import React from 'react';
import { CreditCard } from 'lucide-react';
import Footer from '../../components/common/Footer';
import { Link } from 'react-router-dom';
import SEOHead from '../../components/common/SEOHead';

export default function RefundPolicy() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SEOHead
        title="Refund Policy | The Survey Vault"
        description="Understand the refund and cancellation policy for The Survey Vault's land surveying services."
        canonical="/refund-policy"
      />
      <div className="bg-white border-b border-slate-200 py-6 px-6">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/" className="text-amber-500 hover:text-amber-600 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-amber-500" />
            Refund Policy
          </h1>
        </div>
      </div>
      
      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-12">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 md:p-12 prose prose-slate max-w-none">
          <p className="text-sm text-slate-500">Last Updated: {new Date().toLocaleDateString()}</p>
          
          <h2>1. Overview</h2>
          <p>At Bharat Land Surveyors, we strive to ensure our clients are fully satisfied with our services. This policy outlines the conditions under which refunds may be issued.</p>

          <h2>2. Cancellation by Client</h2>
          <p>If you cancel a service request before a surveyor has been assigned or dispatched to the location, you are eligible for a full refund of any deposits paid, minus applicable payment gateway processing fees.</p>
          <p>If cancellation occurs after a surveyor has been dispatched but before work begins, a partial refund may be issued, deducting mobilization charges.</p>

          <h2>3. Service Incompletion</h2>
          <p>If we are unable to complete the requested survey due to technical limitations on our end or unforeseen circumstances (excluding force majeure), you will receive a full refund.</p>

          <h2>4. Non-Refundable Scenarios</h2>
          <p>No refunds will be issued if the survey has been completed and deliverables (reports, maps, etc.) have been provided. Disputes regarding accuracy must be raised within 7 days of delivery for rectification, rather than a refund.</p>

          <h2>5. Refund Processing</h2>
          <p>Approved refunds will be processed to the original method of payment (e.g., Credit Card, UPI, Wallet) within 5 to 7 business days.</p>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
