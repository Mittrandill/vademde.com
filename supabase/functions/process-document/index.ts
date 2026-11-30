// docs/04-ocr-belge-isleme.md — belge sınıflandırma ve alan çıkarımı.
// §7.1-7.9 belge türüne özel derin alanlar (kredi taksit tablosu, kart ekstresi
// işlemleri, fatura/makbuz satırları) ve §7.10 ortak yapılandırılmış çıktı birlikte.
// docs/06-teknik-mimari.md §10.3 — Gemini API anahtarı istemcide bulunmaz,
// OCR işi bu Edge Function üzerinden yürütülür.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { recordAiUsage } from '../_shared/aiUsage.ts';
import { resolveDocumentParties } from '../_shared/documentParties.ts';
import { categoryNameVariants } from '../_shared/categoryNames.ts';
import { workspaceBaseCurrency } from '../_shared/baseCurrency.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!;
// 2.5 Flash 2026-12-01'de kapanıyor. 3.5 Flash-Lite, scripts/ocr-eval karşılaştırmasında aynı
// doğrulukla yaklaşık yarı maliyet ve 3 kat hız verdi. Model bu env var ile değiştirilebilir.
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
// Primary model katı bir hatayla (bozuk JSON, boş çıktı, HTTP hatası) başarısız olursa
// tek seferlik denenir. Yalnızca gerçekten zor/sorunlu belgelerde tetiklenmesi beklenir;
// tetiklenme oranı document_extractions.model üzerinden izlenmelidir.
const GEMINI_FALLBACK_MODEL = Deno.env.get('GEMINI_FALLBACK_MODEL') ?? 'gemini-3.8-flash';

// Gemini inline_data ile gönderilen istek toplam ~20 MB ile sınırlıdır; base64 ham dosyayı
// ~%33 şişirir, ayrıca prompt + şema da yer kaplar. Çok sayfalı ekstre bu sınırı aşınca
// Gemini 4xx döndürüp belgeyi 'failed' yapıyordu; bunun yerine kullanıcıya net mesaj verilir.
const MAX_INLINE_FILE_BYTES = 14 * 1024 * 1024;

// Gemini çağrısı yanıtsız kalırsa arka plan görevi süresiz asılı kalmasın diye üst sınır.
// Fallback devreye girerse en kötü ihtimalle iki sıralı çağrı (≤240sn) yapılır; proje
// Supabase Pro+ planda olduğundan (400sn wall-clock) bu, kalan DB yazma işlemleri için
// yeterli pay bırakarak sığar. Free plana (150sn) geri dönülürse bu değer düşürülmeli.
const GEMINI_TIMEOUT_MS = 120_000;

// CORS: react-native-web istemcisi preflight (OPTIONS) gönderir; native istemci göndermez.
// Bu başlıklar olmadan OPTIONS 405 dönüyordu (bkz. edge loglarında OPTIONS|405).
const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// features/obligations/documentTypes.ts DOCUMENT_TYPES ve obligations_document_type_check
// kısıtıyla birebir aynı tutulmalıdır (bkz. supabase/migrations/
// 20260905121000_extend_obligation_document_types.sql).
const DOCUMENT_TYPES = [
  'kredi', 'kredi_karti_ekstresi', 'nakit_avans', 'cek', 'senet', 'fatura', 'abonelik', 'kira',
  'maas', 'vergi_sgk', 'tedarikci_borcu', 'musteri_alacagi', 'banka_dekontu', 'makbuz_fis',
  'sozlesme_odeme_plani', 'diger',
];

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    documentType: { type: 'STRING', enum: DOCUMENT_TYPES },
    documentTypeConfidence: { type: 'NUMBER' },
    direction: { type: 'STRING', enum: ['payable', 'receivable', 'income', 'expense', 'transfer'] },
    currency: { type: 'STRING' },
    // Tutarlar modelden ana birimde (TL) ondalık sayı olarak istenir, kuruşa çevirme işi
    // koda aittir — bkz. toMinor(). Modele "×100 yap" dedirtmek, Türkçe binlik ayıracıyla
    // birleşince 2.000,00 TL'yi 20.000 TL olarak yazdıran bir hata sınıfı üretiyordu.
    totalAmount: { type: 'NUMBER' },
    // Belgede yazdığı haliyle, ayıraçlarıyla birlikte ham metin ("2.000,00 TL"). Kod bunu
    // kendi ayrıştırıcısıyla çözüp modelin verdiği sayıyla karşılaştırır; ikisi tutmazsa
    // ham metinden çözülen değer esas alınır ve kullanıcıya uyarı düşülür.
    totalAmountRaw: { type: 'STRING', nullable: true },
    issueDate: { type: 'STRING', nullable: true },
    dueDate: { type: 'STRING', nullable: true },
    counterpartyName: { type: 'STRING', nullable: true },
    counterpartyTaxNumber: { type: 'STRING', nullable: true },
    counterpartyIban: { type: 'STRING', nullable: true },
    documentNumber: { type: 'STRING', nullable: true },
    // Model kategori ADI döner (id değil, model kategori id'lerini bilemez) — sistem bunu
    // workspace'in mevcut kategorileriyle eşleştirip suggested_category_id'yi doldurur
    // (bkz. aşağıdaki suggestedCategoryId eşleştirmesi, runProcessing içinde).
    suggestedCategory: { type: 'STRING', nullable: true },
    paymentMethod: {
      type: 'STRING',
      nullable: true,
      enum: ['nakit', 'kredi_karti', 'banka_karti', 'havale_eft', 'cek', 'bilinmiyor'],
    },
    warnings: { type: 'ARRAY', items: { type: 'STRING' } },
    warningsEn: { type: 'ARRAY', items: { type: 'STRING' } },
    missingRequiredFields: { type: 'ARRAY', items: { type: 'STRING' } },
    fields: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          fieldName: { type: 'STRING' },
          rawValue: { type: 'STRING', nullable: true },
          normalizedValue: { type: 'STRING', nullable: true },
          confidence: { type: 'NUMBER' },
        },
        required: ['fieldName', 'confidence'],
      },
    },
    // docs §7.3 — yalnızca documentType "kredi" olduğunda doldurulur.
    installmentPlan: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        bankName: { type: 'STRING', nullable: true },
        loanType: { type: 'STRING', nullable: true },
        totalRepayment: { type: 'NUMBER', nullable: true },
        installmentCount: { type: 'INTEGER', nullable: true },
        interestRatePercent: { type: 'NUMBER', nullable: true },
        installments: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              installmentNumber: { type: 'INTEGER' },
              dueDate: { type: 'STRING' },
              principal: { type: 'NUMBER', nullable: true },
              interest: { type: 'NUMBER', nullable: true },
              tax: { type: 'NUMBER', nullable: true },
              installmentAmount: { type: 'NUMBER' },
              remainingPrincipal: { type: 'NUMBER', nullable: true },
            },
            required: ['installmentNumber', 'dueDate', 'installmentAmount'],
          },
        },
      },
    },
    // docs §7.4 — yalnızca documentType "kredi_karti_ekstresi" olduğunda doldurulur.
    cardStatement: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        bankName: { type: 'STRING', nullable: true },
        cardLastFourDigits: { type: 'STRING', nullable: true },
        statementDate: { type: 'STRING', nullable: true },
        minimumPayment: { type: 'NUMBER', nullable: true },
        previousDebt: { type: 'NUMBER', nullable: true },
        totalSpending: { type: 'NUMBER', nullable: true },
        transactions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              date: { type: 'STRING' },
              description: { type: 'STRING' },
              amount: { type: 'NUMBER' },
              transactionType: {
                type: 'STRING',
                enum: ['purchase', 'payment', 'refund', 'fee', 'interest', 'cash_advance', 'unknown'],
              },
              // Satırın gider kategorisi — PROMPT'a eklenen workspace kategori listesinden
              // birebir bir ad (bkz. buildCategoryPrompt). Sunucu bunu id'ye eşler.
              category: { type: 'STRING', nullable: true },
            },
            required: ['date', 'description', 'amount', 'transactionType'],
          },
        },
      },
    },
    // docs §7.5/§7.8 — fatura ve makbuz/fiş satırları.
    lineItems: {
      type: 'ARRAY',
      nullable: true,
      items: {
        type: 'OBJECT',
        properties: {
          description: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unitPrice: { type: 'NUMBER', nullable: true },
          taxRatePercent: { type: 'NUMBER', nullable: true },
          lineTotal: { type: 'NUMBER' },
        },
        required: ['description', 'lineTotal'],
      },
    },
    // docs §7.7 — yalnızca documentType "banka_dekontu" olduğunda doldurulur. Dekont gelecekteki
    // bir borç değil, gerçekleşmiş bir para hareketidir; istemci bu alanlarla "Ödeme sonucu"
    // ekranını çizer ve mevcut borç/alacakla eşleştirme önerir (bkz. app/documents/[id]/receipt.tsx).
    receiptDetails: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        bankName: { type: 'STRING', nullable: true },
        senderName: { type: 'STRING', nullable: true },
        senderIban: { type: 'STRING', nullable: true },
        recipientName: { type: 'STRING', nullable: true },
        recipientIban: { type: 'STRING', nullable: true },
        transferType: { type: 'STRING', nullable: true, enum: ['havale', 'eft', 'fast', 'diger'] },
        referenceNo: { type: 'STRING', nullable: true },
        description: { type: 'STRING', nullable: true },
        fee: { type: 'NUMBER', nullable: true },
        transactionDateTime: { type: 'STRING', nullable: true },
      },
    },
    // Çek ve senedin tarafları ayrı okunur; yön ve cariyi documentParties.ts belirler.
    instrumentDetails: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        bankName: { type: 'STRING', nullable: true },
        payerName: { type: 'STRING', nullable: true },
        payeeName: { type: 'STRING', nullable: true },
      },
    },
    // docs §7.5 — fatura özel alanları.
    invoiceDetails: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        invoiceNumber: { type: 'STRING', nullable: true },
        ettn: { type: 'STRING', nullable: true },
        sellerName: { type: 'STRING', nullable: true },
        sellerTaxNumber: { type: 'STRING', nullable: true },
        buyerName: { type: 'STRING', nullable: true },
        buyerTaxNumber: { type: 'STRING', nullable: true },
        subtotal: { type: 'NUMBER', nullable: true },
        vatTotal: { type: 'NUMBER', nullable: true },
        discount: { type: 'NUMBER', nullable: true },
        grandTotal: { type: 'NUMBER', nullable: true },
      },
    },
  },
  required: [
    'documentType', 'documentTypeConfidence', 'direction', 'totalAmount',
    'fields', 'warnings', 'warningsEn', 'missingRequiredFields',
  ],
};

const PROMPT = `Bu görsel bir finansal belgedir (çek, senet, fatura, makbuz, dekont, kredi ödeme planı, kredi kartı ekstresi, abonelik faturası veya benzeri).
Görevin belgeyi sınıflandırıp aşağıdaki şemaya uygun yapılandırılmış JSON döndürmek.

Genel kurallar:
- TUTARLAR EN KRİTİK ALANDIR. Tüm tutar alanlarını belgenin ANA para biriminde (TL, kuruş değil) ondalık sayı olarak döndür. Kuruşa çevirme, 100 ile çarpma gibi bir işlem YAPMA; bunu sistem kendisi yapar.
- Türkçe finansal belgelerde binlik ayıracı nokta, ondalık ayıracı virgüldür. "2.000,00 TL" iki bin TL demektir -> 2000.00 döndür (20000 veya 200000 DEĞİL). "185.000,00 TL" -> 185000.00. "1.234,56" -> 1234.56.
- JSON çıktısında sayıları daima nokta ondalık ayıracıyla ve binlik ayıracı olmadan yaz.
- totalAmountRaw alanına, toplam tutarı belgede yazdığı haliyle, hiçbir şey değiştirmeden karakteri karakterine kopyala (ör. "2.000,00 TL"). Sistem bu ham metni kendi ayrıştırıcısıyla çözüp senin verdiğin sayıyla karşılaştırır; bu yüzden ham metnin birebir doğru olması, tahmin edilmemesi gerekir. Belgede net bir toplam yoksa null bırak.
- Bir tutarı okuyamıyor veya emin olamıyorsan uydurma; ilgili alanı null bırak ve missingRequiredFields'a ekle.
- Çek veya senet belgesinde rakamla ve yazıyla tutar birbirini tutmuyorsa warnings dizisine "Rakamla ve yazıyla tutar uyuşmuyor" ekle.
- warnings uyarılarını Türkçe yaz. warningsEn dizisine HER uyarının aynı sıradaki tam İngilizce çevirisini yaz; iki dizi aynı uzunlukta olmalı. Uyarı yoksa ikisi de boş dizi olsun. Ham belge değerlerini çeviride değiştirme.
- Tarihleri ISO 8601 (YYYY-MM-DD) formatında döndür; belge üzerinde yoksa null bırak.
- direction alanı için: ödeyecek taraf belirtilmişse veya belge bir borç niteliğindeyse "payable"; tahsil edilecekse "receivable"; belge zaten gerçekleşmiş bir gider ise "expense", gerçekleşmiş bir gelir ise "income"; hesaplar arası transfer ise "transfer".
- fields dizisine belgeden okuduğun her önemli alanı (banka, çek no, IBAN, hesap, imza notu vb.) fieldName/rawValue/normalizedValue/confidence olarak ekle. confidence 0-1 arası olmalı.
- Belgede bir IBAN geçiyorsa MUTLAKA fields dizisine fieldName="iban" olarak ekle ve normalizedValue'ya boşluksuz, büyük harfli hâlini yaz (ör. "TR330006100519786457841326"). Uygulama bankayı IBAN'ın içindeki banka kodundan kesin olarak belirliyor; banka adını doğru okusan bile IBAN'ı ayrıca yazmayı atlama. Birden fazla IBAN varsa belgeyi DÜZENLEYEN kurumun/hesap sahibinin IBAN'ını kullan.
- Emin olmadığın veya belgede bulunmayan alanlar için confidence düşük olsun ve missingRequiredFields dizisine ekle.
- suggestedCategory alanına, belgenin niteliğine en uygun YAYGIN bir Türkçe kişisel/işletme finans kategori adı yaz — kategori id'si DEĞİL, tam kategori adı (sistem bunu mevcut kategorilerle eşleştirir). Örnekler: market/süpermarket fişi -> "Market"; restoran/kafe fişi -> "Restoran / Kafe"; akaryakıt -> "Yakıt"; eczane/hastane -> "Sağlık"; elektrik/su/doğalgaz/internet/telefon faturası -> "Faturalar"; giyim mağazası -> "Giyim & Aksesuar"; elektronik/teknoloji mağazası -> "Teknoloji & Elektronik"; kira ödemesi -> "Kira"; maaş bordrosu/gelir belgesi -> "Maaş". Belgenin niteliği bu örneklerin hiçbirine net biçimde uymuyorsa (ör. çek, senet, kredi, banka dekontu gibi kategoriden bağımsız türler) null bırak — uydurma isim yazma.
- paymentMethod alanına ödemenin nasıl yapıldığını/yapılacağını yaz: nakit ödendiyse "nakit" (fişte "NAKİT" yazması veya nakit tutarı/para üstü satırı gibi işaretler); kredi kartıyla ödendiyse "kredi_karti"; banka/debit kartıyla ödendiyse "banka_karti"; havale/EFT ile ödendiyse/ödenecekse "havale_eft"; çekle ödendiyse "cek"; belgede ödeme yöntemi hiç belirtilmemişse null bırak (bilinmiyor değerini yalnızca belgede birden fazla/belirsiz yöntem izi varsa kullan).

Belge türüne özel kurallar:
- documentType "cek" ise: ÇEKİ DÜZENLEYEN/İMZALAYAN/KAŞELEYEN taraf (hesap sahibi, "keşideci") ÖDEMEYİ YAPACAK taraftır — borçludur. "___ emrine ödeyiniz" ibaresinden SONRA EL YAZISIYLA yazılan isim ise ÖDEMEYİ ALACAK taraftır (lehtar/alacaklı) — bu iki ismi ASLA birbirine karıştırma. Belgeyi tarayan kullanıcı, fiziksel çek genellikle tahsil edecek kişide bulunduğu için varsayılan olarak LEHTAR (alacaklı) kabul edilir: direction'ı "receivable" yap ve counterpartyName alanına KEŞİDECİNİN adını (imza/kaşe/hesap sahibi bilgisi, "emrine"deki el yazısı isim DEĞİL) yaz. Belgede kullanıcının kendi imzası/kaşesi keşideci olarak görünüyorsa (yani kullanıcı çeki kendisi düzenlemişse) bunun yerine direction "payable", counterpartyName ise "emrine" kısmındaki lehtar adı olmalıdır — ama bu yalnızca kullanıcının kendi adı/işletmesi keşideci tarafında açıkça görünüyorsa geçerlidir, aksi halde varsayılan (receivable + keşideci adı) kullanılır. Kullanıcı yön ve tarafı onay ekranında düzeltebilir.
- documentType "senet" ise aynı ayrım geçerlidir: senedi İMZALAYAN taraf borçludur (ödeyecek), senette adı geçen alacaklı ise tahsil edecek taraftır. Aynı varsayım: tarayan kullanıcı genellikle alacaklıdır (direction "receivable"), counterpartyName borçlunun adıdır — kullanıcının kendisi borçlu tarafında açıkça görünmedikçe.
- documentType "cek" ise instrumentDetails alanını doldur: bankName çeki basan bankadır (hesap sahibi veya lehtar değil); payerName keşidecidir; payeeName "emrine" ifadesinin yanındaki lehtardır. Tarafları önce konuma ve etikete göre ayır: "Keşideci", "Hesap Sahibi", imza/kaşe bölgesindeki ad payerName; "emrine ödeyiniz" yanındaki ad payeeName. Genelde keşideci bilgisayar yazısıyla basılı, lehtar el yazısıyladır, ama lehtar da basılı olabilir; yazı tipi yalnızca destekleyici işarettir. Okuyamadığın adı tahmin etme, null bırak.
- documentType "senet" ise instrumentDetails alanını doldur: payerName senedi imzalayan borçlu, payeeName alacaklıdır; bankName null kalır.
- documentType "kredi" ise installmentPlan alanını doldur: her taksit satırı için vade, anapara, faiz, vergi, taksit tutarı ve kalan anapara. installmentPlan.totalRepayment toplam geri ödemedir, totalAmount kredi anaparasıdır. Belgede krediyi veren bankanın adı geçiyorsa (logo, başlık, "... Bankası A.Ş." ibaresi vb.) bunu HEM installmentPlan.bankName HEM DE counterpartyName alanına, birebir aynı şekilde yaz — kredide "kişi/firma" tarafı zaten bankanın kendisidir, bu iki alan farklı bankalar veya biri dolu diğeri boş olacak şekilde ASLA tutarsız olmamalı.
- documentType "kredi_karti_ekstresi" ise cardStatement alanını doldur: dönem borcu totalAmount'a, asgari ödeme minimumPayment'a yazılır; işlem satırlarını transactions dizisine ekle. Her satıra transactionType ata: normal alışveriş "purchase"; "ÖDEME", "KART ÖDEMESİ", "TAHSİLAT", "ÖDEME - TEŞEKKÜRLER" benzeri geçmiş dönem borç kapatma satırları "payment"; işyeri/ürün iadesi "refund"; üyelik/yıllık kart/komisyon/BSMV gibi ücretler "fee"; akdi/gecikme faizi "interest"; nakit çekim/avans "cash_advance"; güvenle ayıramadığın satır "unknown". Ödeme ve iadeleri ASLA purchase olarak sınıflandırma. Her purchase/fee/interest/cash_advance satırının category alanına, işyeri adına bakarak (ör. "STARBUCKS" -> kafe, "SHELL"/"OPET" -> yakıt, "MIGROS"/"A101" -> market, "NETFLIX"/"SPOTIFY" -> abonelik, "TURKCELL" -> telefon, "TRENDYOL"/"HEPSIBURADA" -> alışveriş, eczane -> sağlık, kart aidatı/BSMV/faiz -> banka/kart ücretleri) prompt sonunda verilen KATEGORİ LİSTESİNDEN en uygun adı BİREBİR yaz; listede uygun olan yoksa veya işyerini tanımıyorsan null bırak. payment ve refund satırlarında category null olsun. Satır amount değerlerini işaret kullanmadan pozitif sayı döndür; yön transactionType ile belirlenir. Ekstrelerde tutarlar sık sık binlik ayıraçlı yazılır ("1.250,75") — ayıraçları ondalık sanma. dueDate ekstrenin SON ÖDEME TARİHİDİR (kesim/ekstre tarihi değil) — bu tarih, uygulamanın hangi ayın ekstresi olduğunu otomatik belirlemesi için kullanılır, bu yüzden doğru tarih alanının seçilmesi kritiktir; kesim tarihiyle karıştırma. Kesim tarihi varsa (statementDate alanı) onu cardStatement.statementDate'e yaz. Ekstreyi veren bankanın adını HEM cardStatement.bankName HEM DE counterpartyName alanına, birebir aynı şekilde yaz (kredi kartı ekstresinde de "kişi/firma" tarafı bankadır).
- documentType "fatura" ise invoiceDetails ve lineItems alanlarını doldur; counterpartyName alanına SATICI (invoiceDetails.sellerName ile birebir aynı) adını yaz — alıcı değil. invoiceDetails.buyerName alanına alıcıyı yaz. Fatura veya abonelik faturasında üzerinde açıkça "ödendi", "tahsil edildi" ya da ödeme kaydı yoksa direction "expense" değil "payable" olmalıdır.
- documentType "makbuz_fis" ise lineItems alanını doldur (varsa); counterpartyName alanına fişi/makbuzu düzenleyen İŞLETMENİN (market, mağaza, restoran vb. — fişin başlığında/kaşesinde geçen ad) adını yaz, alıcı/müşteri değil.
- documentType "banka_dekontu" ise receiptDetails alanını doldur: bankName dekontu düzenleyen banka; senderName/senderIban parayı GÖNDEREN (hesabından çıkan) taraf; recipientName/recipientIban parayı ALAN taraf; transferType havale/eft/fast (belirtilmemişse "diger"); referenceNo dekontun referans/işlem/sıra numarası; description gönderim açıklaması; fee varsa işlem masrafı (ana para biriminde); transactionDateTime işlem tarihi ve saati (ISO 8601, saat yoksa yalnızca tarih). totalAmount gönderilen tutardır (masraf HARİÇ). direction: dekont gerçekleşmiş bir para hareketidir; belgeyi tarayan kullanıcının parayı GÖNDEREN taraf olduğu varsayılır ve direction "expense" olur; kullanıcının parayı ALDIĞI belli ise (alıcı olarak kendi adı/IBAN'ı görünüyorsa) "income". Hesaplar arası kendi hesapları arasındaki transferde "transfer". counterpartyName karşı tarafın adıdır (gönderen değil alıcı; kullanıcı alıcıysa gönderen). Dekont bir borç DEĞİLDİR: dueDate'i null bırak ve issueDate'e işlem tarihini yaz. Bu bir dekonttur, makbuz/fiş veya fatura ile karıştırma: "gönderen", "alıcı", "IBAN", "EFT/Havale/FAST", "referans no" ibareleri dekonta işaret eder.
- Diğer türlerde installmentPlan, cardStatement, lineItems, invoiceDetails, receiptDetails, instrumentDetails alanlarını null/boş bırak.
- Yalnızca şemaya uyan JSON döndür, başka açıklama ekleme.`;

interface ProcessRequest {
  documentId: string;
}

// Modelden gelen ana birim (TL) ondalık tutarı kuruşa çevirir. Bu dönüşüm bilinçli olarak
// modelde değil burada yapılır — bkz. PROMPT ve RESPONSE_SCHEMA notları.
function toMinor(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

// Belgede yazdığı haliyle kopyalanan ham tutar metnini kuruşa çevirir. Türkçe yazımda
// binlik ayıracı "." ondalık ayıracı ","dır ("2.000,00"); İngilizce belgelerde tersi
// olabilir, bu yüzden sonda gelen ayıraç ondalık kabul edilir. Mantık utils/money.ts
// içindeki parseAmount ile aynıdır; Edge Function ayrı bir Deno bundle'ı olduğundan
// paylaşılmak yerine burada tekrarlanır.
// commaThousands: belge USD ise yalnızca virgüllü ve virgülden sonra tam 3 hane olan yazım
// ("$1,234") binliktir. TL belgelerde virgül ondalıktır ("1,5") — bu durumda davranış değişmez.
function parseAmountTextToMinor(value: unknown, commaThousands = false): number | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned || !/\d/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized: string;

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSeparator = lastComma > lastDot ? ',' : '.';
    const thousandsSeparator = decimalSeparator === ',' ? '.' : ',';
    normalized = cleaned.split(thousandsSeparator).join('').replace(decimalSeparator, '.');
  } else if (lastComma >= 0) {
    normalized =
      commaThousands && cleaned.length - lastComma - 1 === 3 ? cleaned.split(',').join('') : cleaned.replace(',', '.');
  } else if (lastDot >= 0) {
    // Yalnızca nokta belirsiz: son noktadan sonra tam 3 hane varsa binlik ayıracıdır
    // ("2.000" -> 2000), aksi halde ondalıktır ("12.50" -> 12.5).
    normalized = cleaned.length - lastDot - 1 === 3 ? cleaned.split('.').join('') : cleaned;
  } else {
    normalized = cleaned;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}

// Büyük dosyalarda String.fromCharCode(...bytes) çağrı yığınını taşırdığı için
// parça parça (chunk) işlenir.
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Tek bir Gemini generateContent çağrısını yürütür; timeout, HTTP hata, boş çıktı ve
// bozuk JSON durumlarında fırlatır. runProcessing bunu önce primary sonra (gerekirse)
// fallback modeliyle çağırır — bkz. GEMINI_FALLBACK_MODEL notu yukarıda.
type TrackAttempt = (result: { ok: boolean; httpStatus: number | null; durationMs: number; response?: unknown }) => Promise<void>;

async function callGemini(
  model: string,
  mimeType: string,
  base64Data: string,
  promptSuffix: string,
  track: TrackAttempt
): Promise<any> {
  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), GEMINI_TIMEOUT_MS);
  const startedAt = Date.now();
  let geminiResponse: Response;
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        signal: abortController.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT + promptSuffix },
                { inline_data: { mime_type: mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      }
    );
  } catch (fetchError) {
    await track({ ok: false, httpStatus: null, durationMs: Date.now() - startedAt });
    if (fetchError instanceof Error && fetchError.name === 'AbortError') {
      throw new Error('Belge analizi zaman aşımına uğradı. Lütfen tekrar deneyin veya daha küçük bir belge yükleyin.');
    }
    throw fetchError;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!geminiResponse.ok) {
    await track({ ok: false, httpStatus: geminiResponse.status, durationMs: Date.now() - startedAt });
    throw new Error(`Gemini API hatası: ${geminiResponse.status} ${await geminiResponse.text()}`);
  }

  const geminiJson = await geminiResponse.json();
  const durationMs = Date.now() - startedAt;
  const outputText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!outputText) {
    await track({ ok: false, httpStatus: geminiResponse.status, durationMs, response: geminiJson });
    throw new Error('Gemini yanıtı boş');
  }

  try {
    const parsed = JSON.parse(outputText);
    await track({ ok: true, httpStatus: geminiResponse.status, durationMs, response: geminiJson });
    return parsed;
  } catch {
    await track({ ok: false, httpStatus: geminiResponse.status, durationMs, response: geminiJson });
    // Model bazen (özellikle uzun ekstrelerde MAX_TOKENS ile kesilince) geçersiz/yarım JSON
    // döndürebiliyor; korumasız JSON.parse burada throw edip belgeyi genel 500 ile bozuyordu.
    throw new Error('Belge okunamadı: analiz sonucu beklenen biçimde değil. Lütfen tekrar deneyin.');
  }
}

// "YYYY-AA-GG" (ardından saat gelebilir) biçiminde ve takvimde gerçekten var olan bir tarihse
// yalnızca tarih kısmını döndürür; aksi halde null. 31 Haziran, 29 Şubat (artık olmayan yıl)
// ya da serbest metin gibi değerler reddedilir.
function toValidIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

interface LineItemRow {
  workspace_id: string;
  document_id: string;
  kind:
    | 'line_item'
    | 'installment'
    | 'card_transaction'
    | 'card_purchase'
    | 'card_payment'
    | 'card_refund'
    | 'card_fee'
    | 'card_interest'
    | 'card_cash_advance'
    | 'card_unknown';
  sort_order: number;
  description: string | null;
  occurred_at: string | null;
  quantity: number | null;
  unit_price_minor: number | null;
  tax_minor: number | null;
  amount_minor: number;
  remaining_minor: number | null;
  suggested_category_id?: string | null;
}

type CategoryRef = { id: string; name: string };

const normalizeCategoryName = (s: string) => s.trim().toLocaleLowerCase('tr-TR');

// Modelin serbest metin kategori adını workspace'in MEVCUT kategorilerinden biriyle eşler:
// önce birebir, sonra kısmi (biri diğerini içeriyorsa). Eşleşme yoksa null — yeni
// kategori burada asla oluşturulmaz.
function matchCategoryId(name: unknown, categories: CategoryRef[]): string | null {
  if (typeof name !== 'string' || !name.trim() || categories.length === 0) return null;
  const target = normalizeCategoryName(name);
  const targets = categoryNameVariants(name).map(normalizeCategoryName);
  const exact = categories.find((c) => targets.includes(normalizeCategoryName(c.name)));
  if (exact) return exact.id;
  const partial = categories.find((c) => {
    const normalizedName = normalizeCategoryName(c.name);
    return normalizedName.includes(target) || target.includes(normalizedName);
  });
  return partial?.id ?? null;
}

// Ekstre satırlarını kategorize edebilmesi için modele workspace'in gider kategorileri
// verilir; model id değil, bu listeden birebir bir ad döndürür.
function buildCategoryPrompt(categories: CategoryRef[]): string {
  if (categories.length === 0) return '';
  const list = categories.map((c) => `- ${c.name}`).join('\n');
  return `\n\nKATEGORİ LİSTESİ (kredi kartı ekstresi satırlarının category alanı yalnızca bunlardan biri olabilir):\n${list}`;
}

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Yetkilendirme başlığı eksik' }), {
      status: 401,
      headers: jsonHeaders,
    });
  }

  const { documentId } = (await req.json()) as ProcessRequest;
  if (!documentId) {
    return new Response(JSON.stringify({ error: 'documentId zorunlu' }), { status: 400, headers: jsonHeaders });
  }

  // Çağıranın bu belgeye erişimi olup olmadığını RLS ile doğrula (anon key + kullanıcı JWT).
  const authedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: document, error: documentError } = await authedClient
    .from('financial_documents')
    .select('*')
    .eq('id', documentId)
    .single();

  if (documentError || !document) {
    return new Response(JSON.stringify({ error: 'Belge bulunamadı veya erişim yok' }), {
      status: 404,
      headers: jsonHeaders,
    });
  }

  const { data: canEdit, error: permissionError } = await authedClient.rpc('can_edit_workspace', {
    target_workspace_id: document.workspace_id,
  });
  if (permissionError || canEdit !== true) {
    return new Response(JSON.stringify({ error: 'Belge işleme için düzenleme yetkisi gerekir' }), {
      status: 403, headers: jsonHeaders,
    });
  }
  if (!['uploaded', 'failed', 'ready_for_review'].includes(document.status)) {
    return new Response(JSON.stringify({ error: 'Bu belge mevcut durumunda yeniden işlenemez' }), {
      status: 409, headers: jsonHeaders,
    });
  }
  // Service role depolama RLS'ini atlar: yol, kaydın çalışma alanının klasöründe olmalı.
  if (!String(document.storage_path ?? '').startsWith(`${document.workspace_id}/`)) {
    return new Response(JSON.stringify({ error: 'Belge yolu geçersiz' }), { status: 400, headers: jsonHeaders });
  }

  // Depolama ve yazma işlemleri için service role (RLS'yi atlar, yalnızca sunucu tarafında).
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Resolve the document's workspace using the caller's JWT. No caller-supplied
  // owner/plan is trusted, and the owner's private subscription remains hidden.
  const { data: entitlements, error: entitlementError } = await authedClient.rpc('get_workspace_entitlements', {
    p_workspace_id: document.workspace_id,
  });
  if (entitlementError || !entitlements) {
    return new Response(JSON.stringify({ error: 'Çalışma alanı yetkileri okunamadı' }), { status: 403, headers: jsonHeaders });
  }
  const planLimits = entitlements.limits;
  const { data: reservationId, error: reservationError } = await authedClient.rpc('reserve_workspace_ocr', {
    p_document_id: documentId,
  });
  if (reservationError || !reservationId) {
    const quotaExceeded = reservationError?.message.includes('OCR_QUOTA_EXCEEDED') ?? false;
    return new Response(JSON.stringify({
      error: quotaExceeded ? 'Aylık OCR kotanız doldu' : 'Belge işleme başlatılamadı', quotaExceeded,
    }), { status: quotaExceeded ? 402 : 409, headers: jsonHeaders });
  }
  const { data: job, error: jobError } = await adminClient.from('document_processing_jobs').insert({
    workspace_id: document.workspace_id, document_id: documentId,
    status: 'processing', started_at: new Date().toISOString(),
  }).select('id').single();
  const { error: processingError } = jobError ? { error: jobError } : await adminClient
    .from('financial_documents').update({ status: 'processing' }).eq('id', documentId);
  if (processingError || !job) {
    await adminClient.rpc('finish_workspace_ocr', { p_reservation_id: reservationId, p_success: false });
    if (job) await adminClient.from('document_processing_jobs').update({ status: 'failed', last_error: processingError?.message }).eq('id', job.id);
    return new Response(JSON.stringify({ error: 'Belge işleme başlatılamadı' }), { status: 500, headers: jsonHeaders });
  }

  // İstemciyi 13-74 sn sürebilen Gemini çağrısından ayırıyoruz: ağır iş (indir → Gemini →
  // ayrıştır → yaz) EdgeRuntime.waitUntil ile arka planda çalışır, handler hemen 202 döner.
  // İstemci zaten belge status'ünü poll ediyor (app/(tabs)/tara.tsx documentQuery), bu yüzden
  // fonksiyonun tam yanıtını beklemesine gerek yok — böylece mobil tarafta uzun bekleme/zaman
  // aşımı kaynaklı "boş dönme/çökme" ortadan kalkar. Hata durumunda status='failed' + job
  // last_error yazılır ve istemci bunu poll ile görür.
  // docs/07-guvenlik-gizlilik.md §11.3 — kullanıcı "işlem sonrası sakla"yı kapattıysa
  // (retain_original=false) ham belge artık gerekmez; Gemini analizini bitirdiğimiz an
  // (başarılı ya da başarısız fark etmez) siliniyor — kullanıcının onay ekranını
  // bitirmesini beklemek gibi belirsiz bir süre boyunca (terk edilirse süresiz) hassas
  // finansal belgeyi bucket'ta bekletmemek için. Başarılı akışta silme tamamlanmadan
  // belge ready_for_review yapılmaz; böylece istemci silme ile yarışıp artık saklanmaması
  // gereken dosya için imzalı URL alamaz.
  async function deleteOriginalIfNotRetained(): Promise<void> {
    if (document.retain_original !== false) return;

    const { error } = await adminClient.storage
      .from('financial-documents')
      .remove([document.storage_path]);

    if (error) {
      throw new Error(`Ham belge silinemedi: ${error.message}`);
    }
  }

  // Ana işlem zaten hata verdiyse temizlik hatası asıl hatayı gölgelememeli. Yine de
  // Storage istemcisinin döndürdüğü error açıkça kontrol edilir ve sunucu logunda görünür.
  async function deleteOriginalBestEffort(): Promise<void> {
    try {
      await deleteOriginalIfNotRetained();
    } catch (error) {
      console.error(
        'Ham belge temizlenemedi',
        error instanceof Error ? error.message : 'Bilinmeyen Storage hatası'
      );
    }
  }

  const runProcessing = async () => {
   try {
    const { data: fileBlob, error: downloadError } = await adminClient.storage
      .from('financial-documents')
      .download(document.storage_path);
    if (downloadError || !fileBlob) throw new Error(`Belge indirilemedi: ${downloadError?.message}`);

    const arrayBuffer = await fileBlob.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_INLINE_FILE_BYTES) {
      throw new Error(
        'Belge çok büyük (14 MB üzeri). Lütfen daha düşük çözünürlükte tarayın veya çok sayfalı ekstreyi bölerek yükleyin.'
      );
    }
    const base64 = arrayBufferToBase64(arrayBuffer);

    // Gider kategorileri hem ekstre satırı kategorizasyonu (PROMPT eki) hem de belge geneli
    // suggestedCategory eşleştirmesi için bir kez okunur. Okunamazsa tarama bozulmaz —
    // yalnızca kategori önerisi gelmez.
    const { data: expenseCategoryRows } = await adminClient
      .from('categories')
      .select('id, name')
      .eq('workspace_id', document.workspace_id)
      .eq('kind', 'expense');
    const expenseCategories: CategoryRef[] = expenseCategoryRows ?? [];
    const categoryPrompt = buildCategoryPrompt(expenseCategories);

    // Önce ucuz primary model denenir; yalnızca katı bir hatayla (HTTP hatası, boş çıktı,
    // bozuk JSON) başarısız olursa tek seferlik pahalı fallback modeline geçilir. Düşük
    // confidence gibi "yumuşak" sinyaller bilinçli olarak tetikleyici değildir — bkz.
    // GEMINI_FALLBACK_MODEL notu.
    let parsed: any;
    let modelUsed = GEMINI_MODEL;
    const usageRequestId = crypto.randomUUID();
    const trackAttempt = (model: string, isFallback: boolean): TrackAttempt => (result) =>
      recordAiUsage(adminClient, {
        ...result,
        feature: 'ocr',
        workspaceId: document.workspace_id,
        plan: entitlements.plan,
        requestId: usageRequestId,
        model,
        isFallback,
      });
    try {
      parsed = await callGemini(GEMINI_MODEL, document.mime_type, base64, categoryPrompt, trackAttempt(GEMINI_MODEL, false));
    } catch (primaryError) {
      console.warn(
        `Primary model (${GEMINI_MODEL}) başarısız, fallback deneniyor (${GEMINI_FALLBACK_MODEL}):`,
        primaryError instanceof Error ? primaryError.message : primaryError
      );
      modelUsed = GEMINI_FALLBACK_MODEL;
      parsed = await callGemini(GEMINI_FALLBACK_MODEL, document.mime_type, base64, categoryPrompt, trackAttempt(GEMINI_FALLBACK_MODEL, true));
    }

    // Toplam tutar iki bağımsız yoldan elde edilir: modelin verdiği ondalık sayı ve
    // belgeden birebir kopyalanan ham metnin kod tarafından ayrıştırılması. İkisi
    // tutmuyorsa deterministik olan (ham metin) esas alınır ve kullanıcı onay ekranında
    // görsün diye uyarı düşülür — docs/04-ocr-belge-isleme.md gereği düşük güvenli alan
    // işaretlenir, sessizce yanlış tutar yazılmaz.
    const warnings: string[] = Array.isArray(parsed.warnings) ? [...parsed.warnings] : [];
    const warningsEn: (string | null)[] = Array.isArray(parsed.warningsEn) && parsed.warningsEn.length === warnings.length
      ? [...parsed.warningsEn]
      : warnings.map(() => null);

    // Tarafları kendi adlarımızla karşılaştırıp yön ve cariyi belirler. Ad okunamazsa modelin
    // sonucu değişmeden kalır; bu adım OCR'ı hiçbir zaman başarısız yapmaz.
    try {
      const { data: workspaceRow } = await adminClient
        .from('workspaces')
        .select('name, owner_id')
        .eq('id', document.workspace_id)
        .maybeSingle();
      const { data: ownerProfile } = workspaceRow?.owner_id
        ? await adminClient.from('profiles').select('full_name').eq('id', workspaceRow.owner_id).maybeSingle()
        : { data: null };
      const parties = resolveDocumentParties(parsed, [workspaceRow?.name, ownerProfile?.full_name]);
      parsed.direction = parties.direction ?? parsed.direction;
      parsed.counterpartyName = parties.counterpartyName;
      if (parties.warning) {
        warnings.push(parties.warning.tr);
        warningsEn.push(parties.warning.en);
      }
    } catch (partyError) {
      console.warn('Taraf eşleştirmesi atlandı:', partyError instanceof Error ? partyError.message : partyError);
    }
    // Model takvimde olmayan tarihler üretebiliyor (ör. "2027-06-31"); bunlar Postgres'e
    // yazılınca tüm iş "date/time field value out of range" ile düşüyordu. Geçersiz tarih
    // boşaltılır, alan düşük güvenli işaretlenir ve kullanıcı onay ekranında tarihi kendisi
    // girer — belgenin geri kalan sonuçları kaybolmaz.
    const invalidDateFields: { fieldName: string; raw: string }[] = [];
    const checkDate = (value: unknown, fieldName: string): string | null => {
      if (value === null || value === undefined || value === '') return null;
      const valid = toValidIsoDate(value);
      if (valid === null) invalidDateFields.push({ fieldName, raw: String(value) });
      return valid;
    };
    parsed.issueDate = checkDate(parsed.issueDate, 'issueDate');
    parsed.dueDate = checkDate(parsed.dueDate, 'dueDate');
    if (parsed.cardStatement) {
      parsed.cardStatement.statementDate = checkDate(parsed.cardStatement.statementDate, 'statementDate');
    }
    if (parsed.receiptDetails?.transactionDateTime) {
      const raw = String(parsed.receiptDetails.transactionDateTime);
      if (checkDate(raw.slice(0, 10), 'transactionDateTime') === null) parsed.receiptDetails.transactionDateTime = null;
    }
    if (Array.isArray(parsed.installmentPlan?.installments)) {
      for (const item of parsed.installmentPlan.installments) {
        if (item) item.dueDate = checkDate(item.dueDate, 'installmentDueDate');
      }
    }
    if (Array.isArray(parsed.cardStatement?.transactions)) {
      for (const item of parsed.cardStatement.transactions) {
        if (item) item.date = checkDate(item.date, 'transactionDate');
      }
    }
    if (invalidDateFields.length > 0) {
      const rawList = [...new Set(invalidDateFields.map((f) => f.raw))].join(', ');
      warnings.push(`Tarih okunamadı (${rawList}); lütfen tarihi kontrol edip girin.`);
      warningsEn.push(`A date could not be read (${rawList}); please check and enter the date.`);
    }

    const modelTotalMinor = toMinor(parsed.totalAmount);
    const rawTotalMinor = parseAmountTextToMinor(parsed.totalAmountRaw, parsed.currency === 'USD');
    let totalAmountMinor = rawTotalMinor ?? modelTotalMinor ?? 0;
    let totalAmountConfidence: number | null = null;

    if (rawTotalMinor !== null && modelTotalMinor !== null && rawTotalMinor !== modelTotalMinor) {
      totalAmountMinor = rawTotalMinor;
      totalAmountConfidence = 0.4;
      warnings.push(
        `Tutar okuması belirsiz: belgede "${parsed.totalAmountRaw}" yazıyor. ` +
          `Kaydedilen tutar ${(rawTotalMinor / 100).toFixed(2)}; lütfen doğrulayın.`
      );
      warningsEn.push(
        `Uncertain amount reading: the document says "${parsed.totalAmountRaw}". ` +
          `The recorded amount is ${(rawTotalMinor / 100).toFixed(2)}; please verify it.`
      );
    }
    parsed.warnings = warnings;
    parsed.warningsEn = warningsEn;

    await adminClient.from('document_extractions').insert({
      workspace_id: document.workspace_id,
      document_id: documentId,
      provider: 'gemini',
      model: modelUsed,
      structured_output: parsed,
    }).throwOnError();

    const fieldRows = (Array.isArray(parsed.fields) ? parsed.fields : []).map(
      (field: Record<string, unknown>) => ({
        workspace_id: document.workspace_id,
        document_id: documentId,
        field_name: field.fieldName,
        raw_value: field.rawValue ?? null,
        normalized_value: field.normalizedValue ?? null,
        confidence: field.confidence ?? null,
      })
    );

    // Tutar mutabakatı tutmadıysa onay ekranındaki "Kontrol et — düşük güven" uyarısı
    // TUTAR alanının yanında çıksın diye alan adı review.tsx'in aradığı 'totalAmount'
    // olarak yazılır; modelin kendi totalAmount satırı varsa onun güveni de düşürülür.
    if (totalAmountConfidence !== null) {
      const existing = fieldRows.find(
        (row: { field_name: unknown }) =>
          String(row.field_name).toLowerCase() === 'totalamount'
      );
      if (existing) {
        existing.confidence = totalAmountConfidence;
        existing.raw_value = parsed.totalAmountRaw ?? existing.raw_value;
      } else {
        fieldRows.push({
          workspace_id: document.workspace_id,
          document_id: documentId,
          field_name: 'totalAmount',
          raw_value: parsed.totalAmountRaw ?? null,
          normalized_value: (totalAmountMinor / 100).toFixed(2),
          confidence: totalAmountConfidence,
        });
      }
    }

    // Geçersiz okunan üst düzey tarihler onay ekranında "Kontrol et" etiketiyle çıksın.
    for (const invalid of invalidDateFields) {
      if (invalid.fieldName !== 'issueDate' && invalid.fieldName !== 'dueDate') continue;
      const existing = fieldRows.find(
        (row: { field_name: unknown }) => String(row.field_name).toLowerCase() === invalid.fieldName.toLowerCase()
      );
      if (existing) {
        existing.confidence = 0;
        existing.raw_value = invalid.raw;
        existing.normalized_value = null;
      } else {
        fieldRows.push({
          workspace_id: document.workspace_id,
          document_id: documentId,
          field_name: invalid.fieldName,
          raw_value: invalid.raw,
          normalized_value: null,
          confidence: 0,
        });
      }
    }

    if (fieldRows.length > 0) {
      await adminClient.from('document_fields').insert(fieldRows).throwOnError();
    }

    const lineItemRows: LineItemRow[] = [];

    // Satır tutarları da modelden ana birimde gelir; kuruşa çevirme burada yapılır.
    // Çevrilemeyen (null/NaN) bir satır tutarı veritabanına 0 olarak yazılmaz — satır
    // tamamen atlanır, aksi halde kullanıcı onay ekranında sessizce 0,00 TL'lik bir
    // taksit/harcama görürdü.
    if (parsed.installmentPlan?.installments?.length) {
      parsed.installmentPlan.installments.forEach((item: Record<string, unknown>, index: number) => {
        const amountMinor = toMinor(item.installmentAmount);
        if (amountMinor === null) return;
        const interestMinor = toMinor(item.interest) ?? 0;
        const taxMinor = toMinor(item.tax) ?? 0;
        lineItemRows.push({
          workspace_id: document.workspace_id,
          document_id: documentId,
          kind: 'installment',
          sort_order: (item.installmentNumber as number) ?? index + 1,
          description: `Taksit ${item.installmentNumber ?? index + 1}`,
          occurred_at: (item.dueDate as string) ?? null,
          quantity: null,
          unit_price_minor: null,
          tax_minor: interestMinor + taxMinor || null,
          amount_minor: amountMinor,
          remaining_minor: toMinor(item.remainingPrincipal),
        });
      });
    }

    if (parsed.cardStatement?.transactions?.length) {
      parsed.cardStatement.transactions.forEach((item: Record<string, unknown>, index: number) => {
        const amountMinor = toMinor(item.amount);
        if (amountMinor === null) return;
        const transactionType = typeof item.transactionType === 'string' ? item.transactionType : 'unknown';
        const categorizable = transactionType !== 'payment' && transactionType !== 'refund';
        const kindByType: Record<string, LineItemRow['kind']> = {
          purchase: 'card_purchase',
          payment: 'card_payment',
          refund: 'card_refund',
          fee: 'card_fee',
          interest: 'card_interest',
          cash_advance: 'card_cash_advance',
          unknown: 'card_unknown',
        };
        lineItemRows.push({
          workspace_id: document.workspace_id,
          document_id: documentId,
          kind: kindByType[transactionType] ?? 'card_unknown',
          sort_order: index,
          description: (item.description as string) ?? null,
          occurred_at: (item.date as string) ?? null,
          quantity: null,
          unit_price_minor: null,
          tax_minor: null,
          amount_minor: Math.abs(amountMinor),
          remaining_minor: null,
          suggested_category_id: categorizable ? matchCategoryId(item.category, expenseCategories) : null,
        });
      });
    }

    if (parsed.lineItems?.length) {
      parsed.lineItems.forEach((item: Record<string, unknown>, index: number) => {
        const amountMinor = toMinor(item.lineTotal);
        if (amountMinor === null) return;
        lineItemRows.push({
          workspace_id: document.workspace_id,
          document_id: documentId,
          kind: 'line_item',
          sort_order: index,
          description: (item.description as string) ?? null,
          occurred_at: null,
          quantity: (item.quantity as number) ?? null,
          unit_price_minor: toMinor(item.unitPrice),
          tax_minor: null,
          amount_minor: amountMinor,
          remaining_minor: null,
        });
      });
    }

    if (lineItemRows.length > 0) {
      await adminClient.from('document_line_items').insert(lineItemRows).throwOnError();
    }

    // extracted_summary'nin anahtarları bilinçli olarak "*Minor" kalır: istemci (bkz.
    // app/documents/[id]/review.tsx) bu adlarla okur ve değerler kuruş cinsindendir —
    // değişen yalnızca modelden hangi biçimde alındığıdır.
    const extractedSummary: Record<string, unknown> = {};
    if (parsed.counterpartyTaxNumber) extractedSummary.counterpartyTaxNumber = parsed.counterpartyTaxNumber;
    if (parsed.instrumentDetails && (parsed.documentType === 'cek' || parsed.documentType === 'senet')) {
      extractedSummary.instrument = {
        bankName: parsed.instrumentDetails.bankName ?? null,
        payerName: parsed.instrumentDetails.payerName ?? null,
        payeeName: parsed.instrumentDetails.payeeName ?? null,
      };
    }
    if (parsed.installmentPlan) {
      extractedSummary.loan = {
        bankName: parsed.installmentPlan.bankName,
        loanType: parsed.installmentPlan.loanType,
        totalRepaymentMinor: toMinor(parsed.installmentPlan.totalRepayment),
        installmentCount: parsed.installmentPlan.installmentCount,
        interestRatePercent: parsed.installmentPlan.interestRatePercent,
      };
    }
    if (parsed.cardStatement) {
      extractedSummary.card = {
        bankName: parsed.cardStatement.bankName,
        cardLastFourDigits: parsed.cardStatement.cardLastFourDigits,
        statementDate: parsed.cardStatement.statementDate,
        minimumPaymentMinor: toMinor(parsed.cardStatement.minimumPayment),
        previousDebtMinor: toMinor(parsed.cardStatement.previousDebt),
        totalSpendingMinor: toMinor(parsed.cardStatement.totalSpending),
      };
    }
    if (parsed.receiptDetails) {
      extractedSummary.receipt = {
        ...parsed.receiptDetails,
        feeMinor: toMinor(parsed.receiptDetails.fee),
      };
    }
    if (parsed.invoiceDetails) {
      extractedSummary.invoice = {
        ...parsed.invoiceDetails,
        subtotalMinor: toMinor(parsed.invoiceDetails.subtotal),
        vatTotalMinor: toMinor(parsed.invoiceDetails.vatTotal),
        discountMinor: toMinor(parsed.invoiceDetails.discount),
        grandTotalMinor: toMinor(parsed.invoiceDetails.grandTotal),
      };
    }
    // review.tsx (bkz. paymentMethod tabanlı hesap eşleştirmesi) belge türünden bağımsız
    // olarak okur — bu yüzden loan/card/invoice gibi belge türüne özel bir alt nesneye değil,
    // extractedSummary'nin köküne yazılır.
    if (parsed.paymentMethod) {
      extractedSummary.paymentMethod = parsed.paymentMethod;
    }

    // Modelin serbest metin suggestedCategory'sini (bkz. PROMPT) workspace'in MEVCUT
    // kategorileriyle eşleştirir — id'yi bilemeyeceği için model yalnızca isim döner, eşleştirme
    // burada yapılır. Yalnızca var olan bir kategoriyle eşleşirse yazılır; yeni kategori burada
    // OLUŞTURULMAZ (aksi halde iptal edilen/hiç onaylanmayan taramalar bile kategori kirliliği
    // yaratırdı — bkz. aşağıdaki kişi/firma eşleştirmesiyle aynı ilke, review.tsx confirmMutation).
    let suggestedCategoryId: string | null = null;
    const categoryKind =
      parsed.direction === 'payable' || parsed.direction === 'expense'
        ? 'expense'
        : parsed.direction === 'receivable' || parsed.direction === 'income'
          ? 'income'
          : null;
    if (parsed.suggestedCategory && categoryKind === 'expense') {
      suggestedCategoryId = matchCategoryId(parsed.suggestedCategory, expenseCategories);
    } else if (parsed.suggestedCategory && categoryKind === 'income') {
      const { data: incomeCategories } = await adminClient
        .from('categories')
        .select('id, name')
        .eq('workspace_id', document.workspace_id)
        .eq('kind', 'income');
      suggestedCategoryId = matchCategoryId(parsed.suggestedCategory, incomeCategories ?? []);
    }

    // Ham belge saklanmayacaksa önce Storage'dan kaldırılır. Bu tamamlanmadan durumun
    // ready_for_review olması, poll eden istemcinin silinmek üzere olan belgeyi açmasına
    // neden oluyordu.
    // Dekont, Plus planındaki "Belge arşivi"nin parçasıdır: kullanıcı "işlem sonrası sakla"yı
    // kapatmış olsa bile dekont dosyası silinmez, ödeme kaydına tek dokunuşla açılabilsin diye
    // saklanır. Ücretsiz planda dekont yine okunur ama dosya silinir (arşiv özelliği yoktur).
    const keepReceiptFile = parsed.documentType === 'banka_dekontu' && planLimits.document_archive === true;
    if (!keepReceiptFile) await deleteOriginalIfNotRetained();

    await adminClient
      .from('financial_documents')
      .update({
        ...(keepReceiptFile ? { retain_original: true } : {}),
        status: 'ready_for_review',
        document_type: parsed.documentType,
        direction: parsed.direction,
        total_amount_minor: totalAmountMinor,
        // Belgede para birimi okunamadıysa çalışma alanının ana birimi (TRY alanda: TRY, önceki davranış).
        currency_code: parsed.currency ?? (await workspaceBaseCurrency(adminClient, document.workspace_id)),
        issue_date: parsed.issueDate ?? null,
        due_date: parsed.dueDate ?? null,
        document_number: parsed.documentNumber ?? null,
        counterparty_name: parsed.counterpartyName ?? null,
        overall_confidence: parsed.documentTypeConfidence ?? null,
        extracted_summary: Object.keys(extractedSummary).length > 0 ? extractedSummary : null,
        suggested_category_id: suggestedCategoryId,
      })
      .eq('id', documentId).throwOnError();

    // Commit the owner's reserved slot exactly once. Failed scans release it below.
    await adminClient.rpc('finish_workspace_ocr', {
      p_reservation_id: reservationId, p_success: true,
    }).throwOnError();

    const { error: completionError } = await adminClient
      .from('document_processing_jobs')
      .update({ status: 'succeeded', completed_at: new Date().toISOString() })
      .eq('id', job.id);
    if (completionError) console.error('Processing job completion failed', completionError.message);

    // Buraya ulaşıldıysa ham belge tercihe göre temizlenmiş, belge 'ready_for_review' ve
    // job 'succeeded' olarak yazılmıştır; istemci poll ile inceleme ekranına geçebilir.
   } catch (error) {
    const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
    await adminClient.rpc('finish_workspace_ocr', { p_reservation_id: reservationId, p_success: false });

    await adminClient.from('financial_documents').update({ status: 'failed' }).eq('id', documentId);
    await adminClient
      .from('document_processing_jobs')
      .update({ status: 'failed', last_error: message, completed_at: new Date().toISOString() })
      .eq('id', job.id);
    await deleteOriginalBestEffort();
   }
  };

  // @ts-ignore Deno edge runtime global — yanıt gönderildikten sonra işi arka planda sürdürür.
  EdgeRuntime.waitUntil(runProcessing());

  return new Response(JSON.stringify({ accepted: true, documentId }), {
    status: 202,
    headers: jsonHeaders,
  });
});
