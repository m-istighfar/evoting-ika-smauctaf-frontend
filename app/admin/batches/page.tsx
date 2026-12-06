'use client'

import { useConfigurationPolicy } from '@/hooks/use-configuration-policy'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { toast } from 'sonner'
import { apiFetch, uploadImage, resolveImageUrl } from '@/lib/api'
import { useDebounce } from '@/hooks/use-debounce'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
import { Loader2, Search, X, GraduationCap, Trash2 } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import {
  TableToolbar, RowActions, EmptyRow, Field, ConfirmDeleteDialog, ImportDialog,
  BulkActionToolbar, ConfirmBulkDeleteDialog,
} from '@/components/admin/admin-shared'
import { TablePagination } from '@/components/admin/table-pagination'

function BatchLogoThumb({ url, name }: { url?: string; name?: string }) {
  const [failed, setFailed] = useState(false)
  const resolved = resolveImageUrl(url)

  useEffect(() => {
    setFailed(false)
  }, [url])

  if (!resolved || failed) {
    return (
      <div className="h-9 w-9 rounded-md border border-border bg-secondary/50 flex items-center justify-center text-muted-foreground">
        <GraduationCap className="h-4 w-4" />
      </div>
    )
  }

  return (
    <img
      src={resolved}
      alt={name ? `Logo ${name}` : 'Logo Angkatan'}
      className="h-9 w-9 rounded-md border border-border bg-white object-contain p-0.5"
      onError={() => setFailed(true)}
    />
  )
}

export default function AdminBatchesPage() {
  const policy = useConfigurationPolicy()

  const [initialLoading, setInitialLoading] = useState(true)
  const [loadingBatches, setLoadingBatches] = useState(false)
  const [batches, setBatches] = useState<any[]>([])
  const [branchOptions, setBranchOptions] = useState<string[]>(['Deli Serdang', 'Sukoharjo'])

  // Filter states
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [branchFilter, setBranchFilter] = useState('ALL')

  // Pagination state
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, total_pages: 1 })

  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; values: any } | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [confirmDel, setConfirmDel] = useState<{ id: number | string; label: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showImport, setShowImport] = useState(false)

  // Bulk Selection States
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  useEffect(() => { setSelectedIds((prev) => prev.filter((id) => policy.batchDeletable(id))) }, [policy.data])
  const [showBulkDel, setShowBulkDel] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  // Load all branches for dropdown options on mount
  useEffect(() => {
    apiFetch('/admin/batches?all=true')
      .then((res) => {
        if (Array.isArray(res?.data)) {
          const set = new Set<string>(['Deli Serdang', 'Sukoharjo'])
          res.data.forEach((b: any) => {
            if (b.branch) set.add(b.branch)
          })
          setBranchOptions(Array.from(set))
        }
      })
      .catch(() => {})
  }, [])

  // Reset page to 1 whenever search query or branch filter changes
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, branchFilter])

  // Server-side data fetching
  const loadData = useCallback(async () => {
    setLoadingBatches(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '10')
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
      if (branchFilter !== 'ALL') params.set('branch', branchFilter)

      const res = await apiFetch(`/admin/batches?${params.toString()}`)
      setBatches(Array.isArray(res?.data) ? res.data : [])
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
      toast.error(err.message || 'Gagal memuat angkatan')
    } finally {
      setLoadingBatches(false)
      setInitialLoading(false)
    }
  }, [page, debouncedSearch, branchFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const isFiltered = search.trim() !== '' || branchFilter !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setBranchFilter('ALL')
    setPage(1)
  }

  const openCreate = () => {
    setModal({
      mode: 'create',
      values: { name: '', branch: '', number: '', image_url: '' },
    })
  }

  const openEdit = (row: any) => {
    if (!policy.ready) return
    setModal({
      mode: 'edit',
      values: {
        id: row.id,
        name: row.name || '',
        branch: row.branch || '',
        number: row.number ?? '',
        image_url: row.image_url || '',
      },
    })
  }

  const setVal = (k: string, val: any) => {
    setModal((m) => m ? { ...m, values: { ...m.values, [k]: val } } : null)
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Format logo harus PNG, JPG, atau WebP')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Ukuran logo maksimal 2 MB')
      return
    }
    setUploadingLogo(true)
    try {
      const imageUrl = await uploadImage('batches', file)
      setVal('image_url', imageUrl)
      toast.success('Logo berhasil diunggah')
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengunggah logo')
    } finally {
      setUploadingLogo(false)
    }
  }

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modal) return
    const { mode, values } = modal
    setSaving(true)
    try {
      const payload = {
        name: values.name,
        branch: values.branch,
        number: Number(values.number),
        image_url: (values.image_url || '').trim(),
      }

      if (mode === 'create') {
        await apiFetch('/admin/batch', { method: 'POST', body: payload })
        toast.success('Angkatan berhasil ditambahkan')
      } else {
        await apiFetch(`/admin/batch/${values.id}`, { method: 'PUT', body: payload })
        toast.success(policy.batchEditable(values.id) ? 'Angkatan berhasil diperbarui' : 'Logo angkatan berhasil diperbarui')
      }
      setModal(null)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan angkatan')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDel) return
    setDeleting(true)
    try {
      await apiFetch(`/admin/batch/${confirmDel.id}`, { method: 'DELETE' })
      toast.success('Angkatan berhasil dihapus')
      setSelectedIds((prev) => prev.filter((id) => id !== String(confirmDel.id)))
      setConfirmDel(null)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus angkatan')
    } finally {
      setDeleting(false)
    }
  }

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(batches.filter((b) => policy.batchDeletable(b.id)).map((b) => String(b.id)))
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

  const selectableRows = batches.filter((b) => policy.batchDeletable(b.id))
  const isAllSelected = selectableRows.length > 0 && selectableRows.every((b) => selectedIds.includes(String(b.id)))
  const isSomeSelected = selectableRows.some((b) => selectedIds.includes(String(b.id))) && !isAllSelected

  const doBulkDelete = async () => {
    if (selectedIds.length === 0) return
    setBulkDeleting(true)
    try {
      await apiFetch('/admin/batches/bulk-delete', { method: 'POST', body: { ids: selectedIds } })
      toast.success(`${selectedIds.length} angkatan berhasil dihapus`)
      setSelectedIds([])
      setShowBulkDel(false)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus angkatan')
    } finally {
      setBulkDeleting(false)
    }
  }

  const doImport = async (_entity: string, rows: any[]) => {
    await apiFetch('/admin/batches', { method: 'POST', body: rows })
    setShowImport(false)
    await loadData()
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
            title="Daftar Angkatan"
            desc="Kelola data nomor dan nama angkatan alumni SMA Unggulan CT Foundation."
            count={meta.total}
            onCreate={policy.rosterOpen ? openCreate : undefined}
            createLabel="Tambah Angkatan"
            onImport={policy.rosterOpen ? () => setShowImport(true) : undefined}
            importLabel="Impor CSV"
          />

          {/* FILTER CONTROLS BAR */}
          <div className="flex flex-wrap items-center gap-3 my-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau nomor angkatan..."
                className="pl-9 pr-9"
              />
              {loadingBatches && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
              )}
            </div>

            <div className="w-52">
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Cabang / Kampus" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Cabang</SelectItem>
                  {branchOptions.map((br) => (
                    <SelectItem key={br} value={br}>
                      {br}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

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
            entityLabel="angkatan"
          />

          <div className="rounded-lg border border-border overflow-x-auto">
            <p className="px-4 py-2 text-xs text-muted-foreground" role="status">{policy.notice}</p>
            <Table className={loadingBatches ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">
                    <Checkbox
                      checked={isAllSelected ? true : isSomeSelected ? 'indeterminate' : false}
                      onCheckedChange={(c) => toggleSelectAll(!!c)}
                      aria-label="Pilih semua baris di halaman ini"
                    />
                  </TableHead>
                  <TableHead>No.</TableHead>
                  <TableHead className="w-16">Logo</TableHead>
                  <TableHead>Nama Angkatan</TableHead>
                  <TableHead>Cabang / Kampus</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.length === 0 ? (
                  <EmptyRow
                    span={6}
                    text={
                      isFiltered
                        ? 'Tidak ada angkatan yang cocok dengan kriteria pencarian/filter.'
                        : 'Belum ada data angkatan.'
                    }
                  />
                ) : (
                  batches.map((b) => {
                    const isSelected = selectedIds.includes(String(b.id))
                    return (
                      <TableRow key={b.id} data-state={isSelected ? 'selected' : undefined}>
                        <TableCell className="text-center">
                          <fieldset disabled={!policy.batchDeletable(b.id)}><Checkbox
                            checked={isSelected}
                            onCheckedChange={(c) => policy.batchDeletable(b.id) && toggleSelectRow(String(b.id), !!c)}
                            aria-label={`Pilih ${b.name}`}
                          /></fieldset>
                        </TableCell>
                        <TableCell className="font-medium text-navy">{b.number}</TableCell>
                        <TableCell>
                          <BatchLogoThumb url={b.image_url} name={b.name} />
                        </TableCell>
                        <TableCell>{b.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{b.branch}</TableCell>
                        <TableCell>
                          <RowActions
                            onEdit={policy.ready ? () => openEdit(b) : undefined}
                            onDelete={policy.batchDeletable(b.id) ? () => setConfirmDel({ id: b.id, label: `${b.name} (No. ${b.number})` }) : undefined}
                          />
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
            disabled={loadingBatches}
          />
        </CardContent>
      </Card>

      {/* MODAL TAMBAH / UBAH */}
      <Dialog open={!!modal} onOpenChange={(o) => !saving && !o && setModal(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          {modal && (() => {
            const identityLocked = modal.mode === 'edit' && !policy.batchEditable(modal.values.id)
            return (
              <form onSubmit={submitModal} className="min-w-0 w-full">
                <DialogHeader>
                  <DialogTitle className="font-serif text-xl text-navy">
                    {modal.mode === 'create' ? 'Tambah Angkatan' : identityLocked ? 'Ubah Logo Angkatan' : 'Ubah Angkatan'}
                  </DialogTitle>
                  <DialogDescription>
                    {identityLocked
                      ? 'Data identitas angkatan terkunci untuk menjaga integritas data pemilihan; Anda tetap dapat memperbarui logo angkatan.'
                      : 'Lengkapi data angkatan alumni di bawah ini.'}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                  {identityLocked && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      {policy.batchReason(modal.values.id) || 'Identitas angkatan terkunci.'} Nama, cabang, dan nomor tidak dapat diubah, namun Anda tetap dapat memperbarui logo angkatan.
                    </div>
                  )}
                  <Field label="Nama Angkatan">
                    <Input
                      value={modal.values.name}
                      onChange={(e) => setVal('name', e.target.value)}
                      required
                      disabled={identityLocked}
                      placeholder="Andromeda"
                    />
                  </Field>
                  <Field label="Cabang / Kampus">
                    <Input
                      value={modal.values.branch}
                      onChange={(e) => setVal('branch', e.target.value)}
                      required
                      disabled={identityLocked}
                      placeholder="Deli Serdang"
                    />
                  </Field>
                  <Field label="Nomor Angkatan">
                    <Input
                      type="number"
                      value={modal.values.number}
                      onChange={(e) => setVal('number', e.target.value)}
                      required
                      disabled={identityLocked}
                      placeholder="11"
                    />
                  </Field>
                  <Field label="Logo Angkatan (Opsional)">
                    <div className="space-y-3">
                      {modal.values.image_url ? (
                        <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/30 p-2.5">
                          <img
                            src={resolveImageUrl(modal.values.image_url)}
                            alt="Preview Logo Angkatan"
                            className="h-14 w-14 rounded-md border border-border bg-white object-contain p-1 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-navy truncate">{modal.values.image_url}</p>
                            <p className="text-[11px] text-muted-foreground">PNG, JPG, atau WebP (maks. 2 MB)</p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={uploadingLogo || saving}
                            onClick={() => setVal('image_url', '')}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                          >
                            <Trash2 className="h-4 w-4 mr-1" /> Hapus Logo
                          </Button>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Belum ada logo. Unggah file PNG, JPG, atau WebP (maks. 2 MB).</p>
                      )}
                      <label className="flex w-full items-center gap-2">
                        <Input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleLogoUpload}
                          disabled={uploadingLogo || saving}
                          className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-navy/10 file:px-3 file:py-1 file:text-xs file:font-medium file:text-navy"
                        />
                        {uploadingLogo && <Loader2 className="h-4 w-4 animate-spin text-navy shrink-0" />}
                      </label>
                    </div>
                  </Field>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                  <Button variant="outline" type="button" onClick={() => setModal(null)} disabled={saving || uploadingLogo}>Batal</Button>
                  <Button className="bg-navy hover:bg-navy-light text-white" type="submit" disabled={saving || uploadingLogo || !policy.ready}>
                    {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Menyimpan...</> : identityLocked ? 'Simpan Logo' : 'Simpan Angkatan'}
                  </Button>
                </DialogFooter>
              </form>
            )
          })()}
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
        entityLabel="angkatan"
        onClose={() => setShowBulkDel(false)}
        onConfirm={doBulkDelete}
      />

      {/* IMPORT CSV DIALOG */}
      <ImportDialog
        entity={showImport ? 'batch' : null}
        onClose={() => setShowImport(false)}
        onImport={doImport}
      />
    </div>
  )
}

