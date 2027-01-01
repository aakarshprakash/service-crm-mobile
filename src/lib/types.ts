/** API shapes used by the technician app (subset of the web app's types). */

export type JobStatus = 'open' | 'in_progress' | 'pending' | 'part_pending' | 'cancel_requested' | 'completed' | 'cancelled';
export type Priority = 'low' | 'medium' | 'high';

export interface Named {
  id: number;
  name: string;
}

export interface Tenant {
  id: number;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  online_payments: boolean;
  require_signature?: boolean;
  /** A voice note is needed to leave a job pending. Missing from servers before Jan 2027. */
  require_voice_on_pending?: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'admin' | 'coordinator' | 'accountant' | 'technician';
  role_label: string;
  branch_id: number | null;
  punch_status: 'in' | 'out';
  punched_at: string | null;
  /** Signed in with a temporary password from the admin: must choose their own first. */
  must_change_password?: boolean;
  abilities: string[];
  tenant: Tenant | null;
}

export interface Customer {
  id: number;
  crm_id: string | null;
  name: string;
  phone: string;
  alt_phone: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  location_updated_at?: string | null;
  location_source?: 'customer' | 'office' | 'technician' | null;
}

export interface CustomerProduct {
  id: number;
  serial_no: string | null;
  outdoor_serial_no: string | null;
  purchase_date: string | null;
  warranty_type: string | null;
  warranty_expiry?: string | null;
  under_warranty?: boolean;
  /** The model as typed, e.g. from the unit's label. */
  model_no?: string | null;
  product?: { id: number; model_name: string; brand?: Named | null; category?: Named | null } | null;
  brand?: Named | null;
  category?: Named | null;
  dealer?: Named | null;
}

export interface Usage {
  id: number;
  item_id: number;
  quantity: number;
  unit_price: number;
  total_price: number;
  /** Came from the parts allocated to the technician, not the branch's shelf. */
  from_technician_stock?: boolean;
  created_at?: string;
  item?: { id: number; code: string; name: string; unit_of_measure: string };
}

/** A line of a visit's bill that isn't from stock: a charge, or a spare part typed in by name. */
export interface VisitCharge {
  id: number;
  type: 'service' | 'part';
  bill_head_id: number | null;
  /** Filled in from a part ordered for the job. */
  job_part_id?: number | null;
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  under_warranty?: boolean;
}

/** A charge with its usual amount, set by the company under Settings. */
export interface BillHead extends Named {
  amount: number;
}

/** A part allocated to this technician. */
export interface MyPart {
  id: number;
  item_id: number;
  quantity: number;
  item?: { id: number; code: string; name: string; type: 'spare' | 'consumable' | 'common'; unit_of_measure: string; unit_price: number };
}

export interface MyPartMove {
  id: number;
  type: 'allocated' | 'returned' | 'used' | 'usage_undone';
  quantity: number;
  balance_after: number;
  remarks: string | null;
  created_at: string;
  item?: { id: number; code: string; name: string; unit_of_measure: string };
  job?: { id: number; crm_call_id: string } | null;
}

export interface JobImage {
  id: number;
  type: string;
  url: string;
  job_visit_id?: number | null;
  created_at?: string;
}

export interface Visit {
  id: number;
  job_id: number;
  service_type: string;
  start_time: string;
  end_time: string | null;
  status: string;
  /** Closed by the end-of-day setting while still running. */
  auto_closed?: boolean;
  /** The bill it is on. */
  invoice_id?: number | null;
  service_summary: string | null;
  action_taken?: Named | null;
  labour_charge: number;
  spare_charge: number;
  total_charge: number;
  payment_method: string | null;
  amount_collected: number;
  signer_name?: string | null;
  signed_at?: string | null;
  technician?: Named;
  inventory_usage?: Usage[];
  /** Missing on servers from before bills had lines. */
  charges?: VisitCharge[];
  images?: JobImage[];
  voice_notes?: VoiceNote[];
}

export interface VoiceNote {
  id: number;
  job_visit_id: number | null;
  duration_seconds: number;
  url: string;
  created_at: string;
}

/** The office wallet: money given only for expenses, apart from the cash handed over. */
export interface WalletBalance {
  balance: number;
  /** Kept for expenses waiting for approval. */
  held: number;
  available: number;
}

export interface WalletRow {
  key: string;
  type: 'topup' | 'return' | 'expense';
  status: 'pending' | 'approved' | null;
  date: string;
  /** For an expense, only the part the wallet pays. */
  amount: number;
  claim_amount: number | null;
  method: string | null;
  reference_no: string | null;
  category: string | null;
  note: string | null;
  call_id: string | null;
}

/** One day of a wallet, shown beside that day's cash close. */
export interface WalletDay {
  opening: number;
  added: number;
  returned: number;
  spent: number;
  closing: number;
  held: number;
  rows: WalletRow[];
  now: WalletBalance;
}

export interface ExpenseClaim {
  id: number;
  job_id: number | null;
  expense_category_id: number;
  claim_date: string;
  amount: number;
  /** The part their office wallet pays; the rest comes off the cash they hand over. Missing on older servers. */
  wallet_amount?: number;
  paid_from: 'cash_in_hand' | 'own_money';
  description: string | null;
  receipt_url: string | null;
  status: 'pending' | 'approved' | 'rejected';
  decision_note: string | null;
  cash_close_id: number | null;
  category?: Named | null;
  job?: { id: number; crm_call_id: string } | null;
}

export interface Payment {
  id: number;
  amount: number;
  method: string;
  receipt_number: string | null;
  reference_no: string | null;
  status: string;
  paid_at: string | null;
  collector?: Named | null;
  invoice_id?: number;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  branch_id?: number | null;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  generated_at?: string | null;
  is_gst?: boolean;
  /** False: GST was added on top of the charges (GST exclusive). */
  prices_include_gst?: boolean;
  taxable_amount?: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  payments?: Payment[];
  /** Made or edited by the office: a visit's charges go on another bill. */
  by_office?: boolean;
  /** Made by the office before the visit: the visit's bill takes its place. */
  is_prebill?: boolean;
  items?: { id: number; type: 'service' | 'part'; description: string; quantity: number; unit_price: number; total: number }[];
  upi?: { vpa: string; payee_name: string; amount: number; link: string } | null;
}

/** An earlier finished visit on the same product (or customer), shown on the job. */
export interface PreviousService {
  job_id: number;
  crm_call_id: string | null;
  date: string;
  status: string;
  complaint: string | null;
  action_taken: string | null;
  summary: string | null;
  technician: string | null;
  total_charge: number;
}

/** Punch rules for this technician, from the dashboard. */
export interface PunchRules {
  geofence: 'off' | 'flag' | 'enforce';
  branch: { name: string; lat: number | null; lng: number | null; radius: number | null } | null;
  require_location: boolean;
  require_punch_in: boolean;
  shift?: { name: string; start: string; end: string; grace_minutes: number } | null;
}

export interface Job {
  id: number;
  crm_call_id: string;
  status: JobStatus;
  priority: Priority;
  call_type: string;
  service_type: string | null;
  scheduled_at: string | null;
  created_at: string;
  /** Whole days since the job was logged. */
  call_age_days?: number;
  branch_id: number | null;
  complaint_type_id: number | null;
  complaint_details: string | null;
  /** Collected from the customer by the technician. */
  customer_satisfaction_code?: string | null;
  /** Completed, with the customer's feedback still to come: the job stays in the list until it is taken. */
  feedback_pending?: boolean;
  feedback_taken_at?: string | null;
  /** Set by the office on the job, or from the product's category. */
  product_category?: string | null;
  /** Which part a part-pending job is waiting for. */
  part_pending_note?: string | null;
  /** Why the technician asked to cancel, while the office decides. */
  cancel_reason?: string | null;
  /** Left pending / part pending: the next visit waits for the office's approval. */
  needs_resume_approval?: boolean;
  resume_requested_at?: string | null;
  resume_request_note?: string | null;
  /** Status changes and the updates added to the job (status "note"), oldest first. */
  status_history?: { id: number; status: string; remarks: string | null; changed_at: string; user?: Named | null }[];
  customer?: Customer;
  customer_product?: CustomerProduct | null;
  complaint_type?: Named | null;
  complaint_summary?: Named | null;
  service_location?: Named | null;
  branch?: Named | null;
  /** Photos from every visit on the job, so earlier work stays visible on a return visit. */
  images?: JobImage[];
  visits?: Visit[];
  /** The bill the next visit's charges go on. */
  invoice?: Invoice | null;
  /** Every bill of the job. Servers from before a job could have several don't send it: see jobInvoices(). */
  invoices?: Invoice[];
}

export const jobInvoices = (job: Job): Invoice[] => job.invoices ?? (job.invoice ? [job.invoice] : []);

/** Bills that can go to the customer together: not one still waiting for the visit, nor one cancelled at zero. */
export const issuedInvoices = (job: Job): Invoice[] => jobInvoices(job).filter((i) => !i.is_prebill && i.total_amount > 0);

export interface InventoryItem {
  id: number;
  code: string;
  name: string;
  type: 'spare' | 'consumable' | 'common';
  unit_of_measure: string;
  unit_price: number;
  stock_total?: number | string | null;
}

export interface UpiAccount {
  id: number;
  name: string;
  vpa: string;
  payee_name: string;
  branch_id: number | null;
  is_default: boolean;
}

export interface Lookups {
  /** Models typed on earlier units, most recent first. */
  model_suggestions?: { model_no: string; brand_id: number | null }[];
  complaint_types: Named[];
  action_taken_options: Named[];
  categories?: Named[];
  brands?: Named[];
  dealers?: Named[];
  /** job_prices: whether a new job bill's prices include GST or have it added on top (missing on servers before job GST styles). */
  billing?: { gst_registered: boolean; job_bills?: 'gst' | 'non_gst' | null; job_prices?: 'include_gst' | 'before_gst' | null };
  /** Photo sections on a visit, set by the company under Settings. */
  photo_types?: { key: string; label: string }[];
  /** Names of sections since removed, for the photos already taken under them. */
  photo_labels?: Record<string, string>;
  upi_accounts?: UpiAccount[];
  expense_categories?: Named[];
  /** Missing on servers from before bills had lines. */
  bill_heads?: BillHead[];
  leave_types?: { id: number; name: string; code: string | null; annual_quota: number; is_paid: boolean }[];
  /** What the app shows, set by the company under Settings. */
  tech_app?: { show_leave?: boolean };
}

export interface CashSummary {
  date: string;
  close: { id: number; status: string; amount_confirmed: number } | null;
  opening_balance: number;
  cash: number;
  cheque: number;
  digital: number;
  credit: number;
  expenses?: number;
  /** Paid to you by the office: added to what you hold, your expenses come off it. */
  advances?: number;
  /** Below zero, the office owes you that much. */
  expected_in_hand: number;
  pending_dates: string[];
  /** Cash and cheques taken after the day was handed over: they go on the next hand-over. */
  after_close?: number;
  /** Null when you never had an office wallet. */
  wallet?: WalletDay | null;
  /** `amount` is the part that comes off your cash; `claim_amount` the whole bill. */
  expense_claims?: { id: number; claim_date: string; amount: number; claim_amount?: number; wallet_amount?: number; status: string; category: string | null; call_id: string | null; description: string | null }[];
  payments: { id: number; receipt_number: string | null; method: string; amount: number; paid_at: string; call_id: string | null; customer: string | null }[];
}

export type DayStatus = 'present' | 'half_day' | 'absent' | 'leave' | 'unpaid_leave' | 'holiday' | 'weekly_off' | 'not_joined' | 'future';

export interface AttendanceDay {
  date: string;
  status: DayStatus;
  code: string;
  in: string | null;
  out: string | null;
  minutes: number;
  late_minutes?: number;
  early_minutes?: number;
  extra_minutes?: number;
  shift?: { name: string; start: string; end: string } | null;
  leave_type?: string | null;
  holiday?: string | null;
}

export interface LeaveBalance {
  leave_type: { id: number; name: string; code: string | null; is_paid: boolean };
  quota: number;
  used: number;
  pending: number;
  remaining: number | null;
}

export interface LeaveRequest {
  id: number;
  from_date: string;
  to_date: string;
  half_day: boolean;
  days: number;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decision_note: string | null;
  type?: Named | null;
}

export interface Payslip {
  id: number;
  present_days: number;
  lop_days: number;
  net_pay: number;
  run?: { month: string; status: string };
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string | null;
  message: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

/** Salary given before payday. It comes off the next salaries by itself. */
export interface SalaryAdvance {
  id: number;
  user_id: number;
  requested_amount: number;
  amount: number;
  outstanding: number;
  recovered: number;
  reason: string | null;
  status: 'requested' | 'approved' | 'rejected' | 'cancelled' | 'paid' | 'closed';
  months: number;
  monthly_amount: number;
  recover_from: string | null;
  decision_note: string | null;
  paid_on: string | null;
  created_at: string;
}
