// Shared between the browser app and the Pages Functions API.

export interface CalendarEvent {
  id: string;
  title: string;
  location: string | null;
  allDay: boolean;
  /** An instant (ISO), or a plain YYYY-MM-DD date for all-day events. */
  start: string;
  /** Exclusive, as in Google: a one-day event on the 5th ends on the 6th. */
  end: string;
}

export interface CalendarResponse {
  events: CalendarEvent[];
  /** Opens the calendar in Google Calendar. null when showing sample events. */
  googleUrl: string | null;
}

export const MAX_CALENDAR_DAYS = 62;
