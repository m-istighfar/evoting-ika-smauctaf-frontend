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
import { UserCheck, Search, X, RefreshCw, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { EmptyRow } from '@/components/admin/admin-shared'
import { TablePagination } from '@/components/admin/table-pagination'

export default function AdminVoterLogsPage() {
  const [initialLoading, setInitialLoading] = useState(true)
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<any[]>([])
  const [elections, setElections] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [electionFilter, setElectionFilter] = useState('ALL')
  const [batchFilter, setBatchFilter] = useState('ALL')

  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, total_pages: 1 })

  useEffect(() => {
    Promise.all([
      apiFetch('/admin/elections').catch(() => null),
      apiFetch('/admin/batches').catch(() => null),
    ]).then(([eRes, bRes]) => {
      if (Array.isArray(eRes?.data)) setElections(eRes.data)
      if (Array.isArray(bRes?.data)) setBatches(bRes.data)
    })
  }, [])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, electionFilter, batchFilter])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '20')
      if (electionFilter !== 'ALL') params.set('election_id', electionFilter)
      if (batchFilter !== 'ALL') params.set('batch_id', batchFilter)
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

      const res = await apiFetch(`/admin/voter-logs?${params.toString()}`)
      const payload = res?.data
      const items = Array.isArray(payload?.items) ? payload.items : []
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
      toast.error(err?.message || 'Gagal memuat data log pemilih')
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [page, electionFilter, batchFilter, debouncedSearch])

  useEffect(() => {
    loadData()
  }, [loadData])

  const hasFilter = search !== '' || electionFilter !== 'ALL' || batchFilter !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setElectionFilter('ALL')
    setBatchFilter('ALL')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-navy flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-gold-dark" />
            Log Partisipasi Pemilih
            <span className="text-muted-foreground text-sm font-sans">({meta.total})</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Daftar alumni yang telah menggunakan hak suara pada masing-masing sesi pemilihan.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="w-fit border-navy/20 text-navy">
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </Button>
      </div>

      {/* PRIVACY NOTICE */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
        <p className="text-xs text-emerald-900 leading-relaxed">
          <strong>Jaminan Kerahasiaan Suara (Secret Ballot):</strong> Log ini hanya mencatat status partisipasi pemilih tanpa menyimpan pilihan kandidat maupun kode receipt. Waktu pencatatan juga dibulatkan kasar untuk mencegah korelasi dengan kotak suara.
        </p>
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
                placeholder="Cari nama pemilih, nomor alumni, atau email..."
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

            <Select value={electionFilter} onValueChange={setElectionFilter}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue placeholder="Semua Pemilihan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Pemilihan</SelectItem>
                {elections.map((el) => (
                  <SelectItem key={el.id} value={String(el.id)}>
                    {el.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={batchFilter} onValueChange={setBatchFilter}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue placeholder="Semua Angkatan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Angkatan</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)}>
                    Angkatan {b.number} - {b.name}{b.branch ? ` (${b.branch})` : ''}
                  </SelectItem>
                ))}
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
                    <TableHead>Pemilih</TableHead>
                    <TableHead>Angkatan</TableHead>
                    <TableHead>Sesi Pemilihan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="whitespace-nowrap">Waktu Memilih</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <EmptyRow span={5} text="Belum ada catatan partisipasi pemilih yang sesuai filter." />
                  ) : (
                    logs.map((item) => {
                      const batchText = item.batch_name
                        ? `Angkatan ${item.batch_number ? `${item.batch_number} - ` : ''}${item.batch_name}${item.batch_branch ? ` (${item.batch_branch})` : ''}`
                        : '-'
                      return (
                        <TableRow key={item.id} className={loading ? 'opacity-60' : ''}>
                          <TableCell>
                            <div className="font-medium text-navy text-sm">{item.user_name || '-'}</div>
                            <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                              {item.user_number && <span className="font-mono">{item.user_number}</span>}
                              {item.user_email && <span>{item.user_email}</span>}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {batchText}
                          </TableCell>
                          <TableCell className="text-sm font-medium text-navy">
                            {item.election_name || '-'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-200 whitespace-nowrap">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Sudah Memilih
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {fmtDate(item.voted_at)}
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
