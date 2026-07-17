/**
 * MCP el sıkışması ve araç listesi smoke testi — sunucuyu stdio üzerinde başlatıp
 * initialize + tools/list + (oturumsuz) tools/call akışını doğrular.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const child = spawn('npx', ['tsx', 'src/index.ts'], {
    cwd: process.cwd(),
    shell: true,
    stdio: ['pipe', 'pipe', 'pipe'],
});

const rl = createInterface({ input: child.stdout });
const pending = new Map<number, (msg: any) => void>();

rl.on('line', line => {
    try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
            pending.get(msg.id)!(msg);
            pending.delete(msg.id);
        }
    } catch {
        /* sunucu log satırları */
    }
});

let nextId = 1;
function request(method: string, params: unknown): Promise<any> {
    const id = nextId++;
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return new Promise((resolve, reject) => {
        pending.set(id, resolve);
        setTimeout(() => reject(new Error(`timeout: ${method}`)), 15000);
    });
}
function notify(method: string, params: unknown = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
}

let failed = 0;
const check = (cond: boolean, label: string) => {
    if (!cond) failed++;
    console.log(`${cond ? 'PASS' : 'FAIL'} ${label}`);
};

try {
    const init = await request('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'smoke-test', version: '1.0.0' },
    });
    check(init.result?.serverInfo?.name === 'fatura-mcp', `initialize -> serverInfo.name=${init.result?.serverInfo?.name}`);
    notify('notifications/initialized');

    const tools = await request('tools/list', {});
    const names = (tools.result?.tools ?? []).map((t: any) => t.name);
    console.log(`araçlar (${names.length}):`, names.join(', '));
    for (const expected of [
        'gib_login', 'gib_logout', 'gib_set_token', 'gib_session_info',
        'gib_create_invoice', 'gib_create_producer_receipt', 'gib_create_self_employed_receipt',
        'gib_list_documents', 'gib_get_document', 'gib_get_document_html', 'gib_get_download_url',
        'gib_save_document_to_disk', 'gib_delete_drafts', 'gib_start_sms_verification',
        'gib_complete_sms_verification', 'gib_cancellation_request', 'gib_objection_request',
        'gib_get_requests', 'gib_get_user_data', 'gib_update_user_data', 'gib_get_recipient_data',
        'gib_get_reference_data', 'gib_get_last_document', 'gib_list_documents_issued_to_me',
    ]) {
        check(names.includes(expected), `tool kayıtlı: ${expected}`);
    }

    // Oturum yokken belge oluşturma düzgün hata dönmeli (ağ çağrısı yapılmadan)
    const sessionInfo = await request('tools/call', { name: 'gib_session_info', arguments: {} });
    check(sessionInfo.result?.content?.[0]?.text?.includes('"loggedIn": false'), 'gib_session_info: loggedIn=false');

    const noSession = await request('tools/call', {
        name: 'gib_list_documents',
        arguments: { startDate: '01/07/2026', endDate: '15/07/2026' },
    });
    check(noSession.result?.isError === true, 'oturumsuz çağrı isError=true');
    check(String(noSession.result?.content?.[0]?.text).includes('gib_login'), 'oturumsuz çağrı gib_login öneriyor');

    // Referans verisi araçları oturum gerektirmez
    const ref = await request('tools/call', { name: 'gib_get_reference_data', arguments: { kind: 'tevkifat_kodlari' } });
    check(String(ref.result?.content?.[0]?.text).includes('Çevre, Bahçe ve Bakım Hizmetleri'), 'referans verisi: tevkifat 613');

    // Şema doğrulaması: geçersiz tarih reddedilmeli
    const badDate = await request('tools/call', {
        name: 'gib_list_documents',
        arguments: { startDate: '2026-07-01', endDate: '15/07/2026' },
    });
    check(badDate.error !== undefined || badDate.result?.isError === true, 'geçersiz tarih formatı reddedildi');

    console.log(failed ? `\n${failed} check FAILED` : '\nSmoke test passed.');
} catch (e) {
    console.error('Smoke test hatası:', e);
    failed++;
} finally {
    child.kill();
    process.exit(failed ? 1 : 0);
}
