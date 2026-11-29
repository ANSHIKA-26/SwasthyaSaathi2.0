import { useId } from 'react';
import { useLanguage } from '../hooks/useLanguage.js';
import { telHref } from '../utils/format.js';

const ORS_URL = 'https://ors.gov.in';

// How to get a real appointment.
// variant "demo": a demo booking is only saved in this app, so say so plainly first.
// variant "real": a real hospital from the map cannot be booked in this app at all.
export function RealBookingHelp({ realBooking, headingLevel = 2, variant = 'demo' }) {
  const { t } = useLanguage();
  const titleId = useId();
  const Heading = `h${headingLevel}`;
  const phone = realBooking?.hospitalPhone;
  const orsUrl = realBooking?.orsUrl ?? ORS_URL;
  const real = variant === 'real';

  return (
    <section
      aria-labelledby={titleId}
      className={`space-y-3 rounded-2xl border-2 p-4 ${
        real ? 'border-brand/40 bg-brand-soft text-brand-dark' : 'border-warn-ink/40 bg-warn-soft text-warn-ink'
      }`}
    >
      <p className="text-lg font-bold">
        <span aria-hidden="true">{real ? 'ℹ️ ' : '⚠️ '}</span>
        {t(real ? 'booking.realOnly' : 'booking.notSent')}
      </p>
      <Heading id={titleId} className="text-xl font-bold">
        {t('booking.realTitle')}
      </Heading>
      <ol className="list-decimal space-y-2 ps-6 text-lg">
        {phone && (
          <li>
            <a href={telHref(phone)} className="font-semibold underline underline-offset-4">
              {t('booking.realCall', { phone })}
            </a>
          </li>
        )}
        <li>{t('booking.realCounter')}</li>
        <li>
          {t('booking.realOrs')}{' '}
          <a href={orsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
            {t('booking.realOrsLink')}
          </a>
        </li>
      </ol>
    </section>
  );
}
