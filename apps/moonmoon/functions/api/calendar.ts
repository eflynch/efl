import { MAX_CALENDAR_DAYS, type CalendarResponse } from '../../src/shared/calendar';
import { CalendarError, googleCalendarUrl, listEvents } from '../../server/calendar';
import { error, json, type Handler } from '../../server/env';

// GET /api/calendar?from=<ISO instant>&to=<ISO instant>
export const onRequestGet: Handler = async ({ env, request }) => {
  const params = new URL(request.url).searchParams;
  const from = new Date(params.get('from') ?? '');
  const to = new Date(params.get('to') ?? '');
  const days = (to.getTime() - from.getTime()) / 86_400_000;
  if (!(days > 0 && days <= MAX_CALENDAR_DAYS)) return error(400, 'Invalid dates');
  try {
    const body: CalendarResponse = {
      events: await listEvents(env, from, to),
      googleUrl: googleCalendarUrl(env),
    };
    return json(body);
  } catch (e) {
    if (e instanceof CalendarError) return error(e.status, e.message);
    console.error(e);
    return error(502, 'Couldn’t load the calendar from Google.');
  }
};
