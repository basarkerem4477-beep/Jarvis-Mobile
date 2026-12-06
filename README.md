# JARVIS Mobile

Telefonda **çevrimdışı** çalışan kişisel yapay zekâ asistanı.
Yapay zekâ, ses tanıma ve seslendirme telefonun kendi işlemcisinde çalışır. Uzak bir yapay zekâ servisine bağlanmaz.

> **Durum:** Kod yazıldı ama henüz derlenip telefonda denenmedi. Ayrıntı için [PROGRESS.md](PROGRESS.md) dosyasına bak.

## Neler var?
- Türkçe yazılı ve sesli sohbet (cevaplar yazı gibi akarak gelir, istediğin an durdurabilirsin)
- Telefona göre otomatik model önerisi (Qwen 3.5: 0.8B, 2B, 4B)
- Model indirme ekranı (ilerleme, duraklat/devam, doğrulama, silme)
- Çevrimdışı Türkçe ses tanıma (Whisper) ve seslendirme (Piper; olmazsa telefon sesi)
- Kalıcı hafıza: sohbetler, notlar, görevler, hatırlatıcılar, tercihler (hepsi telefonda, görüntüle/düzenle/sil)
- Telefon işlemleri: not, görev, hatırlatıcı, zamanlayıcı, alarm (Android), bildirim, takvim, ayarları/haritayı açma, pil ve depolama bilgisi
- Fütüristik arayüz, dikey ve yatay ekran

## Güvenlik kuralı
Yapay zekâ telefonda **kendi kafasına göre komut çalıştıramaz.** Sadece hazır listedeki işlemleri isteyebilir.
Her istek kontrol edilir. Alarm, takvim ve uygulama açma gibi işlemlerden önce sana sorulur.

---

## Senin yapacakların (sırayla)

### 1. Kodu GitHub'a koy
Bu kodu yazan yapay zekâ GitHub hesabına yazamadı (izin yoktu). İki yoldan birini seç:

- **Kolay yol (önerilir):** <https://github.com/apps/claude/installations/select_target> adresine git, hesabını seç, `Jarvis-Mobile` depoyu seç, yükle. Sonra sohbette "izin verdim" yaz; kodu ben yüklerim.
- **Elle yol:** Verilen `jarvis-mobile.zip` dosyasını bilgisayarında klasöre çıkar. GitHub'da `Jarvis-Mobile` deposunu aç → **Add file → Upload files** → klasörün **içindeki her şeyi** sürükle (`.github` klasörü dahil; gizli klasör görünmüyorsa gizli dosyaları göster) → **Commit changes**.

### 2. APK'yı derlet (bilgisayarın güçlü olmasına gerek yok)
1. GitHub'da depoyu aç → **Actions** sekmesi.
2. Soldan **"Android APK (GitHub, hesap gerektirmez)"** seç.
3. **Run workflow** → yeşil **Run workflow**.
4. 30–60 dakika bekle. Yeşil tik çıkınca işlemin sayfasını aç, en alttaki **jarvis-mobile-apk** dosyasını indir (zip gelir, içinden `.apk` çıkar).
5. Kırmızı çarpı çıkarsa o işlemin sayfasındaki hata yazısının fotoğrafını/metnini gönder, düzeltirim.

> Expo hesabıyla derlemek istersen: **"EAS Build"** iş akışı var. Önce expo.dev'de hesap aç, **Access token** oluştur, GitHub → Settings → Secrets → `EXPO_TOKEN` olarak kaydet. **Token'ı kimseye ve sohbete yazma.**

### 3. Telefona kur
1. APK'yı telefona gönder (Drive, kablo, Telegram…).
2. Dosyaya dokun. "Bilinmeyen kaynaklardan kurulum" izni isterse ver.
3. Aç. İzinleri sorarsa (mikrofon, bildirim) **İzin ver** de.

### 4. İlk kullanım
1. Alttan **Model** ekranına git.
2. **ÖNERİLEN** yazan sohbet modelini **İNDİR**'e bas (Wi‑Fi kullan, dosya büyük: 0,5–2,7 GB).
3. **Whisper** modelini indir (ses tanıma için; ÖNERİLEN olan).
4. İstersen **Piper** ses modelini indir (daha doğal Türkçe ses).
5. **Panel** ekranına dön → **MODELİ YÜKLE** → durum "ÇEVRİMDIŞI KULLANIMA HAZIR" olunca internet kapatılabilir.
6. **KONUŞ**'a bas, konuş, tekrar bas. Ya da **Sohbet**'ten yaz.

Denenecek cümleler: `not al: yarın süt al` · `10 dakika sonra su içmeyi hatırlat` · `pil durumu` · `görevlerimi göster`

---

## Test listesi (telefonda, hepsi işaretlenince PROGRESS.md'ye yaz)
- [ ] Uygulama açılıyor, 7 ekran arasında geçiliyor
- [ ] Model ekranında telefonun RAM ve boş alanı doğru görünüyor
- [ ] Model indiriliyor, ilerleme çubuğu ilerliyor, duraklat/devam çalışıyor
- [ ] İndirme sonrası "Kurulu" yazıyor (SHA-256 ✓ veya boyut ✓)
- [ ] Model yükleniyor, Türkçe sohbet akarak cevap veriyor, DURDUR çalışıyor
- [ ] Yeni sohbet, geçmişten sohbet açma çalışıyor
- [ ] Mikrofon izni soruluyor, konuşma ekranda yazıya dönüyor
- [ ] Sesli cevap duyuluyor, DURDUR susturuyor, konuşurken mikrofon çakışmıyor
- [ ] `not al: …` → Notlar'da görünüyor
- [ ] `1 dakika sonra deneme hatırlat` → bildirim geliyor
- [ ] Hafıza: kayıt ekle, düzenle, sil, "tüm verileri sil"
- [ ] **Uçak modu açıkken** sohbet, notlar, hafıza, ses tanıma çalışıyor
- [ ] Yatay ekranda düzen bozulmuyor
- [ ] Çok uzun sohbette uygulama çökmüyor, bellek yetmezse Türkçe uyarı çıkıyor

## Sık sorunlar
| Belirti | Ne yapmalı |
|---|---|
| "Telefonun belleği yetmedi" | Model ekranından daha küçük model seç (0.8B). |
| Cevaplar çok yavaş | Daha küçük model seç; Ayarlar'dan "en uzun yanıtı" 128 yap. |
| Ses robot gibi / Piper çalışmıyor | Ayarlar → Ses motoru → "Telefon sesi". Telefonda Türkçe ses paketi kurulu olmalı. |
| Mikrofon çalışmıyor | Telefon Ayarları → Uygulamalar → JARVIS → İzinler → Mikrofon. |
| Hatırlatıcı gelmiyor | Bildirim izni ve pil tasarrufu ayarlarını kontrol et (Xiaomi/Redmi'de "Otomatik başlat" ve "Pil tasarrufu: kısıtlama yok" gerekebilir). |

---

## Model ve kaynaklar
| Amaç | Model | Kaynak | Lisans |
|---|---|---|---|
| Sohbet | Qwen3.5 0.8B / 2B / 4B, Q4_K_M | Hugging Face `unsloth/Qwen3.5-*-GGUF` | Apache-2.0 |
| Ses tanıma | Whisper small / base (çok dilli, Q5_1) | Hugging Face `ggerganov/whisper.cpp` | MIT |
| Seslendirme | Piper `tr_TR-fettah-medium` (Sherpa-ONNX paketi) | Hugging Face `csukuangfj/vits-piper-tr_TR-fettah-medium` | **Doğrulanmadı** |

**Ses lisansı:** Piper ses modelinin kullanım ve dağıtım şartlarını, uygulamayı başkalarına dağıtmadan önce modelin Hugging Face sayfasından kontrol et. Kendi kullanımın için sorun beklenmez ama bu doğrulanmadı.
Kimsenin veya film karakterinin sesi klonlanmaz.

## Kullanılan teknolojiler ve sürümler
React Native 0.88 · Expo SDK 58 · TypeScript · `llama.rn ^0.10` · `whisper.rn ^0.6` · `react-native-sherpa-onnx ^0.3` · `expo-sqlite`.
Sürümler web kaynaklarından seçildi. Derleme sırasında `npx expo install --fix` Expo ile uyumsuz olanları düzeltir.
`package-lock.json` ilk başarılı kurulumdan sonra eklenecek (şu an yok).

**Uyumsuzluk notu:** Sherpa-ONNX (Piper) API'si doğrulanamadığı için seslendirmede otomatik yedek var: Piper çalışmazsa telefonun kendi Türkçe sesi kullanılır (expo-speech).

## Geliştiriciler için
```bash
npm install
npx expo install --fix
npm run typecheck
npx expo prebuild --clean
npx expo run:android      # Expo Go ile ÇALIŞMAZ; yerel modüller için özel derleme şart
```
Klasörler: `src/services` (yapay zekâ, ses, araçlar, indirme) · `src/db` (SQLite) · `src/screens` · `src/ui` · `src/state`.
