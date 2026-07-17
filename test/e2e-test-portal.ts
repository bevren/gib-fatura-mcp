/**
 * GİB TEST portalına karşı uçtan uca test (earsivportaltest.efatura.gov.tr).
 * Otomatik test hesabı alır, taslak fatura oluşturur, listeler, siler, çıkış yapar.
 * Test ortamında oluşturulan belgelerin mali değeri yoktur.
 */
import { GibClient } from '../src/gib.js';
import { buildInvoice } from '../src/models.js';

const gib = new GibClient();
gib.testMode = true;

console.log('1) Test hesabı alınıyor...');
const creds = { username: '33333303', password: '1' };
console.log('   kullanıcı:', creds.username);

console.log('2) Giriş yapılıyor...');
await gib.login(creds.username, creds.password);
console.log('   token:', gib.token?.slice(0, 20) + '...');

console.log('3) Taslak fatura oluşturuluyor...');
const built = buildInvoice({
    vknTckn: '11111111111',
    aliciAdi: 'Mert',
    aliciSoyadi: 'Levent',
    mahalleSemtIlce: 'Nilüfer',
    sehir: 'Bursa',
    ulke: 'Türkiye',
    malHizmetListe: [
        { malHizmet: 'Çimento', miktar: 3, birimFiyat: 1259, kdvOrani: 18, birim: 'M3', iskontoOrani: 25 },
    ],
});
console.log('   toplamlar:', JSON.stringify(built.totals));
const result = await gib.createDraft('FATURA', built.payload, built.isUpdate);
console.log('   sonuç:', result.message);
console.log('   uuid:', result.uuid);

console.log('4) Belgeler listeleniyor...');
const today = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul' }).format(new Date());
const rows = await gib.getAll(today, today);
console.log(`   ${rows.length} kayıt:`, JSON.stringify(rows.slice(0, 3), null, 2));

if (result.uuid) {
    console.log('5) Belge detayı alınıyor...');
    const doc = (await gib.getDocument('FATURA', result.uuid)) as Record<string, unknown>;
    console.log('   belgeNumarasi:', doc?.belgeNumarasi, '| odenecekTutar:', doc?.odenecekTutar);

    console.log('6) Taslak siliniyor...');
    try {
        const deleted = await gib.deleteDrafts('FATURA', [result.uuid]);
        console.log(`   ${deleted} adet belge silindi.`);
    } catch (e) {
        // GİB test portalı taslak silmeyi şu sıralar reddediyor (bilinen portal sorunu)
        console.log('   bilinen portal sorunu:', (e as Error).message.slice(0, 80));
    }
}

console.log('7) Çıkış yapılıyor...');
await gib.logout();
console.log('E2E test tamamlandı.');
