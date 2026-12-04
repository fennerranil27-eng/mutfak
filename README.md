# Haftalık Mutfak

Bütçeye göre 7 günlük menü, tarifler ve tek seferde alınacak market listesi.

**Aç:** https://fennerranil27-eng.github.io/mutfak/

iPhone: Safari'de aç → Paylaş → **Ana Ekrana Ekle**.

- Yakın marketler ve güncel fiyatlar [Market Fiyatı](https://marketfiyati.org.tr)'ndan (TÜBİTAK) çekilir. Resmî bir API değildir; erişilemezse tahmini fiyat kullanılır.
- Veriler sadece telefonda saklanır.

## Test

```
npm install
npx playwright install chromium
npm test
```

Testler her gönderimde GitHub Actions'ta da çalışır.
