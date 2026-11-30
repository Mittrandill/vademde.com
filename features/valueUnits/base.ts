import { getLocales } from 'expo-localization';

import { useWorkspaceStore } from '@/store/workspaceStore';

// Çalışma alanının ana (raporlama) para birimi: toplamlar, raporlar, cari bakiyeleri ve yeni
// kayıtların varsayılan birimi. Kaynak: workspaces.default_value_unit_code. Kayıtlar her zaman
// kendi biriminde saklanır; ana birim yalnızca toplama/gösterim içindir.
//
// Güvenlik değişmezi: ana birim bilinmiyorsa 'TRY' döner ve TRY yolu, bu özellik eklenmeden
// önceki hesaplamayla birebir aynıdır (bkz. features/valueUnits/api.ts).
export const BASE_CURRENCIES = ['TRY', 'USD', 'EUR'] as const;
export type BaseCurrency = (typeof BASE_CURRENCIES)[number];

export function isBaseCurrency(code: string | null | undefined): code is BaseCurrency {
  return !!code && (BASE_CURRENCIES as readonly string[]).includes(code);
}

export function normalizeBaseCurrency(code: string | null | undefined): BaseCurrency {
  return isBaseCurrency(code) ? code : 'TRY';
}

/** Verilen (yoksa aktif) çalışma alanının ana para birimi — React dışı kod için senkron. */
export function getBaseCurrency(workspaceId?: string | null): BaseCurrency {
  const state = useWorkspaceStore.getState();
  const id = workspaceId ?? state.activeWorkspaceId;
  return normalizeBaseCurrency(id ? state.baseCurrencyByWorkspace[id] : null);
}

/** Aktif çalışma alanının ana para birimi; değişince bileşen yeniden çizilir. */
export function useBaseCurrency(): BaseCurrency {
  return useWorkspaceStore((s) =>
    normalizeBaseCurrency(s.activeWorkspaceId ? s.baseCurrencyByWorkspace[s.activeWorkspaceId] : null)
  );
}

/**
 * Sunucudan gelen çalışma alanı satırlarını yerel kopyaya yazar. Bir değer değiştiyse true döner;
 * çağıran taraf önbellekteki (eski birimle hesaplanmış) sorguları geçersiz kılmalıdır.
 */
export function rememberWorkspaceBaseCurrencies(
  rows: { id: string; default_value_unit_code: string | null }[]
): boolean {
  const state = useWorkspaceStore.getState();
  const updates: Record<string, string> = {};
  for (const row of rows) {
    const next = normalizeBaseCurrency(row.default_value_unit_code);
    if (normalizeBaseCurrency(state.baseCurrencyByWorkspace[row.id]) !== next || !(row.id in state.baseCurrencyByWorkspace)) {
      updates[row.id] = next;
    }
  }
  if (Object.keys(updates).length === 0) return false;
  // İlk kez öğrenilen ama zaten TRY olan alanlar hesaplamayı değiştirmez; yalnızca gerçek bir
  // birim farkı varsa geçersiz kılma istenir.
  const changed = Object.entries(updates).some(([id, code]) => normalizeBaseCurrency(state.baseCurrencyByWorkspace[id]) !== code);
  state.setBaseCurrencies(updates);
  return changed;
}

/**
 * Yeni çalışma alanının önerilen ana para birimi, cihaz dili/bölgesinden: Türkçe ya da Türkiye →
 * TRY, bölgenin para birimi USD/EUR ise o, desteklenmeyen diğer bölgeler → USD.
 */
export function detectDeviceBaseCurrency(): BaseCurrency {
  const locale = getLocales()[0];
  if (!locale) return 'TRY';
  // Türkçe cihaz (yurt dışında yaşayan Türk kullanıcı dahil) her zaman TRY ile başlar.
  if (locale.languageCode === 'tr' || locale.regionCode === 'TR' || locale.currencyCode === 'TRY') return 'TRY';
  if (isBaseCurrency(locale.currencyCode)) return locale.currencyCode;
  return 'USD';
}
