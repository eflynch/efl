import type { CalendarEvent } from '../../shared/calendar';
import { groupByDay, whenLabel } from './agenda';

const event = (start: string, end: string): CalendarEvent => ({
  id: start, title: 'x', location: null, allDay: start.length === 10, start, end,
});
const from = new Date(2027, 0, 1);
const to = new Date(2027, 1, 1);
const local = (d: number, h: number) => new Date(2027, 0, d, h).toISOString();

it('keeps all-day events on their own date in any time zone', () => {
  const [day] = groupByDay([event('2027-01-05', '2027-01-06')], from, to);
  expect(day.date).toEqual(new Date(2027, 0, 5));
});

it('puts an event already under way on the first day, and drops ones outside', () => {
  const days = groupByDay(
    [event('2026-12-30', '2027-01-03'), event('2026-12-31', '2027-01-01'), event('2027-02-01', '2027-02-02')],
    from, to,
  );
  expect(days.map((d) => [d.date.getDate(), d.events.length])).toEqual([[1, 1]]);
});

it('labels all-day, multi-day and timed events', () => {
  expect(whenLabel(event('2027-01-05', '2027-01-06'))).toBe('All day');
  expect(whenLabel(event('2027-01-12', '2027-01-15'))).toContain('14');
  expect(whenLabel(event(local(5, 19), local(5, 21)))).toMatch(/7:00.* – 9:00/);
  expect(whenLabel(event(local(5, 22), local(6, 0)))).not.toContain('Jan');
  expect(whenLabel(event(local(5, 22), local(6, 1)))).toContain('Jan 6');
});
