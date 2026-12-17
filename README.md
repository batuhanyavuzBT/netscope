# NetScope

React Native (Expo) ile yazılmış mobil ağ analiz ve güvenlik denetim uygulaması. Bağlı olunan yerel ağdaki cihazları bulur, açık servisleri tarayıp risk değerlendirmesi yapar ve şüpheli alan adlarını DNS/WHOIS üzerinden inceler.

## Özellikler

| Ekran | Ne yapar |
| --- | --- |
| **Özet** | Son ağ keşfi ile cihaz başına en güncel port taramalarını birleştirir: cihaz, riskli cihaz ve yeni cihaz sayıları, 0–100 güvenlik puanı ve harf notu. |
| **Keşif** | Alt ağdaki (CIDR) etkin cihazları TCP yoklamasıyla bulur, açık servislerden cihaz türünü tahmin eder. Cihazlara ad verilebilir, güvenilir olarak işaretlenebilir; önceki taramalarda olmayan cihazlar **YENİ** olarak vurgulanır. |
| **Portlar** | Seçilen cihazda port profili (Yaygın, Web, Uzak erişim, Veritabanı, IoT) ya da özel liste tarar; açık portlar için güvenlik bulguları ve 0–100 risk puanı üretir. Açık servisin kendini nasıl tanıttığını (sunucu adı, sürüm, sayfa başlığı) okur. |
| **Sorgu** | Alan adı için DNS kayıtları (A, AAAA, CNAME, MX, NS, TXT) ve kayıt bilgisi; IP için ters DNS ve ağ sahibi. Yeni kayıtlı alan adı, eksik SPF/DMARC gibi oltalama göstergelerini raporlar. |
| **Geçmiş** | Tamamlanan taramaları cihazda saklar, düz metin rapor olarak paylaşır. Kayda dokununca tüm içerik ve aynı hedefin bir önceki taramasıyla farkı (yeni/kaybolan cihaz, açılan/kapanan port) görünür. |

## Çalıştırma

```bash
npm install
```

```bash
npx expo start
```

- **Expo Go / web (sınırlı mod):** QR kodu Expo Go ile okutun. Expo Go ham TCP soketi içermediği için uygulama HTTP yoklamasına düşer; yalnızca web servisi çalıştıran cihazlar ve HTTP(S) portları doğrulanabilir. Uygulama bu durumu ekranda bildirir.
- **Geliştirme derlemesi (tam mod):** Gerçek TCP taraması için yerel modül gerekir.

```bash
npx expo run:android
```

```bash
npx expo run:ios
```

Yerel Android Studio / Xcode yoksa bulutta derlenebilir: `npx eas-cli@latest build --profile development --platform android`.

## Mimari

Katmanlı yapı; her katman yalnızca altındakine bağımlıdır.

```
App.tsx
└─ navigation/   Alt sekme gezinmesi (React Navigation)
   └─ screens/   Ekranlar: yalnızca görünüm ve kullanıcı etkileşimi
      └─ hooks/  Tarama durumu, ilerleme, iptal (AbortController)
         └─ services/   İş mantığı: lanScanner, portScanner, banner, knownDevices, diff, summary, dns, rdap, lookup, report
            ├─ services/probe/   Yoklama stratejileri: tcpProbe, httpProbe
            ├─ storage/          Kalıcı geçmiş ve tanınan cihazlar (AsyncStorage)
            ├─ data/             Port/servis bilgi tabanı
            └─ utils/            Saf yardımcılar: IPv4/CIDR, eşzamanlılık havuzu
```

Öne çıkan tasarım kararları:

- **Strateji deseni (`Probe`)**: tarayıcılar soketin nasıl açıldığını bilmez. Yerel modül varsa `tcpProbe`, yoksa `httpProbe` seçilir; testlerde sahte yoklayıcı verilir.
- **TCP connect taraması**: el sıkışma tamamlanırsa *açık*, RST gelirse *kapalı*, yanıt yoksa *filtreli*. SYN taramasının aksine yetki gerektirmez.
- **Sınırlı eşzamanlılık (`runPool`)**: mobil işletim sistemlerinin soket sınırına takılmamak için işler sabit sayıda işçiyle yürütülür; tarama her an iptal edilebilir.
- **Yalnızca yerel ağ**: port tarayıcı RFC 1918 dışındaki adresleri reddeder; üçüncü taraf sistemlerin izinsiz taranması tasarım düzeyinde engellenir.
- **DoH ve RDAP**: mobilde UDP/53 ve TCP/43 kullanılamadığından DNS için DNS-over-HTTPS, WHOIS için RDAP kullanılır.
- **Tasarım dili**: sade terminal teması — siyah zemin, tek vurgu rengi, eş aralıklı yazı (IBM Plex Mono), keskin köşeler. Tüm renk ve yazı ölçüleri `theme/tokens.ts` içinden gelir.
- **Gizlilik**: tarama sonuçları yalnızca cihazda tutulur; dışarıya yalnızca Sorgu ekranındaki DNS/RDAP istekleri gider.

## Test

```bash
npm test
```

```bash
npm run typecheck
```

87 birim testi; servis tanıma, yeni cihaz tespiti, tarama karşılaştırma, ağ puanı, IP/CIDR hesapları, port listesi ayrıştırma, hedef doğrulama, sahte ağ üzerinde LAN ve port taraması, DNS/RDAP yanıt ayrıştırma, oltalama değerlendirmesi ve rapor üretimini kapsar.

## Bilinen sınırlar

- **MAC adresi / üretici bilgisi yok.** iOS ve Android 10+ uygulamaların ARP tablosunu okumasını engeller. Cihaz türü bunun yerine açık servislerden tahmin edilir; cihazlar alt ağ + IP ile tanındığından IP adresi değişen bir cihaz "yeni" görünebilir.
- **Servis tanıma sınırlı modda yalnızca web servislerinde çalışır.** SSH, FTP gibi servislerin sürümünü okumak ham TCP (tam mod) gerektirir.
- **Tam mod gerçek cihazda henüz doğrulanmadı.** `react-native-tcp-socket` Yeni Mimari için resmî olarak test edilmemiş görünüyor (`expo-doctor` uyarısı); ilk geliştirme derlemesinde kontrol edilmeli.
- Bazı üst düzey alan adları (ör. `.tr`) RDAP sunmaz; bu durumda kayıt bilgisi boş gelir.

## Sorumlu kullanım

Yalnızca size ait ya da tarama izniniz olan ağlarda kullanın.
