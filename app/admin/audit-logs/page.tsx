'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { apiFetch, fmtDate } from '@/lib/api'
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
import { ScrollText, Search, X, RefreshCw } from 'lucide-react'
import { EmptyRow } from '@/components/admin/admin-shared'
import { TablePagination } from '@/components/admin/table-pagination'

const ACTION_BADGE: Record<string, string> = {
  CREATE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  UPDATE: 'bg-amber-100 text-amber-800 border-amber-200',
  DELETE: 'bg-rose-100 text-rose-800 border-rose-200',
  LOGIN: 'bg-blue-100 text-blue-800 border-blue-200',
}

const ENTITY_LABEL: Record<string, string> = {
  auth: 'Autentikasi',
  user: 'Pengguna',
  batch: 'Angkatan',
  election: 'Pemilihan',
  candidate: 'Pilihan Suara',
  question: 'Pertanyaan',
}

export default function AdminAuditLogsPage() {
  const [initialLoading, setInitialLoading] = useState(true)
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<any[]>([])

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [entityFilter, setEntityFilter] = useState('ALL')
  const [actionFilter, setActionFilter] = useState('ALL')

  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, total_pages: 1 })

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, entityFilter, actionFilter])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '20')
      if (entityFilter !== 'ALL') params.set('entity', entityFilter)
      if (actionFilter !== 'ALL') params.set('action', actionFilter)
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

      const res = await apiFetch(`/admin/audit-logs?${params.toString()}`)
      const payload = res?.data
      const items = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : []
      const resMeta = payload?.meta || {}
      const total = Number(resMeta.total ?? items.length) || 0
      const limit = Number(resMeta.limit ?? 20) || 20
      const totalPages = Number(resMeta.total_pages) || Math.max(1, Math.ceil(total / limit))

      setLogs(items)
      setMeta({
        page: Number(resMeta.page ?? page) || 1,
        limit,
        total,
        total_pages: totalPages,
      })
    } catch (err: any) {
      toast.error(err?.message || 'Gagal memuat data audit log')
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [page, entityFilter, actionFilter, debouncedSearch])

  useEffect(() => {
    loadData()
  }, [loadData])

  const hasFilter = search !== '' || entityFilter !== 'ALL' || actionFilter !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setEntityFilter('ALL')
    setActionFilter('ALL')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-navy flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-gold-dark" />
            Audit Log Sistem
            <span className="text-muted-foreground text-sm font-sans">({meta.total})</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Riwayat aktivitas administratif (login, perubahan pengguna, angkatan, pemilihan, dan kandidat). Aktivitas pemungutan suara tidak dicatat di sini.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="w-fit border-navy/20 text-navy">
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          {/* FILTER TOOLBAR */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aktor, detail aktivitas, entity ID, atau IP..."
                className="pl-9 pr-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-navy"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Semua Aksi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Aksi</SelectItem>
                <SelectItem value="LOGIN">LOGIN</SelectItem>
                <SelectItem value="CREATE">CREATE</SelectItem>
                <SelectItem value="UPDATE">UPDATE</SelectItem>
                <SelectItem value="DELETE">DELETE</SelectItem>
              </SelectContent>
            </Select>

            <Select value={entityFilter} onValueChange={setEntityFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Semua Entitas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Entitas</SelectItem>
                <SelectItem value="auth">Autentikasi (auth)</SelectItem>
                <SelectItem value="user">Pengguna (user)</SelectItem>
                <SelectItem value="batch">Angkatan (batch)</SelectItem>
                <SelectItem value="election">Pemilihan (election)</SelectItem>
                <SelectItem value="candidate">Pilihan Suara (candidate)</SelectItem>
                <SelectItem value="question">Pertanyaan (question)</SelectItem>
              </SelectContent>
            </Select>

            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground">
                <X className="h-4 w-4 mr-1" /> Reset
              </Button>
            )}
          </div>

          {/* TABLE */}
          {initialLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50">
                    <TableHead className="whitespace-nowrap">Waktu</TableHead>
                    <TableHead>Aktor</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Entitas</TableHead>
                    <TableHead className="min-w-[260px]">Detail</TableHead>
                    <TableHead className="whitespace-nowrap">IP Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <EmptyRow span={6} text="Belum ada catatan audit log yang sesuai filter." />
                  ) : (
                    logs.map((item) => {
                      const action = String(item.action || '').toUpperCase()
                      const entity = String(item.entity || '').toLowerCase()
                      return (
                        <TableRow key={item.id} className={loading ? 'opacity-60' : ''}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {fmtDate(item.created_at)}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-navy text-sm">
                              {item.user_name || '-'}
                            </div>
                            {item.user_role && (
                              <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                                {item.user_role}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={ACTION_BADGE[action] || 'bg-slate-100 text-slate-700'}>
                              {action || '-'}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="text-sm font-medium text-navy">
                              {ENTITY_LABEL[entity] || item.entity || '-'}
                            </span>
                            {item.entity_id && (
                              <div className="text-[11px] font-mono text-muted-foreground max-w-[140px] truncate" title={item.entity_id}>
                                {item.entity_id}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-foreground/90 max-w-md break-words">
                            {item.details || '-'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {item.ip_address || '-'}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          <TablePagination
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            limit={meta.limit}
            onPageChange={setPage}
            disabled={loading}
          />
        </CardContent>
      </Card>
    </div>
  )
}
