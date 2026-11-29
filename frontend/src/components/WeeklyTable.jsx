import { useState } from 'react';
import { useLanguage } from '../hooks/useLanguage.js';
import { formatTime, weekdayName } from '../utils/format.js';

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

// The OPD hours for each day of the week; today is highlighted.
export function WeeklyTable({ opd }) {
  const { t, uiLanguage } = useLanguage();
  // The server says which weekday it is when the OPD runs today; otherwise use the phone's day (read once).
  const [phoneWeekday] = useState(() => new Date().getDay());
  const byDay = new Map((opd?.weekly ?? []).map((day) => [day.weekday, day]));
  const todayWeekday = opd?.today?.weekday ?? phoneWeekday;
  const range = (from, to) => t('opd.range', { from: formatTime(from, uiLanguage), to: formatTime(to, uiLanguage) });

  return (
    <table className="w-full border-collapse text-left text-lg">
      <caption className="sr-only">{t('opd.weekly')}</caption>
      <thead>
        <tr className="border-b-2 border-line">
          <th scope="col" className="py-2 pr-2">
            {t('opd.day')}
          </th>
          <th scope="col" className="py-2 pr-2">
            {t('opd.hours')}
          </th>
          <th scope="col" className="py-2">
            {t('opd.registration')}
          </th>
        </tr>
      </thead>
      <tbody>
        {WEEK.map((weekday) => {
          const day = byDay.get(weekday);
          const isToday = weekday === todayWeekday;
          return (
            <tr key={weekday} className={`border-b border-line ${isToday ? 'bg-brand-soft font-semibold' : ''}`}>
              <th scope="row" className="py-2 pr-2 font-semibold">
                {weekdayName(weekday, uiLanguage)}
                {isToday && <span className="ml-2 text-sm text-brand-dark">({t('opd.today')})</span>}
              </th>
              {day ? (
                <>
                  <td className="py-2 pr-2">{range(day.opensAt, day.closesAt)}</td>
                  <td className="py-2">
                    {day.registrationFrom && day.registrationUntil ? range(day.registrationFrom, day.registrationUntil) : '—'}
                  </td>
                </>
              ) : (
                <td className="py-2 text-muted" colSpan={2}>
                  {t('opd.closed')}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
