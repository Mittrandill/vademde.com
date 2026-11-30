import { formatTry, localeTag, type Locale } from './locale.ts';

// currency: çalışma alanının ana para birimi (varsayılan TRY — önceki metinlerle birebir aynı).
export function cashAlertContent(locale: Locale, account: string | null, firstNegativeDate: string, lowest: number, currency = 'TRY') {
  const when = new Intl.DateTimeFormat(localeTag(locale), { day: 'numeric', month: 'long' }).format(new Date(firstNegativeDate));
  const amount = formatTry(lowest, locale, currency);
  const unitLabel = currency === 'TRY' ? (locale === 'en' ? 'TRY' : 'TL') : currency;
  if (locale === 'en') return { title: 'Cash alert', body: account
    ? `${account} may go negative on ${when} (lowest balance ${amount}).`
    : `Including unassigned payments, your total ${unitLabel} balance may go negative on ${when} (lowest balance ${amount}).` };
  return { title: 'Nakit uyarısı', body: account
    ? `${account} ${when} tarihinde eksiye düşebilir (en düşük ${amount}).`
    : `Hesabı atanmamış ödemeler dahil, toplam ${unitLabel} bakiyen ${when} tarihinde eksiye düşebilir (en düşük ${amount}).` };
}
