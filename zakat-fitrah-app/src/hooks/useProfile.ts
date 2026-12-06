import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';

interface UpdateProfileParams {
  nama_lengkap?: string;
  address?: string;
  phone?: string;
}

export function useOwnProfile(userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['own-profile', userId],
    enabled: !!userId && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('users')
        .select('id, nama_lengkap, address, phone').eq('id', userId!).single();
      if (error) throw error;
      return data;
    },
  });
}

// Mutation: Update current user's profile
export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: UpdateProfileParams) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('users')
        .update({
          nama_lengkap: updates.nama_lengkap,
          address: updates.address,
          phone: updates.phone,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(['own-profile', profile.id], profile);
      void queryClient.invalidateQueries({ queryKey: ['user'] });
      toast.success('Profile updated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to update profile');
    },
  });
}
