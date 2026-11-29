import type { OpeningHours } from "@/data/clinic";
import { days, formatTime } from "@/lib/hours";

export function HoursTable({ hours }: { hours: OpeningHours }) {
  return (
    <table className="w-full text-left">
      <caption className="sr-only">Weekly opening hours</caption>
      <tbody>
        {days.map((day) => {
          const slot = hours[day];
          return (
            <tr key={day} className="border-b border-mint-200 last:border-0">
              <th scope="row" className="py-2.5 pr-4 font-medium">{day}</th>
              <td className="py-2.5 text-right text-slate-body tabular-nums">
                {slot ? `${formatTime(slot.open)} – ${formatTime(slot.close)}` : "Closed"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
