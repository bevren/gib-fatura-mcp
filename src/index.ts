#!/usr/bin/env node
/**
 * fatura-mcp — GİB e-Arşiv portal (e-Fatura, e-Müstahsil, e-SMM) MCP sunucusu.
 *
 * mlevent/fatura PHP paketinin MCP aracı olarak TypeScript portu.
 */

import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';

import {
    Currencies,
    DocumentTypes,
    InvoiceTypes,
    ObjectionMethods,
    OzelMatrahReasons,
    Taxes,
    TevkifatCodes,
    Units,
} from './enums.js';
import { GibClient } from './gib.js';
import { buildInvoice, buildProducerReceipt, buildSelfEmployedReceipt } from './models.js';

/* --------------------------- Oturum (tüm araçlar için ortak) ------------------------ */

const gib = new GibClient();

/* ------------------------------------ Yardımcılar ---------------------------------- */

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

function ok(data: unknown): ToolResult {
    const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    return { content: [{ type: 'text', text }] };
}

async function run(fn: () => Promise<unknown> | unknown): Promise<ToolResult> {
    try {
        return ok(await fn());
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        return { content: [{ type: 'text', text: `Hata: ${message}` }], isError: true };
    }
}

/* --------------------------------- Ortak zod şemaları ------------------------------- */

const dateSchema = z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$/, 'Tarih dd/MM/yyyy formatında olmalı')
    .describe('Tarih, dd/MM/yyyy formatında (ör. 15/07/2026)');

const uuidSchema = z.string().uuid().describe('Belgeye ait UUID (ETTN)');

const docTypeSchema = z
    .enum(['FATURA', 'MUSTAHSIL', 'SMM'])
    .default('FATURA')
    .describe('Belge türü: FATURA (e-Fatura), MUSTAHSIL (e-Müstahsil Makbuzu), SMM (Serbest Meslek Makbuzu)');

const taxInputSchema = z
    .object({
        vergi: z.string().describe('Vergi adı (ör. Damga, GVStopaj, KDVTevkifat) veya vergi kodu (ör. 1047, 0003)'),
        oran: z.number().describe('Vergi oranı (%)'),
        tutar: z.number().optional().describe('Vergi tutarı; verilmezse otomatik hesaplanır'),
        kdvTutari: z.number().optional().describe("Verginin KDV tutarı; verilmezse otomatik hesaplanır"),
    })
    .describe('Öğeye eklenecek ek vergi');

const invoiceItemSchema = z.object({
    malHizmet: z.string().min(1).describe('Mal/hizmet adı'),
    miktar: z.number().positive().describe('Miktar'),
    birimFiyat: z.number().describe('Birim fiyat'),
    kdvOrani: z.number().describe('KDV oranı: 0, 1, 8, 10, 18 veya 20'),
    birim: z.string().default('Adet').describe('Birim adı (Adet, Kgm, Ton, M3, Saat, Gun...) veya GİB kodu (C62, KGM...)'),
    iskontoTipi: z.enum(['İskonto', 'Arttırım']).default('İskonto'),
    iskontoOrani: z.number().default(0).describe('İskonto/arttırım oranı (%)'),
    iskontoTutari: z.number().default(0).describe('İskonto tutarı; verilmezse orandan hesaplanır'),
    iskontoNedeni: z.string().default(''),
    tevkifatKodu: z.union([z.number(), z.string()]).optional().describe('Tevkifat kodu (yalnızca faturaTipi=Tevkifat; ör. 613). Liste için gib_get_reference_data'),
    ozelMatrahNedeni: z.union([z.number(), z.string()]).optional().describe('Özel matrah nedeni kodu (yalnızca faturaTipi=OzelMatrah; ör. 805)'),
    ozelMatrahTutari: z.number().default(0).describe('Özel matrah tutarı (yalnızca faturaTipi=OzelMatrah)'),
    gtip: z.string().default('').describe('12 haneli GTİP kodu (yalnızca faturaTipi=Istisna)'),
    vergiler: z.array(taxInputSchema).default([]).describe('Öğeye eklenecek ek vergiler'),
});

const invoiceSchema = z.object({
    vknTckn: z.string().min(10).max(11).describe('Alıcı Vergi Kimlik No (10 hane) veya TC Kimlik No (11 hane)'),
    faturaTipi: z
        .enum(Object.keys(InvoiceTypes) as [string, ...string[]])
        .default('Satis')
        .describe('Fatura tipi: Satis, Iade, Tevkifat, Istisna, OzelMatrah, IhracKayitli, KonaklamaVergisi'),
    uuid: z.string().uuid().optional().describe('Belge UUID — yalnızca mevcut taslağı güncellerken belgeNumarasi ile birlikte verin'),
    belgeNumarasi: z.string().optional().describe('Belge numarası — yalnızca mevcut taslağı güncellerken uuid ile birlikte verin'),
    tarih: dateSchema.optional().describe('Fatura tarihi dd/MM/yyyy; verilmezse bugün'),
    saat: z.string().regex(/^\d{2}:\d{2}:\d{2}$/).optional().describe('Fatura saati HH:mm:ss; verilmezse şu an'),
    paraBirimi: z.string().default('TRY').describe('Para birimi kodu (TRY, USD, EUR...)'),
    dovizKuru: z.number().default(0).describe('Döviz kuru; paraBirimi TRY değilse zorunlu'),
    aliciAdi: z.string().default(''),
    aliciSoyadi: z.string().default(''),
    aliciUnvan: z.string().default('').describe('Alıcı şirket ünvanı (şirketse)'),
    vergiDairesi: z.string().default(''),
    mahalleSemtIlce: z.string().default(''),
    sehir: z.string().default(''),
    ulke: z.string().default('Türkiye'),
    adres: z.string().default('').describe('Bulvar/cadde/sokak'),
    binaAdi: z.string().default(''),
    binaNo: z.string().default(''),
    kapiNo: z.string().default(''),
    kasabaKoy: z.string().default(''),
    postaKodu: z.string().default(''),
    tel: z.string().default(''),
    fax: z.string().default(''),
    eposta: z.string().default(''),
    websitesi: z.string().default(''),
    siparisNumarasi: z.string().default(''),
    siparisTarihi: z.string().default(''),
    irsaliyeNumarasi: z.string().default(''),
    irsaliyeTarihi: z.string().default(''),
    fisNo: z.string().default(''),
    fisTarihi: z.string().default(''),
    fisSaati: z.string().default(''),
    fisTipi: z.string().default(''),
    zRaporNo: z.string().default(''),
    okcSeriNo: z.string().default(''),
    not: z.string().default('').describe('Belge notu'),
    malHizmetListe: z.array(invoiceItemSchema).min(1).describe('Fatura kalemleri'),
    iadeListe: z
        .array(
            z.object({
                faturaNo: z.string().describe('İadeye konu fatura numarası (GIB + 13 karakter)'),
                duzenlenmeTarihi: dateSchema,
            }),
        )
        .default([])
        .describe('İadeye konu faturalar (yalnızca faturaTipi=Iade)'),
});

const producerReceiptSchema = z.object({
    vknTckn: z.string().min(10).max(11),
    aliciAdi: z.string().min(1),
    aliciSoyadi: z.string().min(1),
    uuid: z.string().uuid().optional().describe('Yalnızca güncelleme için belgeNumarasi ile birlikte'),
    belgeNumarasi: z.string().optional(),
    tarih: dateSchema.optional(),
    saat: z.string().regex(/^\d{2}:\d{2}:\d{2}$/).optional(),
    sehir: z.string().default(''),
    websitesi: z.string().default(''),
    not: z.string().default(''),
    teslimTarihi: dateSchema.optional(),
    malHizmetListe: z
        .array(
            z.object({
                malHizmet: z.string().min(1),
                miktar: z.number().positive(),
                birimFiyat: z.number(),
                birim: z.string().default('Adet'),
                gvStopajOrani: z.number().default(0).describe('Gelir vergisi stopaj oranı (%)'),
                vergiler: z.array(taxInputSchema).default([]).describe('Ek vergiler (ör. SGKPrim, BorsaTescil)'),
            }),
        )
        .min(1),
});

const smmSchema = z.object({
    vknTckn: z.string().min(10).max(11),
    uuid: z.string().uuid().optional().describe('Yalnızca güncelleme için belgeNumarasi ile birlikte'),
    belgeNumarasi: z.string().optional(),
    tarih: dateSchema.optional(),
    saat: z.string().regex(/^\d{2}:\d{2}:\d{2}$/).optional(),
    paraBirimi: z.string().default('TRY'),
    dovizKuru: z.number().default(0),
    aliciAdi: z.string().default(''),
    aliciSoyadi: z.string().default(''),
    aliciUnvan: z.string().default(''),
    adres: z.string().default(''),
    binaAdi: z.string().default(''),
    binaNo: z.string().default(''),
    kapiNo: z.string().default(''),
    kasabaKoy: z.string().default(''),
    mahalleSemtIlce: z.string().default(''),
    sehir: z.string().default(''),
    ulke: z.string().default('Türkiye'),
    postaKodu: z.string().default(''),
    vergiDairesi: z.string().default(''),
    aciklama: z.string().default(''),
    kdvTahakkukIcin: z.boolean().default(false),
    malHizmetListe: z
        .array(
            z.object({
                neIcinAlindigi: z.string().min(1).describe('Hizmetin ne için alındığı (ör. Dava Vekilliği)'),
                brutUcret: z.number().describe('Brüt ücret'),
                kdvOrani: z.number().describe('KDV oranı: 0, 1, 8, 10, 18 veya 20'),
                gvStopajOrani: z.number().default(0).describe('Gelir vergisi stopaj oranı (%)'),
                kdvTevkifatOrani: z.number().default(0).describe('KDV tevkifat oranı (%)'),
            }),
        )
        .min(1),
});

const listFilterFields = {
    startDate: dateSchema,
    endDate: dateSchema,
    onlySigned: z.boolean().default(false).describe('Yalnızca imzalanmış (onaylanmış) belgeler'),
    onlyUnsigned: z.boolean().default(false).describe('Yalnızca imzalanmamış belgeler'),
    onlyDeleted: z.boolean().default(false).describe('Yalnızca silinmiş belgeler'),
    belgeTuru: z.enum(['FATURA', 'MUSTAHSIL', 'SMM']).optional().describe('Belge türüne göre filtrele'),
    recipientName: z.string().optional().describe('Alıcı adına göre filtrele (içerme, harf duyarsız)'),
    recipientId: z.string().optional().describe('Alıcı VKN/TCKN değerine göre filtrele'),
    documentId: z.string().optional().describe('Belge numarasına göre filtrele'),
    ettn: z.string().optional().describe('UUID (ETTN) değerine göre filtrele'),
    limit: z.number().int().positive().optional().describe('Sonuç limiti'),
    offset: z.number().int().min(0).default(0),
    sortAsc: z.boolean().default(false).describe('true: önce ilk kayıtlar; false (varsayılan): önce son kayıtlar'),
};

/* ------------------------------------- MCP Sunucu ---------------------------------- */

function createServer(): McpServer {
    const server = new McpServer(
        { name: 'fatura-mcp', version: '1.0.0' },
        { capabilities: { tools: {} } },
    );

    /* --------------------------------- Oturum araçları ------------------------------- */

    server.registerTool(
        'gib_login',
        {
            title: 'GİB Girişi',
            description:
                'GİB e-Arşiv portala giriş yapar ve oturum tokenı alır. testMode=true ve kullanıcı adı verilmezse otomatik olarak yeni bir test hesabı alınır. Gerçek kullanıcı bilgilerini muhasebecinizden veya GİB İnteraktif Vergi Dairesi\'nden edinebilirsiniz.',
            inputSchema: z.object({
                username: z.string().optional().describe('e-Arşiv portal kullanıcı kodu'),
                password: z.string().optional().describe('e-Arşiv portal parolası'),
                testMode: z.boolean().default(false).describe('true: earsivportaltest.efatura.gov.tr (test portalı) kullanılır'),
            }),
        },
        async ({ username, password, testMode }) =>
            run(async () => {
                gib.testMode = testMode;
                let user = username;
                let pass = password;
                if (testMode && (!user || !pass)) {
                    const testCreds = await gib.getTestCredentials();
                    user = testCreds.username;
                    pass = testCreds.password;
                }
                if (!user || !pass) {
                    throw new Error('Kullanıcı adı ve parola gerekli (ya da testMode=true kullanın).');
                }
                const token = await gib.login(user, pass);
                return {
                    message: 'Giriş başarılı.',
                    testMode,
                    username: user,
                    ...(testMode ? { password: pass } : {}),
                    token,
                };
            }),
    );

    server.registerTool(
        'gib_set_token',
        {
            title: 'Token Tanımla',
            description: 'Daha önce alınmış bir oturum tokenını tanımlar; token süresi dolana kadar login olmadan işlem yapılabilir.',
            inputSchema: z.object({
                token: z.string().min(1),
                testMode: z.boolean().default(false),
            }),
        },
        async ({ token, testMode }) =>
            run(() => {
                gib.testMode = testMode;
                gib.token = token;
                return 'Token tanımlandı.';
            }),
    );

    server.registerTool(
        'gib_logout',
        {
            title: 'GİB Çıkışı',
            description: 'GİB e-Arşiv portal oturumunu sonlandırır.',
            inputSchema: z.object({}),
        },
        async () =>
            run(async () => {
                await gib.logout();
                return 'Oturum sonlandırıldı.';
            }),
    );

    server.registerTool(
        'gib_session_info',
        {
            title: 'Oturum Bilgisi',
            description: 'Mevcut oturum durumunu (token, kullanıcı, test modu) gösterir.',
            inputSchema: z.object({}),
        },
        async () =>
            run(() => ({
                loggedIn: gib.isLoggedIn,
                testMode: gib.testMode,
                username: gib.username,
                token: gib.token,
            })),
    );

    /* -------------------------------- Belge oluşturma -------------------------------- */

    server.registerTool(
        'gib_create_invoice',
        {
            title: 'e-Fatura Taslağı Oluştur',
            description:
                'GİB e-Arşiv portalda e-Fatura taslağı oluşturur (Satış, İade, Tevkifat, İstisna, Özel Matrah). Tutar, iskonto, KDV ve vergi toplamları otomatik hesaplanır. uuid + belgeNumarasi birlikte verilirse portaldaki mevcut belge güncellenir. Belge taslak olarak kaydedilir; imzalanana kadar mali değeri yoktur.',
            inputSchema: invoiceSchema,
        },
        async (input) =>
            run(async () => {
                const built = buildInvoice(input as never);
                const result = await gib.createDraft('FATURA', built.payload, built.isUpdate);
                return {
                    message: result.message,
                    uuid: result.uuid,
                    totals: built.totals,
                    uyari: result.uuid
                        ? undefined
                        : 'Belge oluşturuldu ancak UUID (ETTN) doğrulanamadı; gib_list_documents ile kontrol edin.',
                };
            }),
    );

    server.registerTool(
        'gib_create_producer_receipt',
        {
            title: 'e-Müstahsil Makbuzu Oluştur',
            description:
                'GİB e-Arşiv portalda e-Müstahsil makbuzu taslağı oluşturur. GV stopajı ve toplamlar otomatik hesaplanır.',
            inputSchema: producerReceiptSchema,
        },
        async (input) =>
            run(async () => {
                const built = buildProducerReceipt(input as never);
                const result = await gib.createDraft('MUSTAHSIL', built.payload, built.isUpdate);
                return { message: result.message, uuid: result.uuid, totals: built.totals };
            }),
    );

    server.registerTool(
        'gib_create_self_employed_receipt',
        {
            title: 'e-SMM Oluştur',
            description:
                'GİB e-Arşiv portalda Serbest Meslek Makbuzu (e-SMM) taslağı oluşturur. Stopaj, KDV, tevkifat ve net tutarlar otomatik hesaplanır.',
            inputSchema: smmSchema,
        },
        async (input) =>
            run(async () => {
                const built = buildSelfEmployedReceipt(input as never);
                const result = await gib.createDraft('SMM', built.payload, built.isUpdate);
                return { message: result.message, uuid: result.uuid, totals: built.totals };
            }),
    );

    /* -------------------------------- Belge listeleme -------------------------------- */

    server.registerTool(
        'gib_list_documents',
        {
            title: 'Düzenlenen Belgeleri Listele',
            description:
                'Belirtilen tarih aralığında düzenlenen belgeleri (taslak + imzalı) listeler. Onay durumu, belge türü, alıcı adı/VKN, belge no ve ETTN filtreleri uygulanabilir.',
            inputSchema: z.object(listFilterFields),
        },
        async ({ startDate, endDate, ...filters }) =>
            run(async () => {
                const rows = await gib.getAll(startDate, endDate, filters);
                return { rowCount: rows.length, documents: rows };
            }),
    );

    server.registerTool(
        'gib_list_documents_issued_to_me',
        {
            title: 'Adıma Düzenlenen Belgeleri Listele',
            description:
                'Belirtilen tarih aralığında adınıza düzenlenen belgeleri listeler. (Not: GİB tarafında bu servis zaman zaman stabil çalışmayabiliyor.)',
            inputSchema: z.object(listFilterFields),
        },
        async ({ startDate, endDate, ...filters }) =>
            run(async () => {
                const rows = await gib.getAllIssuedToMe(startDate, endDate, filters);
                return { rowCount: rows.length, documents: rows };
            }),
    );

    server.registerTool(
        'gib_get_document',
        {
            title: 'Belge Detayı',
            description: 'Portalda kayıtlı bir belgenin detaylarını UUID (ETTN) ile getirir.',
            inputSchema: z.object({ uuid: uuidSchema, belgeTuru: docTypeSchema }),
        },
        async ({ uuid, belgeTuru }) => run(() => gib.getDocument(belgeTuru, uuid)),
    );

    server.registerTool(
        'gib_get_last_document',
        {
            title: 'Son Belge',
            description: 'Portalda en son oluşturulan belgenin detaylarını getirir (varsayılan olarak son 1 yıl içinde arar).',
            inputSchema: z.object({
                belgeTuru: docTypeSchema,
                recipientId: z.string().optional().describe('Yalnızca bu alıcı VKN/TCKN için ara'),
            }),
        },
        async ({ belgeTuru, recipientId }) =>
            run(async () => (await gib.getLastDocument(belgeTuru, recipientId)) ?? 'Belge bulunamadı.'),
    );

    server.registerTool(
        'gib_get_document_html',
        {
            title: 'Belge HTML Çıktısı',
            description: 'Portalda kayıtlı belgenin HTML çıktısını getirir.',
            inputSchema: z.object({
                uuid: uuidSchema,
                signed: z.boolean().default(true).describe('true: onaylanmış, false: onaylanmamış belge görünümü'),
            }),
        },
        async ({ uuid, signed }) => run(() => gib.getHtml(uuid, signed)),
    );

    server.registerTool(
        'gib_get_download_url',
        {
            title: 'Belge İndirme Adresi',
            description:
                'Belgenin zip indirme adresini üretir. Not: Bu adrese yalnızca tokenın oluşturulduğu IP adresinden erişilebilir; farklı IP için gib_save_document_to_disk kullanın.',
            inputSchema: z.object({
                uuid: uuidSchema,
                belgeTuru: docTypeSchema,
                signed: z.boolean().default(true),
            }),
        },
        async ({ uuid, belgeTuru, signed }) => run(() => gib.getDownloadURL(belgeTuru, uuid, signed)),
    );

    server.registerTool(
        'gib_save_document_to_disk',
        {
            title: 'Belgeyi Diske Kaydet',
            description: 'Portalda kayıtlı belgeyi zip olarak indirir ve diske kaydeder; kaydedilen dosyanın tam yolunu döndürür.',
            inputSchema: z.object({
                uuid: uuidSchema,
                belgeTuru: docTypeSchema,
                dirName: z.string().optional().describe('Kayıt klasörü; verilmezse çalışma dizini'),
                fileName: z.string().optional().describe('Dosya adı (uzantısız); verilmezse UUID'),
                signed: z.boolean().default(true),
            }),
        },
        async ({ uuid, belgeTuru, dirName, fileName, signed }) =>
            run(() => gib.saveToDisk(belgeTuru, uuid, dirName, fileName, signed)),
    );

    /* ----------------------------- Belge silme / imzalama ---------------------------- */

    server.registerTool(
        'gib_delete_drafts',
        {
            title: 'Taslak Belgeleri Sil',
            description: 'İmzalanmamış taslak belgeleri siler. Silinecek belgelerin UUID (ETTN) listesi verilmelidir.',
            inputSchema: z.object({
                uuids: z.array(uuidSchema).min(1),
                belgeTuru: docTypeSchema,
                reason: z.string().default('Hatalı İşlem').describe('Silme nedeni'),
            }),
        },
        async ({ uuids, belgeTuru, reason }) =>
            run(async () => {
                const count = await gib.deleteDrafts(belgeTuru, uuids, reason);
                return `${count} adet belge silindi.`;
            }),
    );

    server.registerTool(
        'gib_start_sms_verification',
        {
            title: 'SMS Doğrulaması Başlat',
            description:
                'Belge imzalamak için SMS doğrulaması başlatır: portalda kayıtlı GSM numarasına doğrulama kodu gönderilir ve imzalama adımında kullanılacak Operasyon ID (oid) döndürülür. SMS doğrulama test hesaplarıyla çalışmaz.',
            inputSchema: z.object({}),
        },
        async () => run(() => gib.startSmsVerification()),
    );

    server.registerTool(
        'gib_complete_sms_verification',
        {
            title: 'Belgeleri İmzala (SMS Doğrulama)',
            description:
                '☢️ DİKKAT: Belge imzalama, faturanın/makbuzun resmen kesilmesi işlemidir ve vergi sisteminde mali veri oluşturur. İmzalanan belge değiştirilemez ve silinemez. SMS ile gelen kod, gib_start_sms_verification\'dan alınan oid ve imzalanacak belgelerin UUID listesi gönderilmelidir.',
            inputSchema: z.object({
                code: z.string().min(1).describe('SMS ile gelen doğrulama kodu'),
                oid: z.string().min(1).describe('gib_start_sms_verification tarafından döndürülen Operasyon ID'),
                uuids: z.array(uuidSchema).min(1).describe('İmzalanacak belgelerin UUID (ETTN) listesi'),
                belgeTuru: docTypeSchema,
            }),
        },
        async ({ code, oid, uuids, belgeTuru }) =>
            run(async () => {
                const count = await gib.completeSmsVerification(code, oid, uuids, belgeTuru);
                return `${count} adet belge onaylandı (imzalandı).`;
            }),
    );

    /* ------------------------------ İptal/İtiraz talepleri --------------------------- */

    server.registerTool(
        'gib_cancellation_request',
        {
            title: 'İptal Talebi Oluştur',
            description: 'İmzalanmış bir belge için iptal talebi oluşturur.',
            inputSchema: z.object({
                uuid: uuidSchema,
                belgeTuru: docTypeSchema,
                explanation: z.string().min(1).describe('Talep açıklaması (ör. Hatalı İşlem)'),
            }),
        },
        async ({ uuid, belgeTuru, explanation }) => run(() => gib.cancellationRequest(belgeTuru, uuid, explanation)),
    );

    server.registerTool(
        'gib_objection_request',
        {
            title: 'İtiraz Talebi Oluştur',
            description: 'İmzalanmış bir belge için itiraz talebi oluşturur.',
            inputSchema: z.object({
                uuid: uuidSchema,
                belgeTuru: docTypeSchema,
                objectionMethod: z
                    .enum(Object.keys(ObjectionMethods) as [string, ...string[]])
                    .describe('İtiraz yöntemi: Noter, TaahhutluMektup, Telgraf, Kep'),
                documentId: z.string().min(1).describe('Referans belge numarası (ör. GIB2020000000218)'),
                documentDate: dateSchema.describe('Referans belge tarihi'),
                explanation: z.string().min(1),
            }),
        },
        async ({ uuid, belgeTuru, objectionMethod, documentId, documentDate, explanation }) =>
            run(() =>
                gib.objectionRequest(belgeTuru, uuid, objectionMethod as never, documentId, documentDate, explanation),
            ),
    );

    server.registerTool(
        'gib_get_requests',
        {
            title: 'İptal/İtiraz Taleplerini Listele',
            description: 'Belirtilen tarih aralığındaki iptal/itiraz taleplerini listeler.',
            inputSchema: z.object({ startDate: dateSchema, endDate: dateSchema }),
        },
        async ({ startDate, endDate }) => run(() => gib.getRequests(startDate, endDate)),
    );

    /* ------------------------------ Kullanıcı ve mükellef ---------------------------- */

    server.registerTool(
        'gib_get_user_data',
        {
            title: 'GİB Profil Bilgileri',
            description: 'Portalda kayıtlı kullanıcı (mükellef) profil bilgilerini getirir.',
            inputSchema: z.object({}),
        },
        async () => run(() => gib.getUserData()),
    );

    server.registerTool(
        'gib_update_user_data',
        {
            title: 'GİB Profil Bilgilerini Güncelle',
            description:
                'Portalda kayıtlı kullanıcı profil bilgilerini günceller. Önce mevcut bilgiler okunur, verilen alanlar üzerine yazılır ve kaydedilir.',
            inputSchema: z.object({
                fields: z
                    .record(z.string(), z.string())
                    .describe(
                        'Güncellenecek alanlar. Geçerli anahtarlar: vknTckn, unvan, ad, soyad, cadde, apartmanAdi, apartmanNo, kapiNo, kasaba, ilce, il, postaKodu, ulke, telNo, faksNo, ePostaAdresi, webSitesiAdresi, vergiDairesi, sicilNo, isMerkezi, mersisNo',
                    ),
            }),
        },
        async ({ fields }) =>
            run(async () => {
                const current = await gib.getUserData();
                const merged = { ...current, ...fields };
                await gib.updateUserData(merged);
                return { message: 'Bilgiler güncellendi.', userData: merged };
            }),
    );

    server.registerTool(
        'gib_get_recipient_data',
        {
            title: 'Mükellef Sorgula',
            description:
                'TC Kimlik No veya Vergi Kimlik No ile mükellef bilgilerini (ünvan, ad, soyad, vergi dairesi) sorgular. Fatura kesmeden önce VKN doğrulamak için kullanılabilir. Test ortamında sonuç boş döner.',
            inputSchema: z.object({
                vknTckn: z.string().min(10).max(11).describe('Vergi Kimlik No (10 hane) veya TC Kimlik No (11 hane)'),
            }),
        },
        async ({ vknTckn }) => run(() => gib.getRecipientData(vknTckn)),
    );

    /* ----------------------------------- Referans verisi ----------------------------- */

    server.registerTool(
        'gib_get_reference_data',
        {
            title: 'Referans Verileri',
            description:
                'Belge oluştururken kullanılan sabit listeleri döndürür: birimler, vergiler, KDV tevkifat kodları, özel matrah nedenleri, fatura tipleri, para birimleri, itiraz yöntemleri.',
            inputSchema: z.object({
                kind: z.enum([
                    'birimler',
                    'vergiler',
                    'tevkifat_kodlari',
                    'ozel_matrah_nedenleri',
                    'fatura_tipleri',
                    'para_birimleri',
                    'itiraz_yontemleri',
                    'belge_turleri',
                ]),
            }),
        },
        async ({ kind }) =>
            run(() => {
                switch (kind) {
                    case 'birimler':
                        return Units;
                    case 'vergiler':
                        return Taxes;
                    case 'tevkifat_kodlari':
                        return TevkifatCodes;
                    case 'ozel_matrah_nedenleri':
                        return OzelMatrahReasons;
                    case 'fatura_tipleri':
                        return InvoiceTypes;
                    case 'para_birimleri':
                        return Currencies;
                    case 'itiraz_yontemleri':
                        return ObjectionMethods;
                    case 'belge_turleri':
                        return DocumentTypes;
                }
            }),
    );

    return server;
}

serveStdio(() => createServer(), {
    onerror: error => console.error('[fatura-mcp]', error),
});

console.error('[fatura-mcp] GİB e-Arşiv MCP sunucusu stdio üzerinde çalışıyor.');
