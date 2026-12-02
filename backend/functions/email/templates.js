const BRAND_COLOR = '#f59e0b'; // amber-500
const LOGO_URL = 'https://thesurveyvault.com/logo.png'; // Placeholder for actual logo

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const baseTemplate = (title, content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
    .header { background: #1e293b; padding: 24px; text-align: center; border-bottom: 4px solid ${BRAND_COLOR}; }
    .header h1 { margin: 0; color: #ffffff; font-size: 24px; letter-spacing: 1px; }
    .content { padding: 32px; color: #334155; line-height: 1.6; font-size: 16px; }
    .footer { background: #f1f5f9; padding: 20px; text-align: center; color: #64748b; font-size: 13px; border-top: 1px solid #e2e8f0; }
    .btn { display: inline-block; background-color: ${BRAND_COLOR}; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; margin-top: 20px; }
    .btn:hover { background-color: #d97706; }
    .highlight { font-weight: 600; color: #0f172a; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>SURVEYVAULT</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Bharat Land Surveyors. All rights reserved.<br>
      This is an automated transactional email.
    </div>
  </div>
</body>
</html>
`;

exports.escapeHtml = escapeHtml;

exports.welcomeTemplate = (userName) => {
  return baseTemplate(
    'Welcome to SurveyVault',
    `
    <p>Dear <span class="highlight">${escapeHtml(userName || 'Valued Client')}</span>,</p>
    <p>Welcome to <strong>SurveyVault</strong>! Your account has been successfully created.</p>
    <p>You can now log in to request land surveys, track the status of your applications, and access all your important documents in one secure vault.</p>
    <a href="https://thesurveyvault.com/login" class="btn">Log In to Dashboard</a>
    <p>If you have any questions, feel free to contact our expert team.</p>
    `
  );
};

exports.paymentSuccessTemplate = (amount, requestNumber) => {
  return baseTemplate(
    'Payment Successful',
    `
    <p>Dear Client,</p>
    <p>We have successfully received your payment of <span class="highlight">₹${escapeHtml(amount)}</span> for Service Request <span class="highlight">${escapeHtml(requestNumber)}</span>.</p>
    <p>Your payment receipt is available in your client dashboard.</p>
    <p>Our team will process your request shortly. You can track the real-time status in your account.</p>
    `
  );
};

exports.requestApprovedTemplate = (requestNumber) => {
  return baseTemplate(
    'Service Request Approved',
    `
    <p>Dear Client,</p>
    <p>Great news! Your Service Request <span class="highlight">${escapeHtml(requestNumber)}</span> has been <strong>approved</strong> by our team.</p>
    <p>We will now proceed with the necessary steps for your land survey. You will be notified as soon as further actions or documents are ready.</p>
    <a href="https://thesurveyvault.com/client/requests" class="btn">View Request Details</a>
    `
  );
};

exports.requestRejectedTemplate = (requestNumber, reason) => {
  return baseTemplate(
    'Service Request Rejected',
    `
    <p>Dear Client,</p>
    <p>We regret to inform you that your Service Request <span class="highlight">${escapeHtml(requestNumber)}</span> has been <strong>rejected</strong>.</p>
    ${reason ? `<p><strong>Reason provided:</strong> ${escapeHtml(reason)}</p>` : ''}
    <p>Please log in to your dashboard to review the details and submit a new request if applicable.</p>
    `
  );
};

exports.accountBlockedTemplate = (reason) => {
  return baseTemplate(
    'Account Suspended',
    `
    <p>Dear Client,</p>
    <p>Your SurveyVault account has been <strong>suspended</strong>.</p>
    ${reason ? `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ''}
    <p style="color: #ef4444; font-weight: bold;">Your data will be permanently deleted in 15 days if the issue is not resolved.</p>
    <p>Please contact our support team immediately if you believe this is a mistake.</p>
    `
  );
};

exports.accountActivatedTemplate = () => {
  return baseTemplate(
    'Account Activated',
    `
    <p>Dear Client,</p>
    <p>Good news! Your SurveyVault account has been <strong>activated</strong> and is in good standing.</p>
    <p>You now have full access to all your files, requests, and services.</p>
    <a href="https://thesurveyvault.com/login" class="btn">Go to Dashboard</a>
    `
  );
};

exports.invoiceGeneratedTemplate = (serviceLabel, amount, clientName, isSubscription = false) => {
  return baseTemplate(
    'New Invoice Generated',
    `
    <p>Dear ${clientName ? `<span class="highlight">${escapeHtml(clientName)}</span>` : 'Client'},</p>
    <p>A new invoice has been generated for your ${isSubscription ? 'Subscription' : 'Service Request'} <span class="highlight">${escapeHtml(serviceLabel)}</span>.</p>
    <p><strong>Amount Due:</strong> <span class="highlight">₹${escapeHtml(amount)}</span></p>
    <p>Please log in to your dashboard to view the full invoice and complete the payment.</p>
    <a href="https://thesurveyvault.com/client/invoice" class="btn">Pay Invoice</a>
    `
  );
};

exports.filesAddedTemplate = (requestNumber, count) => {
  return baseTemplate(
    'New Documents Available',
    `
    <p>Dear Client,</p>
    <p><span class="highlight">${escapeHtml(count)}</span> new document(s) have been securely added to your Vault for Service Request <span class="highlight">${escapeHtml(requestNumber)}</span>.</p>
    <p>You can view and download your documents anytime from the My Files section.</p>
    <a href="https://thesurveyvault.com/client/files" class="btn">View Documents</a>
    `
  );
};

exports.surveyCompletedTemplate = (requestNumber) => {
  return baseTemplate(
    'Survey Completed',
    `
    <p>Dear Client,</p>
    <p>We are pleased to inform you that the survey for Request <span class="highlight">${escapeHtml(requestNumber)}</span> has been <strong>successfully completed</strong>.</p>
    <p>All finalized documents and maps have been uploaded to your Vault.</p>
    <p>Thank you for choosing Bharat Land Surveyors!</p>
    `
  );
};

exports.otpTemplate = (code) => {
  return baseTemplate(
    'Your Verification Code',
    `
    <p>Hello,</p>
    <p>Your one-time password (OTP) for SurveyVault is:</p>
    <div style="background-color: #f1f5f9; border-radius: 8px; padding: 20px; text-align: center; margin: 24px 0;">
      <span style="font-size: 32px; font-weight: bold; letter-spacing: 4px; color: #0f172a;">${escapeHtml(code)}</span>
    </div>
    <p>This code is valid for <strong>10 minutes</strong>. Please do not share this code with anyone.</p>
    <p>If you did not request this, please ignore this email.</p>
    `
  );
};
