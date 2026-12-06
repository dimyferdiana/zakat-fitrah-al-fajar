import { useEffect } from 'react';
import { useRegisterSettingsDraft } from '@/components/settings/SettingsDraftContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/lib/auth';
import { useOwnProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { contactRpc } from '@/hooks/useContacts';

const profileSchema = z.object({
  nama_lengkap: z.string().min(1, 'Name is required'),
  address: z.string().optional(),
  phone: z
    .string()
    .optional()
    .refine((val) => !val || /^[\d\s\-()\\+]+$/.test(val), {
      message: 'Invalid phone number format',
    }),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export function ProfileForm({ externalActions = false }: { externalActions?: boolean }) {
  const { user } = useAuth();
  const updateProfileMutation = useUpdateProfile();
  const linked = useQuery({ queryKey:['own-contact',user?.id], enabled:!!user && import.meta.env.VITE_OFFLINE_MODE !== 'true', queryFn:()=>contactRpc<{contact_id:string;active:boolean;full_name:string;address:string|null;phone:string|null}|null>('contact_account_self_v1',{}) });
  const profile = useOwnProfile(user?.id, import.meta.env.VITE_OFFLINE_MODE !== 'true' && !linked.isLoading && !linked.isError && !linked.data);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      nama_lengkap: user?.nama_lengkap || '',
      address: user?.address || '',
      phone: user?.phone || '',
    },
  });

  useEffect(() => {
    if (profile.data && !isDirty) reset({ nama_lengkap: profile.data.nama_lengkap || '', address: profile.data.address || '', phone: profile.data.phone || '' });
  }, [profile.data, isDirty, reset]);

  const onSubmit = async (data: ProfileFormData) => {
    await updateProfileMutation.mutateAsync(data);
    reset(data);
  };
  useRegisterSettingsDraft('global-profile', externalActions && !!user && !linked.isLoading && !linked.isError && !linked.data && (!profile.isLoading && !profile.isError), isDirty, updateProfileMutation.isPending, () => handleSubmit(onSubmit)(), () => reset());

  if (!user) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-center text-muted-foreground">Loading profile...</p>
        </CardContent>
      </Card>
    );
  }
  if (linked.isLoading) return <p>Memeriksa hubungan Kontak...</p>;
  if (linked.isError) return <p role="alert">Hubungan Kontak tidak dapat diperiksa. <Button variant="link" onClick={()=>void linked.refetch()}>Coba lagi</Button></p>;
  if (!linked.data && profile.isLoading) return <p>Memuat profil...</p>;
  if (!linked.data && profile.isError) return <p role="alert">Profil tidak dapat dimuat. <Button variant="link" onClick={() => void profile.refetch()}>Coba lagi</Button></p>;
  if (linked.data) return <Card><CardHeader><CardTitle>Profil dan Kontak</CardTitle><CardDescription>Nama, alamat dan telepon dikelola melalui Kontak. Email login dan kredensial mengikuti pengaturan akun.</CardDescription></CardHeader><CardContent className="space-y-2"><p>{linked.data.full_name}</p><p>{linked.data.address || 'Alamat belum diisi'} · {linked.data.phone || 'Telepon belum diisi'}</p><p>Email login: {user.email}</p><p>Kontak {linked.data.active?'aktif':'nonaktif'} · {linked.data.contact_id}</p>{user.role==='admin'||user.role==='petugas' ? <Button asChild variant="outline"><Link to={`/data-master/kontak?contact=${linked.data.contact_id}`}>Buka Kontak</Link></Button> : <p>Hubungi pengurus untuk memperbarui identitas Kontak.</p>}</CardContent></Card>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile Settings</CardTitle>
        <CardDescription>
          Update your personal information. Your email address cannot be changed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              value={user.email}
              disabled
              className="bg-muted"
            />
            <p className="text-sm text-muted-foreground">
              Email address cannot be changed. Contact an administrator if you need to update it.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="nama_lengkap">Full Name *</Label>
            <Input
              id="nama_lengkap"
              type="text"
              placeholder="Your full name"
              {...register('nama_lengkap')}
            />
            {errors.nama_lengkap && (
              <p className="text-sm text-red-500">{errors.nama_lengkap.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Textarea
              id="address"
              placeholder="Your address"
              rows={3}
              {...register('address')}
            />
            {errors.address && (
              <p className="text-sm text-red-500">{errors.address.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Phone Number</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+62 xxx xxxx xxxx"
              {...register('phone')}
            />
            {errors.phone && (
              <p className="text-sm text-red-500">{errors.phone.message}</p>
            )}
          </div>

          {!externalActions && <div className="flex justify-end">
            <Button
              type="submit"
              disabled={!isDirty || updateProfileMutation.isPending}
            >
              {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>}
        </form>
      </CardContent>
    </Card>
  );
}
