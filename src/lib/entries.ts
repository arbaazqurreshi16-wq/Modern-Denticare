export interface Entry {
  id: string;
  kind: "review" | "comment";
  rating: number | null;
  display_name: string;
  body: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export const entryLimits = { body: { min: 10, max: 1000 }, name: 60 };

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
