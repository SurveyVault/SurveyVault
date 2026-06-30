/**
 * Email Service
 * Handles transactional emails via Maileroo.
 */

const MAILEROO_API_KEY = "64722513f56e9a6e1b42978011";
const MAILEROO_URL = "https://x.maileroo.com/send";

/**
 * Send a welcome email to a new user.
 */
export const sendWelcomeEmail = async (email, name) => {
  if (!email) return;

  try {
    const response = await fetch(MAILEROO_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': MAILEROO_API_KEY
      },
      body: JSON.stringify({
        from: "SurveyVault <noreply@thesurveyvault.app>",
        to: email,
        subject: "Welcome to SurveyVault!",
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #1e40af;">Welcome to SurveyVault, ${name}!</h2>
            <p>Thank you for creating an account with Bharat Land Surveyors. You can now manage your survey requests, track progress, and access your land records securely.</p>
            <p>If you have any questions, feel free to contact our support team.</p>
            <br/>
            <p>Best regards,<br/>The SurveyVault Team</p>
          </div>
        `
      })
    });

    const result = await response.json();
    if (!response.ok) {
      console.error('[EmailService] Maileroo error:', result);
    }
  } catch (error) {
    console.error('[EmailService] Failed to send email:', error);
  }
};
