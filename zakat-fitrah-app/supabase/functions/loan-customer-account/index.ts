// Admin-created customer accounts. This function must not be deployed/enabled
// until the full portal security audit and RLS/Storage tests have passed.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
async function retryBinding(secret:string,scope:string,password:string):Promise<string> {
  const enc=new TextEncoder();const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(`customer\u0000${scope}\u0000${password}`)));
  return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
}

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return response(405, { error: 'Metode tidak didukung.' });
  const token = req.headers.get('Authorization');
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token?.startsWith('Bearer ') || !url || !anonKey || !serviceKey) return response(401, { error: 'Akses tidak tersedia.' });

  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: token } }, auth: { persistSession: false } });
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  try {
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return response(401, { error: 'Sesi tidak valid.' });
    const { data: allowed, error: roleError } = await userClient.rpc('loan_is_admin');
    if (roleError || allowed !== true) return response(403, { error: 'Hanya admin yang dapat membuat akun nasabah.' });
    const body: unknown = await req.json();
    if (!body || typeof body !== 'object') return response(400, { error: 'Data akun tidak valid.' });
    const { customerId, email, password, action } = body as Record<string, unknown>;
    if (action === 'recover_email' || action === 'recover_password') {
      if (typeof customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(customerId) ||
          (action === 'recover_email' && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) ||
          (action === 'recover_password' && (typeof password !== 'string' || password.length < 8 || password.length > 72))) {
        return response(400, { error: 'Data pemulihan tidak valid.' });
      }
      const operation = crypto.randomUUID();
      const { data: accountId, error: beginError } = await userClient.rpc('loan_begin_customer_recovery', { p_customer_id: customerId, p_operation: operation });
      if (beginError || !accountId) return response(409, { error: 'Pemulihan tidak dapat dimulai.' });
      const changes = action === 'recover_email'
        ? { email: (email as string).trim().toLowerCase(), email_confirm: true }
        : { password: password as string };
      const { error: updateError } = await adminClient.auth.admin.updateUserById(accountId, changes);
      const { error: finishError } = await adminClient.rpc('loan_complete_customer_recovery', {
        p_customer_id: customerId, p_operation: operation, p_actor: authData.user.id,
        p_kind: action === 'recover_email' ? 'email' : 'password', p_success: !updateError,
      });
      if (finishError) return response(500, { error: 'Akses masih ditangguhkan. Hubungi pengelola aplikasi.' });
      if (updateError) return response(409, { error: 'Akun belum dapat diperbarui; akses sementara ditangguhkan. Periksa data dan ulangi.' });
      return response(200, { success: true, customerId });
    }
    if (action !== undefined && action !== 'create') return response(400, { error: 'Tindakan tidak dikenal.' });
    const { data: enabled, error: enabledError } = await userClient.rpc('loan_customer_creation_enabled');
    if (enabledError || enabled !== true) return response(403, { error: 'Pembuatan akun nasabah belum diaktifkan.' });
    if (typeof customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(customerId) ||
        typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || password.length < 8 || password.length > 72) {
      return response(400, { error: 'Nasabah, email, dan password minimal 8 karakter wajib diisi.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const binding = await retryBinding(serviceKey, `${customerId}\u0000${normalizedEmail}`, password);
    const begin = () => userClient.rpc('contact_customer_account_begin_bound_v1', { p_customer: customerId, p_email: normalizedEmail, p_binding: binding });
    let { data: operation, error: beginError } = await begin();
    if (beginError || !operation) return response(409, { error: beginError?.message?.includes('REQUEST_MISMATCH') ? 'Gunakan password yang sama seperti percobaan pertama atau hubungi admin.' : 'Pembuatan akun belum dapat dimulai. Tinjau Kontak nasabah dan akun yang sudah ada.' });
    if (operation.status === 'completed') return response(200, { success: true, customerId });
    let userId = operation.user_id as string | null;
    if (!userId) {
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: normalizedEmail, password, email_confirm: true, app_metadata: { contact_customer_operation: operation.operation_id },
      });
      if (!createError && created?.user) userId = created.user.id;
      else {
        const retried = await begin(); operation = retried.data; beginError = retried.error;
        if (!beginError && operation?.status === 'completed') return response(200, { success: true, customerId });
        userId = operation?.user_id ?? null;
        if (!userId) return response(503, { error: 'Pembuatan belum selesai. Ulangi dengan email dan password yang sama.' });
      }
    }
    const { error: finishError } = await userClient.rpc('contact_customer_account_finish_v1', { p_operation: operation.operation_id, p_user: userId });
    if (finishError) return response(503, { error: 'Pembuatan belum selesai. Ulangi dengan email dan password yang sama.' });
    return response(201, { success: true, customerId });
  } catch {
    // Never log request bodies, passwords, service keys or authentication tokens.
    return response(500, { error: 'Pembuatan akun gagal. Coba lagi atau hubungi administrator.' });
  }
});
