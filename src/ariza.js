/*
 * Corezzle CAN — arıza kodlarının (OBD-II, SAE J2012) kısa Türkçe açıklamaları. DOM'suz, testte de çalışır.
 * Listede sık görülen genel kodlar var; olmayan kodda yalnız hangi bölümle ilgili olduğu söylenir, anlam uydurulmaz.
 */
(function (kok) {
  'use strict';
  const KODLAR = {
    P0087: 'Yakıt hattı basıncı düşük', P0088: 'Yakıt hattı basıncı yüksek',
    P0100: 'Hava akış ölçer (MAF) devresi', P0101: 'Hava akış ölçer (MAF) değeri aralık dışında', P0102: 'Hava akış ölçer (MAF) sinyali düşük', P0103: 'Hava akış ölçer (MAF) sinyali yüksek',
    P0106: 'Emme manifoldu basınç sensörü değeri aralık dışında', P0107: 'Emme manifoldu basınç sensörü sinyali düşük', P0108: 'Emme manifoldu basınç sensörü sinyali yüksek',
    P0112: 'Emme havası sıcaklık sensörü sinyali düşük', P0113: 'Emme havası sıcaklık sensörü sinyali yüksek',
    P0115: 'Motor suyu sıcaklık sensörü devresi', P0117: 'Motor suyu sıcaklık sensörü sinyali düşük', P0118: 'Motor suyu sıcaklık sensörü sinyali yüksek',
    P0128: 'Motor suyu çalışma sıcaklığına ulaşmıyor (termostat)',
    P0130: 'Oksijen sensörü devresi (sıra 1, sensör 1)', P0131: 'Oksijen sensörü voltajı düşük (sıra 1, sensör 1)', P0132: 'Oksijen sensörü voltajı yüksek (sıra 1, sensör 1)', P0133: 'Oksijen sensörü yavaş cevap veriyor (sıra 1, sensör 1)', P0135: 'Oksijen sensörü ısıtıcısı (sıra 1, sensör 1)',
    P0136: 'Oksijen sensörü devresi (sıra 1, sensör 2)', P0137: 'Oksijen sensörü voltajı düşük (sıra 1, sensör 2)', P0138: 'Oksijen sensörü voltajı yüksek (sıra 1, sensör 2)', P0141: 'Oksijen sensörü ısıtıcısı (sıra 1, sensör 2)',
    P0170: 'Yakıt karışımı ayarı (sıra 1)', P0171: 'Yakıt karışımı fakir (sıra 1)', P0172: 'Yakıt karışımı zengin (sıra 1)',
    P0201: '1. silindir enjektör devresi', P0202: '2. silindir enjektör devresi', P0203: '3. silindir enjektör devresi', P0204: '4. silindir enjektör devresi',
    P0234: 'Turbo basıncı fazla', P0299: 'Turbo basıncı yetersiz',
    P0300: 'Birden çok silindirde tekleme', P0301: '1. silindirde tekleme', P0302: '2. silindirde tekleme', P0303: '3. silindirde tekleme', P0304: '4. silindirde tekleme',
    P0325: 'Vuruntu sensörü devresi', P0335: 'Krank mili konum sensörü devresi', P0336: 'Krank mili konum sensörü sinyali aralık dışında', P0340: 'Eksantrik mili konum sensörü devresi',
    P0380: 'Kızdırma bujisi devresi',
    P0400: 'Egzoz gazı geri dönüşü (EGR) akışı', P0401: 'EGR akışı yetersiz', P0402: 'EGR akışı fazla', P0403: 'EGR kumanda devresi', P0404: 'EGR kumandası aralık dışında',
    P0420: 'Katalitik konvertör verimi düşük (sıra 1)', P0440: 'Yakıt buharı (EVAP) sistemi', P0442: 'Yakıt buharı (EVAP) sisteminde küçük kaçak', P0443: 'Yakıt buharı tahliye valfi devresi', P0455: 'Yakıt buharı (EVAP) sisteminde büyük kaçak',
    P0480: '1. fan kumanda devresi', P0500: 'Araç hız sensörü', P0505: 'Rölanti kontrol sistemi', P0520: 'Yağ basınç sensörü devresi',
    P0562: 'Sistem voltajı düşük', P0563: 'Sistem voltajı yüksek', P0571: 'Fren pedalı anahtarı devresi',
    P0606: 'Motor beyni işlemci arızası', P0700: 'Şanzıman kontrol sistemi arıza bildiriyor',
    P2002: 'Partikül filtresi verimi düşük (sıra 1)', P2263: 'Turbo sistemi performansı', P2452: 'Partikül filtresi basınç sensörü devresi', P2463: 'Partikül filtresinde kurum birikmesi',
    U0001: 'Hızlı CAN hattı iletişimi', U0100: 'Motor beyniyle iletişim yok', U0121: 'ABS beyniyle iletişim yok',
  };
  const BOLUM = { 0: 'yakıt, hava ve emisyon', 1: 'yakıt ve hava ölçümü', 2: 'yakıt enjeksiyonu ve turbo', 3: 'ateşleme ve tekleme', 4: 'egzoz ve emisyon', 5: 'hız, rölanti ve yardımcı girişler', 6: 'motor beyni ve çıkışları', 7: 'şanzıman', 8: 'şanzıman', 9: 'şanzıman' };
  const SISTEM = { P: 'motor ve şanzıman', C: 'fren, direksiyon ve yürüyen aksam', B: 'gövde ve kabin', U: 'beyinler arası iletişim' };

  /** 'P0420' → { metin, bilinen } */
  function kodAcikla(kod) {
    if (KODLAR[kod]) return { metin: KODLAR[kod], bilinen: true };
    // P0 ve P2'nin bölümleri standarttır; P1/P3'ün çoğu, diğer harflerin 1-2'si üreticiye özeldir.
    if (/^P[02]/.test(kod) && BOLUM[kod[2]]) return { metin: `Bölüm: ${BOLUM[kod[2]]}. Bu kodun açıklaması listemizde yok.`, bilinen: false };
    return { metin: `Bölüm: ${SISTEM[kod[0]] || 'bilinmiyor'}. ${kod[1] === '0' ? 'Bu kodun açıklaması listemizde yok.' : 'Üreticiye özel olabilir; anlamı markaya göre değişir.'}`, bilinen: false };
  }

  const disari = { KODLAR, kodAcikla };
  kok.ARIZA = disari;
  if (typeof module !== 'undefined' && module.exports) module.exports = disari;
})(typeof window !== 'undefined' ? window : globalThis);
