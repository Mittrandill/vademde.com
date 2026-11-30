import { t } from '@/i18n';
import { supabase } from '@/services/supabase';
import type { Tables, TablesInsert } from '@/db/database.types';
import { syncCurrentProfileLocale } from '@/services/profileLocale';
import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/services/queryKeys';
import { useWorkspaceStore } from '@/store/workspaceStore';
import {
  detectDeviceBaseCurrency,
  normalizeBaseCurrency,
  rememberWorkspaceBaseCurrencies,
  type BaseCurrency,
} from '@/features/valueUnits/base';

export type Workspace = Tables<'workspaces'>;

export async function listMyWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from('workspaces')
    .select('*')
    .is('archived_at', null)
    .order('created_at', { ascending: true });

  if (error) throw error;
  // Ana para birimi yerel kopyası güncellenir. Bir alanın birimi değiştiyse (başka cihazdan ya
  // da paylaşılan alanın sahibi değiştirdiyse) eski birimle hesaplanmış toplamlar yeniden çekilir.
  if (rememberWorkspaceBaseCurrencies(data)) invalidateBaseCurrencyDependents();
  return data;
}

// Toplamlar sorgu sonuçlarının içinde hesaplandığı için birim değişince çalışma alanı listesi
// dışındaki tüm sorgular geçersiz kılınır. Döngüye girmemek için 'workspaces' anahtarı hariç.
function invalidateBaseCurrencyDependents(): void {
  // services/queryClient'i burada geç yüklüyoruz: modül, test ortamında native bağımlılık taşıyor.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { queryClient } = require('@/services/queryClient') as typeof import('@/services/queryClient');
  setTimeout(() => {
    queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.workspaces()[0] });
  }, 0);
}

/** Ana para birimini değiştirir (yalnızca sahip; RLS workspaces_update_owner). */
export async function updateWorkspaceBaseCurrency(id: string, baseCurrency: BaseCurrency): Promise<Workspace> {
  const { data, error } = await supabase
    .from('workspaces')
    .update({ default_value_unit_code: baseCurrency })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  if (rememberWorkspaceBaseCurrencies([data])) invalidateBaseCurrencyDependents();
  return data;
}

export async function createWorkspace(
  input: Pick<TablesInsert<'workspaces'>, 'name' | 'type'> & { baseCurrency?: BaseCurrency }
) {
  await syncCurrentProfileLocale();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error(t('runtime.noSession'));

  const { data, error } = await supabase
    .from('workspaces')
    .insert({
      name: input.name,
      type: input.type,
      owner_id: userData.user.id,
      default_value_unit_code: input.baseCurrency ?? detectDeviceBaseCurrency(),
    })
    .select('*')
    .single();

  if (error) throw error;
  rememberWorkspaceBaseCurrencies([data]);
  return data;
}

// Onboarding'in atomik kurulumu: 'both' modunda iki çalışma alanı, tekil modda çalışma
// alanı + isteğe bağlı açılış bakiyeli "Kasa" hesabı tek transaction'da (bkz.
// setup_initial_workspaces RPC). Birincil çalışma alanının id'sini döner.
export async function setupInitialWorkspaces(input: {
  mode: 'personal' | 'business' | 'both';
  name?: string | null;
  openingBalanceMinor?: number | null;
  baseCurrency?: BaseCurrency;
}): Promise<string> {
  await syncCurrentProfileLocale();
  const baseCurrency = normalizeBaseCurrency(input.baseCurrency ?? detectDeviceBaseCurrency());
  const { data, error } = await supabase.rpc('setup_initial_workspaces', {
    p_mode: input.mode,
    p_name: input.name ?? undefined,
    p_opening_balance_minor: input.openingBalanceMinor ?? undefined,
    // TRY'de parametre hiç gönderilmez: sunucudaki varsayılanla aynı sonuç, eski imzayla da uyumlu.
    ...(baseCurrency === 'TRY' ? {} : { p_base_currency: baseCurrency }),
  });
  if (error) throw error;
  if (!data) throw new Error(t('runtime.workspaceCreateFailed'));
  // İlk açılışta toplamlar liste gelmeden hesaplanabilir; yeni birincil alanın birimi hemen yazılır.
  // ('both' modunda ikinci alan liste çekilince öğrenilir.)
  rememberWorkspaceBaseCurrencies([{ id: data as string, default_value_unit_code: baseCurrency }]);
  return data as string;
}

// RLS (workspaces_update_owner) yalnızca sahibine izin verir — burada ekstra bir sahiplik
// kontrolü yapılmaz, çağıran ekran (app/profile) düğmeyi zaten yalnızca sahibe gösterir.
export async function updateWorkspaceName(id: string, name: string): Promise<Workspace> {
  const { data, error } = await supabase.from('workspaces').update({ name }).eq('id', id).select('*').single();
  if (error) throw error;
  return data;
}

// docs/00-vizyon-ve-strateji.md §2.4 — workspace_id tüm finansal tablolarda ON DELETE
// CASCADE'dir: bu çağrı çalışma alanındaki tüm hesap/işlem/borç-alacak/belge kaydını
// kalıcı olarak siler. Çağıran ekran, hesap silmeyle aynı çift onaylı akışı kullanır.
export async function deleteWorkspace(id: string): Promise<void> {
  const { error } = await supabase.from('workspaces').delete().eq('id', id);
  if (error) throw error;
}

// Silme sonrası istemci temizliği. Silinen çalışma alanı önbellekteki listeden hemen
// çıkarılır, sonra aktif seçim sıfırlanır. Yalnızca invalidate etmek yetmiyordu: yeniden
// çekme sürerken eski liste "success" olarak kalıyor, Ana Sayfa'daki otomatik seçim silinen
// ID'yi tekrar aktif yapıyordu. Sonuç: get_workspace_entitlements "Workspace access denied"
// ve obligations insert'te RLS hatası (2026-11-11 üretim olayı).
export function forgetDeletedWorkspace(queryClient: QueryClient, id: string): void {
  queryClient.setQueryData<Workspace[]>(queryKeys.workspaces(), (old) => old?.filter((w) => w.id !== id));
  const { activeWorkspaceId, setActiveWorkspaceId } = useWorkspaceStore.getState();
  if (activeWorkspaceId === id) setActiveWorkspaceId(null);
  queryClient.invalidateQueries({ queryKey: queryKeys.workspaces() });
}
