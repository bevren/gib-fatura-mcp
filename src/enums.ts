/**
 * GİB e-Arşiv enum/sabit tanımları — mlevent/fatura (PHP) paketinin TypeScript portu.
 */

/* ---------------------------------- Belge Türleri ---------------------------------- */

export const DocumentTypes = {
    FATURA: 'FATURA',
    MUSTAHSIL: 'MÜSTAHSİL MAKBUZU',
    SMM: 'SERBEST MESLEK MAKBUZU',
} as const;

export type DocTypeKey = keyof typeof DocumentTypes;
export type DocTypeValue = (typeof DocumentTypes)[DocTypeKey];

/* ---------------------------------- Fatura Tipleri --------------------------------- */

export const InvoiceTypes = {
    Satis: 'SATIS',
    Iade: 'IADE',
    Tevkifat: 'TEVKIFAT',
    Istisna: 'ISTISNA',
    OzelMatrah: 'OZELMATRAH',
    IhracKayitli: 'IHRACKAYITLI',
    KonaklamaVergisi: 'KONAKLAMAVERGISI',
} as const;

export type InvoiceTypeKey = keyof typeof InvoiceTypes;
export type InvoiceTypeValue = (typeof InvoiceTypes)[InvoiceTypeKey];

/* ------------------------------------- hangiTip ------------------------------------ */

export const Types = {
    eArsivFatura: '5000/30000',
    eArsivDiger: 'Buyuk',
} as const;

/* --------------------------------- İtiraz Yöntemleri ------------------------------- */

export const ObjectionMethods = {
    Noter: 'NOTER',
    TaahhutluMektup: 'TAAHHUTLU_MEKTUP',
    Telgraf: 'TELGRAF',
    Kep: 'KEP',
} as const;

export type ObjectionMethodKey = keyof typeof ObjectionMethods;

/* ------------------------------------- Vergiler ------------------------------------ */

export interface TaxDef {
    code: string;
    alias: string;
    hasVat: boolean;
    isStoppage: boolean;
    isWithholding: boolean;
}

export const Taxes = {
    BankaMuameleleri: { code: '0021', alias: 'Banka Muameleleri Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    KKDFKesintisi: { code: '0061', alias: 'KKDF Kesintisi', hasVat: true, isStoppage: false, isWithholding: false },
    OTV1Liste: { code: '0071', alias: 'ÖTV 1. Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV2Liste: { code: '9077', alias: 'ÖTV 2. Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV3Liste: { code: '0073', alias: 'ÖTV 3. Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV4Liste: { code: '0074', alias: 'ÖTV 4. Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV3AListe: { code: '0075', alias: 'ÖTV 3A Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV3BListe: { code: '0076', alias: 'ÖTV 3B Liste', hasVat: true, isStoppage: false, isWithholding: false },
    OTV3CListe: { code: '0077', alias: 'ÖTV 3C Liste', hasVat: true, isStoppage: false, isWithholding: false },
    Damga: { code: '1047', alias: 'Damga Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    Damga5035: { code: '1048', alias: '5035 Sayılı Kanuna Göre Damga Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    OzelIletisim: { code: '4080', alias: 'Özel İletişim Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    OzelIletisim5035: { code: '4081', alias: '5035 Sayılı Kanuna Göre Özel İletişim Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    KDVTevkifat: { code: '9015', alias: 'KDV Tevkifat', hasVat: false, isStoppage: true, isWithholding: true },
    BSMV4961: { code: '9021', alias: 'Banka ve Sigorta Muameleleri Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    BorsaTescil: { code: '8001', alias: 'Borsa Tescil Ücreti', hasVat: false, isStoppage: false, isWithholding: false },
    EnerjiFonu: { code: '8002', alias: 'Enerji Fonu', hasVat: true, isStoppage: false, isWithholding: false },
    ElkHavagazTuketim: { code: '4071', alias: 'Elektrik Havagaz Tüketim Vergisi', hasVat: true, isStoppage: false, isWithholding: false },
    TRTPayi: { code: '8004', alias: 'TRT Payı', hasVat: true, isStoppage: false, isWithholding: false },
    ElkTuketim: { code: '8005', alias: 'Elektrik Tüketim Vergisi', hasVat: true, isStoppage: false, isWithholding: false },
    TKKullanim: { code: '8006', alias: 'TK Kullanım', hasVat: false, isStoppage: false, isWithholding: false },
    TKRuhsat: { code: '8007', alias: 'TK Ruhsat', hasVat: false, isStoppage: false, isWithholding: false },
    CevreTemizlik: { code: '8008', alias: 'Çevre Temizlik Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    GVStopaj: { code: '0003', alias: 'Gelir Vergisi Stopajı', hasVat: false, isStoppage: true, isWithholding: false },
    KVStopaj: { code: '0011', alias: 'Kurumlar Vergisi Stopajı', hasVat: false, isStoppage: true, isWithholding: false },
    MeraFonu: { code: '9040', alias: 'Mera Fonu', hasVat: false, isStoppage: true, isWithholding: false },
    OTV1ListeTevkifat: { code: '4171', alias: 'ÖTV 1. Liste Tevkifat', hasVat: true, isStoppage: false, isWithholding: true },
    BelOdHalRusum: { code: '9944', alias: 'Belediyelere Ödenen Hal Rüsumu', hasVat: true, isStoppage: false, isWithholding: false },
    Konaklama: { code: '0059', alias: 'Konaklama Vergisi', hasVat: false, isStoppage: false, isWithholding: false },
    SGKPrim: { code: 'SGK_PRIM', alias: 'SGK Prim Kesintisi', hasVat: false, isStoppage: true, isWithholding: false },
} as const satisfies Record<string, TaxDef>;

export type TaxName = keyof typeof Taxes;

/** Vergi adı ("Damga") veya kodu ("1047") ile vergi bulur. */
export function resolveTax(nameOrCode: string): TaxName {
    if (nameOrCode in Taxes) {
        return nameOrCode as TaxName;
    }
    const byCode = (Object.keys(Taxes) as TaxName[]).find(n => Taxes[n].code === nameOrCode);
    if (!byCode) {
        throw new Error(`Geçersiz vergi adı/kodu: ${nameOrCode}`);
    }
    return byCode;
}

/* ------------------------------- KDV Tevkifat Kodları ------------------------------ */

export const TevkifatCodes: Record<string, { rate: number; name: string }> = {
    '601': { rate: 40, name: 'Yapım İşleri ile Bu İşlerle Birlikte İfa Edilen Mühendislik-Mimarlık ve Etüt-Proje Hizmetleri [KDVGUT-(I/C-2.1.3.2.1)]' },
    '602': { rate: 90, name: 'Etüt, plan-proje, danışmanlık, denetim vb' },
    '603': { rate: 70, name: 'Makine, Teçhizat, Demirbaş ve Taşıtlara Ait Tadil, Bakım ve Onarım Hizmetleri [KDVGUT- (I/C-2.1.3.2.3)]' },
    '604': { rate: 50, name: 'Yemek servis hizmeti' },
    '605': { rate: 50, name: 'Organizasyon hizmeti' },
    '606': { rate: 90, name: 'İşgücü temin hizmetleri' },
    '607': { rate: 90, name: 'Özel güvenlik hizmeti' },
    '608': { rate: 90, name: 'Yapı denetim hizmetleri' },
    '609': { rate: 70, name: 'Fason Olarak Yaptırılan Tekstil ve Konfeksiyon İşleri, Çanta ve Ayakkabı Dikim İşleri ve Bu İşlere Aracılık Hizmetleri [KDVGUT-(I/C-2.1.3.2.7)]' },
    '610': { rate: 90, name: 'Turistik mağazalara verilen müşteri bulma/ götürme hizmetleri' },
    '611': { rate: 90, name: 'Spor kulüplerinin yayın, reklam ve isim hakkı gelirlerine konu işlemleri' },
    '612': { rate: 90, name: 'Temizlik Hizmeti [KDVGUT-(I/C-2.1.3.2.10)]' },
    '613': { rate: 90, name: 'Çevre, Bahçe ve Bakım Hizmetleri [KDVGUT-(I/C-2.1.3.2.11)]' },
    '614': { rate: 50, name: 'Servis taşımacıliğı' },
    '615': { rate: 70, name: 'Her Türlü Baskı ve Basım Hizmetleri [KDVGUT-(I/C-2.1.3.2.12)]' },
    '616': { rate: 50, name: 'Diğer Hizmetler [KDVGUT-(I/C-2.1.3.2.13)]' },
    '617': { rate: 70, name: 'Hurda metalden elde edilen külçe teslimleri' },
    '618': { rate: 70, name: 'Hurda Metalden Elde Edilenler Dışındaki Bakır, Çinko, Demir Çelik, Alüminyum ve Kurşun Külçe Teslimi [KDVGUT-(I/C-2.1.3.3.1)]' },
    '619': { rate: 70, name: 'Bakir, çinko ve alüminyum ürünlerinin teslimi' },
    '620': { rate: 70, name: 'istisnadan vazgeçenlerin hurda ve atık teslimi' },
    '621': { rate: 90, name: 'Metal, plastik, lastik, kauçuk, kâğit ve cam hurda ve atıklardan elde edilen hammadde teslimi' },
    '622': { rate: 90, name: 'Pamuk, tiftik, yün ve yapaği ile ham post ve deri teslimleri' },
    '623': { rate: 50, name: 'Ağaç ve orman ürünleri teslimi' },
    '624': { rate: 20, name: 'Yük Taşımacılığı Hizmeti [KDVGUT-(I/C-2.1.3.2.11)]' },
    '625': { rate: 30, name: 'Ticari Reklam Hizmetleri [KDVGUT-(I/C-2.1.3.2.15)]' },
    '626': { rate: 20, name: 'Diğer Teslimler [KDVGUT-(I/C-2.1.3.3.7.)]' },
    '627': { rate: 50, name: 'Demir-Çelik Ürünlerinin Teslimi [KDVGUT-(I/C-2.1.3.3.8)]' },
    '627-Ex': { rate: 40, name: 'Demir-Çelik Ürünlerinin Teslimi [KDVGUT-(I/C-2.1.3.3.8)] (01/11/2022 tarihi öncesi)' },
    '801': { rate: 100, name: '[Tam Tevkifat] Yapım İşleri ile Bu İşlerle Birlikte İfa Edilen Mühendislik-Mimarlık ve Etüt-Proje Hizmetleri[KDVGUT-(I/C-2.1.3.2.1)]' },
    '802': { rate: 100, name: '[Tam Tevkifat] Etüt, Plan-Proje, Danışmanlık, Denetim ve Benzeri Hizmetler[KDVGUT-(I/C-2.1.3.2.2)]' },
    '803': { rate: 100, name: '[Tam Tevkifat] Makine, Teçhizat, Demirbaş ve Taşıtlara Ait Tadil, Bakım ve Onarım Hizmetleri[KDVGUT- (I/C-2.1.3.2.3)]' },
    '804': { rate: 100, name: '[Tam Tevkifat] Yemek Servis Hizmeti[KDVGUT-(I/C-2.1.3.2.4)]' },
    '805': { rate: 100, name: '[Tam Tevkifat] Organizasyon Hizmeti[KDVGUT-(I/C-2.1.3.2.4)]' },
    '806': { rate: 100, name: '[Tam Tevkifat] İşgücü Temin Hizmetleri[KDVGUT-(I/C-2.1.3.2.5)]' },
    '807': { rate: 100, name: '[Tam Tevkifat] Özel Güvenlik Hizmeti[KDVGUT-(I/C-2.1.3.2.5)]' },
    '808': { rate: 100, name: '[Tam Tevkifat] Yapı Denetim Hizmetleri[KDVGUT-(I/C-2.1.3.2.6)]' },
    '809': { rate: 100, name: '[Tam Tevkifat] Fason Olarak Yaptırılan Tekstil ve Konfeksiyon İşleri, Çanta ve Ayakkabı Dikim İşleri ve Bu İşlere Aracılık Hizmetleri[KDVGUT-(I/C-2.1.3.2.7)]' },
    '810': { rate: 100, name: '[Tam Tevkifat] Turistik Mağazalara Verilen Müşteri Bulma/ Götürme Hizmetleri[KDVGUT-(I/C-2.1.3.2.8)]' },
    '811': { rate: 100, name: '[Tam Tevkifat] Spor Kulüplerinin Yayın, Reklâm ve İsim Hakkı Gelirlerine Konu İşlemleri[KDVGUT-(I/C-2.1.3.2.9)]' },
    '812': { rate: 100, name: '[Tam Tevkifat] Temizlik Hizmeti[KDVGUT-(I/C-2.1.3.2.10)]' },
    '813': { rate: 100, name: '[Tam Tevkifat] Çevreve Bahçe Bakım Hizmetleri[KDVGUT-(I/C-2.1.3.2.10)]' },
    '814': { rate: 100, name: '[Tam Tevkifat] Servis Taşımacılığı Hizmeti[KDVGUT-(I/C-2.1.3.2.11)]' },
    '815': { rate: 100, name: '[Tam Tevkifat] Her Türlü Baskı ve Basım Hizmetleri[KDVGUT-(I/C-2.1.3.2.12)]' },
    '816': { rate: 100, name: '[Tam Tevkifat] Hurda Metalden Elde Edilen Külçe Teslimleri[KDVGUT-(I/C-2.1.3.3.1)]' },
    '817': { rate: 100, name: '[Tam Tevkifat] Hurda Metalden Elde Edilenler Dışındaki Bakır, Çinko, Demir Çelik, Alüminyum ve Kurşun Külçe Teslimi [KDVGUT-(I/C-2.1.3.3.1)]' },
    '818': { rate: 100, name: '[Tam Tevkifat] Bakır, Çinko, Alüminyum ve Kurşun Ürünlerinin Teslimi[KDVGUT-(I/C-2.1.3.3.2)]' },
    '819': { rate: 100, name: '[Tam Tevkifat] İstisnadan Vazgeçenlerin Hurda ve Atık Teslimi[KDVGUT-(I/C-2.1.3.3.3)]' },
    '820': { rate: 100, name: '[Tam Tevkifat] Metal, Plastik, Lastik, Kauçuk, Kâğıt ve Cam Hurda ve Atıklardan Elde Edilen Hammadde Teslimi[KDVGUT-(I/C-2.1.3.3.4)]' },
    '821': { rate: 100, name: '[Tam Tevkifat] Pamuk, Tiftik, Yün ve Yapağı İle Ham Post ve Deri Teslimleri[KDVGUT-(I/C-2.1.3.3.5)]' },
    '822': { rate: 100, name: '[Tam Tevkifat] Ağaç ve Orman Ürünleri Teslimi[KDVGUT-(I/C-2.1.3.3.6)]' },
    '823': { rate: 100, name: '[Tam Tevkifat] Yük Taşımacılığı Hizmeti [KDVGUT-(I/C-2.1.3.2.11)]' },
    '824': { rate: 100, name: '[Tam Tevkifat] Ticari Reklam Hizmetleri [KDVGUT-(I/C-2.1.3.2.15)]' },
    '825': { rate: 100, name: '[Tam Tevkifat] Demir-Çelik Ürünlerinin Teslimi [KDVGUT-(I/C-2.1.3.3.8)]' },
};

/* ------------------------------- Özel Matrah Nedenleri ----------------------------- */

export const OzelMatrahReasons: Record<string, string> = {
    '801': 'Milli Piyango, Spor Toto vb. Oyunlar',
    '802': 'At yarışları ve diğer müşterek bahis ve talih oyunları',
    '803': 'Profesyonel Sanatçıların Yer Aldığı Gösteriler, Konserler, Profesyonel Sporcuların Katıldığı Sportif Faaliyetler, Maçlar, Yarışlar ve Yarışmalar',
    '804': 'Gümrük Depolarında ve Müzayede Mahallerinde Yapılan Satışla',
    '805': 'Altından Mamül veya Altın İçeren Ziynet Eşyaları İle Sikke Altınların Teslimi',
    '806': 'Tütün Mamülleri',
    '807': 'Muzır Neşriyat Kapsamındaki  Gazete, Dergi vb. Periyodik Yayınlar',
    '808': 'Gümüşten Mamul veya Gümüş İçeren Ziynet Eşyaları ile Sikke Gümüşlerin Teslimi',
    '809': 'Belediyeler taraf. yap. şehiriçi yolcu taşımacılığında kullanılan biletlerin ve kartların bayiler tarafından satışı',
    '810': 'Ön Ödemeli Elektronik Haberleşme Hizmetleri',
    '811': 'TŞOF Tarafından Araç Plakaları ile Sürücü Kurslarında Kullanılan Bir Kısım Evrakın Teslimi',
    '812': 'KDV Uygulanmadan Alınan İkinci El Motorlu Kara Taşıtı veya Taşınmaz Teslimi',
};

/* -------------------------------------- Birimler ----------------------------------- */

export const Units = {
    Gun: { code: 'DAY', alias: 'Gün' },
    Ay: { code: 'MON', alias: 'Ay' },
    Yil: { code: 'ANN', alias: 'Yıl' },
    Saat: { code: 'HUR', alias: 'Saat' },
    Dk: { code: 'D61', alias: 'Dakika' },
    Sn: { code: 'D62', alias: 'Saniye' },
    Adet: { code: 'C62', alias: 'Adet' },
    Pk: { code: 'PA', alias: 'Paket' },
    Kutu: { code: 'BX', alias: 'Kutu' },
    Mgm: { code: 'MGM', alias: 'Mg' },
    Grm: { code: 'GRM', alias: 'Gram' },
    Kgm: { code: 'KGM', alias: 'Kg' },
    Ltr: { code: 'LTR', alias: 'Lt' },
    Ton: { code: 'TNE', alias: 'Ton' },
    Nt: { code: 'NT', alias: 'Net Ton' },
    Gt: { code: 'GT', alias: 'Gross ton' },
    Mmt: { code: 'MMT', alias: 'Mm' },
    Cmt: { code: 'CMT', alias: 'Cm' },
    Mtr: { code: 'MTR', alias: 'M' },
    Ktm: { code: 'KTM', alias: 'Km' },
    Mlt: { code: 'MLT', alias: 'Ml' },
    Mm3: { code: 'MMQ', alias: 'Mm3' },
    Cm2: { code: 'CMK', alias: 'Cm2' },
    Cmq: { code: 'CMQ', alias: 'Cm3' },
    M2: { code: 'MTK', alias: 'M2' },
    M3: { code: 'MTQ', alias: 'M3' },
    Kjo: { code: 'KJO', alias: 'Kj' },
    Clt: { code: 'CLT', alias: 'Cl' },
    Ct: { code: 'CT', alias: 'Karat' },
    Kwh: { code: 'KWH', alias: 'Kwh' },
    Mwh: { code: 'MWH', alias: 'Mwh' },
    Cct: { code: 'CCT', alias: 'Ton Başına Taşıma Kapasitesi' },
    Gkj: { code: 'D30', alias: 'Brüt Kalori' },
    Klt: { code: 'D40', alias: '1000 Lt' },
    Lpa: { code: 'LPA', alias: 'Saf Alkol Lt' },
    Kgm2: { code: 'B32', alias: 'Kg M2' },
    Ncl: { code: 'NCL', alias: 'Hücre Adet' },
    Pr: { code: 'PR', alias: 'Çift' },
    Kmt: { code: 'R9', alias: '1000 M3' },
    Set: { code: 'SET', alias: 'Set' },
    T3: { code: 'T3', alias: '1000 Adet' },
    Scm: { code: 'Q37', alias: 'Scm' },
    Ncm: { code: 'Q39', alias: 'Ncm' },
    Mmbtu: { code: 'J39', alias: 'Mmbtu' },
    Cm3: { code: 'G52', alias: 'Cm³' },
    Dzn: { code: 'DZN', alias: 'Düzine' },
    Dm2: { code: 'DMK', alias: 'Dm2' },
    Dmt: { code: 'DMT', alias: 'Dm' },
    Har: { code: 'HAR', alias: 'Ha' },
    Lm: { code: 'LM', alias: 'Metretül (LM)' },
} as const;

export type UnitName = keyof typeof Units;

/** Birim adı ("Adet") veya GİB kodu ("C62") ile birim kodunu döndürür. */
export function resolveUnit(nameOrCode: string): string {
    if (nameOrCode in Units) {
        return Units[nameOrCode as UnitName].code;
    }
    const codes = Object.values(Units).map(u => u.code as string);
    if (codes.includes(nameOrCode)) {
        return nameOrCode;
    }
    throw new Error(`Geçersiz birim: ${nameOrCode}`);
}

/* ------------------------------------ Para Birimleri ------------------------------- */

export const Currencies = [
    'AFN', 'DZD', 'ARS', 'AWG', 'AUD', 'AZM', 'BSD', 'BHD', 'THB', 'PAB', 'BBD', 'BYR', 'BZD', 'BMD',
    'VEB', 'BOB', 'BGN', 'BRL', 'BND', 'BIF', 'CAD', 'CVE', 'KYD', 'GHC', 'XAF', 'XPF', 'CLP', 'COP',
    'KMF', 'NIO', 'CRC', 'CUP', 'CYP', 'CZK', 'DKK', 'GMD', 'MKD', 'AED', 'DJF', 'STD', 'DOP', 'VND',
    'AMD', 'XCD', 'EGP', 'SVC', 'ETB', 'EUR', 'FKP', 'FJD', 'HUF', 'CDF', 'GIP', 'XAU', 'HTG', 'PYG',
    'GNF', 'GYD', 'HKD', 'UAH', 'ISK', 'INR', 'IQD', 'IRR', 'JMD', 'JOD', 'KES', 'PGK', 'LAK', 'EEK',
    'HRK', 'KWD', 'MWK', 'AOA', 'MMK', 'GEL', 'LVL', 'LBP', 'ALL', 'HNL', 'SLL', 'ROL', 'LRD', 'LYD',
    'SZL', 'LTL', 'LSL', 'MGF', 'MYR', 'MTL', 'TMM', 'MUR', 'MZM', 'MXN', 'MDL', 'MAD', 'NGN', 'ERN',
    'NAD', 'NPR', 'ANG', 'YUM', 'ILS', 'TWD', 'NZD', 'KPW', 'NOK', 'BTN', 'PEN', 'MRO', 'TOP', 'PKR',
    'XPD', 'MOP', 'UYU', 'PHP', 'XPT', 'GBP', 'BWP', 'QAR', 'GTQ', 'ZAR', 'OMR', 'KHR', 'MVR', 'RON',
    'IDR', 'RUB', 'RWF', 'SAR', 'XDR', 'SCR', 'XAG', 'SGD', 'SKK', 'SBD', 'SOS', 'LKR', 'KGS', 'TJS',
    'SHP', 'SDD', 'SRG', 'SEK', 'CHF', 'SYP', 'BDT', 'WST', 'TZS', 'KZT', 'SIT', 'TTD', 'MNT', 'TND',
    'TRY', 'UGX', 'USD', 'UZS', 'VUV', 'KRW', 'YER', 'JPY', 'CNY', 'ZWD', 'PLN',
] as const;

export function resolveCurrency(code: string): string {
    const upper = code.toUpperCase();
    if (!(Currencies as readonly string[]).includes(upper)) {
        throw new Error(`Geçersiz para birimi: ${code}`);
    }
    return upper;
}
