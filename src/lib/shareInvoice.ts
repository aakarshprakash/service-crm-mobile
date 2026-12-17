import { Linking } from 'react-native';
import { File, Paths } from 'expo-file-system';
import Whatsapp from '../../modules/whatsapp-share';
import { api, apiUrl, ApiError, authHeaders, type Envelope } from './api';

interface ShareInfo { phone: string | null; message: string; pdf_link: string; filename: string }

/**
 * Sends the invoice PDF with the job's details to the customer on WhatsApp. App builds without the WhatsApp module
 * (and phones where it can't attach a file) open the same message with a link to the PDF instead.
 */
export async function shareInvoiceOnWhatsapp(invoiceId: number): Promise<void> {
  const info = (await api.get<Envelope<ShareInfo>>(`/invoices/${invoiceId}/share`)).data;
  if (Whatsapp?.isAvailable()) {
    let file: File;
    try {
      file = await File.downloadFileAsync(apiUrl(`/invoices/${invoiceId}/pdf`), new File(Paths.cache, info.filename), { headers: { ...authHeaders(), Accept: 'application/pdf' }, idempotent: true });
    } catch {
      throw new ApiError(0, 'Couldn’t download the invoice. Check your connection and try again.');
    }
    try {
      await Whatsapp.send(file.uri, 'application/pdf', info.message, info.phone);
      return;
    } catch {
      // Fall through to the link.
    }
  }
  await openWhatsapp(info.phone, `${info.message}\n\nDownload the invoice: ${info.pdf_link}`);
}

export async function openWhatsapp(phone: string | null, text: string): Promise<void> {
  try {
    await Linking.openURL(`https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`);
  } catch {
    throw new Error('Couldn’t open WhatsApp.');
  }
}
