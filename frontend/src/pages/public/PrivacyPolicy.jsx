import React from 'react';
import { Shield } from 'lucide-react';
import Footer from '../../components/common/Footer';
import { Link } from 'react-router-dom';
import SEOHead from '../../components/common/SEOHead';

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SEOHead
        title="Privacy Policy | The Survey Vault"
        description="Learn how The Survey Vault collects, uses, and protects your personal information. Read our full privacy policy."
        canonical="/privacy-policy"
      />
      <div className="bg-white border-b border-slate-200 py-6 px-6">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/" className="text-amber-500 hover:text-amber-600 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-500" />
            Privacy Policy
          </h1>
        </div>
      </div>
      
      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-12">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 md:p-12 prose prose-slate max-w-none">
          <p className="text-sm text-slate-500">Last Updated: {new Date().toLocaleDateString()}</p>
          
          <h2>1. Introduction</h2>
          <p>Welcome to Bharat Land Surveyors ("SurveyVault"). We are committed to protecting your personal information and your right to privacy. This Privacy Policy explains what information we collect, how we use it, and what rights you have in relation to it.</p>

          <h2>2. Information We Collect</h2>
          <p>We collect personal information that you voluntarily provide to us when registering at SurveyVault. This includes:</p>
          <ul>
            <li><strong>Personal Details:</strong> Name, phone number, and address.</li>
            <li><strong>Location Data:</strong> With your explicit permission, we collect precise GPS coordinates to fulfill land survey requests.</li>
            <li><strong>Device & Usage Data:</strong> Automatically collected information including IP addresses, browser types, and interaction logs for debugging and security.</li>
          </ul>

          <h2>3. Third-Party Technologies & Services</h2>
          <p>To provide our services, we integrate with industry-leading third-party providers. By using SurveyVault, you acknowledge our use of the following technologies:</p>
          <ul>
            <li><strong>Firebase Authentication:</strong> Used to securely verify your identity via phone number and PIN.</li>
            <li><strong>Firestore Database:</strong> Used to securely store your profile data, service requests, and activity logs.</li>
            <li><strong>Firebase Storage:</strong> Used to securely upload and serve your survey documents and deliverables.</li>
            <li><strong>Cashfree Payments:</strong> Used as our payment gateway to process transactions securely. We do not store your credit card or bank details on our servers.</li>
            <li><strong>Push Notifications (Firebase Cloud Messaging):</strong> Used to send you real-time updates regarding your service requests and invoice statuses.</li>
          </ul>

          <h2>4. Data Retention & Account Deletion</h2>
          <p>You have the right to request the deletion of your account at any time via the Profile section of the app.</p>
          <p><strong>Data Retention Statement:</strong> Deleted accounts are retained for up to 30 days for recovery and fraud-prevention purposes, after which they may be permanently removed from our active databases. Some transactional data may be retained longer strictly for legal and tax compliance.</p>

          <h2>5. How We Protect Your Data</h2>
          <p>We implement a variety of security measures to maintain the safety of your personal information, including hashed PINs, encrypted storage buckets, and strict database security rules limiting access strictly to authorized personnel and the data owner.</p>

          <h2>6. Contact Us</h2>
          <p>If you have questions or comments about this policy, you may contact us at <a href="mailto:contact@thesurveyvault.com">contact@thesurveyvault.com</a>.</p>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
