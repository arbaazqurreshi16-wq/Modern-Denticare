/** Monthly income and expense maths, ledger validation and CSV. Pure functions. */
import { fromPaise, paymentMethods, readMoney, toPaise, methodLabels, type PaymentMethod } from "./billing";
import { isDate } from "./patients";
import type { Checked, Errors } from "./portal";

export const entryTypes = ["income", "expense"] as const;
export type EntryType = (typeof entryTypes)[number];
export const ledgerCategories = ["consultations_treatments", "lab_charges", "dental_consumables", "equipment_maintenance", "rent_utilities", "salaries_staff", "marketing_other"] as const;
export type Category = (typeof ledgerCategories)[number];
export const categoryNames: Record<Category, string> = {
  consultations_treatments: "Consultations and treatments", lab_charges: "Lab charges", dental_consumables: "Dental consumables",
  equipment_maintenance: "Equipment maintenance", rent_utilities: "Rent and utilities", salaries_staff: "Salaries and staff", marketing_other: "Marketing and other",
};
export const categoriesFor = (type: EntryType): readonly Category[] =>
  type === "income" ? ["consultations_treatments", "lab_charges", "marketing_other"] : ledgerCategories.filter((c) => c !== "consultations_treatments");

export interface LedgerEntry { id: string; entry_type: EntryType; category: Category; clinic_branch: string; title: string; vendor_or_source: string; reference_number: string; amount: number; payment_method: PaymentMethod; entry_date: string; notes: string; created_at: string }
export interface PaymentWithInvoice { id: string; amount: number; payment_method: PaymentMethod; paid_on: string; note: string; created_at: string; clinic_invoices: { invoice_number: string; clinic_branch: string } }

/** One line of the monthly ledger: typed in by hand, or a payment received against an invoice. */
export type Row = Omit<LedgerEntry, "created_at"> & { source: "manual" | "invoice"; created_at: string };

/** Invoice payments count as income. A refund is negative income. Patient names are left out on purpose. */
export const paymentRow = (p: PaymentWithInvoice): Row => ({
  id: p.id, source: "invoice", entry_type: "income", category: "consultations_treatments", clinic_branch: p.clinic_invoices.clinic_branch,
  title: p.amount < 0 ? "Invoice refund" : "Invoice payment", vendor_or_source: "Patient billing", reference_number: p.clinic_invoices.invoice_number,
  amount: p.amount, payment_method: p.payment_method, entry_date: p.paid_on, notes: p.note, created_at: p.created_at,
});

export const isMonth = (value: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);

/** The first day of the month, and the first day of the next. */
export function monthRange(month: string) {
  if (!isMonth(month)) throw new RangeError("Invalid month");
  const [year, number] = month.split("-").map(Number);
  const next = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, before: `${next}-01` };
}

export interface RowFilter { month: string; branch?: string; type?: EntryType | "all"; category?: Category | "all"; search?: string }

export function filterRows(rows: Row[], { month, branch = "", type = "all", category = "all", search = "" }: RowFilter) {
  const query = search.trim().toLowerCase();
  return rows
    .filter((r) => r.entry_date.startsWith(`${month}-`) && (!branch || r.clinic_branch === branch) && (type === "all" || r.entry_type === type) && (category === "all" || r.category === category)
      && (!query || [r.title, r.vendor_or_source, r.reference_number, r.notes].some((f) => f.toLowerCase().includes(query))))
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at));
}

export interface Summary { income: number; expense: number; net: number; margin: number | null; incomeBy: { category: Category; amount: number }[]; expenseBy: { category: Category; amount: number }[] }

export function summariseMonth(rows: Pick<Row, "entry_type" | "category" | "amount">[]): Summary {
  const totals = { income: new Map<Category, number>(), expense: new Map<Category, number>() };
  for (const r of rows) totals[r.entry_type].set(r.category, (totals[r.entry_type].get(r.category) ?? 0) + toPaise(Number(r.amount)));
  const sum = (m: Map<Category, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const list = (m: Map<Category, number>) => [...m].filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]).map(([category, v]) => ({ category, amount: fromPaise(v) }));
  const income = sum(totals.income), expense = sum(totals.expense);
  return { income: fromPaise(income), expense: fromPaise(expense), net: fromPaise(income - expense), margin: income > 0 ? ((income - expense) / income) * 100 : null, incomeBy: list(totals.income), expenseBy: list(totals.expense) };
}

export const formatMargin = (margin: number | null) => (margin === null ? "No data" : `${margin.toFixed(1)}%`);

/* ---------- Validation ---------- */

export interface EntryValues { entry_type: string; category: string; clinic_branch: string; title: string; vendor_or_source: string; reference_number: string; amount: string; payment_method: string; entry_date: string; notes: string }
export type NewEntry = Omit<LedgerEntry, "id" | "created_at">;

export function checkEntry(v: EntryValues, today: string): Checked<EntryValues, NewEntry> {
  const clean = (s: string) => s.replace(/\u0000/g, "").trim();
  const amount = readMoney(v.amount);
  const value = { entry_type: v.entry_type as EntryType, category: v.category as Category, clinic_branch: clean(v.clinic_branch), title: clean(v.title), vendor_or_source: clean(v.vendor_or_source), reference_number: clean(v.reference_number), amount: amount ?? 0, payment_method: v.payment_method as PaymentMethod, entry_date: v.entry_date, notes: clean(v.notes) };
  const errors: Errors<EntryValues> = {};
  if (!entryTypes.includes(value.entry_type)) errors.entry_type = "Choose income or expense.";
  else if (!categoriesFor(value.entry_type).includes(value.category)) errors.category = "Choose a category.";
  if (value.clinic_branch.length < 2) errors.clinic_branch = "Choose a clinic branch.";
  if (value.title.length < 2 || value.title.length > 120) errors.title = "Enter a short title.";
  if (value.vendor_or_source.length > 120) errors.vendor_or_source = "Keep this under 120 characters.";
  if (value.reference_number.length > 60) errors.reference_number = "Keep this under 60 characters.";
  if (amount === null || amount <= 0 || amount > 100_000_000) errors.amount = "Enter an amount above zero.";
  if (!(paymentMethods as readonly string[]).includes(value.payment_method)) errors.payment_method = "Choose a payment method.";
  if (!isDate(value.entry_date) || value.entry_date > today) errors.entry_date = "Enter the date. It cannot be in the future.";
  if (value.notes.length > 1000) errors.notes = "Keep notes under 1,000 characters.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/* ---------- CSV ---------- */

/** Quotes a cell where needed. Text that a spreadsheet would run as a formula is prefixed with an apostrophe. */
export function csvCell(value: string | number) {
  let text = String(value);
  if (typeof value === "string" && /^\s*[=+\-@]|^[\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvHeader = ["Date", "Type", "Category", "Branch", "Title", "Vendor or source", "Reference", "Method", "Amount (INR)", "Entry source", "Notes"];

/** The byte order mark makes Excel read Gujarati and Hindi text correctly. Amounts stay plain numbers. */
export function ledgerCsv(rows: Row[]) {
  const lines = rows.map((r) => [
    ...[r.entry_date, r.entry_type === "income" ? "Income" : "Expense", categoryNames[r.category], r.clinic_branch, r.title, r.vendor_or_source, r.reference_number, methodLabels[r.payment_method]].map(csvCell),
    Number(r.amount).toFixed(2),
    ...[r.source === "invoice" ? "Invoice" : "Manual", r.notes].map(csvCell),
  ]);
  return "\uFEFF" + [csvHeader.map(csvCell), ...lines].map((line) => line.join(",")).join("\r\n") + "\r\n";
}
