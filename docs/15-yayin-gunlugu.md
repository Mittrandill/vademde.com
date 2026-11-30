# 15 — Yayın Günlüğü

Vademde'nin mağaza yayınlarının kaydı. Her sürüm için: hangi build, hangi mağazada,
hangi durumda ve içinde ne var. Yeni sürüm gönderildiğinde bu dosyanın başına eklenir.

Yayın altyapısıyla ilgili sabit bilgiler için bu dosyanın sonundaki
"Yayın altyapısı notları" bölümüne bakın.

---

## 1.1.0 — Sesli kayıt ve OCR iyileştirmeleri (2026-11-09)

Durum: **iOS 1.1.0 (57) App Store'da ve Android 1.1.0 (24, Firebase/FCM ile) Play production'da yayında (2026-11-12 itibarıyla).** Mikrofon ve ses modülü eklendiği için 1.0.9 kullanıcılarına OTA ile dağıtılamaz; runtime `1.1.0` olan build'ler OTA alabilir.

- **Çalışma alanı ana para birimi (2026-11-30).** Kaynak `7c3e087`, production OTA grubu `2be1892c-aed3-46c5-b16f-26dcb4bf633d` (iOS `01a22bc4-0b7b-785b-ad39-290cb9a40215`, Android `01a22bc4-0b7b-7d7d-9558-96e09dc64f68`), runtime `1.1.0`. Toplamlar, raporlar, cari bakiyeleri ve yeni kayıtların varsayılan birimi çalışma alanının ana para biriminden (`workspaces.default_value_unit_code`: TRY/USD/EUR) gelir; ayar Çalışma Alanları ekranında, yalnızca sahip. Yeni kurulumda öneri cihazdan (Türkçe/TR → TRY, USD/EUR bölgesi → o, diğer → USD). Bilinmeyen birim TRY sayılır, TRY yolu önceki hesapla birebir aynı. Sıra: migration `workspace_base_currency` uygulandı (depoda `20261128120000`; CHECK kısıtı + `setup_initial_workspaces(p_base_currency)`, uygulama anında 1.013 alanın hepsi TRY), sonra `ai-ask` v7, `generate-insights` v9, `send-cash-alerts` v7, `voice-intake` v6, `process-document` v32 deploy edildi (JWT açık), sonra OTA. Doğrulama: TypeScript, lint (önce/sonra 40 aynı), 84 finans regresyonu önce/sonra aynı, `npm run test:base-currency`, kart borcu/aidat, sunucu i18n ve sesli kayıt testleri geçti. Simülatör takıldığı için cihazda denenmedi.
- **Teklif kodu bildirimi (2026-11-26).** Kaynak `e282fcc`, production OTA grubu `7de84748-7e34-4515-9169-ede406eb7b5a` (iOS `01a216d3-b189-77bc-8392-77761b0e60ea`, Android `01a216d3-b189-7b02-983b-36f850fd2236`), runtime `1.1.0`. `services/notificationRouting.ts`: `{ type: 'offer_code', code }` verili bildirime dokununca iOS'ta sabit `apps.apple.com/redeem?ctx=offercodes&id=6796449470&code=<kod>` açılır (kod yalnızca A-Z/0-9). Kampanya: App Store Connect'te Plus Yıllık teklifi "Plus Yillik %10 Ozel Firsat" (ilk yıl peşin ₺1.349,99, yeni + süresi dolmuş aboneler), özel kod `VADEMDE10` (limit 500, bitiş 2026-12-10). OCR kotasının ≥3'ünü kullanmış, push jetonu olan 11 ücretsiz iOS kullanıcısına (12 cihaz) push 2026-11-28'de gönderildi: 12/12 Expo bileti ve APNs makbuzu `ok`. OTA alımı ölçülemiyor (istemci update ID bildirmiyor); OTA sonrası açılış izi yalnızca 1 kullanıcıda vardı. TypeScript ve lint geçti; cihazda denenmedi.
- **Boş vade tarihi reddi (2026-11-26).** Kaynak `decc943`, production OTA grubu `8e394e9b-e8b7-43ea-bcee-7619e096abb9` (iOS `01a216b2-a418-7954-81a7-a78bcb336b12`, Android `01a216b2-a418-7f09-a334-a9d0028e591b`), runtime `1.1.0`. 26 Kasım hata dışa aktarımında `invalid input syntax for type date` (22007, 7 kez, son 24 Kas 19:30): `app/obligations/new.tsx` düzenlemede `DateField`'ın yarım/temizlenmiş tarih için verdiği `''` değerini `obligations.due_date`'e gönderiyordu (14 Kasım düzeltmesi yalnızca belge onayını kapsıyordu). Plan düzenlemesi dışında vade geçerli ISO değilse kayıt "Geçerli bir vade tarihi girin." uyarısıyla durur. Diğer gruplar aksiyon gerektirmedi: `collect-error-logs` 500 / `JWT issued at future` (25 Kas 10:00, sonraki çalışmalar başarılı), `08006` + `57014` aynı saniyede istemci kopması, `P0001` yön/para birimi koruması beklenen iş kuralı, `Workspace access denied` (25 Kas 16:16, 2 kez) sürüm etiketi yok — eski mağaza paketi olası. TypeScript ve lint geçti; cihazda denenmedi.
- **Kart / ek hesap limitinde eksi değer (2026-11-25).** Kaynak `36a61ae`, production OTA grubu `79c8f4cb-a8fb-4a54-aa82-2b99f880efbc` (iOS `01a20f7f-6c45-7c3c-9364-71b3d30067f2`, Android `01a20f7f-6c45-774e-b85f-49e6a0198432`), runtime `1.1.0`. 24 Kasım hata dışa aktarımında `accounts_credit_limit_minor_check` (23514, 2 kez): kredi kartı limitine "-" ile yazılan değer `>= 0` kısıtına takılıp kayıt reddediliyordu. Kredi kartı limiti ve ek hesap limiti alanlarında eksi artık yazılabilir; limit büyüklük olduğu için mutlak değeri saklanır (DB kısıtı değişmedi). Aynı dışa aktarımdaki diğer gruplar aksiyon gerektirmedi: `send-reminders` 500 / `GET 555 /rest/v1/reminders` 20 Kasım'dan beri tekrarlamadı (`send-due-reminders` 7 günde 672 başarılı çalışma), `get_workspace_entitlements` yetki reddi oturumsuz istekten, `Ödeme bulunamadı` silinmiş ödemeye işlemden, `Admin and MFA required` admin paneli MFA kontrolünden. Paketlenen ağaçta commit edilmemiş `tsconfig.json` (`output` exclude) ve uygulamaya import edilmeyen test/doküman dosyaları vardı; pakete etkisi yok.
- **Açık hata kayıtları temizliği (2026-11-19).** Kaynak `a73b0c3`. 19 Kasım dışa aktarımındaki 6 açık grup: (1) `send-reminders` 500 (18 Kas 15:00, 96 çalışmada 1; 15:15 başarılı, gövde kaybolmuştu) — 500 dönen her yol artık `[send-reminders] <aşama> başarısız` loglar. (2) `Workspace access denied` (17 Kas, 6 kez) — yeni kurulumda mağaza paketiyle çalışan kullanıcı tek alanını sildi; `f0c1d2f` düzeltmesi OTA'da, kalıcısı sonraki mağaza build'inde. Yetki reddinde (`42501`, `PGRST301-303`) sorgular artık yeniden denenmez. (3) `is_workspace_member` / `get_workspace_entitlements` / `support_replies` yetki hataları oturumsuz (anon, 401) isteklerdi: `services/supabase.ts` kullanıcı jetonsuz REST isteğini cihazda 401 ile keser (istisna `rpc/android_store_version`); migration `20261119112941` 20 PUBLIC politikayı `to authenticated` yaptı (anon 0 satır, üye kendi alanını görüyor — doğrulandı). (4) `Geçersiz davet kodu` beklenen iş kuralı: `isExpectedBusinessError` davet ve `TEAM_*` yanıtlarını toplayıcıdan çıkarır. `collect-error-logs` ve `send-reminders` deploy edildi (JWT açık). Gruplar çözüldü/yok sayıldı olarak kapatıldı. OTA grup `a1d260c2-8e91-4c91-8f27-10d6b6f53190` (iOS `01a1f396-8db7-7dc8-8d73-215e6d141b17`, Android `01a1f396-8db7-7264-b55d-49022c8adb22`), runtime `1.1.0`. TypeScript, lint, fingerprint testi ve supabase-js ile koruma simülasyonu geçti; cihazda denenmedi. OTA'yı almamış cihazlardan `get_workspace_entitlements`/`support_replies` anon hataları birkaç gün daha gelebilir.
- **Güncelleme penceresi (2026-11-18).** Kaynak `8d228de`, production OTA grubu `c4c11198-33d7-4b7e-bde0-c8485821f3e4`, runtime `1.1.0`. iOS ve Android dağıtım yanıtlarındaki kimlikler yayımlanan paketlerle eşleşti. Ana Sayfa indirilen OTA için yeniden başlatma, yeni mağaza sürümü için mağazaya geçiş sunar. Aynı uyarı 24 saat ertelenir. Supabase migration `20261118092506` uygulandı, Android mağaza sürümü `1.1.0`. Gelecek Android sürümü tüm kullanıcılara açılınca `android_store_version()` güncellenmeli. Hata toplayıcısı v4, JWT doğrulaması açık. Yeni istemciler çalışma alanı erişim reddinde çalışan sürümü bildirir. Fiziksel cihazda yayın sonrası pencere denenmedi. [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/c4c11198-33d7-4b7e-bde0-c8485821f3e4).
- **Mağaza gönderimi (2026-11-10/11):** Son build'ler `main` `5651e6d`'den: iOS 57 (EAS `6d58e5b4`), Android 23 (EAS `facce744`). App Store: TR/EN 10 ekran (sıra 13, 14, 3, 2, 4, 5, 6, 7, 11, 12; yalnızca 6,3" set, 6,5" bölümü boşaltıldı), açıklamalara sesli kayıt paragrafı, inceleme notu sesli kaydın nasıl deneneceğini anlatır. Play: TR/EN 8 ekran (sıra 13, 14, 3, 2, 4, 5, 6, 11; `play-*-upload/order.json`), açıklamalara sesli kayıt paragrafı, yapay zekâ öğe beyanı "etiketleme". Play'deki AD_ID hatası eski bir build içindir; build 23 manifestinde `com.google.android.gms.permission.AD_ID` var (AAB'den doğrulandı).
- **Android push düzeltmesi (2026-11-11):** `push_tokens` tablosunda hiç Android kaydı yoktu (457 kaydın hepsi iOS); uygulamada FCM yapılandırması olmadığı için `getExpoPushTokenAsync` Android'de hata veriyor ve sessizce yutuluyordu. "vademde" Google Cloud projesine (`boltnew-443720`) Firebase eklendi (Blaze, mevcut faturalandırma; yalnızca ücretsiz FCM kullanılıyor), `google-services.json` + `android.googleServicesFile` (`de1baa2`), FCM V1 servis hesabı anahtarı Expo kimlik bilgilerine yüklendi. Android 1.1.0 (24, EAS `57055c6f`) Play production'a gönderildi ve 2026-11-12 itibarıyla yayında; 23 aynı gün yayına çıkmıştı (gönderim 19). Native ayar olduğu için OTA ile dağıtılamaz.
- **App Store elde tutma mesajları (2026-11-11, Apple incelemesinde):** "Plus iptal mesaji" (Plus aylık/yıllık) ve "Isletme iptal mesaji" (İşletme aylık/yıllık), TR + EN metin; görsel dilden bağımsız `assets/appstore/v3/creative/retention.png` (3840×2160, `render-retention.sh`). Teklifler (TRY baz, diğer ülkeler Apple otomatik): Plus aylık 3 ay ₺79,99/ay (`plus_monthly_retention_3m`, ₺149,99'dan), Plus yıllık ilk yıl ₺999,99 (`plus_yearly_retention_30`, ₺1.499,99'dan), İşletme aylık 3 ay ₺199,99/ay (`isletme_monthly_retention_3m`, ₺349,99'dan), İşletme yıllık ilk yıl ₺2.499,99 (`isletme_yearly_retention_1y`, ₺3.499,99'dan). Uygunluk: aylıkta en az 2 ay, yıllıkta en az 1 ay ödeme; aynı teklif 12 ayda bir. Apple yalnızca hazır fiyat basamakları sunduğu için oranlar yaklaşık (%47, %33, %43, %29).
- **Demo hesap:** `test@user.com` aboneliği inceleme için `plus` / `active`, `current_period_end` 2027-06-30 (RevenueCat kaydı yok). Varlıklar gerçekçi adlarla yenilendi (Kadıköy'deki Daire, Toyota Corolla, Moda'daki Dükkân, Şile'deki Arsa) ve yakıt, kasko, bakım, kira, emlak vergisi hareketleri eklendi.
- **Görseller:** `assets/appstore/v3` slayt 11–14 (`src/asset-slides.js`): Varlıklarım, varlık ayrıntısı, Sesle kayıt, dolu form. Ana sayfa ve takvim yeni + düğmesiyle yeniden çekildi. iOS ses kareleri gerçek sesli kayıttan; Android TR dolu form, sesli akışın açtığı aynı forma aynı parametrelerle gidilerek çekildi (emülatör mikrofonu Türkçe sesi güvenilir almadı).

- **OTA (sesli kayıt OCR kotası, 2026-11-09):** iOS + Android production kanalı, runtime `1.1.0`, kaynak commit `d959910`. Grup `36ef40b8-0a6b-4073-9a6a-b174582cf6dd`; iOS `01a1c19c-648a-70e3-9a60-4dc6640a5f29`; Android `01a1c19c-648a-7a68-a656-cfa7b209e7ff`. [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/36ef40b8-0a6b-4073-9a6a-b174582cf6dd). 1.0.9 kullanıcılarına gitmez.
- **Supabase:** `voice_uses_ocr_quota` uygulandı (depoda `20261109160000`); `voice-intake` v4 ACTIVE, JWT doğrulaması açık. Kota dönemi ve oturum kimliği sunucuda belirlenir, kota okunamazsa istek reddedilir. Bir oturum 15 dakika geçerli.
- **Doğrulama (kota):** mobil TypeScript ve `tests/voice-intake.test.mjs` geçti; production'da kolonlar, fonksiyonlar ve yetkiler kontrol edildi. Gerçek sesli kayıtla uçtan uca denenmedi. Mağaza gönderiminden önce `main`'den yeni build alınmalı.
- **Güvenlik sertleştirmesi (2026-11-09):** `tighten_public_access` ve `harden_workspace_integrity` uygulandı (depoda `20261109170000`, `20261109180000`); `process-document` v29, `delete-account` v8 ACTIVE. Belge yolu ve hatırlatıcılar çalışma alanına bağlandı; `owner_id`, `archived_at`, `plan_grace_until` istemciden değiştirilemez; üye ekleme yalnızca davet RPC'lerinden; hesap silme profil fotoğrafını da siler. Uygulamada Face ID kilidi hata durumunda kapalı kalır, Google girişi ve şifre sıfırlama PKCE kullanır (yayın öncesi gönderilmiş sıfırlama e-postaları yeni sürümde çalışmaz). Zamanlanmış fonksiyonlara ortak secret eklenmedi.
- **Sesli kayıt açıklaması (2026-11-10):** Onay ekranı ve TR/EN gizlilik politikası, Gemini'ye giden cari, kategori, varlık ve hesap adlarını da belirtir (uygulama `3682add`, web aynı gün). OTA grup `4d6b7d77-95cb-4b8c-b1a2-8ceda25ca4b2`, runtime `1.1.0`. Android'de `RECORD_AUDIO` engeli kaldırıldı; versionCode 22 build'i alındı, Play veri güvenliği formuna ses verisi eklenecek. iOS build 56 TestFlight'a gönderildi.
- **Hesap bazlı sesli kayıt onayı (2026-11-10):** Onay artık cihaz yerine hesaba göre saklanır; aynı cihazda başka hesaba geçene yeniden sorulur. Kaynak commit `b053438`, OTA grup `b71382d0-2246-48e0-96b5-7516a6ba76e8`, runtime `1.1.0`.
- **Çalışma alanı silme sonrası eski ID (2026-11-12):** 11 Kasım 23:38–23:43'te tek bir yeni kullanıcı (iOS build 57) tek çalışma alanını sildi; uygulama silinen ID'yi seçili tuttu, `get_workspace_entitlements` 15 kez "Workspace access denied", `obligations` insert 3 kez RLS hatası verdi. Kullanıcı yeniden kurulumla devam etti; veri kaybı ve sızıntı yok. Yönetici hata bildirimi yalnızca yönetici cihazına (1 cihaz) gitti. Neden: silme sonrası yalnızca invalidate ediliyordu, yeniden çekme sürerken önbellekteki eski liste Ana Sayfa'nın otomatik seçimine silinen ID'yi geri veriyordu. Son çalışma alanı silinince de seçim temizlenmiyordu. Düzeltme `f0c1d2f` (`forgetDeletedWorkspace`): silinen alan önbellekten hemen çıkarılır, liste boşsa seçim temizlenir. TypeScript ve lint geçti; cihazda denenmedi. OTA grup `e5f6e42a-43cf-4748-8fcf-6b956c51ddb6` (iOS `01a1ce9c-3280-7b52-b786-b7a5583d3fe4`, Android `01a1ce9c-3280-7cad-8c71-aa77791443af`), runtime `1.1.0`, production kanalı. Aynı gün paneldeki `is_workspace_member` yetki hatası (11:07, 2 kez) oturumsuz istekten geldi gibi görünüyor, doğrulanmadı.
- **Belge onayı doğrulaması + GG/AA/YYYY tarih alanları (2026-11-14):** Hata kayıtlarındaki `transactions_amount_minor_check` (23514, 2 kez) ve `obligations.due_date` için boş metin (22007, 2 kez) `app/documents/[id]/review.tsx`'ten geliyordu: sıfır tutar reddedilmiyor, boş vade `'' ?? null` ile `''` gidiyordu. Sıfır/negatif tutar artık uyarıyla reddedilir, boş/bozuk vade `null` gider. `DateField` (mobil + web) GG/AA/YYYY gösterir ve otomatik maskeler; değer ISO kalır. Uygulama `af80493`, web `fdf2170` (Vercel success). OTA grup `7f345124-eb27-4608-b940-5312a4a22449` (iOS `01a1d959-c506-7fc2-b400-27d5d8779a50`, Android `01a1d959-c506-7019-be5f-ca9282db4513`), runtime `1.1.0`. Cihazda denenmedi. 14 Kasım 09:03'teki tek `Workspace access denied` muhtemelen OTA'yı henüz almamış cihaz.
- **Onboarding yenilemesi ve deneme teklifi zamanlaması (2026-11-14):** Trial oranı 3–9 Kas %7,2'den (17/235 kurulum) 10–14 Kas %2,1'e (3/145) düştü; paywall kodu değişmemişti, 1.1.0 simülatörde paywall'ın açıldığı ve RevenueCat tekliflerinin (`plus`, aylık/yıllık) geldiği doğrulandı. Yeni kullanıcıların yalnızca ~%15'i kayıt giriyordu. Değişiklikler (`b76ba28`, `2ed5881`): tanıtım 4 sayfa (belge okuma+onay, sesli kayıt Plus, vadeler, tüm tablo) uygulama bileşenleriyle yeniden çizildi; kurulumdan sonra `app/first-record` (Belge tara / Sesle / Borç-alacak / Gelir-gider / Şimdilik geç); deneme teklifi ilk kayıttan sonra Ana Sayfa'da (geçilirse hemen, kayıt yoksa 10 dk sonra, aboneyse hiç); kurulum + Ana Sayfa hatırlatmasının çift paywall açması giderildi; çalışma alanı adı boşsa varsayılan ad; ATT istemi açılışta değil teklif kapandıktan sonra (Meta SDK açılışta IDFA'sız başlar). OTA grup `92f60435-77be-4978-861d-8392d1bd7de9` (iOS `01a1d9c6-afc0-737c-94fe-e2f866357cc3`, Android `01a1d9c6-afc0-75aa-9cff-8f5f7272e876`), runtime `1.1.0`. Tanıtım ve ilk kayıt ekranı simülatörde (koyu tema) görüldü; uçtan uca yeni hesap akışı, ATT ve teklif zamanlaması cihazda denenmedi. Takip: 1 hafta sonra kurulum→kayıt ve kurulum→trial oranlarını karşılaştır.
- **OCR'da geçersiz tarih + GG-AA-YYYY tarih gösterimi (2026-11-16):** 15 Kasım 22:20'de (UTC) bir OCR işi `date/time field value out of range: "2027-06-31"` ile düştü: Gemini HEIC fotoğraftan takvimde olmayan bir tarih okudu, `process-document` tarihi doğrulamadan Postgres'e yazdığı için iş tamamen başarısız oldu. Kullanıcı aynı gün kaydolmuş yeni bir Apple girişli hesaptı; bir dakika sonra ikinci taramayı başarıyla onayladı. Düzeltme `71813d6`: `issueDate`, `dueDate`, ekstre/dekont tarihleri, taksit ve ekstre satırı tarihleri yazılmadan önce doğrulanır; geçersizse boşaltılır, "Tarih okunamadı (…); lütfen tarihi kontrol edip girin." uyarısı (TR/EN) eklenir, `issueDate`/`dueDate` alanı 0 güvenle "Kontrol et" etiketi alır, diğer sonuçlar korunur (onay ekranı boş vadeyi zaten kabul etmiyor). `process-document` deploy edildi. Aynı değişiklikte tarih gösterimi GG/AA/YYYY'den GG-AA-YYYY'ye geçti: `DateField` ve sayısal tarih gösterilen yerler (abonelik, kart ödemesi, belge eşleşmesi, varlık geçmişi, CSV) ortak `formatNumericDate` kullanır; ay adlı gösterimler değişmedi. Uygulama `71813d6` + `f4a5029`, OTA grup `2e936207-2c7a-4a29-8d08-881d9d8daa25` (iOS `01a1e492-6dec-7829-b8e6-82869f7f628b`, Android `01a1e492-6dec-7638-9cf2-175ea0286414`), runtime `1.1.0`. Web `1415190`. Tarih doğrulayıcı örnek değerlerle sınandı (31 Haziran, artık olmayan 29 Şubat, 13. ay reddedilir); uçtan uca gerçek belgeyle ve cihazda denenmedi. 28 Ekim'deki diğer başarısız işler Gemini kredisi bittiği içindi (402), o sorun eskide kaldı.
- **Ücretsiz plan: süresiz 5 tarama/sesli kayıt hakkı (2026-11-14, kullanıcı kararı):** Ücretsiz plan artık her ay 5 değil, hesap başına süresiz toplam 5 hak alır; belge tarama ve sesli kayıt ortak kullanır, geçmiş kullanım sayılır (uygulama anında 705 ücretsiz sahipten 3'ü yeni kilitlendi, 26'sının hakkı azaldı). Sesli kayıt tüm planlara açıldı. Plus 100/ay, İşletme 500/ay aynen. Supabase: `free_plan_lifetime_ocr_quota` (depoda `20261114120000`; `plan_limits.ocr_quota_period`, `entitlement_private.ocr_quota_state`), `voice-intake` v5 (Plus kapısı yok, JWT açık). Uygulama `2e9cc7b`, OTA grup `0518e6f1-dc92-42f1-b106-33542d265c91` (iOS `01a1d9db-ab6a-75e7-ba1a-9e517dc515f0`, Android `01a1d9db-ab6a-779d-a9fb-c140536d4ea1`), runtime `1.1.0`. Web `c9b5d10` (Vercel success): fiyat bölümü, SSS, abonelik, tarama mesajları. **Bekleyen:** App Store (TR/EN) açıklamasındaki 'Sesli kayıt Plus ve İşletme planlarında sunulur' ve 'aylık belge işleme limitleri' cümleleri — kullanıcı kararı: iki mağazada da bir sonraki sürümle birlikte güncellenecek. Önerilen metin (TR): 'Sesli kayıt tüm planlarda kullanılabilir ve belge taramayla aynı haktan düşer; ses kayıtları saklanmaz.' ve 'Ücretsiz planda belge tarama ve sesli kayıt için toplam 5 hak bulunur; Plus ve İşletme planlarında bu hak her ay yenilenir. Bazı özellikler plana göre değişir.' (EN karşılıkları da). Eski uygulama sürümleri (1.0.9) sesli kaydı hâlâ Plus olarak gösterir; sunucu artık izin verir.
- **Supabase log kotası (2026-11-17):** Ücretsiz plan log yazımı 1 GB'ı aştı (1,01 GB; ücretlendirme 2027 başında geçiş süresi bitince), log sorgusu 469/100 GB (9 Kasım'daki tek seferlik 320 GB'lık panel sorgusu; şimdilik yaptırımı yok). 16 Kasım'ın kaynak dağılımı: ~37 bin satır/gün, %75 `edge_logs`, %19 `auth_logs`; yarısı açık kalan yönetim panelinden (15 sn'de bir `admin_snapshot`, 30 sn'de bir `admin_access`, her çağrıda `getUser` → `/auth/v1/user` + auth logu). Web `a0916f7` (Vercel success): panel token'ı `getClaims` ile yerel doğrular (ES256), panel yenilemeleri 5–30 dk, varsayılan staleTime 2 dk, kurlar 30 dk bellekte, tarama kuyruğu yalnızca işlenen belge varken yoklanır. Uygulama `71f9077`: staleTime 30 sn → 2 dk, kur önbelleği, abonelik durumu 30 dk'da bir (tarama/taslak sonrası sayaç ayrıca tazelenir), rol sorgusu yerel oturumdan. İlk OTA (`51abe896`) 16 Kasım'daki GG-AA-YYYY commit'leri (`71813d6`, `f4a5029`) yerelde yokken paketlendi ve o düzeltmeyi cihazlarda yaklaşık 1 saat geri aldı; değişiklikler `origin/main` üstüne alınıp birleşik OTA yayınlandı: grup `8b3b1491-e252-4f46-a710-6dd3371ea6c7` (iOS `01a1eac6-3edd-7497-bcdb-b4e8335e36e5`, Android `01a1eac6-3edd-71d2-b8ea-03c69e75b940`), runtime `1.1.0`, uygulama `77f9e1c`. `admin-uptime-check` 10 → 30 dk (canlıya uygulandı, migration web deposunda `20261117190000`). Hedef: ayda 0,3–0,5 GB. TypeScript ve lint geçti; panel ve uygulama cihazda denenmedi. Takip: 1 hafta sonra aynı dar sorguyla (tek gün, `source` bazında `count()`) günlük hacmi ölç.
- **`send-cash-alerts` v6 (2026-11-10):** 8 ve 9 Kasım 09:00'daki `profiles` ağ hatası için kullanıcı sorguları 100'erlik parçalara bölündü (425 kullanıcı tek URL'deydi), okumalar 3 kez denenir, dil okunamazsa uyarı varsayılan dilde gider. Kesin neden kanıtlanmadı; gerçek kullanıcılara bildirim gideceği için elle çalıştırılmadı, ilk sınama sonraki 09:00 çalışması.
- **Doğrulama (güvenlik):** TypeScript, lint ve testler geçti; veritabanı kuralları geçici tablolarla geri alınan işlemde sınandı, canlıda aykırı kayıt sayısı 0. Google girişi, şifre sıfırlama, Face ID ve ekip daveti gerçek cihazda denenecek.

- **Sesli kayıt:** Merkez + düğmesi Belge tara / Sesle kaydet menüsünü açar. `voice-intake` sesi `gemini-3.5-flash-lite` ile taslağa çevirir, eksik alanları sorar, mevcut formu doldurur. Kaydı kullanıcı yapar. Plus/İşletme; bir sesli kayıt oturumu aylık OCR kotasından 1 hak kullanır (oturum başına en fazla 5 sesli takip yanıtı ek hak harcamaz). Ses saklanmaz.
- **OCR:** Çek/senet tarafları ayrı okunur, yön ve cari çalışma alanının adlarıyla belirlenir (`_shared/documentParties.ts`). Çek bankası ayrı alan, cari vergi no ile de eşleşir, yeni cari firma/kişi olarak açılır.
- **Model:** `process-document`, `ai-ask`, `generate-insights` varsayılanı `gemini-3.5-flash-lite`, OCR yedeği `gemini-3.8-flash` (2.5 Flash 2026-12-01'de kapanıyor).
- **Doğrulama:** `scripts/ocr-eval` 28 sentetik belge (yön 25/25, cari 27/28, ort. $0,0045, p50 3,1 sn). `scripts/voice-eval` 30 sentetik Türkçe komut 25/30, tutar 29/29; 5 İngilizce komut. Gerçek cihazda ve gerçek belgelerle TestFlight'ta doğrulanacak.
- **Maliyet ölçümü:** `admin_private.ai_usage_costs`. `collect-error-logs` 20 saatte bir okur.

---

## Supabase — RevenueCat webhook, hesabı olmayan kullanıcı olayları (2026-11-08)

Durum: **`revenuecat-webhook` v10 ACTIVE**, JWT doğrulaması kapalı (webhook secret'ı doğrulanır). Uygulama yayını veya migration yok.

- **Sorun:** 2026-11-08 15:56-16:44 arasında webhook 6 kez 500 döndü (`23503`, `subscriptions_owner_id_fkey`): olaydaki kullanıcı `auth.users` içinde yoktu. Mevcut kullanıcılar etkilenmedi. Olası neden silinmiş hesap; olay türü ve kullanıcı incelenmedi.
- **Çözüm:** Satır yazacak olaylarda kullanıcı önce kontrol edilir. Hesap yoksa yazılmaz, defterde `ignored` kapatılır, 200 ve `unknown_user` döner. Kontrol başarısız olursa olay normal akışına devam eder.
- Doğrulama: 49 webhook testi (sahte istemciyle). Gerçek RevenueCat olayıyla uçtan uca denenmedi.

---

## 1.0.9 OTA + Web — Üretim hataları ve yönetim paneli hata izleme (2026-11-08)

Durum: **iOS + Android production OTA yayında**; runtime `1.0.9`. Kaynak commit `70282ac`. Yayın zamanı 2026-11-08 15:53 civarı (Europe/Istanbul).

- **OTA grup:** `104788d6-5e84-422e-ae34-8199c0316071`. iOS `01a1bb39-e18b-7d00-9175-9ea45b91d6fa`; Android `01a1bb39-e18b-7026-b7f6-5179863260c0`. [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/104788d6-5e84-422e-ae34-8199c0316071).
- **Web:** `bbd8442` main'e gönderildi; GitHub'daki Vercel production durumu `success`.
- **`22P02` (`card-due:` uuid hatası):** 2026-11-05 OTA'sından beri `getDueBreakdown`, sanal kart son ödemesi kimliklerini `installments` sorgusuna gönderiyordu; 5-8 Kasım arasında 176 kez görüldü. Sanal kalemler sorgudan çıkarıldı; toplamda ve takvimde kalmaya devam eder, `carryOverdue` davranışı değişmedi.
- **`27000` (kayıt silme):** Ödemesi olan kayıt silinirken bağlı hareketin silinmesi, silinmekte olan kaydın ilerleme hesabını tetikliyordu. Silinen kayıt için hesaplama atlanır; PGlite üzerinde hata üretilip düzeltme doğrulandı.
- **`obligations` 406:** Silme başarılı olduktan sonra açık kalan detay ekranı kaydı yeniden soruyordu; silme sonrası sorgu kapatıldı.
- **`send-cash-alerts` 500 (2026-11-08 09:00):** Kesin neden loglanmamıştı; kodda log yazmadan 500 dönen tek yol profil okuma hatasıdır, istek loglarında başarısız HTTP yoktur, geçici ağ hatası olası görünüyor. Profil okuma bir kez yeniden denenir, hatalar artık loglanır. O günün uyarıları yeniden gönderilmedi.
- **Hata izleme:** `collect-error-logs` 20 saatte bir (2026-11-09 öncesi 5 dakikada bir) veritabanı, API 5xx ve fonksiyon hatalarını okur; yalnızca maskelenmiş metin ve sayıları `admin_private.error_groups`'a yazar. `vademde.app /admin` → "Hata kayıtları". Yeni, çözülüp geri dönen veya ani artan hatalar admin cihazlarına push gider. Secret: `VADEMDE_LOGS_TOKEN` (Supabase Edge Function secret'larında `SUPABASE_` öneki yasaktır).
- **Supabase:** `fix_obligation_delete_self_update` ve `admin_error_monitoring` uygulandı (depoda `20261108120000` ve `20261108121000`); `collect-error-logs` v3 ve `send-cash-alerts` v4 ACTIVE, JWT doğrulaması açık. Toplayıcının Log API okuması canlıda başarılı.
- Doğrulama: 84 finans ve 25 kart vadesi testi; maskeleme testi; bildirim kuralları ve yetki sınırları PGlite'ta; mobil ve web TypeScript. Admin push'unun gerçek cihaza ulaşması, panelde ilk hata oluşana kadar uçtan uca doğrulanmadı.
- OTA öncesi yerel `node_modules` eksikti (`expo-build-properties`); `npm ci` ile kilit dosyasına göre kuruldu.

---

## 1.0.9 OTA + Web — Kart son ödemesi Kasım'da takvimde görünmüyordu (2026-11-06)

Durum: **iOS + Android production OTA yayında**; runtime `1.0.9`. Kaynak commit `f3c8951`. Yayın zamanı 2026-11-06 15:07 (Europe/Istanbul).

- **OTA grup:** `17445a9b-2711-4f7e-9577-679aae416a07`. iOS `01a1b0c3-c116-7a00-aaca-b98b2ff10bec`; Android `01a1b0c3-c116-7f1c-9071-59f99f90e35e`. [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/17445a9b-2711-4f7e-9577-679aae416a07). `eas update --channel production --environment production` robot token ile.
- **Web:** `9f00f2b` main'e gönderildi (Vercel otomatik deploy; deployment durumu bu oturumdan doğrulanmadı).
- **Sorun (kullanıcı geri bildirimi):** 2026-10-26'dan beri ödenmemiş görünen kart borcu ilk son ödemede "gecikti" kalıyor, sonraki son ödemelere yazılmıyordu; ödemesini girmeyen kullanıcıda Kasım'da hiçbir kart son ödemesi takvimde görünmüyor, hatırlatma da kurulmuyordu. Dünkü ekstre/asgari ödeme yayını neden değildi (aynı senaryolar önce/sonra aynı sonucu verdi).
- **Çözüm:** takvim ve son ödeme hatırlatmaları `buildCardDueItems(..., { carryOverdue: true })` kullanır: geciken dönem yerinde kalır, ödenmemiş tutar sonraki her son ödemeye (sıradaki gecikmemiş dahil) devreder. Toplam borç/Ana Sayfa toplamları değişmedi (çift sayım yok).
- Doğrulama: 25 kart vadesi (3 yeni), 33 kart borcu, 12 ekstre/takvim testi; mobil ve web TypeScript; değişen dosyalarda lint hatası yok. Supabase değişikliği yok.

---

## 1.0.9 OTA — Kredi kartı ekstresi, asgari ödeme ve takvim (2026-11-05)

Durum: **iOS + Android production OTA %100 yayında**; runtime `1.0.9`. Kaynak commit `566638d` main'e gönderildi. Yayın zamanı 2026-11-05 17:20 (Europe/Istanbul).

- **OTA grup:** `d595dc64-f1c5-4681-be43-5b1bd9bd8e9c`. iOS `01a1ac15-3131-7059-862b-bc7ca6d1ba18`; Android `01a1ac15-3131-7144-9ef5-e25fb8cd15e1`. [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/d595dc64-f1c5-4681-be43-5b1bd9bd8e9c).
- EAS `production` ortamındaki Supabase ve RevenueCat değişkenleri kullanıldı. İki platformun canlı `production`/`1.0.9` manifesti doğru güncelleme kimliğini sunuyor; indirilen Hermes paketlerinin SHA-256 değerleri manifest ile eşleşti. Native sürüm veya bağımlılık değişmedi. Farklı runtime sürümleri bu OTA'yı almaz; 1.0.9 uygulama kurulumu gerekir.
- **Supabase:** `20261105112411_card_minimum_payment_rate` ve `20261105114545_card_statement_dates` uygulandı. Yeni nullable alanlar ve benzersiz dönem indeksi canlıda doğrulandı. `send-reminders` v9 ACTIVE; JWT doğrulaması açık. Canlı API alan/ilişki kontrolleri kullanıcı satırı istenmeden geçti; yetkisiz servis isteği 401 ile reddedildi. Güvenlik danışmanı önce/sonra aynı sonucu verdi; var olan RLS/SECURITY DEFINER/Auth uyarıları bu yayında değiştirilmedi.

- Ekstre için ayrı form: dönem → mevcut hareket formundaki büyük tutar → otomatik dolu, değiştirilebilir başlık. Tarihler ve banka karttan alınır; kategori/taksit sorulmaz. Türkçe/İngilizce, açık/koyu tema mevcut tasarımla aynı bileşenleri kullanır.
- Yeni kartta açılış borcu sorulmaz; asgari ödeme oranı isteğe bağlıdır. Ekstre/ oran yoksa asgari uydurulmaz. Bankanın bildirdiği tutarın esas olduğu ve güncel borcun yalnızca kayıtlı verilerden hesaplandığı açıklanır.
- Normal aylık ekstrelerde devreden borç çift sayılmaz. Eski 25.000 / yeni toplam 60.000 / yeni kesim sonrası ödeme 10.000 senaryosunda kart ve finansal özetler 50.000 gösterir. Ekstre sonrası alışveriş dönem ekstresini veya asgarisini artırmaz.
- Geçmiş finansal kayıtlar silinmez veya ödeme yapılmış gibi değiştirilmez. Eski taksit planı bulunan kartlar mevcut hesap/takvim/hatırlatma işleyişini korur. Eski cari ödeme/ciro ve dekont akışlarının gerçek kayıt tutarlarıyla çalışan kontrolleri korunur.
- Takvim ay/hafta görünümüne Kredi Kartı açıklaması ve aynı gündeki türler için tek karışık renkli belirteç eklendi. `3.500` gibi tutarların bulanıklık sonrasında son hanesinin kırpılması giderildi; kaydedilen değerler doğrulandı.
- Doğrulama: 84 finans, 33 kart borcu, 22 kart vadesi, 12 ekstre/takvim ve 13 realtime testi; iki migration için yerel PostgreSQL uyumluluğu; TR/EN açık/koyu gerçek ekran önizlemesi; tutar kaydı ve ay/hafta belirteçleri. TypeScript, beş Edge Function tip kontrolü ve iOS/Android/web export geçti. Native cihazda ayrıca yeni görsel test yapılmadı.
- Canlı ön kontrol ve yayın sonrası: ilgili tablolarda RLS etkin. Git dışında özel erişimli yedek alındı; arşiv listesi ve SHA-256 doğrulandı. İki migration canlı şemada tek transaction içinde denenip geri alındı; finansal satırların özetleri değişmedi. Canlı uygulamada da aynı finansal özet eşitliği doğrulandı; eski migration geçmişi yeniden oynatılmadı.
- Lint regresyon karşılaştırmasında yeni hata yok. Önceden var olan OCR effect ve Deno `jsr:` çözümleyici bulguları genel lintte devam ediyor; genel lintin tamamen temiz olduğu iddia edilmiyor.
- Ayrıntılı model, uyumluluk sınırları ve kaynaklar: [Kredi kartı / ekstre model incelemesi](21-kredi-karti-ekstre-modeli.md).

---

## 1.0.9 OTA + Web — Çalışma alanına özel premium ve hızlı geçiş (2026-11-04)

- **iOS + Android:** `production`, runtime `1.0.9`, %100 OTA yayını tamamlandı. Update group `9a88d45b-1587-447f-ae20-0d823f6b36d4`; iOS `01a1a5ac-2067-7a21-a660-1556d2f1257b`, Android `01a1a5ac-2067-7d28-b9db-34660f804d0a`. Kaynak commit `91dcfa5`.
- Paketler EAS `production` ortamındaki Supabase ve RevenueCat değişkenleriyle üretildi. İki platformun canlı update endpoint'inden yeni manifest sunulduğu ve indirilen Hermes paketlerinin SHA-256 değerlerinin manifest ile eşleştiği doğrulandı.
- **Web:** `4a5b811` main'e gönderildi. Vercel deployment `dpl_9ruHiJRVTQ9bPHx61huaCPD9Ys5G` READY/production; `https://www.vademde.com` ve `https://vademde.com` bu yayına bağlı.
- Premium özellikler davet edilen kullanıcının yalnızca ilgili çalışma alanında sahibinin planını kullanır. OCR kotası sahibin ortak kotasından ayrılır; eşzamanlı taramalar limit aşamaz. Kişisel abonelik ve satın alma ekranları kişinin kendi hesabını yönetir.
- Dashboard başlığında küçük ok, seçili alan işareti ve çalışma alanları kısayolu. Webde sayfa yenilemesinde seçilen alanın korunması düzeltildi.
- **Supabase (önceden bu çalışmada yayımlandı):** migration `20261104071113_workspace_entitlements`; `process-document` v25, `generate-insights` v5, `ai-ask` v3 ACTIVE. JWT kontrolleri açık. Yetkili RPC ve yetkisiz istek smoke kontrolleri geçti.
- Doğrulama: mobil/web TypeScript, web production build, iOS export, izole PostgreSQL yetki/kota/eşzamanlılık testleri ve mobil ekran kodunun web önizlemesinde geçiş testi başarılı. Canlı web paketinde örnek verili mobil/masaüstü tarayıcı kontrolleri (alan değiştirme, 500 → 5 → 500 kota, seçimi koruma) geçti; gerçek kullanıcı verisi değiştirilmedi.
- Özelleştirilebilir dashboard sonraki iş için planlandı; bu yayının kapsamına eklenmedi.

---

## 1.0.9 — Varlıklarım ve Android optimizasyonu (2026-10-31)

Durum: web canlı; iOS 1.0.9 (52) App Store incelemesinde (`WAITING_FOR_REVIEW`, onay sonrası otomatik yayın). Android 1.0.9 (20) %100 production yayını için gönderildi; Google hızlı ön kontrolleri geçti ve Console’da incelemede. Kullanıcı her iki mağaza gönderimini ve web/Android canlı yayını onayladı.

- Ortak Varlıklarım: taşınmaz/araç, manuel değer, sahiplik payı, değer geçmişi ve gelir/gider/kredi bağlantıları.
- Mobil ve web tasarımları Hesaplarım ekranlarıyla uyumlu; dolu ikonlar, gruplu formlar, sekmeli detay ve işlem menüsü.
- Canlı ortak Supabase migration’ı `20261031112137_owned_assets` uygulandı. Mevcut finansal tutarlar değiştirilmedi.
- Android R8 minify, resource shrinking ve `proguard-android-optimize.txt` etkin. Üretim AAB içindeki `r8.json`: karartma %68,56; optimizasyon %68,22; küçültme %68,71 (her biri %25 eşiğinin üzerinde). DEX 69.756.948 bayttan 17.853.852 bayta düştü. Mapping dosyası AAB içinde. Ölçümler `assets/appstore/release-1.0.9/android-optimization.json` altında.
- Play service account dosya yolu düzeltildi; tüm service-account anahtarları EAS paketinden dışlandı.
- TR/EN sürüm notları ve mağaza metinleri `assets/appstore/release-1.0.9/` ve `whats-new-1.0.9.*.txt` altında.
- Testler: web/mobil TypeScript; web üretim derlemesi; 81 finans regresyonu; 11 kart borcu, 22 kart vadesi; varlık domain ve PostgreSQL/RLS; tarayıcıda araç ekleme/bağlama/sekme/menü/dar ekran/İngilizce; profil dili, widget, sunucu dil, locale DB, 13 realtime, analitik ve RevenueCat kontrolleri.
- Yeni varlık tabloları için realtime testi güncellendi; önceki destek ekranı değişikliğinden kalan sunucu bildirim sözlüğü eşitlendi.
- İzole PostgreSQL finans testlerinin tamamı geçti: nakit/havale, kart, mahsup/geri alma, avans yaşam döngüsü; tam şema kopyasında finans uyumluluğu, 24 çek/senet senaryosu, 6 eşzamanlı ciro/karşılıksız işlem ve gerçek TS kuyruk/SQL yanıt kaybı kontrolleri. Nakit testleri sabit bilgisayar yolu yerine kontrollü test ortamı değişkenlerini kullanır; istemci testleri güncel i18n altyapısıyla çalışır.
- Canlı web demo oturumuyla 1440/390 px liste ve detay kontrolü geçti. Web yönetim testleri (32 güvenlik, 108 analitik SQL, auth hata ayrımı, masaüstü/mobil ekranlar) ve ana sayfa animasyon/erişilebilirlik kontrolleri de geçti.
- App Store TR/EN iki boyutta toplam 40 ekran görüntüsü COMPLETE durumunda. iOS build 52 VALID; sürüme bağlandı ve incelemeye gönderildi. İnceleme kimliği `42e9e341-06c2-4f5d-a5a3-26d54ffce273`; sürüm kimliği `b12e1ec6-12a8-47a5-81d5-108cbcb5c814`.
- iOS EAS build: https://expo.dev/accounts/akintkaya/projects/vademde/builds/a012cdfc-2837-46aa-b60b-a320d335840f
- App Store Connect: https://appstoreconnect.apple.com/apps/6796449470/distribution/ios/version/b12e1ec6-12a8-47a5-81d5-108cbcb5c814
- Google Play Console: https://play.google.com/console/u/0/developers/8375250150471659647/app/4974904725370365121/publishing
- Android EAS build: https://expo.dev/accounts/akintkaya/projects/vademde/builds/d0b6c3b4-3e92-47b3-b825-d13892518f13
- Google Play production kanalı: `1.0.9`, versionCode `20`, `completed` (%100). TR/EN açıklamalar, kısa açıklamalar, yenilikler, ikonlar, dil başına 8 telefon görseli ve kapak yüklendi. API edit doğrulaması ve commit başarılı. Vademde Console’da yönetilen yayınlama kapalı. Hızlı ön kontroller tamamlandı; “Değişiklikleriniz şu anda inceleniyor” durumu doğrulandı. Onaydan sonra otomatik yayın; kullanıcıdan ek yayın adımı beklenmiyor. Vademde Play inceleme hesabının e-posta ve şifresi verilen demo hesapla birebir doğrulandı; mevcut kayıt değiştirilmedi.
- R8 AAB’den türetilen aynı Java/DEX/JS içeriğine sahip yerel debug imzalı APK, Android emülatörüne güncelleme olarak kuruldu. Giriş, varlık listesi/formu/detayı, gider ve kredi formuna varlık aktarımı, değer geçmişi ile takvim/çek/kart/kredi/rapor/OCR kamera ekranları açıldı. Soğuk açılışta oturum korunması ve kimlik başlatıldıktan sonra varlıklara geçiş de doğrulandı. Emülatörde Play Billing kullanılamadığı için gerçek satın alma yapılmadı; RevenueCat webhook 37 kontrolü geçti.
- Demo hesabına mağaza incelemesi için iki örnek varlık bırakıldı (Demo Home, Demo Car); bunlar kasa hareketi veya borç oluşturmaz. Hesap bilgileri Git dışında tutulur.

---

## 1.0.8 OTA — Bildirimler ekranında destek cevapları ayrı sekmede (2026-10-31)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | Yayınlandı — update group `7dfab9b8-5cb1-4467-9fcc-889e46abd357` (iOS `01a18ece-6541-7709-ad08-7a65a07e11a9`, Android `01a18ece-6541-79a9-8f0e-4acf76c285b4`), kaynak commit `3d65c16` | 2026-10-31 |

- **Sekmeler:** Bildirimler ekranı **Hatırlatmalar | Destek** olarak ayrıldı; destek cevapları vade
  hatırlatmalarıyla karışmıyor. Okunmamış destek cevabı varsa sekme etiketinde sayı görünür ("Destek (1)").
  "İşlemler" menüsü ve sayfalama yalnızca Hatırlatmalar sekmesinde. `/notifications?tab=support` doğrudan
  Destek sekmesini açar.
- **Hata düzeltmesi:** Destek önizlemesindeki boşluk temizleyen regex `/s+/` yazılmıştı ve metindeki "s"
  harflerini siliyordu; `/\s+/` olarak düzeltildi.
- Doğrulama: TypeScript ve değişen dosyalarda ESLint geçti. Gerçek cihazda henüz denenmedi.
- [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/7dfab9b8-5cb1-4467-9fcc-889e46abd357).

---

## 1.0.8 OTA — Push token hesap değişiminde kaydolmuyordu + Ayarlar > Bildirimler izin durumu (2026-10-30)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | Yayınlandı — update group `59148d1f-6c33-4103-acd1-2c8930d6a347` (iOS `01a18e30-41bc-7c9f-aeb4-fde7507626c5`, Android `01a18e30-41bc-7939-a671-2da66bc807f4`), kaynak commit `6d14d44` | 2026-10-30 |

- **Hata:** Push token telefona özgüdür (`push_tokens.token` UNIQUE). Aynı telefonda önce başka hesapla giriş
  yapıldıysa satır o hesapta kalıyor, yeni hesabın istemci upsert'ü `push_tokens_update_own` RLS'ine takılıp 403
  alıyor ve sessizce düşüyordu (son 24 saatte 5 adet 403). Sonuç: izin açık olduğu halde hesap hiç bildirim almıyor,
  admin panelinde "Bildirim kapalı" görünüyordu.
- **Düzeltme:** `register_push_token(p_token, p_platform)` RPC'si (migration
  `20261030140000_register_push_token.sql`, production'a uygulandı) token'ı `auth.uid()`'ye taşır; istemci artık
  bunu çağırır. Geri alınan işlemde sahte kullanıcılarla doğrulandı (eski yol `42501`, RPC sonrası sahip doğru).
- **Ayarlar > Bildirimler:** Artık bildirim listesini açmıyor; izin durumunu (Açık/Kapalı) gösterir ve telefonun
  bildirim ayarlarını açar (iOS izni uygulama içinden kapatmaya izin vermez). Liste ana ekran zilinde ve
  Daha Fazla > Bildirimler'de.
- Doğrulama: TypeScript ve değişen dosyalarda ESLint geçti (yalnızca önceden var olan `import/no-duplicates`
  uyarıları). Gerçek cihazda henüz denenmedi.
- [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/59148d1f-6c33-4103-acd1-2c8930d6a347).

---

## 1.0.8 OTA — Destek cevapları Bildirimler ekranında + "Bildirimler kapalı" kartı (2026-10-30)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | Yayınlandı — update group `bbb4bb67-43c4-4eed-bd01-4fefa637a28d` (iOS `01a18e1e-b49c-73fd-8aa9-85cdc5902cd5`, Android `01a18e1e-b49c-7d93-be4e-ea3cb7e6ebc6`), kaynak commit `43f62b9` | 2026-10-30 |

- **Bildirimler ekranı:** Üstte "Destek" bölümü — destek ekibinin son cevapları (okunmamış noktasıyla);
  dokununca sohbet açılır ve cevap okundu işaretlenir. Push ile birlikte cevap artık uygulama içinde de görünür.
- **Ana ekran "Bildirimler kapalı" kartı:** Bildirim izni yoksa gösterilir. İzin sorulabiliyorsa sorar, reddedilmişse
  sistem ayarlarını açar; uygulamaya dönünce izin yeniden okunur ve push token hemen kaydedilir. "Şimdi değil" 7 gün gizler.
  Gerekçe: yayın anında 396 kullanıcının 204'ünün kayıtlı push cihazı yoktu (vade hatırlatmaları hiç ulaşmıyor;
  bir kısmı yalnızca web kullanıcısı olabilir). Etkisi bu oranın düşmesiyle izlenecek.
- **Admin paneli (vademde.app `0c3b116`, canlı):** Üye listesinde kayıtlı push cihazı olmayanlara "Bildirim kapalı"
  rozeti. `admin_list` members dalı `push_devices` döner (migration `20261030130000_admin_members_push_devices.sql`,
  production'a uygulandı).
- Doğrulama: TypeScript ve değişen dosyalarda ESLint geçti (`app/(tabs)/index.tsx`'teki kullanılmayan `queryClient`
  uyarısı önceden vardı). Gerçek cihazda henüz denenmedi.
- [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/bbb4bb67-43c4-4eed-bd01-4fefa637a28d).

---

## 1.0.8 OTA — Uygulama içi destek sohbeti + vade sayısı alanı başlığın altında (2026-10-30)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | Yayınlandı — update group `3ee44f3d-7613-4560-a644-6e4eb42b6a92` (iOS `01a18e05-f06b-735e-a33f-ce9565026b27`, Android `01a18e05-f06b-7759-8bb2-8c2923fc51c2`), kaynak commit `3cfee51` | 2026-10-30 |

- **Destek sohbeti:** Daha Fazla > Destek altında talep listesi, yeni talep formu ve sohbet ekranı.
  Talepler web iletişim formuyla aynı `contact_messages` tablosundadır (yeni `user_id`, `source` kolonları);
  cevaplar yeni `support_replies` tablosunda. Web'den gönderilen talepler, doğrulanmış e-postası eşleşen
  hesaba bağlanır. Okunmamış destek cevabı Daha Fazla satırında sayı olarak görünür.
- **Admin cevabı + push:** vademde.app admin konsolunda (commit `19fb4b6`, main'e push ile canlı) mesaj
  penceresine sohbet geçmişi ve cevap kutusu eklendi. Cevap `support-reply` Edge Function'ı (Supabase sürüm 1,
  `verify_jwt=true`) üzerinden yazılır; admin + MFA kontrolü `admin_support_reply` RPC'sindedir. Talep sahibinin
  cihazlarına "Destek talebi hakkında" push'u gider; dokununca `/destek/[id]` açılır.
- **Veritabanı (production, uygulandı):** `support_threads` (vademde.com
  `supabase/migrations/20261030120000_support_threads.sql`) ve `admin_support_replies` (vademde.app
  `supabase/migrations/20261030121000_admin_support_replies.sql`). Anonim web formu artık `user_id` taşıyan
  talep oluşturamaz. RLS, geri alınan bir işlem içinde sahte kullanıcılarla doğrulandı: başkasının talebi
  görünmüyor, kullanıcı `support` cevabı yazamıyor, başkası adına talep açamıyor.
- **Yeni kayıt formu:** KAÇ AY / TAKSİT SAYISI alanı Başlık'ın hemen altına taşındı. Alan formun sonundayken
  kullanıcılar varsayılan 1 ile kaydedip aboneliği tek vadeli bırakıyordu (destek talebi: Spotify aboneliği
  sonraki ay takvimde görünmüyor).
- Doğrulama: TypeScript (mobil + web) ve değişen dosyalarda ESLint geçti (`app/obligations/new.tsx`'teki
  `set-state-in-effect` hatası bu değişiklikten önce de vardı). Ekranlar gerçek cihazda henüz denenmedi.
- `eas update --channel production --environment production` ile yayınlandı.
  Runtime `appVersion`: yalnızca 1.0.8 uygulamalar alır. Yeni native bağımlılık yok, mağaza incelemesi gerekmez.
- [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/3ee44f3d-7613-4560-a644-6e4eb42b6a92).

---

## 1.0.8 OTA — Kayıt sırasında realtime yenilemelerini birleştirme (2026-10-29)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | Yayınlandı — update group `1249e79e-12d0-4c73-aa3b-d882dc828100` (iOS `01a18746-5cb1-7a78-8d79-76c91bbc8563`, Android `01a18746-5cb1-7bd3-b99c-95ae7f81dc5b`), kaynak commit `fa512c4` | 2026-10-29 |

- Çok taksitli manuel kredi kaydında her realtime satır bildirimi aynı sorguları tekrar tekrar yeniliyordu.
  Bildirimler artık 400 ms pencerede birleştirilir; aktif kayıt işlemi bitene kadar yenileme bekler.
  Devam eden yenileme sırasında gelen bildirimler tek bir sonraki yenilemeye dönüşür.
- Doğrulama: realtime kuyruğunun 13 kontrolü, finans regresyonunun 81 kontrolü, TypeScript ve değişen
  dosyalarda ESLint geçti. Android ve iOS production paketleri başarıyla derlendi ve yüklendi.
  Sorunu yaşayan gerçek Android cihazda güncelleme sonrası sonuç henüz doğrulanmadı.
- `eas update --channel production --environment production --platform all` ile yayınlandı.
  Runtime `appVersion`: yalnızca 1.0.8 uygulamalar alır; eski sürümlerin önce mağazadan güncellenmesi gerekir.
- [Expo yayın kaydı](https://expo.dev/accounts/akintkaya/projects/vademde/updates/1249e79e-12d0-4c73-aa3b-d882dc828100).

---

## Sunucu — RevenueCat promosyonları + Gemini kredi kesintisi (2026-10-28)

- 2026-10-28 09:47–14:26 UTC arası Gemini ön ödemeli kredisi bitti (`402 prepayment credits are depleted`);
  15 OCR işi `failed` oldu, 2 kullanıcı etkilendi. Kredi yüklendi; kullanıcılara özür push'u gönderildi.
- `revenuecat-webhook` Supabase sürüm 8 (`--no-verify-jwt`), commit `4f3be37`: RevenueCat panelinden verilen
  promosyon `NON_RENEWING_PURCHASE` (store `PROMOTIONAL`) olarak geliyor ve `ignored` sayılıyordu; artık
  `store='promotional'`, `will_renew=false` olarak aboneliğe yazılır. Düzeltmeden önce verilen bir promosyon
  (bitiş 2026-11-28) satırı elle yazıldı.
- Takip: 2026-11-28 sonrası promosyon bitişinde RevenueCat'in `EXPIRATION` gönderip planı `free`'ye
  düşürdüğü doğrulanacak. Mobil build/OTA gerekmez.

---

## 1.0.8 OTA — Kart son ödemesi: ödenmeyen dönem takvimde kalır (2026-10-26)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.8) | `eas update --channel production --environment production` — update group `519e5973-2900-40db-94df-b0959a74a9ea` (iOS `01a1772d-34f2-7781-88b6-98489262c1fd`, Android `01a1772d-34f2-7c71-989d-369df175920d`), commit `69e63fc` | 2026-10-26 |

- 1.0.8 mağazaya çıkmadan yayınlandı: şu an yalnızca TestFlight build 51 alır; mağaza kullanıcıları 1.0.8'i
  kurduktan sonraki ikinci soğuk açılışta alır. 1.0.7 kullanıcılarına inmez (runtime `appVersion`).
- Gerçek kullanıcı geri bildirimi: ekstresiz kartın son ödemesi takvimde görünmüyordu. Sanal kalem yalnızca
  bugünden sonraki ilk son ödemeye yazıldığı için gün geçince siliniyordu. Artık ekstreyle karşılanmayan borç
  kalemlerine göre dönemlerin son ödeme günlerine dağıtılır, ödemeler en eski dönemden düşer; ödenmeyen dönem
  "gecikti" olarak kalır, toplam güncel kart borcuna eşittir (`features/accounts/cardDues.ts`, `tests/card-dues.cjs`).
- Güncel kart borcu yeniden girilince eski dönemle toplanmaz: `accounts.opening_balance_set_at` (tetikleyici;
  migration `20261026120000`, web reposunda, canlıya uygulandı — eski build'ler sütunu okumaz, kırılmaz).
- Web aynı gün `44b039a` ile yayınlandı.

---

## 1.0.8 — Türkçe / İngilizce dil desteği (2026-10-26)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| Android | versionCode 17 | Build `ba4c5c22-f284-4afd-a76b-f36bc7d27a23` başarılı. Play **production** gönderimi `150429b9-bcd3-4cbe-8619-f73429602770` **FINISHED**, `releaseStatus: completed`. Google inceleme/yayın durumu Play Console'dan izlenir | 2026-10-26 |
| iOS | build 51 | Build `41ba79f8-0470-4529-8a8a-39d41e11bcc2` başarılı (Swift widget dahil). App Store Connect/TestFlight gönderimi `aca5bb63-a5f3-4673-8156-9ef6315a6c73` **FINISHED**. Apple işleme süresi sonrası TestFlight'ta görünür; incelemeye kullanıcı gönderecek | 2026-10-26 |

- Build kaynak commit'i `fc7073f` (main); sürüm/runtime `1.0.8`. Android keystore ve iOS ana uygulama/widget provisioning profilleri mevcut EAS kimlik bilgilerinden kullanıldı.
- Android submit yolu bu makinedeki gerçek dosyaya göre `./google-play-service-account.json` olarak düzeltildi. Anahtar Git'e eklenmedi.
- Arayüz, yasal metinler, PDF, hatırlatma/bildirim, AI/OCR ve widget TR/EN destekler; 2947 sözlük anahtarı. Ayrıntılar: `docs/20-ingilizce-dil-destegi.md`.
- Migration `20261025184930_add_server_locale_support` ve beş ilgili Edge Function 25 Ekim'de canlıya uygulandı; mevcut 224 profil Türkçe kaldı. Mevcut finans kayıtları ve kullanıcı adları değiştirilmedi.
- İki production build `eas build --platform all --profile production --non-interactive --no-wait` ile oluşturuldu; ayrı `eas submit --id <build-id> --profile production` komutlarıyla gönderildi. 1.0.7 için OTA çıkarılmadı.
- Kalan kontrol: cihazda TR/EN akışları ve widget; mağaza İngilizce metin/görselleri; iOS'ta 1.0.8 sürümüne build 51'i seçip App Review'a gönderme. Gerçek Gemini/push/OCR denemeleri henüz yapılmadı.

---

## 1.0.7 OTA — Ekip üyesi limitleri: Plus 2, İşletme 50 (2026-10-25)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.7) | `eas update --channel production --environment production` — update group `9fd84999-2cc6-43e5-8ec8-839582d3706a` (iOS `01a173fc-b7ca-76fc-8bc3-9282674f7cf2`, Android `01a173fc-b7ca-74d6-a847-c4c04b3c6a98`), commit `5b2a7a1` + commit edilmemiş değişiklikler | 2026-10-25 |

- Asıl değişiklik sunucuda: `plan_limits.max_team_members` Plus `null → 2`, İşletme `10 → 50`
  (migration `20261025164706_team_member_limits_plus_isletme`). Paywall, abonelik ve üyeler ekranları sayıyı
  tablodan okuduğu için OTA'sız da güncellendi.
- OTA yalnızca Ücretsiz kullanıcıya görünen kilitli davet metnini (`app/workspace/[id]/members.tsx`, artık
  sayıları `plan_limits`'ten okur) ve `TEAM_PLAN_REQUIRED` mesajını (`utils/alerts.ts`) düzeltir.
- Web (vademde.app) aynı gün `45847a3` ile yayınlandı: fiyatlandırma, plan kartları, abonelik, çalışma alanı detayı.

---

## 1.0.7 — Android production (2026-10-19)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| Android | versionCode 16 | `eas build --platform android --profile production --auto-submit-with-profile production` (build `bb6e4bde-889e-45c8-a9b7-3bbdfe5838cb`, commit `1161efd`) → Play **production**, `releaseStatus: completed` (submission `1907f9d5-1011-4b06-925c-22c0c9547265`). Google incelemesi sonrası yayına girer | 2026-10-19 |

Neden: 10 Ekim'deki Android 1.0.7 build'i (versionCode 15) yalnızca alpha'ya gitmiş, production 9 Ekim'den beri 1.0.6'da
kalmıştı. Runtime politikası `appVersion` olduğu için 1.0.7 OTA'ları Play kullanıcılarına inmiyordu. Bu build 2026-10-19
OTA içeriğini (kart son ödemesi, rapor PDF) zaten içerir. Kurumsal hesap olduğundan kapalı test şartı yok.

- `eas.json` submit anahtar yolu `./google-service-account.json` olarak düzeltildi (`1161efd`) — 2 Ekim'de eski,
  diskte olmayan `google-play-service-account.json` adına dönmüştü.
- Play "Yenilikler" (500 karakter sınırı): `assets/appstore/whats-new-1.0.7.play.tr.txt` — EAS submit metni
  göndermez, Play Console'dan elle girilir.

---

## 1.0.7 OTA — İsteğe bağlı kullanım analitiği (2026-10-24)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS | production (runtime 1.0.7) | `eas update --channel production --environment production --platform ios` — update group `8064bc97-104b-4fc7-87f0-0308aefeafa3` (iOS `01a16d5e-2920-766d-8b45-3e1153f7d558`), commit `ac6bf08` | 2026-10-24 |
| Android | production (runtime 1.0.7) | `eas update --channel production --environment production --platform android` — update group `a577c197-3777-4881-aec3-08b24d339fa0` (Android `01a16d86-0ff6-711e-961b-aaec40ebee20`), commit `8d820f7` — aynı içerik bir kez daha yayınlandı; önceki grup `0c0a0d1b-7b94-42ca-a159-219b0e015eb9` (commit `38c10c1`) onun altında kaldı. Play Veri güvenliği formu (Uygulama işlemleri + Kullanıcı kimlikleri: Analiz) aynı gün incelemeye gönderildi | 2026-10-24 |

- Ayarlar > Gizlilik > **Kullanım analitiği** anahtarı (varsayılan KAPALI, KVKK açık rıza). Açıkken
  `app_opened`, `paywall_viewed`, `plan_selected`, `checkout_started` olayları `analytics_ingest_events` RPC'sine gider.
  Gizlilik metni (uygulama içi + vademde.com/gizlilik) güncellendi. Yeni native modül yok.
- RevenueCat webhook (`revenuecat-webhook`, Supabase sürüm 7) aynı gün güncellendi: olay defteri, tekrar/gecikmiş
  olay denetimi, `trialing`, `billing_period`; `--no-verify-jwt` ile dağıtıldı (RevenueCat kendi gizli başlığıyla çağırır).
- Geri alma: `revoke execute on function public.analytics_ingest_events(jsonb) from authenticated;` (anlık, veri değişmez).

## 1.0.7 OTA — Kredi kartı son ödemesi + rapor PDF (2026-10-19)

| Platform | Kanal | Durum | Gönderim |
|---|---|---|---|
| iOS + Android | production (runtime 1.0.7) | `eas update --channel production --environment production` — update group `6b1794ad-c718-481f-a6ea-9a0b7ce23d96` (iOS `01a15310-8b00-7802-b228-2d0557b3063b`, Android `01a15310-8b00-7518-a592-063cd97f5085`). iOS 1.0.7 yayındaydı; Android production hâlâ 1.0.6 (versionCode 14) olduğu için Android kullanıcılarına inmedi — aşağıdaki Android 1.0.7 production girişine bakın | 2026-10-19 |

Gerçek kullanıcı geri bildirimi: kredi kartı son ödemeleri takvimde görünmüyor, kart borcu toplam borca girmiyor.
Sebep: takvim, toplam borç ve yaklaşan vadeler yalnızca `obligations` okuyordu; kart borcu kart hesabında (açılış +
hareketler / ekstre çapası) yaşıyor. Canlıda 41 aktif kartın 35'ine hiç ekstre girilmemişti.

### Kullanıcıya görünen değişiklikler

- Kredi kartının sıradaki son ödemesi takvimde, Ana Sayfa "Yaklaşan vadeler"de ve widget'ta kendiliğinden görünür
  (ekstre/kayıt girmeye gerek yok). Tutar = güncel kart borcu − açık ekstrelerin kalanı; dokununca kart sayfası açılır.
- Kart borcu Ana Sayfa'daki toplam borca dahil.
- Kart son ödeme hatırlatması: 3 gün önce ve son ödeme günü 10:00 (borç yoksa / dönemin ekstresi girildiyse iptal).
- Takvim Liste görünümü artık tarih sırasında (taksitler sona yığılmıyordu).
- Rapor PDF yenilemesi (gerçek logo, yeni başlık/altbilgi — commit `9156863`) bu OTA ile gitti.

### Teknik değişiklikler

- `features/accounts/cardDues.ts` (`buildCardDueItems`, `useCardDueItems`), test: `tests/card-dues.cjs`.
- Migration `reminders_card_payment_due` (production'a uygulandı, ekleyici): `reminders.kind`'a `card_payment_due`.
- `send-reminders` v7 (`verify_jwt` açık) — yeni tür için bildirim metni. Eski build'ler yeni türü bildirim listesinde göstermez, kırılmaz.
- OTA komutunda `--environment production` şart: `.env.local`'de RevenueCat anahtarları yok, EAS production ortamında var.

---

## 1.0.7 — Yayında (2026-10-10 gönderildi)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| iOS | build 50 | `eas build --platform all --profile production --auto-submit-with-profile alpha` ile alındı (build ID `d5d3a1d6-6ea6-4688-9868-cbcce66edf40`, commit `3f4e3e6`) → TestFlight (submission `962f363f-e14f-41c4-b401-8fe006dac889`). App Store Connect'teki 1.0.6 sürüm kaydı 1.0.7'ye çevrildi, build 50 seçilip **incelemeye gönderildi**. 1.0.6 (build 49) hiç incelemeye gönderilmedi | 2026-10-10 |
| Android | versionCode 15 | aynı komut (build ID `27dc4c38-c0f4-47c5-a812-d6c23eee5b19`) → Play **alpha** (kapalı test) kanalı (submission `c6b84d0d-10a8-4c84-ab95-7405e9914326`); production'a test sonrası terfi | 2026-10-10 |

Finans bütünlüğü ve kullanıcı mesajları paketi (ayrıntı: `docs/17-duzeltme-durumu-2026-10-09.md` "Ek tur"). Önce
test kanallarında doğrulanır, sonra production'a gönderilir.

### Kullanıcıya görünen değişiklikler

- Ödeme / tahsilat / ciro / kart ödemesinde teknik "kontrol" ekranları kalktı; bağlantı koparsa yarım kalan işlem
  otomatik tamamlanır, olmazsa sade "Tekrar dene / İptal et" çıkar. Ham hata metinleri (TLS, fetch…) gösterilmez.
- Kredi kartı borcu en son ekstreye dayanır (ekstre çapası); kart ekranında Güncel borç / Ekstre borcu / Kullanılabilir
  (bekleyen taksitler düşülmüş) ayrı görünür; kart ödeme formu ekstre borcuyla dolar.
- Çek/senetle ödeme tek işlemde yazılır; OCR'dan girilen çekin fazlası avansa yazılır.
- Ödemesi olan kaydın yönü kilitli; kısmen ödenmiş taksit silinemez; toplam ödenenin altına düşürülemez.

### Açık takip maddeleri

- [ ] TestFlight / Play alpha'da doğrula: ciro (bağlantı kesip tekrar), çek ile ödeme (fazla tutar → avans), kart ekstresi
      ekle → kart borcu/ekstre borcu/kullanılabilir, kart borcunu öde, kayıt düzenleme (yön kilidi, taksit silme).
- [ ] Doğrulama sonrası iki platformda production'a gönder; App Store Connect'te 1.0.7 sürümünü oluştur, "Yenilikler" gir.

---

## 1.0.6 — Yayınlanmadı, 1.0.7'ye birleştirildi (2026-10-05)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| Android | versionCode 14 | `eas build --platform android --profile production` (build ID `9861fa0a-cfa5-4351-95fb-6285a26a729d`, commit `3c4bccc`), `eas submit` ile doğrudan Play **production** (submission `bafbfda6-1ed5-482c-8c03-2d821812e644`, `releaseStatus: completed`). İlk denemede Play, Meta SDK'nın eklediği `AD_ID` izni Console'daki "reklam kimliği kullanılmıyor" beyanıyla çeliştiği için reddetti; beyan "Evet" (reklam + analiz) yapıldı, Veri güvenliği formu güncellendi. 1.0.2'den beri ilk Android build'i — gerçek cihazda doğrulanmadı. Yeni Play görselleri: `assets/appstore/v3/play/` | 2026-10-09 |
| iOS | build 49 | `eas build --no-wait --auto-submit` ile alındı (build ID `810e16e2-a2ba-4f25-99e3-2e3ef582e89a`, commit `c3313c7`); submission `884cad18-7621-4aca-9a48-daac2a2751c2` planlandı — onboarding yeniden tasarımı ve finans düzeltmelerini içerir. TestFlight'ta doğrulanacak | 2026-10-09 |
| iOS | build 41 | `eas build --no-wait --auto-submit` ile alındı (build ID `c5f5739d-df3e-4edf-92bd-4615524ebe92`, commit `04d41c5`); submission `c5d57b02-ab76-459c-b6bb-822cbf17b8b6` planlandı — TestFlight'ta doğrulanacak | 2026-10-05 |

Yeniden tasarım + yeni özellikler. Native değişiklik içerir (`expo-font` eklentisi, `LSApplicationQueriesSchemes`),
bu yüzden OTA ile gelmez; yeni build ve yeni sürüm numarası gerekir (1.0.5 kapanmadan numara çakışmasın diye 1.0.6).

### Kullanıcıya görünen değişiklikler

`assets/appstore/whats-new-1.0.6.tr.txt` / `.en.txt` içinde.

### Teknik değişiklikler (release notes'a girmez)

- Tasarım: Bricolage Grotesque + IBM Plex Mono, yeni renk token'ları (`design/vademde-redesign/SAPMALAR.md`).
- Migration'lar (production'a uygulandı, hepsi ekleyici): `ai_insights`, `instrument_status` (+ tetikleyiciler, `mark_instrument_bounced`),
  `card_installment_purchases`, `cash_alert_log` (+ `send-cash-alerts` pg_cron işi, 06:00 UTC).
- Edge Function'lar (yeni): `generate-insights`, `ai-ask`, `send-cash-alerts` (hepsi `verify_jwt` açık; Gemini anahtarı mevcut secret).
  Sunucu tarafı olduğundan eski build'lere dokunmaz.
- Yapılmayanlar: ana ekran widget'ları (§5.10; App Group + native hedef gerektirir), rapor ekranı/PDF yeniden düzeni (yalnızca PDF renkleri).

### Açık takip maddeleri

- [ ] TestFlight'ta doğrula: açık/koyu tema, büyük yazı boyutu (Dynamic Type 1.3x), giriş ekranı, ana sayfa, Hızlı ekle, Aboneliklerim, Döviz ve altın.
- [ ] Çek/senet: alınan çek → ciro et → Karşılıksız (borç yeniden açılıyor mu); tahsile ver.
- [ ] Plus hesapla: Akıllı öneriler ve Sor çalışıyor mu (Gemini anahtarı/kota).
- [ ] Nakit uyarısı bildirimi ilk gün 09:00'da geldi mi (`send-cash-alerts` logları).
- [ ] App Store Connect'te 1.0.6 sürümünü oluştur, "Yenilikler" gir.

---

## 1.0.5 — Hazırlanıyor (2026-10-02)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| iOS | build 40 | `eas build --no-wait --auto-submit` ile alındı (build ID `c8bb89b4-29c3-4df4-8b65-4def9480f779`, commit `9f2eabe`); submission `b5ba6550-96fe-488f-a1ec-4efaa8921ac3` planlandı. **1.0.5 için bu build seçilmeli** | 2026-10-02 |

Build 39 önce 1.0.4 numarasıyla alındı; 1.0.4 (build 38) zaten yayında olduğu için App Store
gönderimi reddedilecekti, build `81ac7c0f-d8d9-41f1-9c00-fba0298918b8` tamamlanmadan
`eas build:cancel` ile iptal edildi (submission `c228c0c6-…` hiç çalışmadı). Sürüm 1.0.5'e çekildi.

### Kullanıcıya görünen değişiklikler

- **Ekstre harcamaları kategorilere ayrılıyor:** kredi kartı ekstresi onayında varsayılan artık
  "Kategorilere Ayır" — her harcama kendi tarihiyle karta ve Hareketler'e işlenir (önceden
  varsayılan "Sadece Toplam Borç"tu, seçim gözden kaçınca yalnızca tek kart borcu oluşuyordu).
  Satır kategorileri OCR önerisiyle önceden seçili gelir (ör. Starbucks → Restoran / Kafe); ücret/
  faiz satırları banka/kart ücreti kategorisine düşer. Kategorilere ayırırken genel KATEGORİ alanı
  sorulmaz, kart borcu kategorisiz kaydedilir.

### Teknik değişiklikler (release notes'a girmez)

- `process-document` Edge Function v22 (2026-10-02): prompt'a workspace gider kategorileri eklenir,
  her ekstre satırı kategorize edilir → `document_line_items.suggested_category_id` (migration
  `20261002120000_line_item_suggested_category.sql`, canlıya uygulandı). Sunucu tarafı olduğundan
  mevcut build'lerde de çalışır; öneriyi gösteren onay ekranı 1.0.5 ile gelir.
- `expo-updates`: `runtimeVersion.policy = appVersion`, kanallar development/preview/production.
  1.0.5 build'leri JS değişikliklerini `eas update --channel production` ile incelemesiz alabilir
  (runtime `1.0.5`); 1.0.4 ve öncesi OTA alamaz. Native değişiklik yeni build + sürüm artırımı ister.

### Açık takip maddeleri

- [ ] TestFlight'ta doğrula: ekstre tara → satırlar kategorili gelir → kaydet → harcamalar kartta ve
      Hareketler'de kendi tarihleriyle görünür; genel KATEGORİ alanı görünmez.
- [ ] App Store Connect'te 1.0.5 sürümünü oluştur, yeni build'i seç, "Yenilikler"
      (`assets/appstore/whats-new-1.0.5.tr.txt` / `.en.txt`) gir ve incelemeye gönder.

---

## 1.0.4 — Yayında (build 38)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| iOS | build 38 | `eas build --no-wait --auto-submit` ile alındı (build ID `99a2c247-fb80-46ec-97fc-453c6db867c1`, commit `b9fe192`, `finished`); submission `615d1c7b-39d5-4a3d-8bda-bb927073b466` planlandı — çek verilince cari bakiyesinin düşmesi. **1.0.4 olarak yayınlandı** | 2026-10-01 |
| iOS | build 37 | `eas build --no-wait --auto-submit` ile alındı (build ID `8bf8acb5-6019-495c-b67c-8c520ffa4e7f`, commit `be3783c`, `finished`); submission `1a374237-76e4-4711-9f9b-9000a2a35ca8` planlandı — çek ciro, avans/mahsup, anapara ayrımı, cari ekstresi. build 38 ile değiştirildi (çekin cari bakiyesinden düşmemesi) | 2026-10-01 |
| iOS | build 36 | `eas build --no-wait --auto-submit` ile alındı (build ID `7d62261f-2951-4a8c-9e4d-7921922499d8`, commit `051774b`, `finished`); submission `ddc26ed8-46d2-4447-8b05-ef5b05e1cdc5` planlandı — TestFlight'ta doğrulanacak | 2026-09-30 |
| iOS | build 33 | `eas build --auto-submit` ile gönderildi; build 36 ile değiştirildi (çek/senet ve Ödeme Yap/Tahsilat Al düzeltmelerini içermez) | 2026-09-30 |
| iOS | build 32 | App Store Connect'e `eas submit` ile yüklendi; build 33 ile değiştirildi, artık kullanılmıyor | 2026-09-30 |
| iOS | build 30 | Yüklendi ama dekontun manuel hareket formundaki hâlini içermiyor; test için build 33 kullanılır | 2026-09-29 |

Build 29 iptal edildi (dashboard halkası düzeltmesinin eski hâlini taşıyordu). Build 31 numarası
başarısız bir yükleme denemesinde tüketildi. Build 30 `--auto-submit` ile ilk denemede yüklendi;
aynı build için sonradan elle yapılan gönderimler "already submitted" hatası verir, zararsızdır.
Build 32 `eas build --no-wait` + ayrı `eas submit --id <build>` ile yüklendi. Bir gönderim "sessizce
öldü" sanılmadan önce App Store Connect'te (TestFlight) ya da submission sayfasında sonucu
doğrulamak gerekir. 1.0.3 (build 28) yayında, dokunulmadı.

Build 33, aynı gün (2026-09-30) test hesabında (`test@user.com`) bulunan bir veri bütünlüğü
sorunu üzerine eklenen düzeltmeleri taşır (bkz. aşağıdaki "Kullanıcıya görünen değişiklikler" —
cari ödeme eşleştirme, hesap zorunluluğu, dekont sonuç ekranı, altın Para Birimi etiketi). Build 32
bu düzeltmeleri içermez. `eas build --platform ios --profile production --no-wait --auto-submit`
ile gönderildi (build ID `cecb50ec-90cd-4c05-88ee-0f8944bff91d`, submission ID
`38325f68-40af-4c1b-9d6a-89f3165bd041`, ikisi de `finished`). Aynı anda elle çalıştırılan ikinci
bir `eas build` komutu build 34'ü kuyruğa aldı — submit edilmeden `eas build:cancel` ile iptal
edildi, TestFlight'a çift kayıt gitmedi.

### Kullanıcıya görünen değişiklikler

- **Yeni karşılama akışı:** 5 sahneli, animasyonlu (tara → okunur → sen onaylarsın → çalışma
  alanı ve ekip → 7 gün ücretsiz).
- **Yeni paywall:** aylık/yıllık geçişi, plan seçimi, karşılaştırma tablosu; fiyatlar RevenueCat'ten.
  7 gün ücretsiz deneme yalnızca App Store kullanıcıya uygun bulursa gösterilir. Kayıttan sonra
  ilk çalışma alanı kurulunca paywall bir kez açılır.
- **Ödeme dekontu (Plus):** ödemeye ve manuel harekete (Yeni Hareket) dekont/fotoğraf/PDF eklenir, ödeme satırındaki ataçla ya da hareket detayındaki "Dekontu aç" ile açılır;
  taranan banka dekontu için "Ödeme Dekontu" sonuç ekranı (eşleşme önerisi, onayla kaydet).
- **Belge Arşivi (Plus):** Daha Fazla → Belge Arşivi ve cari sayfasında o cariye ait dekontlar.
- **Yeni sürüm uyarısı:** App Store'da daha yeni sürüm varsa uygulama açılışında bildirir (yalnızca iOS).
- **Düzeltmeler:** altın (çeyrek/yarım/tam) birimli tutarlar artık doğru gösterilip kaydediliyor;
  dashboard bakiye kartında büyük tutar/yazı tipinde halka taşması giderildi.
- **Cari ödeme eşleştirme (build 33):** "Tahsilat/Ödeme Ekle" ile girilen tutar artık o cariye ait
  en eski açık borç/alacaktan başlayarak otomatik düşülüyor (tam kapatma/kısmi ödeme/ön ödeme) —
  önceden bağımsız bir hareket olarak kaydediliyordu, ilgili borcu/alacağı hiç etkilemiyordu.
- **Ödemede hesap zorunlu (build 33):** borç/alacak ve dekont ödeme formlarında HESAP artık
  zorunlu — önceden isteğe bağlıydı, hesapsız kaydedilen ödemeler hiçbir hesap bakiyesini
  etkilemiyor ve Hareketler'de görünmüyordu.
- **Dekont sonuç ekranı yenilendi (build 33):** diğer belge onay ekranlarıyla tutarlı hâle
  getirildi; eşleşme yoksa cari oluşturma, kayıtlı değilse banka hesabı ekleme önerilir.
- **Altın Para Birimi etiketi (build 33):** hesap detayında bazen görünen ham kod (ör.
  ceyrek_altin) düzeltildi, doğru adıyla gösteriliyor.
- **Tarama kısayolları (build 33):** Yeni Hareket ve Yeni Borç/Alacak ekranlarına kameradan
  taramaya yönlendiren bir kısayol eklendi.
- **Ödeme Yap / Tahsilat Al (build 36):** yeni ekran (`app/payments/new.tsx`). Cari menüsü,
  Hareketler + menüsü ve kayıt detayındaki "Çek / Senet ile Öde" buraya açılır. Kapatılacak
  kayıtlar seçilir (varsayılan: tümü, en eski vade önce), kısmi kapatma desteklenir. Nakit/havale/
  kart/online'da para seçilen hesaptan hemen hareket eder; artan tutar ön ödeme/avans olur.
  Build 33'teki hareket formunun otomatik dağıtımı kaldırıldı; hareket formu artık açık kaydı
  olan cari için bu ekrana yönlendirir.
- **Çek/senetle ödeme borcu ikiye katlamıyor (build 36):** önceden "Ödeme Ekle → Çek" bağımsız
  yeni bir borç açıyordu (30.000 fatura + 20.000 çek = 50.000). Artık fatura çek tutarı kadar
  kapanır, vadeli çek/senet kaydı açılır; para çek/senet vadesinde ödendiğinde hesaptan çıkar.
  Senette birden çok vade girilebilir. Taranan çek/senet onayında "hangi kaydın karşılığı?" sorulur.
- **Taksite dağıtım (build 36):** taksit belirtilmeden yapılan ödeme en eski açık taksitten
  başlayarak dağıtılır — önceden yalnızca kaydın toplamı düşüyor, taksitler ödenmemiş kalıyordu.
- **Takvim "Öde" (build 36):** artık doğrudan ödeme yazmaz, hesap seçtiren ödeme formunu açar;
  kart ekstresi/nakit avans kart sayfasına gider (önceden karta gider yazılıp kart borcu artıyordu).
- **Çek ciro (build 37):** Ödeme Yap'ta "Çek Ciro" yöntemi ve alınan çek/senet detayında
  "Ciro Et". Portföydeki alınmış çek/senet tam tutarıyla tedarikçiye verilir: çek alacağı ve
  seçilen faturalar karşılıklı kapanır (hesapsız ödeme satırları, `settled_by_obligation_id` ile
  çapraz bağlı); çek faturaları aşarsa fark tedarikçiden avans alacağı olur. Fatura ya da avans
  silinirse çek (ilgili kısmıyla) portföye döner.
- **Ön ödeme / avans cari bakiyesinde (build 37):** ödemeyi aşan tutar artık bağımsız hareket
  değil, ters yönde `avans` kaydı olur (hesap hareketi `source_obligation_id` ile ona bağlı) ve
  cari bakiyesine girer. Ödeme Yap/Tahsilat Al'da "Mahsup" yöntemi ve avans detayında "Faturadan
  Mahsup Et" ile sonraki faturadan düşülür. Avansın vadesi yoktur; gecikmiş/bu ay ödenecek
  hesaplarına ve hatırlatmalara girmez.
- **Anapara gelir/gider değil (build 37):** `transactions.financing_minor`. Nakit avansın hesaba
  yatan tutarı, ödünç verilen para ve kredi/nakit avans/borç verme geri ödemelerinin anapara payı
  (taksitte anapara/faiz kırılımı varsa orantılı, yoksa tamamı) raporlarda ve dashboard'daki
  gelir-gider analizinde sayılmaz; hesap bakiyeleri değişmez. Mevcut veri geriye dönük dolduruldu.
- **Borç Verme kaydı çalışıyor (build 37):** `obligations_document_type_check` listesinde
  `borc_verme` yoktu, kayıt veritabanında reddediliyordu (canlıda hiç borç verme kaydı yoktu).
- **Cari Hareketler sekmesi = cari ekstresi (build 37):** faturalar/fişler, çek/senet/avans
  kayıtları, bunlara yapılan ödeme/tahsilatlar (hesaptan, çek/senetle, mahsup, ciro) ve kayda bağlı
  olmayan hareketler tek listede, yürüyen cari bakiyesiyle (`getCounterpartyStatement`).
- **Takvim "Öde" nakit avansı kart sayfasına göndermiyor (build 37):** build 36'da nakit avans
  kart ödeme akışına gidiyordu; nakit avans kart bakiyesine dahil olmadığı için kart borcunu
  olduğundan az gösterirdi. Artık kayıt detayındaki ödeme formu açılır (kart hesapları listelenmez).
- **Çek verilince cari bakiyesi düşüyor (build 38):** build 37'de faturayı kapatan çek/senet
  cari bakiyesine ayrıca borç olarak ekleniyordu (Yılmaz Demir: 10.100 fatura kalanı + 20.000 çek =
  30.100). Ön muhasebe mantığıyla cari çek verilince kapanır: bir kaydı kapatmış çek/senet
  (`payments.settled_by_obligation_id` ile işaret edilen) cari detayı bakiyesine, cariler listesi
  ve ana karta, cari "Ödenecekler" kırılımına ve Hareketler sekmesindeki yürüyen bakiyeye girmez
  (`getSettlingInstrumentIds`). Cari detayında "vadede ödenecek çek/senet" olarak ayrıca gösterilir;
  Çeklerim'de, takvimde ve ana sayfadaki ödenecekler kırılımında kalır. Fatura seçilmeden verilen
  peşin çek de (fazlası/tamamı `parent_obligation_id` ile bağlı avans olur) ödeme aracı sayılır —
  sayılmasaydı avansla birbirini götürüp cari 0 görünürdü. Yalnızca Borç/Alacak formundan karşılığı
  seçilmeden tek başına girilmiş çek/senet (eski kayıtlarda borcun kendisi olarak girilmişti, canlıda
  15 verilen + 2 alınan) carinin borcu/alacağı olarak sayılmaya devam eder.
- **Ödemeye bağlı hareketler kilitli (build 36):** hareket detayında düzenle/sil yerine "Bağlı
  Kayda Git"; değişiklik kaydın ödeme geçmişinden yapılır. Çek/senetle yapılmış ödeme satırı çek/
  senet kaydına yönlendirir; çek/senet silinirse kapattığı fatura yeniden açılır.

### Teknik değişiklikler (release notes'a girmez)

- `obligations.parent_obligation_id` (sonraki build, FK değil — aynı PostgREST gerekçesi):
  otomatik doğan kayıt (ör. çek fazlasından avans) üst kayıt silinince silinir;
  `delete_settlement_payments_for_obligation` artık yalnızca aynı workspace'te siler.
- `payments.settled_by_obligation_id` (build 36) + `obligations_delete_settlement_payments`
  trigger'ı; migration `20260930120000_add_payment_settlement_instrument.sql` canlıya uygulandı.
  Kolon **kasıtlı olarak FK değil**: payments → obligations ikinci bir FK, PostgREST'teki
  `payments(...)` / `obligation:obligations(...)` gömülü seçimlerini belirsiz yapıp yayındaki
  sürümleri bozuyordu (ilk uygulamada FK ~1 dakika canlıda kaldı, hemen kaldırıldı).
- `features/payments/api.ts`: `recordPayment` taksitsiz ödemeyi `planInstallmentSlices` ile
  taksitlere böler (her dilim kendi payment+transaction çifti, 1:1 korunur); `settleObligations`,
  `settleWithInstrument`, `listObligationsSettledBy`; `deletePayment` aynı transaction'ı paylaşan
  (kart ödemesi) tüm ödeme satırlarını birlikte siler.
- `payments.receipt_document_id` + `enforce_payment_receipt_plan` trigger'ı
  (`RECEIPT_ARCHIVE_PLAN_REQUIRED`); migration `20260929120000_add_payment_receipts.sql` canlıya
  uygulandı. Yardımcı fonksiyonların RPC erişimi kapatıldı (ikinci migration
  `revoke_workspace_has_document_archive_rpc`, repodaki dosyaya katlandı).
- `process-document` Edge Function v21: `receiptDetails` şeması, dekont prompt kuralları, Plus
  planında dekont dosyasının saklanması. Gemini dekont sınıflandırması gerçek dekontla henüz test edilmedi.
- `utils/money.ts formatMinorAmount` kıymetli maden kodlarını `formatValueUnitAmount`'a yönlendirir;
  hareket ve hesap formları birim hassasiyetine göre ayrıştırır (sikkelerde ×100 hatası giderildi).
- Harekete bağlı dekont `financial_documents.transaction_id` ile tutulur; Plus kilidi yalnızca istemcide (dekont taraması ücretsiz planda da hareket kaydedebildiği için sunucuda payments'taki gibi bir tetikleyici yok).
- `services/appUpdate.ts`: iTunes Lookup ile sürüm kontrolü, aynı sürüm için 24 saatte bir uyarı.
- `services/purchases.ts`: `getTrialEligibility` (RevenueCat uygunluk kontrolü) ve `freeTrialDays`.
- App Store Connect'te dört aboneliğe (Plus/İşletme, aylık/yıllık) "1 hafta ücretsiz" tanıtım teklifi
  eklendi (29 Eylül 2026'dan itibaren, 175 ülke, bitiş yok). Tek abonelik grubu olduğu için deneme
  kullanıcı başına bir kez sunulur.

### Açık takip maddeleri

- [ ] TestFlight'ta dashboard halkasını %100 ve %135 yazı tipinde doğrula.
- [ ] Gerçek bir banka dekontuyla Gemini sınıflandırmasını ve dekont sonuç ekranını dene.
- [ ] Sandbox'ta paywall'da "7 gün ücretsiz başlat"ın göründüğünü doğrula.
- [x] `eas build` ile build 33'ü al ve gönder (2026-09-30, tamamlandı).
- [x] Build 36'yı al ve gönder (2026-09-30; build 35 numarası EAS tarafında tüketilmiş, 36 kullanıldı).
- [x] App Store Connect'te 1.0.4 için build 38 seçildi; 1.0.4 yayında.
- [ ] TestFlight'ta doğrula: 30.000 fatura + 20.000 çek → fatura 10.000 kısmen ödendi, cari borç
      30.000; çek vadesinde "Öde" → hesap bakiyesi 20.000 düşer; çek silinince fatura 30.000'e döner.
- [x] Fazla ödeme/avansın cari bakiyesine dahil edilmesi, anaparanın gelir/gider sayılmaması,
      çek ciro, cari ekstresi — kodlandı; migration'lar `20260930150000_advances_financing_document_types.sql`
      ve `20260930160000_obligation_parent_link.sql` canlıya uygulandı; build 37 ile gönderildi.
- [ ] TestFlight'ta doğrula: A'dan alınan 20.000 çek → B'nin 15.000 faturasına ciro → fatura kapanır,
      B'den 5.000 avans alacağı; B'ye 10.000 peşin ödeme → cari bakiyesi +10.000, sonra 30.000 fatura
      → Mahsup → cari borç 20.000; cari Hareketler sekmesinde tüm satırlar ve yürüyen bakiye.
- [ ] App Store Connect'te 1.0.4 sürümünü oluştur, build 33'ü seç, "Yenilikler"
      (`assets/appstore/whats-new-1.0.4.tr.txt`) ve ekran görüntülerini
      (`assets/appstore/v2/vademde-01.png`…`vademde-10.png`) gir.

---

## 1.0.3 — İncelemede (2026-09-13)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| iOS | build 28 | App Store Connect'te, incelemeye hazır | 2026-09-13 |

1.0.2 yayındayken (build 26) alınan sürüm — Android için ayrı bir build alınmadı.
**Build 27 kullanılmadı**: App Store Connect tarafından "Invalid Binary" (ITMS-91064)
olarak reddedildi, build 28 ile devam edildi (bkz. aşağıdaki teknik değişiklikler).

### Kullanıcıya görünen değişiklikler

Bu sürümde arayüzde görünen bir değişiklik yok.

### Teknik değişiklikler (release notes'a girmez)

- **Meta Ads SDK entegrasyonu** (`54ed63c`, `4651473`) — `react-native-fbsdk-next` +
  `expo-tracking-transparency` kuruldu. Meta Ads Manager'da iOS için App Install/App Ads
  kampanyası oluşturabilmek amacıyla; SDK olmadan Meta, uygulamayı iOS 14+ kampanyaları
  için seçilebilir app listesine almıyordu.
  - `app.json`: `react-native-fbsdk-next` plugin'i (appID, clientToken, scheme),
    `expo-tracking-transparency` plugin'i (Türkçe ATT izin metni), `SKAdNetworkItems`
    (Meta'nın iki resmi kimliği).
  - `services/metaAds.ts` (yeni) — App Tracking Transparency izni uygulama açılışında
    isteniyor, sonuç `Settings.setAdvertiserTrackingEnabled`/`setAdvertiserIDCollectionEnabled`
    ile SDK'ya bildiriliyor. `isAutoInitEnabled`/`autoLogAppEventsEnabled`/
    `advertiserIDCollectionEnabled` app.json'da bilinçli olarak `false` bırakıldı ve SDK
    burada, ATT sonucu belli olduktan **sonra** manuel başlatılıyor — ilk halinde SDK
    ATT isteminden önce otomatik başlayıp IDFA toplamaya başlıyordu (App Store İnceleme
    Kuralları 5.1.2 ihlali riski), commit `4651473` ile düzeltildi.
  - Client token App Dashboard > Settings > Advanced'dan alındı; App Secret'ten farklı
    olarak client-side/public bir değer, koda gömülmesi Meta'nın kendi tasarımı.
- **ITMS-91064 düzeltmesi** (`ed9a3f3`) — build 27, `app.json`'daki
  `privacyManifests.NSPrivacyTracking: true` + boş `NSPrivacyTrackingDomains`
  kombinasyonu yüzünden "Invalid Binary" aldı. FBSDK pod'u zaten kendi geçerli
  `PrivacyInfo.xcprivacy`'sinde kendi tracking/domain beyanını taşıyor; bunu kendi
  üst seviye manifest'imizde tekrar deklare etmeye gerek yoktu.
  `NSPrivacyTracking` build 27 öncesindeki haline (`false`) döndürüldü, eklenen
  Device ID veri tipi girdisi kaldırıldı. Kullanıcıya gösterilen asıl tracking beyanı
  zaten App Store Connect'teki App Privacy formu (nutrition label) — o formdan
  bağımsız, ondan etkilenmedi.
- Meta App ID: `1606561071252139`.

### Açık takip maddeleri

- [x] App Store Connect'te sürüm 1.0.3 oluşturulup build 28 seçildi, incelemeye
      hazır duruma getirildi.
- [x] App Privacy (nutrition label) formu güncellendi — Device ID / Third-Party
      Advertising / Tracking: Yes, Linked: Hayır.
- [ ] Android tarafında `advertiserTrackingEnabled` şu an koşulsuz `true` — KVKK/GDPR
      için ayarlarda açık bir onay anahtarı yok. Android'de de Meta reklamı verilecekse
      bu eklenmeli.

---

## 1.0.1 — İncelemede (2026-09-01)

| Platform | Build | Durum | Gönderim |
|---|---|---|---|
| iOS | build 25 | App Store incelemesinde | 2026-09-01 |
| Android | versionCode 12 | Play production incelemesinde | 2026-09-01 |

1.0.0 (build 21) yayınlandıktan sonra biriken tüm değişiklikleri içerir. **Build 22 hiç
yayına alınmadı** (reddedilmedi, kullanıcı yayınlamadı), bu yüzden onun özellikleri de
kullanıcılar için ilk kez bu sürümle gidiyor.

### Kullanıcıya görünen değişiklikler

Build 22'den devreden:
- **Varsayılan karanlık tema** — uygulama ilk kurulumda koyu temada açılıyor
  (`store/themePreferenceStore.ts` varsayılanı `'dark'`); Ayarlar'dan Sistem/Açık seçilebilir.
- **Değiştirilebilir uygulama ikonu** — Ayarlar > Uygulama İkonu: Koyu / Monokrom / Mor /
  Varsayılan (`@howincodes/expo-dynamic-app-icon`).
- **Hareket/hesap ikon tutarlılığı** — transferlerde (ör. kredi kartı ödemesi) Ana Sayfa ve
  Hareketler aynı ikonu gösteriyor (asıl ikon = hedef hesap/kart, alt satır = kaynak).
  Cari/firma adı işlem başlığında öne çıkıyor. Kasa/Cüzdan gibi bankasız hesaplarda gerçek
  değer birimi ikonu (TL/USD/altın).

Bu sürümde yeni (commit `511721b`):
- **Çalışma alanı yönetimi tek ekranda** — ad düzenleme/silme Profil'den
  `app/workspace/[id]/members.tsx`'e taşındı; özet kartı (durum, üye/rol/davet sayısı),
  davet kodu kopyalama ve tehlikeli bölge aynı ekranda.
- **Ana sayfada hızlı tema geçişi** — başlık yanından açık/koyu.
- **Ayarlar** — Bildirimler ve Gizlilik Politikası/KVKK satırları eklendi.

### Teknik değişiklikler (release notes'a girmez)

- **Uygulama dili Türkçe tanımlandı** (`ab4f23f`) — `ios.infoPlist`'te
  `CFBundleDevelopmentRegion` ve `CFBundleLocalizations` tanımsızdı; iOS bu durumda "en"
  varsayıyor ve App Store ürün sayfasındaki "Diller" satırı İngilizce görünüyordu.
  İkisi de `"tr"` yapıldı. **Yayın sonrası doğrulanmalı.**
- **`RECORD_AUDIO` izni kaldırıldı** (`361d3d3`) — Android'de tanımlıydı ama kodda hiçbir
  yerde ses kaydı kullanılmıyor. `permissions`'tan çıkarıldı, `expo-camera` eklentisine
  `recordAudioAndroid: false` verildi, `blockedPermissions` ile manifest birleştirmede
  `tools:node="remove"` garantiye alındı. Kullanılmayan hassas izin Play politika riski
  oluşturuyor ve mağaza sayfasında mikrofon izni olarak görünüyordu.
- **Service account anahtarı korumaya alındı** (`ab826d1`) — `.gitignore` kuralı
  `google-play-service-account.json` idi, dosyanın gerçek adı `google-service-account.json`;
  yani anahtar ignore **edilmiyordu**. `*service-account*.json` glob'u eklendi. Anahtar
  geçmişte hiç commit'lenmemişti, rotasyon gerekmedi.
- **`eas.json` submit yolu düzeltildi** (`ab826d1`) — `serviceAccountKeyPath` diskte
  olmayan bir dosyayı gösteriyordu.
- **Play production submit profili** (`361d3d3`) — `submit.production.android.track`
  `alpha` → `production`. Kapalı test için ayrı `alpha` profili eklendi.

### Build notları

- iOS build 24 alındı ama **derleme sırasında iptal edildi**: Türkçe dil tanımı eksikti.
  Yerine build 25 alındı, böylece fazladan bir inceleme turu harcanmadı. Build 23 hiç
  kullanılmadı.
- Android `releaseStatus` bilinçli olarak `completed` bırakıldı (kullanıcı kararı):
  onaylandığında otomatik %100 yayına geçer, ara onay adımı yok.
- Kurumsal Play hesabı olduğu için 12 test kullanıcısı / 14 gün kapalı test şartından
  muaf; doğrudan production'a çıkıldı.

### Açık takip maddeleri

- [ ] Yayın sonrası App Store ürün sayfasında "Diller" satırının Türkçe göründüğünü doğrula.
- [ ] **Büyük ekran / yön kısıtlaması** — Play Console uyarısı. `app.json`'da
      `"orientation": "portrait"` var; Android 16'dan itibaren genişliği 600dp üzerindeki
      ekranlarda (tablet, katlanabilir) bu kilit yok sayılıyor ve uygulama yeniden
      boyutlandırmaya zorlanıyor. Arayüz yalnızca dikey telefon için tasarlandığından
      tablette bozulma riski var — bir sonraki sürümden önce tablet/yatay davranışı gözden
      geçirilmeli. Yayını engellemiyor.
- [ ] **Edge-to-edge deprecated API** — Play Console uyarısı. Kaynağı Expo'nun ürettiği
      `styles.xml`'deki `android:statusBarColor` / `android:navigationBarColor`
      (ikisi de `transparent`). API 35'te deprecated, API 36'da yok sayılıyor. Değerler
      zaten şeffaf olduğu için pratik etkisi yok; Expo şablonu güncellendiğinde kaybolur.
      **Aksiyon gerekmiyor**, kayıt amaçlı.

---

## 1.0.0 — Yayında (2026-08)

| Platform | Build | Durum |
|---|---|---|
| iOS | build 21 | App Store'da yayında |
| Android | — | Kapalı test (alpha) |

İlk App Store yayını. 2026-08-18'de gönderildi.

Kullanıcıya görünen değişiklikler:
- **Yazı boyutu düzeltmesi** — Control Center'dan yazı boyutu büyütüldüğünde bazı ekranların
  (ör. Ana Sayfa bakiye kartı) bozuk kalması giderildi.
- **Hareketler düzeltmesi** — "Tümü" sekmesinde kısmi ödenen/tahsil edilen borç-alacaklarda
  vade tarihi yerine gerçek ödeme tarihi gösteriliyor.
- **Belge tarama (OCR) iyileştirmesi** — kişi/firma daha isabetli tanınıyor, kategori
  otomatik öneriliyor, nakit ödemelerde kayıtlı Kasa hesabı otomatik seçiliyor.

Teknik: `app.json` privacyManifests eklendi.

---

## Yayın altyapısı notları

**EAS CLI konumu.** `eas` global olarak nvm'deki **node v24.11.0** altında kurulu. Kabuk
varsayılan olarak `/usr/local/bin/node` (v20) kullandığı için `eas` doğrudan bulunamaz:

```bash
export PATH="$HOME/.nvm/versions/node/v24.11.0/bin:$PATH"
```

**Sürüm yönetimi.** `eas.json`'da `appVersionSource: "remote"` + production profilinde
`autoIncrement: true`. Yani:
- **Build numarası / versionCode** EAS tarafında tutulur ve otomatik artar — `app.json`'a
  elle yazılmaz.
- **Sürüm adı (`version`)** `app.json`'dan gelir ve **elle yükseltilmelidir**. Mağazada
  yayında olan bir sürümle aynı numarayla güncelleme yayınlanamaz.

**Komutlar.**

```bash
# iOS
eas build  --platform ios     --profile production
eas submit --platform ios     --profile production

# Android — production
eas build  --platform android --profile production
eas submit --platform android --profile production

# Android — kapalı test
eas submit --platform android --profile alpha
```

`--no-wait` build'i kuyruğa alıp hemen döner; `--auto-submit` build biter bitmez yükler.

**`eas submit` neyi yapmaz.** iOS'ta binary'yi yalnızca App Store Connect'e yükler —
sürümü **incelemeye göndermez**. ASC'de sürüm oluşturma, build seçme, "Yenilikler" metnini
girme ve incelemeye gönderme adımları elle yapılır.

**App Store dilinin iki katmanı.** Karıştırılmaya müsait:
1. Ürün sayfasındaki **"Diller"** satırı → binary'deki `CFBundleLocalizations`'tan gelir,
   build ile değişir.
2. Sayfa **metinlerinin** dili (ad, açıklama, anahtar kelimeler) → App Store Connect >
   App Information > **Primary Language**. Web arayüzünden elle ayarlanır, build ile
   değişmez. (Vademde'de zaten Türkçe.)

**Mağaza metinleri için karakter sınırları.** Subtitle 30, Promotional Text 170,
"Yenilikler" 4000, Keywords 100. Apple aramada **uygulama adı + subtitle + Keywords**
alanlarını birlikte indeksler; subtitle'daki kelimeleri Keywords'te tekrar etmeyin.
Promotional Text yeni sürüm gerektirmeden değiştirilebilir, Subtitle gerektirir.

**Play'de gönderim öncesi zorunlular.** Uygulama giriş gerektirdiği için **App access**
bölümüne çalışan bir demo hesap (e-posta + şifre) girilmelidir — en sık görülen red
sebebi budur. Ayrıca veri güvenliği formu, içerik derecelendirme, hedef kitle, gizlilik
politikası URL'si.
