/**
 * Yardımcı fonksiyonlar — mlevent/fatura Utils/Helpers.php + FormatValidator.php portu.
 */

/** PHP amount_format karşılığı: 2 haneye yuvarlama. */
export function round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** PHP percentage karşılığı. */
export function pct(amount: number, rate: number): number {
    return (amount * rate) / 100;
}

/** Her elemanı 2 haneye yuvarlayıp toplar (array_column_sum_with_amount_format karşılığı). */
export function sumRounded(values: number[]): number {
    return values.reduce((acc, v) => acc + round2(v), 0);
}

/** Europe/Istanbul saat dilimine göre dd/MM/yyyy. */
export function currentDate(offsetMs = 0): string {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(new Date(Date.now() + offsetMs));
}

/** Europe/Istanbul saat dilimine göre HH:mm:ss. */
export function currentTime(): string {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).format(new Date());
}

/* ------------------------------------ Validators ----------------------------------- */

const PATTERNS = {
    invoiceNumber: /^(GIB)[a-zA-Z0-9]{13}$/,
    gtipCode: /^[0-9]{12}$/,
    date: /(0[1-9]|1[0-9]|2[0-9]|3(0|1))\/(0[1-9]|1[0-2])\/\d{4}/,
    time: /^(?:2[0-3]|[01][0-9]):[0-5][0-9]:[0-5][0-9]$/,
    uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
};

export const isValidInvoiceNumber = (v: string) => PATTERNS.invoiceNumber.test(v);
export const isValidGtip = (v: string) => PATTERNS.gtipCode.test(v);
export const isValidDate = (v: string) => PATTERNS.date.test(v);
export const isValidTime = (v: string) => PATTERNS.time.test(v);
export const isValidUuid = (v: string) => PATTERNS.uuid.test(v);

export function assertValidDate(value: string, label = 'Tarih'): void {
    if (!isValidDate(value)) {
        throw new Error(`${label} geçerli formatta değil (beklenen: dd/MM/yyyy): ${value}`);
    }
}

export function assertValidUuid(value: string): void {
    if (!isValidUuid(value)) {
        throw new Error(`Uuid doğrulanamadı: ${value}`);
    }
}
