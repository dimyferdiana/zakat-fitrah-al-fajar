import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { UserInvitation, InvitationStatus } from '@/types/database.types';
import { toast } from 'sonner';

// Helper function to calculate invitation status
export function getInvitationStatus(invitation: UserInvitation): InvitationStatus {
  if (invitation.revoked_at) return 'revoked';
  if (invitation.used_at) return 'used';
  
  const now = new Date();
  const expiresAt = new Date(invitation.expires_at);
  if (now > expiresAt) return 'expired';
  
  return 'pending';
}

// Query: Fetch all invitations
export function useInvitationsList() {
  return useQuery({
    queryKey: ['invitations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_invitations')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as (UserInvitation & { contact_id: string | null })[];
    },
  });
}

// Mutation: Create invitation
interface CreateInvitationParams {
  email: string;
  role: 'admin' | 'petugas' | 'viewer';
  contactId: string;
}

interface CreateInvitationResponse {
  success: boolean;
  invitation: {
    id: string;
    email: string;
    role: string;
    expires_at: string;
  };
  invitationLink: string;
}

export function useCreateInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ email, role, contactId }: CreateInvitationParams) => {
      const { data, error } = await supabase.functions.invoke('invitation-manager', {
        body: {
          action: 'createInvitation',
          email,
          role,
          contactId,
        },
      });

      if (error) {
        throw new Error(error.message || 'Failed to create invitation');
      }

      return data as CreateInvitationResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      toast.success('Invitation created successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to create invitation');
    },
  });
}

// Mutation: Revoke invitation
export function useRevokeInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await supabase.rpc('contact_invitation_revoke_v1' as never, { p_id: invitationId } as never);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      toast.success('Invitation revoked successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to revoke invitation');
    },
  });
}

// Mutation: Re-invite (create new invitation with same email)
interface ReInviteParams {
  email: string;
  role: 'admin' | 'petugas' | 'viewer';
  contactId: string;
}

export function useReInvite() {
  const createInvitationMutation = useCreateInvitation();
  
  return useMutation({
    mutationFn: async ({ email, role, contactId }: ReInviteParams) => {
      return createInvitationMutation.mutateAsync({ email, role, contactId });
    },
  });
}

// Query: Validate invitation token
export async function validateInvitationToken(token: string) {
  const { data, error } = await supabase.functions.invoke('invitation-manager', {
    body: {
      action: 'validateInvitation',
      token,
    },
  });

  if (error) {
    throw new Error(error.message || 'Failed to validate invitation');
  }

  return data;
}

// Mutation: Register user with invitation token
interface RegisterUserParams {
  token: string;
  email: string;
  password: string;
}

export async function registerUserWithInvitation({ token, email, password }: RegisterUserParams) {
  const { data, error } = await supabase.functions.invoke('invitation-manager', {
    body: {
      action: 'registerUser',
      token,
      email,
      password,
    },
  });

  if (error) {
    let message = 'Pendaftaran belum selesai. Coba lagi dengan password yang sama.';
    if ('context' in error && error.context instanceof Response) {
      try { const body = await error.context.clone().json(); if (typeof body.error === 'string') message = body.error; } catch { /* network errors may have no JSON body */ }
    }
    throw new Error(message);
  }

  return data;
}
