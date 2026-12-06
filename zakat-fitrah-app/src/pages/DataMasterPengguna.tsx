import { useEffect, useState } from 'react'
import { scrollWithinMain } from '@/lib/scrollWithinMain'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { formatDistanceToNow } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { Plus, UserX, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from '@/components/ui/form'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { InvitationForm } from '@/components/settings/InvitationForm'
import { AccountOperations } from '@/components/settings/AccountOperations'
import { AccountReview } from '@/components/settings/AccountReview'
import { StaffAccountRecovery } from '@/components/settings/StaffAccountRecovery'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LoadingSpinner } from '@/components/common/LoadingSpinner'
import { useUsersList, useUpdateUser } from '@/hooks/useUsers'
import { useInvitationsList, useRevokeInvitation, getInvitationStatus } from '@/hooks/useInvitations'
import { useAuth } from '@/lib/auth'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

const editRoleSchema = z.object({
  role: z.enum(['admin', 'petugas', 'viewer']),
})

type EditRoleFormValues = z.infer<typeof editRoleSchema>

interface UserRow {
  id: string
  email: string
  nama_lengkap: string
  role: 'admin' | 'petugas' | 'viewer'
  is_active: boolean
  created_at: string
  updated_at: string
  contact_id?: string | null
}

export function DataMasterPengguna() {
  const [params] = useSearchParams()
  const { user: currentUser } = useAuth()
  const [activeSection, setActiveSection] = useState(params.get('tab') === 'account-review' ? 'account-review' : 'users')
  useEffect(() => {
    if (params.get('tab') !== 'account-review') return
    const frame = requestAnimationFrame(() => scrollWithinMain(document.getElementById('users-account-review'), 56))
    return () => cancelAnimationFrame(frame)
  }, [params])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editRoleTarget, setEditRoleTarget] = useState<UserRow | null>(null)
  const [statusTarget, setStatusTarget] = useState<UserRow | null>(null)
  const [recoveryTarget, setRecoveryTarget] = useState<UserRow | null>(null)

  const { data: users = [], isLoading: isUsersLoading } = useUsersList()
  const { data: invitations = [], isLoading: isInvitationsLoading } = useInvitationsList()
  const updateUser = useUpdateUser()
  const revokeInvitation = useRevokeInvitation()

  const editRoleForm = useForm<EditRoleFormValues>({
    resolver: zodResolver(editRoleSchema),
    defaultValues: { role: 'petugas' },
  })

  const handleEditRole = async (values: EditRoleFormValues) => {
    if (!editRoleTarget) return
    await updateUser.mutateAsync({
      id: editRoleTarget.id,
      nama_lengkap: editRoleTarget.nama_lengkap,
      role: values.role,
      is_active: editRoleTarget.is_active,
      identityManaged: !!editRoleTarget.contact_id,
    })
    setEditRoleTarget(null)
  }

  const handleToggleActive = async (u: UserRow) => {
    await updateUser.mutateAsync({
      id: u.id,
      nama_lengkap: u.nama_lengkap,
      role: u.role,
      is_active: !u.is_active,
      identityManaged: !!u.contact_id,
    })
  }

  const openEditRole = (u: UserRow) => {
    setEditRoleTarget(u)
    editRoleForm.reset({ role: u.role })
  }

  function getStatusBadgeVariant(status: string): 'default' | 'secondary' | 'outline' | 'destructive' {
    switch (status) {
      case 'pending': return 'default'
      case 'used': return 'secondary'
      case 'expired': return 'outline'
      case 'revoked': return 'destructive'
      default: return 'outline'
    }
  }

  function getStatusLabel(status: string) {
    switch (status) {
      case 'pending': return 'Menunggu'
      case 'used': return 'Digunakan'
      case 'expired': return 'Kedaluwarsa'
      case 'revoked': return 'Dicabut'
      default: return status
    }
  }

  return (
    <div className="space-y-4">
      <Tabs value={activeSection} onValueChange={value => { setActiveSection(value); scrollWithinMain(document.getElementById(`users-${value}`), 56) }}>
        <TabsList variant="line" className="sticky top-0 z-10 flex-wrap bg-background">
          <TabsTrigger value="users">Pengguna</TabsTrigger>
          <TabsTrigger value="invitations">Undangan</TabsTrigger>
          <TabsTrigger value="account-operations">Operasi Akun</TabsTrigger>
          <TabsTrigger value="account-review">Pemetaan Akun</TabsTrigger>
        </TabsList>

        <section id="users-users" className="mt-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Pengguna</h2>
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Undang Pengguna
          </Button>
        </div>

          <Card>
            <CardContent className="p-0">
              {isUsersLoading ? (
                <div className="flex justify-center py-12"><LoadingSpinner /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">No.</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead className="hidden sm:table-cell">Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!(users as UserRow[]).length ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          Belum ada pengguna terdaftar.
                        </TableCell>
                      </TableRow>
                    ) : (
                      (users as UserRow[]).map((u, idx) => {
                        const isSelf = currentUser?.id === u.id
                        return (
                          <TableRow key={u.id}>
                            <TableCell className="text-muted-foreground text-xs">{idx + 1}</TableCell>
                            <TableCell className="font-medium">{u.nama_lengkap}</TableCell>
                            <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{u.email}</TableCell>
                            <TableCell>
                              <Badge variant={u.role === 'admin' ? 'default' : 'secondary'} className="text-xs capitalize">
                                {u.role}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge variant={u.is_active ? 'default' : 'outline'} className="text-xs">
                                {u.is_active ? 'Aktif' : 'Nonaktif'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openEditRole(u)}>
                                  Edit Role
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={isSelf || !u.is_active} onClick={()=>setRecoveryTarget(u)}>Pemulihan</Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={isSelf || updateUser.isPending}
                                  aria-label={u.is_active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                                  title={isSelf ? 'Tidak dapat menonaktifkan akun sendiri.' : undefined}
                                  onClick={() => setStatusTarget(u)}
                                >
                                  {u.is_active
                                    ? <UserX className="h-3.5 w-3.5 text-destructive" />
                                    : <UserCheck className="h-3.5 w-3.5 text-green-600" />}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>

        <section id="users-invitations" className="mt-8 space-y-4">
          <h2 className="text-lg font-semibold">Undangan</h2>
          <Card>
            <CardContent className="p-0">
              {isInvitationsLoading ? (
                <div className="flex justify-center py-12"><LoadingSpinner /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Kontak</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden sm:table-cell">Dikirim</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!(invitations ?? []).length ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          Belum ada undangan.
                        </TableCell>
                      </TableRow>
                    ) : (
                      (invitations ?? []).map((inv) => {
                        const status = getInvitationStatus(inv)
                        return (
                          <TableRow key={inv.id}>
                            <TableCell className="font-medium text-sm">{inv.email}</TableCell>
                            <TableCell className="text-xs break-all">{inv.contact_id || 'Belum tercatat (undangan lama)'}</TableCell>
                            <TableCell>
                              <Badge variant={inv.role === 'admin' ? 'default' : 'secondary'} className="text-xs capitalize">
                                {inv.role as string}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={getStatusBadgeVariant(status)} className="text-xs">
                                {getStatusLabel(status)}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">
                              {inv.created_at
                                ? formatDistanceToNow(new Date(inv.created_at), { locale: idLocale, addSuffix: true })
                                : '—'}
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end">
                                {status === 'pending' && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-destructive hover:text-destructive"
                                    onClick={() => revokeInvitation.mutate(inv.id)}
                                  >
                                    Cabut
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>
        <section id="users-account-operations" className="mt-8 space-y-4">
          <h2 className="text-lg font-semibold">Operasi Akun</h2>
          <AccountOperations />
        </section>
        <section id="users-account-review" className="mt-8 space-y-4">
          <h2 className="text-lg font-semibold">Pemetaan Akun</h2>
          <AccountReview initialUserId={params.get('account')} />
        </section>
      </Tabs>

      {inviteOpen && <InvitationForm open onClose={() => setInviteOpen(false)} />}
      {recoveryTarget && <StaffAccountRecovery userId={recoveryTarget.id} onClose={()=>setRecoveryTarget(null)} />}

      <AlertDialog open={!!statusTarget} onOpenChange={open=>{if(!open)setStatusTarget(null)}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{statusTarget?.is_active?'Nonaktifkan akun':'Aktifkan akun'}</AlertDialogTitle><AlertDialogDescription>{statusTarget?.is_active ? 'Sesi akun akan dicabut dan akses pengurus maupun nasabah pada akun ini berhenti. Status Kontak, keikutsertaan program dan riwayat tidak berubah.' : 'Akun dapat masuk kembali sesuai role dan status programnya. Kontak dan program tidak diaktifkan otomatis.'}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={()=>{if(statusTarget)void handleToggleActive(statusTarget);setStatusTarget(null)}}>Konfirmasi</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>

      {/* Edit Role Dialog */}
      <Dialog open={!!editRoleTarget} onOpenChange={(open) => { if (!open) setEditRoleTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Ubah Role — {editRoleTarget?.nama_lengkap}</DialogTitle>
          </DialogHeader>
          <Form {...editRoleForm}>
            <form onSubmit={editRoleForm.handleSubmit(handleEditRole)} className="space-y-4 mt-2">
              <FormField control={editRoleForm.control} name="role" render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <FormControl>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="petugas">Petugas</SelectItem>
                        <SelectItem value="viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setEditRoleTarget(null)} disabled={updateUser.isPending}>Batal</Button>
                <Button type="submit" disabled={updateUser.isPending}>
                  {updateUser.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
