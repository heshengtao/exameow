<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Exameow — yapay zekâ destekli sınav sorusu üreticisi: çalışma materyalini yükle, saniyeler içinde sınav soruları al">
</p>

<p align="center">
  <a href="https://github.com/heshengtao/exameow/releases"><img src="https://img.shields.io/github/v/release/heshengtao/exameow?style=flat-square&color=1A6CFF" alt="GitHub sürümü"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-1A6CFF?style=flat-square" alt="Lisans: Apache-2.0"></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20/%20macOS%20/%20Linux%20/%20Android%20/%20Web-1A6CFF?style=flat-square" alt="Platformlar: Windows, macOS, Linux, Android, Web">
  <a href="https://hub.docker.com/r/ailm32442/exameow"><img src="https://img.shields.io/docker/pulls/ailm32442/exameow?style=flat-square&color=1A6CFF" alt="Docker indirme sayısı"></a>
</p>

<p align="center">
  <a href="README_zh.md"><b>简体中文</b></a> ·
  <a href="README_zh_TW.md"><b>繁體中文</b></a> ·
  <a href="README.md"><b>English</b></a> ·
  <a href="README_ja.md"><b>日本語</b></a> ·
  <a href="README_ko.md"><b>한국어</b></a> ·
  <a href="README_es.md"><b>Español</b></a> ·
  <a href="README_fr.md"><b>Français</b></a> ·
  <a href="README_de.md"><b>Deutsch</b></a> ·
  <a href="README_ru.md"><b>Русский</b></a> ·
  <a href="README_ar.md"><b>العربية</b></a> ·
  <a href="README.tr.md"><b>Türkçe</b></a>
</p>

<p align="center">
  <a href="https://exam.superagentparty.com/"><b>Canlı Demo</b></a> ·
  <a href="https://github.com/heshengtao/exameow/releases">İndir</a> ·
  <a href="https://hub.docker.com/r/ailm32442/exameow">Docker Hub</a>
</p>

## Exameow nedir?

**Exameow (过了喵)**, çalışma materyallerinizi saniyeler içinde sınav kalitesinde sorulara dönüştüren **açık kaynaklı bir yapay zekâ soru üreticisidir**. PDF, Word belgesi, PowerPoint sunumu, görsel veya metin yükleyin — yapay zekâ içeriği okur ve ihtiyacınıza göre çoktan seçmeli, doğru/yanlış, boşluk doldurma ve kısa yanıt soruları üretir.

Hesap, abonelik isteyen ya da verilerinizi buluta gönderen diğer yapay zekâ test üreticilerinin aksine Exameow **yerel öncelikli ve gizlilik odaklıdır**. Soru bankalarınız, alıştırma kayıtlarınız ve yanlış soru geçmişiniz cihazınızda kalır. Masaüstü ve mobil uygulamalar, kendi OpenAI uyumlu API anahtarınızla (OpenAI, DeepSeek, Qwen, GLM veya kendi barındırdığınız herhangi bir model) **tamamen çevrimdışı** çalışır.

Öğretmenler ve eğitmenler için Exameow'da yerleşik bir **çevrimiçi sınav aktarımı** vardır — sınavları yerel soru bankalarınızdan yayınlayın, 6 haneli bir kod paylaşın, öğrenciler herhangi bir tarayıcıdan katılsın. Anında puanlama, öğretmen paneli ve kötüye kullanım korumaları dahildir. Tüm yığını tek bir Docker komutuyla kendiniz barındırabilirsiniz.

<p align="center">
  <a href="https://exam.superagentparty.com/"><img src="screenshots/Cover.png" width="100%" alt="Exameow masaüstü ve mobil uygulama arayüzü"></a>
</p>

## Canlı Demo

Çevrimiçi deneyin: **[exam.superagentparty.com](https://exam.superagentparty.com/)**

Demo, Cloudflare Workers üzerinde ücretsiz Workers AI kotasıyla çalışır:

- ⏳ **Günlük kota sınırlıdır** — Cloudflare'in ücretsiz yapay zekâ kotası her gün sıfırlanır
- 📄 **Bağlam penceresi sınırı** — büyük belgeler modelin bağlam penceresine sığması için kısaltılır

Sınırsız kullanım için Docker ile kendiniz barındırın ya da kendi API anahtarınızla masaüstü/mobil uygulamaları kullanın.

## Özellikler

### ✨ Yapay zekâ ile soru üretimi — Dosyayı yükle, sınav sorusunu al

Exameow, çalışma materyallerini **10'dan fazla dosya biçiminde** çözümler — PDF, DOCX, XLSX, PPTX, EPUB, ODT, TXT, CSV, HTML ve görseller (PNG/JPG/WEBP/GIF/BMP). Tek dosya yükleyebilir veya birden fazla dosyayı sürükle-bırak ile aynı anda ekleyebilirsiniz. Yapay zekâ **5 soru türünde** soru üretir: tek doğru seçmeli, çoktan seçmeli, doğru/yanlış, boşluk doldurma ve kısa yanıt. Tür başına soru sayısını, zorluk düzeyini (kolay/orta/zor), çıktı dilini ve konu/bölüm filtresini siz belirlersiniz. Büyük belgeler otomatik olarak parçalara ayrılır, tekrarlar ayıklanarak partiler hâlinde üretilir. Herhangi bir OpenAI uyumlu API ile çalışır — OpenAI, DeepSeek, Qwen, GLM — veya demo sitesinde yerleşik ücretsiz Cloudflare AI'ı kullanabilirsiniz. Sonuçları XLSX veya CSV olarak dışa aktarın.

- **Zengin giriş biçimleri** — PDF, DOCX, XLSX, PPTX, EPUB, ODT, TXT, CSV, HTML, görseller (PNG/JPG/WEBP/GIF/BMP) ve her tür metin/kod dosyası; sürükle-bırak ile çoklu dosya yükleme
- **5 soru türü** — Tek doğru seçmeli, çoktan seçmeli, doğru/yanlış, boşluk doldurma, kısa yanıt; tür başına sayı kontrolü
- **İnce ayar** — Zorluk (kolay/orta/zor), çıktı dili ve konu/bölüm filtresi
- **Akıllı partileme** — Büyük belgeler otomatik bölünür, tekrarlar ayıklanarak partiler hâlinde üretilir
- **Her OpenAI uyumlu API** - OpenAI, DeepSeek, Qwen, GLM, OpenCode (Zen/Go) vb.; veya demo sitesindeki yerleşik ücretsiz Cloudflare AI
- **Dışa aktarma** — XLSX (masaüstü, mobil ve kendi barındırılan Docker'da soru görsellerini gömer), CSV (yalnızca metin) ve Word sınav kâğıtları. Cloudflare sürümü yalnızca metin üretir.

### 📚 Alıştırma modları — Daha akıllı çalış, daha çok zorlanma

Üretilen soruları etkileşimli çalışma oturumlarına dönüştürün. Sırayla çalışın, soruları ve seçenekleri rastgele karıştırın veya otomatik oluşturulan kâğıtlarla süreli deneme sınavı olun. Yanlış sorular otomatik izlenir ve tekrar ettirilir — bir soruyu üst üste birkaç kez doğru yanıtladığınızda yanlış listesinden düşer. Sınav modu (cevabı görmeden yanıtla) ile kart modu (cevaplar görünür) arasında geçiş yapın. Kısa yanıt soruları, referans cevaplara göre yapay zekâ tarafından puanlanır; elle yeniden puanlama da desteklenir. Soru bankalarını akıllı sütun eşleştirmesiyle XLSX/CSV üzerinden içe ve dışa aktarın.

- **Sıralı alıştırma** — Soru bankasını sırayla çözün
- **Rastgele alıştırma** — Sorular ve seçenekler karıştırılır, akılda kalıcılık artar
- **Deneme sınavı** — Herhangi bir bankadan, tür başına sayısı ayarlanabilen rastgele bir sınav kâğıdı otomatik oluşturulur
- **Yanlış soru tekrarı** — Hatalarınızı izleyin, yalnızca yanlış yaptıklarınızı çalışın ve ilerledikçe listeden düştüklerini görün
- **Sınav / kart modları** — Cevabı görmeden yanıtlayın ya da cevapları görünür şekilde sorular arasında gezinin
- **Yapay zekâ puanlaması** — Kısa yanıtlar referans cevaba göre yapay zekâ tarafından geri bildirimle puanlanır; elle yeniden puanlama desteklenir
- **Soru bankası yönetimi** — XLSX/CSV'den akıllı sütun eşleştirmesiyle banka içe aktarın; istediğiniz an dışa aktarın. XLSX'te her alan için bir görsel sütunu vardır (`Stem image`, `Option A image` … `Option H image`); böylece soru kökü ve her seçenek masaüstü, mobil ve kendi barındırılan Docker'da kendi görselini taşıyabilir. CSV dışa aktarımı görseller atlandığında uyarır.
- **Bölüm bazlı alıştırma** — CSV/XLSX'e bir `Chapter` sütunu ekleyin; aynı adı taşıyan sorular otomatik gruplanır. Alıştırmadan önce bölümsüz sorular dahil bir veya birden fazla bölüm seçin. Bölüm bilgisi olmayan bankalar çalışmaya devam eder.
- **Yapay zekâ ile bölüm etiketleme** — Yeni soru üretirken isteğe bağlı anahtarı açarak kaynak belgedeki bölümleri veya bilgi konularını kullanın. Varsayılan olarak kapalıdır ve mevcut üretim isteklerini kullanır.

### 📝 Çevrimiçi sınavlar — Yayınla ve öğrencileri davet et

Birden fazla yerel soru bankasından, tür başına soru sayısı ve puan değeri ayarlanabilen sınavlar oluşturun. Başlık, başlangıç zamanı ve sınav süresi belirleyin. **6 haneli bir kod** veya sınav bağlantısı paylaşın — öğrenciler uygulama kurmadan herhangi bir cihazın tarayıcısından katılır. Otomatik gönderimli yerel geri sayım oturumları adil tutar; ilerleme sayfa yenilense de kaybolmaz. Nesnel sorular gönderim sırasında sunucuda puanlanır, cevaplar ve açıklamalar anında gösterilir. Öğretmen paneli, puana göre sıralanmış sonuçları soru bazında inceleme imkânıyla listeler. Gizlilik için sınav verileri 7 gün sonra otomatik olarak silinir. Kötüye kullanım önlemleri: IP başına günde 20 yayın, 3 farklı IP'den gelen tek dokunuşluk öğrenci bildirimi sınavı otomatik olarak askıya alır. **Docker imajı tamamen kendi kendine yeterlidir** — çevrimiçi sınav aktarımı SQLite üzerinde çalışır ve demo sitesine hiç bağımlı değildir.

- **Bankalardan sınav başlatma** — Birden fazla yerel bankadan, tür başına soru sayısı ve puanla sınav derleyin; başlık, başlangıç zamanı ve süre belirleyin
- **6 haneli kod + sınav bağlantısı** — Öğrenciler uygulama kurmadan herhangi bir cihazın tarayıcısından katılır
- **Süreli oturumlar** — Otomatik gönderimli yerel geri sayım; ilerleme sayfa yenilense de korunur (kaldığınız yerden devam)
- **Anında puanlama** — Nesnel sorular gönderimde sunucuda cevap ve açıklamayla puanlanır; sonuçlar istediğiniz an incelemek için yerel olarak saklanır
- **Öğretmen paneli** — Puana göre sıralanmış sonuçlar ve soru bazında detay; sonuçlar yerel olarak önbelleğe alınır, sınav bittikten sonra yalnızca bir kez çekilir; öğretmen sınavı istediği an silebilir (öğrencileri anında engeller ve sonuçları temizler)
- **Gizlilik öncelikli aktarım** — Sınav verileri Cloudflare D1'de en fazla 7 gün kalır, sonra otomatik silinir; cevaplar gönderimden önce öğrencilere asla iletilmez
- **Kötüye kullanım koruması** — IP başına günde 20 yayın; tek dokunuşluk öğrenci bildirimi 3 farklı IP'ye ulaştığında sınav otomatik askıya alınır; yöneticiler `#/admin` sayfasından inceleyip geri açabilir veya silebilir
- **Tamamen kendi barındırma** — Docker imajı aynı sınav aktarımını (SQLite) içerir ve demo sitesine hiç bağımlı değildir; yönetici sayfasını korumak için `ADMIN_TOKEN` ayarlayın (varsayılan `pass`, `#/admin` sayfasına ilk girişte değiştirilmesi zorunludur)

### 🔍 Arama modları — Cevapları hızlı bul

Yerel soru bankalarınızda bir soruyu yazarak veya yapıştırarak arama yapın — isteğe bağlı yapay zekâ yanıtı açıklama sağlar. **Fotoğrafla arama**, kameranızdan veya yüklediğiniz görsellerden soruları tanımak için cihaz içi OCR kullanır (işlem tarayıcınızda yerel olarak yapılır, hiçbir şey yüklenmez). **Kamera ile canlı arama**, kameranızı ekrana veya kâğıda çevirir; yapay zekâ eşleşen soruları gerçek zamanlı izler. **Ekran kaydı ile arama**, herhangi bir pencerenin üzerine bir yakalama çerçevesi çizmenizi sağlar — yapay zekâ bu alanı izler ve cevapları yüzen bir katmanda gösterir (Windows/macOS/Linux/Android; sistem kısıtlamaları nedeniyle iOS'ta kullanılamaz).

- **Metin araması** — Bir soruyu yazın veya yapıştırın, yerel bankalarınızda eşleşmeleri bulun; isteğe bağlı yapay zekâ yanıtı
- **Fotoğrafla arama** — Sorunun fotoğrafını çekin veya yükleyin; cihaz içi OCR (tarayıcıda yerel çalışır, yükleme yok)
- **Kamera ile canlı arama** — Kamerayı ekrana/kâğıda çevirin; yapay zekâ izler ve soruları gerçek zamanlı eşleştirir
- **Ekran kaydı ile arama** — Herhangi bir pencerenin üzerine yakalama çerçevesi çizin; yapay zekâ izler, yüzen cevap katmanıyla canlı eşleştirir (Windows / macOS / Linux / Android; sistem kısıtlamaları nedeniyle iOS'ta yok)

### 🤖 MCP — Diğer yapay zekâ araçlarının Exameow'u sürmesi

Exameow, yerleşik bir **Model Context Protocol (MCP)** sunucusu içerir. Herhangi bir MCP istemcisini bağlayın; bankalarınızı okuyabilir, bir belgeden soru üretebilir, alıştırma başlatabilir, cevap puanlayabilir, CSV/XLSX dışa aktarabilir ve çevrimiçi sınav yayınlayabilir — siz de arayüzün canlı güncellendiğini görürsünüz.

- **Tek uç nokta, üç yapı** — masaüstünde `http://127.0.0.1:5274/mcp`, mobilde `http://<telefon-ip>:5274/mcp`, kendi barındırmada `http://<host>:3000/mcp`
- **28 araç** — çözümleme, üretim, cevaplama, puanlama, açıklama, dışa aktarma, web araması, banka/alıştırma/yanlış soru yönetimi, sürekli ders anlatımı (`next_question`), sınav yayınlama ve arayüz yönlendirmesi
- **`exameow` komut satırı** — yalnızca kabuğu olan araçlar için paketlenmiş ince bir MCP istemcisi (`status` / `start` / `tools` / `call`)
- **Yapay zekâ becerileri** — `SKILL.md` dosyasını tek komutla ajanınızın beceri dizinine kurun; herhangi bir araca soru üretmeyi ve tek tek soru sorarak ders anlatmayı öğretin
- **Yerel çağrı anahtarsızdır** — geri döngü (loopback) istekleri jeton istemez; LAN/uzak istemciler yine taşıyıcı jeton kullanır

Bunu herhangi bir yapay zekâ istemcisinin sohbet kutusuna yapıştırın, kendini bağlasın:

> Connect to the Exameow MCP server: use the Streamable HTTP transport, name it `exameow`, and point it at `http://127.0.0.1:5274/mcp`. This is a loopback address, so no authentication is needed. Then call `tools/list` to confirm the available tools.

Veya paketlenmiş komut satırını kullanın:

```bash
exameow status
exameow call generate_exam --json '{"source":{"path":"/abs/notes.pdf"},"params":{"count":10},"save_to_bank":true}'
```

Kurulum, aracın tam listesi, CLI ve beceriler: **[MCP.md](MCP.md)**.

### 🧠 Yapay zekâ becerileri — Herhangi bir araca üretmeyi ve ders anlatmayı öğret

Exameow, çalışan uygulamayı MCP üzerinden nasıl süreceğini bir yapay zekâ ajanına öğreten bir **Beceri** (`skills/exameow`) içerir: bir belgeden soru üretmek, banka kaydetmek, alıştırma başlatmak, cevap puanlamak, açıklamak ve tartışmak, ardından `next_question` ile tek tek ilerlemek. Yerleşik **MCP** sunucusu üzerinden çalıştığı için Agent Skills destekleyen her araç onu kullanabilir.

**Seçenek 1 · Komut satırından kurun**

```bash
npx skills add heshengtao/exameow
```

**Seçenek 2 · Ajanınızdan kurmasını isteyin**

```
Install this Skill: https://github.com/heshengtao/exameow
```

Doğrudan kaynak: [`skills/exameow`](https://github.com/heshengtao/exameow/tree/main/skills/exameow).

### 🧩 DeepSeek Harness eklentisi — Günlük Çalışma sayfası

Yardımcı eklenti [`exameow-dsh-habit`](https://github.com/heshengtao/exameow-dsh-habit), kenar çubuğunda **Automation tasks** altına yerel bir **Daily Study** sayfası ekler: günlük hedef, kesintisiz gün serisi, XP, yedi günlük görünüm ve sizi seçtiğiniz saatte Exameow'a geri getiren kalıcı bir DSH hatırlatıcısı.

Yapay zekânızdan kurmasını isteyin:

```
Install this plugin: https://github.com/heshengtao/exameow-dsh-habit
```

### 🌐 Çapraz platform ve gizlilik — Veriniz, cihazınız

Exameow **Windows, macOS, Linux, Android ve Web** üzerinde çalışır (iOS'u kendiniz derleyebilirsiniz). Web sürümünü **tek bir Docker komutuyla** yayınlayın. Tüm soru bankaları, alıştırma kayıtları ve yanlış soru geçmişi yerel olarak saklanır — çevrimiçi sınav aktarımını kullanmayı seçmediğiniz sürece hiçbir şey bir sunucuya yüklenmez. Masaüstünde API anahtarları **AES-256-GCM** ile şifrelenir. Arayüz sistem dilini otomatik algılar ve tek dokunuşla dil değiştirilebilir.

- **Masaüstü ve mobil** — Windows, macOS, Linux, Android (iOS'u kendiniz derlersiniz)
- **Kendi barındırdığınız web** — Tek komutla Docker dağıtımı
- **Yerel öncelikli** — Soru bankaları, alıştırma kayıtları ve yanlış sorular cihazınızda kalır; masaüstünde API anahtarları AES-256-GCM ile şifrelenir
- **Çok dilli arayüz** — Sistem dilini otomatik algılar (Çince / İngilizce / Japonca / Korece / İspanyolca / Fransızca / Almanca / Rusça / Arapça / Türkçe), tek dokunuşla değiştirilir

## Türkçe dil ayarları

Exameow'un arayüzü çok dillidir ve Türkçe tam desteklenir. Arayüz dili ile üretilen soruların dili **birbirinden bağımsızdır**; ikisini ayrı ayrı seçersiniz.

- **Arayüz dilini değiştirme** — Uygulamanın üst çubuğundaki **dil (küre) simgesine** dokunun ve açılan listeden **Türkçe**'yi seçin. Aynı ayar `Mine → System Settings` (`#/mine/settings`) sayfasındaki dil açılır listesinde de bulunur. Seçim `localStorage` içindeki `exameow-locale` anahtarında saklanır, yani bir sonraki açılışta korunur.
- **Otomatik algılama** — Hiç seçim yapmadıysanız arayüz `navigator.language` değerine bakar; sistemi Türkçe olan cihazlarda doğrudan Türkçe açılır. Aynı şekilde, soru dili için henüz bir seçim yapılmadıysa varsayılan çıktı dili de arayüz dilini izler; **Dil** listesinden değiştirdiğinizde bu varsayılan sizin seçiminiz olur.
- **Soru dili ayrı bir ayardır** — Arayüz dili yalnızca menüleri, düğmeleri ve etiketleri değiştirir. Üretilecek soruların dili, **Oluştur** ekranındaki **Dil** açılır listesinden seçilir (`params.language`); listede **Türkçe**'yi seçtiğinizde istemciye `tr-TR` kodu gönderilir. Arayüzü Türkçe tutup İngilizce soru üretmek ya da tersi tamamen mümkündür.
- **Dışa aktarılan dosyaların dili** — XLSX/CSV/Word çıktılarındaki başlıklar ve tür etiketleri arayüz dilini izler. Arayüz dilini değiştirmek, hâlihazırda üretilmiş soruların metnini değiştirmez.
- **Türkçeye özel notlar** — Türkçe soru üretimi seçildiğinde yapay zekâya Türkçe kalite kuralları eklenir: okullarda kullanılan doğal ve akıcı Türkçe, açık olumsuzlama ("Aşağıdakilerden hangisi **yanlıştır**?"), seçeneklerin soru köküyle kişi/sayı/hâl eki uyumu ve birbirine denk, makul çeldiriciler. Türkçe büyük/küçük harf kuralları (İ/ı, I/i) doğru uygulanır; soru metinlerinde `İ` ve `ı` karakterleri korunur.
- **Yazım ve terimler** — Arayüzde Tek Doğru Seçenekli / Çoktan Seçmeli / Doğru/Yanlış / Boşluk Doldurma / Açık Uçlu terimleri kullanılır. Materyalinizdeki terimler farklıysa üretimde "Konu" filtresi ve isteğe bağlı özel istem alanıyla yönlendirebilirsiniz.

<p align="center">
  <img src="screenshots/tr/02-generate.png" width="49%" alt="Türkçe arayüz: soru oluşturma ekranı, soru türleri ve dil seçimi">
  <img src="screenshots/tr/16-question-card.png" width="49%" alt="Türkçe arayüz: alıştırma ekranında Türkçe soru ve seçenekler">
</p>
<p align="center">
  <em>Türkçe arayüz: soru oluşturma parametreleri (solda) ve alıştırma ekranı (sağda).</em>
</p>

## Kurulum

Tüm platformlar için hazır paketler [GitHub Releases](https://github.com/heshengtao/exameow/releases) sayfasında bulunur.

### Platform desteği

| Platform | Durum | İndirme |
|----------|-------|---------|
| Windows | ✅ Destekleniyor | `.msi` kurulum dosyası / taşınabilir `.zip` |
| macOS (Apple Silicon / Intel) | ✅ Destekleniyor | `.dmg` (karantinayı kaldırmak için sürüm notlarına bakın) |
| Linux (x86_64 / ARM64) | ✅ Destekleniyor | `.AppImage` / `.deb` |
| Android (ARM64) | ✅ Destekleniyor | `.apk` |
| iOS | ⚠️ Kendiniz derlemelisiniz | Aşağıdaki nota bakın |
| Web / Docker (kendi barındırma) | ✅ Destekleniyor | Docker imajı |

> **iOS hakkında:** Apple geliştirici sertifikası yılda 99 $ olduğu için şimdilik hazır iOS paketi sunulmuyor — Xcode ile kendiniz derlemeniz gerekir (`pnpm tauri ios build`). Gelecekteki bağışlar sertifika ücretini karşılarsa, resmî olarak imzalanmış bir iOS sürümü GitHub Releases'te yayınlanacaktır.

### Sistem gereksinimleri

- **Masaüstü** — Windows 10/11, macOS 11+ (Apple Silicon veya Intel), modern bir Linux dağıtımı (glibc tabanlı; AppImage veya `.deb`). Yaklaşık 150 MB disk alanı.
- **Mobil** — Android 7.0+ (API 24, ARM64). iOS için kendi derlemeniz gerekir.
- **Web / Docker** — Docker Engine ve Docker Compose; tarayıcı tarafında güncel Chrome, Edge, Firefox veya Safari.
- **Yapay zekâ** — OpenAI uyumlu bir uç nokta ve API anahtarı. Model çağrıları için internet gerekir; bunun dışında uygulama çevrimdışı çalışır.

### Yapay zekâ sağlayıcısını yapılandırma

Masaüstü ve mobil uygulamalarda anahtar uygulamanın içinden girilir: `Mine → Config` (`#/mine/config`) sayfasında **Endpoint**, **API key** ve **Model** alanlarını doldurup kaydedin, ardından **Models** düğmesiyle listeyi doğrulayın. Anahtar cihazda AES-256-GCM ile şifrelenerek saklanır ve arayüze asla geri döndürülmez.

- **OpenAI uyumlu bulut sağlayıcıları** — `https://api.openai.com/v1`, `https://api.deepseek.com/v1`, Qwen, GLM vb. Uç nokta genellikle `/v1` ile biter.
- **Yerel yapay zekâ (Ollama)** — Ollama'yı başlatın (`ollama serve`), bir model indirin (`ollama pull llama3.1`) ve uç noktayı `http://localhost:11434/v1` olarak girin; API anahtarı alanına rastgele bir değer yazmanız yeterlidir (Ollama anahtar istemez).
- **Yerel yapay zekâ (LM Studio)** — Sunucuyu başlatıp OpenAI uyumlu uç noktayı `http://localhost:1234/v1` olarak girin; model adı LM Studio'da yüklü modelin kimliğidir.
- **Kendi barındırdığınız modeller** — vLLM, llama.cpp server, LiteLLM gibi OpenAI uyumlu her sunucu aynı şekilde çalışır.
- **OpenCode (Zen / Go)** — `Mine → Config` sayfasındaki **API Sağlayıcısı** bölümünden **OpenCode**'u seçin. **OpenCode Zen** kullandıkça öde, **OpenCode Go** ise aboneliktir; API adresi seçime göre otomatik ayarlanır ve düzenlenemez, böylece anahtar yanlışlıkla başka bir sunucuya gönderilmez. Anahtarı [OpenCode Console](https://opencode.ai/console) üzerinden oluşturun (`oc_sk_...`). **Bağlantıyı Test Et** yalnızca model listesini sorgular; çalışma materyalinizi göndermez. Exameow tüm OpenCode metin modellerini OpenAI Chat Completions üzerinden çağırır, OpenCode bunu modelin yerel protokolüne çevirir. Ücretsiz OpenCode modelleri yalnızca OpenCode istemcisinde çalıştığı için listede gösterilmez. Cloudflare sürümünde istekler tarayıcıdan doğrudan gittiği için OpenCode sohbeti CORS nedeniyle çalışmaz; masaüstü, mobil ve Docker sürümlerinde çalışır.

Yerel modellerde uzun belgelerde bağlam penceresi daralabilir; soru sayısını düşürmek veya belgeyi bölmek daha iyi sonuç verir.

### Docker (kendi barındırma)

```bash
git clone https://github.com/heshengtao/exameow.git
cd exameow

# Frontend'i derle
cd frontend && pnpm install && pnpm build && cd ..

# Yapay zekâ sağlayıcısını yapılandır
export AI_ENDPOINT=https://api.openai.com/v1
export AI_API_KEY=sk-your-key-here
export AI_MODEL=gpt-4o

# Derle ve çalıştır
docker compose up -d --build
```

`http://localhost:3000` adresini açın.

> **🔐 Yönetici jetonu (çevrimiçi sınav yönetimi için gerekli):** `http://localhost:3000/#/admin` sayfası `ADMIN_TOKEN` ile korunur. Ayarlamazsanız varsayılan değer **`pass`** olur ve hiçbir işlem yapamadan **ilk girişte değiştirmeye zorlanırsınız**. Bunu atlamak için başlangıçta ayarlayın:
>
> ```bash
> ADMIN_TOKEN=your-strong-token docker compose up -d --build
> ```
>
> Değiştirilen jeton `exameow-data` biriminde (`/app/data/admin_token.txt`) konteyner yeniden başlatılsa da korunur. Sınav verileri (SQLite) aynı birimde saklanır.

### Docker (hazır imaj)

```bash
docker pull ailm32442/exameow:latest
docker run -d -p 3000:3000 \
  -e AI_ENDPOINT=https://api.openai.com/v1 \
  -e AI_API_KEY=sk-your-key-here \
  -e AI_MODEL=gpt-4o \
  -e ADMIN_TOKEN=your-strong-token \
  -v exameow-data:/app/data \
  ailm32442/exameow:latest
```

`ADMIN_TOKEN` ayarlanmazsa `pass` olur ve `/#/admin` sayfasına ilk ziyarette değiştirilmesi gerekir.

## Ortam değişkenleri

| Değişken | Varsayılan | Açıklama |
|----------|------------|----------|
| `AI_ENDPOINT` | `https://api.openai.com/v1` | OpenAI uyumlu API uç noktası |
| `AI_API_KEY` | — | Yapay zekâ API anahtarınız |
| `AI_MODEL` | `gpt-4o` | Kullanılacak varsayılan model |
| `PORT` | `3000` | Sunucunun dinleyeceği port |
| `STATIC_DIR` | `/app/static` | Statik dosya dizini |
| `ADMIN_TOKEN` | `pass` | Yönetici sayfası jetonu; `pass` ise `/#/admin` ilk girişte değişiklik zorunlu |
| `EXAM_DB_PATH` | `/app/data/exameow.db` | Çevrimiçi sınav aktarımı için SQLite yolu |
| `ADMIN_TOKEN_FILE` | `/app/data/admin_token.txt` | Değiştirilen yönetici jetonunun saklandığı yer |
| `MCP_ENABLED` | `true` | `/mcp` uç noktasını açar |
| `MCP_TOKEN` | — | MCP istemcileri için taşıyıcı jeton |
| `MCP_TOKEN_FILE` | `/app/data/mcp_token.txt` | Üretilen MCP jetonunun saklandığı yer |
| `RUST_LOG` | `info` | Günlük düzeyi |

## API uç noktaları

| Yöntem | Yol | Açıklama |
|--------|-----|----------|
| `GET` | `/api/models` | Kullanılabilir yapay zekâ modellerini listeler |
| `POST` | `/api/generate` | Dosya yükler + sınav sorusu üretir |
| `GET` | `/api/export` | Soruları CSV olarak dışa aktarır |
| `POST` | `/api/export/xlsx` | Soruları XLSX olarak dışa aktarır |
| `POST` | `/api/config/save` | Yapay zekâ yapılandırmasını kaydeder |
| `GET` | `/api/config/load` | Kayıtlı yapay zekâ yapılandırmasını yükler |
| `POST` | `/mcp` | MCP JSON-RPC uç noktası (taşıyıcı jeton) |

### Sınav sorusu üretme

```bash
curl -X POST http://localhost:3000/api/generate \
  -F "file=@study-material.pdf" \
  -F 'params={"question_types":["single_choice","multi_choice"],"count":10,"difficulty":"medium","language":"Turkish"}'
```

## Mimari

Exameow, tek bir Vue 3 arayüzünü paylaşan **üç arka uçlu bir mimariye** sahiptir. Aynı tek sayfa uygulaması çalışma anında platformu algılar ve uygun arka uca yönlendirir:

- **Tauri (masaüstü/mobil)**: `src-tauri/` içindeki Rust komutları doğrudan Rust çekirdek kütüphanesini çağırır
- **Cloudflare Workers**: `workers/` içindeki TypeScript, çevrimiçi sınav aktarımı için Cloudflare AI + D1 kullanır
- **Axum (kendi barındırma/Docker)**: `packages/server/` içindeki Rust HTTP sunucusu, sınav aktarımı için SQLite kullanır

Çekirdek mantık (dosya çözümleme, yapay zekâ istemcisi, soru üretimi, dışa aktarma) paylaşılan `packages/core/` Rust paketinde yaşar ve Workers yolu için TypeScript'te yinelenir.

## SSS

### PDF'ten nasıl sınav sorusu üretirim?

PDF'inizi [demo sitesinde](https://exam.superagentparty.com/) veya masaüstü uygulamasında sürükle-bırak ile yükleyin. Soru türlerini (tek doğru seçmeli, çoktan seçmeli, doğru/yanlış, boşluk doldurma, kısa yanıt) seçin, soru sayısını ve zorluğu ayarlayın, ardından **Generate** düğmesine basın. Yapay zekâ belgenizi okur ve saniyeler içinde sorular üretir. Sonuçları XLSX veya CSV olarak dışa aktarabilirsiniz.

### Exameow gerçekten ücretsiz mi?

Evet. Exameow Apache 2.0 lisansıyla açık kaynak ve %100 ücretsizdir. Ücretli plan, kurumsal katman ya da özellik kilidi yoktur. Demo sitesi ücretsiz yapay zekâ üretimi sunar (Cloudflare'in ücretsiz kotasıyla sınırlıdır). Masaüstü/mobil uygulamalar kendi yapay zekâ API anahtarınızı gerektirir; ödemeyi doğrudan sağlayıcınıza yaparsınız — Exameow sizden hiçbir ücret almaz.

### Exameow'u çevrimdışı kullanabilir miyim?

Evet. Masaüstü ve mobil uygulamalar tamamen çevrimdışı çalışır. Soru bankaları, alıştırma kayıtları ve yanlış soru geçmişi yerel olarak saklanır. İnternet yalnızca soru üretmek için yapay zekâ API'sini çağırırken gerekir.

### Hangi yapay zekâ modellerini destekliyor?

OpenAI uyumlu her API çalışır: OpenAI (GPT-4o, GPT-4, GPT-3.5), DeepSeek, Qwen, GLM ve Ollama veya benzeri araçlarla kendi barındırdığınız modeller. Demo sitesinde yerleşik ücretsiz Cloudflare AI'ını da kullanabilirsiniz.

### Çevrimiçi sınav özelliği nasıl çalışır?

Öğretmenler yerel soru bankalarından 6 haneli kodla sınav yayınlar. Öğrenciler bu kodu veya paylaşılan bağlantıyı kullanarak herhangi bir tarayıcıdan katılır. Sınav sürelidir ve otomatik gönderim yapar. Nesnel sorular anında puanlanır. Sınav verileri 7 gün sonra otomatik silinir. Kendi barındıranlar aynı aktarımı Docker üzerinden alır.

### Verilerim gizli mi?

Evet. Varsayılan olarak tüm veriler (soru bankaları, alıştırma kayıtları, API anahtarları) cihazınızda kalır. API anahtarları AES-256-GCM ile şifrelenir. Tek istisna çevrimiçi sınav verileridir; bunlar geçici olarak Cloudflare D1'de (7 gün sonra otomatik silme) veya kendi barındırdığınız SQLite'ta tutulur.

### Bilinen sınırlamalar

- **iOS** için hazır paket yoktur; kendiniz derlemeniz gerekir.
- **Görselli sorular çevrimiçi sınavlarda** desteklenmez. Görselleri korumak için XLSX dışa aktarımını kullanın.
- **Tarayıcı içi OCR** ilk kullanımda dil modelini indirir; çok eski veya düşük bellekli cihazlarda fotoğraf araması yavaş olabilir. Ekran kaydı ile arama Windows/macOS/Linux/Android'de çalışır, iOS'ta sistem kısıtlaması nedeniyle yoktur.
- **MCP durum araçları** açık bir uygulama penceresi veya tarayıcı sekmesi gerektirir; pencere arka plandayken `app_not_connected` / `app_suspended` dönebilir.
- **Demo sitesi** günlük kota nedeniyle sınırlıdır ve veri kalıcılığı garanti edilmez.
- **Yapay zekâ çıktısı** her zaman %100 doğru değildir; kullanmadan önce gözden geçirin.

### Sorun giderme

- **Model hatası / 401** — `Mine → Config` sayfasında uç noktanın `/v1` ile bittiğini ve anahtarın geçerli olduğunu kontrol edin; ardından **Models** ile model listesini doğrulayın.
- **OpenCode 403 / model erişimi** — OpenCode seçiliyken **Bağlantıyı Test Et** ile anahtarı doğrulayın. Ücretsiz OpenCode modelleri Exameow gibi üçüncü taraf istemcilerde çalışmaz; listede gizlenir. Go aboneliği yoksa Go modelleri 403 döner, Zen (kullandıkça öde) modeli seçin. Model kimliği değişmişse **Modelleri Yenile** ile listeyi güncelleyin.
- **OpenCode Cloudflare'de çalışmıyor** — Cloudflare sürümü sohbet isteklerini doğrudan tarayıcıdan gönderir ve opencode.ai CORS başlığı döndürmez. Masaüstü, mobil veya Docker sürümünü kullanın.
- **macOS'ta ekran kaydı çalışmıyor** — Sistem Ayarları → Gizlilik ve Güvenlik → Ekran Kaydı bölümünde Exameow'a izin verin; uygulama sizi bu ekrana yönlendirir.
- **`exameow` uygulamayı bulamıyor** (CLI çıktısı: `未找到正在运行的 Exameow`) — Masaüstü uygulamayı açın ve `Mine → MCP` sayfasındaki anahtarın açık olduğundan emin olun; ardından `exameow status` ile tekrar deneyin.
- **Mobilde yeni bir özellik "command not found" hatası veriyor** — eski APK kabuğu yeni arayüzü çalıştıramıyor olabilir. GitHub Releases'ten güncel APK'yı kurun; sıcak güncelleme (OTA) yalnızca uyumlu kabuklarda çalışır.
- **Türkçe karakterler bozuk görünüyor** — içe aktardığınız CSV dosyasının UTF-8 olarak kaydedildiğinden emin olun; Windows'ta eski "ANSI" kodlaması `ı`, `ş`, `ğ` harflerini bozar.

## Geliştirme

```bash
# Rust sunucusu
cargo run -p exameow-server

# Arayüz geliştirme sunucusu
cd frontend && pnpm dev

# Tauri masaüstü uygulaması
pnpm tauri dev
```

### Proje yapısı

```
exameow/
├── frontend/          # Vue 3 SPA
├── packages/
│   ├── core/          # Paylaşılan Rust kütüphanesi (AI, ayrıştırıcı, dışa aktarma, yapılandırma)
│   ├── server/        # Axum HTTP sunucusu
│   └── shared/        # Paylaşılan TypeScript tipleri
├── src-tauri/         # Tauri masaüstü + mobil uygulaması
├── workers/           # Cloudflare Workers (Hono)
├── scripts/           # Derleme ve dağıtım betikleri
├── Dockerfile
└── docker-compose.yml
```

### Derleme ve doğrulama komutları

Rust paketlerinde `cargo test`, arayüzde ve Cloudflare Worker'da Node'un yerleşik test koşucusu (`node --test`) kullanılır. Türkçe yerelleştirmenin bütünlüğü ayrıca `scripts/check-i18n.mjs` ile denetlenir.

```bash
# Arayüz tür denetimi
cd frontend && pnpm run type-check

# Arayüz üretim derlemesi
cd frontend && pnpm build

# Cloudflare Worker tür denetimi
cd workers && pnpm typecheck

# Arayüz + Worker testleri ve çeviri anahtarı denetimi (kök dizinden)
pnpm test

# Yalnızca çeviri anahtarları / yer tutucular / dil listesi denetimi
node scripts/check-i18n.mjs
node scripts/check-i18n.mjs --locale=tr

# Rust derlemesi ve testleri
cargo build
cargo test

# Masaüstü kurulum paketi (yan uygulama + beceri dosyaları dahil)
pnpm tauri build --config src-tauri/tauri.desktop.conf.json
```

## Yasal uyarı

- Bu proje bir **açık kaynak öğrenme aracıdır**; yalnızca kişisel çalışma, öğretim ve kurum içi eğitim için tasarlanmıştır.
- **Yapay zekâ ile üretilen içeriğin doğruluğu garanti edilmez.** Sorular ve açıklamalar hata içerebilir — kullanmadan önce gözden geçirin. Yazarlar, üretilen içeriğin kullanımından doğan sonuçlar için sorumluluk kabul etmez.
- **Kullanıcı tarafından oluşturulan içerik (UGC) yalnızca yayınlayanın sorumluluğundadır.** Çevrimiçi sınav özelliğini yasa dışı, hak ihlali içeren veya hassas materyal saklamak ya da dağıtmak için kullanmayın. İşletmeci ihlal içeren içeriği önceden bildirimde bulunmaksızın kaldırabilir. Bildirim kanalları: ① her sınav sayfasındaki yerleşik **Report** düğmesi — aynı sınavı 3 veya daha fazla farklı IP bildirirse bağlantısı **otomatik olarak kilitlenir ve erişilemez hâle gelir**, yönetici incelemesi beklenir; ② GitHub Issues. Doğrulanan ihlaller kaldırılır; hatalı askıya alınan sınavlar yönetici tarafından geri açılabilir.
- Demo sitesi (exam.superagentparty.com) **kullanılabilirlik veya veri kalıcılığı garantisi olmayan** ücretsiz bir kamu hizmetidir (sınav verileri en fazla 7 gün saklanır). Önemli verilerinizi yedekleyin.
- Bu projeyi kullanarak ilgili tüm riskleri kabul etmiş ve bulunduğunuz yargı bölgesinin yasalarına uymayı taahhüt etmiş olursunuz.

## Destek

### Lütfen bize yıldız verin!
⭐ Desteğiniz ilerlememizin itici gücüdür!

### Bağışlarınız memnuniyetle karşılanır!
<div align="center" style="display: flex; gap: 20px; justify-content: center; flex-wrap: wrap;">

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/agentparty)
[![爱发电](https://img.shields.io/badge/爱发电-支持我们-946ce6?style=for-the-badge&logo=affine&logoColor=white)](https://afdian.com/a/agentparty)

</div>

### Bizi takip edin
<div align="center">
  <a href="https://space.bilibili.com/26978344">
    <img src="screenshots/B.png" width="100" height="100" style="border-radius: 80%; overflow: hidden;" alt="bilibili"/>
  </a>
  <a href="https://www.youtube.com/@agentParty">
    <img src="screenshots/YT.png" width="100" height="100" style="border-radius: 80%; overflow: hidden;" alt="youtube"/>
  </a>
</div>

### Topluluğa katılın
Projeyle ilgili sorularınız veya sorunlarınız varsa topluluğumuza katılabilirsiniz.

1. QQ Grubu: `931057213` (Dolu) / `902882342` (Grup 2)

2. Discord: [Discord bağlantısı](https://discord.gg/f2dsAKKr2V)

## Katkıda bulunanlar

<a href="https://github.com/heshengtao/exameow/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=heshengtao/exameow" alt="heshengtao/exameow projesine katkıda bulunanlar" />
</a>

## Lisans

Apache-2.0

## Üçüncü taraf lisansları

Bu proje üçüncü taraf açık kaynak yazılımlar kullanır. Bağımlılıkların tam listesi, lisansları ve lisans URL'leri [THIRD_PARTY_LICENSES.csv](THIRD_PARTY_LICENSES.csv) dosyasında bulunabilir.
