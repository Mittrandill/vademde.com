/* global __dirname */
// Çalışma alanı ana para birimi: TRY yolunun değişmediği ve USD/EUR dönüşümlerinin doğru olduğu.
// Gerçek TS modülleri, sahte yerel ayar ve AsyncStorage ile. Ağ/veritabanı yok.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

let deviceLocale = { languageCode: 'tr', regionCode: 'TR', currencyCode: 'TRY', decimalSeparator: ',' };
const i18next = require('i18next').createInstance();
const storage = new Map();
const asyncStorage = { getItem: async (k) => storage.get(k) ?? null, setItem: async (k, v) => { storage.set(k, v); }, removeItem: async (k) => { storage.delete(k); } };
let i18nBridge;
const modules = new Map();
function load(relative) {
  const filename = path.join(root, relative);
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = { exports: {} };
  modules.set(filename, module);
  const customRequire = (name) => {
    if (name === '@/i18n' || (name === './index' && relative === 'i18n/format.ts')) return i18nBridge;
    if (name === 'expo-localization') return { getLocales: () => [deviceLocale] };
    if (name === '@react-native-async-storage/async-storage') return { __esModule: true, default: asyncStorage };
    if (name === '@/services/supabase') return { supabase: {} };
    const loadLocal = (base) => load(fs.existsSync(path.join(root, base + '.ts')) ? base + '.ts' : path.join(base, 'index.ts'));
    if (name.startsWith('@/')) return loadLocal(name.slice(2));
    if (name.startsWith('.')) return loadLocal(path.relative(root, path.resolve(path.dirname(filename), name)));
    return require(name);
  };
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename })(customRequire, module, module.exports);
  return module.exports;
}

let passed = 0;
async function check(name, run) { await run(); passed++; console.log(`PASS ${name}`); }

(async () => {
  const fresh = new Date().toISOString();
  const rates = [
    { unit_code: 'USD', try_equivalent_minor: 5000, cached_at: fresh },
    { unit_code: 'EUR', try_equivalent_minor: 5500, cached_at: fresh },
    { unit_code: 'gram_altin', try_equivalent_minor: 600000, cached_at: fresh },
    { unit_code: 'ceyrek_altin', try_equivalent_minor: 1000000, cached_at: fresh },
  ];
  const base = load('features/valueUnits/base.ts');
  const { useWorkspaceStore } = load('store/workspaceStore.ts');
  // i18n köprüsü, uygulamadaki {{base}} getter'ıyla aynı kuralı kullanır.
  await i18next.init({
    resources: { tr: { translation: { x: '{{base}} karşılığı' } }, en: { translation: { x: '{{base}} value' } } },
    lng: 'tr',
    interpolation: { escapeValue: false, defaultVariables: { get base() { const c = base.getBaseCurrency(); return c === 'TRY' && i18next.language !== 'en' ? 'TL' : c; } } },
  });
  i18nBridge = { t: (...a) => i18next.t(...a), getLanguage: () => i18next.language, getLocaleTag: () => (i18next.language === 'en' ? 'en-US' : 'tr-TR') };
  const values = load('features/valueUnits/api.ts');
  const money = load('utils/money.ts');
  const setBase = (code) => { useWorkspaceStore.setState({ activeWorkspaceId: 'w', baseCurrencyByWorkspace: code ? { w: code } : {} }); };

  // Bu özellikten önceki TL karşılığı formülü — TRY yolunun birebir aynı kaldığını bununla karşılaştırırız.
  const legacy = (amountMinor, unit) => {
    if (unit === 'TRY') return amountMinor;
    const r = rates.find((x) => x.unit_code === unit);
    const precision = unit === 'ceyrek_altin' ? 0 : 2;
    return Math.round((amountMinor / 10 ** precision) * r.try_equivalent_minor);
  };

  await check('bilinmeyen alan TRY sayılır (mevcut kullanıcılar)', async () => {
    setBase(null);
    assert.equal(base.getBaseCurrency(), 'TRY');
    assert.equal(base.getBaseCurrency('baska-alan'), 'TRY');
    assert.equal(base.normalizeBaseCurrency('gram_altin'), 'TRY');
  });

  await check('TRY ana birimde dönüşüm eski formülle birebir aynı', async () => {
    setBase('TRY');
    for (const [amount, unit] of [[12345, 'TRY'], [10000, 'USD'], [9999, 'EUR'], [250, 'gram_altin'], [3, 'ceyrek_altin'], [-4567, 'USD']]) {
      assert.equal(values.convertToReferenceMinor(amount, unit, rates).amountMinor, legacy(amount, unit));
    }
    assert.equal(values.sumToReferenceMinor([{ amountMinor: 10000, unitCode: 'USD' }, { amountMinor: 500, unitCode: 'TRY' }], rates), 500500);
    assert.equal(values.transactionToReferenceMinor({ amountMinor: 10000, unitCode: 'USD', fxRateTryMinor: 4000 }, rates), 400000);
    assert.equal(values.transactionToReferenceMinor({ amountMinor: 700, unitCode: 'TRY', fxRateTryMinor: null }, rates), 700);
    assert.equal(values.convertToReferenceMinor(100, 'cumhuriyet_altini', rates), null);
  });

  await check('USD ana birimde dönüşümler', async () => {
    setBase('USD');
    assert.equal(values.convertToReferenceMinor(12345, 'USD', rates).amountMinor, 12345); // $123.45 olduğu gibi
    assert.equal(values.convertToReferenceMinor(500000, 'TRY', rates).amountMinor, 10000); // 5.000 TL = $100
    assert.equal(values.convertToReferenceMinor(10000, 'EUR', rates).amountMinor, 11000); // €100 = 5.500 TL = $110
    assert.equal(values.convertToReferenceMinor(100, 'gram_altin', rates).amountMinor, 12000); // 1 g = 6.000 TL = $120
    assert.equal(values.convertToReferenceMinor(2, 'ceyrek_altin', rates).amountMinor, 40000); // 2 adet = 20.000 TL = $400
    assert.equal(values.sumToReferenceMinor([{ amountMinor: 10000, unitCode: 'USD' }, { amountMinor: 500000, unitCode: 'TRY' }], rates), 20000);
  });

  await check('USD ana birimde hareket: saklı TL kuru kullanılır, USD hareket sabit kalır', async () => {
    setBase('USD');
    assert.equal(values.transactionToReferenceMinor({ amountMinor: 10000, unitCode: 'USD', fxRateTryMinor: 4000 }, rates), 10000);
    // €100, işlem anında 1 EUR = 60 TL → 6.000 TL → güncel USD kuru 50 TL → $120
    assert.equal(values.transactionToReferenceMinor({ amountMinor: 10000, unitCode: 'EUR', fxRateTryMinor: 6000 }, rates), 12000);
    assert.equal(values.transactionToReferenceMinor({ amountMinor: 250000, unitCode: 'TRY', fxRateTryMinor: null }, rates), 5000);
  });

  await check('ana birimin kuru yoksa sessizce sıfır sayılmaz', async () => {
    setBase('USD');
    const noUsd = rates.filter((r) => r.unit_code !== 'USD');
    assert.equal(values.convertToReferenceMinor(500000, 'TRY', noUsd), null);
    assert.equal(values.convertToReferenceMinor(777, 'USD', noUsd).amountMinor, 777);
    assert.throws(() => values.sumToReferenceMinor([{ amountMinor: 500000, unitCode: 'TRY' }], noUsd));
  });

  await check('açık ana birim parametresi aktif alandan önce gelir', async () => {
    setBase('USD');
    assert.equal(values.convertToReferenceMinor(10000, 'USD', rates, 'TRY').amountMinor, 500000);
    setBase('TRY');
    assert.equal(values.convertToReferenceMinor(500000, 'TRY', rates, 'EUR').amountMinor, 9091);
  });

  await check('para biçimi varsayılanı ana birimi izler', async () => {
    i18next.changeLanguage('en');
    setBase('TRY');
    assert.match(money.formatMinorAmount(123456), /₺|TRY/);
    setBase('USD');
    assert.match(money.formatMinorAmount(123456), /^\$1,234\.56$/);
    assert.match(money.formatMinorAmount(123456, 'TRY'), /₺|TRY/);
    i18next.changeLanguage('tr');
  });

  await check('{{base}} etiketi: TRY alanda Türkçe TL, İngilizce TRY; USD alanda USD', async () => {
    setBase('TRY');
    await i18next.changeLanguage('tr');
    assert.equal(i18next.t('x'), 'TL karşılığı');
    await i18next.changeLanguage('en');
    assert.equal(i18next.t('x'), 'TRY value');
    setBase('USD');
    assert.equal(i18next.t('x'), 'USD value');
    await i18next.changeLanguage('tr');
    assert.equal(i18next.t('x'), 'USD karşılığı');
  });

  await check('yeni alan için cihazdan ana birim', async () => {
    const cases = [
      [{ languageCode: 'tr', regionCode: 'TR', currencyCode: 'TRY' }, 'TRY'],
      [{ languageCode: 'tr', regionCode: 'DE', currencyCode: 'EUR' }, 'TRY'], // yurt dışındaki Türk kullanıcı
      [{ languageCode: 'en', regionCode: 'TR', currencyCode: 'TRY' }, 'TRY'], // Türkiye'de İngilizce telefon
      [{ languageCode: 'en', regionCode: 'US', currencyCode: 'USD' }, 'USD'],
      [{ languageCode: 'de', regionCode: 'DE', currencyCode: 'EUR' }, 'EUR'],
      [{ languageCode: 'en', regionCode: 'GB', currencyCode: 'GBP' }, 'USD'],
      [{ languageCode: 'en', regionCode: null, currencyCode: null }, 'USD'],
    ];
    for (const [locale, expected] of cases) {
      deviceLocale = locale;
      assert.equal(base.detectDeviceBaseCurrency(), expected, JSON.stringify(locale));
    }
  });

  await check('sunucudan gelen birim kaydedilir; yalnızca gerçek değişiklik geçersiz kılma ister', async () => {
    useWorkspaceStore.setState({ activeWorkspaceId: 'a', baseCurrencyByWorkspace: {} });
    assert.equal(base.rememberWorkspaceBaseCurrencies([{ id: 'a', default_value_unit_code: 'TRY' }]), false);
    assert.equal(base.getBaseCurrency(), 'TRY');
    assert.equal(base.rememberWorkspaceBaseCurrencies([{ id: 'a', default_value_unit_code: 'TRY' }]), false);
    assert.equal(base.rememberWorkspaceBaseCurrencies([{ id: 'a', default_value_unit_code: 'USD' }]), true);
    assert.equal(base.getBaseCurrency(), 'USD');
    assert.equal(base.rememberWorkspaceBaseCurrencies([{ id: 'b', default_value_unit_code: 'EUR' }]), true);
    assert.equal(base.getBaseCurrency('b'), 'EUR');
  });

  console.log(`\n${passed} base currency checks passed. No network or database access.`);
})().catch((error) => { console.error(error); process.exit(1); });
