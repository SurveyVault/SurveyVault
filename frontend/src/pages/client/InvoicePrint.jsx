// import React, { useEffect, useState } from 'react';
// import { useParams } from 'react-router-dom';
// import { doc, getDoc } from 'firebase/firestore';
// import { db } from '../../services/firebase';
// import { QRCodeSVG } from 'qrcode.react';
// import numWords from 'num-words';
// import { Capacitor } from '@capacitor/core';
// import { Filesystem, Directory } from '@capacitor/filesystem';
// import { Share } from '@capacitor/share';
// import html2pdf from 'html2pdf.js';

// // Utility for precise currency formatting without symbol
// const fmt = (num) => Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// export default function InvoicePrint() {
//   const { id } = useParams();
  
//   const [invoice, setInvoice] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [isPrinting, setIsPrinting] = useState(false);

//   useEffect(() => {
//     const fetchInvoice = async () => {
//       try {
//         const snap = await getDoc(doc(db, 'invoices', id));
//         if (snap.exists()) {
//           const invData = { id: snap.id, ...snap.data() };
          
//           if (invData.client_id && !invData.client_id.startsWith('CUSTOM_')) {
//             try {
//               const userSnap = await getDoc(doc(db, 'users', invData.client_id));
//               if (userSnap.exists()) {
//                 const userData = userSnap.data();
//                 invData.client_email = userData.email;
                
//                 const extractUserAddress = (user) => {
//                   if (!user) return "";
//                   if (user.applicationDetails) {
//                     const ad = user.applicationDetails;
//                     const getVal = (keywords) => {
//                       for (const [k, v] of Object.entries(ad)) {
//                         if (keywords.some(kw => k.toLowerCase().includes(kw)) && v) return v;
//                       }
//                       return null;
//                     };
//                     const houseNo = getVal(['house', 'bldg', 'apt', 'door']);
//                     const street = getVal(['street', 'road', 'lane']);
//                     const area = getVal(['area', 'locality', 'sector']);
//                     const landmark = getVal(['landmark']);
//                     const village = getVal(['village', 'town', 'city']);
//                     const mandal = getVal(['mandal']);
//                     const district = getVal(['district']);
//                     const state = getVal(['state']);
//                     const pincode = getVal(['pin', 'zip']);
                    
//                     const parts = [
//                       houseNo ? `Door No: ${houseNo}` : null,
//                       street, area, landmark ? `landmark: ${landmark}` : null,
//                       village, mandal, district, state, pincode
//                     ].filter(Boolean);
                    
//                     if (parts.length > 0) return parts.join(', ');
//                   }
//                   if (user.locationDetails) {
//                     const ld = user.locationDetails;
//                     const parts = [ld.land_village || ld.village, ld.land_mandal || ld.mandal, ld.land_district || ld.district, ld.land_state || ld.state].filter(Boolean);
//                     if (parts.length > 0) return parts.join(', ');
//                   }
//                   return "";
//                 };
                
//                 const generatedAddress = extractUserAddress(userData);
//                 // ALWAYS override with the fresh, correct address for the invoice print
//                 if (generatedAddress) invData.client_address = generatedAddress;
//               }
//             } catch(e) { console.error('Failed to fetch user data', e); }
//           }
//           setInvoice(invData);
//         }
//       } catch (err) {
//         console.error(err);
//       } finally {
//         setLoading(false);
//       }
//     };
//     fetchInvoice();
//   }, [id]);

//   if (loading) return <div className="p-10 text-center font-sans">Loading invoice...</div>;
//   if (!invoice) return <div className="p-10 text-center font-sans">Invoice not found.</div>;

//   // --- Calculations ---
//   const isPaid = invoice.status === 'paid' || (invoice.advance_paid || 0) > 0 || (invoice.paid_amount || 0) > 0;
//   const isFullyPaid = invoice.balance_due === 0 && invoice.status !== 'quotation';
//   const isToken = invoice.invoice_type === 'advance' || invoice.payment_stage === 'token' || invoice.payment_stage === 'partial';
//   const grandTotal = Number(invoice.total_amount) || 0;
  
//   // Backwards compatibility for old invoices without items
//   const items = invoice.items || [{ 
//     description: invoice.description || 'LAND SURVEY', 
//     hsn: '998344', 
//     qty: 1, 
//     rate: invoice.taxable_amount || (Math.round((grandTotal / 1.18) * 100) / 100) 
//   }];
  
//   const taxableAmount = invoice.taxable_amount 
//     ? Number(invoice.taxable_amount) 
//     : items.reduce((sum, item) => sum + (Number(item.qty) * Number(item.rate)), 0);

//   const cgstRate = invoice.cgst_percent ?? (invoice.gst_percentage ? Number(invoice.gst_percentage)/2 : 9);
//   const sgstRate = invoice.sgst_percent ?? (invoice.gst_percentage ? Number(invoice.gst_percentage)/2 : 9);
  
//   const cgst = invoice.cgst_amount ?? Math.round((taxableAmount * (cgstRate / 100)) * 100) / 100;
//   const sgst = invoice.sgst_amount ?? Math.round((taxableAmount * (sgstRate / 100)) * 100) / 100;
  
//   const roundOff = invoice.round_off ?? Math.round((grandTotal - (taxableAmount + cgst + sgst)) * 100) / 100;

//   // Amount in words
//   const amountWords = `INR ${numWords(Math.round(grandTotal)).replace(/\b\w/g, c => c.toUpperCase())} Rupees Only. E & O.E`;

//   // Payment Link for QR Code
//   const paymentLink = `https://thesurveyvault.com/pay/${invoice.id}`;
  
//   // Dates
//   const invoiceDate = invoice.created_at?.toDate?.()?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) || "—";

//   const handlePrint = async () => {
//     if (Capacitor.getPlatform() === 'web') {
//       window.print();
//       return;
//     }

//     setIsPrinting(true);
//     try {
//       const element = document.getElementById('invoice-content');
//       if (!element) throw new Error('Invoice content not found');
      
//       const fileName = `Invoice_${invoice.invoice_id || invoice.id.slice(0,8).toUpperCase()}.pdf`;
//       const opt = {
//         margin: 0,
//         filename: fileName,
//         image: { type: 'jpeg', quality: 0.98 },
//         html2canvas: { scale: 2, useCORS: true },
//         jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
//       };

//       const pdfBase64 = await html2pdf().set(opt).from(element).outputPdf('datauristring');
      
//       // html2pdf outputs data:application/pdf;filename=generated.pdf;base64,....
//       const base64Data = pdfBase64.split(',')[1];
      
//       const savedFile = await Filesystem.writeFile({
//         path: fileName,
//         data: base64Data,
//         directory: Directory.Cache
//       });
      
//       await Share.share({
//         title: 'Invoice',
//         text: 'Here is your invoice from Bharat Land Surveyors.',
//         url: savedFile.uri,
//         dialogTitle: 'Share or Download Invoice'
//       });
      
//     } catch (err) {
//       console.error('Print error:', err);
//       alert('Failed to generate PDF. Please try again.');
//     } finally {
//       setIsPrinting(false);
//     }
//   };

//   return (
//     <div className="bg-gray-100 min-h-screen py-8 flex justify-center print:bg-white print:py-0 print:m-0">
//       <style>{`
//         @media print {
//           @page { margin: 0; }
//           body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
//         }
//       `}</style>

//       {/* Floating Action Bar (Hidden when printing) */}
//       <div className="fixed top-4 right-4 flex gap-4 print:hidden z-50" data-html2canvas-ignore="true">
//         <button 
//           onClick={() => {
//             if (window.history.length > 1) {
//               window.history.back();
//             } else {
//               window.close();
//             }
//           }}
//           className="px-6 py-2.5 bg-white text-gray-700 border border-gray-300 text-sm font-bold rounded-lg shadow-lg hover:bg-gray-50 transition-colors"
//         >
//           Back
//         </button>
//         <button 
//           onClick={handlePrint} 
//           disabled={isPrinting}
//           className="px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-lg shadow-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
//         >
//           {isPrinting ? 'Generating...' : 'Print Invoice'}
//         </button>
//       </div>

//       {/* A4 Paper Container Wrapper for Mobile */}
//       <div className="w-full overflow-x-auto pb-8 print:overflow-visible print:pb-0">
//         <div id="invoice-content" className="w-[210mm] min-w-[210mm] h-[297mm] mx-auto overflow-hidden box-border bg-white text-black font-sans text-[11px] leading-snug border-2 border-black print:border-0 relative flex flex-col">
//         <div className="flex justify-between items-center px-4 py-2 border-b-2 border-black font-bold text-blue-500 tracking-widest text-xs uppercase">
//           <div className="flex-1 text-center pl-32">
//             {(() => {
//               if (invoice.status === 'quotation') return 'QUOTATION / ESTIMATE';
//               if (invoice.service_id === 'call_experts' || invoice.service_type === 'call_experts') return isPaid ? 'CALL EXPERTS PAYMENT RECEIPT' : 'CALL EXPERTS PAYMENT REQUEST';
//               if (invoice.payment_stage === 'token') return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
//               if (invoice.payment_stage === 'partial') return isFullyPaid ? 'TAX INVOICE / RECEIPT' : (isPaid ? 'PARTIAL PAYMENT RECEIPT' : 'PARTIAL PAYMENT REQUEST');
//               if (invoice.payment_stage === 'full') return isPaid ? 'TAX INVOICE / RECEIPT' : 'TAX INVOICE';
//               if (invoice.invoice_type === 'advance') return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
//               return isPaid ? 'TAX INVOICE / RECEIPT' : 'TAX INVOICE';
//             })()}
//           </div>
//           <div className="text-right text-[10px] text-gray-600">ORIGINAL FOR RECIPIENT</div>
//         </div>

//         {/* Company Details Grid */}
//         <div className="grid grid-cols-12 border-b-2 border-black">
//           {/* Left: Logo & Company Address */}
//           <div className="col-span-6 border-r-2 border-black p-3 flex gap-4">
//             <div className="w-24 h-24 shrink-0 flex items-center justify-center">
//                <img src="/logo.png" alt="SurveyVault Logo" className="w-full h-full object-contain drop-shadow-sm" />
//             </div>
//             <div>
//               <h2 className="text-sm font-bold text-black mb-1">BHARAT LAND SURVEYORS</h2>
//               <p className="font-bold text-[10px]">Prop: G. Mahendra Babu</p>
//               <p className="w-56 mt-1 text-[10px] leading-tight">
//                 4-3-60/1, Ramannapeta, landmark near old vegetable market, Koritepadu main road, Guntur.
//               </p>
//               <p className="mt-1"><span className="font-bold">Mobile:</span> +91 9494466849</p>
//               <p><span className="font-bold">Email:</span> gademahendrababu@gmail.com</p>
//               <p className="mt-1 font-bold text-amber-700 text-[9px] uppercase tracking-wide">DGPS & ETS MACHINES ARE AVAILABLE FOR RENT</p>
//             </div>
//           </div>
          
//           {/* Middle: Invoice Info */}
//           <div className="col-span-3 border-r-2 border-black flex flex-col">
//             <div className="flex-1 p-2 border-b border-gray-400">
//               <p className="text-[10px] text-gray-600 mb-0.5">Invoice #:</p>
//               <p className="font-bold">{invoice.invoice_id || invoice.id.slice(0,8).toUpperCase()}</p>
//             </div>
//             <div className="flex-1 p-2">
//               <p className="text-[10px] text-gray-600 mb-0.5">Place of Supply:</p>
//               <p className="font-bold">37-ANDHRA PRADESH</p>
//             </div>
//           </div>

//           {/* Right: Dates */}
//           <div className="col-span-3 flex flex-col">
//             <div className="flex-1 p-2 border-b border-gray-400">
//               <p className="text-[10px] text-gray-600 mb-0.5">Invoice Date:</p>
//               <p className="font-bold">{invoiceDate}</p>
//             </div>
//             <div className="flex-1 p-2">
//               <p className="text-[10px] text-gray-600 mb-0.5">Due Date:</p>
//               <p className="font-bold">{invoiceDate}</p>
//             </div>
//           </div>
//         </div>

//         {/* Customer Details */}
//         <div className="p-3 border-b-2 border-black flex justify-between items-start">
//           <div className="flex-1">
//             <p className="text-[10px] text-gray-600 mb-1">Customer Details:</p>
//             <h3 className="font-bold text-sm">{invoice.client_name || 'Client'}</h3>
//             {invoice.client_phone && <p className="text-[10px] text-gray-800 font-medium">Ph: +91 {invoice.client_phone}</p>}
//             {invoice.client_email && <p className="text-[10px] text-gray-800 font-medium">Email: {invoice.client_email}</p>}
//             {invoice.client_address && (
//               <div className="mt-1">
//                 <p className="text-[10px] leading-tight max-w-[350px]">
//                   <span className="font-bold text-gray-600">Address: </span>
//                   {invoice.client_address}
//                 </p>
//               </div>
//             )}
//           </div>
//         </div>

//         {/* Main Item Table */}
//         <div className="flex-1 flex flex-col border-b-2 border-black">
//           {/* Table Header */}
//           <div className="grid grid-cols-12 border-b border-black font-bold bg-gray-50 text-[10px]">
//             <div className="col-span-1 p-1.5 border-r border-black text-center">#</div>
//             <div className="col-span-3 p-1.5 border-r border-black">Item</div>
//             <div className="col-span-1 p-1.5 border-r border-black text-center">HSN/SAC</div>
//             <div className="col-span-1 p-1.5 border-r border-black text-center">Tax</div>
//             <div className="col-span-1 p-1.5 border-r border-black text-right">Qty</div>
//             <div className="col-span-2 p-1.5 border-r border-black text-right">Rate / Item</div>
//             <div className="col-span-1 p-1.5 border-r border-black text-center">Per</div>
//             <div className="col-span-2 p-1.5 text-right font-bold pr-2">Amount</div>
//           </div>

//           {/* Table Body */}
//           <div className="grid grid-cols-12 flex-1 relative">
//              {/* Vertical borders for the empty space */}
//              <div className="col-span-1 border-r border-black h-full"></div>
//              <div className="col-span-3 border-r border-black h-full"></div>
//              <div className="col-span-1 border-r border-black h-full"></div>
//              <div className="col-span-1 border-r border-black h-full"></div>
//              <div className="col-span-1 border-r border-black h-full"></div>
//              <div className="col-span-2 border-r border-black h-full"></div>
//              <div className="col-span-1 border-r border-black h-full"></div>
//              <div className="col-span-2 h-full"></div>

//              {/* Absolute positioned content to flow over the vertical borders */}
//              <div className="absolute top-2 left-0 right-0 flex flex-col gap-1">
//                {items.map((item, index) => (
//                  <div className="grid grid-cols-12" key={index}>
//                     <div className="col-span-1 p-1.5 text-center">{index + 1}</div>
//                     <div className="col-span-3 p-1.5">
//                       <p className="font-bold uppercase whitespace-pre-wrap">{item.description}</p>
//                     </div>
//                     <div className="col-span-1 p-1.5 text-center">{item.hsn || '-'}</div>
//                     <div className="col-span-1 p-1.5 text-center italic">{cgstRate + sgstRate}%</div>
//                     <div className="col-span-1 p-1.5 text-right">{Number(item.qty).toFixed(2)}</div>
//                     <div className="col-span-2 p-1.5 text-right">{fmt(item.rate)}</div>
//                     <div className="col-span-1 p-1.5 text-center italic">{item.per || 'LS'}</div>
//                     <div className="col-span-2 p-1.5 text-right pr-2">{fmt(Number(item.qty) * Number(item.rate))}</div>
//                  </div>
//                ))}
//              </div>

//              {/* Absolute positioned calculations at the bottom of the table area */}
//              <div className="absolute bottom-0 left-0 right-0">
//                <div className="grid grid-cols-12 border-t border-gray-300 border-dashed">
//                  <div className="col-span-10 p-1 text-right italic font-bold">Taxable Amount</div>
//                  <div className="col-span-2 p-1 text-right pr-2">{fmt(taxableAmount)}</div>
//                </div>
//                <div className="grid grid-cols-12">
//                  <div className="col-span-10 p-1 text-right italic font-bold">CGST {cgstRate.toFixed(1)}%</div>
//                  <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst)}</div>
//                </div>
//                <div className="grid grid-cols-12">
//                  <div className="col-span-10 p-1 text-right italic font-bold">SGST {sgstRate.toFixed(1)}%</div>
//                  <div className="col-span-2 p-1 text-right pr-2">{fmt(sgst)}</div>
//                </div>
//                <div className="grid grid-cols-12">
//                  <div className="col-span-10 p-1 text-right italic font-bold">Round Off</div>
//                  <div className="col-span-2 p-1 text-right pr-2">{fmt(roundOff)}</div>
//                </div>
//              </div>
//           </div>
          
//           {/* Total Row */}
//           <div className="grid grid-cols-12 border-t border-black font-bold bg-gray-50 text-sm">
//             <div className="col-span-6 p-1.5 border-r border-black text-right italic">Total</div>
//             <div className="col-span-1 p-1.5 border-r border-black text-right"></div>
//             <div className="col-span-3 p-1.5 border-r border-black"></div>
//             <div className="col-span-2 p-1.5 text-right pr-2">₹{fmt(grandTotal)}</div>
//           </div>
//         </div>

//         {/* Amount in words */}
//         <div className="p-1.5 border-b-2 border-black text-[10px]">
//           Amount Chargeable (in words): <span className="font-bold">{amountWords}</span>
//         </div>

//         {/* Tax Table */}
//         <div className="border-b-2 border-black flex flex-col">
//           <div className="grid grid-cols-12 border-b border-black font-bold text-center bg-gray-50 text-[9px]">
//             <div className="col-span-2 p-1 border-r border-black flex items-center justify-center">HSN/ SAC</div>
//             <div className="col-span-2 p-1 border-r border-black flex items-center justify-center">Taxable Value</div>
//             <div className="col-span-3 border-r border-black flex flex-col">
//               <div className="border-b border-black p-1">Central Tax</div>
//               <div className="grid grid-cols-2">
//                 <div className="border-r border-black p-1">Rate</div>
//                 <div className="p-1">Amount</div>
//               </div>
//             </div>
//             <div className="col-span-3 border-r border-black flex flex-col">
//               <div className="border-b border-black p-1">State/UT Tax</div>
//               <div className="grid grid-cols-2">
//                 <div className="border-r border-black p-1">Rate</div>
//                 <div className="p-1">Amount</div>
//               </div>
//             </div>
//             <div className="col-span-2 p-1 flex items-center justify-center">Total Tax Amount</div>
//           </div>
          
//           <div className="grid grid-cols-12 border-b border-gray-300 text-center text-[9px]">
//             <div className="col-span-2 p-1 border-r border-black">{items[0]?.hsn || '998344'}</div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(taxableAmount)}</div>
//             <div className="col-span-1 p-1 border-r border-black">{cgstRate.toFixed(1)}%</div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(cgst)}</div>
//             <div className="col-span-1 p-1 border-r border-black">{sgstRate.toFixed(1)}%</div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(sgst)}</div>
//             <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst + sgst)}</div>
//           </div>

//           <div className="grid grid-cols-12 font-bold text-center text-[9px] bg-gray-50">
//             <div className="col-span-2 p-1 border-r border-black text-right pr-4">TOTAL</div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(taxableAmount)}</div>
//             <div className="col-span-1 p-1 border-r border-black"></div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(cgst)}</div>
//             <div className="col-span-1 p-1 border-r border-black"></div>
//             <div className="col-span-2 p-1 border-r border-black text-right">{fmt(sgst)}</div>
//             <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst + sgst)}</div>
//           </div>
//         </div>

//         {/* Amount Payable */}
//         <div className="flex justify-between p-1.5 border-b-2 border-black font-bold bg-gray-50 text-xs">
//           {(!isFullyPaid && isToken) ? (
//             <>
//               <div className="text-purple-700">
//                 {(() => {
//                   if (invoice.payment_stage === 'partial') return isPaid ? 'PARTIAL PAYMENT RECEIPT' : 'PARTIAL PAYMENT REQUEST';
//                   return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
//                 })()}
//               </div>
//               <div className="flex flex-col gap-1 items-end">
//                  <div className="flex justify-between w-48">
//                    <span className="text-gray-600">Total Invoice Value:</span>
//                    <span>₹{fmt(grandTotal)}</span>
//                  </div>
//                  <div className="flex justify-between w-48 text-blue-600">
//                    <span>Amount Requested:</span>
//                    <span>₹{fmt(invoice.token_amount || 0)}</span>
//                  </div>
//                  {isPaid && (
//                    <div className="flex justify-between w-48 text-green-700">
//                      <span>Amount Received:</span>
//                      <span>₹{fmt(invoice.advance_paid || invoice.token_amount)}</span>
//                    </div>
//                  )}
//                  <div className="flex justify-between w-48 text-red-600">
//                    <span>Balance Remaining:</span>
//                    <span>₹{fmt(grandTotal - (invoice.advance_paid || 0))}</span>
//                  </div>
//               </div>
//             </>
//           ) : (
//             <>
//               <div className="text-blue-700">Final Tax Invoice</div>
//               <div className="flex flex-col gap-1 items-end">
//                  <div className="flex justify-between w-48">
//                    <span className="text-gray-600">Total Invoice Value:</span>
//                    <span>₹{fmt(grandTotal)}</span>
//                  </div>
//                  {invoice.wallet_discount > 0 && (
//                    <div className="flex justify-between w-48 text-emerald-600">
//                      <span>Wallet Discount:</span>
//                      <span>- ₹{fmt(invoice.wallet_discount)}</span>
//                    </div>
//                  )}
//                  <div className="flex justify-between w-48 text-green-700">
//                    <span>Amount Received:</span>
//                    <span>₹{fmt(invoice.paid_amount || invoice.advance_paid || 0)}</span>
//                  </div>
//                  <div className="flex justify-between w-48 text-red-600 border-t border-gray-300 pt-1 mt-1">
//                    <span>Balance Due:</span>
//                    <span>₹{fmt(invoice.balance_due || 0)}</span>
//                  </div>
//               </div>
//             </>
//           )}
//         </div>

//         {/* Footer: Bank, QR, Signature */}
//         <div className="flex h-40">
//           {/* Bank Details */}
//           <div className="flex-1 p-3 border-r-2 border-black flex flex-col justify-between">
//             <div>
//               <p className="font-bold text-[10px] mb-2">Bank Details:</p>
//               <div className="grid grid-cols-4 gap-2">
//                 <div className="col-span-1 text-gray-600">Bank:</div>
//                 <div className="col-span-3 font-bold">South Indian Bank</div>
//                 <div className="col-span-1 text-gray-600">Account #:</div>
//                 <div className="col-span-3 font-bold">0378073000000855</div>
//                 <div className="col-span-1 text-gray-600">IFSC Code:</div>
//                 <div className="col-span-3 font-bold">SIBL0000378</div>
//                 <div className="col-span-1 text-gray-600">Branch:</div>
//                 <div className="col-span-3 font-bold">KORITEPADU</div>
//               </div>
//             </div>
//           </div>

//           {/* QR Code */}
//           <div className="w-48 p-3 border-r-2 border-black flex flex-col items-center">
//             <p className="text-[10px] mb-2 font-bold w-full text-left">Pay using QR / UPI:</p>
//             <div className="p-1 bg-white border border-gray-200 shadow-sm rounded-lg">
//               <QRCodeSVG value={paymentLink} size={90} />
//             </div>
//             <p className="text-[8px] text-gray-500 mt-2 text-center">Scan for Secure Online Payment</p>
//           </div>

//           {/* Signature */}
//           <div className="w-64 p-3 flex flex-col justify-between items-end relative overflow-hidden">
//              <p className="text-[10px] text-gray-600">For BHARAT LAND SURVEYORS</p>
             
//              {/* Signature Stamp Placeholder */}
//              <div className="w-24 h-24 rounded-full border-2 border-dashed border-blue-300 absolute top-8 right-6 flex items-center justify-center -rotate-12 opacity-50 text-blue-400 text-[10px] text-center font-bold">
//                INSERT STAMP<br/>IMAGE HERE
//              </div>

//              <p className="text-[10px] text-gray-600">Authorized Signatory</p>
//           </div>
//         </div>
//       </div>
//       </div>
//     </div>
//   );
// }










import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { QRCodeSVG } from 'qrcode.react';
import numWords from 'num-words';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import html2pdf from 'html2pdf.js';

// Utility for precise currency formatting without symbol
const fmt = (num) => Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InvoicePrint() {
  const { id } = useParams();
  
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const fetchInvoice = async () => {
      try {
        const snap = await getDoc(doc(db, 'invoices', id));
        if (snap.exists()) {
          const invData = { id: snap.id, ...snap.data() };
          
          if (invData.client_id && !invData.client_id.startsWith('CUSTOM_')) {
            try {
              const userSnap = await getDoc(doc(db, 'users', invData.client_id));
              if (userSnap.exists()) {
                const userData = userSnap.data();
                invData.client_email = userData.email;
                
                const extractUserAddress = (user) => {
                  if (!user) return "";
                  if (user.applicationDetails) {
                    const ad = user.applicationDetails;
                    const getVal = (keywords) => {
                      for (const [k, v] of Object.entries(ad)) {
                        if (keywords.some(kw => k.toLowerCase().includes(kw)) && v) return v;
                      }
                      return null;
                    };
                    const houseNo = getVal(['house', 'bldg', 'apt', 'door']);
                    const street = getVal(['street', 'road', 'lane']);
                    const area = getVal(['area', 'locality', 'sector']);
                    const landmark = getVal(['landmark']);
                    const village = getVal(['village', 'town', 'city']);
                    const mandal = getVal(['mandal']);
                    const district = getVal(['district']);
                    const state = getVal(['state']);
                    const pincode = getVal(['pin', 'zip']);
                    
                    const parts = [
                      houseNo ? `Door No: ${houseNo}` : null,
                      street, area, landmark ? `landmark: ${landmark}` : null,
                      village, mandal, district, state, pincode
                    ].filter(Boolean);
                    
                    if (parts.length > 0) return parts.join(', ');
                  }
                  if (user.locationDetails) {
                    const ld = user.locationDetails;
                    const parts = [ld.land_village || ld.village, ld.land_mandal || ld.mandal, ld.land_district || ld.district, ld.land_state || ld.state].filter(Boolean);
                    if (parts.length > 0) return parts.join(', ');
                  }
                  return "";
                };
                
                const generatedAddress = extractUserAddress(userData);
                // ALWAYS override with the fresh, correct address for the invoice print
                if (generatedAddress) invData.client_address = generatedAddress;
              }
            } catch(e) { console.error('Failed to fetch user data', e); }
          }
          setInvoice(invData);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchInvoice();
  }, [id]);

  if (loading) return <div className="p-10 text-center font-sans">Loading invoice...</div>;
  if (!invoice) return <div className="p-10 text-center font-sans">Invoice not found.</div>;

  // --- Calculations ---
  const isPaid = invoice.status === 'paid' || (invoice.advance_paid || 0) > 0 || (invoice.paid_amount || 0) > 0;
  const isFullyPaid = invoice.balance_due === 0 && invoice.status !== 'quotation';
  const isToken = invoice.invoice_type === 'advance' || invoice.payment_stage === 'token' || invoice.payment_stage === 'partial';
  const grandTotal = Number(invoice.total_amount) || 0;
  
  // Backwards compatibility for old invoices without items
  const items = invoice.items || [{ 
    description: invoice.description || 'LAND SURVEY', 
    hsn: '998344', 
    qty: 1, 
    rate: invoice.taxable_amount || (Math.round((grandTotal / 1.18) * 100) / 100) 
  }];
  
  const taxableAmount = invoice.taxable_amount 
    ? Number(invoice.taxable_amount) 
    : items.reduce((sum, item) => sum + (Number(item.qty) * Number(item.rate)), 0);

  const cgstRate = invoice.cgst_percent ?? (invoice.gst_percentage ? Number(invoice.gst_percentage)/2 : 9);
  const sgstRate = invoice.sgst_percent ?? (invoice.gst_percentage ? Number(invoice.gst_percentage)/2 : 9);
  
  const cgst = invoice.cgst_amount ?? Math.round((taxableAmount * (cgstRate / 100)) * 100) / 100;
  const sgst = invoice.sgst_amount ?? Math.round((taxableAmount * (sgstRate / 100)) * 100) / 100;
  
  const roundOff = invoice.round_off ?? Math.round((grandTotal - (taxableAmount + cgst + sgst)) * 100) / 100;

  // Amount in words
  const amountWords = `INR ${numWords(Math.round(grandTotal)).replace(/\b\w/g, c => c.toUpperCase())} Rupees Only. E & O.E`;

  // Payment Link for QR Code
  const paymentLink = `https://thesurveyvault.com/pay/${invoice.id}`;
  
  // Dates
  const invoiceDate = invoice.created_at?.toDate?.()?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) || "—";

  const handlePrint = async () => {
    if (Capacitor.getPlatform() === 'web') {
      window.print();
      return;
    }

    setIsPrinting(true);
    try {
      const element = document.getElementById('invoice-content');
      if (!element) throw new Error('Invoice content not found');
      
      const fileName = `Invoice_${invoice.invoice_id || invoice.id.slice(0,8).toUpperCase()}.pdf`;
      const opt = {
        margin: 0,
        filename: fileName,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      const pdfBase64 = await html2pdf().set(opt).from(element).outputPdf('datauristring');
      
      // html2pdf outputs data:application/pdf;filename=generated.pdf;base64,....
      const base64Data = pdfBase64.split(',')[1];
      
      const savedFile = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache
      });
      
      await Share.share({
        title: 'Invoice',
        text: 'Here is your invoice from Bharat Land Surveyors.',
        url: savedFile.uri,
        dialogTitle: 'Share or Download Invoice'
      });
      
    } catch (err) {
      console.error('Print error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="bg-gray-100 min-h-screen py-8 flex justify-center print:bg-white print:py-0 print:m-0">
      <style>{`
        @media print {
          @page { margin: 0; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
        }
      `}</style>

      {/* Floating Action Bar (Hidden when printing) */}
      <div className="fixed top-4 right-4 flex gap-4 print:hidden z-50" data-html2canvas-ignore="true">
        <button 
          onClick={() => {
            if (window.history.length > 1) {
              window.history.back();
            } else {
              window.close();
            }
          }}
          className="px-6 py-2.5 bg-white text-gray-700 border border-gray-300 text-sm font-bold rounded-lg shadow-lg hover:bg-gray-50 transition-colors"
        >
          Back
        </button>
        <button 
          onClick={handlePrint} 
          disabled={isPrinting}
          className="px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-lg shadow-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {isPrinting ? 'Generating...' : 'Print Invoice'}
        </button>
      </div>

      {/* A4 Paper Container Wrapper for Mobile */}
      <div className="w-full overflow-x-auto pb-8 print:overflow-visible print:pb-0">
        <div id="invoice-content" className="w-[210mm] min-w-[210mm] h-[297mm] mx-auto overflow-hidden box-border bg-white text-black font-sans text-[11px] leading-snug border-2 border-black print:border-0 relative flex flex-col">
        <div className="flex justify-between items-center px-4 py-2 border-b-2 border-black font-bold text-blue-500 tracking-widest text-xs uppercase">
          <div className="flex-1 text-center pl-32">
            {(() => {
              if (invoice.status === 'quotation') return 'QUOTATION / ESTIMATE';
              if (invoice.service_id === 'call_experts' || invoice.service_type === 'call_experts') return isPaid ? 'CALL EXPERTS PAYMENT RECEIPT' : 'CALL EXPERTS PAYMENT REQUEST';
              if (invoice.payment_stage === 'token') return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
              if (invoice.payment_stage === 'partial') return isFullyPaid ? 'TAX INVOICE / RECEIPT' : (isPaid ? 'PARTIAL PAYMENT RECEIPT' : 'PARTIAL PAYMENT REQUEST');
              if (invoice.payment_stage === 'full') return isPaid ? 'TAX INVOICE / RECEIPT' : 'TAX INVOICE';
              if (invoice.invoice_type === 'advance') return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
              return isPaid ? 'TAX INVOICE / RECEIPT' : 'TAX INVOICE';
            })()}
          </div>
          <div className="text-right text-[10px] text-gray-600">ORIGINAL FOR RECIPIENT</div>
        </div>

        {/* Company Details Grid */}
        <div className="grid grid-cols-12 border-b-2 border-black">
          {/* Left: Logo & Company Address */}
          <div className="col-span-6 border-r-2 border-black p-3 flex gap-4">
            <div className="w-24 h-24 shrink-0 flex items-center justify-center">
               <img src="/logo.png" alt="SurveyVault Logo" className="w-full h-full object-contain drop-shadow-sm" />
            </div>
            <div>
              <p className="text-[10px] text-gray-600 mb-0.5">From:</p>
              <h2 className="text-sm font-bold text-black mb-1">BHARAT LAND SURVEYORS</h2>
              <p className="font-bold text-[10px]">Prop: G. Mahendra Babu</p>
              <p className="w-56 mt-1 text-[10px] leading-tight">
                4-3-60/1, Ramannapeta, landmark near old vegetable market, Koritepadu main road, Guntur.
              </p>
              <p className="mt-1"><span className="font-bold">Mobile:</span> +91 9494466849</p>
              <p><span className="font-bold">Email:</span> gademahendrababu@gmail.com</p>
              <p className="mt-1 font-bold text-amber-700 text-[9px] uppercase tracking-wide">DGPS & ETS MACHINES ARE AVAILABLE FOR RENT</p>
            </div>
          </div>
          
          {/* Middle: Invoice Info */}
          <div className="col-span-3 border-r-2 border-black flex flex-col">
            <div className="flex-1 p-2 border-b border-gray-400">
              <p className="text-[10px] text-gray-600 mb-0.5">Invoice #:</p>
              <p className="font-bold">{invoice.invoice_id || invoice.id.slice(0,8).toUpperCase()}</p>
            </div>
            <div className="flex-1 p-2">
              <p className="text-[10px] text-gray-600 mb-0.5">Place of Supply:</p>
              <p className="font-bold">37-ANDHRA PRADESH</p>
            </div>
          </div>

          {/* Right: Dates */}
          <div className="col-span-3 flex flex-col">
            <div className="flex-1 p-2 border-b border-gray-400">
              <p className="text-[10px] text-gray-600 mb-0.5">Invoice Date:</p>
              <p className="font-bold">{invoiceDate}</p>
            </div>
            <div className="flex-1 p-2">
              <p className="text-[10px] text-gray-600 mb-0.5">Due Date:</p>
              <p className="font-bold">{invoiceDate}</p>
            </div>
          </div>
        </div>

        {/* From / To */}
        <div className="p-3 border-b-2 border-black grid grid-cols-2 gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">From</p>
            <h3 className="font-bold text-sm">BHARAT LAND SURVEYORS</h3>
            <p className="text-[10px]">Prop: G. Mahendra Babu</p>
            <p className="text-[10px] leading-tight mt-1">4-3-60/1, Ramannapeta, near old vegetable market, Koritepadu main road, Guntur.</p>
            <p className="text-[10px] mt-1">+91 9494466849</p>
          </div>
          <div>
            <p className="text-[10px] text-gray-600 mb-1">To:</p>
            <h3 className="font-bold text-sm">{invoice.client_name || 'Client'}</h3>
            {invoice.client_phone && <p className="text-[10px]">Ph: +91 {invoice.client_phone}</p>}
            {invoice.client_email && <p className="text-[10px]">Email: {invoice.client_email}</p>}
            {invoice.client_address && <p className="text-[10px] leading-tight mt-1">{invoice.client_address}</p>}
          </div>
        </div>

        {/* Main Item Table */}
        <div className="flex-1 flex flex-col border-b-2 border-black">
          {/* Table Header */}
          <div className="grid grid-cols-12 border-b border-black font-bold bg-gray-50 text-[10px]">
            <div className="col-span-1 p-1.5 border-r border-black text-center">#</div>
            <div className="col-span-3 p-1.5 border-r border-black">Item</div>
            <div className="col-span-1 p-1.5 border-r border-black text-center">HSN/SAC</div>
            <div className="col-span-1 p-1.5 border-r border-black text-center">Tax</div>
            <div className="col-span-1 p-1.5 border-r border-black text-right">Qty</div>
            <div className="col-span-2 p-1.5 border-r border-black text-right">Rate / Item</div>
            <div className="col-span-1 p-1.5 border-r border-black text-center">Per</div>
            <div className="col-span-2 p-1.5 text-right font-bold pr-2">Amount</div>
          </div>

          {/* Table Body */}
          <div className="grid grid-cols-12 flex-1 relative">
             {/* Vertical borders for the empty space */}
             <div className="col-span-1 border-r border-black h-full"></div>
             <div className="col-span-3 border-r border-black h-full"></div>
             <div className="col-span-1 border-r border-black h-full"></div>
             <div className="col-span-1 border-r border-black h-full"></div>
             <div className="col-span-1 border-r border-black h-full"></div>
             <div className="col-span-2 border-r border-black h-full"></div>
             <div className="col-span-1 border-r border-black h-full"></div>
             <div className="col-span-2 h-full"></div>

             {/* Absolute positioned content to flow over the vertical borders */}
             <div className="absolute top-2 left-0 right-0 flex flex-col gap-1">
               {items.map((item, index) => (
                 <div className="grid grid-cols-12" key={index}>
                    <div className="col-span-1 p-1.5 text-center">{index + 1}</div>
                    <div className="col-span-3 p-1.5">
                      <p className="font-bold uppercase whitespace-pre-wrap">{item.description}</p>
                    </div>
                    <div className="col-span-1 p-1.5 text-center">{item.hsn || '-'}</div>
                    <div className="col-span-1 p-1.5 text-center italic">{cgstRate + sgstRate}%</div>
                    <div className="col-span-1 p-1.5 text-right">{Number(item.qty).toFixed(2)}</div>
                    <div className="col-span-2 p-1.5 text-right">{fmt(item.rate)}</div>
                    <div className="col-span-1 p-1.5 text-center italic">{item.per || 'LS'}</div>
                    <div className="col-span-2 p-1.5 text-right pr-2">{fmt(Number(item.qty) * Number(item.rate))}</div>
                 </div>
               ))}
             </div>

             {/* Absolute positioned calculations at the bottom of the table area */}
             <div className="absolute bottom-0 left-0 right-0">
               <div className="grid grid-cols-12 border-t border-gray-300 border-dashed">
                 <div className="col-span-10 p-1 text-right italic font-bold">Taxable Amount</div>
                 <div className="col-span-2 p-1 text-right pr-2">{fmt(taxableAmount)}</div>
               </div>
               <div className="grid grid-cols-12">
                 <div className="col-span-10 p-1 text-right italic font-bold">CGST {cgstRate.toFixed(1)}%</div>
                 <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst)}</div>
               </div>
               <div className="grid grid-cols-12">
                 <div className="col-span-10 p-1 text-right italic font-bold">SGST {sgstRate.toFixed(1)}%</div>
                 <div className="col-span-2 p-1 text-right pr-2">{fmt(sgst)}</div>
               </div>
               <div className="grid grid-cols-12">
                 <div className="col-span-10 p-1 text-right italic font-bold">Round Off</div>
                 <div className="col-span-2 p-1 text-right pr-2">{fmt(roundOff)}</div>
               </div>
             </div>
          </div>
          
          {/* Total Row */}
          <div className="grid grid-cols-12 border-t border-black font-bold bg-gray-50 text-sm">
            <div className="col-span-6 p-1.5 border-r border-black text-right italic">Total</div>
            <div className="col-span-1 p-1.5 border-r border-black text-right"></div>
            <div className="col-span-3 p-1.5 border-r border-black"></div>
            <div className="col-span-2 p-1.5 text-right pr-2">₹{fmt(grandTotal)}</div>
          </div>
        </div>

        {/* Amount in words */}
        <div className="p-1.5 border-b-2 border-black text-[10px]">
          Amount Chargeable (in words): <span className="font-bold">{amountWords}</span>
        </div>

        {/* Tax Table */}
        <div className="border-b-2 border-black flex flex-col">
          <div className="grid grid-cols-12 border-b border-black font-bold text-center bg-gray-50 text-[9px]">
            <div className="col-span-2 p-1 border-r border-black flex items-center justify-center">HSN/ SAC</div>
            <div className="col-span-2 p-1 border-r border-black flex items-center justify-center">Taxable Value</div>
            <div className="col-span-3 border-r border-black flex flex-col">
              <div className="border-b border-black p-1">Central Tax</div>
              <div className="grid grid-cols-2">
                <div className="border-r border-black p-1">Rate</div>
                <div className="p-1">Amount</div>
              </div>
            </div>
            <div className="col-span-3 border-r border-black flex flex-col">
              <div className="border-b border-black p-1">State/UT Tax</div>
              <div className="grid grid-cols-2">
                <div className="border-r border-black p-1">Rate</div>
                <div className="p-1">Amount</div>
              </div>
            </div>
            <div className="col-span-2 p-1 flex items-center justify-center">Total Tax Amount</div>
          </div>
          
          <div className="grid grid-cols-12 border-b border-gray-300 text-center text-[9px]">
            <div className="col-span-2 p-1 border-r border-black">{items[0]?.hsn || '998344'}</div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(taxableAmount)}</div>
            <div className="col-span-1 p-1 border-r border-black">{cgstRate.toFixed(1)}%</div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(cgst)}</div>
            <div className="col-span-1 p-1 border-r border-black">{sgstRate.toFixed(1)}%</div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(sgst)}</div>
            <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst + sgst)}</div>
          </div>

          <div className="grid grid-cols-12 font-bold text-center text-[9px] bg-gray-50">
            <div className="col-span-2 p-1 border-r border-black text-right pr-4">TOTAL</div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(taxableAmount)}</div>
            <div className="col-span-1 p-1 border-r border-black"></div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(cgst)}</div>
            <div className="col-span-1 p-1 border-r border-black"></div>
            <div className="col-span-2 p-1 border-r border-black text-right">{fmt(sgst)}</div>
            <div className="col-span-2 p-1 text-right pr-2">{fmt(cgst + sgst)}</div>
          </div>
        </div>

        {/* Amount Payable */}
        <div className="flex justify-between p-1.5 border-b-2 border-black font-bold bg-gray-50 text-xs">
          {(!isFullyPaid && isToken) ? (
            <>
              <div className="text-purple-700">
                {(() => {
                  if (invoice.payment_stage === 'partial') return isPaid ? 'PARTIAL PAYMENT RECEIPT' : 'PARTIAL PAYMENT REQUEST';
                  return isPaid ? 'TOKEN PAYMENT RECEIPT' : 'TOKEN PAYMENT REQUEST';
                })()}
              </div>
              <div className="flex flex-col gap-1 items-end">
                 <div className="flex justify-between w-48">
                   <span className="text-gray-600">Total Invoice Value:</span>
                   <span>₹{fmt(grandTotal)}</span>
                 </div>
                 <div className="flex justify-between w-48 text-blue-600">
                   <span>Amount Requested:</span>
                   <span>₹{fmt(invoice.token_amount || 0)}</span>
                 </div>
                 {isPaid && (
                   <div className="flex justify-between w-48 text-green-700">
                     <span>Amount Received:</span>
                     <span>₹{fmt(invoice.advance_paid || invoice.token_amount)}</span>
                   </div>
                 )}
                 <div className="flex justify-between w-48 text-red-600">
                   <span>Balance Remaining:</span>
                   <span>₹{fmt(grandTotal - (invoice.advance_paid || 0))}</span>
                 </div>
              </div>
            </>
          ) : (
            <>
              <div className="text-blue-700">Final Tax Invoice</div>
              <div className="flex flex-col gap-1 items-end">
                 <div className="flex justify-between w-48">
                   <span className="text-gray-600">Total Invoice Value:</span>
                   <span>₹{fmt(grandTotal)}</span>
                 </div>
                 {invoice.wallet_discount > 0 && (
                   <div className="flex justify-between w-48 text-emerald-600">
                     <span>Wallet Discount:</span>
                     <span>- ₹{fmt(invoice.wallet_discount)}</span>
                   </div>
                 )}
                 <div className="flex justify-between w-48 text-green-700">
                   <span>Amount Received:</span>
                   <span>₹{fmt(invoice.paid_amount || invoice.advance_paid || 0)}</span>
                 </div>
                 <div className="flex justify-between w-48 text-red-600 border-t border-gray-300 pt-1 mt-1">
                   <span>Balance Due:</span>
                   <span>₹{fmt(invoice.balance_due || 0)}</span>
                 </div>
              </div>
            </>
          )}
        </div>

        {/* Footer: Bank, QR, Signature */}
        <div className="flex h-40">
          {/* Bank Details */}
          <div className="flex-1 p-3 border-r-2 border-black flex flex-col justify-between">
            <div>
              <p className="font-bold text-[10px] mb-2">Bank Details:</p>
              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-1 text-gray-600">Bank:</div>
                <div className="col-span-3 font-bold">South Indian Bank</div>
                <div className="col-span-1 text-gray-600">Account #:</div>
                <div className="col-span-3 font-bold">0378073000000855</div>
                <div className="col-span-1 text-gray-600">IFSC Code:</div>
                <div className="col-span-3 font-bold">SIBL0000378</div>
                <div className="col-span-1 text-gray-600">Branch:</div>
                <div className="col-span-3 font-bold">KORITEPADU</div>
              </div>
            </div>
          </div>

          {/* QR Code */}
          <div className="w-48 p-3 border-r-2 border-black flex flex-col items-center">
            <p className="text-[10px] mb-2 font-bold w-full text-left">Pay using QR / UPI:</p>
            <div className="p-1 bg-white border border-gray-200 shadow-sm rounded-lg">
              <QRCodeSVG value={paymentLink} size={90} />
            </div>
            <p className="text-[8px] text-gray-500 mt-2 text-center">Scan for Secure Online Payment</p>
          </div>

          {/* Signature */}
          <div className="w-64 p-3 flex flex-col justify-between items-end relative overflow-hidden">
             <p className="text-[10px] text-gray-600">For BHARAT LAND SURVEYORS</p>
             
             {/* Signature Stamp Placeholder */}
             <div className="w-24 h-24 rounded-full border-2 border-dashed border-blue-300 absolute top-8 right-6 flex items-center justify-center -rotate-12 opacity-50 text-blue-400 text-[10px] text-center font-bold">
               INSERT STAMP<br/>IMAGE HERE
             </div>

             <p className="text-[10px] text-gray-600">Authorized Signatory</p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}