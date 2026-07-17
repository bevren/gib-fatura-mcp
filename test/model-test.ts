/**
 * mlevent/fatura tests/ModelTest.php ile birebir aynı senaryolar —
 * TypeScript portunun hesaplama sonuçlarını doğrular.
 */
import { Taxes, TaxName } from '../src/enums.js';
import { buildInvoice, buildProducerReceipt, buildSelfEmployedReceipt } from '../src/models.js';

let failed = 0;

function assertEquals(actual: unknown, expected: unknown, label: string) {
    const pass = actual === expected;
    if (!pass) failed++;
    console.log(`${pass ? 'PASS' : 'FAIL'} ${label}: expected=${expected} actual=${actual}`);
}

// --- testTotalWithTaxes: tüm vergiler %50 ile tek kaleme eklenir ---
{
    const allTaxes = (Object.keys(Taxes) as TaxName[]).map(name => ({ vergi: name, oran: 50 }));
    const built = buildInvoice({
        vknTckn: '1111111111',
        malHizmetListe: [
            { malHizmet: 'x', miktar: 2, birimFiyat: 10, kdvOrani: 18, iskontoOrani: 10, vergiler: allTaxes },
        ],
    });
    const p = built.payload as Record<string, number>;
    assertEquals(p.matrah, 18, 'matrah');
    assertEquals(p.malhizmetToplamTutari, 20, 'malhizmetToplamTutari');
    assertEquals(p.hesaplanankdv, 27.54, 'hesaplanankdv');
    assertEquals(p.vergilerToplami, 261.54, 'vergilerToplami');
    assertEquals(p.vergilerDahilToplamTutar, 279.54, 'vergilerDahilToplamTutar');
    assertEquals(p.odenecekTutar, 211.77, 'odenecekTutar');
}

// --- testInvoice ---
{
    const built = buildInvoice({
        vknTckn: '1111111111',
        not: 'İrsaliye Yerine Geçer',
        malHizmetListe: [
            {
                malHizmet: 'a', miktar: 444, birimFiyat: 0.1261, kdvOrani: 8,
                iskontoOrani: 15, iskontoTipi: 'Arttırım',
                vergiler: [{ vergi: 'EnerjiFonu', oran: 12 }],
            },
            {
                malHizmet: 'b', miktar: 123, birimFiyat: 1.2352, kdvOrani: 18,
                iskontoOrani: 7,
                vergiler: [{ vergi: 'Damga', oran: 5 }, { vergi: 'EnerjiFonu', oran: 9 }],
            },
        ],
    });
    const p = built.payload as Record<string, unknown>;
    assertEquals(p.not, 'İrsaliye Yerine Geçer', 'not');
    assertEquals(p.matrah, 205.68, 'matrah');
    assertEquals(p.malhizmetToplamTutari, 207.92, 'malhizmetToplamTutari');
    assertEquals(p.toplamIskonto, 2.24, 'toplamIskonto');
    assertEquals(p.hesaplanankdv, 33.49, 'hesaplanankdv');
    assertEquals(p.vergilerToplami, 61, 'vergilerToplami');
    assertEquals(p.vergilerDahilToplamTutar, 266.68, 'vergilerDahilToplamTutar');
    assertEquals(p.odenecekTutar, 266.68, 'odenecekTutar');
}

// --- testProducerReceipt ---
{
    const built = buildProducerReceipt({
        vknTckn: '1111111111',
        aliciAdi: 'a',
        aliciSoyadi: 'b',
        malHizmetListe: [
            {
                malHizmet: 'x', miktar: 21, birimFiyat: 0.2541, gvStopajOrani: 20,
                vergiler: [{ vergi: 'MeraFonu', oran: 12 }],
            },
            {
                malHizmet: 'y', miktar: 111, birimFiyat: 12.221, gvStopajOrani: 10,
                vergiler: [{ vergi: 'MeraFonu', oran: 8 }, { vergi: 'BorsaTescil', oran: 11 }],
            },
        ],
    });
    const p = built.payload as Record<string, number>;
    assertEquals(p.malhizmetToplamTutari, 1361.87, 'malhizmetToplamTutari');
    assertEquals(p.vergilerDahilToplamTutar, 1361.87, 'vergilerDahilToplamTutar');
    assertEquals(p.odenecekTutar, 993.63, 'odenecekTutar');
}

// --- e-SMM (README örneği): brüt 100, kdv 18, stopaj 0, tevkifat 0 ---
{
    const built = buildSelfEmployedReceipt({
        vknTckn: '11111111111',
        aliciAdi: 'Walter',
        aliciSoyadi: 'Bishop',
        ulke: 'Türkiye',
        malHizmetListe: [
            { neIcinAlindigi: 'Dava Vekilliği', brutUcret: 100, kdvOrani: 18, gvStopajOrani: 20, kdvTevkifatOrani: 50 },
        ],
    });
    const p = built.payload as Record<string, number>;
    assertEquals(p.brtUcret, 100, 'brtUcret');
    assertEquals(p.gvStpjTtari, 20, 'gvStpjTtari');
    assertEquals(p.netUcretTtr, 80, 'netUcretTtr');
    assertEquals(p.kdvTtri, 18, 'kdvTtri');
    assertEquals(p.kdvTvkftTtri, 9, 'kdvTvkftTtri');
    assertEquals(p.thsilEdilenKdv, 9, 'thsilEdilenKdv');
    assertEquals(p.netAlinanToplam, 89, 'netAlinanToplam');
}

// --- Payload anahtar kontrolü (keyMap portu) ---
{
    const built = buildInvoice({
        vknTckn: '1111111111',
        adres: 'Bankalar Cd.',
        malHizmetListe: [
            { malHizmet: 'Çimento', miktar: 3, birimFiyat: 1259, kdvOrani: 18, birim: 'M3', vergiler: [{ vergi: 'Damga', oran: 15 }] },
        ],
    });
    const p = built.payload as Record<string, any>;
    const keys = ['faturaUuid', 'faturaTarihi', 'dovzTLkur', 'bulvarcaddesokak', 'iadeTable', 'malHizmetTable', 'hesaplanankdv', 'malhizmetToplamTutari', 'hangiTip'];
    for (const k of keys) {
        assertEquals(k in p, true, `payload anahtarı: ${k}`);
    }
    assertEquals('uuid' in p || 'adres' in p || 'malHizmetListe' in p, false, 'ham anahtarlar map edilmiş olmalı');
    const item = p.malHizmetTable[0];
    assertEquals(item.birim, 'MTQ', 'birim kodu (M3 -> MTQ)');
    assertEquals(item.iskontoArttm, 'İskonto', 'iskontoArttm anahtarı');
    assertEquals(item.V1047Orani, 15, 'V1047Orani (Damga)');
    assertEquals(item.V1047Tutari, 566.55, 'V1047Tutari (3777 * %15)');
    assertEquals(p.faturaTarihi?.length, 10, 'faturaTarihi dd/MM/yyyy');
}

console.log(failed ? `\n${failed} test FAILED` : '\nAll tests passed.');
process.exit(failed ? 1 : 0);
