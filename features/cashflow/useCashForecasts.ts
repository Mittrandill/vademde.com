import { useMemo } from 'react';
import { t, useLanguage } from '@/i18n';
import { useQuery } from '@tanstack/react-query';

import { buildCardDueItems } from '@/utils/cardDues';
import { listAccounts } from '@/features/accounts/api';
import { getAccountBalances } from '@/features/reports/api';
import {
  ACTIVE_OBLIGATION_STATUSES,
  listAllInstallmentsDue,
  listAllObligations,
  type ObligationDueItem,
  localIsoDate,
} from '@/features/obligations/api';
import { queryKeys } from '@/services/queryKeys';
import { useBaseCurrency } from '@/features/valueUnits/base';
import { projectBalance, type CashForecast, type ForecastItem } from './forecast';

/** Hesabı atanmamış kayıtları da içeren, tüm TL hesapların toplamı için sentetik tahmin kimliği. */
export const TOTAL_FORECAST_ID = 'toplam';
export const FORECAST_DAYS = 30;
/** Bildirim ve uyarı bandı için bakılan pencere. */
export const ALERT_WINDOW_DAYS = 14;

export interface AccountForecast {
  accountId: string;
  name: string;
  bankCode: string | null;
  currentBalanceMinor: number;
  forecast: CashForecast;
}

// Hesap bazlı 30 günlük tahmin. Kredi kartı (borç hesabı) ve TL dışı hesaplar dışarıda bırakılır.
export function useCashForecasts(workspaceId: string | null) {
  const enabled = !!workspaceId;
  // Nakit tahmini ana para birimindeki hesap ve kayıtlarla yapılır (TRY alanda: TRY, önceki davranış).
  const baseCurrency = useBaseCurrency();
  const language = useLanguage();

  const accountsQuery = useQuery({
    queryKey: workspaceId ? queryKeys.accounts(workspaceId) : ['accounts', 'disabled'],
    queryFn: () => listAccounts(workspaceId as string),
    enabled,
  });
  const balancesQuery = useQuery({
    queryKey: workspaceId ? [workspaceId, 'account-balances'] : ['account-balances', 'disabled'],
    queryFn: () => getAccountBalances(workspaceId as string),
    enabled,
  });
  const obligationsQuery = useQuery({
    queryKey: workspaceId ? queryKeys.dashboardActiveObligations(workspaceId) : ['obligations', 'disabled'],
    queryFn: () =>
      listAllObligations({ workspaceId: workspaceId as string, statuses: ACTIVE_OBLIGATION_STATUSES }),
    enabled,
  });
  const installmentsQuery = useQuery({
    queryKey: workspaceId ? [workspaceId, 'obligations', 'dashboard-installments'] : ['dashboard-installments', 'disabled'],
    queryFn: () =>
      listAllInstallmentsDue({ workspaceId: workspaceId as string, statuses: ACTIVE_OBLIGATION_STATUSES, openOnly: true }),
    enabled,
  });

  const forecasts = useMemo<AccountForecast[]>(() => {
    const installmentItems = installmentsQuery.data ?? [];
    const withInstallments = new Set(installmentItems.map((i) => i.id));
    const plain = (obligationsQuery.data ?? []).filter((o) => !withInstallments.has(o.id));
    const unbilledCards = buildCardDueItems(accountsQuery.data ?? [], balancesQuery.data ?? [], obligationsQuery.data ?? []);
    const all: ObligationDueItem[] = [...plain, ...installmentItems, ...unbilledCards];

    const balanceById = new Map((balancesQuery.data ?? []).map((b) => [b.accountId, b.balanceMinor]));
    const horizon = new Date();
    horizon.setDate(horizon.getDate() + FORECAST_DAYS);
    const horizonIso = localIsoDate(horizon);

    const tryAccounts = (accountsQuery.data ?? []).filter((a) => a.type !== 'credit_card' && a.currency_code === baseCurrency);
    const toItem = (o: ObligationDueItem): ForecastItem => ({
      dueDate: o.due_date as string,
      amountMinor: o.remaining_amount_minor,
      direction: o.direction as 'payable' | 'receivable',
      title: o.title,
      obligationId: o.id,
    });
    const forecastable = all.filter(
      (o) => o.currency_code === baseCurrency && o.remaining_amount_minor > 0 && !!o.due_date && (o.due_date as string) <= horizonIso
    );

    const perAccount = tryAccounts.map((account) => {
        const items: ForecastItem[] = all
          .filter(
            (o) =>
              o.account_id === account.id &&
              o.currency_code === baseCurrency &&
              o.remaining_amount_minor > 0 &&
              !!o.due_date &&
              o.due_date <= horizonIso
          )
          .map((o) => ({
            dueDate: o.due_date as string,
            amountMinor: o.remaining_amount_minor,
            direction: o.direction as 'payable' | 'receivable',
            title: o.title,
            obligationId: o.id,
          }));
        const currentBalanceMinor = balanceById.get(account.id) ?? account.opening_balance_minor;
        return {
          accountId: account.id,
          name: account.name,
          bankCode: account.bank_code,
          currentBalanceMinor,
          forecast: projectBalance(currentBalanceMinor, items, FORECAST_DAYS),
        };
      });

    // Hesabı atanmamış kayıtlar hiçbir hesabın tahminine girmez; bu yüzden onlar yüzünden eksiye
    // düşecek bir durum kaçardı. Atanmamış TL kayıt varsa, tüm TL hesapların toplam bakiyesine tüm
    // TL kayıtlar uygulanarak ayrı bir toplam tahmin eklenir.
    const hasUnassigned = forecastable.some((o) => !o.account_id);
    if (!hasUnassigned || tryAccounts.length === 0) return perAccount;
    const totalBalanceMinor = tryAccounts.reduce(
      (sum, a) => sum + (balanceById.get(a.id) ?? a.opening_balance_minor),
      0
    );
    return [
      ...perAccount,
      {
        accountId: TOTAL_FORECAST_ID,
        name: t('runtime.totalTryAccounts'),
        bankCode: null,
        currentBalanceMinor: totalBalanceMinor,
        forecast: projectBalance(totalBalanceMinor, forecastable.map(toItem), FORECAST_DAYS),
      },
    ];
  // Forecast titles depend on the current language.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsQuery.data, balancesQuery.data, obligationsQuery.data, installmentsQuery.data, language, baseCurrency]);

  const isLoading = accountsQuery.isLoading || balancesQuery.isLoading;
  return { forecasts, isLoading };
}

/** Uyarı penceresinde (14 gün) eksiye düşen hesaplar, en erken önce. */
export function atRiskAccounts(forecasts: AccountForecast[]): AccountForecast[] {
  const limit = new Date();
  limit.setDate(limit.getDate() + ALERT_WINDOW_DAYS);
  const limitIso = localIsoDate(limit);
  return forecasts
    .filter((f) => f.forecast.firstNegative && f.forecast.firstNegative.date <= limitIso)
    .sort((a, b) => (a.forecast.firstNegative!.date).localeCompare(b.forecast.firstNegative!.date));
}
