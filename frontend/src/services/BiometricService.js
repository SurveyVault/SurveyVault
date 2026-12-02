import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { Preferences } from '@capacitor/preferences';

const BIOMETRIC_ENABLED_KEY = 'biometric_enabled';
const BIOMETRIC_CREDENTIALS_KEY = 'biometric_credentials';

/**
 * BiometricService
 * Handles fingerprint/face ID authentication for the app.
 */
class BiometricService {
  /**
   * Check if biometric authentication is available on the device.
   */
  async isAvailable() {
    try {
      const result = await NativeBiometric.isAvailable();
      return result.isAvailable;
    } catch (e) {
      if (e.message && e.message.includes('Method not implemented')) {
        return false;
      }
      console.error('[Biometric] Availability check failed:', e);
      return false;
    }
  }

  /**
   * Check if the user has enabled biometric login in settings.
   */
  async isEnabled() {
    const { value } = await Preferences.get({ key: BIOMETRIC_ENABLED_KEY });
    return value === 'true';
  }

  /**
   * Set the biometric enabled status.
   */
  async setEnabled(enabled) {
    await Preferences.set({
      key: BIOMETRIC_ENABLED_KEY,
      value: enabled.toString()
    });
  }

  /**
   * Save credentials (identifier and PIN) to secure storage.
   * This is typically called when the user enables biometrics in settings.
   */
  async saveCredentials(identifier, pin) {
    try {
      await NativeBiometric.setCredentials({
        server: 'surveyvault',
        username: identifier,
        password: pin,
      });
      await this.setEnabled(true);
      return true;
    } catch (e) {
      console.error('[Biometric] Save credentials failed:', e);
      return false;
    }
  }

  /**
   * Remove saved credentials.
   */
  async deleteCredentials() {
    try {
      await NativeBiometric.deleteCredentials({
        server: 'surveyvault',
      });
      await this.setEnabled(false);
      return true;
    } catch (e) {
      console.error('[Biometric] Delete credentials failed:', e);
      return false;
    }
  }

  /**
   * Authenticate the user using biometrics and return saved credentials.
   */
  async authenticate() {
    try {
      const result = await NativeBiometric.isAvailable();
      if (!result.isAvailable) throw new Error('Biometric not available');

      await NativeBiometric.verifyIdentity({
        reason: 'Authenticate to sign in to SurveyVault',
        title: 'Biometric Login',
        subtitle: 'Use fingerprint or face ID to continue',
        description: 'Please authenticate to log in',
      });

      const creds = await NativeBiometric.getCredentials({
        server: 'surveyvault',
      });

      return {
        identifier: creds.username,
        pin: creds.password
      };
    } catch (e) {
      console.error('[Biometric] Authentication failed:', e);
      throw e;
    }
  }
}

export default new BiometricService();
