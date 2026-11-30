// Nakit uyarısı bildirimi (design/vademde-redesign/PLANLAR.md §5.6). pg_cron günde bir kez (06:00 UTC =
// 09:00 TR) çağırır; verify_jwt=true, send-reminders ile aynı yetkilendirme desenidir. Mevcut
// send-reminders fonksiyonuna dokunmamak için ayrı bir fonksiyondur.
// Mantık features/cashflow/forecast.ts + useCashForecasts.ts ile aynıdır: TL hesapların güncel bakiyesi
// − o hesaba bağlı (obligations.account_id) ödemeler + tahsilatlar; 14 gün içinde sıfırın altına inen
// hesap için push. Hesabı atanmamış TL kayıt varsa ayrıca "tüm TL hesaplar" toplamı da izlenir (hiçbir
// hesabın tahminine girmeyen vadeler yüzünden eksiye düşme kaçmasın). Vadesi geçmiş alacak tahsil
// edilmiş sayılmaz; vadesi geçmiş borç bugün çıkar. Tüm sorgular sayfalıdır (Supabase 1.000 satır sınırı).
// Aynı hesap (toplam için sabit kimlik) için en fazla 7 günde bir bildirim (cash_alert_log).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { resolveLocale } from '../_shared/locale.ts';
import { cashAlertContent } from '../_shared/cashAlertContent.ts';
import { workspaceBaseCurrency } from '../_shared/baseCurrency.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHANNEL_ID = 'obligation-reminders';
const WINDOW_DAYS = 14;
const MIN_DAYS_BETWEEN_ALERTS = 7;
// Toplam uyarının cash_alert_log.account_id değeri (sütun uuid, hesaba FK yok).
const TOTAL_ALERT_ID = '00000000-0000-0000-0000-000000000000';
const ACTIVE_STATUSES = ['taslak', 'inceleme_gerekli', 'bekliyor', 'kismen_odendi', 'gecikti', 'kismen_tahsil_edildi'];


const USER_CHUNK_SIZE = 100;
const MAX_ATTEMPTS = 3;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

// Günde tek çalıştığı için geçici ağ hatası o günün uyarılarını kaybettirmesin.
async function withRetry<T>(label: string, run: () => PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T | null> {
  for (let attempt = 1; ; attempt += 1) {
    const { data, error } = await run();
    if (!error) return data;
    console.error(`[send-cash-alerts] ${label} okunamadı (deneme ${attempt}/${MAX_ATTEMPTS})`, error.message);
    if (attempt >= MAX_ATTEMPTS) throw error;
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Db = ReturnType<typeof createClient<any>>;

// Supabase tek istekte en fazla 1.000 satır döndürür; sayfa sayfa okunur (kararlı sıralama için id).
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let page = 0; page < 100; page += 1) {
    const { data, error } = await build(page * 1000, page * 1000 + 999);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < 1000) break;
  }
  return all;
}

type DueItem = { accountId: string | null; direction: string; dueDate: string; amountMinor: number };

// Pencere içindeki vade kalemleri: taksitli kayıtlar taksit vadelerinden, diğerleri kaydın kendi vadesinden.
async function loadDueItems(db: Db, workspaceId: string, todayIso: string, limitIso: string, base = 'TRY'): Promise<DueItem[]> {
  const obligations = await fetchAll<{
    id: string;
    direction: string;
    account_id: string | null;
    due_date: string | null;
    remaining_amount_minor: number;
  }>((from, to) =>
    db
      .from('obligations')
      .select('id, direction, account_id, due_date, remaining_amount_minor')
      .eq('workspace_id', workspaceId)
      .in('status', ACTIVE_STATUSES)
      .eq('currency_code', base)
      .order('id')
      .range(from, to)
  );
  if (obligations.length === 0) return [];

  const installmentsByObligation = new Map<string, { due_date: string; remaining_amount_minor: number }[]>();
  for (let i = 0; i < obligations.length; i += 100) {
    const chunk = obligations.slice(i, i + 100).map((o) => o.id);
    const installments = await fetchAll<{ obligation_id: string; due_date: string; remaining_amount_minor: number }>(
      (from, to) =>
        db
          .from('installments')
          .select('obligation_id, due_date, remaining_amount_minor')
          .in('obligation_id', chunk)
          .neq('status', 'iptal_edildi')
          .order('id')
          .range(from, to)
    );
    for (const row of installments) {
      installmentsByObligation.set(row.obligation_id, [...(installmentsByObligation.get(row.obligation_id) ?? []), row]);
    }
  }

  const items: DueItem[] = [];
  for (const o of obligations) {
    // Taksit planı varsa vadeler taksitlerden gelir (kaydın kendi vadesi ilk taksit tarihidir).
    const rows = installmentsByObligation.get(o.id) ?? (o.due_date ? [{ due_date: o.due_date, remaining_amount_minor: o.remaining_amount_minor }] : []);
    for (const row of rows) {
      if (row.remaining_amount_minor <= 0 || row.due_date > limitIso) continue;
      const overdue = row.due_date < todayIso;
      // Vadesi geçmiş alacağın tahsil edileceği belli değildir: tahmine girmez. Vadesi geçmiş borç bugün çıkar.
      if (overdue && o.direction === 'receivable') continue;
      items.push({
        accountId: o.account_id,
        direction: o.direction,
        dueDate: overdue ? todayIso : row.due_date,
        amountMinor: row.remaining_amount_minor,
      });
    }
  }
  return items;
}

// Başlangıç bakiyesinden gün gün ilerler; ilk eksi gün ve pencere içindeki en düşük bakiye.
function project(startBalance: number, items: DueItem[]): { firstNegativeDate: string | null; lowest: number } {
  const events = new Map<string, number>();
  for (const item of items) {
    events.set(item.dueDate, (events.get(item.dueDate) ?? 0) + (item.direction === 'payable' ? -item.amountMinor : item.amountMinor));
  }
  let balance = startBalance;
  let lowest = balance;
  let firstNegativeDate: string | null = null;
  for (let i = 0; i <= WINDOW_DAYS; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = isoDay(d);
    balance += events.get(key) ?? 0;
    if (balance < lowest) lowest = balance;
    if (balance < 0 && !firstNegativeDate) firstNegativeDate = key;
  }
  return { firstNegativeDate, lowest };
}

// Beklenmeyen hata yanıtsız 500 yerine nedeniyle loglanır (bkz. functions/collect-error-logs).
Deno.serve(async (_req: Request) => {
  try {
    return await runCashAlerts();
  } catch (error) {
    const detail = error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error);
    console.error('[send-cash-alerts] başarısız', detail);
    return Response.json({ success: false, error: 'cash_alerts_failed' }, { status: 500 });
  }
});

async function runCashAlerts(): Promise<Response> {
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const todayIso = isoDay(new Date());
  const limit = new Date();
  limit.setDate(limit.getDate() + WINDOW_DAYS);
  const limitIso = isoDay(limit);

  // Yalnızca push token'ı olan çalışma alanları işlenir.
  const tokenRows = await withRetry('push_tokens', () => db.from('push_tokens').select('user_id, token'));
  const tokensByUser = new Map<string, string[]>();
  for (const t of tokenRows ?? []) tokensByUser.set(t.user_id, [...(tokensByUser.get(t.user_id) ?? []), t.token]);
  if (tokensByUser.size === 0) return Response.json({ success: true, alerts: 0 });
  // Kimlik listeleri URL'ye yazıldığı için parçalanır. Dil okunamazsa uyarı varsayılan dilde gider.
  const userChunks = chunk([...tokensByUser.keys()], USER_CHUNK_SIZE);
  const localeByUser = new Map<string, ReturnType<typeof resolveLocale>>();
  for (const ids of userChunks) {
    try {
      const profiles = await withRetry('profiles', () => db.from('profiles').select('id, locale').in('id', ids));
      for (const p of profiles ?? []) localeByUser.set(p.id, resolveLocale(p.locale));
    } catch {
      console.error('[send-cash-alerts] profil dilleri okunamadı, varsayılan dil kullanılacak');
    }
  }

  const members: { workspace_id: string; user_id: string }[] = [];
  for (const ids of userChunks) {
    members.push(...((await withRetry('workspace_members', () =>
      db.from('workspace_members').select('workspace_id, user_id').in('user_id', ids)
    )) ?? []));
  }
  const usersByWorkspace = new Map<string, string[]>();
  for (const m of members) usersByWorkspace.set(m.workspace_id, [...(usersByWorkspace.get(m.workspace_id) ?? []), m.user_id]);

  const messages: { to: string; title: string; body: string; data: Record<string, unknown>; sound: 'default'; channelId: string }[] = [];
  const logRows: { workspace_id: string; account_id: string }[] = [];

  for (const [workspaceId, userIds] of usersByWorkspace) {
    // Tahmin ana birimdeki hesap ve kayıtlarla yapılır (TRY alanda: TL, önceki davranış).
    const base = await workspaceBaseCurrency(db, workspaceId);
    const { data: accounts } = await db
      .from('accounts')
      .select('id, name, type, currency_code, opening_balance_minor')
      .eq('workspace_id', workspaceId)
      .eq('is_archived', false)
      .eq('currency_code', base)
      .neq('type', 'credit_card');
    if (!accounts?.length) continue;

    const transactions = await fetchAll<{
      account_id: string;
      transfer_to_account_id: string | null;
      direction: string;
      amount_minor: number;
    }>((from, to) =>
      db
        .from('transactions')
        .select('account_id, transfer_to_account_id, direction, amount_minor')
        .eq('workspace_id', workspaceId)
        .order('id')
        .range(from, to)
    );
    const deltas = new Map<string, number>();
    const add = (id: string, v: number) => deltas.set(id, (deltas.get(id) ?? 0) + v);
    for (const tx of transactions) {
      if (tx.direction === 'income') add(tx.account_id, tx.amount_minor);
      else if (tx.direction === 'expense') add(tx.account_id, -tx.amount_minor);
      else if (tx.direction === 'transfer') {
        add(tx.account_id, -tx.amount_minor);
        if (tx.transfer_to_account_id) add(tx.transfer_to_account_id, tx.amount_minor);
      }
    }

    const items = await loadDueItems(db, workspaceId, todayIso, limitIso, base);
    if (items.length === 0) continue;

    const { data: recent } = await db
      .from('cash_alert_log')
      .select('account_id')
      .eq('workspace_id', workspaceId)
      .gte('sent_at', new Date(Date.now() - MIN_DAYS_BETWEEN_ALERTS * 86_400_000).toISOString());
    const recentlyAlerted = new Set((recent ?? []).map((r: { account_id: string }) => r.account_id));

    const notify = (accountName: string | null, firstNegativeDate: string, lowest: number, accountKey: string, logId: string) => {
      for (const userId of userIds) {
        const { title, body } = cashAlertContent(localeByUser.get(userId) ?? 'tr', accountName, firstNegativeDate, lowest, base);
        for (const token of tokensByUser.get(userId) ?? []) {
          messages.push({
            to: token,
            title,
            body,
            data: { accountId: accountKey, type: 'cash_alert' },
            sound: 'default',
            channelId: CHANNEL_ID,
          });
        }
      }
      logRows.push({ workspace_id: workspaceId, account_id: logId });
    };

    let accountAlerts = 0;
    for (const account of accounts) {
      if (recentlyAlerted.has(account.id)) continue;
      const accountItems = items.filter((x) => x.accountId === account.id);
      if (accountItems.length === 0) continue;
      const start = account.opening_balance_minor + (deltas.get(account.id) ?? 0);
      const { firstNegativeDate, lowest } = project(start, accountItems);
      if (!firstNegativeDate) continue;
      notify(
        account.name, firstNegativeDate, lowest,
        account.id,
        account.id
      );
      accountAlerts += 1;
    }

    // Hesabı atanmamış TL kayıt varsa hiçbir hesabın tahminine girmemiştir: tüm TL hesapların toplam
    // bakiyesine tüm kayıtlar uygulanır. Hesap bazlı uyarı zaten gittiyse aynı sorun için ikinci
    // bildirim gönderilmez.
    const accountAlertedRecently = accounts.some((a: { id: string }) => recentlyAlerted.has(a.id));
    if (accountAlerts === 0 && !accountAlertedRecently && !recentlyAlerted.has(TOTAL_ALERT_ID) && items.some((x) => !x.accountId)) {
      const startTotal = accounts.reduce(
        (sum: number, a: { id: string; opening_balance_minor: number }) => sum + a.opening_balance_minor + (deltas.get(a.id) ?? 0),
        0
      );
      const { firstNegativeDate, lowest } = project(startTotal, items);
      if (firstNegativeDate) {
        notify(
          null, firstNegativeDate, lowest,
          'toplam',
          TOTAL_ALERT_ID
        );
      }
    }
  }

  const staleTokens = new Set<string>();
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(batch),
      });
      const result = await response.json().catch(() => null);
      ((result?.data ?? []) as { status: string; details?: { error?: string } }[]).forEach((ticket, index) => {
        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') staleTokens.add(batch[index].to);
      });
    } catch (error) {
      console.error('[send-cash-alerts] Expo push isteği başarısız', error);
    }
  }
  if (staleTokens.size > 0) await db.from('push_tokens').delete().in('token', [...staleTokens]);
  if (logRows.length > 0) await db.from('cash_alert_log').insert(logRows);

  return Response.json({ success: true, alerts: logRows.length, pushMessages: messages.length });
}
