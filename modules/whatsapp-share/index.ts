import { requireOptionalNativeModule } from 'expo';

interface WhatsappShareModule {
  isAvailable(): boolean;
  send(fileUri: string, mimeType: string, message: string, phone: string | null): Promise<void>;
}

/** Null in app builds from before it was added (they get JavaScript updates over the air) and on iOS. */
export default requireOptionalNativeModule<WhatsappShareModule>('WhatsappShare');
