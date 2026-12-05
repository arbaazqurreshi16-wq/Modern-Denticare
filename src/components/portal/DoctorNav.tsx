"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonStyles } from "../ui";

const links = [
  ["/doctor", "Workspace", false],
  ["/doctor/patients", "Patient records", false],
  ["/doctor/billing", "Billing", false],
  ["/doctor/finance", "Finance", true],
  ["/doctor/cases", "Case discussions", false],
] as const;

/** The workspace menu. Render only inside DoctorGate. The finance link is for the admin. */
export function DoctorNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Doctor workspace" className="mb-8 border-b border-mint-200 pb-4 print:hidden">
      <ul className="flex flex-wrap gap-2">
        {links.filter(([, , adminOnly]) => admin || !adminOnly).map(([href, label]) => {
          const here = href === "/doctor" ? path === href : path.startsWith(href);
          return <li key={href}><Link href={href} aria-current={here ? "page" : undefined} className={here ? buttonStyles.primary : buttonStyles.secondary}>{label}</Link></li>;
        })}
      </ul>
    </nav>
  );
}
