/**
 * GİB e-Arşiv portal API istemcisi — mlevent/fatura Gib.php + Client.php portu.
 */

import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { DocumentTypes, DocTypeKey, ObjectionMethods, ObjectionMethodKey, Types } from './enums.js';
import { assertValidDate, assertValidUuid, currentDate } from './helpers.js';

const API = {
    gateways: {
        prod: 'https://earsivportal.efatura.gov.tr',
        test: 'https://earsivportaltest.efatura.gov.tr',
    },
    paths: {
        esign: '/earsiv-services/esign',
        login: '/earsiv-services/assos-login',
        dispatch: '/earsiv-services/dispatch',
        download: '/earsiv-services/download',
    },
} as const;

const BROWSER_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Safari/537.36';

export class GibApiError extends Error {
    constructor(
        message: string,
        public readonly response?: unknown,
    ) {
        super(message);
        this.name = 'GibApiError';
    }
}

export interface ListFilters {
    onlySigned?: boolean;
    onlyUnsigned?: boolean;
    onlyDeleted?: boolean;
    belgeTuru?: DocTypeKey;
    recipientName?: string;
    recipientId?: string;
    documentId?: string;
    ettn?: string;
    limit?: number;
    offset?: number;
    sortAsc?: boolean;
}

type Row = Record<string, unknown>;

export class GibClient {
    testMode = false;
    username: string | null = null;
    password: string | null = null;
    token: string | null = null;

    get isLoggedIn(): boolean {
        return !!this.token;
    }

    private gateway(path: keyof typeof API.paths): string {
        return (this.testMode ? API.gateways.test : API.gateways.prod) + API.paths[path];
    }

    /** Client.php portu: form-urlencoded POST + hata kontrolü. */
    private async post(url: string, parameters: Record<string, string>): Promise<Record<string, any>> {
        let request: Response;
        try {
            request = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'User-Agent': BROWSER_UA,
                },
                body: new URLSearchParams(parameters).toString(),
                signal: AbortSignal.timeout(30_000),
            });
        } catch (e) {
            throw new GibApiError(`GİB isteği başarısız oldu: ${e instanceof Error ? e.message : String(e)}`);
        }

        let response: Record<string, any> | null = null;
        try {
            const body = await request.text();
            const parsed = JSON.parse(body);
            if (parsed && typeof parsed === 'object') {
                response = parsed;
            }
        } catch {
            // JSON değilse aşağıda hata fırlatılır
        }

        if (!response || response.error !== undefined || response.data?.hata) {
            throw new GibApiError(
                `İstek başarısız oldu (HTTP ${request.status}). Yanıt: ${JSON.stringify(response ?? null).slice(0, 2000)}`,
                response,
            );
        }
        return response;
    }

    /** Gib::setParams portu. */
    private async dispatch(cmd: string, pageName: string, payload: unknown = {}): Promise<Record<string, any>> {
        this.requireToken();
        return this.post(this.gateway('dispatch'), {
            callid: randomUUID(),
            token: this.token!,
            cmd,
            pageName,
            jp: JSON.stringify(payload ?? {}),
        });
    }

    private requireToken(): void {
        if (!this.token) {
            throw new GibApiError('Oturum yok. Önce gib_login aracıyla giriş yapın (veya gib_set_token ile token tanımlayın).');
        }
    }

    /* --------------------------------- Oturum işlemleri -------------------------------- */

    async getTestCredentials(): Promise<{ username: string; password: string }> {
        const response = await this.post(this.gateway('esign'), {
            assoscmd: 'kullaniciOner',
            rtype: 'json',
        });
        if (!response.userid) {
            throw new GibApiError('Şu anda sistemdeki tüm test hesapları kullanılıyor.');
        }
        return { username: String(response.userid), password: '1' };
    }

    async login(username: string, password: string): Promise<string> {
        this.username = username;
        this.password = password;

        const response = await this.post(this.gateway('login'), {
            assoscmd: this.testMode ? 'login' : 'anologin',
            userid: username,
            sifre: password,
            sifre2: password,
            parola: password,
        });
        if (!response.token) {
            throw new GibApiError('Giriş başarısız: token alınamadı.', response);
        }
        this.token = String(response.token);
        return this.token;
    }

    async logout(): Promise<void> {
        this.requireToken();
        await this.post(this.gateway('login'), {
            assoscmd: 'logout',
            token: this.token!,
        });
        this.token = null;
        this.username = null;
        this.password = null;
    }

    /* -------------------------------- Kullanıcı/Mükellef ------------------------------- */

    async getRecipientData(taxOrTrId: string): Promise<unknown> {
        const response = await this.dispatch('SICIL_VEYA_MERNISTEN_BILGILERI_GETIR', 'RG_BASITFATURA', {
            vknTcknn: taxOrTrId,
        });
        return response.data;
    }

    async getUserData(): Promise<Record<string, unknown>> {
        const response = await this.dispatch('EARSIV_PORTAL_KULLANICI_BILGILERI_GETIR', 'RG_KULLANICI');
        return response.data;
    }

    async updateUserData(userData: Record<string, unknown>): Promise<boolean> {
        const response = await this.dispatch('EARSIV_PORTAL_KULLANICI_BILGILERI_KAYDET', 'RG_KULLANICI', userData);
        return !!response.data;
    }

    async getPhoneNumber(): Promise<string | null> {
        const response = await this.dispatch('EARSIV_PORTAL_TELEFONNO_SORGULA', 'RG_BASITTASLAKLAR');
        return response.data?.telefon ?? null;
    }

    /* ---------------------------------- SMS ile imzalama ------------------------------- */

    async startSmsVerification(): Promise<{ oid: string; phoneNumber: string }> {
        const phoneNumber = await this.getPhoneNumber();
        if (!phoneNumber) {
            throw new GibApiError('Portalda kayıtlı GSM numarası bulunamadı.');
        }
        const response = await this.dispatch('EARSIV_PORTAL_SMSSIFRE_GONDER', 'RG_SMSONAY', {
            CEPTEL: phoneNumber,
            KCEPTEL: false,
            TIP: '',
        });
        const oid = response.data?.oid;
        if (!oid) {
            throw new GibApiError('SMS doğrulama başlatılamadı: Operasyon ID alınamadı.', response);
        }
        return { oid: String(oid), phoneNumber };
    }

    async completeSmsVerification(code: string, oid: string, documents: string[], docType: DocTypeKey): Promise<number> {
        documents.forEach(assertValidUuid);
        const setToSign = documents.map(uuid => ({
            belgeTuru: DocumentTypes[docType],
            ettn: uuid,
        }));
        const response = await this.dispatch('0lhozfib5410mp', 'RG_SMSONAY', {
            DATA: setToSign,
            SIFRE: code,
            OID: oid,
            OPR: 1,
        });
        if (response.data?.sonuc !== '1') {
            throw new GibApiError('Belgeler onaylanamadı.', response);
        }
        return documents.length;
    }

    /* ---------------------------------- Belge işlemleri -------------------------------- */

    async createDraft(
        docType: DocTypeKey,
        payload: Record<string, unknown>,
        isUpdate: boolean,
    ): Promise<{ message: string; uuid: string | null }> {
        const data = { ...payload };

        if (!isUpdate) {
            delete data.uuid;
            delete data.faturaUuid;
            delete data.ettn;
        }

        const [cmd, pageName] = {
            FATURA: ['EARSIV_PORTAL_FATURA_OLUSTUR', 'RG_BASITFATURA'],
            MUSTAHSIL: ['EARSIV_PORTAL_MUSTAHSIL_OLUSTUR', 'RG_MUSTAHSIL'],
            SMM: ['EARSIV_PORTAL_SERBEST_MESLEK_MAKBUZU_OLUSTUR', 'RG_SERBEST'],
        }[docType];

        const response = await this.dispatch(cmd, pageName, data);
        const message = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);

        if (!message.includes('başarıyla')) {
            throw new GibApiError(message, response);
        }

        let uuid: string | null = isUpdate ? String(data.uuid ?? data.faturaUuid ?? data.ettn ?? '') || null : null;
        if (!isUpdate) {
            uuid = await this.resolveCreatedDraftUuid(docType, data.vknTckn ? String(data.vknTckn) : undefined);
        }
        return { message, uuid };
    }

    private async resolveCreatedDraftUuid(docType: DocTypeKey, recipientId?: string): Promise<string | null> {
        try {
            // PHP portundaki gibi son 1 dakika içinde oluşturulan belgeye bakılır
            const lastDocument = await this.getLastDocument(docType, recipientId, -60_000);
            if (!lastDocument) {
                return null;
            }
            const key = { FATURA: 'faturaUuid', MUSTAHSIL: 'uuid', SMM: 'ettn' }[docType];
            return (lastDocument as Row)[key] ? String((lastDocument as Row)[key]) : null;
        } catch {
            return null;
        }
    }

    async getLastDocument(docType: DocTypeKey, recipientId?: string, fromOffsetMs = -365 * 24 * 3600 * 1000): Promise<unknown> {
        const rows = await this.getAll(currentDate(fromOffsetMs), currentDate(), {
            belgeTuru: docType,
            recipientId,
        });
        if (!rows.length) {
            return null;
        }
        // GİB liste sırası güvenilir değil; en yüksek belge numarası en son belgedir
        const last = rows.reduce((a, b) =>
            String(b.belgeNumarasi ?? '') > String(a.belgeNumarasi ?? '') ? b : a,
        );
        return this.getDocument(docType, String(last.ettn));
    }

    async getDocument(docType: DocTypeKey, uuid: string): Promise<unknown> {
        assertValidUuid(uuid);
        const [cmd, pageName] = {
            FATURA: ['EARSIV_PORTAL_FATURA_GETIR', 'RG_TASLAKLAR'],
            MUSTAHSIL: ['EARSIV_PORTAL_MUSTAHSIL_GETIR', 'RG_MUSTAHSIL'],
            SMM: ['EARSIV_PORTAL_SERBEST_MESLEK_GETIR', 'RG_SERBEST'],
        }[docType];

        const response = await this.dispatch(cmd, pageName, { ettn: uuid });
        return response.data;
    }

    async deleteDrafts(docType: DocTypeKey, uuids: string[], reason = 'Hatalı İşlem'): Promise<number> {
        uuids.forEach(assertValidUuid);
        const setToDelete = uuids.map(uuid => ({
            belgeTuru: DocumentTypes[docType],
            ettn: uuid,
        }));
        const response = await this.dispatch('EARSIV_PORTAL_FATURA_SIL', 'RG_TASLAKLAR', {
            silinecekler: setToDelete,
            aciklama: reason,
        });
        const match = /(\d+)/.exec(String(response.data ?? ''));
        if (!match) {
            throw new GibApiError(
                `Silme işlemi doğrulanamadı: ${JSON.stringify(response.data)}. ` +
                    'GİB portalı taslak silmeyi zaman zaman reddedebiliyor; portal üzerinden manuel silmeyi deneyin.',
                response,
            );
        }
        return parseInt(match[1], 10);
    }

    async getHtml(uuid: string, signed = true): Promise<string> {
        assertValidUuid(uuid);
        const response = await this.dispatch('EARSIV_PORTAL_FATURA_GOSTER', 'RG_TASLAKLAR', {
            ettn: uuid,
            onayDurumu: signed ? 'Onaylandı' : 'Onaylanmadı',
        });
        return String(response.data);
    }

    getDownloadURL(docType: DocTypeKey, uuid: string, signed = true): string {
        this.requireToken();
        assertValidUuid(uuid);
        const query = new URLSearchParams({
            token: this.token!,
            ettn: uuid,
            onayDurumu: signed ? 'Onaylandı' : 'Onaylanmadı',
            belgeTip: DocumentTypes[docType],
            cmd: 'EARSIV_PORTAL_BELGE_INDIR',
        });
        return `${this.gateway('download')}?${query.toString()}`;
    }

    async saveToDisk(docType: DocTypeKey, uuid: string, dirName?: string, fileName?: string, signed = true): Promise<string> {
        const url = this.getDownloadURL(docType, uuid, signed);
        const response = await fetch(url, {
            headers: { 'User-Agent': BROWSER_UA },
            signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) {
            throw new GibApiError(`Belge indirilemedi (HTTP ${response.status}).`);
        }
        const buffer = Buffer.from(await response.arrayBuffer());
        // İndirme adresi hata durumunda JSON/HTML dönebilir; zip imzasını doğrula
        if (buffer.length < 4 || buffer.toString('latin1', 0, 2) !== 'PK') {
            throw new GibApiError(
                `İndirilen içerik zip değil. Token'ın oluşturulduğu IP dışından erişim olabilir. Yanıt: ${buffer.toString('utf8').slice(0, 500)}`,
            );
        }
        const fullPath = resolve(join(dirName ?? '.', `${fileName ?? uuid}.zip`));
        await writeFile(fullPath, buffer);
        return fullPath;
    }

    /* -------------------------------- İptal/İtiraz talepleri --------------------------- */

    async cancellationRequest(docType: DocTypeKey, uuid: string, explanation: string): Promise<string> {
        assertValidUuid(uuid);
        const response = await this.dispatch('EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR', 'RG_TASLAKLAR', {
            ettn: uuid,
            onayDurumu: 'Onaylandı',
            belgeTuru: DocumentTypes[docType],
            talepAciklama: explanation,
        });
        return String(response.data);
    }

    async objectionRequest(
        docType: DocTypeKey,
        uuid: string,
        objectionMethod: ObjectionMethodKey,
        documentId: string,
        documentDate: string,
        explanation: string,
    ): Promise<string> {
        assertValidUuid(uuid);
        assertValidDate(documentDate, 'Referans belge tarihi');
        const response = await this.dispatch('EARSIV_PORTAL_ITIRAZ_TALEBI_OLUSTUR', 'RG_TASLAKLAR', {
            ettn: uuid,
            onayDurumu: 'Onaylandı',
            belgeTuru: DocumentTypes[docType],
            itirazYontemi: ObjectionMethods[objectionMethod],
            referansBelgeId: documentId,
            referansBelgeTarihi: documentDate,
            talepAciklama: explanation,
        });
        return String(response.data);
    }

    async getRequests(startDate: string, endDate: string): Promise<unknown> {
        assertValidDate(startDate, 'Başlangıç tarihi');
        assertValidDate(endDate, 'Bitiş tarihi');
        const response = await this.dispatch(
            'EARSIV_PORTAL_GELEN_IPTAL_ITIRAZ_TALEPLERINI_GETIR',
            'RG_IPTALITIRAZTASLAKLAR',
            { baslangic: startDate, bitis: endDate },
        );
        return response.data;
    }

    /* ---------------------------------- Belge listeleme -------------------------------- */

    async getAll(startDate: string, endDate: string, filters: ListFilters = {}): Promise<Row[]> {
        assertValidDate(startDate, 'Başlangıç tarihi');
        assertValidDate(endDate, 'Bitiş tarihi');
        const response = await this.dispatch('EARSIV_PORTAL_TASLAKLARI_GETIR', 'RG_TASLAKLAR', {
            baslangic: startDate,
            bitis: endDate,
            hangiTip: this.testMode ? Types.eArsivDiger : Types.eArsivFatura,
        });
        return this.filterDocuments(response.data, filters);
    }

    async getAllIssuedToMe(startDate: string, endDate: string, filters: ListFilters = {}, hourlySearch = 'NONE'): Promise<Row[]> {
        assertValidDate(startDate, 'Başlangıç tarihi');
        assertValidDate(endDate, 'Bitiş tarihi');
        const response = await this.dispatch('EARSIV_PORTAL_ADIMA_KESILEN_BELGELERI_GETIR', 'RG_ALICI_TASLAKLAR', {
            baslangic: startDate,
            bitis: endDate,
            hourlySearchInterval: hourlySearch,
        });
        return this.filterDocuments(response.data, filters);
    }

    /** Gib::filterDocuments portu (tam eşleşme veya harf duyarsız içerme). */
    private filterDocuments(documents: unknown, filters: ListFilters): Row[] {
        if (!Array.isArray(documents)) {
            return [];
        }
        let rows = documents as Row[];

        const conditions: Record<string, string> = {};
        if (filters.onlySigned) conditions.onayDurumu = 'Onaylandı';
        if (filters.onlyUnsigned) conditions.onayDurumu = 'Onaylanmadı';
        if (filters.onlyDeleted) conditions.onayDurumu = 'Silinmiş';
        if (filters.belgeTuru) conditions.belgeTuru = DocumentTypes[filters.belgeTuru];
        if (filters.recipientName) conditions.aliciUnvanAdSoyad = filters.recipientName;
        if (filters.recipientId) conditions.aliciVknTckn = filters.recipientId;
        if (filters.documentId) conditions.belgeNumarasi = filters.documentId;
        if (filters.ettn) conditions.ettn = filters.ettn;

        for (const [key, val] of Object.entries(conditions)) {
            rows = rows.filter(row => {
                const cell = row[key];
                if (cell === undefined || cell === null) {
                    return false;
                }
                const cellStr = String(cell);
                return (
                    cellStr === val ||
                    cellStr.toLocaleLowerCase('tr').includes(val.toLocaleLowerCase('tr'))
                );
            });
        }

        // Varsayılan: önce son kayıtlar (sortDesc)
        if (!filters.sortAsc) {
            rows = [...rows].reverse();
        }
        if (filters.limit) {
            rows = rows.slice(filters.offset ?? 0, (filters.offset ?? 0) + filters.limit);
        }
        return rows;
    }
}
