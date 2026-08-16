import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import Footer from '../../components/common/Footer';
import { Link } from 'react-router-dom';
import SEOHead from '../../components/common/SEOHead';

export default function ContactUs() {
  const supportPhone = import.meta.env.VITE_SUPPORT_PHONE || "+91 94944 66849";
  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || "mahendrababu20";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SEOHead
        title="Contact Us | The Survey Vault"
        description="Get in touch with The Survey Vault for professional land surveying services, technical support, or project inquiries. Reach us by phone or email."
        canonical="/contact-us"
      />
      <div className="bg-white border-b border-slate-200 py-6 px-6">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/" className="text-amber-500 hover:text-amber-600 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Mail className="w-6 h-6 text-amber-500" />
            Contact Us
          </h1>
        </div>
      </div>
      
      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-12">
        <div className="grid md:grid-cols-2 gap-8">
          <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8">
            <h2 className="text-xl font-bold text-slate-900 mb-6">Get In Touch</h2>
            <p className="text-slate-600 mb-8 leading-relaxed">
              Have questions about our surveying services or need technical support with the app? Our team is here to help. Reach out to us through any of the channels below.
            </p>
            
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Phone</h3>
                  <a href={`tel:${supportPhone}`} className="text-amber-600 hover:text-amber-700">{supportPhone}</a>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Email</h3>
                  <a href={`mailto:${supportEmail}`} className="text-amber-600 hover:text-amber-700">{supportEmail}</a>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Office Location</h3>
                  <p className="text-slate-600">Bharat Land Surveyors<br/>Andhra Pradesh, India</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl shadow-xl p-8 text-white flex flex-col justify-center">
            <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center mb-6">
              <svg className="w-6 h-6 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <h2 className="text-2xl font-bold mb-4">Support Hours</h2>
            <p className="text-slate-300 mb-6 leading-relaxed">
              Our technical support and surveying consultation team is available during regular business hours to assist you.
            </p>
            <ul className="space-y-3 text-slate-200">
              <li className="flex justify-between border-b border-slate-700/50 pb-2">
                <span>Monday - Friday</span>
                <span className="font-semibold text-amber-400">9:00 AM - 6:00 PM</span>
              </li>
              <li className="flex justify-between border-b border-slate-700/50 pb-2">
                <span>Saturday</span>
                <span className="font-semibold text-amber-400">10:00 AM - 2:00 PM</span>
              </li>
              <li className="flex justify-between">
                <span>Sunday</span>
                <span className="font-semibold text-slate-400">Closed</span>
              </li>
            </ul>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
