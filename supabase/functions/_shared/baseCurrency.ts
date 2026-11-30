// Çalışma alanının ana (raporlama) para birimi — workspaces.default_value_unit_code.
// Bilinmiyorsa/okunamazsa 'TRY': bu özellikten önceki davranış (bkz. features/valueUnits/base.ts).
export type BaseCurrency = 'TRY' | 'USD' | 'EUR';

export function normalizeBaseCurrency(code: unknown): BaseCurrency {
  return code === 'USD' || code === 'EUR' ? code : 'TRY';
}

export async function workspaceBaseCurrency(
  db: { from: (table: string) => any },
  workspaceId: string
): Promise<BaseCurrency> {
  const { data, error } = await db.from('workspaces').select('default_value_unit_code').eq('id', workspaceId).maybeSingle();
  if (error) return 'TRY';
  return normalizeBaseCurrency(data?.default_value_unit_code);
}
