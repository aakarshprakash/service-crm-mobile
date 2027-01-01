import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type Envelope } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useBillPreview } from '@/lib/billPreview';
import { toMajor, toMinor } from '@/lib/format';
import { fieldError, useApiMutation, useLookups } from '@/lib/hooks';
import { tryPosition, type Position } from '@/lib/location';
import { emptySplit, splitOf, splitProblem, type SplitForm } from '@/lib/splitPay';
import { getUploads, useUploads, waitForVisit } from '@/lib/uploads';
import { jobInvoices, type Invoice, type Job, type Payment, type Visit } from '@/lib/types';
import { partsTotal } from './SpareParts';
import type { Step } from './StepStrip';

export type VisitResult = 'completed' | 'pending' | 'part_pending' | 'cancelled';
export type Done = { invoice: Invoice | null; payments: Payment[]; status: VisitResult; method: string | null };

export const RESULT_LABEL: Record<VisitResult, string> = { completed: 'Completed', pending: 'Pending', part_pending: 'Part pending', cancelled: 'Cancel job' };

/** A charge on the bill: a bill head with its amount, or one typed in. */
export interface BillLine { key: string; bill_head_id: number | null; description: string; amount: string }

let lineNo = 0;
export const newLine = (bill_head_id: number | null, description: string, amount: string): BillLine => ({ key: `n${++lineNo}`, bill_head_id, description, amount });

type Problems = Record<string, string>;

/** Which page a field the server refused is on. */
const PAGE_OF = (field: string): Step =>
  /^(charges|labour_charge|spare_charge|payment|amount|upi|is_gst|prices|reference|invoice)/.test(field) ? 'bill' : /^(signature|customer_satisfaction)/.test(field) ? 'sign' : 'work';

/**
 * Everything typed while closing a visit (result, bill, payment, sign-off), shared by the pages it is spread over,
 * with the same rules the server applies so that the review only shows what will go through.
 */
export function useCloseVisit({ job, visit, onDone, goTo }: { job: Job; visit: Visit; onDone: (r: Done) => void; goTo: (s: Step) => void }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: lookups } = useLookups();
  const billing = lookups?.billing;

  const [form, setForm] = useState({
    status: 'completed' as VisitResult,
    action_taken_id: '',
    service_summary: visit.service_summary ?? '',
    customer_satisfaction_code: job.customer_satisfaction_code ?? '',
    payment_method: '', // always chosen: starting on cash recorded UPI payments as cash
    // Null: not touched, so it follows the amount due. Once typed in it is left alone, also when emptied.
    amount_collected: null as string | null,
    split: emptySplit, // cash + UPI: what was typed in each box
    payment_reference: '',
  });
  const [local, setLocal] = useState<Problems>({});
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    // Another result has other rules: what was marked for the last one no longer holds.
    if (k === 'status') setLocal({});
    else if (local[k]) setLocal((l) => ({ ...l, [k]: '' }));
  };

  // ---- The bill ---------------------------------------------------------------
  // Untouched, the lines are the server's: filled in from the office's invoice, or saved before the app was closed.
  const [edited, setEdited] = useState<BillLine[] | null>(null);
  const lines: BillLine[] =
    edited ?? (visit.charges ?? []).filter((c) => c.type === 'service').map((c) => ({ key: `s${c.id}`, bill_head_id: c.bill_head_id, description: c.description, amount: toMajor(c.total_price) || '0' }));
  const prebill = jobInvoices(job).find((i) => i.is_prebill) ?? null;
  const earlier = jobInvoices(job).filter((i) => !i.is_prebill);
  const earlierDue = earlier.reduce((sum, i) => sum + i.balance_amount, 0);

  const cancelling = form.status === 'cancelled';
  const charges = cancelling ? 0 : lines.reduce((sum, l) => sum + toMinor(l.amount), 0);
  const spares = cancelling ? 0 : partsTotal(visit);
  const total = charges + spares;

  // A plain bill unless the technician chooses GST, or the office already made this one a GST bill.
  const canGst = !!billing?.gst_registered;
  const [gstChoice, setGstChoice] = useState<boolean | null>(null);
  const gst = canGst && (gstChoice ?? !!prebill?.is_gst);
  const [inclusiveChoice, setInclusiveChoice] = useState<boolean | null>(null);
  const inclusive = inclusiveChoice ?? (prebill?.is_gst ? prebill.prices_include_gst !== false : billing?.job_prices !== 'before_gst');

  const payload = lines.map((l) => ({ bill_head_id: l.bill_head_id, description: l.description.trim(), unit_price: toMinor(l.amount) }));
  // GST on top (and money already paid on the office's invoice) is worked out by the server, so what is collected
  // matches the invoice to the paisa.
  const ask = !cancelling && total > 0 && ((gst && !inclusive) || !!prebill) && payload.every((l) => l.description);
  const preview = useBillPreview(visit.id, spares, { charges: payload, is_gst: gst, prices_include_gst: inclusive, new_invoice: true }, ask);
  const billTotal = ask && preview.data ? preview.data.total : total;
  const due = cancelling ? 0 : ask && preview.data ? preview.data.due : total + earlierDue;
  const dueKnown = !ask || !!preview.data;
  // A different amount to pay: what was typed as collected no longer fits.
  useEffect(() => {
    // Of cash + UPI, the cash stays and the UPI follows the new amount.
    setForm((f) => (f.amount_collected === null && f.split.upi === null ? f : { ...f, amount_collected: null, split: f.split.cash ? { ...f.split, upi: null } : f.split }));
  }, [due]);

  // ---- Payment ------------------------------------------------------------------
  const both = form.payment_method === 'cash_upi';
  const collects = ['cash', 'upi', 'cash_upi', 'cheque', 'bank_transfer'].includes(form.payment_method);
  const split = splitOf(form.split, due);
  const collected = !collects ? 0 : both ? split.total : form.amount_collected === null ? due : toMinor(form.amount_collected);
  const upiPart = both ? split.upi : form.payment_method === 'upi' ? collected : 0;
  const setSplit = (next: SplitForm) => {
    setForm((f) => ({ ...f, split: next }));
    if (local.cash_amount || local.upi_amount) setLocal((l) => ({ ...l, cash_amount: '', upi_amount: '' }));
  };

  // ---- Photos and signature --------------------------------------------------------
  const uploads = useUploads(visit.id);
  const queuedSignature = uploads.find((u) => u.kind === 'signature');
  const savedSignature = visit.images?.find((i) => i.type === 'signature');
  const hasSignature = !!queuedSignature || !!savedSignature;
  const needsSignature = !!user?.tenant?.require_signature && form.status === 'completed';
  // The company can ask for a voice note saying why a job is left pending (not part pending). Same rule as the server.
  const needsVoice = !!user?.tenant?.require_voice_on_pending && form.status === 'pending';
  const hasVoice = uploads.some((u) => u.kind === 'voice') || !!visit.voice_notes?.length;
  const [waitingUploads, setWaitingUploads] = useState(false);
  // Kept for a second try: the same save sent again is recognised by the server, so a lost answer isn't closed twice.
  const position = useRef<Position | null | undefined>(undefined);

  const submit = useApiMutation(
    async () => {
      // Photos and the signature must reach the server before the visit closes.
      if (uploads.length) {
        setWaitingUploads(true);
        try {
          await waitForVisit(visit.id);
        } catch (e) {
          // Refused by the server: they have to retry or remove it, so open the page it is on.
          if (e instanceof ApiError && e.status === 422) {
            setReviewing(false);
            goTo(getUploads().some((u) => u.visitId === visit.id && u.kind === 'signature' && u.status === 'failed') ? 'sign' : 'photos');
          }
          throw e;
        } finally {
          setWaitingUploads(false);
        }
      }
      if (position.current === undefined) position.current = await tryPosition(5000);
      const pos = position.current;
      const pays = !cancelling && due > 0;
      return api.post<Envelope<{ invoice: Invoice | null; payment: Payment | null; payments?: Payment[] }>>(`/visits/${visit.id}/complete`, {
        status: form.status,
        action_taken_id: !cancelling && form.action_taken_id ? Number(form.action_taken_id) : null,
        service_summary: form.service_summary.trim(),
        customer_satisfaction_code: form.status === 'completed' ? form.customer_satisfaction_code.trim() || null : null,
        ...(!cancelling && { charges: payload }),
        // For servers from before bills had lines: the same bill as two amounts.
        labour_charge: charges,
        spare_charge: spares,
        payment_method: pays ? (both ? 'cash' : form.payment_method || null) : null,
        amount_collected: pays ? collected : 0,
        payment_reference: !pays || both ? null : form.payment_reference.trim() || null,
        ...(pays && both && { upi_amount: upiPart, upi_reference: form.payment_reference.trim() || null }),
        new_invoice: total > 0,
        is_gst: cancelling ? null : gst,
        prices_include_gst: gst ? inclusive : null,
        ...(pos ?? {}),
      });
    },
    {
      toastValidation: true,
      onSuccess: (r) => {
        for (const key of [['visit', String(visit.id)], ['tech-job', String(job.id)], ['tech-dashboard'], ['tech-jobs'], ['my-cash'], ['my-parts']]) qc.invalidateQueries({ queryKey: key });
        onDone({ invoice: r.data.invoice, payments: r.data.payments ?? (r.data.payment ? [r.data.payment] : []), status: form.status, method: !cancelling && due > 0 ? form.payment_method : null });
      },
    },
  );

  // ---- Checks ------------------------------------------------------------------------
  const [reviewing, setReviewing] = useState(false);
  // A refusal from the server is about something on one of the pages: go back to it, with the field marked.
  const refused = submit.error;
  useEffect(() => {
    if (refused instanceof ApiError && refused.status === 422) {
      const field = Object.keys(refused.errors)[0];
      // Already closed (the answer to an earlier try got lost, or the day ended): load it again, which shows that.
      if (field === 'visit') {
        for (const key of [['visit', String(visit.id)], ['tech-job', String(job.id)], ['tech-dashboard'], ['tech-jobs'], ['my-cash']]) qc.invalidateQueries({ queryKey: key });
        return;
      }
      setReviewing(false);
      if (field) goTo(PAGE_OF(field));
    }
  }, [refused, goTo, qc, visit.id, job.id]);

  const check: Record<'work' | 'bill' | 'sign', () => Problems> = {
    work: () => {
      const p: Problems = {};
      const summary = form.service_summary.trim();
      if (form.status === 'completed' && !form.action_taken_id) p.action_taken_id = 'Select the action taken.';
      // The server refuses this too, but only at the very end, after the bill and the signature.
      const action = lookups?.action_taken_options?.find((a) => String(a.id) === form.action_taken_id)?.name ?? '';
      if (form.status === 'completed' && /parts?\W*pending/i.test(action)) p.status = 'The action taken says a part is pending. Choose “Part pending” here, or pick another action.';
      if (!summary) p.service_summary = cancelling ? 'Write why this job should be cancelled.' : 'Enter a short service summary.';
      else if (cancelling && summary.length < 10) p.service_summary = 'Write a clear reason (at least 10 characters) so the office can decide.';
      if (cancelling && visit.inventory_usage?.length) p.status = 'Remove the parts taken from stock on the Spare parts page first.';
      if (needsVoice && !hasVoice) p.voice = 'Record a voice note saying why the job is pending.';
      return p;
    },
    bill: () => {
      const p: Problems = {};
      if (cancelling) return p;
      if (lines.some((l) => !l.description.trim())) p.charges = 'Give every charge a name.';
      else if (lines.some((l) => l.amount.trim() === '')) p.charges = 'Enter an amount for every charge, or remove it.';
      if (!dueKnown) p.total = preview.error instanceof ApiError && preview.error.status === 422 ? preview.error.message : preview.error ? 'Couldn’t work out the final amount. Check your connection and try again.' : 'Working out the final amount, one moment…';
      if (due > 0) {
        if (!form.payment_method) p.payment_method = 'Choose how the customer paid.';
        else if (both) {
          const wrong = splitProblem(split, due);
          if (wrong.cash) p.cash_amount = wrong.cash;
          if (wrong.upi) p.upi_amount = wrong.upi;
        } else if (collects && collected <= 0) p.amount_collected = 'Enter the amount collected. If nothing was paid, tap “Not paid now” and choose Credit.';
        else if (collects && collected > due) p.amount_collected = 'That is more than the amount due.';
        if (collects && ['cheque', 'bank_transfer'].includes(form.payment_method) && !form.payment_reference.trim()) {
          p.payment_reference = form.payment_method === 'cheque' ? 'Enter the cheque number.' : 'Enter the UTR / reference.';
        }
      }
      return p;
    },
    sign: (): Problems => (needsSignature && !hasSignature ? { signature: 'Take the customer’s signature before completing the visit.' } : {}),
  };
  /** Checks the pages given. The first problem is marked, its page opened, and its message returned; null when all is well. */
  const passes = (pages: (keyof typeof check)[]): string | null => {
    for (const page of pages) {
      const found = check[page]();
      const first = Object.values(found)[0];
      if (first) {
        setLocal(found);
        goTo(page);
        return first;
      }
    }
    setLocal({});
    return null;
  };

  return {
    form, set, setForm, local, setLocal,
    error: (n: string) => local[n] || fieldError(submit.error, n),
    lookups, cancelling,
    // bill
    lines, setLines: setEdited, charges, spares, total, billTotal, prebill, earlier, earlierDue, due, dueKnown, preview,
    canGst, gst, setGst: setGstChoice, inclusive, setInclusive: setInclusiveChoice,
    tax: ask && preview.data && gst && !inclusive ? preview.data.tax : 0,
    paidBefore: ask ? preview.data?.paid ?? 0 : 0,
    discount: ask ? preview.data?.discount ?? 0 : 0,
    // payment
    both, collects, collected, upiPart, split, setSplit,
    // sign-off
    uploads, queuedSignature, savedSignature, hasSignature, needsSignature, waitingUploads,
    visit, needsVoice, hasVoice,
    // closing
    passes, reviewing, setReviewing, submit,
    /** Keeps the bill on the server while the visit is open, so closing the app doesn't lose it. Losing this save is harmless. */
    saveDraft: () => {
      if (edited && payload.every((l) => l.description)) void api.put(`/visits/${visit.id}/charges`, { charges: payload }).catch(() => undefined);
    },
    saveSummary: () => {
      const s = form.service_summary.trim();
      if (s && s !== visit.service_summary) void api.patch(`/visits/${visit.id}`, { service_summary: s }).catch(() => undefined);
    },
  };
}

export type CloseVisit = ReturnType<typeof useCloseVisit>;
