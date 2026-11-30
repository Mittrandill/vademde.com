import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { useTheme } from '@/theme';
import { useReflowKey } from '@/services/reflow';
import { EmptyState, Group, GroupedRow, ScrollableTabs, Skeleton, Stack, Text } from '@/components/primitives';
import { ScreenHeader } from '@/components/navigation/ScreenHeader';
import { HeroAmount } from '@/components/finance/HeroAmount';
import { ServiceLogo } from '@/components/finance/ServiceLogo';
import { SERVICE_NAME } from '@/features/services/services';
import { ACTIVE_OBLIGATION_STATUSES, listInstallmentsDue, type ObligationDueItem } from '@/features/obligations/api';
import { convertToReferenceMinor, listValueUnitRates } from '@/features/valueUnits/api';
import { useBaseCurrency } from '@/features/valueUnits/base';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { queryKeys } from '@/services/queryKeys';
import { formatMinorAmount, formatValueUnitAmount } from '@/utils/money';
import { fractionPattern, localeDateFormatter } from '@/i18n/format';
import { t } from '@/i18n';

type SortKey = 'upcoming' | 'price' | 'category' | 'account';

const SORTS: { key: SortKey; readonly label: string }[] = [
  { key: 'upcoming', get label() { return t('subscriptionsList.sortUpcoming'); } },
  { key: 'price', get label() { return t('subscriptionsList.sortPrice'); } },
  { key: 'category', get label() { return t('subscriptionsList.sortCategory'); } },
  { key: 'account', get label() { return t('subscriptionsList.sortAccount'); } },
];

const DAY_MS = 86_400_000;
const dayMonth = localeDateFormatter({ day: 'numeric', month: 'short' });

interface SubscriptionRow {
  item: ObligationDueItem;
  dueDate: Date;
  daysLeft: number;
  /** Aylık maliyetin TL karşılığı (yıllıkta 12'ye bölünür); kuru olmayan birimde null. */
  referenceMinor: number | null;
  yearly: boolean;
  /** Deneme bitişine kalan gün; deneme yoksa veya bittiyse null. */
  trialDaysLeft: number | null;
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Aboneliklerim: obligations.document_type = 'abonelik' kayıtlarının sıradaki (ödenmemiş en
// yakın) taksiti. billing_period boşsa abonelik aylık plandır ve taksit tutarı aylık maliyettir;
// 'yearly' ise tutar yıllıktır ve aylık toplama 12'ye bölünerek girer. TRY dışı kayıtlar güncel kurla TL'ye çevrilir
// (kalıcı saklanmaz, bkz. docs/01 §3.5).
export default function SubscriptionsScreen() {
  const theme = useTheme();
  const reflowKey = useReflowKey();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [sort, setSort] = useState<SortKey>('upcoming');

  const installmentsQuery = useQuery({
    queryKey: activeWorkspaceId
      ? [activeWorkspaceId, 'obligations', 'subscriptions-installments']
      : ['subscriptions-installments', 'disabled'],
    queryFn: () =>
      listInstallmentsDue({
        workspaceId: activeWorkspaceId as string,
        direction: 'payable',
        statuses: ACTIVE_OBLIGATION_STATUSES,
        pageSize: 500,
      }),
    enabled: !!activeWorkspaceId,
  });

  const ratesQuery = useQuery({ queryKey: queryKeys.valueUnitRates(), queryFn: listValueUnitRates });
  const rates = useMemo(() => ratesQuery.data ?? [], [ratesQuery.data]);
  const baseCurrency = useBaseCurrency();

  const rows = useMemo<SubscriptionRow[]>(() => {
    const today = startOfDay(new Date());
    const next = new Map<string, ObligationDueItem>();
    for (const o of installmentsQuery.data ?? []) {
      if (o.document_type !== 'abonelik' || o.remaining_amount_minor <= 0 || !o.due_date) continue;
      const current = next.get(o.id);
      if (!current || new Date(o.due_date) < new Date(current.due_date as string)) next.set(o.id, o);
    }
    return [...next.values()].map((item) => {
      const dueDate = startOfDay(new Date(item.due_date as string));
      const yearly = item.billing_period === 'yearly';
      const trialDays = item.trial_ends_on
        ? Math.round((startOfDay(new Date(item.trial_ends_on)).getTime() - today.getTime()) / DAY_MS)
        : null;
      const fullReference = convertToReferenceMinor(item.total_amount_minor, item.currency_code, rates, baseCurrency)?.amountMinor ?? null;
      return {
        yearly,
        trialDaysLeft: trialDays !== null && trialDays >= 0 ? trialDays : null,
        item,
        dueDate,
        daysLeft: Math.round((dueDate.getTime() - today.getTime()) / DAY_MS),
        referenceMinor: fullReference === null ? null : yearly ? Math.round(fullReference / 12) : fullReference,
      };
    });
  }, [installmentsQuery.data, rates, baseCurrency]);

  const monthlyTotalMinor = rows.reduce((sum, r) => sum + (r.referenceMinor ?? 0), 0);
  const hasForeign = rows.some((r) => r.item.currency_code !== baseCurrency);

  const groups = useMemo(() => {
    const sorted = [...rows];
    if (sort === 'price') {
      sorted.sort((a, b) => (b.referenceMinor ?? 0) - (a.referenceMinor ?? 0));
      return [{ title: t('subscriptionsList.all'), rows: sorted }];
    }
    sorted.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
    if (sort === 'category' || sort === 'account') {
      const byLabel = new Map<string, SubscriptionRow[]>();
      for (const r of sorted) {
        const label =
          (sort === 'category' ? r.item.category?.name : r.item.account?.name) ??
          (sort === 'category' ? t('subscriptionsList.uncategorized') : t('subscriptionsList.noAccount'));
        byLabel.set(label, [...(byLabel.get(label) ?? []), r]);
      }
      return [...byLabel.entries()].map(([title, list]) => ({ title, rows: list }));
    }
    const now = new Date();
    const buckets: { title: string; rows: SubscriptionRow[] }[] = [
      { title: t('subscriptionsList.trialEnding'), rows: [] },
      { title: t('subscriptionsList.thisWeek'), rows: [] },
      { title: t('subscriptionsList.thisMonth'), rows: [] },
      { title: t('subscriptionsList.later'), rows: [] },
      { title: t('subscriptionsList.yearly'), rows: [] },
    ];
    for (const r of sorted) {
      const idx =
        r.trialDaysLeft !== null && r.trialDaysLeft <= 14
          ? 0
          : r.yearly
            ? 4
            : r.daysLeft <= 7
              ? 1
              : r.dueDate.getMonth() === now.getMonth() && r.dueDate.getFullYear() === now.getFullYear()
                ? 2
                : 3;
      buckets[idx].rows.push(r);
    }
    return buckets.filter((b) => b.rows.length > 0);
  }, [rows, sort]);

  return (
    <SafeAreaView key={reflowKey} style={{ flex: 1, backgroundColor: theme.colors.backgroundPrimary }}>
      <ScrollView
        contentContainerStyle={{ padding: theme.screenEdge.standard, gap: theme.spacing.lg, paddingBottom: theme.spacing.massive }}
      >
        <ScreenHeader
          title={t('subscriptionsList.title')}
          right={{
            icon: 'add',
            accessibilityLabel: t('subscriptionsList.newSubscription'),
            variant: 'accent',
            onPress: () => router.push('/obligations/new?type=abonelik'),
          }}
        />

        {installmentsQuery.isLoading ? (
          <Stack gap="md">
            <Skeleton height={80} borderRadius={theme.radius.widget} />
            <Skeleton height={64} borderRadius={theme.radius.widget} />
            <Skeleton height={64} borderRadius={theme.radius.widget} />
          </Stack>
        ) : rows.length === 0 ? (
          <EmptyState
            icon="repeat-outline"
            title={t('subscriptionsList.emptyTitle')}
            message={t('subscriptionsList.emptyBody')}
          />
        ) : (
          <>
            <View
              style={{
                gap: theme.spacing.xs,
                padding: theme.spacing.lg,
                borderRadius: theme.radius.widget,
                backgroundColor: theme.colors.surfacePrimary,
              }}
            >
              <Text variant="body" color="textSecondary" style={{ fontWeight: '500' }}>
                {t('subscriptionsList.monthlyTotal')}
              </Text>
              <HeroAmount amountMinor={monthlyTotalMinor} baseSize={48} />
              <Text variant="caption" color="textSecondary">
                {t('subscriptionsList.summary', {
                  count: rows.length,
                  yearly: formatMinorAmount(monthlyTotalMinor * 12).replace(fractionPattern(), ''),
                })}
                {hasForeign ? t('subscriptionsList.foreignNote') : ''}
              </Text>
            </View>

            <ScrollableTabs tabs={SORTS} activeKey={sort} onChange={(k) => setSort(k as SortKey)} />

            {groups.map((group) => (
              <Stack key={group.title} gap="xs">
                <Text variant="label" color="textSecondary" style={{ paddingLeft: theme.spacing.xxs }}>
                  {group.title}
                </Text>
                <Group inset={72}>
                  {group.rows.map((r) => (
                    <SubscriptionRowView key={r.item.id} row={r} />
                  ))}
                </Group>
              </Stack>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SubscriptionRowView({ row }: { row: SubscriptionRow }) {
  const theme = useTheme();
  const { item, daysLeft, dueDate, referenceMinor, yearly, trialDaysLeft } = row;
  const baseCurrency = useBaseCurrency();
  const foreign = item.currency_code !== baseCurrency;
  const tag =
    trialDaysLeft !== null && trialDaysLeft <= 14
      ? trialDaysLeft === 0
        ? t('subscriptionsList.trialEndsToday')
        : t('subscriptionsList.trialDays', { count: trialDaysLeft })
      : daysLeft <= 0
        ? t('common.today')
        : daysLeft === 1
          ? t('common.tomorrow')
          : t('common.inDays', { count: daysLeft });
  const name = (item.service_code && SERVICE_NAME[item.service_code]) || item.title;
  const subtitle = [item.category?.name, item.account?.name, dayMonth.format(dueDate)].filter(Boolean).join(' · ');
  const amountText =
    item.value_unit_type === 'kiymetli_maden'
      ? formatValueUnitAmount(item.total_amount_minor, item.currency_code)
      : formatMinorAmount(item.total_amount_minor, item.currency_code);

  return (
    <GroupedRow
      leading={<ServiceLogo serviceCode={item.service_code} fallbackName={name} size={44} />}
      title={name}
      subtitle={subtitle}
      onPress={() => router.push(`/obligations/${item.id}`)}
      chevron={false}
      trailing={
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <Text style={{ fontWeight: '600' }} tabular>
            {amountText}
            {yearly ? t('subscriptionsList.perYear') : ''}
          </Text>
          {foreign && referenceMinor !== null ? (
            <Text variant="caption" color="textSecondary" tabular>
              ≈ {formatMinorAmount(referenceMinor)}
            </Text>
          ) : null}
          <Text variant="caption" style={{ color: theme.colors.payable, fontWeight: '500' }}>
            {tag}
          </Text>
        </View>
      }
    />
  );
}
