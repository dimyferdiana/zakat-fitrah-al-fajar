import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Copy, Check, Info } from 'lucide-react';
import { useCreateInvitation } from '@/hooks/useInvitations';
import { ContactPicker } from '@/components/data-master/ContactPicker';
import type { ContactSummary } from '@/hooks/useContacts';

const invitationSchema = z.object({
  email: z.string().email('Invalid email address'),
  role: z.enum(['admin', 'petugas', 'viewer']),
});

type InvitationFormData = z.infer<typeof invitationSchema>;

interface InvitationFormProps {
  open: boolean;
  onClose: () => void;
  initialEmail?: string;
  initialRole?: 'admin' | 'petugas' | 'viewer';
}

export function InvitationForm({ open, onClose, initialEmail = '', initialRole = 'petugas' }: InvitationFormProps) {
  const [invitationLink, setInvitationLink] = useState<string | null>(null);
  const [contact, setContact] = useState<ContactSummary | null>(null);
  const [contactError, setContactError] = useState('');
  const [copied, setCopied] = useState(false);
  const createInvitationMutation = useCreateInvitation();

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    reset,
  } = useForm<InvitationFormData>({
    resolver: zodResolver(invitationSchema),
    defaultValues: { email: initialEmail, role: initialRole },
  });

  const onSubmit = async (data: InvitationFormData) => {
    if (!contact) { setContactError('Pilih Kontak terlebih dahulu.'); return; }
    try {
      const result = await createInvitationMutation.mutateAsync({ ...data, contactId: contact.id });
      setInvitationLink(result.invitationLink);
    } catch {
      // Error toast handled by mutation
    }
  };

  const handleCopyLink = async () => {
    if (invitationLink) {
      await navigator.clipboard.writeText(invitationLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleClose = () => {
    reset();
    setInvitationLink(null);
    setCopied(false);
    setContact(null);
    setContactError('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!value && !createInvitationMutation.isPending) handleClose(); }}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Undang Pengguna</DialogTitle>
          <DialogDescription>
            Pilih Kontak dan buat undangan untuk admin, petugas, atau viewer. Undangan berlaku 24 jam.
          </DialogDescription>
        </DialogHeader>

        {!invitationLink ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Kontak individu *</p>
              <ContactPicker onSelect={value => { setContact(value); setContactError(''); }} />
              {contact && <p className="text-sm">{contact.full_name} · {contact.address || 'Alamat belum diisi'} · {contact.id}</p>}
              {contactError && <p role="alert" className="text-sm text-destructive">{contactError}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="user@example.com"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-sm text-red-500">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select
                onValueChange={(value) => setValue('role', value as 'admin' | 'petugas' | 'viewer')}
                defaultValue={initialRole}
              >
                <SelectTrigger id="role">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="petugas">Petugas</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
              {errors.role && (
                <p className="text-sm text-red-500">{errors.role.message}</p>
              )}
            </div>

            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                Tautan berlaku selama 24 jam dan hanya dapat digunakan oleh penerima undangan.
              </AlertDescription>
            </Alert>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={createInvitationMutation.isPending}>
                {createInvitationMutation.isPending ? 'Creating...' : 'Create Invitation'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <Alert className="bg-green-50 border-green-200">
              <Check className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                Undangan tersimpan. Bagikan tautan ini kepada penerima.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label>Invitation Link</Label>
              <div className="flex gap-2">
                <Input
                  value={invitationLink}
                  readOnly
                  className="font-mono text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleCopyLink}
                  className="shrink-0"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-green-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                This link will expire in 24 hours and can only be used once.
              </p>
            </div>

            <DialogFooter>
              <Button onClick={handleClose}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
