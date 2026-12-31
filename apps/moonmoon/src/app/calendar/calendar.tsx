import { useState } from 'react';
import { Link } from 'react-router-dom';

import { api, ApiError } from '../api';
import { ErrorNotice } from '../house/house-layout';
import { useAsync } from '../use-async';
import { addDays, groupByDay, whenLabel, type AgendaDay } from './agenda';
import styles from './calendar.module.css';

/** The house calendar, one month at a time. */
export function Calendar() {
  // Months from now: 0 is this month.
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
  const [state] = useAsync(() => api.getCalendar(from, to), [from.getTime()]);

  return (
    <div className={styles.calendar}>
      <div className={styles.header}>
        <h1>{from.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1>
        <div className={styles.months}>
          <button className="btn" onClick={() => setOffset(offset - 1)} aria-label="Previous month">
            ←
          </button>
          <button className="btn" onClick={() => setOffset(0)} disabled={offset === 0}>
            Today
          </button>
          <button className="btn" onClick={() => setOffset(offset + 1)} aria-label="Next month">
            →
          </button>
        </div>
      </div>
      {state.status === 'loading' ? (
        <p className="muted">Loading…</p>
      ) : state.status === 'error' ? (
        <ErrorNotice error={state.error} />
      ) : (
        <>
          <Agenda days={groupByDay(state.value.events, from, to)} empty="Nothing on the calendar this month." />
          {state.value.googleUrl && (
            <p className={styles.google}>
              <a href={state.value.googleUrl} target="_blank" rel="noopener noreferrer">
                Open in Google Calendar ↗
              </a>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Agenda({ days, empty }: { days: AgendaDay[]; empty: string }) {
  if (days.length === 0) return <p className="muted">{empty}</p>;
  const today = new Date().toDateString();
  return (
    <ol className={styles.days}>
      {days.map(({ date, events }) => (
        <li key={date.getTime()} data-today={date.toDateString() === today || undefined}>
          <h2>
            {date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
            {date.toDateString() === today && <span>Today</span>}
          </h2>
          <ul>
            {events.map((e) => (
              <li key={e.id}>
                <strong>{e.title}</strong>
                <span className="muted">
                  {whenLabel(e)}
                  {e.location && ` · ${e.location}`}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

const COMING_UP_DAYS = 14;
const COMING_UP_LIMIT = 5;

/** The next few events, for the house home page. */
export function ComingUp({ className, listClassName, metaClassName }: Record<'className' | 'listClassName' | 'metaClassName', string>) {
  const [from] = useState(() => new Date());
  const to = addDays(from, COMING_UP_DAYS);
  const [state] = useAsync(() => api.getCalendar(from, to), []);

  // Say nothing on the home page until someone has connected a calendar.
  if (state.status === 'error' && state.error instanceof ApiError && state.error.status === 501) return null;
  const upcoming =
    state.status === 'ready'
      ? groupByDay(state.value.events, from, to)
          .flatMap(({ date, events }) => events.map((event) => ({ date, event })))
          .slice(0, COMING_UP_LIMIT)
      : [];

  return (
    <section className={className}>
      <h2>Coming up</h2>
      {state.status === 'loading' ? (
        <p className="muted">Loading…</p>
      ) : state.status === 'error' ? (
        <p className="muted">Couldn’t load the calendar.</p>
      ) : upcoming.length === 0 ? (
        <p className="muted">Nothing in the next two weeks.</p>
      ) : (
        <ul className={listClassName}>
          {upcoming.map(({ date, event }) => (
            <li key={event.id}>
              <Link to="/house/calendar">{event.title}</Link>
              <span className={metaClassName}>
                {date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
                {whenLabel(event)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
