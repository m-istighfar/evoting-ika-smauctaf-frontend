'use client'

import { useConfigurationPolicy } from '@/hooks/use-configuration-policy'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { apiFetch, fmtDate, getSession, UserSession } from '@/lib/api'
import { useDebounce } from '@/hooks/use-debounce'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Loader2, Search, X, Link2, Copy, Check, Download, Mail, Send } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  TableToolbar, RowActions, EmptyRow, Field, ConfirmDeleteDialog, ImportDialog,
  BulkActionToolbar, ConfirmBulkDeleteDialog,
} from '@/components/admin/admin-shared'
import { TablePagination } from '@/components/admin/table-pagination'

export default function AdminUsersPage() {
  const router = useRouter()
  const policy = useConfigurationPolicy()

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [users, setUsers] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])

  // Filter & Search States
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [batchFilter, setBatchFilter] = useState('ALL')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [emailStatusFilter, setEmailStatusFilter] = useState('ALL')

  // Pagination State
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, total_pages: 1 })

  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; values: any } | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState<{ id: number | string; label: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showImport, setShowImport] = useState(false)

  // Activation Link States
  const [activationModal, setActivationModal] = useState<{
    name: string
    activation_url: string
    expires_at?: string
  } | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [generatingLinkId, setGeneratingLinkId] = useState<string | null>(null)
  const [bulkGeneratingLinks, setBulkGeneratingLinks] = useState(false)
  const [bulkLinksResult, setBulkLinksResult] = useState<{
    items: any[]
    skipped_count?: number
  } | null>(null)

  // Email Dispatch States
  const [singleEmailTarget, setSingleEmailTarget] = useState<any>(null)
  const [sendingSingleEmail, setSendingSingleEmail] = useState(false)
  const [broadcastModal, setBroadcastModal] = useState<{
    scope: 'selected' | 'batch' | 'all'
    batchId: string
    skipAlreadySent: boolean
  } | null>(null)
  const [sendingBroadcast, setSendingBroadcast] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState<any>(null)

  // Bulk Selection States
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  useEffect(() => { setSelectedIds((prev) => prev.filter((id) => policy.userDeletable(id))) }, [policy.data])
  const [showBulkDel, setShowBulkDel] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const isOperator = currentUser?.role === 'operator'

  // Load batches and current user on mount
  useEffect(() => {
    setCurrentUser(getSession())
    apiFetch('/admin/batches')
      .then((bRes) => setBatches(Array.isArray(bRes?.data) ? bRes.data : []))
      .catch(() => {})
  }, [])

  // Reset to page 1 whenever search query or filters change
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, batchFilter, roleFilter, statusFilter, emailStatusFilter])

  // Server-side data fetching callback
  const loadData = useCallback(async () => {
    setLoadingUsers(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '10')
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
      if (batchFilter !== 'ALL') params.set('id_batch', batchFilter)
      if (roleFilter !== 'ALL') params.set('role', roleFilter)
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (emailStatusFilter !== 'ALL') params.set('email_status', emailStatusFilter)

      const res = await apiFetch(`/admin/users?${params.toString()}`)
      setUsers(Array.isArray(res?.data) ? res.data : [])
      if (res?.meta) {
        setMeta(res.meta)
      } else {
        setMeta({
          page: 1,
          limit: 10,
          total: Array.isArray(res?.data) ? res.data.length : 0,
          total_pages: 1,
        })
      }
    } catch (err: any) {
      toast.error(err.message || 'Gagal memuat daftar pengguna')
    } finally {
      setLoadingUsers(false)
      setInitialLoading(false)
    }
  }, [page, debouncedSearch, batchFilter, roleFilter, statusFilter, emailStatusFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const batchName = (id: any) =>
    batches.find((b) => String(b.id) === String(id))?.name || (id ? `#${id}` : '-')

  const isFiltered = search.trim() !== '' || batchFilter !== 'ALL' || roleFilter !== 'ALL' || statusFilter !== 'ALL' || emailStatusFilter !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setBatchFilter('ALL')
    setRoleFilter('ALL')
    setStatusFilter('ALL')
    setEmailStatusFilter('ALL')
    setPage(1)
  }

  const handleSendSingleActivationEmail = async () => {
    if (!singleEmailTarget) return
    setSendingSingleEmail(true)
    try {
      await apiFetch(`/admin/user/${singleEmailTarget.id}/send-activation-email`, { method: 'POST' })
      toast.success(`Email aktivasi untuk ${singleEmailTarget.name} masuk antrean pengiriman`)
      setSingleEmailTarget(null)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengantrekan email aktivasi')
    } finally {
      setSendingSingleEmail(false)
    }
  }

  const openBroadcastModal = (initialScope?: 'selected' | 'batch' | 'all') => {
    const scope = initialScope || (selectedIds.length > 0 ? 'selected' : (batchFilter !== 'ALL' ? 'batch' : 'all'))
    setBroadcastResult(null)
    setBroadcastModal({
      scope,
      batchId: batchFilter !== 'ALL' ? batchFilter : (batches[0]?.id ? String(batches[0].id) : ''),
      skipAlreadySent: true,
    })
  }

  const handleSendBroadcastEmail = async () => {
    if (!broadcastModal) return
    const body: any = { skip_already_sent: broadcastModal.skipAlreadySent }
    if (broadcastModal.scope === 'selected') {
      if (selectedIds.length === 0) {
        toast.error('Tidak ada pengguna yang dipilih')
        return
      }
      body.ids = selectedIds
    } else if (broadcastModal.scope === 'batch') {
      if (!broadcastModal.batchId) {
        toast.error('Pilih angkatan tujuan terlebih dahulu')
        return
      }
      body.id_batch = broadcastModal.batchId
    }

    setSendingBroadcast(true)
    try {
      const res = await apiFetch('/admin/users/send-activation-emails', {
        method: 'POST',
        body,
      })
      setBroadcastResult(res?.data || null)
      toast.success(res?.message || 'Email aktivasi dimasukkan ke antrean')
      if (broadcastModal.scope === 'selected') {
        setSelectedIds([])
      }
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengantrekan email aktivasi')
    } finally {
      setSendingBroadcast(false)
    }
  }

  const isEligibleForActivation = (u: any) => {
    if (!u || u.activated_at) return false
    if (u.role === 'admin') return false
    if (isOperator && u.role !== 'voter') return false
    return true
  }

  const downloadActivationLinksCSV = (items: any[]) => {
    const escapeCell = (val: any) => {
      let s = String(val ?? '')
      // Netralkan karakter awal formula spreadsheet (CSV Formula Injection)
      if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`
      }
      if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
        return `"${s.replace(/"/g, '""')}"`
      }
      return s
    }
    const header = ['name', 'number', 'email', 'batch_name', 'activation_url', 'expires_at']
    const lines = [
      header.join(','),
      ...items.map((item) =>
        [
          item.name || '',
          item.number || '',
          item.email || '',
          item.batch_name || '',
          item.activation_url || '',
          item.expires_at || '',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `link-aktivasi-evoting-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCopyActivationLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      toast.success('Tautan aktivasi disalin ke clipboard')
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      toast.error('Gagal menyalin tautan secara otomatis')
    }
  }

  const handleGenerateActivationLink = async (u: any) => {
    setGeneratingLinkId(String(u.id))
    try {
      const res = await apiFetch(`/admin/user/${u.id}/activation-link`, { method: 'POST' })
      const data = res?.data
      if (data?.activation_url) {
        setCopiedLink(false)
        setActivationModal({
          name: data.name || u.name || '-',
          activation_url: data.activation_url,
          expires_at: data.expires_at,
        })
      }
    } catch (err: any) {
      toast.error(err.message || 'Gagal membuat tautan aktivasi')
    } finally {
      setGeneratingLinkId(null)
    }
  }

  const handleBulkGenerateActivationLinks = async () => {
    if (selectedIds.length === 0) return
    setBulkGeneratingLinks(true)
    try {
      const res = await apiFetch('/admin/users/activation-links', {
        method: 'POST',
        body: { ids: selectedIds },
      })
      const items = Array.isArray(res?.data?.items) ? res.data.items : []
      const skipped = Number(res?.data?.skipped_count || 0)
      if (items.length > 0) {
        downloadActivationLinksCSV(items)
        toast.success(
          skipped > 0
            ? `${items.length} link aktivasi diunduh (${skipped} akun admin/sudah aktif dilewati)`
            : `${items.length} link aktivasi berhasil diunduh sebagai CSV`
        )
      }
    } catch (err: any) {
      toast.error(err.message || 'Gagal membuat tautan aktivasi massal')
    } finally {
      setBulkGeneratingLinks(false)
    }
  }

  const openCreate = () => {
    setModal({
      mode: 'create',
      values: { name: '', email: '', password: '', id_batch: '', number: '', role: 'voter' },
    })
  }

  const openEdit = (row: any) => {
    setModal({
      mode: 'edit',
      values: {
        id: row.id,
        name: row.name || '',
        email: row.email || '',
        password: '',
        id_batch: row.id_batch ? String(row.id_batch) : '',
        number: row.number || '',
        role: row.role || 'voter',
      },
    })
  }

  const setVal = (k: string, val: any) => {
    setModal((m) => m ? { ...m, values: { ...m.values, [k]: val } } : null)
  }

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modal) return
    const { mode, values } = modal

    const emailClean = (values.email || '').trim()
    const numberClean = (values.number || '').trim()

    if (!emailClean && !numberClean) {
      toast.error('Minimal satu dari Email atau Nomor Telepon / HP harus diisi')
      return
    }

    const effectiveRole = isOperator ? 'voter' : (values.role || 'voter')

    if (effectiveRole === 'voter' && !values.id_batch) {
      toast.error('Angkatan wajib dipilih untuk pemilih (voter)')
      return
    }

    setSaving(true)
    try {
      const payload: any = {
        name: values.name.trim(),
        email: emailClean || null,
        number: numberClean || null,
        role: effectiveRole,
        id_batch: effectiveRole === 'voter' ? (values.id_batch ? String(values.id_batch).trim() : null) : null,
      }
      if (mode === 'edit' && !policy.userNameEditable(values.id)) delete payload.name
      if (mode === 'edit' && !policy.userIdentityEditable(values.id)) { delete payload.role; delete payload.id_batch }
      if (mode === 'create') {
        if (effectiveRole === 'admin' && !String(values.password || '').trim()) {
          toast.error('Kata sandi wajib diisi untuk akun admin')
          setSaving(false)
          return
        }
        payload.password = (values.password || '').trim()
      } else if (values.password) {
        payload.password = values.password
      }

      if (mode === 'create') {
        const res = await apiFetch('/admin/user', { method: 'POST', body: payload })
        toast.success('Pengguna berhasil ditambahkan')
        if (res?.data?.activation_url) {
          setCopiedLink(false)
          setActivationModal({
            name: payload.name,
            activation_url: res.data.activation_url,
            expires_at: res.data.expires_at,
          })
        }
      } else {
        await apiFetch(`/admin/user/${values.id}`, { method: 'PUT', body: payload })
        toast.success('Pengguna berhasil diperbarui')
      }
      setModal(null)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan pengguna')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDel) return
    setDeleting(true)
    try {
      await apiFetch(`/admin/user/${confirmDel.id}`, { method: 'DELETE' })
      toast.success('Pengguna berhasil dihapus')
      setSelectedIds((prev) => prev.filter((id) => id !== String(confirmDel.id)))
      setConfirmDel(null)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus pengguna')
    } finally {
      setDeleting(false)
    }
  }

  const selectableUsers = useMemo(() => {
    return (isOperator ? users.filter((u) => u.role === 'voter') : users).filter((u) => policy.userDeletable(u.id))
  }, [users, isOperator, policy.data])

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(selectableUsers.filter((u) => policy.userDeletable(u.id)).map((u) => String(u.id)))
    } else {
      setSelectedIds([])
    }
  }

  const toggleSelectRow = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id])
    } else {
      setSelectedIds((prev) => prev.filter((item) => item !== id))
    }
  }

  const isAllSelected = selectableUsers.length > 0 && selectableUsers.every((u) => selectedIds.includes(String(u.id)))
  const isSomeSelected = selectableUsers.some((u) => selectedIds.includes(String(u.id))) && !isAllSelected

  const doBulkDelete = async () => {
    if (selectedIds.length === 0) return
    setBulkDeleting(true)
    try {
      await apiFetch('/admin/users/bulk-delete', { method: 'POST', body: { ids: selectedIds } })
      toast.success(`${selectedIds.length} pengguna berhasil dihapus`)
      setSelectedIds([])
      setShowBulkDel(false)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus pengguna')
    } finally {
      setBulkDeleting(false)
    }
  }

  const doImport = async (_entity: string, rows: any[]) => {
    const res = await apiFetch('/admin/users', { method: 'POST', body: rows })
    setShowImport(false)
    await loadData()
    const links = Array.isArray(res?.data?.activation_links) ? res.data.activation_links : []
    if (links.length > 0) {
      setBulkLinksResult({ items: links })
    }
  }

  if (initialLoading) {
    return (
      <Card className="border-border/70">
        <CardContent className="p-6 space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card className="border-border/70">
        <CardContent className="p-6">
          <TableToolbar
            title={isOperator ? 'Daftar Pemilih (Voter)' : 'Daftar Pengguna'}
            desc={
              isOperator
                ? 'Input, impor, dan kelola data akun pemilih (voter) alumni.'
                : 'Kelola akun alumni, hak akses, angkatan, dan administrator sistem.'
            }
            count={meta.total}
            onCreate={policy.ready ? openCreate : undefined}
            createLabel={isOperator ? 'Tambah Voter' : 'Tambah Pengguna'}
            onImport={policy.ready ? () => setShowImport(true) : undefined}
            importLabel="Impor CSV"
          />

          {/* FILTER CONTROLS BAR */}
          <div className="flex flex-wrap items-center gap-3 my-4">
            {/* Search input with Debounce */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, email, nomor HP..."
                className="pl-9 pr-9"
              />
              {loadingUsers && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
              )}
            </div>

            {/* Angkatan Filter */}
            <div className="w-52">
              <Select value={batchFilter} onValueChange={setBatchFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Angkatan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Angkatan</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name} (No. {b.number})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Role Filter (Hanya tampil jika bukan operator) */}
            {!isOperator && (
              <div className="w-48">
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Semua Peran" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Peran</SelectItem>
                    <SelectItem value="voter">Voter (Pemilih)</SelectItem>
                    <SelectItem value="operator">Operator (Petugas Voter)</SelectItem>
                    <SelectItem value="admin">Administrator</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Status Aktivasi Filter */}
            <div className="w-44">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Status</SelectItem>
                  <SelectItem value="active">Aktif</SelectItem>
                  <SelectItem value="pending">Belum Aktivasi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Status Email Filter */}
            <div className="w-44">
              <Select value={emailStatusFilter} onValueChange={setEmailStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Status Email" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Email</SelectItem>
                  <SelectItem value="unsent">Belum Dikirim</SelectItem>
                  <SelectItem value="sent">Email Terkirim</SelectItem>
                  <SelectItem value="queued">Dalam Antrean</SelectItem>
                  <SelectItem value="failed">Email Gagal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openBroadcastModal(batchFilter !== 'ALL' ? 'batch' : 'all')}
              className="border-navy/25 text-navy hover:bg-navy/5"
            >
              <Send className="h-3.5 w-3.5 mr-1.5" /> Broadcast Email
            </Button>

            {/* Reset Button */}
            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="text-xs text-muted-foreground hover:text-navy"
              >
                <X className="h-3.5 w-3.5 mr-1" /> Reset Filter
              </Button>
            )}
          </div>

          {/* BULK ACTION TOOLBAR */}
          <BulkActionToolbar
            selectedCount={selectedIds.length}
            onClear={() => setSelectedIds([])}
            onDelete={() => setShowBulkDel(true)}
            entityLabel="pengguna"
            extraActions={
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs border-navy/25 text-navy hover:bg-navy/10 flex items-center gap-1.5"
                  onClick={() => openBroadcastModal('selected')}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Kirim Email Aktivasi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs border-navy/25 text-navy hover:bg-navy/10 flex items-center gap-1.5"
                  disabled={bulkGeneratingLinks}
                  onClick={handleBulkGenerateActivationLinks}
                >
                  {bulkGeneratingLinks ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Export CSV Link Aktivasi
                </Button>
              </>
            }
          />

          {/* TABLE */}
          <div className="rounded-lg border border-border overflow-x-auto">
            <p className="px-4 py-2 text-xs text-muted-foreground" role="status">{policy.notice}</p>
            <Table className={loadingUsers ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">
                    <Checkbox
                      checked={isAllSelected ? true : isSomeSelected ? 'indeterminate' : false}
                      onCheckedChange={(c) => toggleSelectAll(!!c)}
                      aria-label="Pilih semua baris di halaman ini"
                    />
                  </TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Email / No. HP</TableHead>
                  <TableHead>Angkatan</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.length === 0 ? (
                  <EmptyRow
                    span={7}
                    text={
                      isFiltered
                        ? 'Tidak ada pengguna yang cocok dengan kriteria pencarian/filter.'
                        : 'Belum ada data pengguna.'
                    }
                  />
                ) : (
                  users.map((u) => {
                    const isSelected = selectedIds.includes(String(u.id))
                    const isLockedForOperator = isOperator && u.role !== 'voter'
                    const canGenerateLink = isEligibleForActivation(u)
                    return (
                      <TableRow key={u.id} data-state={isSelected ? 'selected' : undefined}>
                        <TableCell className="text-center">
                          {isLockedForOperator ? (
                            <Checkbox disabled checked={false} aria-label="Terkunci" />
                          ) : (
                            <fieldset disabled={!policy.userDeletable(u.id)}><Checkbox
                              checked={isSelected}
                              onCheckedChange={(c) => policy.userDeletable(u.id) && toggleSelectRow(String(u.id), !!c)}
                              aria-label={`Pilih ${u.name || u.email}`}
                            /></fieldset>
                          )}
                        </TableCell>
                        <TableCell className="font-medium text-navy">{u.name || '-'}</TableCell>
                        <TableCell className="text-sm">
                          {u.email && <div>{u.email}</div>}
                          {u.number && <div className="text-xs text-muted-foreground font-mono">{u.number}</div>}
                          {!u.email && !u.number && <span className="text-muted-foreground">-</span>}
                        </TableCell>
                        <TableCell className="text-sm">{batchName(u.id_batch)}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              u.role === 'admin'
                                ? 'bg-gold/15 text-gold-dark border-gold/30'
                                : u.role === 'operator'
                                ? 'bg-blue-100 text-blue-800 border-blue-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }
                          >
                            {u.role === 'operator' ? 'Operator' : u.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {u.activated_at ? (
                              <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-200">
                                Aktif
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-200">
                                Belum Aktivasi
                              </Badge>
                            )}
                            {!u.activated_at && u.role !== 'admin' && (
                              <div className="text-[11px] leading-tight">
                                {u.last_email_status === 'sent' && (
                                  <span className="text-emerald-700 font-medium">Email terkirim</span>
                                )}
                                {(u.last_email_status === 'queued' || u.last_email_status === 'sending') && (
                                  <span className="text-blue-700 font-medium">Antre email...</span>
                                )}
                                {u.last_email_status === 'failed' && (
                                  <span className="text-rose-700 font-medium">Email gagal</span>
                                )}
                                {(!u.last_email_status || u.last_email_status === 'skipped') && u.email && (
                                  <span className="text-muted-foreground">Belum dikirimi email</span>
                                )}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {isLockedForOperator ? (
                            <span className="text-xs text-muted-foreground italic">Terkunci</span>
                          ) : (
                            <RowActions
                              extra={
                                canGenerateLink ? (
                                  <>
                                    {u.email && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-blue-700 hover:text-navy hover:bg-blue-50"
                                        title="Kirim Email Aktivasi"
                                        onClick={() => setSingleEmailTarget(u)}
                                      >
                                        <Mail className="h-4 w-4" />
                                      </Button>
                                    )}
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-amber-700 hover:text-navy hover:bg-amber-50"
                                      title="Buat / Salin Link Aktivasi"
                                      disabled={generatingLinkId === String(u.id)}
                                      onClick={() => handleGenerateActivationLink(u)}
                                    >
                                      {generatingLinkId === String(u.id) ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <Link2 className="h-4 w-4" />
                                      )}
                                    </Button>
                                  </>
                                ) : undefined
                              }
                              onEdit={() => openEdit(u)}
                              onDelete={policy.userDeletable(u.id) ? () => setConfirmDel({ id: u.id, label: u.name || u.email || u.number }) : undefined}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* TABLE PAGINATION */}
          <TablePagination
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            limit={meta.limit}
            onPageChange={(p) => setPage(p)}
            disabled={loadingUsers}
          />
        </CardContent>
      </Card>

      {/* MODAL TAMBAH / UBAH */}
      <Dialog open={!!modal} onOpenChange={(o) => !saving && !o && setModal(null)}>
        <DialogContent className="max-w-md">
          {modal && (
            <form onSubmit={submitModal}>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl text-navy">
                  {modal.mode === 'create'
                    ? (isOperator ? 'Tambah Voter' : 'Tambah Pengguna')
                    : (isOperator ? 'Ubah Voter' : 'Ubah Pengguna')}
                </DialogTitle>
                <DialogDescription>
                  {isOperator
                    ? 'Lengkapi rincian profil akun voter di bawah ini.'
                    : 'Lengkapi rincian profil akun di bawah ini. Pengguna dapat memiliki Email, Nomor Telepon/HP, atau keduanya.'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4">
                <Field label="Nama Lengkap">
                  <Input
                    disabled={modal.mode === 'edit' && !policy.userNameEditable(modal.values.id)}
                    value={modal.values.name}
                    onChange={(e) => setVal('name', e.target.value)}
                    required
                    placeholder="Nama lengkap"
                  />
                </Field>

                <Field label="Email">
                  <Input
                    type="email"
                    value={modal.values.email}
                    onChange={(e) => setVal('email', e.target.value)}
                    placeholder="nama@email.com (opsional jika No. HP diisi)"
                  />
                </Field>

                <Field label="Nomor Telepon / HP">
                  <Input
                    value={modal.values.number}
                    onChange={(e) => setVal('number', e.target.value)}
                    placeholder="08xxxxxxxxxx (opsional jika Email diisi)"
                  />
                </Field>

                {!isOperator && (
                  <Field label="Peran (Role)">
                    <Select
                      disabled={modal.mode === 'edit' && !policy.userIdentityEditable(modal.values.id)}
                      value={modal.values.role || 'voter'}
                      onValueChange={(v) => {
                        setVal('role', v)
                        if (v === 'admin' || v === 'operator') setVal('id_batch', '')
                      }}
                    >
                      <SelectTrigger><SelectValue placeholder="Pilih peran" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="voter">Voter (Pemilih Alumni)</SelectItem>
                        <SelectItem value="operator">Operator (Petugas Voter)</SelectItem>
                        <SelectItem value="admin">Administrator</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}

                {(isOperator || modal.values.role === 'voter') && (
                  <Field label="Angkatan">
                    <Select
                      disabled={modal.mode === 'edit' && !policy.userIdentityEditable(modal.values.id)}
                      value={String(modal.values.id_batch || '')}
                      onValueChange={(v) => setVal('id_batch', v)}
                    >
                      <SelectTrigger><SelectValue placeholder="Pilih angkatan" /></SelectTrigger>
                      <SelectContent>
                        {batches.map((b) => (
                          <SelectItem key={b.id} value={String(b.id)}>
                            {b.name} (No. {b.number})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}

                <Field
                  label={
                    modal.mode === 'create' && !isOperator && modal.values.role === 'admin'
                      ? 'Kata Sandi'
                      : 'Kata Sandi (Opsional)'
                  }
                >
                  <Input
                    type="text"
                    value={modal.values.password}
                    onChange={(e) => setVal('password', e.target.value)}
                    required={modal.mode === 'create' && !isOperator && modal.values.role === 'admin'}
                    placeholder={
                      modal.mode === 'create'
                        ? (!isOperator && modal.values.role === 'admin'
                            ? 'Kata sandi awal wajib untuk admin'
                            : 'Kosongkan untuk membuat tautan aktivasi pertama kali')
                        : 'Kosongkan jika tidak ingin mengubah'
                    }
                  />
                </Field>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" type="button" onClick={() => setModal(null)} disabled={saving}>Batal</Button>
                <Button className="bg-navy hover:bg-navy-light text-white" type="submit" disabled={saving || !policy.ready}>
                  {saving ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Menyimpan...</>
                  ) : (
                    isOperator ? 'Simpan Voter' : 'Simpan Pengguna'
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* CONFIRM DELETE */}
      <ConfirmDeleteDialog
        target={confirmDel}
        deleting={deleting}
        onClose={() => setConfirmDel(null)}
        onConfirm={doDelete}
      />

      {/* CONFIRM BULK DELETE */}
      <ConfirmBulkDeleteDialog
        open={showBulkDel}
        count={selectedIds.length}
        deleting={bulkDeleting}
        entityLabel="pengguna"
        onClose={() => setShowBulkDel(false)}
        onConfirm={doBulkDelete}
      />

      {/* IMPORT CSV */}
      <ImportDialog
        entity={showImport ? 'user' : null}
        onClose={() => setShowImport(false)}
        onImport={doImport}
      />

      {/* MODAL TAUTAN AKTIVASI TUNGGAL */}
      <Dialog open={!!activationModal} onOpenChange={(o) => !o && setActivationModal(null)}>
        <DialogContent className="max-w-lg">
          {activationModal && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl text-navy flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-gold-dark" /> Tautan Aktivasi Akun
                </DialogTitle>
                <DialogDescription>
                  Bagikan tautan berikut kepada <strong className="text-navy">{activationModal.name}</strong> untuk menetapkan kata sandi pertama kali. Tautan hanya dapat digunakan satu kali.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={activationModal.activation_url}
                    className="font-mono text-xs bg-secondary/50"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button
                    type="button"
                    className="bg-navy hover:bg-navy-light text-white shrink-0"
                    onClick={() => handleCopyActivationLink(activationModal.activation_url)}
                  >
                    {copiedLink ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
                    {copiedLink ? 'Tersalin' : 'Salin'}
                  </Button>
                </div>
                {activationModal.expires_at && (
                  <p className="text-xs text-muted-foreground">
                    Berlaku hingga: <span className="font-medium text-foreground">{fmtDate(activationModal.expires_at)}</span>
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setActivationModal(null)}>Tutup</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL HASIL IMPORT LINK AKTIVASI MASSAL */}
      <Dialog open={!!bulkLinksResult} onOpenChange={(o) => !o && setBulkLinksResult(null)}>
        <DialogContent className="max-w-md">
          {bulkLinksResult && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl text-navy flex items-center gap-2">
                  <Download className="h-5 w-5 text-gold-dark" /> Tautan Aktivasi Siap Diunduh
                </DialogTitle>
                <DialogDescription>
                  Sebanyak <strong className="text-navy">{bulkLinksResult.items.length} pengguna</strong> dibuat tanpa kata sandi dan telah dibuatkan tautan aktivasi. Unduh berkas CSV ini sekarang untuk dikirim via WhatsApp/Email (tautan mentah tidak ditampilkan lagi setelah dialog ini ditutup).
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setBulkLinksResult(null)}>Tutup</Button>
                <Button
                  className="bg-navy hover:bg-navy-light text-white"
                  onClick={() => downloadActivationLinksCSV(bulkLinksResult.items)}
                >
                  <Download className="h-4 w-4 mr-2" /> Unduh CSV Link Aktivasi
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL KIRIM EMAIL AKTIVASI TUNGGAL */}
      <Dialog open={!!singleEmailTarget} onOpenChange={(o) => !sendingSingleEmail && !o && setSingleEmailTarget(null)}>
        <DialogContent className="max-w-md">
          {singleEmailTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl text-navy flex items-center gap-2">
                  <Mail className="h-5 w-5 text-gold-dark" /> Kirim Email Aktivasi
                </DialogTitle>
                <DialogDescription>
                  Kirim tautan aktivasi baru ke <strong className="text-navy">{singleEmailTarget.name}</strong> ({singleEmailTarget.email})?
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2 text-xs text-muted-foreground">
                <p>Sistem akan membuat tautan aktivasi baru yang berlaku satu kali dan mengirimkannya melalui Amazon SES.</p>
                {singleEmailTarget.last_email_status === 'sent' && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-amber-800">
                    Catatan: Pengguna ini sebelumnya sudah pernah dikirimi email aktivasi. Mengirim ulang akan membuat tautan baru dan menonaktifkan tautan aktivasi lama.
                  </p>
                )}
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setSingleEmailTarget(null)} disabled={sendingSingleEmail}>Batal</Button>
                <Button className="bg-navy hover:bg-navy-light text-white" onClick={handleSendSingleActivationEmail} disabled={sendingSingleEmail}>
                  {sendingSingleEmail ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Mengantrekan...</> : <><Send className="h-4 w-4 mr-2" /> Kirim Email</>}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL BROADCAST EMAIL AKTIVASI MASSAL */}
      <Dialog open={!!broadcastModal} onOpenChange={(o) => !sendingBroadcast && !o && setBroadcastModal(null)}>
        <DialogContent className="max-w-md">
          {broadcastModal && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl text-navy flex items-center gap-2">
                  <Send className="h-5 w-5 text-gold-dark" /> Broadcast Email Aktivasi
                </DialogTitle>
                <DialogDescription>
                  Kirim email aktivasi secara terjadwal di background worker (jeda aman 1–2 detik per email).
                </DialogDescription>
              </DialogHeader>

              {!broadcastResult ? (
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-navy">Target Penerima</Label>
                    <Select
                      value={broadcastModal.scope}
                      onValueChange={(v: any) => setBroadcastModal((m) => m ? { ...m, scope: v } : null)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedIds.length > 0 && (
                          <SelectItem value="selected">Pengguna Terpilih ({selectedIds.length} baris)</SelectItem>
                        )}
                        <SelectItem value="batch">Per Angkatan Tertentu (Belum Aktivasi)</SelectItem>
                        <SelectItem value="all">Semua Pemilih Belum Aktivasi</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {broadcastModal.scope === 'batch' && (
                    <div className="space-y-2">
                      <Label className="text-xs font-medium text-navy">Pilih Angkatan</Label>
                      <Select
                        value={broadcastModal.batchId}
                        onValueChange={(v) => setBroadcastModal((m) => m ? { ...m, batchId: v } : null)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih Angkatan" />
                        </SelectTrigger>
                        <SelectContent>
                          {batches.map((b) => (
                            <SelectItem key={b.id} value={String(b.id)}>
                              {b.name} (No. {b.number})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/30 p-3">
                    <Checkbox
                      id="skipAlreadySent"
                      checked={broadcastModal.skipAlreadySent}
                      onCheckedChange={(v) => setBroadcastModal((m) => m ? { ...m, skipAlreadySent: !!v } : null)}
                    />
                    <div className="space-y-0.5">
                      <Label htmlFor="skipAlreadySent" className="text-xs font-medium text-navy cursor-pointer">
                        Lewati yang sudah pernah dikirimi email
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Mencegah pengiriman ulang ke akun yang sudah tercatat terkirim atau sedang mengantre.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 py-2 text-sm">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900 space-y-1">
                    <div className="font-semibold">{broadcastResult.queued_count} email masuk antrean pengiriman</div>
                    <div className="text-xs text-emerald-800">
                      Dilewati — sudah pernah dikirim: {broadcastResult.skipped_already_sent || 0}, sudah aktif: {broadcastResult.skipped_already_active || 0}, tanpa email: {broadcastResult.skipped_no_email || 0}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Anda dapat memantau progres pengiriman, Message-ID, dan jika ada kegagalan di halaman Log Email.
                  </p>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-0">
                {!broadcastResult ? (
                  <>
                    <Button variant="outline" onClick={() => setBroadcastModal(null)} disabled={sendingBroadcast}>Batal</Button>
                    <Button className="bg-navy hover:bg-navy-light text-white" onClick={handleSendBroadcastEmail} disabled={sendingBroadcast}>
                      {sendingBroadcast ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Memproses...</> : <><Send className="h-4 w-4 mr-2" /> Mulai Kirim</>}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => setBroadcastModal(null)}>Tutup</Button>
                    <Button
                      className="bg-navy hover:bg-navy-light text-white"
                      onClick={() => {
                        setBroadcastModal(null)
                        router.push('/admin/email-logs')
                      }}
                    >
                      <Mail className="h-4 w-4 mr-2" /> Buka Log Email
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

