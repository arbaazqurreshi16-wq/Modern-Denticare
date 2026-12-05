import { clinic, doctors, locations } from "@/data/clinic";
import { formatDate } from "@/lib/entries";
import { displayPhone } from "@/lib/links";
import { formatMoney, lineAmount, methodLabels, statusLabels, type Invoice, type Payment } from "@/lib/portal/billing";

/** The printable bill. Clinic facts come from clinic.ts. */
export function Receipt({ invoice, payments }: { invoice: Invoice; payments: Payment[] }) {
  const location = locations.find((l) => l.name === invoice.clinic_branch) ?? locations[0];
  const dentist = doctors[0];
  const money = (value: number) => formatMoney(Number(value));
  return (
    <article id="receipt" aria-label={`Invoice ${invoice.invoice_number}`} className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-mint-200 bg-white p-5 sm:p-8 print:border-0 print:p-0">
      <header className="flex flex-wrap justify-between gap-4 border-b-2 border-navy pb-4">
        <div>
          <p className="text-2xl font-bold">{clinic.name}</p>
          <p>{invoice.clinic_branch}</p>
          <p className="text-sm">{[...location.addressLines, location.city, location.district, location.state].join(", ")} {location.postalCode}</p>
          <p className="text-sm">{displayPhone}</p>
          <p className="text-sm">{dentist.name}, {dentist.qualifications} · Reg. {dentist.registrationNumber}</p>
          {invoice.gstin && <p className="text-sm">GSTIN {invoice.gstin}</p>}
        </div>
        <div className="sm:text-right">
          <h2 className="text-xl font-bold">{Number(invoice.tax_amount) > 0 ? "Tax invoice" : "Bill / receipt"}</h2>
          <p className="font-semibold">{invoice.invoice_number}</p>
          <p>{formatDate(invoice.issued_date)}</p>
          <p className="font-bold">{statusLabels[invoice.payment_status]}</p>
        </div>
      </header>
      {invoice.payment_status === "void" && <p className="border-4 border-red-700 p-3 text-center text-2xl font-bold text-red-800">VOID — {invoice.void_reason}</p>}
      <p className="break-words"><strong>Billed to:</strong> {invoice.patient_name}{invoice.patient_phone && ` · ${invoice.patient_phone}`}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-navy"><th scope="col" className="py-2 pr-2">Treatment or item</th><th scope="col" className="px-2">Qty</th><th scope="col" className="px-2 text-right">Price</th><th scope="col" className="px-2 text-right">Discount</th><th scope="col" className="pl-2 text-right">Amount</th></tr></thead>
          <tbody>
            {invoice.line_items.map((l, i) => (
              <tr key={i} className="border-b border-mint-200 align-top"><td className="break-words py-2 pr-2">{l.description}{l.tooth_number && ` (tooth ${l.tooth_number})`}</td><td className="px-2">{l.qty}</td><td className="px-2 text-right">{money(l.unit_price)}</td><td className="px-2 text-right">{money(l.discount)}</td><td className="pl-2 text-right">{money(lineAmount(l))}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto grid max-w-xs grid-cols-2 gap-1 text-right">
        <dt className="text-left">Subtotal</dt><dd>{money(invoice.subtotal)}</dd>
        <dt className="text-left">Discount</dt><dd>{money(invoice.discount_total)}</dd>
        {Number(invoice.tax_amount) > 0 && <><dt className="text-left">Tax ({Number(invoice.tax_rate)}%)</dt><dd>{money(invoice.tax_amount)}</dd></>}
        <dt className="text-left text-lg font-bold">Total</dt><dd className="text-lg font-bold">{money(invoice.total_amount)}</dd>
        <dt className="text-left">Paid</dt><dd>{money(invoice.amount_paid)}</dd>
        <dt className="text-left font-bold">Balance due</dt><dd className="font-bold">{money(invoice.balance_due)}</dd>
      </dl>
      {payments.length > 0 && (
        <div>
          <h3 className="font-bold">Payments</h3>
          <ul className="text-sm">{payments.map((p) => <li key={p.id}>{formatDate(p.paid_on)} · {Number(p.amount) < 0 ? "Refund" : "Received"} {money(Math.abs(Number(p.amount)))} by {methodLabels[p.payment_method]}{p.note && ` · ${p.note}`}</li>)}</ul>
        </div>
      )}
      {invoice.notes && <p className="whitespace-pre-wrap break-words text-sm">{invoice.notes}</p>}
    </article>
  );
}
