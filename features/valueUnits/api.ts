import { t } from '@/i18n';
import { supabase } from '@/services/supabase';
import type { Tables } from '@/db/database.types';
import { getValueUnit } from '@/features/valueUnits/units';
import { getBaseCurrency } from '@/features/valueUnits/base';

export type ValueUnitRate = Tables<'value_unit_rates'>;

// docs/05-veri-modeli.md §9.4.2 — value_unit_rates workspace'e özel değildir, tüm
// authenticated kullanıcılar SELECT edebilir; istemci hiçbir zaman dış kur API'sine
// veya sync-market-rates Edge Function'ına doğrudan erişmez, yalnızca bu önbelleği okur.
// Kurlar günde bir güncellenir ama her özet/rapor fonksiyonu ayrıca istiyordu; sonuç 30 dakika
// bellekte tutulur, eşzamanlı istekler tek isteğe indirilir.
const RATES_TTL_MS = 30 * 60_000;
let ratesCache: { at: number; promise: Promise<ValueUnitRate[]> } | null = null;

export function listValueUnitRates(): Promise<ValueUnitRate[]> {
  if (ratesCache && Date.now() - ratesCache.at < RATES_TTL_MS) return ratesCache.promise;
  const promise = (async () => {
    const { data, error } = await supabase.from('value_unit_rates').select('*');
    if (error) throw error;
    return data;
  })();
  const entry = { at: Date.now(), promise };
  ratesCache = entry;
  promise.catch(() => {
    if (ratesCache === entry) ratesCache = null;
  });
  return promise;
}

// Kur/fiyat çok eskiyse (Edge Function günde 1 kez çalışıyor, bkz. supabase/functions/
// sync-market-rates) referans TL karşılığı yerine "güncellenemedi" şeffaflığı gösterilir.
// 36 saat: günlük senkronizasyonun bir günü kaçırması durumuna tolerans tanır, iki günü kaçırırsa göstermez.
export const STALE_AFTER_MS = 36 * 60 * 60 * 1000;

export interface ReferenceValue {
  amountMinor: number;
  cachedAt: string;
  isStale: boolean;
}

export function isRateStale(cachedAt: string): boolean {
  const cachedAtMs = new Date(cachedAt).getTime();
  return !Number.isFinite(cachedAtMs) || Date.now() - cachedAtMs > STALE_AFTER_MS;
}

// docs/01-finansal-kayit-modeli.md §3.5 — kıymetli maden/döviz kaydının TL karşılığı
// kalıcı olarak saklanmaz, her görüntülemede canlı fiyattan hesaplanır. Kur satırı yoksa
// null döner; kaydın kendi tutarı bundan etkilenmez, çağıran taraf yalnızca "≈ TL" satırını
// göstermez.
// Ana para birimi TRY değilse (bkz. features/valueUnits/base.ts) önce TL karşılığı bulunur, sonra
// ana birimin güncel TL kuruna bölünür. TRY ana birimde bu dal hiç çalışmaz; hesaplama aynen kalır.
export function convertToReferenceMinor(
  amountMinor: number,
  unitCode: string,
  rates: ValueUnitRate[],
  baseCode: string = getBaseCurrency()
): ReferenceValue | null {
  if (baseCode !== 'TRY') return convertToBaseMinor(amountMinor, unitCode, rates, baseCode);
  return convertToTryMinor(amountMinor, unitCode, rates);
}

function convertToBaseMinor(
  amountMinor: number,
  unitCode: string,
  rates: ValueUnitRate[],
  baseCode: string
): ReferenceValue | null {
  if (unitCode === baseCode) return { amountMinor, cachedAt: new Date().toISOString(), isStale: false };
  const tryValue = convertToTryMinor(amountMinor, unitCode, rates);
  if (!tryValue) return null;
  return tryMinorToBase(tryValue.amountMinor, rates, baseCode, unitCode === 'TRY' ? null : tryValue.cachedAt);
}

// TL kuruş tutarını ana birimin en küçük birimine çevirir (ana birimler fiat, hassasiyet 2).
function tryMinorToBase(
  tryMinor: number,
  rates: ValueUnitRate[],
  baseCode: string,
  sourceCachedAt: string | null
): ReferenceValue | null {
  const baseRate = rates.find((r) => r.unit_code === baseCode);
  if (!baseRate || baseRate.try_equivalent_minor <= 0) return null;
  const amountMinor = Math.round((tryMinor * 10 ** getValueUnit(baseCode).precision) / baseRate.try_equivalent_minor);
  const cachedAt =
    sourceCachedAt && new Date(sourceCachedAt).getTime() < new Date(baseRate.cached_at).getTime()
      ? sourceCachedAt
      : baseRate.cached_at;
  return { amountMinor, cachedAt, isStale: isRateStale(baseRate.cached_at) || (!!sourceCachedAt && isRateStale(sourceCachedAt)) };
}

function convertToTryMinor(
  amountMinor: number,
  unitCode: string,
  rates: ValueUnitRate[]
): ReferenceValue | null {
  if (unitCode === 'TRY') return { amountMinor, cachedAt: new Date().toISOString(), isStale: false };

  const rate = rates.find((r) => r.unit_code === unitCode);
  if (!rate) return null;

  // try_equivalent_minor: 1 tam birimin (1 TRY, 1 USD, 1 gram altın, 1 adet çeyrek altın)
  // TL karşılığı, kuruş cinsinden. Kaydın kendi amountMinor'ını önce kendi biriminin
  // hassasiyetine göre tam birime çevirip (features/valueUnits/units.ts'teki precision —
  // fiat/gram_altin: /100, sikkeler: /1), sonra kurla çarpıyoruz.
  const amountInUnits = amountMinor / 10 ** getValueUnit(unitCode).precision;
  const referenceMinor = Math.round(amountInUnits * rate.try_equivalent_minor);

  return { amountMinor: referenceMinor, cachedAt: rate.cached_at, isStale: isRateStale(rate.cached_at) };
}

// docs/01-finansal-kayit-modeli.md §3.5 — birden çok kayıt (ör. bir kısmı TRY, bir kısmı
// gram_altin) tek bir toplamda gösterilecekse önce her biri kendi biriminden TL karşılığına
// çevrilip öyle toplanmalı; aksi halde "5 gram" ham sayı olarak "5 TL" gibi toplama girer.
// Missing rates make the result incomplete: fail explicitly instead of silently
// dropping a debt from the total.
export function sumToReferenceMinor(
  rows: { amountMinor: number; unitCode: string }[],
  rates: ValueUnitRate[],
  baseCode: string = getBaseCurrency()
): number {
  return rows.reduce(
    (sum, row) => {
      if (row.amountMinor === 0) return sum;
      const converted = convertToReferenceMinor(row.amountMinor, row.unitCode, rates, baseCode);
      if (!converted) throw new Error(t('runtime.missingRate', { unit: row.unitCode }));
      return sum + converted.amountMinor;
    },
    0
  );
}

// Hareketin TL karşılığı: işlem anında saklanan kur (transactions.fx_rate_try_minor) varsa onunla,
// yoksa (eski kayıt) güncel kurla çevrilir. Böylece geçmiş döviz/altın hareketlerinin rapor tutarı
// kur değiştikçe kaymaz.
export function transactionToReferenceMinor(
  row: { amountMinor: number; unitCode: string; fxRateTryMinor?: number | null },
  rates: ValueUnitRate[],
  baseCode: string = getBaseCurrency()
): number {
  if (baseCode !== 'TRY') {
    // Ana birim cinsinden hareket olduğu gibi; diğerleri saklı TL kuru (varsa) üzerinden TL'ye,
    // oradan ana birimin güncel kuruyla ana birime.
    if (row.unitCode === baseCode) return row.amountMinor;
    if (row.unitCode !== 'TRY' && row.fxRateTryMinor) {
      const tryMinor = Math.round((row.amountMinor / 10 ** getValueUnit(row.unitCode).precision) * row.fxRateTryMinor);
      const converted = tryMinorToBase(tryMinor, rates, baseCode, null);
      if (!converted) throw new Error(t('runtime.missingRate', { unit: baseCode }));
      return converted.amountMinor;
    }
    return sumToReferenceMinor([{ amountMinor: row.amountMinor, unitCode: row.unitCode }], rates, baseCode);
  }
  if (row.unitCode !== 'TRY' && row.fxRateTryMinor) {
    return Math.round((row.amountMinor / 10 ** getValueUnit(row.unitCode).precision) * row.fxRateTryMinor);
  }
  return sumToReferenceMinor([{ amountMinor: row.amountMinor, unitCode: row.unitCode }], rates, 'TRY');
}
