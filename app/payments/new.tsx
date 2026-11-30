import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, InteractionManager, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useTheme } from '@/theme';
import { VoiceDraftBubble } from '@/components/voice/VoiceDraftBubble';
import { ScreenHeader } from '@/components/navigation/ScreenHeader';
import { useReflowKey } from '@/services/reflow';
import {
  BigAmountInput,
  Button,
  Card,
  DateField,
  FieldGroup,
  FormRow,
  Pill,
  Pressable,
  Row,
  SegmentedControl,
  Stack,
  Text,
  TextField,
} from '@/components/primitives';
import { AccountAvatar, AccountPicker } from '@/components/finance/AccountPicker';
import { BankPicker } from '@/components/finance/BankPicker';
import { CounterpartyPicker } from '@/components/finance/CounterpartyPicker';
import { ObligationIcon } from '@/components/finance/ObligationIcon';
import { ReceiptAttachField } from '@/components/finance/ReceiptAttachField';
import { listAccounts, type Account } from '@/features/accounts/api';
import { listCounterparties } from '@/features/counterparties/api';
import { getAccountBalances } from '@/features/reports/api';
import {
  ACTIVE_OBLIGATION_STATUSES,
  getObligation,
  listObligations,
  type ObligationWithRelations,
  localIsoDate,
} from '@/features/obligations/api';
import { DOCUMENT_TYPE_LABEL } from '@/features/obligations/documentTypes';
import { listInstruments } from '@/features/instruments/api';
import {
  allocateAcrossObligations,
  isCashlessMethod,
  isInstrumentMethod,
  settleObligations,
  type SettleObligationsInput,
  type SettlementMethod,
} from '@/features/payments/api';
import { acknowledgeOffset, cancelStoredOffset, loadStoredOffset, reverseStoredOffset, submitDurableOffset } from '@/features/payments/offsetQueue';
import { acknowledgeCashSettlement, cancelStoredCashSettlement, loadStoredCashSettlement, submitDurableCashSettlement } from '@/features/payments/cashSettlementQueue';
import { useSession } from '@/features/auth/useSession';
import { randomUUID } from 'expo-crypto';
import { attachReceiptFile, useDocumentArchiveAccess, type PendingReceipt } from '@/features/receipts/api';
import { getValueUnit } from '@/features/valueUnits/units';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { addMonthsToIsoDate } from '@/utils/installmentPlan';
import { formatAmountInput, formatMinorAmount, parseAmountToMinor, parseValueUnitAmountToMinor } from '@/utils/money';
import { listValueUnitRates } from '@/features/valueUnits/api';
import { getBaseCurrency, useBaseCurrency } from '@/features/valueUnits/base';
import { friendlyErrorMessage, isNetworkError, showErrorAlert, showSaveSuccess } from '@/utils/alerts';
import { invalidatePaymentRelatedQueries, queryKeys } from '@/services/queryKeys';
import { syncObligationReminder } from '@/services/notifications';
import { t, useLanguage } from '@/i18n';
import { amountPlaceholder, getInputDecimalSeparator, localeDateFormatter, lowerUi, upperUi } from '@/i18n/format';

type SettlementDirection = 'payable' | 'receivable';

function getMethods(): { key: SettlementMethod; label: string }[] {
  return [
    { key: 'havale', label: t('payments.transfer') },
    { key: 'nakit', label: t('payments.cash') },
    { key: 'kredi_karti', label: t('payments.creditCard') },
    { key: 'online_odeme', label: t('payments.online') },
    { key: 'cek', label: t('payments.check') },
    { key: 'senet', label: t('payments.note') },
    // Yalnızca uygun kayıt varken gösterilir (bkz. availableMethods).
    { key: 'ciro', label: t('payments.endorse') },
    { key: 'mahsup', label: t('payments.offset') },
  ];
}

const handledKey = (requestId: string | undefined, state: string) => `${requestId ?? ''}:${state}`;

// Kısa tarih etiketi — kayıt satırlarında vade gösterimi için.
const shortDateFormatter = localeDateFormatter({ day: '2-digit', month: 'short', year: 'numeric' });

function todayIso(): string {
  return localIsoDate();
}

function minorToInput(amountMinor: number, unitCode: string): string {
  const precision = getValueUnit(unitCode).precision;
  return formatAmountInput((amountMinor / 10 ** precision).toFixed(precision).replace('.', getInputDecimalSeparator()), precision);
}

// Ödeme Yap / Tahsilat Al — bkz. features/payments/api.ts settleObligations.
//
// Önceden "Ödeme Ekle → Çek" kullanıcıyı Borç/Alacak formuna gönderiyor ve bağımsız yeni bir borç
// açıyordu: 30.000 faturaya 20.000 çek verilince borç 50.000'e çıkıyordu. Bu ekranda yöntem ne olursa
// olsun seçilen kayıtlar tutar kadar (kısmen de olabilir) kapanır; nakit/havale/kartta para seçilen
// hesaptan hemen hareket eder, çek/senette ise vadeli bir çek/senet kaydı açılır ve para vadede
// o kayıt ödendiğinde/tahsil edildiğinde hareket eder.
export default function SettlementScreen() {
  const reflowKey = useReflowKey();
  const params = useLocalSearchParams<{
    direction?: string;
    counterpartyId?: string;
    obligationId?: string;
    method?: string;
    amountMinor?: string;
    accountId?: string;
    date?: string;
    description?: string;
    /** Alınmış bir çek/senedin detayından "Ciro Et": o çek seçili, yöntem Çek Ciro. */
    endorseId?: string;
  }>();
  const endorseId = typeof params.endorseId === 'string' ? params.endorseId : undefined;
  const preselectedObligationId = typeof params.obligationId === 'string' ? params.obligationId : undefined;

  // Kayıt detayından gelindiyse (obligationId) cari, yön ve para birimi o kayıttan okunur.
  const preselectedQuery = useQuery({
    queryKey: ['obligation-plain', preselectedObligationId],
    queryFn: () => getObligation(preselectedObligationId as string),
    enabled: !!preselectedObligationId,
  });

  if (preselectedObligationId && !preselectedQuery.data) {
    return <SafeAreaView key={reflowKey} style={{ flex: 1 }} />;
  }

  const preselected = preselectedQuery.data ?? null;
  const direction: SettlementDirection = endorseId
    ? 'payable'
    : ((preselected?.direction as SettlementDirection | undefined) ??
      (params.direction === 'receivable' ? 'receivable' : 'payable'));
  const method = endorseId
    ? 'ciro'
    : getMethods().some((m) => m.key === params.method)
      ? (params.method as SettlementMethod)
      : undefined;
  const amountMinor = params.amountMinor ? Number(params.amountMinor) : undefined;

  return (
    <SettlementForm
      key={reflowKey}
      direction={direction}
      initialCounterpartyId={preselected?.counterparty_id ?? (typeof params.counterpartyId === 'string' ? params.counterpartyId : null)}
      preselectedObligationId={preselected?.id ?? null}
      currencyCode={preselected?.currency_code ?? getBaseCurrency()}
      initialMethod={method}
      initialAmountMinor={amountMinor && Number.isFinite(amountMinor) && amountMinor > 0 ? amountMinor : undefined}
      initialAccountId={typeof params.accountId === 'string' ? params.accountId : undefined}
      initialDate={typeof params.date === 'string' ? params.date : undefined}
      initialDescription={typeof params.description === 'string' ? params.description : undefined}
      initialSourceIds={endorseId ? [endorseId] : undefined}
    />
  );
}

interface SettlementFormProps {
  direction: SettlementDirection;
  initialCounterpartyId: string | null;
  preselectedObligationId: string | null;
  currencyCode: string;
  initialMethod?: SettlementMethod;
  initialAmountMinor?: number;
  initialAccountId?: string;
  initialDate?: string;
  initialDescription?: string;
  initialSourceIds?: string[];
}

function SettlementForm({
  direction,
  initialCounterpartyId,
  preselectedObligationId,
  currencyCode,
  initialMethod,
  initialAmountMinor,
  initialAccountId,
  initialDate,
  initialDescription,
  initialSourceIds,
}: SettlementFormProps) {
  useLanguage();
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  // TL işlem kuru alanı yalnızca TRY ana birimli alanda sorulur; diğerlerinde kur, veritabanı
  // trigger'ı tarafından güncel kurla yazılır (payments_fill_fx_rate).
  const baseCurrency = useBaseCurrency();
  const isPayable = direction === 'payable';
  const precision = getValueUnit(currencyCode).precision;

  // Döviz/altın ödemede işlem kuru: güncel kurla dolu gelir, değiştirilebilir. Boş/geçersizse
  // veritabanı trigger'ı güncel kuru yazar (bkz. payments_fill_fx_rate).
  const ratesQuery = useQuery({ queryKey: queryKeys.valueUnitRates(), queryFn: listValueUnitRates, enabled: currencyCode !== 'TRY' });
  const currentRateMinor = ratesQuery.data?.find((r) => r.unit_code === currencyCode)?.try_equivalent_minor ?? null;
  const [fxRateInput, setFxRateInput] = useState<string | null>(null);
  const fxRateText = fxRateInput ?? (currentRateMinor !== null ? (currentRateMinor / 100).toFixed(2).replace('.', getInputDecimalSeparator()) : '');

  const [counterpartyId, setCounterpartyId] = useState<string | null>(initialCounterpartyId);
  const [method, setMethod] = useState<SettlementMethod>(initialMethod ?? 'havale');
  const [amount, setAmount] = useState(initialAmountMinor ? minorToInput(initialAmountMinor, currencyCode) : '');
  // Kullanıcı tutarı elle değiştirmediyse, seçilen kayıtların kalan toplamı önerilir.
  const [amountTouched, setAmountTouched] = useState(!!initialAmountMinor);
  const [dateStr, setDateStr] = useState(initialDate ?? todayIso());
  const [accountId, setAccountId] = useState<string | null>(initialAccountId ?? null);
  const [description, setDescription] = useState(initialDescription ?? '');
  // null = kullanıcı henüz seçim yapmadı → varsayılan seçim uygulanır (aşağıda).
  const [selectedIds, setSelectedIds] = useState<string[] | null>(preselectedObligationId ? [preselectedObligationId] : null);
  // Mahsupta ters yöndeki kayıtlar, ciroda portföydeki çek/senetler. null = varsayılan seçim.
  const [sourceIds, setSourceIds] = useState<string[] | null>(initialSourceIds ?? null);

  // Çek/senet alanları
  const [instrumentNo, setInstrumentNo] = useState('');
  const [bankCode, setBankCode] = useState<string | null>(null);
  const [firstDueDate, setFirstDueDate] = useState(addMonthsToIsoDate(todayIso(), 1));
  const [dueCount, setDueCount] = useState(1);
  const [instrumentAccountId, setInstrumentAccountId] = useState<string | null>(null);

  const archive = useDocumentArchiveAccess();
  const [receipt, setReceipt] = useState<PendingReceipt | null>(null);

  const accountsQuery = useQuery({
    queryKey: activeWorkspaceId ? queryKeys.accounts(activeWorkspaceId) : ['accounts', 'disabled'],
    queryFn: () => listAccounts(activeWorkspaceId as string),
    enabled: !!activeWorkspaceId,
  });
  const counterpartiesQuery = useQuery({
    queryKey: activeWorkspaceId ? queryKeys.counterparties(activeWorkspaceId) : ['counterparties', 'disabled'],
    queryFn: () => listCounterparties(activeWorkspaceId as string),
    enabled: !!activeWorkspaceId,
  });
  const openQuery = useQuery({
    queryKey:
      activeWorkspaceId && counterpartyId
        ? [activeWorkspaceId, 'obligations', 'settlement-open', counterpartyId, direction]
        : ['settlement-open', 'disabled'],
    queryFn: () =>
      listObligations({
        cardView: 'raw',
        workspaceId: activeWorkspaceId as string,
        counterpartyId: counterpartyId as string,
        direction,
        statuses: ACTIVE_OBLIGATION_STATUSES,
        pageSize: 100,
      }),
    enabled: !!activeWorkspaceId && !!counterpartyId,
  });

  // Mahsup: bu cariyle ters yöndeki açık kayıtlar (ör. tedarikçiye yapılmış ön ödeme/avans).
  const oppositeDirection: SettlementDirection = isPayable ? 'receivable' : 'payable';
  const oppositeQuery = useQuery({
    queryKey:
      activeWorkspaceId && counterpartyId
        ? [activeWorkspaceId, 'obligations', 'settlement-open', counterpartyId, oppositeDirection]
        : ['settlement-open-opposite', 'disabled'],
    queryFn: () =>
      listObligations({
        cardView: 'raw',
        workspaceId: activeWorkspaceId as string,
        counterpartyId: counterpartyId as string,
        direction: oppositeDirection,
        statuses: ACTIVE_OBLIGATION_STATUSES,
        pageSize: 100,
      }),
    enabled: !!activeWorkspaceId && !!counterpartyId,
  });
  // Ciro: portföydeki (tahsil edilmemiş) alınmış çek/senetler — hangi müşteriden alındığı fark etmez.
  const portfolioQuery = useQuery({
    queryKey: activeWorkspaceId ? [activeWorkspaceId, 'obligations', 'cheque-portfolio'] : ['cheque-portfolio', 'disabled'],
    queryFn: () => listInstruments(activeWorkspaceId as string),
    enabled: !!activeWorkspaceId && isPayable,
  });
  const offsetSources = (oppositeQuery.data ?? []).filter(
    (o) => o.currency_code === currencyCode && o.remaining_amount_minor > 0 && o.document_type !== 'kredi_karti_ekstresi'
  );
  const portfolio = (portfolioQuery.data ?? []).filter(
    (o) =>
      (o.document_type === 'cek' || o.document_type === 'senet') &&
      o.direction === 'receivable' && o.status !== 'iptal_edildi' && o.instrument_status === 'portfoy' &&
      o.currency_code === currencyCode &&
      o.remaining_amount_minor > 0 && o.remaining_amount_minor === o.total_amount_minor
  );
  const availableMethods = getMethods().filter((m) =>
    m.key === 'mahsup' ? offsetSources.length > 0 : m.key === 'ciro' ? isPayable && portfolio.length > 0 : true
  );

  const instrument = isInstrumentMethod(method);
  const cashless = isCashlessMethod(method);
  const sourceList = method === 'mahsup' ? offsetSources : method === 'ciro' ? portfolio : [];
  // Mahsupta ters yöndeki tüm kayıtlar varsayılan seçilidir; ciroda hangi çekin verileceğini
  // kullanıcı seçer.
  const effectiveSourceIds = sourceIds ?? (method === 'mahsup' ? offsetSources.map((o) => o.id) : []);
  const selectedSources = sourceList.filter((o) => effectiveSourceIds.includes(o.id));
  const sourceTotalMinor = selectedSources.reduce((sum, o) => sum + o.remaining_amount_minor, 0);
  // Aynı para birimindeki açık kayıtlar (en eski vade önce — listObligations varsayılanı).
  // Çek/senetle ödemede başka bir çek/senet kapatılmaz (çek yenileme ayrı bir akıştır).
  const openRecords: ObligationWithRelations[] = (openQuery.data ?? []).filter(
    (o) =>
      o.currency_code === currencyCode &&
      o.remaining_amount_minor > 0 &&
      (method !== 'mahsup' || o.document_type !== 'kredi_karti_ekstresi') &&
      (!instrument || (o.document_type !== 'cek' && o.document_type !== 'senet'))
  );

  // Varsayılan seçim: kayıt detayından gelindiyse yalnızca o kayıt, aksi halde tüm açık kayıtlar
  // (tutar en eski vadeden başlayarak dağıtılır; kullanıcı istediğini çıkarabilir).
  const effectiveSelectedIds = selectedIds ?? openRecords.map((o) => o.id);
  const selectedRecords = openRecords.filter((o) => effectiveSelectedIds.includes(o.id));
  const selectedRemainingMinor = selectedRecords.reduce((sum, o) => sum + o.remaining_amount_minor, 0);

  // Ciroda tutar seçilen çeklerin toplamıdır (çek bölünerek verilmez). Mahsupta en fazla iki
  // tarafın küçüğü kadar kapatılabilir.
  const offsetCapMinor = Math.min(selectedRemainingMinor, sourceTotalMinor);
  const suggestedMinor =
    method === 'ciro' ? sourceTotalMinor : method === 'mahsup' ? offsetCapMinor : selectedRemainingMinor;
  const displayAmount =
    method === 'ciro'
      ? sourceTotalMinor > 0
        ? minorToInput(sourceTotalMinor, currencyCode)
        : ''
      : amountTouched
        ? amount
        : suggestedMinor > 0
          ? minorToInput(suggestedMinor, currencyCode)
          : '';
  const parsedAmountMinor = parseValueUnitAmountToMinor(displayAmount, currencyCode);
  const amountMinor =
    method === 'mahsup' && parsedAmountMinor ? Math.min(parsedAmountMinor, offsetCapMinor) : parsedAmountMinor;
  const allocation =
    amountMinor && amountMinor > 0 ? allocateAcrossObligations(amountMinor, selectedRecords) : null;

  // Hesap seçenekleri yönteme göre daraltılır: ödemede POS'tan para çıkmaz; kredi kartı yöntemi
  // yalnızca kartlarla, diğer ödeme yöntemleri yalnızca gerçek bakiyesi olan hesaplarla yapılır.
  // Tahsilatta kart ile tahsilat POS/banka hesabına girer.
  const accounts = (accountsQuery.data ?? []).filter((a) => a.currency_code === currencyCode);
  const methodAccounts: Account[] = accounts.filter((a) => {
    if (isPayable) {
      if (a.type === 'pos') return false;
      return method === 'kredi_karti' ? a.type === 'credit_card' : a.type !== 'credit_card';
    }
    if (a.type === 'credit_card') return false;
    return method === 'kredi_karti' ? a.type === 'pos' || a.type === 'bank' : true;
  });
  const instrumentAccounts = accounts.filter((a) => a.type === 'bank' || a.type === 'cash');

  // Senet birden çok vadeli olabilir: tutar vadelere eşit bölünür (kuruş farkı son vadeye),
  // vadeler ilk vadeden itibaren aylık ilerler. Çekte tek vade vardır.
  const effectiveDueCount = method === 'senet' ? dueCount : 1;
  const dueRows: { dueDate: string; amountMinor: number }[] = [];
  if (amountMinor && amountMinor > 0) {
    const base = Math.floor(amountMinor / effectiveDueCount);
    for (let index = 0; index < effectiveDueCount; index += 1) {
      dueRows.push({
        dueDate: addMonthsToIsoDate(firstDueDate, index),
        amountMinor: index === effectiveDueCount - 1 ? amountMinor - base * (effectiveDueCount - 1) : base,
      });
    }
  }

  const instrumentLabel = method === 'cek' ? t('payments.check') : t('payments.note');
  const counterpartyName = counterpartiesQuery.data?.find((c) => c.id === counterpartyId)?.name ?? null;
  // Hesap satırında güncel bakiye (tuval OdemeKaydet: "Bakiye ₺31.400,00").
  const balancesQuery = useQuery({
    queryKey: activeWorkspaceId ? queryKeys.reportAccountBalances(activeWorkspaceId) : ['account-balances', 'disabled'],
    queryFn: () => getAccountBalances(activeWorkspaceId as string),
    enabled: !!activeWorkspaceId,
  });
  const balanceByAccount = new Map((balancesQuery.data ?? []).map((b) => [b.accountId, b]));

  // Ödeme/ciro/mahsup kalıcı kuyrukta (bkz. offsetQueue, cashSettlementQueue) saklanır: yanıt
  // kaybolursa aynı kimlikle güvenle tekrarlanır. Kullanıcıya teknik bir "kontrol" ekranı
  // gösterilmez: başarılı/iptal edilmiş kayıtlar sessizce kapatılır, yarım kalan işlem ekran
  // açılınca bir kez otomatik tamamlanmaya çalışılır; yalnızca bu da başarısız olursa sade bir
  // "Tekrar dene / İptal et" ekranı çıkar.
  const offsetRecovery = useQuery({
    queryKey: ['offset-recovery', userId, activeWorkspaceId],
    queryFn: () => loadStoredOffset(userId!, activeWorkspaceId!),
    enabled: !!userId && !!activeWorkspaceId,
    networkMode: 'always', staleTime: 0, gcTime: 0,
  });
  const cashRecovery = useQuery({
    queryKey: ['cash-settlement-recovery', userId, activeWorkspaceId],
    queryFn: () => loadStoredCashSettlement(userId!, activeWorkspaceId!),
    enabled: !!userId && !!activeWorkspaceId,
    networkMode: 'always', staleTime: 0, gcTime: 0,
  });
  // Otomatik işlenen (istek kimliği + durum) çiftleri: aynı durum için ikinci kez otomatik
  // deneme yapılmaz, başarısızsa kullanıcıya bırakılır.
  const autoHandled = useRef(new Set<string>());
  const [recoveryError, setRecoveryError] = useState<unknown>(null);
  // Otomatik tamamlanamayan (kullanıcıya bırakılan) isteğin anahtarı.
  const [stuckKey, setStuckKey] = useState<string | null>(null);
  // Kaydet az önce başarısız olduysa, kuyruğa düşen aynı istek hemen otomatik tekrarlanmaz.
  const justFailed = useRef(false);

  function recoveredLabel(input: SettleObligationsInput) {
    return input.method === 'ciro' ? t('payments.endorsementLower') : input.method === 'mahsup' ? lowerUi(t('payments.offset'))
      : input.direction === 'payable' ? t('payments.paymentLower') : t('payments.collectionLower');
  }
  function announceRecovered(input: SettleObligationsInput) {
    Alert.alert(t('payments.completed'), t('payments.recoveredBody', { type: recoveredLabel(input), details: [input.counterpartyName, formatMinorAmount(input.amountMinor, input.currencyCode)].filter(Boolean).join(' · ') }));
  }

  const resumeCash = useMutation({
    mutationFn: async () => {
      const saved = cashRecovery.data;
      if (!userId || !activeWorkspaceId || !saved) throw new Error(t('payments.noPending'));
      await submitDurableCashSettlement(userId, saved.input);
      autoHandled.current.add(handledKey(saved.input.requestId, 'confirmed'));
      await acknowledgeCashSettlement(userId, activeWorkspaceId).catch(() => undefined);
      return saved.input;
    },
    onSuccess: (input) => {
      setRecoveryError(null);
      if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
      announceRecovered(input);
    },
    onError: (error) => { setRecoveryError(error); if (cashRecovery.data) setStuckKey(handledKey(cashRecovery.data.input.requestId, cashRecovery.data.state)); },
    onSettled: () => { void cashRecovery.refetch(); },
    networkMode: 'always',
  });
  const cancelCash = useMutation({
    mutationFn: async () => {
      const final = await cancelStoredCashSettlement(userId!, activeWorkspaceId!);
      autoHandled.current.add(handledKey(final.input.requestId, final.state));
      await acknowledgeCashSettlement(userId!, activeWorkspaceId!).catch(() => undefined);
      return final;
    },
    onSuccess: (final) => {
      setRecoveryError(null);
      if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
      if (final.state === 'confirmed') announceRecovered(final.input);
    },
    onError: (error) => { setRecoveryError(error); if (cashRecovery.data) setStuckKey(handledKey(cashRecovery.data.input.requestId, cashRecovery.data.state)); },
    onSettled: () => { void cashRecovery.refetch(); },
    networkMode: 'always',
  });
  const resumeOffset = useMutation({
    mutationFn: async () => {
      const saved = offsetRecovery.data;
      if (!userId || !activeWorkspaceId || !saved) throw new Error(t('payments.noPending'));
      await submitDurableOffset(userId, saved.input);
      autoHandled.current.add(handledKey(saved.input.requestId, 'confirmed'));
      await acknowledgeOffset(userId, activeWorkspaceId).catch(() => undefined);
      return saved.input;
    },
    onSuccess: (input) => {
      setRecoveryError(null);
      if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
      announceRecovered(input);
    },
    onError: (error) => { setRecoveryError(error); if (offsetRecovery.data) setStuckKey(handledKey(offsetRecovery.data.input.requestId, offsetRecovery.data.state)); },
    onSettled: () => { void offsetRecovery.refetch(); },
    networkMode: 'always',
  });
  const cancelOffset = useMutation({
    mutationFn: async () => {
      const final = await cancelStoredOffset(userId!, activeWorkspaceId!);
      autoHandled.current.add(handledKey(final.input.requestId, final.state));
      await acknowledgeOffset(userId!, activeWorkspaceId!).catch(() => undefined);
      return final;
    },
    onSuccess: (final) => {
      setRecoveryError(null);
      if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
      if (final.state === 'confirmed') announceRecovered(final.input);
    },
    onError: (error) => { setRecoveryError(error); if (offsetRecovery.data) setStuckKey(handledKey(offsetRecovery.data.input.requestId, offsetRecovery.data.state)); },
    onSettled: () => { void offsetRecovery.refetch(); },
    networkMode: 'always',
  });
  const reverseOffset = useMutation({
    mutationFn: async () => {
      const final = await reverseStoredOffset(userId!, activeWorkspaceId!);
      autoHandled.current.add(handledKey(final.input.requestId, final.state));
      await acknowledgeOffset(userId!, activeWorkspaceId!).catch(() => undefined);
    },
    onSuccess: () => {
      setRecoveryError(null);
      if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
    },
    onError: (error) => { setRecoveryError(error); if (offsetRecovery.data) setStuckKey(handledKey(offsetRecovery.data.input.requestId, offsetRecovery.data.state)); },
    onSettled: () => { void offsetRecovery.refetch(); },
    networkMode: 'always',
  });
  // Terminal durumdaki (kaydedildi/iptal/geri alındı) kayıtlar sessizce kapatılır; yarım kalanlar
  // bir kez otomatik tamamlanmaya çalışılır.
  const ackSilently = useMutation({
    mutationFn: (kind: 'offset' | 'cash') => kind === 'offset'
      ? acknowledgeOffset(userId!, activeWorkspaceId!)
      : acknowledgeCashSettlement(userId!, activeWorkspaceId!),
    onSettled: (_data, _error, kind) => { void (kind === 'offset' ? offsetRecovery : cashRecovery).refetch(); },
    networkMode: 'always',
  });
  useEffect(() => {
    if (!userId || !activeWorkspaceId || offsetRecovery.isFetching || cashRecovery.isFetching) return;
    const offset = offsetRecovery.data;
    if (offset) {
      const key = handledKey(offset.input.requestId, offset.state);
      if (autoHandled.current.has(key)) return;
      autoHandled.current.add(key);
      if (offset.state === 'pending' && justFailed.current) return;
      if (offset.state === 'pending') resumeOffset.mutate();
      else if (offset.state === 'reversing') reverseOffset.mutate();
      else ackSilently.mutate('offset');
      return;
    }
    const cash = cashRecovery.data;
    if (cash) {
      const key = handledKey(cash.input.requestId, cash.state);
      if (autoHandled.current.has(key)) return;
      autoHandled.current.add(key);
      if (cash.state === 'pending' && justFailed.current) return;
      if (cash.state === 'pending') resumeCash.mutate();
      else ackSilently.mutate('cash');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, activeWorkspaceId, offsetRecovery.data, cashRecovery.data, offsetRecovery.isFetching, cashRecovery.isFetching]);

  // Çek/senet ödemesinin işlem kimliği: içerik değişmedikçe tekrar denemede aynı kimlik kullanılır,
  // böylece yanıtı kaybolan bir istek ikinci bir çek/senet açmaz (bkz. settle_instrument_atomic).
  const instrumentRequest = useRef<{ fingerprint: string; id: string } | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      setRecoveryError(null);
      if (!offsetRecovery.isSuccess || offsetRecovery.isFetching || offsetRecovery.data) throw new Error(t('payments.checkOffsetFirst'));
      if (!cashRecovery.isSuccess || cashRecovery.isFetching || cashRecovery.data) throw new Error(t('payments.checkPaymentFirst'));
      if (!activeWorkspaceId || !counterpartyId) throw new Error(t('payments.selectParty'));
      if (!amountMinor || amountMinor <= 0) throw new Error(t('payments.invalidAmount'));
      const parsedDate = new Date(dateStr);
      if (Number.isNaN(parsedDate.getTime())) throw new Error(t('payments.invalidDate'));
      if (instrument && dueRows.some((row) => Number.isNaN(new Date(row.dueDate).getTime()))) {
        throw new Error(t('payments.invalidDue'));
      }

      const input: SettleObligationsInput = {
        workspaceId: activeWorkspaceId,
        direction,
        counterpartyId,
        counterpartyName,
        currencyCode,
        amountMinor,
        paidAt: parsedDate.toISOString(),
        fxRateTryMinor: currencyCode === 'TRY' ? null : (parseAmountToMinor(fxRateText) ?? null),
        method,
        targets: selectedRecords,
        sources: selectedSources,
        accountId: cashless ? null : accountId,
        description: description.trim() || null,
        instrument: instrument
          ? {
              title: `${instrumentLabel}${counterpartyName ? ` — ${counterpartyName}` : ''}`,
              bankCode: method === 'cek' ? bankCode : null,
              documentNo: instrumentNo.trim() || null,
              accountId: instrumentAccountId,
              dueDates: dueRows,
            }
          : null,
      };
      if (instrument) {
        const fingerprint = JSON.stringify([input.direction, input.method, input.counterpartyId, input.currencyCode,
          input.amountMinor, input.paidAt, input.targets.map((o) => [o.id, o.remaining_amount_minor]), input.instrument]);
        if (instrumentRequest.current?.fingerprint !== fingerprint) {
          instrumentRequest.current = { fingerprint, id: randomUUID() };
        }
        input.requestId = instrumentRequest.current.id;
        input.actorId = userId!;
      }
      const result = method === 'mahsup' || method === 'ciro'
        ? await submitDurableOffset(userId!, input)
        : !cashless ? await submitDurableCashSettlement(userId!, input) : await settleObligations(input);
      // Başarılı işlemin yerel makbuzu hemen kapatılır; mahsupta "Geri al" seçeneği için başarı
      // mesajı kapanana kadar tutulur.
      if (method === 'ciro') await acknowledgeOffset(userId!, activeWorkspaceId).catch(() => undefined);
      else if (!cashless && method !== 'mahsup') await acknowledgeCashSettlement(userId!, activeWorkspaceId).catch(() => undefined);

      if (result.instrumentObligation) {
        await syncObligationReminder(activeWorkspaceId, result.instrumentObligation).catch(() => undefined);
      }
      for (const { obligation } of [...result.allocations, ...selectedSources.map((o) => ({ obligation: o }))]) {
        const fresh = await getObligation(obligation.id).catch(() => null);
        if (fresh) await syncObligationReminder(activeWorkspaceId, fresh).catch(() => undefined);
      }

      // Dekont yalnızca gerçek para hareketinde (ilk harekete) bağlanır; yüklenemezse ödeme geri
      // alınmaz, kullanıcıya bildirilir.
      let receiptFailed = false;
      if (receipt && !cashless && result.transactionIds[0]) {
        try {
          await attachReceiptFile({
            workspaceId: activeWorkspaceId,
            ...receipt,
            transactionId: result.transactionIds[0],
            obligationId: result.allocations[0]?.obligation.id ?? null,
            amountMinor,
            currencyCode,
          });
        } catch {
          receiptFailed = true;
        }
      }
      return { ...result, receiptFailed };
    },
    onSuccess: (result) => {
      void cashRecovery.refetch();
      const closedCount = result.allocations.length;
      const advanceText =
        result.leftoverMinor > 0
          ? t('payments.advanceSaved', { amount: formatMinorAmount(result.leftoverMinor, currencyCode), type: isPayable ? t('payments.prepaymentReceivable') : t('payments.advancePayable') })
          : '';
      const base =
        method === 'mahsup'
          ? t('payments.offsetSaved', { count: closedCount })
          : method === 'ciro'
            ? t('payments.endorsed', { count: selectedSources.length, closed: closedCount > 0 ? t('payments.closedSuffix', { count: closedCount }) : '', advance: advanceText })
            : instrument
              ? t(isPayable ? 'payments.instrumentSavedPayable' : 'payments.instrumentSavedReceivable', { type: instrumentLabel, unit: lowerUi(instrumentLabel), closed: closedCount > 0 ? t('payments.instrumentClosedSuffix', { count: closedCount }) : '', advance: advanceText })
              : t('payments.cashSaved', { type: isPayable ? t('payments.payment') : t('payments.collection'), applied: closedCount > 0 ? t('payments.appliedSuffix', { count: closedCount }) : '', advance: advanceText });
      const message = result.receiptFailed ? t('payments.receiptFailed', { message: base }) : base;
      const refresh = () => InteractionManager.runAfterInteractions(() => {
        if (activeWorkspaceId) invalidatePaymentRelatedQueries(queryClient, activeWorkspaceId);
      });
      if (method !== 'mahsup' || !userId || !activeWorkspaceId) {
        showSaveSuccess(message, () => router.back(), refresh);
        return;
      }
      const workspaceId = activeWorkspaceId;
      const close = () => { void acknowledgeOffset(userId, workspaceId).catch(() => undefined); router.back(); refresh(); };
      Alert.alert(t('payments.success'), message, [
        {
          text: t('payments.undo'),
          style: 'destructive',
          onPress: () => {
            reverseStoredOffset(userId, workspaceId)
              .then(() => acknowledgeOffset(userId, workspaceId).catch(() => undefined))
              .then(() => Alert.alert(t('payments.reversed'), t('payments.reversedBody'), [{ text: t('payments.done'), onPress: close }]))
              .catch((error) => { showErrorAlert(error); close(); });
          },
        },
        { text: t('payments.done'), onPress: close },
      ]);
    },
    onError: async (error) => {
      // Ağ kesintisinde istek kuyrukta "yarım kalmış" durur: ayrı bir hata uyarısı yerine sade
      // "Tekrar dene / İptal et" ekranı gösterilir (aynı istek için otomatik tekrar yapılmaz).
      justFailed.current = true;
      const [offset, cash] = await Promise.all([offsetRecovery.refetch(), cashRecovery.refetch()]);
      justFailed.current = false;
      const pending = [offset.data, cash.data].find((record) => record?.state === 'pending');
      if (pending) {
        autoHandled.current.add(handledKey(pending.input.requestId, 'pending'));
        setStuckKey(handledKey(pending.input.requestId, 'pending'));
        setRecoveryError(error);
        return;
      }
      showErrorAlert(error);
    },
  });

  function toggleRecord(id: string) {
    setSelectedIds((prev) => {
      const current = prev ?? openRecords.map((o) => o.id);
      return current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    });
  }

  function toggleSource(id: string) {
    setSourceIds((prev) => {
      const current = prev ?? effectiveSourceIds;
      return current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    });
  }

  const canSubmit =
    !!userId && offsetRecovery.isSuccess && !offsetRecovery.isFetching && !offsetRecovery.data &&
    cashRecovery.isSuccess && !cashRecovery.isFetching && !cashRecovery.data &&
    !!counterpartyId &&
    !!amountMinor &&
    amountMinor > 0 &&
    (method === 'ciro'
      ? selectedSources.length > 0
      : method === 'mahsup'
        ? selectedSources.length > 0 && selectedRecords.length > 0
        : instrument
          ? dueRows.length > 0
          : !!accountId);

  // Yarım kalan işlem ekranı yalnızca otomatik tamamlama denemesi başarısız olduğunda görünür;
  // yükleme ve arka planda tamamlama sırasında sade bir bekleme göstergesi yeterlidir.
  const offsetSaved = offsetRecovery.data;
  const cashSaved = cashRecovery.data;
  const recoveryBusy = resumeOffset.isPending || reverseOffset.isPending || cancelOffset.isPending
    || resumeCash.isPending || cancelCash.isPending;
  const stuck = offsetSaved && (offsetSaved.state === 'pending' || offsetSaved.state === 'reversing')
    && stuckKey === handledKey(offsetSaved.input.requestId, offsetSaved.state)
    ? { kind: 'offset' as const, saved: offsetSaved }
    : cashSaved && cashSaved.state === 'pending' && stuckKey === handledKey(cashSaved.input.requestId, 'pending')
      ? { kind: 'cash' as const, saved: cashSaved }
      : null;
  if (offsetRecovery.isError || cashRecovery.isError) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.backgroundPrimary }}>
        <ScrollView contentContainerStyle={{ padding: theme.screenEdge.standard, gap: theme.spacing.lg }}>
          <ScreenHeader inline title={isPayable ? t('payments.payTitle') : t('payments.collectTitle')} leftLabel={{ label: t('payments.close'), onPress: () => router.back() }} />
          <Text>{friendlyErrorMessage(offsetRecovery.error ?? cashRecovery.error, t('payments.openFailed'))}</Text>
          <Button label={t('payments.retry')} onPress={() => { void offsetRecovery.refetch(); void cashRecovery.refetch(); }} />
        </ScrollView>
      </SafeAreaView>
    );
  }
  if (stuck && !recoveryBusy) {
    const input = stuck.saved.input;
    const reversing = stuck.kind === 'offset' && stuck.saved.state === 'reversing';
    const label = reversing ? t('payments.reverseOffset') : input.method === 'ciro' ? t('payments.endorsement')
      : input.method === 'mahsup' ? t('payments.offset') : input.direction === 'payable' ? t('payments.payment') : t('payments.collection');
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.backgroundPrimary }}>
        <ScrollView contentContainerStyle={{ padding: theme.screenEdge.standard, gap: theme.spacing.lg }}>
          <ScreenHeader inline title={t('payments.pending')} leftLabel={{ label: t('payments.close'), onPress: () => router.back() }} />
          <Stack gap="xxs">
            <Text variant="cardTitle">{label} · {formatMinorAmount(input.amountMinor, input.currencyCode)}</Text>
            {input.counterpartyName ? <Text variant="caption" color="textSecondary">{input.counterpartyName}</Text> : null}
          </Stack>
          <Text>
            {!recoveryError || isNetworkError(recoveryError)
              ? t('payments.networkInterrupted')
              : t('payments.recoveryError', { error: friendlyErrorMessage(recoveryError, t('payments.incomplete')) })}
          </Text>
          <Button label={t('payments.retry')}
            onPress={() => stuck.kind === 'cash' ? resumeCash.mutate() : reversing ? reverseOffset.mutate() : resumeOffset.mutate()} />
          {!reversing ? <>
            <Button label={t('payments.cancelTransaction')} variant="secondary"
              onPress={() => stuck.kind === 'cash' ? cancelCash.mutate() : cancelOffset.mutate()} />
            <Text variant="caption" color="textSecondary">{t('payments.savedPreserved')}</Text>
          </> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }
  if (!userId || !offsetRecovery.isSuccess || !cashRecovery.isSuccess || offsetSaved || cashSaved) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.backgroundPrimary, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.textSecondary} />
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.backgroundPrimary }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: theme.screenEdge.standard, paddingBottom: theme.spacing.xxl }}
        >
          <Stack gap="lg">
            <ScreenHeader
              inline
              title={isPayable ? t('payments.payTitle') : t('payments.collectTitle')}
              leftLabel={{ label: t('payments.cancel'), onPress: () => router.back() }}
              rightAccessory={<VoiceDraftBubble />}
            />

            {/* Tuval OdemeKaydet: bağlam satırı, ortada büyük tutar, Tamamı / Kısmi tutar. */}
            <Stack gap="sm" align="center">
              {counterpartyName ? (
                <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ fontSize: 13 }}>
                  {[counterpartyName, selectedRecords.length === 1 ? selectedRecords[0].title : null].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              {method === 'ciro' ? (
                <Text variant="displayAmount" tabular style={{ fontSize: 40, lineHeight: 46 }}>
                  {sourceTotalMinor > 0 ? formatMinorAmount(sourceTotalMinor, currencyCode) : t('payments.selectInstrument')}
                </Text>
              ) : (
                <View style={{ alignSelf: 'stretch' }}>
                  <BigAmountInput
                    value={displayAmount}
                    onChangeText={(value) => {
                      setAmount(value);
                      setAmountTouched(true);
                    }}
                    precision={precision}
                    symbol={currencyCode === 'TRY' ? '₺' : currencyCode === 'USD' ? '$' : currencyCode === 'EUR' ? '€' : undefined}
                  />
                </View>
              )}
              {method !== 'ciro' && suggestedMinor > 0 ? (
                <Row gap="xs" style={{ justifyContent: 'center' }}>
                  <Pill label={t('payments.full')} selected={!amountTouched} onPress={() => setAmountTouched(false)} />
                  <Pill
                    label={t('payments.partial')}
                    selected={amountTouched}
                    onPress={() => {
                      if (!amountTouched) setAmount(displayAmount);
                      setAmountTouched(true);
                    }}
                  />
                </Row>
              ) : null}
            </Stack>

            <Stack gap="sm">
              <Text variant="label" color="textSecondary">
                {t('payments.partyHeading')}
              </Text>
              {activeWorkspaceId ? (
                <CounterpartyPicker
                  workspaceId={activeWorkspaceId}
                  counterparties={counterpartiesQuery.data ?? []}
                  selectedId={counterpartyId}
                  onSelect={(value) => {
                    setCounterpartyId(value);
                    setSelectedIds(null);
                    setSourceIds(null);
                    setAmountTouched(false);
                    // Mahsup kaynakları cariye bağlıdır; yeni caride olmayabilir.
                    if (method === 'mahsup') setMethod('havale');
                  }}
                  onCreated={() => {
                    queryClient.invalidateQueries({ queryKey: queryKeys.counterparties(activeWorkspaceId) });
                  }}
                />
              ) : null}
            </Stack>

            {counterpartyId ? (
              <Stack gap="sm">
                <Text variant="label" color="textSecondary">
                  {isPayable ? t('payments.payablesHeading') : t('payments.receivablesHeading')}
                </Text>
                {openRecords.length === 0 ? (
                  <Text variant="body" color="textSecondary">
                    {openQuery.isPending
                      ? t('payments.loadingOpen')
                      : t(isPayable ? 'payments.noOpenPayable' : 'payments.noOpenReceivable')}
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {openRecords.map((record) => {
                      const selected = effectiveSelectedIds.includes(record.id);
                      const applied = allocation?.allocations.find((a) => a.obligation.id === record.id)?.amountMinor ?? 0;
                      return (
                        <RecordOption
                          key={record.id}
                          record={record}
                          selected={selected}
                          appliedMinor={selected ? applied : 0}
                          onToggle={() => toggleRecord(record.id)}
                        />
                      );
                    })}
                  </Stack>
                )}
              </Stack>
            ) : null}

            <Stack gap="sm">
              <Text variant="label" color="textSecondary">
                {isPayable ? t('payments.payMethod') : t('payments.collectMethod')}
              </Text>
              <SegmentedControl<SettlementMethod>
                options={availableMethods}
                value={method}
                onChange={(value) => {
                  setMethod(value);
                  setAccountId(null);
                  setSourceIds(null);
                  setAmountTouched(false);
                  setSelectedIds(preselectedObligationId ? [preselectedObligationId] : null);
                }}
                scrollable
              />
              {method === 'mahsup' ? (
                <Text variant="caption" color="textSecondary">
                  {t('payments.offsetHelp')}
                </Text>
              ) : method === 'ciro' ? (
                <Text variant="caption" color="textSecondary">
                  {t('payments.endorseHelp')}
                </Text>
              ) : null}
            </Stack>

            {method === 'mahsup' || method === 'ciro' ? (
              <Stack gap="sm">
                <Text variant="caption" color="textSecondary">
                  {method === 'ciro' ? t('payments.endorseSources') : isPayable ? t('payments.offsetReceivables') : t('payments.offsetPayables')}
                </Text>
                <Stack gap="xs">
                  {sourceList.map((record) => (
                    <RecordOption
                      key={record.id}
                      record={record}
                      selected={effectiveSourceIds.includes(record.id)}
                      appliedMinor={0}
                      showCounterparty={method === 'ciro'}
                      onToggle={() => toggleSource(record.id)}
                    />
                  ))}
                </Stack>
              </Stack>
            ) : null}

            {allocation && selectedRecords.length > 0 ? (
              <Text variant="caption" color="textSecondary">
                {allocation.allocations.length === 0
                  ? ''
                  : allocation.allocations.every((a) => a.amountMinor >= a.obligation.remaining_amount_minor)
                    ? t('payments.fullyClosed', { count: allocation.allocations.length })
                    : t('payments.partialClose')}
                {allocation.leftoverMinor > 0 && method !== 'mahsup'
                  ? t('payments.advancePreview', { amount: formatMinorAmount(allocation.leftoverMinor, currencyCode), type: isPayable ? t('payments.prepaymentReceivable') : t('payments.advancePayable') })
                  : ''}
              </Text>
            ) : null}

            {method === 'mahsup' || method === 'ciro' ? null : instrument ? (
              <Card>
                <Stack gap="md">
                  <Stack gap="xxs">
                    <Text variant="cardTitle">{t('payments.instrumentInfo', { type: instrumentLabel })}</Text>
                    <Text variant="caption" color="textSecondary">
                      {isPayable
                        ? t('payments.instrumentPayableHelp', { type: lowerUi(instrumentLabel) })
                        : t('payments.instrumentReceivableHelp', { type: lowerUi(instrumentLabel) })}
                    </Text>
                  </Stack>

                  <TextField
                    label={t('payments.instrumentNumber', { type: upperUi(instrumentLabel) })}
                    placeholder={t('payments.numberPlaceholder')}
                    value={instrumentNo}
                    onChangeText={setInstrumentNo}
                  />

                  {method === 'cek' ? (
                    <Stack gap="sm">
                      <Text variant="label" color="textSecondary">
                        {t('payments.optionalBank')}
                      </Text>
                      <BankPicker selectedId={bankCode} onSelect={setBankCode} />
                    </Stack>
                  ) : (
                    <Stack gap="sm">
                      <Text variant="label" color="textSecondary">
                        {t('payments.dueCount')}
                      </Text>
                      <Row gap="sm" align="center">
                        <StepButton icon="remove" disabled={dueCount <= 1} onPress={() => setDueCount((c) => Math.max(1, c - 1))} />
                        <Text variant="cardTitle" tabular style={{ minWidth: 32, textAlign: 'center' }}>
                          {dueCount}
                        </Text>
                        <StepButton icon="add" disabled={dueCount >= 24} onPress={() => setDueCount((c) => Math.min(24, c + 1))} />
                        <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                          {dueCount > 1 ? t('payments.monthlyDue') : t('payments.singleDue')}
                        </Text>
                      </Row>
                    </Stack>
                  )}

                  <DateField
                    label={effectiveDueCount > 1 ? t('payments.firstDue') : t('payments.due')}
                    value={firstDueDate}
                    onChangeText={setFirstDueDate}
                  />

                  {effectiveDueCount > 1 && dueRows.length > 0 ? (
                    <Stack gap="xxs">
                      {dueRows.map((row, index) => (
                        <Row key={index} style={{ justifyContent: 'space-between' }}>
                          <Text variant="caption" color="textSecondary">
                            {t('payments.nthDue', { n: index + 1, date: shortDateFormatter.format(new Date(row.dueDate)) })}
                          </Text>
                          <Text variant="caption" tabular>
                            {formatMinorAmount(row.amountMinor, currencyCode)}
                          </Text>
                        </Row>
                      ))}
                    </Stack>
                  ) : null}

                  {instrumentAccounts.length > 0 ? (
                    <Stack gap="sm">
                      <Text variant="label" color="textSecondary">
                        {isPayable ? t('payments.payAtDueAccount') : t('payments.collectAtDueAccount')}
                      </Text>
                      <AccountPicker
                        accounts={instrumentAccounts}
                        selectedId={instrumentAccountId}
                        onSelect={setInstrumentAccountId}
                        placeholder={t('payments.selectAccount')}
                      />
                    </Stack>
                  ) : null}
                </Stack>
              </Card>
            ) : (
              <FieldGroup>
                {methodAccounts.length === 0 ? (
                  <FormRow
                    label={isPayable ? t('payments.paymentAccount') : t('payments.collectionAccount')}
                    value={
                      method === 'kredi_karti'
                        ? isPayable
                          ? t('payments.noCards')
                          : t('payments.addPos')
                        : t('payments.addAccount')
                    }
                  />
                ) : (
                  <AccountPicker
                    accounts={methodAccounts}
                    selectedId={accountId}
                    onSelect={setAccountId}
                    title={t('payments.selectAccountTitle')}
                    renderTrigger={(selected, open) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={selected ? t('payments.accountA11y', { name: selected.name }) : t('payments.selectAccount')}
                        onPress={open}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: theme.spacing.md, paddingVertical: 10, minHeight: 60 }}
                      >
                        {selected ? (
                          <AccountAvatar account={selected} />
                        ) : (
                          <Ionicons name="wallet-outline" size={20} color={theme.colors.textSecondary} />
                        )}
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text numberOfLines={1} style={{ fontWeight: '500', color: selected ? theme.colors.textPrimary : theme.colors.mutedControl }}>
                            {selected ? selected.name : isPayable ? t('payments.paymentAccount') : t('payments.collectionAccount')}
                          </Text>
                          {selected && balanceByAccount.has(selected.id) ? (
                            <Text variant="caption" color="textSecondary" tabular numberOfLines={1}>
                              {t('payments.balance', { amount: formatMinorAmount(balanceByAccount.get(selected.id)!.balanceMinor, balanceByAccount.get(selected.id)!.currencyCode) })}
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons name="chevron-forward" size={14} color={theme.colors.mutedControl} />
                      </Pressable>
                    )}
                  />
                )}
                <DateField label={t('payments.date')} value={dateStr} onChangeText={setDateStr} />
                {currencyCode !== 'TRY' && baseCurrency === 'TRY' ? (
                  <TextField
                    label={t('payments.exchangeRate', { unit: getValueUnit(currencyCode).quantityLabel })}
                    placeholder={currentRateMinor === null ? t('payments.noRate') : amountPlaceholder()}
                    keyboardType="decimal-pad"
                    value={fxRateText}
                    onChangeText={setFxRateInput}
                  />
                ) : null}
                {!cashless ? (
                  <TextField
                    label={t('payments.description')}
                    placeholder={isPayable ? t('payments.paymentPlaceholder') : t('payments.collectionPlaceholder')}
                    value={description}
                    onChangeText={setDescription}
                  />
                ) : null}
              </FieldGroup>
            )}

            {instrument || method === 'mahsup' || method === 'ciro' ? (
              <FieldGroup>
                <DateField label={t('payments.date')} value={dateStr} onChangeText={setDateStr} />
              </FieldGroup>
            ) : null}

            {!cashless ? (
              <ReceiptAttachField value={receipt} onChange={setReceipt} allowed={archive.allowed} onUpgrade={() => router.push('/paywall')} />
            ) : null}

            <Button
              label={isPayable ? t('payments.savePayment') : t('payments.saveCollection')}
              onPress={() => saveMutation.mutate()}
              disabled={!canSubmit || saveMutation.isPending}
              loading={saveMutation.isPending}
            />

          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RecordOption({
  record,
  selected,
  appliedMinor,
  showCounterparty = false,
  onToggle,
}: {
  record: ObligationWithRelations;
  selected: boolean;
  appliedMinor: number;
  /** Ciro listesinde çekin hangi müşteriden alındığı gösterilir. */
  showCounterparty?: boolean;
  onToggle: () => void;
}) {
  useLanguage();
  const theme = useTheme();
  const closes = appliedMinor > 0 && appliedMinor >= record.remaining_amount_minor;
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={onToggle}>
      <Card
        elevated={selected}
        style={{ borderWidth: 1.5, borderColor: selected ? theme.colors.textPrimary : theme.colors.border }}
      >
        <Row gap="sm" align="center">
          <Ionicons
            name={selected ? 'checkbox' : 'square-outline'}
            size={22}
            color={selected ? theme.colors.textPrimary : theme.colors.mutedControl}
          />
          <ObligationIcon
            documentType={record.document_type}
            bankCode={record.bank_code}
            serviceCode={record.service_code}
            fallbackName={record.title}
            size={32}
          />
          <Stack gap="xxs" style={{ flex: 1 }}>
            <Text variant="cardTitle" numberOfLines={1}>
              {record.title}
            </Text>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {showCounterparty && record.counterparty?.name ? `${record.counterparty.name} · ` : ''}
              {DOCUMENT_TYPE_LABEL[record.document_type] ?? t('payments.record')}
              {record.due_date ? ` · ${shortDateFormatter.format(new Date(record.due_date))}` : ''}
            </Text>
          </Stack>
          <Stack gap="xxs" align="flex-end">
            <Text variant="cardTitle" tabular>
              {formatMinorAmount(record.remaining_amount_minor, record.currency_code)}
            </Text>
            <Text variant="caption" color={appliedMinor > 0 ? undefined : 'textSecondary'} style={appliedMinor > 0 ? { color: theme.colors.success } : undefined}>
              {appliedMinor > 0
                ? closes
                  ? t('payments.closes')
                  : t('payments.deducted', { amount: formatMinorAmount(appliedMinor, record.currency_code) })
                : t('payments.remaining')}
            </Text>
          </Stack>
        </Row>
      </Card>
    </Pressable>
  );
}

function StepButton({
  icon,
  disabled,
  onPress,
}: {
  icon: 'add' | 'remove';
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={8}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.surfacePrimary,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <Ionicons name={icon} size={18} color={theme.colors.textPrimary} />
      </View>
    </Pressable>
  );
}
