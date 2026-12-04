import type { Metadata } from "next";
import { AdminBookings } from "@/components/AdminBookings";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Booking requests", robots: { index: false } };

export default function AdminBookingsPage() {
  return (<><PageHeader title="Booking requests" intro="Requests sent from the chat. None is an appointment until you confirm it with the patient." /><Section><AdminBookings /></Section></>);
}
