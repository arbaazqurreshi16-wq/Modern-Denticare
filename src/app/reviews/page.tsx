import type { Metadata } from "next";
import { ReviewForm } from "@/components/ReviewForm";
import { ReviewList } from "@/components/ReviewList";
import { PageHeader, Section } from "@/components/ui";
import { fetchApproved } from "@/lib/entries-server";

export const revalidate = 60;
export const metadata: Metadata = { title: "Patient reviews", description: "Reviews and comments from patients of Modern Denticare." };

export default async function ReviewsPage() {
  const entries = await fetchApproved();
  return (
    <>
      <PageHeader title="Patient reviews" intro="Reviews and comments are shown after the clinic approves them." />
      <Section><ReviewList entries={entries} /></Section>
      <div id="write" className="scroll-mt-20"><Section tinted title="Write a review or comment"><ReviewForm /></Section></div>
    </>
  );
}
