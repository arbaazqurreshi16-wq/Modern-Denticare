/**
 * Invoice types, money handling and validation. Pure functions. Money is calculated in paise
 * (whole numbers). supabase/schema.sql recalculates and enforces everything.
 */
import { isDate, isFdiTooth } from "./patients";
import { cleanPhone, isPhone, type Checked, type Errors } from "./portal";

export const paymentMethods = ["cash", "upi", "card", "bank_transfer", "other"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export const methodLabels: Record<PaymentMethod, string> = { cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank transfer", other: "Other" };
export const invoiceStatuses = ["unpaid", "partial", "paid", "void"] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];
export const statusLabels: Record<InvoiceStatus, string> = { unpaid: "Unpaid", partial: "Part paid", paid: "Paid", void: "Void" };
export const maxLines = 50;
export const maxTaxRate = 28;
export const invoiceLimit = 100;

export interface LineItem { description: string; tooth_number: string; qty: number; unit_price: number; discount: number }
export interface Invoice {
  id: string; invoice_number: string; patient_id: string | null; patient_name: string; patient_phone: string; clinic_branch: string; line_items: LineItem[];
  subtotal: number; discount_total: number; tax_rate: number; tax_amount: number; total_amount: number; amount_paid: number; balance_due: number;
  payment_status: InvoiceStatus; payment_method: PaymentMethod | null; gstin: string; issued_date: string; notes: string; void_reason: string; created_by: string | null; created_at: string;
}
export interface Payment { id: string; invoice_id: string; amount: number; payment_method: PaymentMethod; paid_on: string; note: string; recorded_by_name: string; created_at: string }

/* ---------- Money ---------- */

export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const fromPaise = (paise: number) => paise / 100;

/** Reads a typed rupee amount with at most two decimals ("1,500.50"). Null if it is not one. */
export function readMoney(value: string): number | null {
  const text = value.replace(/[,\s₹]/g, "");
  return /^\d{1,9}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
export const formatMoney = (amount: number) => rupees.format(amount);

export const lineAmount = (line: Pick<LineItem, "qty" | "unit_price" | "discount">) => fromPaise(line.qty * toPaise(line.unit_price) - toPaise(line.discount));

export function invoiceTotals(lines: Pick<LineItem, "qty" | "unit_price" | "discount">[], taxRate: number) {
  const subtotal = lines.reduce((sum, l) => sum + l.qty * toPaise(l.unit_price), 0);
  const discount = lines.reduce((sum, l) => sum + toPaise(l.discount), 0);
  // The rate is held in hundredths of a percent, so the whole calculation stays in integers.
  const tax = Math.round(((subtotal - discount) * Math.round(taxRate * 100)) / 10_000);
  return { subtotal: fromPaise(subtotal), discount_total: fromPaise(discount), tax_amount: fromPaise(tax), total_amount: fromPaise(subtotal - discount + tax) };
}

export function paymentState(total: number, paid: number, isVoid = false): { payment_status: InvoiceStatus; balance_due: number } {
  if (isVoid) return { payment_status: "void", balance_due: 0 };
  const balance = toPaise(total) - toPaise(paid);
  return { payment_status: balance <= 0 ? "paid" : toPaise(paid) > 0 ? "partial" : "unpaid", balance_due: fromPaise(balance) };
}

/* ---------- Validation ---------- */

const clean = (s: string) => s.replace(/\u0000/g, "").trim();

export interface LineValues { description: string; tooth_number: string; qty: string; unit_price: string; discount: string }
export interface InvoiceValues { patient_id: string | null; patient_name: string; patient_phone: string; clinic_branch: string; lines: LineValues[]; tax_rate: string; issued_date: string; notes: string; paid_now: string; paid_method: string }
export interface NewInvoice { patient_id: string | null; patient_name: string; patient_phone: string; clinic_branch: string; line_items: LineItem[]; tax_rate: number; gstin: string; issued_date: string; notes: string }
export type InvoiceErrors = Errors<InvoiceValues> & { lineErrors?: Errors<LineValues>[] };

export const blankLine = (): LineValues => ({ description: "", tooth_number: "", qty: "1", unit_price: "", discount: "" });

/** Reads a form line. Returns the item, or what is wrong with it. */
export function checkLine(v: LineValues): Checked<LineValues, LineItem> {
  const description = clean(v.description), tooth_number = v.tooth_number.trim();
  const qty = /^\s*\d{1,3}\s*$/.test(v.qty) ? Number(v.qty) : 0;
  const price = readMoney(v.unit_price);
  const discount = v.discount.trim() ? readMoney(v.discount) : 0;
  const errors: Errors<LineValues> = {};
  if (description.length < 1 || description.length > 200) errors.description = "Describe the treatment or item.";
  if (tooth_number && !isFdiTooth(tooth_number)) errors.tooth_number = "Use an FDI tooth number, or leave it empty.";
  if (qty < 1) errors.qty = "Enter a whole number, 1 to 999.";
  if (price === null || price > 1_000_000) errors.unit_price = "Enter a price up to ₹10,00,000.";
  if (discount === null) errors.discount = "Enter an amount, or leave it empty.";
  else if (price !== null && qty > 0 && toPaise(discount) > qty * toPaise(price)) errors.discount = "The discount is more than the line.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { description, tooth_number, qty, unit_price: price!, discount: discount! } };
}

const readRate = (value: string) => (value.trim() === "" ? 0 : /^\s*\d{1,2}(\.\d{1,2})?\s*$/.test(value) ? Number(value) : Number.NaN);

export function checkInvoice(v: InvoiceValues, { today, gstin }: { today: string; gstin: string }): { ok: true; value: NewInvoice; paidNow: number } | { ok: false; errors: InvoiceErrors } {
  const errors: InvoiceErrors = {};
  const patient_name = clean(v.patient_name), patient_phone = cleanPhone(v.patient_phone), notes = clean(v.notes);
  if (patient_name.length < 2 || patient_name.length > 80) errors.patient_name = "Enter the patient’s name.";
  if (patient_phone && !isPhone(patient_phone)) errors.patient_phone = "Enter 6 to 15 digits, or leave it empty.";
  if (clean(v.clinic_branch).length < 2) errors.clinic_branch = "Choose a clinic branch.";
  if (!isDate(v.issued_date) || v.issued_date > today) errors.issued_date = "Enter the bill date. It cannot be in the future.";
  if (notes.length > 1000) errors.notes = "Keep notes under 1,000 characters.";
  const checkedLines = v.lines.map(checkLine);
  if (v.lines.length < 1 || v.lines.length > maxLines) errors.lines = `Add 1 to ${maxLines} lines.`;
  if (checkedLines.some((l) => !l.ok)) errors.lineErrors = checkedLines.map((l) => (l.ok ? {} : l.errors));
  const rate = readRate(v.tax_rate);
  if (!(rate >= 0 && rate <= maxTaxRate)) errors.tax_rate = `Enter a tax rate from 0 to ${maxTaxRate}%.`;
  else if (rate > 0 && !gstin) errors.tax_rate = "Tax needs the clinic’s GSTIN in the site settings.";
  const items = checkedLines.flatMap((l) => (l.ok ? [l.value] : []));
  const paidNow = v.paid_now.trim() ? readMoney(v.paid_now) : 0;
  if (paidNow === null) errors.paid_now = "Enter an amount, or leave it empty.";
  else if (!errors.lineErrors && !errors.tax_rate && toPaise(paidNow) > toPaise(invoiceTotals(items, rate).total_amount)) errors.paid_now = "This is more than the bill total.";
  if (paidNow && !(paymentMethods as readonly string[]).includes(v.paid_method)) errors.paid_method = "Choose how it was paid.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, paidNow: paidNow!, value: { patient_id: v.patient_id, patient_name, patient_phone, clinic_branch: clean(v.clinic_branch), line_items: items, tax_rate: rate, gstin: rate > 0 ? gstin : "", issued_date: v.issued_date, notes } };
}

export interface PaymentValues { amount: string; method: string; date: string; note: string }

/** `balance` limits a payment; `paid` limits a refund. */
export function checkPayment(v: PaymentValues, { balance, paid, today, refund }: { balance: number; paid: number; today: string; refund: boolean }): Checked<PaymentValues, { p_amount: number; p_method: PaymentMethod; p_date: string; p_note: string }> {
  const amount = readMoney(v.amount), note = clean(v.note), limit = refund ? paid : balance;
  const errors: Errors<PaymentValues> = {};
  if (amount === null || amount <= 0) errors.amount = "Enter an amount above zero.";
  else if (toPaise(amount) > toPaise(limit)) errors.amount = `This cannot be more than ${formatMoney(limit)}.`;
  if (!(paymentMethods as readonly string[]).includes(v.method)) errors.method = "Choose a payment method.";
  if (!isDate(v.date) || v.date > today) errors.date = "Enter the date. It cannot be in the future.";
  if (note.length > 300) errors.note = "Keep this under 300 characters.";
  else if (refund && !note) errors.note = "Give a reason for the refund.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { p_amount: refund ? -amount! : amount!, p_method: v.method as PaymentMethod, p_date: v.date, p_note: note } };
}

const messages: Record<string, string> = {
  billing_forbidden: "You are not allowed to do that.",
  billing_missing: "This invoice was not found.",
  billing_void: "This invoice is void.",
  billing_amount: "That amount no longer fits the balance. Refresh and try again.",
  billing_reason: "Please give a reason (at least 3 characters).",
  billing_date: "The date cannot be in the future.",
  billing_refund_first: "Money has been received. An admin must record the refund before voiding.",
  invoice_items: "Please check the bill lines.",
  invoice_date: "The bill date cannot be in the future.",
  invoice_gstin: "Tax needs the clinic’s GSTIN.",
};
export function billingError(message: string | undefined, fallback = "That did not work. Please try again.") {
  const code = Object.keys(messages).find((c) => message?.includes(c));
  return code ? messages[code] : fallback;
}
