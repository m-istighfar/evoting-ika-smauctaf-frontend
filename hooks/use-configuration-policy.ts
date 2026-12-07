'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'

type Capability = { editable: boolean; deletable: boolean; identity_editable: boolean; reason: string }
type Snapshot = { roster_locked: boolean; elections: Record<string, Capability> | null; batches: Record<string, Capability> | null; users: Record<string, Capability> }

export function useConfigurationPolicy() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++generation.current
    try {
      const response = await apiFetch<{ data: Snapshot }>('/admin/configuration-policy')
      if (current === generation.current) { setData(response?.data ?? null); setFailed(response?.data == null) }
    } catch { if (current === generation.current) { setData(null); setFailed(true) } }
  }, [])
  useEffect(() => {
    void refresh()
    const update = () => { void refresh() }
    window.addEventListener('evoting-policy-changed', update)
    return () => { generation.current++; window.removeEventListener('evoting-policy-changed', update) }
  }, [refresh])
  return {
    data, refresh,
    ready: data != null,
    rosterOpen: data != null && !data.roster_locked,
    electionEditable: (id: string | number) => data?.elections?.[String(id)]?.editable === true,
    batchEditable: (id: string | number) => data?.batches?.[String(id)]?.editable === true,
    batchDeletable: (id: string | number) => data?.batches?.[String(id)]?.deletable === true,
    batchReason: (id: string | number) => data?.batches?.[String(id)]?.reason || '',
    userDeletable: (id: string | number) => data?.users?.[String(id)]?.deletable === true,
    userIdentityEditable: (id: string | number) => data?.users?.[String(id)]?.identity_editable === true,
    userNameEditable: (id: string | number) => data?.users?.[String(id)]?.editable === true,
    notice: failed ? 'Kebijakan akses gagal dimuat. Muat ulang sebelum mengubah data.' : data == null ? 'Memuat kebijakan akses…' : data.roster_locked ? 'Daftar pemilih dan angkatan dibekukan selama ada pemilihan aktif. Konfigurasi pemilihan yang dibuka tetap terkunci.' : 'Konfigurasi hanya dapat diubah pada draft bersih. Data dengan riwayat suara tetap dilindungi.',
  }
}
