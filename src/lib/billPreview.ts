import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Envelope } from './api';

/** What the bill comes to with the charges typed (POST /visits/{id}/bill-preview). Amounts in paise. */
export interface BillPreview {
  is_gst: boolean;
  prices_include_gst: boolean;
  /** Labour + spare typed on this visit. */
  visit_charges: number;
  /** GST on this visit's lines (added on top when the bill is GST exclusive). */
  visit_tax: number;
  /** The bill after this visit, and what is still to pay on all the job's bills. */
  total: number;
  tax: number;
  /** Given by the office on the invoice it made before the visit. */
  discount?: number;
  paid: number;
  due: number;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * The server's figures for a GST-exclusive bill, so the technician collects exactly what the invoice will say:
 * same lines and rounding as the bill, and a payment above the balance is refused.
 */
// `parts` is only a reminder to ask again: the parts on the visit are the server's own.
export function useBillPreview(visitId: number, parts: number, body: { charges: { bill_head_id: number | null; description: string; unit_price: number }[]; is_gst: boolean | null; prices_include_gst: boolean | null; new_invoice: boolean }, enabled: boolean) {
  const args = useDebounced(body, 400);
  const settled = JSON.stringify(args) === JSON.stringify(body);
  const q = useQuery({
    queryKey: ['bill-preview', visitId, parts, args],
    queryFn: () => api.post<Envelope<BillPreview>>(`/visits/${visitId}/bill-preview`, args).then((r) => r.data),
    enabled,
    staleTime: 30_000,
    retry: 1,
  });
  // While the charges are still being typed the last figures don't match them.
  return { ...q, data: enabled && settled ? q.data : undefined, pending: enabled && (!settled || q.isFetching) };
}
