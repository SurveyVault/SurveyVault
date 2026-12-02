const SENDER_API_KEY = process.env.SENDER_API_KEY;
const TEST_EMAIL = 'cto@virtechnologies.in';

async function sendRawEmail(subject, html) {
  try {
    const payload = {
      from: {
        email: 'gademahendrababu@thesurveyvault.com',
        name: 'SurveyVault'
      },
      to: {
        email: TEST_EMAIL
      },
      subject: subject,
      html: html
    };

    const response = await fetch('https://api.sender.net/v2/message/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SENDER_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Status ${response.status}: ${JSON.stringify(errorData)}`);
    }
    console.log(`âœ… Raw Email sent: "${subject}"`);
  } catch (error) {
    console.error(`âŒ Failed to send raw email "${subject}":`, error.response?.data || error.message);
  }
}

async function sendTemplateEmail() {
  try {
    const payload = {
      recipient_email: TEST_EMAIL,
      recipient_name: 'Darwin Hareesh',
      variables: {
        name: 'Darwin Hareesh'
      }
    };

    const response = await fetch('https://api.sender.net/v2/message/aK6M6R/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SENDER_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Status ${response.status}: ${JSON.stringify(errorData)}`);
    }
    console.log(`âœ… Template Email sent: "Welcome Email"`);
  } catch (error) {
    console.error(`âŒ Failed to send template email:`, error.response?.data || error.message);
  }
}

async function runTests() {
  if (!SENDER_API_KEY) {
    console.error("Missing SENDER_API_KEY in the environment");
    return;
  }

  console.log(`Sending test emails to ${TEST_EMAIL}...`);

  // 1. Send Welcome Email (Template)
  await sendTemplateEmail();

  // 2. Send Invoice Generated Email (Raw HTML from templates)
  const invoiceHtml = `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
      <h2 style="color: #0f172a;">Invoice Generated</h2>
      <p>Dear Darwin Hareesh,</p>
      <p>A new invoice (<strong>INV-TEST-001</strong>) for <strong>â‚¹ 5,000</strong> has been generated for your recent service request.</p>
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0;"><strong>Amount Due:</strong> â‚¹ 5,000</p>
        <p style="margin: 5px 0 0 0;"><strong>Status:</strong> Pending</p>
      </div>
      <p>Please log in to your SurveyVault account to view and pay the invoice.</p>
      <br/>
      <p>Best regards,<br/><strong>SurveyVault Team</strong></p>
    </div>
  `;
  await sendRawEmail('New Invoice Generated - SurveyVault (TEST)', invoiceHtml);

  // 3. Send File Upload Email (Raw HTML)
  const fileHtml = `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
      <h2 style="color: #0f172a;">New Document Uploaded</h2>
      <p>Dear Darwin Hareesh,</p>
      <p>Our team has uploaded a new document for your service request.</p>
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0;"><strong>File Name:</strong> survey_report_test.pdf</p>
        <p style="margin: 5px 0 0 0;"><strong>Uploaded By:</strong> Survey Team</p>
      </div>
      <p>Please log in to your SurveyVault account to view the document.</p>
      <br/>
      <p>Best regards,<br/><strong>SurveyVault Team</strong></p>
    </div>
  `;
  await sendRawEmail('New Document Uploaded - SurveyVault (TEST)', fileHtml);

  console.log("Done testing emails.");
}

runTests();
