'use client'

import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUI } from '@/hooks/use-ui'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { apiFetch, getStoredToken } from '@/lib/api-client'
import { compressImage, formatBytes } from '@/lib/compress-image'
import { ShieldCheck, Loader2, Upload, Check, ChevronRight, ArrowLeft, IdCard, MapPin, User, CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { LiveCameraCapture } from '@/components/kyc/camera-capture'

type Step = 'info' | 'name' | 'id' | 'live' | 'submitting' | 'done'

interface DocState {
  id: string | null
  url: string | null
  name: string
  uploading: boolean
}

const EMPTY_DOC: DocState = { id: null, url: null, name: '', uploading: false }

const ID_TYPES = [
  { code: 'driver_license', label: "Driver's License", desc: 'Valid driving permit' },
  { code: 'national_id', label: 'National ID', desc: 'Government-issued ID card' },
  { code: 'passport', label: 'Passport', desc: 'Valid passport booklet' },
]

export function KycModal() {
  const { kycOpen } = useUI()
  const { fetchMe, user } = useAuth()
  const { toast } = useToast()
  const [step, setStep] = useState<Step>('info')
  const [firstName, setFirstName] = useState('')
  const [fatherName, setFatherName] = useState('')
  const [grandfatherName, setGrandfatherName] = useState('')
  const [city, setCity] = useState('')
  const [idType, setIdType] = useState('')
  const [frontDoc, setFrontDoc] = useState<DocState>(EMPTY_DOC)
  const [backDoc, setBackDoc] = useState<DocState>(EMPTY_DOC)
  const [submitting, setSubmitting] = useState(false)
  const [selfieUploading, setSelfieUploading] = useState(false)
  const [liveKey, setLiveKey] = useState(0)
  const frontFileRef = useRef<HTMLInputElement>(null)
  const backFileRef = useRef<HTMLInputElement>(null)

  const open = kycOpen
  function close() {
    useUI.setState({ kycOpen: false })
  }

  // Reset when modal closes
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => {
        setStep('info'); setFirstName(''); setFatherName(''); setGrandfatherName(''); setCity(''); setIdType('')
        setFrontDoc(EMPTY_DOC); setBackDoc(EMPTY_DOC); setSelfieUploading(false); setLiveKey(0)
      }, 300)
      return () => clearTimeout(t)
    }
  }, [open])

  // NOTE: the first name field is intentionally NOT auto-filled from the
  // user profile. The user must type it themselves so the name on the KYC
  // application is exactly what they entered (legal requirement). The
  // field starts empty and can be freely edited/cleared.

  // Combine the 3 name fields into a full name for submission
  const fullName = `${firstName.trim()} ${fatherName.trim()} ${grandfatherName.trim()}`.trim()

  const status = user?.kycStatus || 'none'

  async function handleUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back',
  ) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast({ variant: 'destructive', title: 'Invalid file', description: 'Please select an image file (JPG, PNG, WEBP, HEIC, etc.)' })
      e.target.value = ''
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ variant: 'destructive', title: 'File too large', description: `Max 8 MB. Your file is ${(file.size / 1024 / 1024).toFixed(1)} MB` })
      e.target.value = ''
      return
    }
    const setUploading = side === 'front' ? setFrontDoc : setBackDoc
    setUploading((s) => ({ ...s, uploading: true }))
    try {
      // Compress in the browser first — dramatically reduces upload time.
      const originalSize = file.size
      const compressed = await compressImage(file)
      const compressedSize = compressed.size
      const savedPct = originalSize > 0 ? Math.round((1 - compressedSize / originalSize) * 100) : 0
      if (savedPct > 10) {
        toast({ title: 'Image compressed', description: `${formatBytes(originalSize)} → ${formatBytes(compressedSize)} (${savedPct}% smaller)` })
      }
      // Build multipart form with the `side` field so the backend knows
      // whether this is the front or back of the ID.
      const form = new FormData()
      form.append('file', compressed)
      form.append('side', side)
      const token = getStoredToken()
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      const res = await fetch('/api/kyc/upload', { method: 'POST', body: form, headers })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error((data as any)?.error || 'Upload failed')
      const parsed = data as { id: string; url: string; side: string }
      setUploading({
        id: parsed.id,
        url: parsed.url,
        name: compressed.name,
        uploading: false,
      })
      toast({ title: `${side === 'back' ? 'Back' : 'Front'} of ID uploaded` })
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Upload failed', description: err.message || 'Could not upload image.' })
      setUploading((s) => ({ ...s, uploading: false }))
      e.target.value = ''
    }
  }

  /** Upload one live-verification snapshot (side='selfie') via the KYC upload API. */
  async function uploadSnapshot(blob: Blob): Promise<string> {
    const form = new FormData()
    form.append('file', blob, `live-photo-${Date.now()}.jpg`)
    form.append('side', 'selfie')
    const token = getStoredToken()
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    const res = await fetch('/api/kyc/upload', { method: 'POST', body: form, headers })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error((data as any)?.error || 'Live photo upload failed')
    return (data as any).id as string
  }

  /** Live camera verification finished — upload snapshots, then submit. */
  async function handleLiveCaptured({ snapshots }: { snapshots: Blob[] }) {
    setSelfieUploading(true)
    try {
      // Upload sequentially — concurrent writes can lock the SQLite db.
      const selfieIds: string[] = []
      for (const blob of snapshots) {
        selfieIds.push(await uploadSnapshot(blob))
      }
      await submit(selfieIds)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Live verification failed', description: err.message || 'Could not upload the live photo. Please retry.' })
      setLiveKey((k) => k + 1) // remount the camera so the user can retry
    } finally {
      setSelfieUploading(false)
    }
  }

  async function submit(selfieIds: string[] = []) {
    setSubmitting(true)
    setStep('submitting')
    try {
      const documents = [frontDoc.id, backDoc.id, ...selfieIds].filter((d): d is string => !!d)
      await apiFetch('/api/kyc', {
        method: 'POST',
        body: JSON.stringify({ fullName, city, idType, documents }),
      })
      await fetchMe()
      setStep('done')
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Submission failed', description: err.message })
      setStep('live')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="max-w-[480px] w-[calc(100%-2rem)] glass-strong border-border/40 max-h-[90vh] overflow-y-auto custom-scroll">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle className="text-lg font-bold">Identity Verification (KYC)</DialogTitle>
            <DialogDescription className="text-xs">Verify your identity to unlock unlimited deposits & withdrawals</DialogDescription>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* STATUS VIEW — when already submitted */}
          {step === 'info' && status !== 'none' && status !== 'rejected' && (
            <motion.div key="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4 py-2">
              {status === 'pending' && (
                <div className="flex flex-col items-center py-4 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary ring-2 ring-primary/30">
                    <Clock className="h-8 w-8" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">Under Review</h3>
                  <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    Your KYC application is being reviewed by our admin team. You'll be notified once it's approved or rejected. This usually takes a few hours.
                  </p>
                </div>
              )}
              {status === 'approved' && (
                <div className="flex flex-col items-center py-4 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-up/15 text-up ring-2 ring-up/30">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">Verified ✓</h3>
                  <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    Your identity has been verified. You now have unlimited deposit and withdrawal limits.
                  </p>
                </div>
              )}
              {user?.kycFullName && (
                <div className="rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                  <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Full Name</span><span className="font-semibold">{user.kycFullName}</span></div>
                  <div className="flex justify-between py-0.5"><span className="text-muted-foreground">City</span><span className="font-semibold">{user.kycCity}</span></div>
                  <div className="flex justify-between py-0.5"><span className="text-muted-foreground">ID Type</span><span className="font-semibold">{ID_TYPES.find((t) => t.code === user.kycIdType)?.label || user.kycIdType}</span></div>
                  <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Submitted</span><span className="font-semibold">{user.kycSubmittedAt ? new Date(user.kycSubmittedAt).toLocaleDateString() : '—'}</span></div>
                </div>
              )}
              <Button className="w-full" variant="outline" onClick={close}>Close</Button>
            </motion.div>
          )}

          {/* REJECTED VIEW — allow re-submission */}
          {step === 'info' && status === 'rejected' && (
            <motion.div key="rejected" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4 py-2">
              <div className="flex flex-col items-center py-4 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-down/15 text-down ring-2 ring-down/30">
                  <XCircle className="h-8 w-8" />
                </div>
                <h3 className="mt-4 text-lg font-bold">KYC Rejected</h3>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  {user?.kycRejectReason || 'Your KYC application was rejected. You can re-submit your verification.'}
                </p>
              </div>
              <Button className="w-full bg-primary font-semibold text-primary-foreground" onClick={() => setStep('name')}>
                Re-submit Verification
              </Button>
            </motion.div>
          )}

          {/* STEP 1: Full name + city */}
          {step === 'info' && status === 'none' && (
            <motion.div key="start" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4 py-2">
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-[11px] text-muted-foreground">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary"><AlertCircle className="h-3.5 w-3.5" /> Deposit limit</div>
                Without KYC verification, you can deposit up to <b className="text-foreground">$500 USD</b> total. Verify your identity to unlock <b className="text-foreground">unlimited deposits & withdrawals</b>.
              </div>
              <Button className="w-full bg-primary font-semibold text-primary-foreground" onClick={() => setStep('name')}>
                Start Verification <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
              <Button className="w-full" variant="outline" onClick={close}>Later</Button>
            </motion.div>
          )}

          {/* STEP 1a: Full name + city */}
          {step === 'name' && (
            <motion.div key="name" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <Stepper active={1} />
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground"><User className="mr-1 inline h-3 w-3" />First Name</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="First Name" className="bg-secondary/40" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground"><User className="mr-1 inline h-3 w-3" />Father's Name</Label>
                  <Input value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="Father's Name" className="bg-secondary/40" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground"><User className="mr-1 inline h-3 w-3" />Grandfather's Name</Label>
                  <Input value={grandfatherName} onChange={(e) => setGrandfatherName(e.target.value)} placeholder="Grandfather's Name" className="bg-secondary/40" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground"><MapPin className="mr-1 inline h-3 w-3" />City where you live</Label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="bg-secondary/40" />
                </div>
              </div>
              <Button
                className="w-full bg-primary font-semibold text-primary-foreground"
                disabled={firstName.trim().length < 2 || fatherName.trim().length < 2 || grandfatherName.trim().length < 2 || city.trim().length < 2}
                onClick={() => setStep('id')}
              >
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
              <button onClick={() => setStep('info')} className="w-full text-center text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-1 inline h-3 w-3" />Back</button>
            </motion.div>
          )}

          {/* STEP 1b: ID type + upload (front + back) */}
          {step === 'id' && (
            <motion.div key="id" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <Stepper active={2} />

              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground"><IdCard className="mr-1 inline h-3 w-3" />Choose your ID type</Label>
                <div className="space-y-2">
                  {ID_TYPES.map((t) => (
                    <button
                      key={t.code}
                      onClick={() => setIdType(t.code)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                        idType === t.code ? 'border-primary bg-primary/10' : 'border-border bg-secondary/30 hover:border-primary/40'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold">{t.label}</div>
                        <div className="text-[10px] text-muted-foreground">{t.desc}</div>
                      </div>
                      {idType === t.code && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Upload FRONT of ID */}
              <UploadField
                label="Front of ID"
                doc={frontDoc}
                onClick={() => frontFileRef.current?.click()}
              />
              <input ref={frontFileRef} type="file" accept="image/*,.heic,.heif,.avif" className="hidden" onChange={(e) => handleUpload(e, 'front')} />

              {/* Upload BACK of ID */}
              <UploadField
                label="Back of ID"
                doc={backDoc}
                onClick={() => backFileRef.current?.click()}
              />
              <input ref={backFileRef} type="file" accept="image/*,.heic,.heif,.avif" className="hidden" onChange={(e) => handleUpload(e, 'back')} />

              <Button
                className="w-full bg-primary font-semibold text-primary-foreground"
                disabled={!idType || !frontDoc.id || !backDoc.id || submitting}
                onClick={() => setStep('live')}
              >
                Continue to Live Verification <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
              <button onClick={() => setStep('name')} className="w-full text-center text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-1 inline h-3 w-3" />Back</button>
            </motion.div>
          )}

          {/* STEP 2: Live camera verification (still JPEG snapshots only — no video) */}
          {step === 'live' && (
            <motion.div key="live" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <Stepper active={3} />
              <LiveCameraCapture
                key={liveKey}
                duration={4}
                onCaptured={handleLiveCaptured}
                onSkip={() => submit()}
              />
              {selfieUploading && (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-secondary/30 py-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  Uploading live photos & submitting…
                </div>
              )}
              {!selfieUploading && (
                <button onClick={() => setStep('id')} className="w-full text-center text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-1 inline h-3 w-3" />Back</button>
              )}
            </motion.div>
          )}

          {/* SUBMITTING */}
          {step === 'submitting' && (
            <motion.div key="submitting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-8">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="mt-3 text-sm text-muted-foreground">Submitting your verification…</p>
            </motion.div>
          )}

          {/* DONE */}
          {step === 'done' && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary ring-2 ring-primary/30">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="mt-4 text-lg font-bold">Submitted for Review</h3>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                Your KYC application has been submitted. Our admin team will review it shortly. You'll be notified once it's approved.
              </p>
              <Button className="mt-5 w-full bg-primary font-semibold text-primary-foreground" onClick={close}>Done</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}

/** 3-stage progress indicator: Personal Info → ID Document → Live Check */
function Stepper({ active }: { active: 1 | 2 | 3 }) {
  const stages = ['Personal Info', 'ID Document', 'Live Check']
  return (
    <div className="flex items-center gap-1.5 text-[10px] font-semibold">
      {stages.map((label, i) => {
        const n = i + 1
        const isActive = n === active
        const isDone = n < active
        return (
          <div key={label} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-muted-foreground/40">·</span>}
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : isDone
                  ? 'bg-primary/15 text-primary'
                  : 'border border-border text-muted-foreground'
              }`}
            >
              {isDone ? <Check className="h-3 w-3" /> : n}
            </span>
            <span className={isActive ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
          </div>
        )
      })}
    </div>
  )
}

/**
 * A reusable upload tile for one side (front | back) of the ID. Shows the
 * file picker button, the chosen file name, an uploading spinner, a done
 * checkmark, and — once uploaded — a small preview image.
 */
function UploadField({
  label,
  doc,
  onClick,
}: {
  label: string
  doc: DocState
  onClick: () => void
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-xl border border-dashed border-border bg-secondary/30 p-3 text-left transition-colors hover:border-primary/50"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Upload className="h-4 w-4" /></div>
        <div className="flex-1">
          <div className="text-xs font-semibold">{doc.name || `Click to upload ${label.toLowerCase()}`}</div>
          <div className="text-[10px] text-muted-foreground">Any image type · max 8MB</div>
        </div>
        {doc.uploading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
        {doc.url && !doc.uploading && <Check className="h-4 w-4 text-up" />}
      </button>
      {doc.url && (
        <div className="rounded-lg border border-border overflow-hidden">
          <img src={doc.url} alt={label} className="w-full max-h-[120px] object-cover bg-black/30" />
        </div>
      )}
    </div>
  )
}
