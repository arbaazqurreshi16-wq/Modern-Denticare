import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { billingError, blankLine, checkInvoice, checkLine, checkPayment, formatMoney, invoiceStatuses, invoiceTotals, lineAmount, paymentMethods, paymentState, readMoney, type InvoiceValues } from "@/lib/portal/billing";
import { categoriesFor, checkEntry, csvCell, csvHeader, filterRows, formatMargin, ledgerCategories, ledgerCsv, monthRange, paymentRow, summariseMonth, type Row } from "@/lib/portal/finance";

const schema = readFileSync("supabase/schema.sql", "utf8");
const today = "2026-03-15";
const line = { description: "Root canal", tooth_number: "36", qty: "2", unit_price: "1,500.50", discount: "100.50" };
const form: InvoiceValues = { patient_id: null, patient_name: "Test Patient", patient_phone: "98765 43210", clinic_branch: "Main", lines: [line], tax_rate: "", issued_date: today, notes: "", paid_now: "", paid_method: "cash" };

describe("invoice maths", () => {
  it("reads typed rupee amounts", () => {
    expect(readMoney("₹ 1,500.50")).toBe(1500.5);
    expect(readMoney("0")).toBe(0);
    for (const bad of ["", "-1", "1.234", "abc", "1e3"]) expect(readMoney(bad)).toBeNull();
  });
  it("adds lines and discounts without floating point drift", () => {
    expect(lineAmount({ qty: 3, unit_price: 0.1, discount: 0 })).toBe(0.3);
    expect(invoiceTotals([{ qty: 2, unit_price: 1500.5, discount: 100.5 }, { qty: 1, unit_price: 0.2, discount: 0 }], 0)).toEqual({ subtotal: 3001.2, discount_total: 100.5, tax_amount: 0, total_amount: 2900.7 });
  });
  it("applies tax after discounts and rounds to paise", () => {
    expect(invoiceTotals([{ qty: 1, unit_price: 1000, discount: 100 }], 18)).toEqual({ subtotal: 1000, discount_total: 100, tax_amount: 162, total_amount: 1062 });
    expect(invoiceTotals([{ qty: 1, unit_price: 0.25, discount: 0 }], 18).tax_amount).toBe(0.05);
    expect(invoiceTotals([], 18).total_amount).toBe(0);
  });
  it("derives balance and status", () => {
    expect(paymentState(100, 0)).toEqual({ payment_status: "unpaid", balance_due: 100 });
    expect(paymentState(100.3, 100.2)).toEqual({ payment_status: "partial", balance_due: 0.1 });
    expect(paymentState(100, 100)).toEqual({ payment_status: "paid", balance_due: 0 });
    expect(paymentState(0, 0).payment_status).toBe("paid");
    expect(paymentState(100, 0, true)).toEqual({ payment_status: "void", balance_due: 0 });
  });
  it("formats rupees the Indian way", () => expect(formatMoney(123456.5)).toBe("₹1,23,456.50"));
});

describe("invoice and payment forms", () => {
  it("accepts a good bill", () => {
    const result = checkInvoice({ ...form, paid_now: "500" }, { today, gstin: "" });
    expect(result).toMatchObject({ ok: true, paidNow: 500, value: { patient_phone: "9876543210", tax_rate: 0, gstin: "", line_items: [{ qty: 2, unit_price: 1500.5, discount: 100.5 }] } });
  });
  it("checks each line", () => {
    expect(checkLine(blankLine()).ok).toBe(false);
    expect(checkLine({ ...line, tooth_number: "99" })).toMatchObject({ ok: false, errors: { tooth_number: expect.any(String) } });
    expect(checkLine({ ...line, qty: "1.5" })).toMatchObject({ ok: false, errors: { qty: expect.any(String) } });
    expect(checkLine({ ...line, discount: "5000" })).toMatchObject({ ok: false, errors: { discount: expect.any(String) } });
  });
  it("allows tax only with a GSTIN, and no overpayment or future date", () => {
    expect(checkInvoice({ ...form, tax_rate: "18" }, { today, gstin: "" })).toMatchObject({ ok: false, errors: { tax_rate: expect.any(String) } });
    expect(checkInvoice({ ...form, tax_rate: "18" }, { today, gstin: "24ABCDE1234F1Z5" })).toMatchObject({ ok: true, value: { tax_rate: 18, gstin: "24ABCDE1234F1Z5" } });
    expect(checkInvoice({ ...form, paid_now: "99999" }, { today, gstin: "" })).toMatchObject({ ok: false, errors: { paid_now: expect.any(String) } });
    expect(checkInvoice({ ...form, issued_date: "2026-03-16" }, { today, gstin: "" }).ok).toBe(false);
    expect(checkInvoice({ ...form, lines: [] }, { today, gstin: "" }).ok).toBe(false);
  });
  it("limits payments to the balance and refunds to what was paid", () => {
    const pay = { amount: "200", method: "upi", date: today, note: "" };
    expect(checkPayment(pay, { balance: 200, paid: 0, today, refund: false })).toMatchObject({ ok: true, value: { p_amount: 200 } });
    expect(checkPayment(pay, { balance: 199.99, paid: 0, today, refund: false }).ok).toBe(false);
    expect(checkPayment(pay, { balance: 0, paid: 500, today, refund: true })).toMatchObject({ ok: false, errors: { note: expect.any(String) } });
    expect(checkPayment({ ...pay, note: "Charged twice" }, { balance: 0, paid: 500, today, refund: true })).toMatchObject({ ok: true, value: { p_amount: -200 } });
  });
  it("explains database refusals", () => expect(billingError("billing_refund_first")).toContain("refund"));
});

const row = (over: Partial<Row>): Row => ({ id: "1", source: "manual", entry_type: "expense", category: "rent_utilities", clinic_branch: "Main", title: "Rent", vendor_or_source: "", reference_number: "", amount: 100, payment_method: "cash", entry_date: "2026-03-01", notes: "", created_at: "", ...over });

describe("monthly profit and loss", () => {
  it("finds the month boundaries", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", before: "2027-01-01" });
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", before: "2026-03-01" });
    expect(() => monthRange("2026-13")).toThrow();
  });
  it("totals income, expenses, surplus and margin by category", () => {
    const refund = paymentRow({ id: "p2", amount: -200, payment_method: "upi", paid_on: "2026-03-04", note: "Refund", created_at: "", clinic_invoices: { invoice_number: "INV-2026-0001", clinic_branch: "Main" } });
    const result = summariseMonth([row({ entry_type: "income", category: "consultations_treatments", amount: 1200 }), refund, row({ amount: 300 }), row({ category: "dental_consumables", amount: 450.5 })]);
    expect(result).toMatchObject({ income: 1000, expense: 750.5, net: 249.5 });
    expect(formatMargin(result.margin)).toBe("24.9%");
    expect(result.expenseBy.map((c) => c.category)).toEqual(["dental_consumables", "rent_utilities"]);
  });
  it("shows no margin without income, and a deficit", () => {
    const result = summariseMonth([row({ amount: 50 })]);
    expect(result).toMatchObject({ net: -50, margin: null });
    expect(formatMargin(result.margin)).toBe("No data");
  });
  it("filters by month, branch, type, category and text", () => {
    const rows = [row({ id: "a" }), row({ id: "b", entry_date: "2026-04-01" }), row({ id: "c", clinic_branch: "Other" }), row({ id: "d", entry_type: "income", category: "lab_charges", vendor_or_source: "City Lab", entry_date: "2026-03-09" })];
    expect(filterRows(rows, { month: "2026-03", branch: "Main" }).map((r) => r.id)).toEqual(["d", "a"]);
    expect(filterRows(rows, { month: "2026-03", type: "income", category: "lab_charges", search: "city" }).map((r) => r.id)).toEqual(["d"]);
  });
  it("keeps categories to the right side of the ledger", () => {
    expect(categoriesFor("income")).not.toContain("salaries_staff");
    expect(categoriesFor("expense")).not.toContain("consultations_treatments");
    const entry = { entry_type: "expense", category: "salaries_staff", clinic_branch: "Main", title: "Pay", vendor_or_source: "", reference_number: "", amount: "100", payment_method: "cash", entry_date: today, notes: "" };
    expect(checkEntry(entry, today).ok).toBe(true);
    expect(checkEntry({ ...entry, entry_type: "income" }, today).ok).toBe(false);
    expect(checkEntry({ ...entry, amount: "0" }, today).ok).toBe(false);
  });
});

describe("CSV", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    expect(csvCell("ગુજરાતી")).toBe("ગુજરાતી");
  });
  it("stops text being run as a formula", () => {
    for (const bad of ["=1+1", "+91", "-2", "@x", "  =x", "\tx"]) expect(csvCell(bad).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("writes a header, plain amounts (including refunds) and no patient names", () => {
    const csv = ledgerCsv([row({ entry_type: "income", category: "consultations_treatments", amount: -200, title: "=HACK()" })]);
    expect(csv.startsWith("﻿" + csvHeader.join(","))).toBe(true);
    expect(csv).toContain(",'=HACK(),");
    expect(csv).toContain(",-200.00,");
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});

describe("database rules", () => {
  const policies = schema.slice(schema.indexOf("-- ---- Billing and finance ----\n-- No update"), schema.indexOf("-- 4. Table privileges"));
  it("limits bills to approved doctors and the ledger to the admin", () => {
    const list = policies.match(/create policy[^;]+;/g)!;
    expect(list).toHaveLength(7);
    for (const p of list) expect(p).toMatch(/to authenticated/);
    for (const p of list.filter((x) => /invoices:|payments:/.test(x))) expect(p).toContain("is_approved_doctor()");
    for (const p of list.filter((x) => /ledger/.test(x))) expect(p).toContain("is_admin()");
    expect(policies).not.toMatch(/for update|for all/);
  });
  it("uses the same lists as the app", () => {
    const list = (values: readonly string[]) => `(${values.map((v) => `'${v}'`).join(", ")})`;
    for (const values of [paymentMethods, invoiceStatuses, ledgerCategories]) expect(schema).toContain(list(values));
  });
});
