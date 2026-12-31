import type { CalendarEvent } from '../../shared/calendar';

export interface AgendaDay {
  date: Date;
  events: CalendarEvent[];
}

/** An event time in the viewer's time zone. All-day dates stay on their own date everywhere. */
export function eventTime(value: string): Date {
  const plain = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  return plain ? new Date(+plain[1], +plain[2] - 1, +plain[3]) : new Date(value);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Groups events by day within [from, to). An event under way at `from` goes on the first day. */
export function groupByDay(events: CalendarEvent[], from: Date, to: Date): AgendaDay[] {
  const days = new Map<number, AgendaDay>();
  for (const event of events) {
    const start = eventTime(event.start);
    // Google's range is in the calendar's time zone, so the edges can include a stray all-day event.
    if (start >= to || eventTime(event.end) <= from) continue;
    const date = startOfDay(start < from ? from : start);
    const day = days.get(date.getTime()) ?? { date, events: [] };
    day.events.push(event);
    days.set(date.getTime(), day);
  }
  return [...days.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
}

const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const shortDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** "7:00 PM – 9:00 PM", "All day", "Until Thu, Jan 14" */
export function whenLabel(event: CalendarEvent): string {
  const start = eventTime(event.start);
  const end = eventTime(event.end);
  if (event.allDay) {
    const last = addDays(end, -1);
    return last > start ? `Until ${shortDay(last)}` : 'All day';
  }
  if (end <= start) return time(start);
  const sameDay = startOfDay(start).getTime() === startOfDay(new Date(end.getTime() - 1)).getTime();
  return `${time(start)} – ${sameDay ? '' : `${shortDay(end)}, `}${time(end)}`;
}
