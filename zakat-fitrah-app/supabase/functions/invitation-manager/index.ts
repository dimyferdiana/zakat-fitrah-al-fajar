// deno-lint-ignore-file no-explicit-any
/// <reference types="./types.d.ts" />
// @ts-expect-error - Deno module imports
import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
// @ts-expect-error - Deno module imports
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { generateToken, hashToken, isValidEmail, normalizeEmail } from './utils.ts';

// Declare Response and console since this is a Deno environment
declare const Response: ResponseConstructor;
declare const console: Console;

interface ResponseConstructor {
  new (body?: unknown, init?: unknown): unknown;
  error(): unknown;
  redirect(url: string, status?: number): unknown;
}

interface Console {
  log(...args: unknown[]): void;
  error(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  info(...args: unknown[]): void;
}

// Type imports for proper TypeScript support
type RequestEvent = Parameters<Parameters<typeof serve>[0]>[0];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
async function retryBinding(secret:string, scope:string, password:string):Promise<string> {
  const enc=new TextEncoder(); const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(`invitation\u0000${scope}\u0000${password}`)));
  return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
}

interface InvitationRequest {
  action: 'createInvitation' | 'validateInvitation' | 'registerUser';
  email?: string;
  role?: 'admin' | 'petugas' | 'viewer';
  contactId?: string;
  token?: string;
  password?: string;
}

serve(async (req: RequestEvent) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: authHeader ? { Authorization: authHeader } : {},
        },
      }
    );

    // Service role client for privileged operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { action, email, role, contactId, token, password }: InvitationRequest = await req.json();

    // ============================================
    // CREATE INVITATION
    // ============================================
    if (action === 'createInvitation') {
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized: missing access token' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!email || !role || !contactId) {
        return new Response(
          JSON.stringify({ error: 'Kontak, email dan role wajib diisi.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Validate email format
      if (!isValidEmail(email)) {
        return new Response(
          JSON.stringify({ error: 'Invalid email format' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Validate role
      if (!['admin', 'petugas', 'viewer'].includes(role)) {
        return new Response(
          JSON.stringify({ error: 'Role must be admin, petugas or viewer' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const normalizedEmail = normalizeEmail(email);

      const { data: { user: currentUser }, error: sessionError } = await supabaseClient.auth.getUser();
      const { data: isAdmin, error: roleError } = await supabaseClient.rpc('loan_is_admin');
      if (sessionError || !currentUser || roleError || isAdmin !== true) {
        return new Response(JSON.stringify({ error: 'Hanya admin aktif dalam mode pengurus dapat membuat undangan.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Generate token and hash it
      const plainToken = await generateToken();
      const tokenHash = await hashToken(plainToken);

      // The database rechecks admin mode, contact and input in the same transaction.
      const { data: invitation, error: insertError } = await supabaseClient.rpc('contact_invitation_create_v1', {
        p_contact: contactId, p_email: normalizedEmail, p_role: role, p_token_hash: tokenHash,
      });

      if (insertError) {
        console.error('Invitation insert failed');
        return new Response(
          JSON.stringify({ error: 'Undangan tidak dapat dibuat. Periksa Kontak, email, dan izin admin.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Generate invitation link
      const frontendUrl = Deno.env.get('FRONTEND_URL') || 'http://localhost:5173';
      const invitationLink = `${frontendUrl}/register?token=${plainToken}`;

      return new Response(
        JSON.stringify({
          success: true,
          invitation: {
            id: invitation.id,
            email: invitation.email,
            role: invitation.role,
            expires_at: invitation.expires_at,
          },
          invitationLink,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ============================================
    // VALIDATE INVITATION
    // ============================================
    if (action === 'validateInvitation') {
      if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        return new Response(
          JSON.stringify({ error: 'Token is required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Hash the provided token
      const tokenHash = await hashToken(token);

      // Look up invitation
      const { data: invitation, error: lookupError } = await supabaseAdmin
        .from('user_invitations')
        .select('*')
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (lookupError || !invitation) {
        return new Response(
          JSON.stringify({ 
            valid: false, 
            error: 'Invalid invitation token' 
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!invitation.contact_id) {
        return new Response(JSON.stringify({ valid: false, error: 'Undangan lama belum memiliki Kontak. Minta undangan baru kepada admin.' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const { data: operation } = await supabaseAdmin.from('contact_invitation_operations').select('status').eq('invitation_id', invitation.id).maybeSingle();
      if (operation?.status === 'completed') {
        return new Response(JSON.stringify({ valid: true, invitation: { email: invitation.email, role: invitation.role, expires_at: invitation.expires_at } }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Check if already used
      if (invitation.used_at) {
        return new Response(
          JSON.stringify({ 
            valid: false, 
            error: 'This invitation has already been used' 
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Check if revoked
      if (invitation.revoked_at) {
        return new Response(
          JSON.stringify({ 
            valid: false, 
            error: 'This invitation has been revoked' 
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Check if expired
      const now = new Date();
      const expiresAt = new Date(invitation.expires_at);
      if (now > expiresAt) {
        return new Response(
          JSON.stringify({ 
            valid: false, 
            error: 'This invitation has expired' 
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Valid invitation
      return new Response(
        JSON.stringify({
          valid: true,
          invitation: {
            email: invitation.email,
            role: invitation.role,
            expires_at: invitation.expires_at,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ============================================
    // REGISTER USER
    // ============================================
    if (action === 'registerUser') {
      if (!token || !/^[a-f0-9]{64}$/.test(token) || !email || !password || password.length < 8 || password.length > 72 || !isValidEmail(email)) {
        return new Response(JSON.stringify({ error: 'Token, email dan password 8–72 karakter wajib diisi.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const normalizedEmail = normalizeEmail(email);
      const tokenHash = await hashToken(token);
      const binding = await retryBinding(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', tokenHash, password);
      const successResponse = async (userId: string) => {
        // Admin createUser does not send a confirmation message. Failure here
        // does not roll back the already-completed, idempotent registration.
        let confirmationSent = false;
        try { const { error } = await supabaseClient.auth.resend({ type: 'signup', email: normalizedEmail }); confirmationSent = !error; } catch { /* account remains complete; admin can investigate email */ }
        return new Response(JSON.stringify({ success: true, confirmation_sent: confirmationSent, user: { id: userId, email: normalizedEmail } }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      };
      const begin = () => supabaseAdmin.rpc('contact_invitation_begin_bound_v1', { p_hash: tokenHash, p_email: normalizedEmail, p_binding: binding });
      let { data: operation, error: beginError } = await begin();
      if (beginError || !operation) {
        return new Response(JSON.stringify({ error: beginError?.message?.includes('REQUEST_MISMATCH') ? 'Gunakan password yang sama seperti percobaan pertama atau hubungi admin.' : 'Undangan tidak dapat digunakan. Periksa masa berlaku atau hubungi admin untuk meninjau akun dan Kontak.' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (operation.status === 'completed') {
        return await successResponse(operation.user_id);
      }
      let userId = operation.user_id as string | null;
      if (!userId) {
        const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
          email: normalizedEmail, password, email_confirm: false,
          app_metadata: { contact_invitation_operation: operation.operation_id },
        });
        if (!createError && created?.user) userId = created.user.id;
        else {
          // A parallel request, or a lost response, may have created our account.
          // The database accepts only the service-written operation marker, never email alone.
          const retried = await begin(); operation = retried.data; beginError = retried.error;
          if (!beginError && operation?.status === 'completed') {
            return await successResponse(operation.user_id);
          }
          userId = operation?.user_id ?? null;
          if (!userId) return new Response(JSON.stringify({ error: 'Pendaftaran belum selesai. Coba lagi dengan password yang sama; jika tetap gagal hubungi admin.' }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
      const { data: completed, error: finishError } = await supabaseAdmin.rpc('contact_invitation_finish_v1', {
        p_hash: tokenHash, p_email: normalizedEmail, p_operation: operation.operation_id, p_user: userId,
      });
      if (finishError || !completed) return new Response(JSON.stringify({ error: 'Pendaftaran belum selesai. Coba lagi dengan password yang sama; jika tetap gagal hubungi admin.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      return await successResponse(completed.user_id);
    }

    // Unknown action
    return new Response(
      JSON.stringify({ error: 'Unknown action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Invitation operation failed');
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
