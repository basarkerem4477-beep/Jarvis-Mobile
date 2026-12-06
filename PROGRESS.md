# PROGRESS — JARVIS Mobile

Son güncelleme: 2026-12-05 · Durum: **kod yazıldı, hiç derlenmedi, hiç telefonda çalıştırılmadı.**

## Dürüst özet
Bu oturumda ağ (npm) kapalıydı. Bu yüzden `npm install`, TypeScript kontrolü, Android derlemesi ve telefon testi **yapılamadı**.
Aşağıdaki "yapıldı" ifadeleri "kod yazıldı" anlamına gelir, "çalıştığı doğrulandı" anlamına gelmez.

## Tamamlanan (kod yazıldı)
- [x] Proje iskeleti: Expo + React Native + TypeScript, `app.json`, `eas.json`, `tsconfig`, Babel
- [x] SQLite hafıza: sohbetler, mesajlar, tercih/bilgi, notlar, görevler, hatırlatıcılar, ayarlar
- [x] Donanım analizi: RAM, mimari, depolama, OS, hızlandırma
- [x] Model kataloğu + cihaza uygun öneri (RAM, dosya boyutu, bağlam, boş alan, yükleme geçmişi)
- [x] İndirme yöneticisi: Hugging Face API ile bağlantı doğrulama, ilerleme, duraklat/devam, boyut + SHA-256 kontrolü, silme
- [x] Yerel LLM (llama.rn): akış, durdurma, bağlam seçimi, `<think>` ayıklama, GPU→CPU yedekleme, arka planda bellek bırakma
- [x] Ses tanıma (whisper.rn, çok dilli, `language: tr`): mikrofon butonu, izin, 16 kHz kayıt
- [x] Seslendirme: Piper + Sherpa-ONNX bağdaştırıcısı, **telefon sesi (expo-speech) otomatik yedek**
- [x] Güvenli araç katmanı: not, görev, hatırlatıcı, zamanlayıcı, alarm (Android), bildirim, takvim, uygulama açma, depolama/pil bilgisi
- [x] Arayüz: 7 ekran, JARVIS teması, animasyonlu çekirdek, ses dalgaları, dikey/yatay
- [x] GitHub Actions: hesapsız APK derlemesi + EAS derlemesi
- [x] README.md (Türkçe)

## Yapılmadı / doğrulanmadı
- [ ] `npm install` ve `package-lock.json` (sürümleri gerçekten sabitlemek için ilk başarılı kurulumda üretilmeli)
- [ ] `npx tsc --noEmit` (tip kontrolü)
- [ ] Android derlemesi (GitHub Actions ile ilk deneme bekliyor)
- [ ] Telefonda model indirme/yükleme, sohbet, ses tanıma, seslendirme, bildirim, uçak modu testleri
- [ ] iOS derlemesi (Apple Developer hesabı ve cihaz kaydı gerekir)

## Bilinen riskler (ilk derlemede/telefonda bakılacak)
1. **Sürümler**: `expo ~58`, `react-native 0.88.1`, `react 19.2.0` web kaynaklarına göre seçildi ama doğrulanamadı. `expo install --fix` adımı bunları SDK'ya hizalar.
   `llama.rn ^0.10.0` ve `whisper.rn ^0.6.0` var olan sürümler. `@fugood/react-native-audio-pcm-stream`, `@dr.pogodin/react-native-fs`, `react-native-safe-area-context` için sürüm **`latest`** bırakıldı (doğrulanamadı) — ilk kurulumdan sonra sabitlenmeli.
2. **react-native-sherpa-onnx API'si** doğrulanamadı. `src/services/tts.ts` içindeki çağrılar tahmindir. Başarısız olursa telefon sesine düşer ve Ayarlar'da uyarı çıkar.
3. **expo-file-system/legacy** indirme API'si seçildi (ilerleme + devam ettirme için). SDK 58'de yolu değiştiyse yalnızca `src/services/fs.ts` düzeltilir.
4. **llama.rn Expo eklentisi** seçenekleri doğrulanamadı; eklenti varsayılan ayarlarla kullanılıyor. OpenCL/Hexagon ve iOS "extended virtual addressing" kapalı.
5. **Qwen3.5 0.8B ve 4B dosya adları** (`Qwen3.5-0.8B-Q4_K_M.gguf`, `Qwen3.5-4B-Q4_K_M.gguf`) 2B'deki desene bakılarak yazıldı. İndirme sırasında Hugging Face API ile kontrol edilir; yoksa Türkçe hata verir.
6. **Piper "fettah" ses modelinin lisansı** doğrulanamadı. Dağıtmadan önce kontrol edilmeli.
7. `enable_thinking` / `jinja` parametreleri llama.rn sürümünde farklıysa düşünme çıktısı `<think>` ayıklayıcıyla yine de gizlenir.
8. Kullanılabilir RAM gerçek ölçülmüyor, toplam RAM'den tahmin ediliyor (Android/iOS API vermiyor). Gerçek ölçüt: modelin cihazda yüklenip yüklenmediği (kaydedilir).

## Sıradaki adımlar
1. Kodu GitHub'a yükle (README → "1. Kodu GitHub'a koy").
2. Actions → "Android APK" çalıştır; hata çıkarsa log'u paylaş.
3. Telefonda test et (README → "Test listesi"), sonuçları buraya işle.
4. `package-lock.json` üret, sürümleri sabitle.
5. Sherpa/Piper API'sini doğrula; gerekirse bağdaştırıcıyı düzelt.
6. iOS derlemesi.
