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
import { Mail, Search, X, RefreshCw, Download, RotateCcw, Loader2 } from 'lucide-react'
import { EmptyRow } from '@/components/admin/admin-shared'
import { TablePagination } from '@/components/admin/table-pagination'

const STATUS_BADGE: Record<string, string> = {
  sent: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  queued: 'bg-blue-100 text-blue-800 border-blue-200',
  sending: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  failed: 'bg-rose-100 text-rose-800 border-rose-200',
  skipped: 'bg-slate-100 text-slate-600 border-slate-200',
}

const STATUS_LABEL: Record<string, string> = {
  sent: 'Terkirim',
  queued: 'Antre',
  sending: 'Mengirim',
  failed: 'Gagal',
  skipped: 'Dilewati',
}

const TYPE_LABEL: Record<string, string> = {
  activation: 'Aktivasi Akun',
  password_reset: 'Reset Sandi',
}

export default function AdminEmailLogsPage() {
  const [initialLoading, setInitialLoading] = useState(true)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [retryingId, setRetryingId] = useState<string | null>(null)

  const [logs, setLogs] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    sent: 0,
    queued: 0,
    sending: 0,
    failed: 0,
    skipped: 0,
  })

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [batchFilter, setBatchFilter] = useState('ALL')

  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, total_pages: 1 })

  useEffect(() => {
    apiFetch('/admin/batches?all=true')
      .then((res) => setBatches(Array.isArray(res?.data) ? res.data : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, statusFilter, typeFilter, batchFilter])

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '20')
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (typeFilter !== 'ALL') params.set('email_type', typeFilter)
      if (batchFilter !== 'ALL') params.set('batch_name', batchFilter)
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

      const res = await apiFetch(`/admin/email-logs?${params.toString()}`)
      const payload = res?.data || {}
      const items = Array.isArray(payload.items) ? payload.items : []
      if (payload.summary) {
        setSummary(payload.summary)
      }
      const resMeta = payload.meta || {}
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
      if (!silent) toast.error(err.message || 'Gagal memuat log email')
    } finally {
      if (!silent) setLoading(false)
      setInitialLoading(false)
    }
  }, [page, debouncedSearch, statusFilter, typeFilter, batchFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Auto-refresh saat masih ada job di antrean atau sedang dikirim
  useEffect(() => {
    if (summary.queued + summary.sending <= 0) return
    const timer = setInterval(() => {
      loadData(true)
    }, 5000)
    return () => clearInterval(timer)
  }, [summary.queued, summary.sending, loadData])

  const handleRetry = async (logItem: any) => {
    setRetryingId(String(logItem.id))
    try {
      await apiFetch(`/admin/email-logs/${logItem.id}/retry`, { method: 'POST' })
      toast.success(`Email untuk ${logItem.recipient_email} dimasukkan kembali ke antrean`)
      await loadData()
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengirim ulang email')
    } finally {
      setRetryingId(null)
    }
  }

  const handleExportCSV = async () => {
    setExporting(true)
    try {
      const params = new URLSearchParams()
      params.set('all', 'true')
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (typeFilter !== 'ALL') params.set('email_type', typeFilter)
      if (batchFilter !== 'ALL') params.set('batch_name', batchFilter)
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

      const res = await apiFetch(`/admin/email-logs?${params.toString()}`)
      const items = Array.isArray(res?.data?.items) ? res.data.items : []
      if (items.length === 0) {
        toast.info('Tidak ada data log untuk diekspor')
        return
      }

      const escapeCell = (val: any) => {
        let s = String(val ?? '')
        if (/^[=+\-@\t\r]/.test(s)) {
          s = `'${s}`
        }
        if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
          return `"${s.replace(/"/g, '""')}"`
        }
        return s
      }

      const header = ['email', 'nama', 'angkatan', 'jenis', 'status', 'sent_at', 'message_id', 'error_reason']
      const lines = [
        header.join(','),
        ...items.map((item: any) =>
          [
            item.recipient_email || '',
            item.recipient_name || '',
            item.batch_name || '',
            item.email_type || '',
            item.status || '',
            item.sent_at || item.created_at || '',
            item.message_id || '',
            item.error_reason || '',
          ]
            .map(escapeCell)
            .join(',')
        ),
      ]
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `email-logs-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`${items.length} baris log email diunduh`)
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengekspor log email')
    } finally {
      setExporting(false)
    }
  }

  const isFiltered = search.trim() !== '' || statusFilter !== 'ALL' || typeFilter !== 'ALL' || batchFilter !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('ALL')
    setTypeFilter('ALL')
    setBatchFilter('ALL')
    setPage(1)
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
      {/* KPI SUMMARY */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="border-border/70">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Total Log</div>
            <div className="text-2xl font-serif font-semibold text-navy mt-1">{summary.total}</div>
          </CardContent>
        </Card>
        <Card className="border-emerald-200/80 bg-emerald-50/40">
          <CardContent className="p-4">
            <div className="text-xs text-emerald-700 font-medium">Terkirim</div>
            <div className="text-2xl font-serif font-semibold text-emerald-800 mt-1">{summary.sent}</div>
          </CardContent>
        </Card>
        <Card className="border-blue-200/80 bg-blue-50/40">
          <CardContent className="p-4">
            <div className="text-xs text-blue-700 font-medium">Antre / Mengirim</div>
            <div className="text-2xl font-serif font-semibold text-blue-800 mt-1">{summary.queued + summary.sending}</div>
          </CardContent>
        </Card>
        <Card className="border-rose-200/80 bg-rose-50/40">
          <CardContent className="p-4">
            <div className="text-xs text-rose-700 font-medium">Gagal</div>
            <div className="text-2xl font-serif font-semibold text-rose-800 mt-1">{summary.failed}</div>
          </CardContent>
        </Card>
        <Card className="border-border/70">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Dilewati</div>
            <div className="text-2xl font-serif font-semibold text-slate-700 mt-1">{summary.skipped}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/70">
        <CardContent className="p-6">
          {/* HEADER */}
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="font-serif text-lg text-navy flex items-center gap-2">
                <Mail className="h-5 w-5 text-gold-dark" />
                Log Pengiriman Email
                <span className="text-muted-foreground text-sm font-sans">({meta.total})</span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Riwayat seluruh email aktivasi akun dan reset kata sandi yang dikirim melalui aplikasi.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={exporting}
                className="border-navy/20 text-navy hover:bg-navy/5"
              >
                {exporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                Unduh CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadData()}
                disabled={loading}
                className="border-navy/20 text-navy hover:bg-navy/5"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                Muat Ulang
              </Button>
            </div>
          </div>

          {/* FILTERS */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, email, atau Message-ID..."
                className="pl-9"
              />
            </div>

            <div className="w-40">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger><SelectValue placeholder="Semua Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Status</SelectItem>
                  <SelectItem value="sent">Terkirim</SelectItem>
                  <SelectItem value="queued">Antre</SelectItem>
                  <SelectItem value="sending">Mengirim</SelectItem>
                  <SelectItem value="failed">Gagal</SelectItem>
                  <SelectItem value="skipped">Dilewati</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-44">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger><SelectValue placeholder="Semua Jenis" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Jenis</SelectItem>
                  <SelectItem value="activation">Aktivasi Akun</SelectItem>
                  <SelectItem value="password_reset">Reset Sandi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-44">
              <Select value={batchFilter} onValueChange={setBatchFilter}>
                <SelectTrigger><SelectValue placeholder="Semua Angkatan" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Angkatan</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.name}>
                      {b.name} (No. {b.number})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isFiltered && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-xs text-muted-foreground hover:text-navy">
                <X className="h-3.5 w-3.5 mr-1" /> Reset Filter
              </Button>
            )}
          </div>

          {/* TABLE */}
          <div className="rounded-lg border border-border overflow-x-auto">
            <Table className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Penerima</TableHead>
                  <TableHead>Angkatan</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Message-ID / Keterangan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <EmptyRow
                    span={7}
                    text={isFiltered ? 'Tidak ada log email yang cocok dengan filter.' : 'Belum ada riwayat pengiriman email.'}
                  />
                ) : (
                  logs.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {fmtDate(item.sent_at || item.created_at)}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-navy text-sm">{item.recipient_name || '-'}</div>
                        <div className="text-xs text-muted-foreground">{item.recipient_email}</div>
                      </TableCell>
                      <TableCell className="text-sm">{item.batch_name || '-'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs bg-slate-50">
                          {TYPE_LABEL[item.email_type] || item.email_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_BADGE[item.status] || 'bg-slate-100 text-slate-700'}>
                          {STATUS_LABEL[item.status] || item.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        {item.message_id && (
                          <div className="font-mono text-[11px] text-muted-foreground truncate" title={item.message_id}>
                            {item.message_id}
                          </div>
                        )}
                        {item.error_reason && (
                          <div className="text-xs text-rose-700 line-clamp-2" title={item.error_reason}>
                            {item.error_reason}
                          </div>
                        )}
                        {!item.message_id && !item.error_reason && (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {item.status === 'failed' && item.email_type === 'activation' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={retryingId === String(item.id)}
                            onClick={() => handleRetry(item)}
                            className="h-8 text-xs border-rose-200 text-rose-800 hover:bg-rose-50"
                          >
                            {retryingId === String(item.id) ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                            )}
                            Kirim Ulang
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            limit={meta.limit}
            onPageChange={(p) => setPage(p)}
            disabled={loading}
          />
        </CardContent>
      </Card>
    </div>
  )
}
