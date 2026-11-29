import { timeZone, type Day, type OpeningHours } from "@/data/clinic";

export const days: Day[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function formatTime(value: string) {
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Weekday and "HH:MM" at the clinic, whatever the visitor's own time zone. */
export function clinicNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, weekday: "long", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return {
    day: get("weekday") as Day,
    time: `${get("hour")}:${get("minute")}`,
    isoDate: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

export function openStatus(hours: OpeningHours, date = new Date()) {
  const { day, time } = clinicNow(date);
  const today = hours[day];
  if (today && time >= today.open && time < today.close) {
    return { open: true, label: `Open now · closes ${formatTime(today.close)}` };
  }
  if (today && time < today.open) {
    return { open: false, label: `Closed now · opens today ${formatTime(today.open)}` };
  }
  for (let i = 1; i <= 7; i++) {
    const next = days[(days.indexOf(day) + i) % 7];
    const slot = hours[next];
    if (slot) {
      return { open: false, label: `Closed now · opens ${i === 1 ? "tomorrow" : next} ${formatTime(slot.open)}` };
    }
  }
  return { open: false, label: "Currently closed" };
}
