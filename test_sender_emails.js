const SENDER_API_KEY = "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIxIiwianRpIjoiNDJhYzE1YWNmMzc5ZWMzYWFmZGM0ZjczNTk0OTg5MWVjY2MxMTMyNDIyZDkwYzY2NGIwOGE3NzI3OTQzNjA5ZmFhNmNjZGZmY2NlMGE1MTgiLCJpYXQiOjE3ODI5MTQ2MjAuOTA2NzE5LCJuYmYiOjE3ODI5MTQ2MjAuOTA2NzIzLCJleHAiOjQ5MzY1MTQ2MjAuOTAzNDQ4LCJzdWIiOiIxMDgzMjY5Iiwic2NvcGVzIjpbXX0.kU0WIpASZUcKMSVs2WNYYHihkjUToqji7N_iwQAcGjmG1VtXMgish8v0tm5175adpeckRFQaquIBl3M4b6vcpdG5HY2rR8IOXl1K3Rl34XAsQfFJJU3LNoqQdg5fDj558sSgiWsUnHVpiKKdVVaQcuVeHG5CZPmFdwzyHKvZKfBsBz9yVoHxw3HVMy8Pnb5MbCCgYFeCBH-GuizV6pML4a8EKgzQlv6vQxgNxq090fZ9YsYlM8G0Pb6EkPASH9IzdevjCwbyu-7yo2zN2a2ri3r-hd8DTTiCi9jTEMoXxz5DK0LL41EaDPxRB7vgG5GTbAtpV_imXbuIO7sDuG30AzcbnCkYf8XPdclm-kuvDO4IOUvCBVfGiThVPqqHroEBG1UZJ7JMLxp6mGc3LHeZxCtDU73RoWde1vcAxuu8aiIxQRX8GbeoHhiFmQ3pv77dgqCGh8RiYalRgLwGDxZc2IgdRUN7-xx1UY4bQCna6Oc7LS18vEaVGn5EvHj2y3uHVIDeFtTlFuxnGxnOrA35mX28QuzYHxWN5GcWnjiJ4If5SBbT44x5Cspmo8Z_RJYNRWykZRSA_vnzEFs-9h3oWmCCFlYlOQ2QX8vI56N6cjD6HVaNRWROzyv6Mja8O4bodlophhiTWvZ1eCHDgMcp4TPEHANYJeEztQsqUysLCNo";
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
    console.log(`✅ Raw Email sent: "${subject}"`);
  } catch (error) {
    console.error(`❌ Failed to send raw email "${subject}":`, error.response?.data || error.message);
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
    console.log(`✅ Template Email sent: "Welcome Email"`);
  } catch (error) {
    console.error(`❌ Failed to send template email:`, error.response?.data || error.message);
  }
}

async function runTests() {
  if (!SENDER_API_KEY) {
    console.error("Missing VITE_SENDER_API_KEY in .env.local");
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
      <p>A new invoice (<strong>INV-TEST-001</strong>) for <strong>₹ 5,000</strong> has been generated for your recent service request.</p>
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0;"><strong>Amount Due:</strong> ₹ 5,000</p>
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
