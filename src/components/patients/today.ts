import { timeZone } from "@/data/clinic";

/** Today's date (YYYY-MM-DD) at the clinic. */
export const todayInClinic = () => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
