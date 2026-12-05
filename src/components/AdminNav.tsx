"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonStyles } from "./ui";

const links = [
  ["/admin/reviews", "Approve reviews"],
  ["/admin/bookings", "Booking requests"],
  ["/admin/analytics", "Chat analytics"],
  ["/admin/doctors", "Manage doctors"],
  ["/doctor", "Doctor workspace"],
] as const;

/** Links between clinic-only pages. Render it only after the admin check has passed. */
export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Clinic admin" className="mb-8">
      <ul className="flex flex-wrap gap-2">
        {links.map(([href, label]) => (
          <li key={href}><Link href={href} aria-current={path === href ? "page" : undefined} className={path === href ? buttonStyles.primary : buttonStyles.secondary}>{label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
