/**
 * Belge modelleri ve GİB payload üreticileri.
 *
 * mlevent/fatura paketindeki InvoiceModel/InvoiceItemModel, ProducerReceiptModel,
 * SelfEmployedReceiptModel sınıflarının hesaplama ve export (keyMap) mantığının portu.
 */

import {
    InvoiceTypes,
    InvoiceTypeKey,
    OzelMatrahReasons,
    Taxes,
    TaxName,
    TevkifatCodes,
    Types,
    resolveCurrency,
    resolveTax,
    resolveUnit,
} from './enums.js';
import {
    assertValidDate,
    assertValidUuid,
    currentDate,
    currentTime,
    isValidDate,
    isValidGtip,
    isValidInvoiceNumber,
    isValidTime,
    pct,
    round2,
    sumRounded,
} from './helpers.js';

const VALID_KDV_RATES = [0, 1, 8, 10, 18, 20];

export interface TaxInput {
    vergi: string;
    oran: number;
    tutar?: number;
    kdvTutari?: number;
}

interface ResolvedTax {
    name: TaxName;
    rate: number;
    amount: number;
    vat: number;
    /** Tutarı en son (kdvTutari/malHizmetTutari kesinleştikten sonra) hesaplanacak vergiler. */
    lazy?: 'kdvTevkifat' | 'borsaTescil';
}

function assertKdvRate(rate: number): void {
    if (!VALID_KDV_RATES.includes(rate)) {
        throw new Error(`Geçersiz KDV oranı: ${rate} (geçerli: ${VALID_KDV_RATES.join(', ')})`);
    }
}

function defaultDateTime(tarih?: string, saat?: string): { tarih: string; saat: string } {
    if (tarih) {
        assertValidDate(tarih);
    }
    if (saat && !isValidTime(saat)) {
        throw new Error(`Saat geçerli formatta değil (beklenen: HH:mm:ss): ${saat}`);
    }
    return { tarih: tarih || currentDate(), saat: saat || currentTime() };
}

/** Vergi alanlarını GİB export anahtarlarına çevirir: V1047Orani / V1047Tutari / V1047KdvTutari. */
function exportTaxes(taxes: ResolvedTax[], lowerFirst = false): Record<string, number> {
    const out: Record<string, number> = {};
    for (const tax of taxes) {
        const code = Taxes[tax.name].code;
        const key = (suffix: string) => {
            const raw = `V${code}${suffix}`;
            return lowerFirst ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
        };
        out[key('Orani')] = tax.rate;
        out[key('Tutari')] = round2(tax.amount);
        if (Taxes[tax.name].hasVat) {
            out[key('KdvTutari')] = round2(tax.vat);
        }
    }
    return out;
}

/* ==================================== e-Fatura ===================================== */

export interface InvoiceItemInput {
    malHizmet: string;
    miktar: number;
    birimFiyat: number;
    kdvOrani: number;
    birim?: string;
    fiyat?: number;
    iskontoTipi?: 'İskonto' | 'Arttırım';
    iskontoOrani?: number;
    iskontoTutari?: number;
    iskontoNedeni?: string;
    malHizmetTutari?: number;
    kdvTutari?: number;
    tevkifatKodu?: string | number;
    ozelMatrahNedeni?: string | number;
    ozelMatrahTutari?: number;
    gtip?: string;
    vergiler?: TaxInput[];
}

export interface InvoiceReturnItemInput {
    faturaNo: string;
    duzenlenmeTarihi: string;
}

export interface InvoiceInput {
    vknTckn: string;
    faturaTipi?: InvoiceTypeKey;
    uuid?: string;
    belgeNumarasi?: string;
    tarih?: string;
    saat?: string;
    paraBirimi?: string;
    dovizKuru?: number;
    siparisNumarasi?: string;
    siparisTarihi?: string;
    irsaliyeNumarasi?: string;
    irsaliyeTarihi?: string;
    fisNo?: string;
    fisTarihi?: string;
    fisSaati?: string;
    fisTipi?: string;
    zRaporNo?: string;
    okcSeriNo?: string;
    aliciUnvan?: string;
    aliciAdi?: string;
    aliciSoyadi?: string;
    adres?: string;
    binaAdi?: string;
    binaNo?: string;
    kapiNo?: string;
    kasabaKoy?: string;
    mahalleSemtIlce?: string;
    sehir?: string;
    ulke?: string;
    postaKodu?: string;
    tel?: string;
    fax?: string;
    eposta?: string;
    websitesi?: string;
    vergiDairesi?: string;
    not?: string;
    hangiTip?: string;
    malHizmetListe: InvoiceItemInput[];
    iadeListe?: InvoiceReturnItemInput[];
}

interface BuiltInvoiceItem {
    export: Record<string, unknown>;
    fiyat: number;
    iskontoTipi: string;
    iskontoTutari: number;
    malHizmetTutari: number;
    kdvTutari: number;
    taxes: ResolvedTax[];
}

function buildInvoiceItem(inp: InvoiceItemInput, faturaTipi: string): BuiltInvoiceItem {
    assertKdvRate(inp.kdvOrani);

    const iskontoTipi = inp.iskontoTipi ?? 'İskonto';
    if (!['İskonto', 'Arttırım'].includes(iskontoTipi)) {
        throw new Error(`Geçersiz iskonto tipi: ${iskontoTipi}`);
    }

    const birim = resolveUnit(inp.birim ?? 'Adet');

    // Fiyat
    const fiyat = inp.fiyat || inp.miktar * inp.birimFiyat;

    // İskonto tutarı
    let iskontoTutari = inp.iskontoTutari || 0;
    const iskontoOrani = inp.iskontoOrani || 0;
    if (iskontoOrani && !iskontoTutari) {
        iskontoTutari = pct(fiyat, iskontoOrani);
    }

    // İskonto sonrası yeni tutar
    let malHizmetTutari = inp.malHizmetTutari || 0;
    if (!malHizmetTutari) {
        malHizmetTutari = !iskontoTutari
            ? fiyat
            : iskontoTipi === 'İskonto'
              ? fiyat - iskontoTutari
              : fiyat + iskontoTutari;
    }

    // KDV tutarı
    let kdvTutari = inp.kdvTutari || pct(malHizmetTutari, inp.kdvOrani);

    // Öğeye eklenen vergiler
    const taxes: ResolvedTax[] = [];
    const addTax = (name: TaxName, rate: number, amount = 0, vat = 0) => {
        let lazy: ResolvedTax['lazy'];
        if (!amount) {
            if (name === 'KDVTevkifat') {
                lazy = 'kdvTevkifat';
            } else {
                amount = pct(malHizmetTutari, rate);
            }
        }
        if (name === 'OTV1ListeTevkifat') {
            amount *= inp.miktar;
        }
        if (!vat && Taxes[name].hasVat && !lazy) {
            vat = pct(amount, inp.kdvOrani);
        }
        // PHP'de aynı vergi ikinci kez eklenirse üzerine yazılır
        const existing = taxes.findIndex(t => t.name === name);
        const entry: ResolvedTax = { name, rate, amount, vat, lazy };
        if (existing >= 0) {
            taxes[existing] = entry;
        } else {
            taxes.push(entry);
        }
    };

    for (const t of inp.vergiler ?? []) {
        addTax(resolveTax(t.vergi), t.oran, t.tutar ?? 0, t.kdvTutari ?? 0);
    }

    // prepare(): vergilerin KDV'si toplam KDV tutarına eklenir
    kdvTutari += taxes.reduce((acc, t) => acc + t.vat, 0);

    // Tevkifat
    const tevkifatKodu = inp.tevkifatKodu ? String(inp.tevkifatKodu) : '';
    if (faturaTipi === InvoiceTypes.Tevkifat && tevkifatKodu) {
        const code = TevkifatCodes[tevkifatKodu];
        if (!code) {
            throw new Error(`Geçerli bir Tevkifat Kodu belirtilmeli: ${tevkifatKodu}`);
        }
        addTax('KDVTevkifat', code.rate);
    }

    // Özel Matrah
    const ozelMatrahNedeni = inp.ozelMatrahNedeni ? String(inp.ozelMatrahNedeni) : '';
    const ozelMatrahTutari = inp.ozelMatrahTutari || 0;
    if (faturaTipi === InvoiceTypes.OzelMatrah && ozelMatrahNedeni) {
        if (!OzelMatrahReasons[ozelMatrahNedeni]) {
            throw new Error(`Geçerli bir Özel Matrah nedeni belirtilmeli: ${ozelMatrahNedeni}`);
        }
        kdvTutari = pct(ozelMatrahTutari, inp.kdvOrani) + taxes.reduce((acc, t) => acc + t.vat, 0);
    }

    // İstisna
    if (faturaTipi === InvoiceTypes.Istisna && inp.gtip && !isValidGtip(inp.gtip)) {
        throw new Error(`GTIP 12 hane olmak zorunda: ${inp.gtip}`);
    }

    // Ertelenen vergi tutarlarını kesinleşen KDV üzerinden hesapla
    for (const tax of taxes) {
        if (tax.lazy === 'kdvTevkifat') {
            tax.amount = pct(kdvTutari, tax.rate);
            delete tax.lazy;
        }
    }

    const exported: Record<string, unknown> = {
        malHizmet: inp.malHizmet,
        miktar: inp.miktar,
        birim,
        birimFiyat: inp.birimFiyat,
        fiyat: round2(fiyat),
        iskontoArttm: iskontoTipi,
        iskontoOrani,
        iskontoTutari: round2(iskontoTutari),
        iskontoNedeni: inp.iskontoNedeni ?? '',
        malHizmetTutari: round2(malHizmetTutari),
        kdvOrani: inp.kdvOrani,
        kdvTutari: round2(kdvTutari),
        tevkifatKodu: tevkifatKodu ? (Number.isNaN(Number(tevkifatKodu)) ? tevkifatKodu : Number(tevkifatKodu)) : 0,
        ozelMatrahNedeni: ozelMatrahNedeni ? Number(ozelMatrahNedeni) : 0,
        ozelMatrahTutari: round2(ozelMatrahTutari),
        gtip: inp.gtip ?? '',
        ...exportTaxes(taxes),
    };

    return { export: exported, fiyat, iskontoTipi, iskontoTutari, malHizmetTutari, kdvTutari, taxes };
}

export interface BuiltDocument {
    payload: Record<string, unknown>;
    totals: Record<string, number>;
    uuid: string;
    isUpdate: boolean;
}

export function buildInvoice(inp: InvoiceInput): BuiltDocument {
    const faturaTipiKey = inp.faturaTipi ?? 'Satis';
    const faturaTipi = InvoiceTypes[faturaTipiKey];
    if (!faturaTipi) {
        throw new Error(`Geçersiz fatura tipi: ${faturaTipiKey}`);
    }

    const paraBirimi = resolveCurrency(inp.paraBirimi ?? 'TRY');
    const dovizKuru = inp.dovizKuru ?? 0;
    if (paraBirimi !== 'TRY' && !dovizKuru) {
        throw new Error('Kur bilgisi belirtilmedi (dovizKuru).');
    }

    if (inp.uuid) {
        assertValidUuid(inp.uuid);
    }
    const { tarih, saat } = defaultDateTime(inp.tarih, inp.saat);

    if (!inp.malHizmetListe?.length) {
        throw new Error('En az bir mal/hizmet satırı (malHizmetListe) gerekli.');
    }
    const items = inp.malHizmetListe.map(item => buildInvoiceItem(item, faturaTipi));

    // İade listesi yalnızca iade faturalarında gönderilir
    const iadeTable: Record<string, string>[] = [];
    if (faturaTipi === InvoiceTypes.Iade) {
        for (const iade of inp.iadeListe ?? []) {
            if (!isValidInvoiceNumber(iade.faturaNo)) {
                throw new Error(`Fatura numarası geçerli formatta değil: ${iade.faturaNo}`);
            }
            if (!isValidDate(iade.duzenlenmeTarihi)) {
                throw new Error(`İade fatura tarihi geçerli formatta değil: ${iade.duzenlenmeTarihi}`);
            }
            iadeTable.push({ faturaNo: iade.faturaNo, duzenlenmeTarihi: iade.duzenlenmeTarihi });
        }
    }

    // Toplamlar (InvoiceModel::calculateTotals portu)
    const allTaxes = items.flatMap(i => i.taxes);

    const malHizmetToplamTutari = sumRounded(items.map(i => i.fiyat));
    const matrah = sumRounded(items.map(i => i.malHizmetTutari));
    const hesaplananKdv = sumRounded(items.map(i => i.kdvTutari));

    const toplamIskonto = Math.abs(
        sumRounded(items.filter(i => i.iskontoTipi === 'İskonto').map(i => i.iskontoTutari)) -
            sumRounded(items.filter(i => i.iskontoTipi === 'Arttırım').map(i => i.iskontoTutari)),
    );

    const vergilerToplami =
        hesaplananKdv + sumRounded(allTaxes.filter(t => !Taxes[t.name].isStoppage).map(t => t.amount));

    const vergilerDahilToplamTutar = matrah + vergilerToplami;

    const odenecekTutar =
        vergilerDahilToplamTutar -
        sumRounded(allTaxes.filter(t => Taxes[t.name].isStoppage || Taxes[t.name].isWithholding).map(t => t.amount));

    const totals = {
        matrah: round2(matrah),
        malHizmetToplamTutari: round2(malHizmetToplamTutari),
        toplamIskonto: round2(toplamIskonto),
        hesaplananKdv: round2(hesaplananKdv),
        vergilerToplami: round2(vergilerToplami),
        vergilerDahilToplamTutar: round2(vergilerDahilToplamTutar),
        toplamMasraflar: 0,
        odenecekTutar: round2(odenecekTutar),
    };

    // Export + keyMap (InvoiceModel::keyMap portu)
    const payload: Record<string, unknown> = {
        faturaUuid: inp.uuid ?? '',
        belgeNumarasi: inp.belgeNumarasi ?? '',
        faturaTarihi: tarih,
        saat,
        paraBirimi,
        dovzTLkur: dovizKuru,
        faturaTipi,
        hangiTip: inp.hangiTip ?? Types.eArsivFatura,
        vknTckn: inp.vknTckn,
        siparisNumarasi: inp.siparisNumarasi ?? '',
        siparisTarihi: inp.siparisTarihi ?? '',
        irsaliyeNumarasi: inp.irsaliyeNumarasi ?? '',
        irsaliyeTarihi: inp.irsaliyeTarihi ?? '',
        fisNo: inp.fisNo ?? '',
        fisTarihi: inp.fisTarihi ?? '',
        fisSaati: inp.fisSaati ?? '',
        fisTipi: inp.fisTipi ?? '',
        zRaporNo: inp.zRaporNo ?? '',
        okcSeriNo: inp.okcSeriNo ?? '',
        aliciUnvan: inp.aliciUnvan ?? '',
        aliciAdi: inp.aliciAdi ?? '',
        aliciSoyadi: inp.aliciSoyadi ?? '',
        bulvarcaddesokak: inp.adres ?? '',
        binaAdi: inp.binaAdi ?? '',
        binaNo: inp.binaNo ?? '',
        kapiNo: inp.kapiNo ?? '',
        kasabaKoy: inp.kasabaKoy ?? '',
        mahalleSemtIlce: inp.mahalleSemtIlce ?? '',
        sehir: inp.sehir ?? '',
        ulke: inp.ulke ?? '',
        postaKodu: inp.postaKodu ?? '',
        tel: inp.tel ?? '',
        fax: inp.fax ?? '',
        eposta: inp.eposta ?? '',
        websitesi: inp.websitesi ?? '',
        vergiDairesi: inp.vergiDairesi ?? '',
        iadeTable,
        malHizmetTable: items.map(i => i.export),
        not: inp.not ?? '',
        ...totals,
        malhizmetToplamTutari: totals.malHizmetToplamTutari,
        hesaplanankdv: totals.hesaplananKdv,
    };
    delete payload.malHizmetToplamTutari;
    delete payload.hesaplananKdv;

    return { payload, totals, uuid: inp.uuid ?? '', isUpdate: !!inp.belgeNumarasi };
}

/* ================================== e-Müstahsil ==================================== */

export interface ProducerReceiptItemInput {
    malHizmet: string;
    miktar: number;
    birimFiyat: number;
    birim?: string;
    malHizmetTutari?: number;
    gvStopajOrani?: number;
    vergiler?: TaxInput[];
}

export interface ProducerReceiptInput {
    vknTckn: string;
    aliciAdi: string;
    aliciSoyadi: string;
    uuid?: string;
    belgeNumarasi?: string;
    tarih?: string;
    saat?: string;
    sehir?: string;
    websitesi?: string;
    not?: string;
    teslimTarihi?: string;
    malHizmetListe: ProducerReceiptItemInput[];
}

function buildProducerReceiptItem(inp: ProducerReceiptItemInput) {
    const birim = resolveUnit(inp.birim ?? 'Adet');
    const malHizmetTutari = inp.malHizmetTutari || inp.miktar * inp.birimFiyat;
    const gvStopajOrani = inp.gvStopajOrani ?? 0;

    const taxes: ResolvedTax[] = [];
    const addTax = (name: TaxName, rate: number, amount = 0) => {
        let lazy: ResolvedTax['lazy'];
        if (!amount) {
            if (name === 'BorsaTescil') {
                lazy = 'borsaTescil';
            } else {
                amount = pct(malHizmetTutari, rate);
            }
        }
        const existing = taxes.findIndex(t => t.name === name);
        const entry: ResolvedTax = { name, rate, amount, vat: 0, lazy };
        if (existing >= 0) {
            taxes[existing] = entry;
        } else {
            taxes.push(entry);
        }
    };

    // GVStopaj her zaman eklenir (ProducerReceiptItemModel constructor portu)
    addTax('GVStopaj', gvStopajOrani);

    for (const t of inp.vergiler ?? []) {
        addTax(resolveTax(t.vergi), t.oran, t.tutar ?? 0);
    }

    // Borsa Tescil: diğer vergiler düşüldükten sonraki tutar üzerinden hesaplanır
    for (const tax of taxes) {
        if (tax.lazy === 'borsaTescil') {
            const otherTotal = taxes.filter(t => t.name !== 'BorsaTescil').reduce((acc, t) => acc + t.amount, 0);
            tax.amount = pct(malHizmetTutari - otherTotal, tax.rate);
            delete tax.lazy;
        }
    }

    const exported: Record<string, unknown> = {
        malHizmet: inp.malHizmet,
        miktar: inp.miktar,
        birim,
        birimFiyat: inp.birimFiyat,
        malHizmetTutari: round2(malHizmetTutari),
        gvStopajOrani,
        ...exportTaxes(taxes, true),
    };

    return { export: exported, malHizmetTutari, taxes };
}

export function buildProducerReceipt(inp: ProducerReceiptInput): BuiltDocument {
    if (inp.uuid) {
        assertValidUuid(inp.uuid);
    }
    const { tarih, saat } = defaultDateTime(inp.tarih, inp.saat);
    if (inp.teslimTarihi) {
        assertValidDate(inp.teslimTarihi, 'Teslim tarihi');
    }
    if (!inp.malHizmetListe?.length) {
        throw new Error('En az bir mal/hizmet satırı (malHizmetListe) gerekli.');
    }

    const items = inp.malHizmetListe.map(buildProducerReceiptItem);
    const allTaxes = items.flatMap(i => i.taxes);

    const malHizmetToplamTutari = sumRounded(items.map(i => i.malHizmetTutari));
    const vergilerDahilToplamTutar = malHizmetToplamTutari;
    const odenecekTutar = vergilerDahilToplamTutar - sumRounded(allTaxes.map(t => t.amount));

    const totals = {
        malHizmetToplamTutari: round2(malHizmetToplamTutari),
        vergilerDahilToplamTutar: round2(vergilerDahilToplamTutar),
        odenecekTutar: round2(odenecekTutar),
    };

    const payload: Record<string, unknown> = {
        uuid: inp.uuid ?? '',
        belgeNumarasi: inp.belgeNumarasi ?? '',
        tarih,
        saat,
        vknTckn: inp.vknTckn,
        aliciAdi: inp.aliciAdi,
        aliciSoyadi: inp.aliciSoyadi,
        sehir: inp.sehir ?? '',
        websitesi: inp.websitesi ?? '',
        not: inp.not ?? '',
        teslimTarih: inp.teslimTarihi ?? '',
        mustahsilTable: items.map(i => i.export),
        malhizmetToplamTutari: totals.malHizmetToplamTutari,
        vergilerDahilToplamTutar: totals.vergilerDahilToplamTutar,
        odenecekTutar: totals.odenecekTutar,
    };

    return { payload, totals, uuid: inp.uuid ?? '', isUpdate: !!inp.belgeNumarasi };
}

/* ===================================== e-SMM ======================================= */

export interface SelfEmployedReceiptItemInput {
    neIcinAlindigi: string;
    brutUcret: number;
    kdvOrani: number;
    gvStopajOrani?: number;
    netUcret?: number;
    kdvTevkifatOrani?: number;
    netAlinan?: number;
}

export interface SelfEmployedReceiptInput {
    vknTckn: string;
    uuid?: string;
    belgeNumarasi?: string;
    tarih?: string;
    saat?: string;
    paraBirimi?: string;
    dovizKuru?: number;
    aliciUnvan?: string;
    aliciAdi?: string;
    aliciSoyadi?: string;
    adres?: string;
    binaAdi?: string;
    binaNo?: string;
    kapiNo?: string;
    kasabaKoy?: string;
    mahalleSemtIlce?: string;
    sehir?: string;
    ulke?: string;
    postaKodu?: string;
    vergiDairesi?: string;
    aciklama?: string;
    kdvTahakkukIcin?: boolean;
    malHizmetListe: SelfEmployedReceiptItemInput[];
}

function buildSelfEmployedReceiptItem(inp: SelfEmployedReceiptItemInput) {
    assertKdvRate(inp.kdvOrani);

    const gvStopajOrani = inp.gvStopajOrani ?? 0;
    const kdvTevkifatOrani = inp.kdvTevkifatOrani ?? 0;

    const gvStopajTutari = pct(inp.brutUcret, gvStopajOrani);
    const netUcret = inp.netUcret || inp.brutUcret - gvStopajTutari;
    const kdvTutari = pct(inp.brutUcret, inp.kdvOrani);
    const kdvTevkifatTutari = pct(kdvTutari, kdvTevkifatOrani);
    const netAlinan = inp.netAlinan || netUcret + kdvTutari - kdvTevkifatTutari;

    const exported: Record<string, unknown> = {
        neIcinAlindigi: inp.neIcinAlindigi,
        brutUcret: round2(inp.brutUcret),
        netUcret: round2(netUcret),
        gvStopajTutari: round2(gvStopajTutari),
        kdvTutari: round2(kdvTutari),
        kdvTevkifatTutari: round2(kdvTevkifatTutari),
        netAlinan: round2(netAlinan),
        stopaj: gvStopajOrani,
        kdv: inp.kdvOrani,
        kdvTevkifatOrani,
    };

    return { export: exported, brutUcret: inp.brutUcret, gvStopajTutari, netUcret, kdvTutari, kdvTevkifatTutari, netAlinan };
}

export function buildSelfEmployedReceipt(inp: SelfEmployedReceiptInput): BuiltDocument {
    const paraBirimi = resolveCurrency(inp.paraBirimi ?? 'TRY');
    const dovizKuru = inp.dovizKuru ?? 0;
    if (paraBirimi !== 'TRY' && !dovizKuru) {
        throw new Error('Kur bilgisi belirtilmedi (dovizKuru).');
    }
    if (inp.uuid) {
        assertValidUuid(inp.uuid);
    }
    const { tarih, saat } = defaultDateTime(inp.tarih, inp.saat);
    if (!inp.malHizmetListe?.length) {
        throw new Error('En az bir hizmet satırı (malHizmetListe) gerekli.');
    }

    const items = inp.malHizmetListe.map(buildSelfEmployedReceiptItem);

    const brutUcret = sumRounded(items.map(i => i.brutUcret));
    const gvStopajTutari = sumRounded(items.map(i => i.gvStopajTutari));
    const netUcretTutari = sumRounded(items.map(i => i.netUcret));
    const kdvTutari = sumRounded(items.map(i => i.kdvTutari));
    const kdvTevkifatTutari = sumRounded(items.map(i => i.kdvTevkifatTutari));
    const netAlinanToplam = sumRounded(items.map(i => i.netAlinan));
    const tahsilEdilenKdv = kdvTutari - kdvTevkifatTutari;

    const totals = {
        brutUcret: round2(brutUcret),
        netUcretTutari: round2(netUcretTutari),
        gvStopajTutari: round2(gvStopajTutari),
        kdvTutari: round2(kdvTutari),
        kdvTevkifatTutari: round2(kdvTevkifatTutari),
        tahsilEdilenKdv: round2(tahsilEdilenKdv),
        netAlinanToplam: round2(netAlinanToplam),
    };

    // Export + keyMap (SelfEmployedReceiptModel::keyMap portu)
    const payload: Record<string, unknown> = {
        ettn: inp.uuid ?? '',
        belgeNumarasi: inp.belgeNumarasi ?? '',
        tarih,
        saat,
        vknTckn: inp.vknTckn,
        paraBirimi,
        kur: dovizKuru,
        unvan: inp.aliciUnvan ?? '',
        adi: inp.aliciAdi ?? '',
        soyadi: inp.aliciSoyadi ?? '',
        bulvarCaddeSokak: inp.adres ?? '',
        binaAdi: inp.binaAdi ?? '',
        binaNo: inp.binaNo ?? '',
        kapiNo: inp.kapiNo ?? '',
        kasabaKoy: inp.kasabaKoy ?? '',
        mahalleSemtIlce: inp.mahalleSemtIlce ?? '',
        sehir: inp.sehir ?? '',
        ulke: inp.ulke ?? '',
        postaKodu: inp.postaKodu ?? '',
        vergiDairesi: inp.vergiDairesi ?? '',
        aciklama: inp.aciklama ?? '',
        kdvTahakkukIcin: inp.kdvTahakkukIcin ?? false,
        serbestTable: items.map(i => i.export),
        brtUcret: totals.brutUcret,
        netUcretTtr: totals.netUcretTutari,
        gvStpjTtari: totals.gvStopajTutari,
        kdvTtri: totals.kdvTutari,
        kdvTvkftTtri: totals.kdvTevkifatTutari,
        thsilEdilenKdv: totals.tahsilEdilenKdv,
        netAlinanToplam: totals.netAlinanToplam,
        xxx: 0,
    };

    return { payload, totals, uuid: inp.uuid ?? '', isUpdate: !!inp.belgeNumarasi };
}
