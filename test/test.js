// node test/test.js — kart protokolü ve OBD çözümleri (donanımsız)
const assert = require('assert');
const K = require('../src/board.js');
const O = require('../src/obd.js');
const A = require('../src/arac.js');
const Z = require('../src/ariza.js');
const L = require('../src/kalkis.js');
require('../src/fake-board.js');

let n = 0;
const bekleyen = [];
function t(ad, f) {
  const p = Promise.resolve().then(f).then(() => { n++; console.log('  ok  ' + ad); }, e => { console.log('  FAIL ' + ad + ': ' + e.message); process.exitCode = 1; });
  bekleyen.push(p);
}

t('CAN satırı çözülür', () => {
  const f = K.satirCoz('CAN,12005,0x00000208,0,8,17 29 32 00 4C 32 32 32');
  assert.deepStrictEqual(f, { ms: 12005, id: 0x208, ext: false, dlc: 8, data: [0x17, 0x29, 0x32, 0, 0x4c, 0x32, 0x32, 0x32] });
});
t('boş veri ve genişletilmiş kimlik', () => {
  const f = K.satirCoz('CAN,5,0x18FEF100,1,0,');
  assert.strictEqual(f.ext, true); assert.strictEqual(f.id, 0x18FEF100); assert.deepStrictEqual(f.data, []);
});
t('CAN olmayan satır null', () => { assert.strictEqual(K.satirCoz('[cmd] OK: x'), null); });
t('durum satırı çözülür', () => {
  const d = K.durumCoz([
    '[cmd] OK: can bitrate=500 kbps twai=running mod=LISTEN-ONLY rx_total=2366 distinct=10/96 dropped=0 stream=on',
    '[cmd]     hata: tx_err=0 rx_err=0 tx_failed=0 rx_missed=0 bus_err=0 arb_lost=0 tx_kuyruk=0',
  ]);
  assert.strictEqual(d.kbps, 500); assert.strictEqual(d.txAcik, false); assert.strictEqual(d.rxTotal, 2366);
  assert.strictEqual(d.distinct, 10); assert.strictEqual(d.stream, true); assert.strictEqual(d.hata.busErr, 0);
});
t('NORMAL mod txAcik', () => { assert.strictEqual(K.durumCoz(['[cmd] OK: can bitrate=250 kbps twai=running mod=NORMAL(tx on) rx_total=0 distinct=0/96 dropped=0 stream=off']).txAcik, true); });
t('tarama çözülür', () => {
  const s = K.taramaCoz(['[cmd]    500 kbit/s: 2366 frame', '[cmd]    250 kbit/s: 0 frame (hata var)', '[cmd] OK: hat 500 kbit/s (2366 frame/4 sn). Kalici yazildi']);
  assert.strictEqual(s.bulunan, 500); assert.strictEqual(s.hizlar[500], 2366); assert.strictEqual(s.hizlar[250], 0);
});
t('OBD cevabı: devir', () => {
  const c = K.obdCevapCoz(['[cmd]   cevap 0x000007E8,04,41,0C,1A,F8,00,00,00  n=1  12 ms once']);
  assert.strictEqual(c.length, 1);
  const r = O.cevapCoz(c[0]);
  assert.strictEqual(r.pid, 0x0C); assert.strictEqual(r.deger, '1726'); assert.strictEqual(r.birim, 'd/dk');
});
t('OBD cevabı: sıcaklık ve olumsuz cevap', () => {
  assert.strictEqual(O.cevapCoz({ id: 0x7E8, data: [3, 0x41, 0x05, 0x5A] }).deger, 50);
  const nrc = O.cevapCoz({ id: 0x7E8, data: [3, 0x7F, 0x01, 0x12] });
  assert.strictEqual(nrc.ad, 'Olumsuz cevap'); assert.strictEqual(nrc.deger, 'NRC 0x12');
});
t('Kart satır ayrıştırma ve komut toplama', async () => {
  const k = new K.Kart();
  const frames = []; k.onFrame = f => frames.push(f);
  k.yaz = async () => {};
  const p = k.komut('get can', 500);
  k._metin('CAN,1,0x00000123,0,2,AA BB\r\n[cmd] OK: can bitrate=125 kbps twai=running mod=LISTEN-ONLY rx_total=1 distinct=1/96 dropped=0 stream=on\n');
  const s = await p;
  assert.strictEqual(frames.length, 1); assert.strictEqual(frames[0].data[1], 0xbb);
  assert.strictEqual(K.durumCoz(s).kbps, 125);
});
t('OBD komutu ara bildirimde bitmez, son OK ile biter', async () => {
  const k = new K.Kart(); k.yaz = async () => {};
  const p = k.komut('can obd 0C', 500);
  k._metin('[cmd] .. OBD istek 0x7DF [02 01 0C] gonderildi, cevap bekleniyor...\n');
  await new Promise(r => setTimeout(r, 20));
  assert.ok(k._bekleyen, 'ara bildirim komutu bitirmemeli');
  k._metin('[cmd]   cevap 0x000007E8,04,41,0C,1A,F8,00,00,00  n=1  12 ms once\n[cmd] OK: obd bitti (1 cevap)\n');
  const s = await p;
  assert.strictEqual(K.obdCevapCoz(s).length, 1);
});
t('otomatik hız: durum alanı ve arama', async () => {
  const satir = h => [`[cmd] OK: can bitrate=500 kbps twai=running mod=LISTEN-ONLY rx_total=9 distinct=3/96 dropped=0 stream=on akis_kaybi=0 hiz=${h}`];
  assert.deepStrictEqual(['sabit', 'araniyor', 'otomatik'].map(h => { const d = K.durumCoz(satir(h)); return [d.kbps, d.otoHiz, d.araniyor]; }), [[500, false, false], [500, true, true], [500, true, false]]);
  assert.strictEqual(K.durumCoz(['[cmd] OK: can bitrate=500 kbps']).otoHiz, undefined, 'eski yazılım: bilinmiyor');
  const port = new globalThis.SAHTE_KART.SahtePort(); const k = new K.Kart(); await k.bagla(port);
  assert.strictEqual((await k.hazirBekle()).otoHiz, false);
  await k.hizAyarla('auto');
  assert.strictEqual((await k.durum()).araniyor, true);
  await new Promise(r => setTimeout(r, 1700));
  const d = await k.durum(); assert.strictEqual(d.araniyor, false); assert.strictEqual(d.kbps, 500);
  await k.kapat();
});
/* ── araç göstergesi: baytlar gerçek araç kaydından ── */
const hexler = s => s.split(' ').map(h => parseInt(h, 16));
function aracDene(mesajlar, simdi = 0) {
  const r = A.aracOku(id => mesajlar[id] && { data: hexler(mesajlar[id]), alindi: 0 }, simdi);
  return r.arac && Object.fromEntries(r.arac.sinyaller.map((s, i) => [s.ad, r.degerler[i].metin + (r.degerler[i].aktif ? '*' : '')]));
}
const DURAN = { 0x4D2: '56 46 33', 0x208: '17 E0 32 00 4C 32 32 32', 0x38D: '00 00 52 5C AF 5A 07', 0x452: '00 00 00 03 00', 0x412: '18 00 00 00 04 6F 00 00', 0x488: '7B A7 5D 84 18 6F FF 3C', 0x552: '0E E4 3C 9A 01 E2 40 FE', 0x612: '00 22 01 18 02 B4 04 10', 0x5B2: '00 00 67 80 00 00 00 00', 0x572: '69 80 6E E0 81 00 00 00', 0x592: '58 66 00 2D E4 10 05 51', 0x348: '00 2B 2C 39 01 03 76 00' };
const DURAN_DEGER = { 'Araç hızı': '0', 'Motor devri': '764', Vites: 'boş', Debriyaj: 'serbest', Fren: 'serbest', 'Sol sinyal': 'kapalı', 'Sağ sinyal': 'kapalı', 'Sürücü kapısı': 'kapalı', 'Sürücü kemeri': 'takılı değil*', 'El freni': 'çekili*', 'Motor suyu': '83', 'Motor arıza ışığı': 'yanıyor*', Yakıt: '12', 'Akü gerilimi': '13,9', 'Akü doluluğu': '88', Kilometre: '123.456', 'Kısa farlar': 'açık*', 'Dış sıcaklık': '11,5' };
t('araç göstergesi: duran ve giden araç', () => {
  assert.deepStrictEqual(aracDene(DURAN), DURAN_DEGER);
  const d = aracDene({ ...DURAN, 0x208: '3B C3 4C 3A 4E 32 32 32', 0x38D: '11 8F 16 7B AF 8D 07', 0x452: '20 00 00 03 00', 0x412: '30 00 00 00 04 6F 08 00', 0x488: '67 4C 70 80 18 4F FF 3C', 0x612: '00 20 01 50 02 B4 04 10', 0x5B2: '00 00 46 80 00 00 00 00', 0x572: 'A9 80 6E E0 81 00 00 00', 0x592: '28 66 00 2A 58 10 05 51', 0x348: '40 52 27 38 01 03 66 00' });
  assert.deepStrictEqual(d, { ...DURAN_DEGER, 'Araç hızı': '45', 'Motor devri': '1912', Vites: '4', Fren: 'basılı*', 'Sol sinyal': 'açık*', 'Sürücü kapısı': 'açık*', 'Sürücü kemeri': 'takılı', 'El freni': 'bırakılmış', 'Motor suyu': '63', 'Motor arıza ışığı': 'sönük', 'Kısa farlar': 'kapalı', Yakıt: '40', 'Akü gerilimi': '11,6*', 'Akü doluluğu': '40*', 'Dış sıcaklık': '-5,0' });
  const g = aracDene({ ...DURAN, 0x348: '90 2B 2C 39 C9 03 76 00' });
  assert.strictEqual(g.Vites, 'geri*'); assert.strictEqual(g.Debriyaj, 'basılı*');
  assert.strictEqual(aracDene({ ...DURAN, 0x348: 'E0 2B 2C 39 11 03 76 00' }).Vites, '—', 'başlangıç değeri');
  assert.strictEqual(aracDene({ ...DURAN, 0x452: '10 00 00 03 00' })['Sağ sinyal'], 'açık*');
});
t('araç seçimi: elle seçim, uymayan araçta değer göstermez', () => {
  const sec = (m, s) => A.aracOku(id => m[id] && { data: hexler(m[id]), alindi: 0 }, 0, s), kod = 'peugeot-208-2013', { 0x4D2: _, ...kimliksiz } = DURAN;
  assert.strictEqual(sec(DURAN, 'oto').arac.ad, 'Peugeot 208 (2013)'); assert.strictEqual(sec(DURAN, kod).arac.kod, kod);
  assert.strictEqual(sec(kimliksiz, 'oto').arac, null); assert.strictEqual(sec(kimliksiz, kod).arac.kod, kod, 'kimlik yayınlamayan araçta elle seçim işe yarar');
  const baska = sec({ ...DURAN, 0x4D2: '57 56 57' }, kod); assert.strictEqual(baska.arac, null); assert.strictEqual(baska.uymuyor, true);
  assert.strictEqual(sec({}, kod).arac, null, 'veri yokken araç var denmez');
  assert.strictEqual(new Set(A.ARACLAR.map(a => a.kod)).size, A.ARACLAR.length);
});
t('araç göstergesi: bilinmeyen araçta ve eski veride değer uydurmaz', () => {
  assert.strictEqual(aracDene({ ...DURAN, 0x4D2: '57 56 57' }), null, 'başka üretici');
  assert.strictEqual(aracDene({ 0x208: DURAN[0x208] }), null, 'tanıma mesajı yok');
  assert.ok(Object.values(aracDene(DURAN, 3500)).every(v => v === '—'), 'mesaj kesilince değer silinir');
  const d = aracDene({ ...DURAN, 0x452: '20 00', 0x38D: 'FF FF 52 5C AF 5A 07', 0x552: '0E E4 3C 9A FF FF FF FE', 0x572: 'E9 80 6E E0 81 00 00 00' });
  assert.strictEqual(d['Sürücü kemeri'], '—', 'geçersiz değer');
  assert.strictEqual(d.Kilometre, '—');
  assert.strictEqual(d['Sol sinyal'], '—'); assert.strictEqual(d['Araç hızı'], '—');
});
t('arıza kodu cevabı çözülür', () => {
  const r = K.arizaCoz(['[cmd] .. arıza kodları soruluyor (0x7DF, servis 03)...', '[cmd]   dtc 0x7E8 P0420', '[cmd]   dtc 0x7E9 U0100', '[cmd] OK: can dtc cevap=2 kod=2 gonderilen=1 mod=LISTEN-ONLY']);
  assert.deepStrictEqual(r, { kodlar: [{ ecu: 0x7E8, kod: 'P0420' }, { ecu: 0x7E9, kod: 'U0100' }], hata: null, destek: true });
  assert.strictEqual(K.arizaCoz(['[cmd] ERR: can dtc: araç hareket ediyor (gonderilen=0 mod=LISTEN-ONLY)']).hata, 'araç hareket ediyor');
  assert.strictEqual(K.arizaCoz(['[cmd] ERR: can inject|stats|dump|clear']).destek, false, 'eski yazılım');
  assert.strictEqual(K.arizaCoz([]).hata, 'kart cevap vermedi');
});
t('arıza açıklaması: bilinen kod, bilinmeyende uydurmaz', () => {
  assert.match(Z.kodAcikla('P0420').metin, /Katalitik/);
  for (const k of ['P0499', 'P1351', 'C1234', 'U0999']) assert.strictEqual(Z.kodAcikla(k).bilinen, false, k);
  assert.match(Z.kodAcikla('P1351').metin, /Üreticiye özel/);
  assert.ok(Object.keys(Z.KODLAR).every(k => /^[PCBU][0-3][0-9A-F]{3}$/.test(k)));
});
t('sahte karttan arıza kodu okunur, gönderim kilidi açılmaz', async () => {
  const port = new globalThis.SAHTE_KART.SahtePort(); port.kbps = 500; const k = new K.Kart(); await k.bagla(port); await k.hazirBekle();
  assert.deepStrictEqual((await k.arizaOku()).kodlar.map(x => x.kod), ['P0420', 'P1351']);
  assert.strictEqual((await k.durum()).txAcik, false); await k.kapat();
});
/* ── kalkış yardımcısı: gerçek kavrama kaydı (Peugeot, 40 ms'de bir devir ve tork) ── */
const KAYIT_DEVIR = [753,751,753,753,753,750,751,752,752,754,756,753,753,753,756,754,754,756,761,758,755,755,756,756,753,753,752,744,745,745,747,742,745,745,750,750,749,749,754,752,749,749,751,752,755,755,755,751,754,754,756,750,753,753,756,751,752,752,756,753,751,751,752,751,747,747,745,743,747,747,747,741,740,740,741,734,734,731,735,731,731,730,732,729,729,726,725,724,724,724,725,725,721,721,721,721,718,716,716,718,712,707,707,709,707,707,701,699,699,694,690,688,688,687,687,687,685,683,683,685,687,687,686,687,687,693,693,696,696,704,702,702,704,712,715,715,716,717,717,715,718,720,720,723,725,725,722,721,730,730,731,726,727,727,734,733,733,731,734,733,733,732,732,734,734,735,730,732,732,738,732,732,728,732,738,738,733,730,735,735,735,734,738,738,740,742,743,743,741,741,741,741,742,746,746,744,736,737,737,744,742,739,739,742,747,747,747,740,740,741,741,742,739,740,740,741,741,740,740,742,742,742,740,744,744,744,738,738,740,740,743,741,744,744,746,744,743,743,746,745,742,742,743,747,748,748,745,742,747,747,745,744,744,744,746,745,743,743,745,749,743,743,743,747,748,748,746,746,746,748,745,741,741,744,744,742,742,741,744,747,747,743,741,749,749,749,745,746,746,749,746,746,746,747,749,746,746,742,742,744,744,745,746,749,749,750,747,751,751,754,752,750,750,754,754,752,752,750,753,756,756,752,748,750,750,749,745,747,747,751,749,753,753,779,818,843,851,862,862,871,874,874,869,864,859,849,849,838,838,837,827,816,816,808,807,802,791,791,781,780,776,776,768];
const KAYIT_TORK = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,2,2,0,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,4,4,4,4,4,4,4,4,6,6,4,6,6,6,6,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,6,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,10,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,10,8,8,8,8,8,8,8,8,8,10,10,10,8,10,10,10,10,8,8,10,10,10,8,10,10,10,8,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,8,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,6,2,0,0,0,0,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,0,0,0,0];
const DUR = { hiz: 0, devir: 750, tork: 0, gaz: 0, debriyaj: true, fren: true, elfreni: true };
function kalkisKos(dizi, adimMs = 40, duz = null) { const k = new L.Kalkis(duz), o = []; dizi.forEach(({ ivme, ...v }, i) => { const e = k.adim(v, i * adimMs, ivme || null); if (e) o.push([i * adimMs, e]); }); return o; }
const tekrar = (n, v) => Array.from({ length: n }, () => ({ ...DUR, ...v }));
t('kalkış: gerçek kayıtta kavrama anı devir dibe vurmadan bulunur', () => {
  const o = kalkisKos(KAYIT_DEVIR.map((d, i) => ({ ...DUR, devir: d, tork: KAYIT_TORK[i] })));
  assert.deepStrictEqual(o.map(x => x[1]), ['hazir', 'kavradi', 'gaz', 'kacti']);
  assert.ok(o[1][0] < KAYIT_DEVIR.indexOf(Math.min(...KAYIT_DEVIR)) * 40, 'uyarı dipten önce gelmeli');
});
t('kalkış: yalnız tork ya da yalnız devir değişirse kavrama denmez', () => {
  assert.deepStrictEqual(kalkisKos([...tekrar(60), ...tekrar(100, { tork: 8 })]).map(x => x[1]), ['hazir']);
  assert.deepStrictEqual(kalkisKos([...tekrar(60), ...tekrar(100, { devir: 700 })]).map(x => x[1]), ['hazir']);
  assert.deepStrictEqual(kalkisKos([...tekrar(60), ...tekrar(100, { gaz: 20, tork: 30, devir: 700 })]).map(x => x[1]), ['hazir'], 'gazla gelen tork kavrama değildir');
});
t('kalkış: yürüme, stop ve kayma uyarıları', () => {
  const kavra = [...tekrar(60), ...tekrar(10, { tork: 8, devir: 700 })], son = d => kalkisKos(d).pop()[1];
  assert.strictEqual(son([...kavra, ...tekrar(5, { hiz: 4, tork: 40, gaz: 15, devir: 1200 })]), 'yurudu');
  assert.strictEqual(son([...kavra, ...tekrar(3, { tork: 14, devir: 560 })]), 'stop');
  assert.strictEqual(son([...kavra, ...tekrar(3, { devir: 0 })]), 'durdu');
  assert.strictEqual(son([...tekrar(60), ...tekrar(5, { hiz: 3, elfreni: false })]), 'kayiyor');
});
/* %10 yokuş; kart araçta eğri takılı (düz yerdeki ivme [0.6, 0, 0.8]) */
const DUZ = [0.6, 0, 0.8], EKSEN = [0.8, 0, -0.6], ivmeAt = x => { const c = Math.cos(Math.atan(0.1)); return DUZ.map((g, i) => g * c + EKSEN[i] * x); }, SIN = Math.sin(Math.atan(0.1));
t('kalkış: eğim, kart nasıl takılırsa takılsın ölçülür', () => {
  assert.ok(Math.abs(L.egimHesapla(DUZ, ivmeAt(SIN)).yuzde - 10) < 0.1); assert.ok(L.egimHesapla(DUZ, DUZ).yuzde < 0.01);
  assert.strictEqual(L.egimHesapla([0, 0, 0], DUZ), null, 'sıfırlama bozuksa eğim uydurulmaz');
});
t('kalkış: yokuşta sıra — kavradı, gaz, el freni; torku yetmeden el freni indirtmez', () => {
  const y = { ivme: ivmeAt(SIN) }, bas = [...tekrar(60, y), ...tekrar(60, { ...y, tork: 8, devir: 700 })];
  assert.deepStrictEqual(kalkisKos([...bas, ...tekrar(60, { ...y, tork: 20, gaz: 10, devir: 1100 })], 40, DUZ).map(x => x[1]), ['hazir', 'kavradi', 'gaz'], '%10 için 20 Nm yetmez');
  const yeten = [...bas, ...tekrar(30, { ...y, tork: 34, gaz: 15, devir: 1300 })];
  assert.deepStrictEqual(kalkisKos(yeten, 40, DUZ).map(x => x[1]), ['hazir', 'kavradi', 'gaz', 'indir']);
  assert.strictEqual(kalkisKos([...yeten, ...tekrar(10, { hiz: 3, elfreni: false, tork: 45, gaz: 20, devir: 1200, ivme: ivmeAt(SIN + 0.08) })], 40, DUZ).pop()[1], 'ileri');
  assert.strictEqual(kalkisKos([...yeten, ...tekrar(10, { hiz: 0.4, elfreni: false, tork: 34, gaz: 15, devir: 1200, ivme: ivmeAt(SIN - 0.06) })], 40, DUZ).pop()[1], 'kayiyor', 'geri kaçış daha 0,4 km/sa iken');
  assert.strictEqual(kalkisKos(tekrar(60, { ...y, elfreni: false }), 40, DUZ)[0][1], 'elcek');
});
t('kalkış: düz yerde ayak freniyle', () => {
  assert.deepStrictEqual(kalkisKos([...tekrar(60, { ivme: DUZ, elfreni: false }), ...tekrar(60, { ivme: DUZ, elfreni: false, tork: 10, devir: 700 })], 40, DUZ).map(x => x[1]), ['hazir', 'kavradi', 'fren']);
});
t('kalkış: veri eksikse susar', () => {
  assert.deepStrictEqual(kalkisKos([...tekrar(60, { hiz: null }), ...tekrar(20, { hiz: null, tork: 8, devir: 700 })]), []);
  const arac = A.ARACLAR[0], son = id => DURAN[id] && { data: hexler(DURAN[id]), alindi: 0 };
  assert.deepStrictEqual(A.kalkisOku(arac, son, 0), { hiz: 0, devir: 764, tork: 0, gaz: 0, fren: false, elfreni: true, debriyaj: false });
  assert.strictEqual(A.kalkisOku(arac, son, 900).devir, null);
});
t('ivme satırı ve telefon bilgisi çözülür', () => {
  const k = new K.Kart(); const o = []; let konsol = 0; k.onIvme = a => o.push(a); k.onSatir = () => konsol++;
  k._metin('IVME,1200,-12,34,998\nIVME,1220,1,2\nIVME,1240,a,b,c\n');
  assert.deepStrictEqual(o, [[-0.012, 0.034, 0.998]]); assert.strictEqual(konsol, 0);
  assert.deepStrictEqual(K.telefonCoz(['[cmd] OK: phone=on wifi=Corezzle-CAN-AB12 sifre=abc234defg adres=http://192.168.4.1 bagli=1']), { acik: true, ad: 'Corezzle-CAN-AB12', sifre: 'abc234defg', adres: 'http://192.168.4.1', bagli: 1 });
  assert.strictEqual(K.telefonCoz(['[cmd] ERR: get config']), null);
});
/* ── gönderim kilidi: sahte kartla uçtan uca ── */
async function gonderimiAcikKart() {
  const port = new globalThis.SAHTE_KART.SahtePort(); port.kbps = 500;
  const k = new K.Kart(); await k.bagla(port); await k.hazirBekle();
  await k.txAc(true);
  assert.strictEqual(port.txOn, true, 'hazırlık: gönderim açılmalı');
  return { k, port };
}
t('gönderim, başka komut sürerken de kapanır', async () => {
  const { k, port } = await gonderimiAcikKart();
  const obd = k.obd(0x0C);
  await k.txKapat();
  assert.strictEqual(port.txOn, false);
  assert.strictEqual((await obd).cevaplar.length, 1, 'süren komut kendi cevabını almalı');
  await k.kapat();
});
t('gönderim, frame yazılırken de kapanır', async () => {
  const { k, port } = await gonderimiAcikKart();
  const g = k.gonder(0x7DF, [2, 1, 0x0C]);
  await Promise.all([k.txKapat(), k.txKapat(), g]);
  assert.strictEqual(port.txOn, false);
  await k.kapat();
});
t('ayrılınca gönderim ve akış kapanır', async () => {
  const { k, port } = await gonderimiAcikKart(); await k.akis(true);
  assert.strictEqual(await k.kapat(), true);
  assert.strictEqual(port.txOn, false); assert.strictEqual(port.stream, false); assert.strictEqual(k.bagli, false);
});
t('komut sürerken ayrılınca da gönderim kapanır', async () => {
  const { k, port } = await gonderimiAcikKart();
  const obd = k.obd(0x0C);
  assert.strictEqual(await k.kapat(), true);
  assert.strictEqual(port.txOn, false);
  await obd;
});
t('kart kapatmayı onaylamazsa hata verilir', async () => {
  const k = new K.Kart(); k.yaz = async () => {};
  const p = k.txKapat(50);
  k._metin('[cmd] ERR: can tx: ESP_FAIL\n');
  await assert.rejects(p, /onaylamadı/);
  k.port = { close: async () => {} };
  assert.strictEqual(await k.kapat(50), false);
});
Promise.all(bekleyen).then(() => console.log(`\n${n} test geçti${process.exitCode ? ', hata var' : ''}`)).then(() => process.exit());
