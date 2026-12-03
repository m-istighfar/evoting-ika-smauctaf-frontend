'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, ArrowLeft, ShieldCheck, Mail, CheckCircle2, RotateCcw } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const sendRequest = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase()
    if (!cleanEmail) {
      toast.error('Alamat email wajib diisi')
      return
    }
    setLoading(true)
    try {
      await apiFetch('/forgot-password', {
        method: 'POST',
        auth: false,
        body: { email: cleanEmail },
      })
      setSent(true)
      setCooldown(60)
      toast.success('Permintaan reset kata sandi telah diproses')
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengirim permintaan reset kata sandi')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await sendRequest(email)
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
          <h1 className="font-serif text-4xl leading-tight mb-4">Lupa Kata Sandi?<br />Pulihkan dengan Aman.</h1>
          <p className="text-white/75 max-w-md">
            Masukkan alamat email yang terdaftar dan sudah aktif. Kami akan mengirimkan tautan satu kali pakai untuk mengatur ulang kata sandi Anda.
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-2 text-sm text-white/70">
          <ShieldCheck className="h-4 w-4 text-gold" /> Tautan Terenkripsi &amp; Berlaku Terbatas
        </div>
      </div>

      {/* Right panel */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8 flex items-center justify-between">
            <Link href="/" className="inline-block">
              <img src="/logo.png" alt="CT ARSA Foundation & IKA" className="h-9 w-auto object-contain" />
            </Link>
            <Link href="/login" className="text-xs font-medium text-navy hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Login
            </Link>
          </div>

          {!sent ? (
            <>
              <div className="mb-6">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-dark bg-gold/15 px-2.5 py-1 rounded-full mb-3">
                  <Mail className="h-3.5 w-3.5" /> Reset Kata Sandi via Email
                </div>
                <h2 className="font-serif text-3xl text-navy mb-1">Lupa Kata Sandi</h2>
                <p className="text-sm text-muted-foreground">
                  Masukkan alamat email akun Anda yang sudah diaktivasi untuk menerima tautan pengaturan ulang kata sandi.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email">Alamat Email Terdaftar</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <Button type="submit" className="w-full bg-navy hover:bg-navy-light text-white h-11" disabled={loading}>
                  {loading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Mengirim Tautan...</>
                  ) : (
                    'Kirim Tautan Reset'
                  )}
                </Button>
              </form>

              <p className="text-xs text-muted-foreground mt-6 text-center">
                Belum pernah mengaktifkan akun?{' '}
                <Link href="/login" className="text-navy font-medium hover:underline">
                  Kembali ke halaman masuk
                </Link>{' '}
                atau hubungi panitia.
              </p>
            </>
          ) : (
            <div className="space-y-5">
              <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-serif text-2xl text-navy mb-2">Periksa Email Anda</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Jika email <strong className="text-navy">{email.trim().toLowerCase()}</strong> terdaftar dan akun sudah aktif, tautan reset kata sandi telah dikirim. Silakan periksa kotak masuk atau folder Spam Anda.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-secondary/40 p-3.5 text-xs text-muted-foreground space-y-1">
                <p>• Tautan hanya dapat digunakan <strong>1 kali</strong> dan berlaku selama <strong>30 menit</strong>.</p>
                <p>• Jika belum masuk setelah beberapa menit, pastikan alamat email benar atau kirim ulang.</p>
              </div>

              <div className="space-y-2.5">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-11 border-navy/20 text-navy hover:bg-navy/5"
                  disabled={loading || cooldown > 0}
                  onClick={() => sendRequest(email)}
                >
                  {loading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Mengirim Ulang...</>
                  ) : cooldown > 0 ? (
                    `Kirim Ulang dalam ${cooldown} dtk`
                  ) : (
                    <><RotateCcw className="h-4 w-4 mr-2" /> Kirim Ulang Tautan</>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-xs text-muted-foreground"
                  onClick={() => setSent(false)}
                >
                  Gunakan alamat email lain
                </Button>

                <Button asChild className="w-full bg-navy hover:bg-navy-light text-white h-11">
                  <Link href="/login">Kembali ke Halaman Masuk</Link>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
