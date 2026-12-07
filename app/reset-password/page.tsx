'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { apiFetch, clearToken, fmtDate } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Loader2, ArrowLeft, ShieldCheck, CheckCircle2, AlertTriangle, Eye, EyeOff, KeyRound,
} from 'lucide-react'

interface ResetPreview {
  name: string
  masked_email?: string
  expires_at?: string
}

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = (searchParams.get('token') || '').trim()

  const [status, setStatus] = useState<'validating' | 'ready' | 'invalid' | 'success'>('validating')
  const [errorMsg, setErrorMsg] = useState('')
  const [preview, setPreview] = useState<ResetPreview | null>(null)

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) {
      setStatus('invalid')
      setErrorMsg('Tautan reset kata sandi tidak lengkap atau token tidak ditemukan.')
      return
    }

    let cancelled = false
    setStatus('validating')
    apiFetch('/reset-password/validate', {
      method: 'POST',
      auth: false,
      body: { token },
    })
      .then((res) => {
        if (cancelled) return
        if (!res?.data) {
          setErrorMsg('Data reset kata sandi tidak ditemukan atau tautan sudah kedaluwarsa.')
          setStatus('invalid')
          return
        }
        setPreview(res.data)
        setStatus('ready')
      })
      .catch((err: any) => {
        if (cancelled) return
        setErrorMsg(err.message || 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.')
        setStatus('invalid')
      })

    return () => {
      cancelled = true
    }
  }, [token])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) {
      toast.error('Kata sandi baru minimal 8 karakter')
      return
    }
    if (password !== confirmPassword) {
      toast.error('Konfirmasi kata sandi tidak cocok')
      return
    }

    setSubmitting(true)
    try {
      await apiFetch('/reset-password', {
        method: 'POST',
        auth: false,
        body: {
          token,
          password,
          confirm_password: confirmPassword,
        },
      })
      clearToken()
      toast.success('Kata sandi berhasil diatur ulang! Silakan masuk dengan kata sandi baru Anda.')
      setStatus('success')
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengatur ulang kata sandi')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-background">
      {/* Left brand panel */}
      <div className="relative hidden lg:flex flex-col justify-between bg-navy text-white p-12 overflow-hidden">
        <Link href="/login" className="relative z-10 inline-flex items-center gap-2 text-gold hover:text-gold-light transition-colors">
          <ArrowLeft className="h-4 w-4" /> Kembali ke Halaman Masuk
        </Link>
        <div className="relative z-10">
          <div className="mb-8">
            <img src="/logo.png" alt="CT ARSA Foundation & IKA" className="h-12 w-auto object-contain" />
            <div className="mt-3 text-sm text-gold font-medium">Pemulihan Akun E-Voting IKA SMAU CT ARSA</div>
          </div>
          <h1 className="font-serif text-4xl leading-tight mb-4">Atur Ulang,<br />Kata Sandi Baru Anda.</h1>
          <p className="text-white/75 max-w-md">
            Tetapkan kata sandi baru yang kuat untuk menjaga keamanan akun e-voting Anda. Setelah disimpan, seluruh sesi login lama akan otomatis dihentikan.
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-2 text-sm text-white/70">
          <ShieldCheck className="h-4 w-4 text-gold" /> Tautan Terenkripsi &amp; Sekali Pakai
        </div>
      </div>

      {/* Right panel */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8">
            <Link href="/" className="inline-block">
              <img src="/logo.png" alt="CT ARSA Foundation & IKA" className="h-9 w-auto object-contain" />
            </Link>
          </div>

          {status === 'validating' && (
            <div className="text-center py-10 space-y-4">
              <Loader2 className="h-8 w-8 animate-spin text-navy mx-auto" />
              <div>
                <h2 className="font-serif text-2xl text-navy">Memeriksa Tautan</h2>
                <p className="text-sm text-muted-foreground mt-1">Memeriksa tautan reset kata sandi...</p>
              </div>
            </div>
          )}

          {status === 'invalid' && (
            <div className="space-y-5">
              <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-serif text-2xl text-navy mb-2">Tautan Tidak Berlaku</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">{errorMsg}</p>
              </div>
              <div className="rounded-lg border border-border bg-secondary/40 p-3.5 text-xs text-muted-foreground">
                Tautan reset kata sandi hanya berlaku 1 kali dalam waktu terbatas. Anda dapat mengajukan tautan baru kapan saja.
              </div>
              <div className="space-y-2.5">
                <Button className="w-full bg-navy hover:bg-navy-light text-white h-11" onClick={() => router.push('/forgot-password')}>
                  Minta Tautan Baru
                </Button>
                <Button variant="outline" className="w-full h-11" onClick={() => router.push('/login')}>
                  Kembali ke Login
                </Button>
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-5">
              <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-serif text-2xl text-navy mb-2">Kata Sandi Diperbarui</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Kata sandi baru Anda telah tersimpan. Silakan masuk menggunakan email atau nomor HP terdaftar beserta kata sandi baru Anda.
                </p>
              </div>
              <Button className="w-full bg-navy hover:bg-navy-light text-white h-11" onClick={() => router.replace('/login')}>
                Masuk Sekarang
              </Button>
            </div>
          )}

          {status === 'ready' && preview && (
            <>
              <div className="mb-6">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-dark bg-gold/15 px-2.5 py-1 rounded-full mb-3">
                  <KeyRound className="h-3.5 w-3.5" /> Pengaturan Ulang Kata Sandi
                </div>
                <h2 className="font-serif text-3xl text-navy mb-1">Kata Sandi Baru</h2>
                <p className="text-sm text-muted-foreground">
                  Buat kata sandi baru untuk akun di bawah ini.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-4 mb-6 space-y-1.5 text-sm">
                <div className="font-semibold text-navy">{preview.name}</div>
                {preview.masked_email && (
                  <div className="text-xs text-muted-foreground">Email: <span className="text-foreground">{preview.masked_email}</span></div>
                )}
                {preview.expires_at && (
                  <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                    Tautan berlaku hingga: {fmtDate(preview.expires_at)}
                  </div>
                )}
              </div>

              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password">Kata Sandi Baru</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Minimal 8 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      required
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-navy"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi Baru</Label>
                  <Input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Ulangi kata sandi baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>

                <Button type="submit" className="w-full bg-navy hover:bg-navy-light text-white h-11" disabled={submitting}>
                  {submitting ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Menyimpan...</>
                  ) : (
                    'Simpan Kata Sandi Baru'
                  )}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-navy" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  )
}
