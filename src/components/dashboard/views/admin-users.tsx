'use client'

import { useEffect, useState, useCallback } from 'react'
import { apiFetch, getStoredToken } from '@/lib/api-client'
import { useToast } from '@/hooks/use-toast'
import { formatTokenAmount, formatUsd, timeAgo } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { motion } from 'framer-motion'
import { TokenIcon } from '@/components/common/token-icon'
import { VerifiedAvatar } from '@/components/common/verified-avatar'
import {
  Search, Loader2, ShieldCheck, Ban, Trash2, Send, Gift,
  Lock, Unlock, AlertTriangle, Mail, AtSign, Hash,
  Download, ExternalLink, KeyRound, IdCard, MapPin, User as UserIcon, Clock,
  ArrowDownToLine, CreditCard, Bell, Pencil, Check, X as XIcon, Info as InfoIcon,
  CheckCircle2, AlertOctagon, Fingerprint, Smartphone, Scale, FileText,
} from 'lucide-react'

interface SearchUser {
  id: string
  uid: string
  username: string | null
  email: string
  name: string | null
  avatarUrl: string | null
  isBlocked: boolean
  createdAt: string
  totalUsd: number
}

interface KycDoc {
  id: string
  side: string
  fileName: string
  mimeType: string
  size: number
  deleteAfter: string | null
}
interface KycApplicationRow {
  id: string
  fullName: string
  city: string
  idType: string
  status: string
  rejectReason: string | null
  submittedAt: string
  reviewedAt: string | null
  documents: KycDoc[]
}

interface UserNotification {
  id: string
  title: string
  message: string
  type: string // info | success | warning
  read: boolean
  createdAt: string
}

interface UserTransaction {
  id: string
  type: string // deposit | withdraw | transfer_in | transfer_out | airdrop | refund
  token: string
  amount: number
  status: string // pending | completed | failed
  counterpartyUid: string | null
  network: string | null
  address: string | null
  note: string | null
  createdAt: string
}

interface UserDetail {
  user: {
    id: string; uid: string; username: string | null; email: string; name: string | null
    avatarUrl: string | null; isBlocked: boolean; blockedReason: string | null
    provider: string; country: string | null; phone: string | null; createdAt: string
    visitorId: string | null
    // KYC summary (denormalized onto User)
    kycStatus: string | null
    kycSubmittedAt: string | null
    kycApprovedAt: string | null
    kycFullName: string | null
    kycCity: string | null
    kycIdType: string | null
    kycRejectReason: string | null
    // Terms of Service acceptance (legal proof)
    agreedToS: boolean
    tosVersion: string | null
    tosAgreedAt: string | null
    tosAgreedIp: string | null
    // Whether a bcrypt password hash is set (Google-only users have none)
    hasPassword: boolean
  }
  balances: { symbol: string; name: string; amount: number; usdValue: number; price: number; color: string; icon: string }[]
  totalUsd: number
  transactions: UserTransaction[]
  notifications: UserNotification[]
  kycApplications: KycApplicationRow[]
}

const TOKENS = ['USDT', 'USDC', 'BTC', 'ETH', 'SOL', 'TRX', 'TON']

const ID_LABELS: Record<string, string> = {
  driver_license: "Driver's License",
  national_id: 'National ID',
  passport: 'Passport',
}

export function UsersAdmin() {
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchUser[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [acting, setActing] = useState<string | null>(null)
  // notify + reward + deduct dialogs
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [rewardOpen, setRewardOpen] = useState(false)
  const [deductOpen, setDeductOpen] = useState(false)
  const [notifTitle, setNotifTitle] = useState('')
  const [notifMsg, setNotifMsg] = useState('')
  const [rewardToken, setRewardToken] = useState('USDT')
  const [rewardAmount, setRewardAmount] = useState('')
  const [rewardNote, setRewardNote] = useState('')
  const [deductToken, setDeductToken] = useState('USDT')
  const [deductAmount, setDeductAmount] = useState('')
  const [deductNote, setDeductNote] = useState('')
  const [cardDeductOpen, setCardDeductOpen] = useState(false)
  const [cardDeductAmount, setCardDeductAmount] = useState('')
  const [cardDeductNote, setCardDeductNote] = useState('')
  const [warningOpen, setWarningOpen] = useState(false)
  const [warningTitle, setWarningTitle] = useState('')
  const [warningMsg, setWarningMsg] = useState('')
  // Notification edit/delete state
  const [editingNotifId, setEditingNotifId] = useState<string | null>(null)
  const [editNotifTitle, setEditNotifTitle] = useState('')
  const [editNotifMsg, setEditNotifMsg] = useState('')
  const [editNotifType, setEditNotifType] = useState('info')
  const [notifSaving, setNotifSaving] = useState(false)
  const [notifDeleting, setNotifDeleting] = useState<string | null>(null)
  // Transaction detail expand + edit/delete state
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null)
  const [editingTxId, setEditingTxId] = useState<string | null>(null)
  const [editTxType, setEditTxType] = useState('deposit')
  const [editTxToken, setEditTxToken] = useState('USDT')
  const [editTxAmount, setEditTxAmount] = useState('')
  const [editTxStatus, setEditTxStatus] = useState('completed')
  const [editTxNote, setEditTxNote] = useState('')
  const [editTxNetwork, setEditTxNetwork] = useState('')
  const [editTxAddress, setEditTxAddress] = useState('')
  const [editTxCounterparty, setEditTxCounterparty] = useState('')
  const [txSaving, setTxSaving] = useState(false)
  const [txDeleting, setTxDeleting] = useState<string | null>(null)
  // Device ban state
  const [deviceBanned, setDeviceBanned] = useState(false)
  const [deviceLoading, setDeviceLoading] = useState(false)
  const [banReason, setBanReason] = useState('')

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return }
    setSearching(true)
    try {
      const data = await apiFetch<{ users: SearchUser[] }>(`/api/admin/users/search?q=${encodeURIComponent(q.trim())}`)
      setResults(data.users)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Search failed', description: err.message })
    } finally {
      setSearching(false)
    }
  }, [toast])

  useEffect(() => {
    const id = setTimeout(() => search(query), 350)
    return () => clearTimeout(id)
  }, [query, search])

  const loadDetail = useCallback(async (userId: string) => {
    if (!getStoredToken()) return
    setLoadingDetail(true)
    try {
      const data = await apiFetch<UserDetail>(`/api/admin/users/detail?userId=${userId}`)
      setDetail(data)
      // Fetch this user's device ban status in parallel (non-fatal if it fails)
      setDeviceBanned(false)
      apiFetch<{ banned: boolean }>(`/api/admin/users/devices?userId=${userId}`)
        .then((d) => setDeviceBanned(!!d.banned))
        .catch(() => {})
    } catch (err: any) {
      // Silently skip auth errors (happens during logout)
      const msg = String(err?.message || '')
      if (msg.includes('401') || msg.toLowerCase().includes('unauthorized')) return
      toast({ variant: 'destructive', title: 'Failed to load', description: err.message })
    } finally {
      setLoadingDetail(false)
    }
  }, [toast])

  useEffect(() => {
    if (selectedId) loadDetail(selectedId)
  }, [selectedId, loadDetail])

  async function act(kind: 'block' | 'unblock' | 'delete', extra?: { reason?: string }) {
    if (!detail) return
    setActing(kind)
    try {
      const body = kind === 'block' ? { userId: detail.user.id, reason: extra?.reason } : { userId: detail.user.id }
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/${kind}`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      toast({ title: kind === 'block' ? 'User Blocked' : kind === 'unblock' ? 'User Unblocked' : 'User Deleted', description: res.message })
      if (kind === 'delete') {
        setDetail(null)
        setSelectedId(null)
        setQuery('')
        setResults([])
      } else {
        await loadDetail(detail.user.id)
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Action failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  async function sendNotify() {
    if (!detail) return
    setActing('notify')
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/notify`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, title: notifTitle, message: notifMsg }),
      })
      toast({ title: 'Notification sent', description: res.message })
      setNotifyOpen(false); setNotifTitle(''); setNotifMsg('')
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  async function sendReward() {
    if (!detail) return
    setActing('reward')
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/reward`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, token: rewardToken, amount: Number(rewardAmount), note: rewardNote }),
      })
      toast({ title: 'Reward sent 🎁', description: res.message })
      setRewardOpen(false); setRewardAmount(''); setRewardNote('')
      await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  async function sendDeduct() {
    if (!detail) return
    setActing('deduct')
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/deduct`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, token: deductToken, amount: Number(deductAmount), note: deductNote }),
      })
      toast({ title: 'Funds deducted', description: res.message })
      setDeductOpen(false); setDeductAmount(''); setDeductNote('')
      await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  async function sendCardDeduct() {
    if (!detail) return
    setActing('cardDeduct')
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/card-deduct`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, amount: Number(cardDeductAmount), note: cardDeductNote }),
      })
      toast({ title: 'Card funds deducted', description: res.message })
      setCardDeductOpen(false); setCardDeductAmount(''); setCardDeductNote('')
      await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  async function sendWarning() {
    if (!detail) return
    setActing('warning')
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/warning`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, title: warningTitle, message: warningMsg }),
      })
      toast({ title: 'Warning sent ⚠️', description: res.message })
      setWarningOpen(false); setWarningTitle(''); setWarningMsg('')
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setActing(null)
    }
  }

  function startEditNotif(n: UserNotification) {
    setEditingNotifId(n.id)
    setEditNotifTitle(n.title)
    setEditNotifMsg(n.message)
    setEditNotifType(n.type || 'info')
  }

  function cancelEditNotif() {
    setEditingNotifId(null)
    setEditNotifTitle(''); setEditNotifMsg(''); setEditNotifType('info')
  }

  async function saveEditNotif(id: string) {
    if (!editNotifTitle.trim() || !editNotifMsg.trim()) {
      toast({ variant: 'destructive', title: 'Required', description: 'Title and message cannot be empty.' })
      return
    }
    setNotifSaving(true)
    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/users/notifications`, {
        method: 'PATCH',
        body: JSON.stringify({ id, title: editNotifTitle, message: editNotifMsg, type: editNotifType }),
      })
      toast({ title: 'Notification updated', description: 'The user will see the edited text next time they open notifications.' })
      cancelEditNotif()
      if (detail) await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setNotifSaving(false)
    }
  }

  async function deleteNotif(id: string) {
    if (!confirm('Delete this notification permanently? The user will no longer see it.')) return
    setNotifDeleting(id)
    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/users/notifications`, {
        method: 'DELETE',
        body: JSON.stringify({ id }),
      })
      toast({ title: 'Notification deleted' })
      if (detail) await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setNotifDeleting(null)
    }
  }

  function startEditTx(t: UserTransaction) {
    setEditingTxId(t.id)
    setEditTxType(t.type || 'deposit')
    setEditTxToken(t.token || 'USDT')
    setEditTxAmount(String(t.amount ?? ''))
    setEditTxStatus(t.status || 'completed')
    setEditTxNote(t.note || '')
    setEditTxNetwork(t.network || '')
    setEditTxAddress(t.address || '')
    setEditTxCounterparty(t.counterpartyUid || '')
  }

  function cancelEditTx() {
    setEditingTxId(null)
    setEditTxType('deposit'); setEditTxToken('USDT'); setEditTxAmount('')
    setEditTxStatus('completed'); setEditTxNote(''); setEditTxNetwork('')
    setEditTxAddress(''); setEditTxCounterparty('')
  }

  async function saveEditTx(id: string) {
    if (!editTxAmount || Number.isNaN(Number(editTxAmount))) {
      toast({ variant: 'destructive', title: 'Required', description: 'Enter a valid amount.' })
      return
    }
    setTxSaving(true)
    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/users/transactions`, {
        method: 'PATCH',
        body: JSON.stringify({
          id,
          type: editTxType,
          token: editTxToken,
          amount: Number(editTxAmount),
          status: editTxStatus,
          note: editTxNote,
          network: editTxNetwork,
          address: editTxAddress,
          counterpartyUid: editTxCounterparty,
        }),
      })
      toast({ title: 'Transaction updated', description: 'The transaction record has been saved.' })
      cancelEditTx()
      if (detail) await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setTxSaving(false)
    }
  }

  async function deleteTx(id: string) {
    if (!confirm('Delete this transaction permanently? This cannot be undone and will remove it from the user\'s history.')) return
    setTxDeleting(id)
    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/users/transactions`, {
        method: 'DELETE',
        body: JSON.stringify({ id }),
      })
      toast({ title: 'Transaction deleted' })
      if (detail) await loadDetail(detail.user.id)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setTxDeleting(null)
    }
  }

  async function banUserDevice() {
    if (!detail) return
    if (!detail.user.visitorId) {
      toast({ variant: 'destructive', title: 'No device fingerprint', description: 'This user signed up before device tracking was enabled, so there is no fingerprint to ban.' })
      return
    }
    if (!confirm(`Ban this user's device? They will no longer be able to create new accounts from this device. ${banReason ? `\n\nReason: ${banReason}` : ''}`)) return
    setDeviceLoading(true)
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/ban-device`, {
        method: 'POST',
        body: JSON.stringify({ userId: detail.user.id, reason: banReason || undefined }),
      })
      toast({ title: 'Device banned 🔒', description: res.message })
      setDeviceBanned(true)
      setBanReason('')
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setDeviceLoading(false)
    }
  }

  async function unbanUserDevice() {
    if (!detail?.user.visitorId) return
    if (!confirm('Un-ban this device? New signups from it will be allowed again.')) return
    setDeviceLoading(true)
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/admin/users/ban-device`, {
        method: 'DELETE',
        body: JSON.stringify({ visitorId: detail.user.visitorId }),
      })
      toast({ title: 'Device un-banned', description: res.message })
      setDeviceBanned(false)
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed', description: err.message })
    } finally {
      setDeviceLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <ShieldCheck className="h-6 w-6 text-gold" /> User Management
        </h2>
        <p className="text-sm text-muted-foreground">Search by username, UID, email, or name — then view balances, block, delete, notify, or reward.</p>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search username, UID, email, or name…"
          className="border-border bg-card pl-10"
        />
        {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>

      {/* Search results */}
      {query.trim() && (
        <div className="overflow-hidden glass-card rounded-2xl shadow-premium">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-sm text-muted-foreground">
              <Search className="mb-2 h-7 w-7 opacity-30" />
              No users found
            </div>
          ) : (
            results.map((u) => (
              <button
                key={u.id}
                onClick={() => setSelectedId(u.id)}
                className="flex w-full items-center gap-3 border-b border-border/50 px-4 py-3 text-left last:border-0 transition-colors hover:bg-secondary/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gold/15 text-sm font-bold text-gold">
                  {(u.username || u.email)[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold truncate">@{u.username || '—'}</span>
                    {u.isBlocked && <span className="rounded bg-down/15 px-1.5 py-0.5 text-[9px] font-bold text-down">BLOCKED</span>}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">{u.email} · UID {u.uid}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold">{formatUsd(u.totalUsd)}</div>
                  <div className="text-[10px] text-muted-foreground">{timeAgo(u.createdAt)}</div>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* User detail drawer */}
      <Sheet open={!!selectedId} onOpenChange={(v) => !v && (setSelectedId(null), setDetail(null))}>
        <SheetContent className="w-full overflow-y-auto border-border bg-card sm:max-w-lg">
          {loadingDetail || !detail ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-gold" />
            </div>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  User @{detail.user.username || '—'}
                  {detail.user.isBlocked && <span className="rounded bg-down/15 px-1.5 py-0.5 text-[10px] font-bold text-down">BLOCKED</span>}
                </SheetTitle>
                <SheetDescription>UID {detail.user.uid} · joined {timeAgo(detail.user.createdAt)}</SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-5">
                {/* Profile picture + identity summary */}
                <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-secondary/30 p-4 text-center">
                  <VerifiedAvatar
                    src={detail.user.avatarUrl}
                    fallback={(detail.user.username || detail.user.email)[0].toUpperCase()}
                    size="lg"
                    verified={detail.user.kycStatus === 'approved'}
                  />
                  <div className="mt-1 text-base font-bold leading-tight">
                    {detail.user.name || `@${detail.user.username || '—'}`}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <KycBadge status={detail.user.kycStatus} />
                    {detail.user.isBlocked && (
                      <span className="rounded bg-down/15 px-1.5 py-0.5 text-[9px] font-bold text-down">BLOCKED</span>
                    )}
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
                      {detail.user.provider === 'google' ? 'GOOGLE' : 'CREDENTIALS'}
                    </span>
                  </div>
                </div>

                {/* Email — prominent */}
                <a
                  href={`mailto:${detail.user.email}`}
                  className="flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/5 p-3 transition-colors hover:bg-gold/10"
                >
                  <Mail className="h-5 w-5 shrink-0 text-gold" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</div>
                    <div className="truncate text-sm font-semibold text-foreground">{detail.user.email}</div>
                  </div>
                </a>

                {/* Profile info */}
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-xs">
                  <Info icon={AtSign} label="Username" value={`@${detail.user.username || '—'}`} />
                  <Info icon={Hash} label="UID" value={detail.user.uid} />
                  <Info icon={Mail} label="Phone" value={detail.user.phone || '—'} />
                  <Info icon={Mail} label="Country" value={detail.user.country || '—'} />
                </div>

                {/* Password — never show plaintext, just note it's hashed */}
                <div className="rounded-xl border border-border bg-secondary/20 p-3">
                  <div className="flex items-center gap-2 text-xs">
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Password</div>
                      {detail.user.hasPassword ? (
                        <>
                          <div className="font-mono text-sm font-semibold tracking-wider text-foreground">
                            •••••••• <span className="text-[10px] font-normal text-muted-foreground">(hashed for security)</span>
                          </div>
                          <div className="mt-1 text-[10px] leading-snug text-muted-foreground">
                            Stored as a one-way bcrypt hash. Plaintext is never saved and cannot be recovered — the user must reset it if forgotten.
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-semibold text-foreground">No password set</div>
                          <div className="mt-1 text-[10px] leading-snug text-muted-foreground">
                            This account signs in with Google only.
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* KYC section */}
                <div className="rounded-xl border border-border bg-secondary/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5" /> KYC Verification
                    </div>
                    <KycBadge status={detail.user.kycStatus} />
                  </div>
                  {detail.user.kycStatus && detail.user.kycStatus !== 'none' ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <Info icon={UserIcon} label="Full Name" value={detail.user.kycFullName || '—'} />
                      <Info icon={MapPin} label="City" value={detail.user.kycCity || '—'} />
                      <Info icon={IdCard} label="ID Type" value={ID_LABELS[detail.user.kycIdType || ''] || detail.user.kycIdType || '—'} />
                      <Info icon={Clock} label="Submitted" value={detail.user.kycSubmittedAt ? new Date(detail.user.kycSubmittedAt).toLocaleDateString() : '—'} />
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">User has not submitted KYC verification.</div>
                  )}

                  {detail.user.kycStatus === 'rejected' && detail.user.kycRejectReason && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-down/40 bg-down/5 p-2 text-[11px] text-down">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>Reject reason: {detail.user.kycRejectReason}</span>
                    </div>
                  )}

                  {/* KYC documents (front + back) — only visible if they still exist in DB */}
                  {detail.kycApplications.length > 0 && (
                    <div className="mt-3 space-y-3">
                      {detail.kycApplications.map((app) => (
                        <div key={app.id} className="rounded-lg border border-border/60 bg-secondary/30 p-2">
                          <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>Application · {app.status}</span>
                            <span>{new Date(app.submittedAt).toLocaleDateString()}</span>
                          </div>
                          {app.documents.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2">
                              {app.documents.map((doc) => (
                                <div key={doc.id} className="space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                                      {doc.side === 'selfie' ? 'Live Verification Photo' : doc.side === 'back' ? 'Back of ID' : 'Front of ID'}
                                      {doc.side === 'selfie' && (
                                        <span className="rounded-full bg-up/15 px-1.5 py-0.5 text-[8px] font-black tracking-widest text-up ring-1 ring-up/30">LIVE</span>
                                      )}
                                    </span>
                                    {doc.deleteAfter && (
                                      <span className="text-[9px] text-muted-foreground">
                                        Auto-deletes {new Date(doc.deleteAfter).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                  <div className="rounded border border-border overflow-hidden">
                                    <img
                                      src={`/api/kyc/document?id=${doc.id}`}
                                      alt={doc.side === 'selfie' ? 'Live verification photo' : `${doc.side} of ID`}
                                      className="w-full max-h-[180px] object-contain bg-black/30"
                                    />
                                  </div>
                                  <div className="flex gap-1.5">
                                    <a
                                      href={`/api/kyc/document?id=${doc.id}&download=true`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="flex-1"
                                    >
                                      <Button size="sm" variant="outline" className="h-7 w-full text-[10px]">
                                        <Download className="mr-1 h-3 w-3" /> Download
                                      </Button>
                                    </a>
                                    <a
                                      href={`/api/kyc/document?id=${doc.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="flex-1"
                                    >
                                      <Button size="sm" variant="outline" className="h-7 w-full text-[10px]">
                                        <ExternalLink className="mr-1 h-3 w-3" /> Open
                                      </Button>
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded border border-dashed border-border p-2 text-center text-[10px] text-muted-foreground">
                              ID documents auto-deleted (retention period expired)
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {detail.user.isBlocked && detail.user.blockedReason && (
                  <div className="flex items-start gap-2 rounded-lg border border-down/40 bg-down/5 p-2.5 text-[11px] text-down">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>Blocked reason: {detail.user.blockedReason}</span>
                  </div>
                )}

                {/* Total balance */}
                <div className="rounded-xl border border-gold/30 bg-gold/5 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Total Balance</div>
                  <div className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">{formatUsd(detail.totalUsd)}</div>
                </div>

                {/* Token balances */}
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Token Holdings</div>
                  <div className="space-y-1.5">
                    {detail.balances.map((b) => (
                      <div key={b.symbol} className="flex items-center gap-2 rounded-lg border border-border bg-secondary/20 px-3 py-2">
                        <TokenIcon symbol={b.symbol} iconUrl={(b as any).iconUrl} icon={b.icon} color={b.color} size={28} />
                        <div className="flex-1">
                          <div className="text-xs font-bold">{b.symbol}</div>
                          <div className="text-[10px] text-muted-foreground">{b.name}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-sm font-semibold">{formatTokenAmount(b.amount, b.symbol)}</div>
                          <div className="text-[10px] text-muted-foreground">{formatUsd(b.usdValue)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent transactions — expandable + editable */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Recent Transactions
                    </div>
                    {detail.transactions.length > 0 && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
                        {detail.transactions.length} record{detail.transactions.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto custom-scroll">
                    {detail.transactions.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground">No transactions</div>
                    ) : (
                      detail.transactions.map((t) => {
                        const isExpanded = expandedTxId === t.id
                        const isEditing = editingTxId === t.id
                        const typeMeta: Record<string, { label: string; cls: string }> = {
                          deposit: { label: 'DEPOSIT', cls: 'bg-up/15 text-up' },
                          withdraw: { label: 'WITHDRAW', cls: 'bg-down/15 text-down' },
                          transfer_in: { label: 'TRANSFER IN', cls: 'bg-up/15 text-up' },
                          transfer_out: { label: 'TRANSFER OUT', cls: 'bg-down/15 text-down' },
                          airdrop: { label: 'AIRDROP', cls: 'bg-gold/15 text-gold' },
                          refund: { label: 'REFUND', cls: 'bg-gold/15 text-gold' },
                        }
                        const tm = typeMeta[t.type] || { label: t.type?.toUpperCase() || 'TX', cls: 'bg-secondary text-muted-foreground' }
                        const statusCls =
                          t.status === 'completed' ? 'text-up' :
                          t.status === 'pending' ? 'text-gold' : 'text-down'
                        return (
                          <div key={t.id} className={`rounded-lg border bg-secondary/20 text-[11px] ${isEditing ? 'border-gold/50 ring-1 ring-gold/20' : 'border-border/50'}`}>
                            {isEditing ? (
                              <div className="space-y-2 p-2.5">
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Type</Label>
                                    <Select value={editTxType} onValueChange={setEditTxType}>
                                      <SelectTrigger className="h-8 bg-card text-xs"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="deposit">Deposit</SelectItem>
                                        <SelectItem value="withdraw">Withdraw</SelectItem>
                                        <SelectItem value="transfer_in">Transfer In</SelectItem>
                                        <SelectItem value="transfer_out">Transfer Out</SelectItem>
                                        <SelectItem value="airdrop">Airdrop</SelectItem>
                                        <SelectItem value="refund">Refund</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Token</Label>
                                    <Select value={editTxToken} onValueChange={setEditTxToken}>
                                      <SelectTrigger className="h-8 bg-card text-xs"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        {TOKENS.map((tk) => <SelectItem key={tk} value={tk}>{tk}</SelectItem>)}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Amount</Label>
                                    <Input type="number" step="any" value={editTxAmount} onChange={(e) => setEditTxAmount(e.target.value)} className="h-8 bg-card text-xs" />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Status</Label>
                                    <Select value={editTxStatus} onValueChange={setEditTxStatus}>
                                      <SelectTrigger className="h-8 bg-card text-xs"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="completed">Completed</SelectItem>
                                        <SelectItem value="pending">Pending</SelectItem>
                                        <SelectItem value="failed">Failed</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Note</Label>
                                  <Input value={editTxNote} onChange={(e) => setEditTxNote(e.target.value)} placeholder="(optional)" className="h-8 bg-card text-xs" />
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Network</Label>
                                    <Input value={editTxNetwork} onChange={(e) => setEditTxNetwork(e.target.value)} placeholder="e.g. TRON (TRC20) — leave blank if none" className="h-8 bg-card text-xs" />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Address / Destination</Label>
                                    <Input value={editTxAddress} onChange={(e) => setEditTxAddress(e.target.value)} placeholder="wallet or bank account — leave blank if none" className="h-8 bg-card text-xs" />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[9px] uppercase tracking-wider text-muted-foreground">Counterparty UID (transfers only)</Label>
                                    <Input value={editTxCounterparty} onChange={(e) => setEditTxCounterparty(e.target.value)} placeholder="UID of the other user — leave blank if none" className="h-8 bg-card text-xs" />
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 pt-1">
                                  <div className="flex-1" />
                                  <Button size="sm" className="h-8 bg-up text-white hover:bg-up/90" disabled={txSaving} onClick={() => saveEditTx(t.id)}>
                                    {txSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Save
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-8" onClick={cancelEditTx}>
                                    <XIcon className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <>
                                {/* Compact summary row — click to expand */}
                                <button
                                  type="button"
                                  onClick={() => setExpandedTxId(isExpanded ? null : t.id)}
                                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors hover:bg-secondary/40"
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[8px] font-bold ${tm.cls}`}>
                                      {tm.label}
                                    </span>
                                    <span className="font-semibold truncate text-foreground">{t.token}</span>
                                    <span className={`text-[9px] font-bold ${statusCls}`}>· {t.status}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold">{formatTokenAmount(t.amount, t.token)}</span>
                                    <span className="text-[9px] text-muted-foreground">{timeAgo(t.createdAt)}</span>
                                  </div>
                                </button>
                                {/* Expanded detail */}
                                {isExpanded && (
                                  <div className="border-t border-border/50 px-2.5 py-2 space-y-2">
                                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
                                      <div><span className="text-muted-foreground">Date:</span> <span className="font-medium">{new Date(t.createdAt).toLocaleString()}</span></div>
                                      <div><span className="text-muted-foreground">Status:</span> <span className={`font-bold ${statusCls}`}>{t.status}</span></div>
                                      <div><span className="text-muted-foreground">Type:</span> <span className="font-medium">{t.type}</span></div>
                                      <div><span className="text-muted-foreground">Token:</span> <span className="font-medium">{t.token}</span></div>
                                      <div><span className="text-muted-foreground">Amount:</span> <span className="font-mono font-bold">{formatTokenAmount(t.amount, t.token)}</span></div>
                                      {t.network && <div className="col-span-2"><span className="text-muted-foreground">Network:</span> <span className="font-medium">{t.network}</span></div>}
                                      {t.address && (
                                        <div className="col-span-2 min-w-0">
                                          <span className="text-muted-foreground">Address:</span>{' '}
                                          <span className="font-mono break-all">{t.address}</span>
                                        </div>
                                      )}
                                      {t.counterpartyUid && <div className="col-span-2"><span className="text-muted-foreground">Counterparty UID:</span> <span className="font-mono">{t.counterpartyUid}</span></div>}
                                      {t.note && <div className="col-span-2"><span className="text-muted-foreground">Note:</span> <span>{t.note}</span></div>}
                                    </div>
                                    <div className="flex justify-end gap-1.5 pt-1">
                                      <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={() => startEditTx(t)}>
                                        <Pencil className="mr-1 h-3 w-3" /> Edit
                                      </Button>
                                      <Button size="sm" variant="outline" className="h-7 px-2 text-[10px] border-down/30 text-down hover:bg-down/10" disabled={txDeleting === t.id} onClick={() => deleteTx(t.id)}>
                                        {txDeleting === t.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="mr-1 h-3 w-3" />} Delete
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                  <div className="mt-1 text-[9px] text-muted-foreground">Tip: click a transaction to expand its full details. Use Edit / Delete to manage the record.</div>
                </div>

                {/* Notifications — admin can view / edit / delete */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <Bell className="h-3.5 w-3.5" /> User Notifications
                    </div>
                    {detail.notifications.length > 0 && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
                        {detail.notifications.length} total · {detail.notifications.filter((n) => !n.read).length} unread
                      </span>
                    )}
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto custom-scroll">
                    {detail.notifications.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground">No notifications yet</div>
                    ) : (
                      detail.notifications.map((n) => {
                        const isEditing = editingNotifId === n.id
                        const typeMeta: Record<string, { label: string; cls: string; Icon: any }> = {
                          success: { label: 'SUCCESS', cls: 'bg-up/15 text-up', Icon: CheckCircle2 },
                          warning: { label: 'WARNING', cls: 'bg-down/15 text-down', Icon: AlertOctagon },
                          info: { label: 'INFO', cls: 'bg-gold/15 text-gold', Icon: InfoIcon },
                        }
                        const tm = typeMeta[n.type] || typeMeta.info
                        const TmIcon = tm.Icon
                        return (
                          <div key={n.id} className={`rounded-lg border bg-secondary/20 px-2.5 py-2 text-[11px] ${isEditing ? 'border-gold/50 ring-1 ring-gold/20' : 'border-border/50'}`}>
                            {isEditing ? (
                              <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                  <Input
                                    value={editNotifTitle}
                                    onChange={(e) => setEditNotifTitle(e.target.value)}
                                    placeholder="Title"
                                    className="h-8 bg-card text-xs"
                                  />
                                </div>
                                <Textarea
                                  value={editNotifMsg}
                                  onChange={(e) => setEditNotifMsg(e.target.value)}
                                  placeholder="Message"
                                  className="min-h-[60px] bg-card text-xs"
                                />
                                <div className="flex items-center gap-2">
                                  <Select value={editNotifType} onValueChange={setEditNotifType}>
                                    <SelectTrigger className="h-8 w-32 bg-card text-xs"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="info">Info</SelectItem>
                                      <SelectItem value="success">Success</SelectItem>
                                      <SelectItem value="warning">Warning</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <div className="flex-1" />
                                  <Button size="sm" className="h-8 bg-up text-white hover:bg-up/90" disabled={notifSaving} onClick={() => saveEditNotif(n.id)}>
                                    {notifSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Save
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-8" onClick={cancelEditNotif}>
                                    <XIcon className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[8px] font-bold ${tm.cls}`}>
                                      <TmIcon className="h-2.5 w-2.5" /> {tm.label}
                                    </span>
                                    {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold animate-pulse" title="Unread" />}
                                    <span className="font-semibold truncate text-foreground">{n.title}</span>
                                  </div>
                                  <span className="shrink-0 text-[9px] text-muted-foreground">{timeAgo(n.createdAt)}</span>
                                </div>
                                <div className="mt-1 text-[11px] leading-snug text-muted-foreground whitespace-pre-wrap break-words">{n.message}</div>
                                <div className="mt-1.5 flex justify-end gap-1.5">
                                  <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={() => startEditNotif(n)}>
                                    <Pencil className="mr-1 h-3 w-3" /> Edit
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-7 px-2 text-[10px] border-down/30 text-down hover:bg-down/10" disabled={notifDeleting === n.id} onClick={() => deleteNotif(n.id)}>
                                    {notifDeleting === n.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="mr-1 h-3 w-3" />} Delete
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Legal — Terms of Service agreement proof */}
                <div className="rounded-xl border border-border bg-secondary/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <Scale className="h-3.5 w-3.5" /> Legal Agreement
                    </div>
                    {detail.user.agreedToS ? (
                      <span className="rounded bg-up/15 px-1.5 py-0.5 text-[9px] font-bold text-up">AGREED ✓</span>
                    ) : (
                      <span className="rounded bg-down/15 px-1.5 py-0.5 text-[9px] font-bold text-down">NOT AGREED</span>
                    )}
                  </div>
                  {detail.user.agreedToS ? (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
                        <div><span className="text-muted-foreground">ToS Version:</span> <span className="font-mono font-medium">{detail.user.tosVersion || '—'}</span></div>
                        <div><span className="text-muted-foreground">Agreed (UTC):</span> <span className="font-medium">{detail.user.tosAgreedAt ? new Date(detail.user.tosAgreedAt).toLocaleString('en-US', { timeZone: 'UTC' }) : '—'}</span></div>
                        <div className="col-span-2"><span className="text-muted-foreground">IP Address:</span> <span className="font-mono">{detail.user.tosAgreedIp || '—'}</span></div>
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <a
                          href={`/api/admin/legal/agreements/user?userId=${detail.user.id}&format=txt${getStoredToken() ? `&token=${getStoredToken()}` : ''}`}
                          className="flex-1"
                        >
                          <Button size="sm" variant="outline" className="h-7 w-full text-[10px] border-gold/30 text-gold hover:bg-gold/10">
                            <FileText className="mr-1 h-3 w-3" /> Certificate (.txt)
                          </Button>
                        </a>
                        <a
                          href={`/api/admin/legal/agreements/user?userId=${detail.user.id}&format=json${getStoredToken() ? `&token=${getStoredToken()}` : ''}`}
                          className="flex-1"
                        >
                          <Button size="sm" variant="outline" className="h-7 w-full text-[10px]">
                            <Download className="mr-1 h-3 w-3" /> JSON
                          </Button>
                        </a>
                      </div>
                      <div className="mt-1 text-[9px] leading-snug text-muted-foreground">
                        Download the certificate as legal proof that this user accepted the Terms of Service + Disclaimer. Includes the exact ToS text, version, timestamp, and IP.
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">
                      This user has not accepted the Terms of Service. Users who signed up before the ToS requirement was added may not have a recorded agreement.
                    </div>
                  )}
                </div>

                {/* Device security — fingerprint + ban/un-ban device */}
                <div className="rounded-xl border border-border bg-secondary/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <Fingerprint className="h-3.5 w-3.5" /> Device Security
                    </div>
                    {deviceBanned ? (
                      <span className="rounded bg-down/15 px-1.5 py-0.5 text-[9px] font-bold text-down">DEVICE BANNED</span>
                    ) : detail.user.visitorId ? (
                      <span className="rounded bg-up/15 px-1.5 py-0.5 text-[9px] font-bold text-up">CLEAN</span>
                    ) : (
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">NO FINGERPRINT</span>
                    )}
                  </div>
                  {detail.user.visitorId ? (
                    <>
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-2">
                        <Smartphone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Device Fingerprint (visitorId)</div>
                          <div className="truncate font-mono text-[11px] text-foreground">{detail.user.visitorId}</div>
                        </div>
                      </div>
                      {!deviceBanned && (
                        <div className="mt-2 space-y-1.5">
                          <Input
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                            placeholder="Reason for banning this device (optional)"
                            className="h-8 bg-card text-xs"
                          />
                          <Button size="sm" className="h-8 w-full bg-down/90 text-white hover:bg-down" disabled={deviceLoading} onClick={banUserDevice}>
                            {deviceLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="mr-1 h-3.5 w-3.5" />} Ban this device
                          </Button>
                        </div>
                      )}
                      {deviceBanned && (
                        <Button size="sm" variant="outline" className="mt-2 h-8 w-full border-up/40 text-up hover:bg-up/10" disabled={deviceLoading} onClick={unbanUserDevice}>
                          {deviceLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlock className="mr-1 h-3.5 w-3.5" />} Un-ban this device
                        </Button>
                      )}
                      <div className="mt-1.5 text-[9px] leading-snug text-muted-foreground">
                        Banning this device will prevent anyone from creating new accounts from it in the future. The user can still sign in with existing accounts.
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">
                      This user signed up before device fingerprinting was enabled, so no device fingerprint is on file. New signups from this user's device will be fingerprinted automatically.
                    </div>
                  )}
                </div>

                {/* Admin actions */}
                <div className="space-y-2 border-t border-border pt-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Admin Actions</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" className="h-10 border-gold/30 text-gold hover:bg-gold/10" onClick={() => setRewardOpen(true)}>
                      <Gift className="mr-1 h-4 w-4" /> Reward
                    </Button>
                    <Button variant="outline" className="h-10 border-down/30 text-down hover:bg-down/10" onClick={() => setDeductOpen(true)}>
                      <ArrowDownToLine className="mr-1 h-4 w-4" /> Deduct
                    </Button>
                    <Button variant="outline" className="h-10 border-gold/40 text-gold hover:bg-gold/10" onClick={() => setCardDeductOpen(true)}>
                      <CreditCard className="mr-1 h-4 w-4" /> Card Deduct
                    </Button>
                    <Button variant="outline" className="h-10 border-down/40 text-down hover:bg-down/10" onClick={() => setWarningOpen(true)}>
                      <AlertTriangle className="mr-1 h-4 w-4" /> Warning
                    </Button>
                    <Button variant="outline" className="h-10 border-border hover:bg-secondary" onClick={() => setNotifyOpen(true)}>
                      <Send className="mr-1 h-4 w-4" /> Notify
                    </Button>
                    {detail.user.isBlocked ? (
                      <Button variant="outline" className="h-10 border-up/40 text-up hover:bg-up/10" disabled={acting === 'unblock'} onClick={() => act('unblock')}>
                        {acting === 'unblock' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="mr-1 h-4 w-4" />} Unblock
                      </Button>
                    ) : (
                      <Button variant="outline" className="h-10 border-gold/40 text-gold hover:bg-gold/10" disabled={acting === 'block'} onClick={() => {
                        const reason = prompt('Reason for blocking? (optional)')
                        act('block', { reason: reason || undefined })
                      }}>
                        {acting === 'block' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="mr-1 h-4 w-4" />} Block
                      </Button>
                    )}
                    <Button variant="outline" className="h-10 border-down/40 text-down hover:bg-down/10" disabled={acting === 'delete'} onClick={() => {
                      if (confirm(`Permanently delete @${detail.user.username}? This removes ALL their data (balances, transactions). This cannot be undone.`)) act('delete')
                    }}>
                      {acting === 'delete' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />} Delete
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Notify dialog */}
      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent className="max-w-[420px] border-border bg-card">
          <DialogTitle className="text-lg font-bold">Send Notification</DialogTitle>
          <DialogDescription className="text-xs">Write a message to @{detail?.user.username}</DialogDescription>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Title</Label>
              <Input value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} placeholder="" className="bg-secondary/40" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Message</Label>
              <Textarea value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} placeholder="Type your message…" className="min-h-[100px] bg-secondary/40" />
            </div>
            <Button className="bg-gold-gradient h-11 w-full font-semibold text-primary-foreground" disabled={acting === 'notify' || !notifTitle.trim() || !notifMsg.trim()} onClick={sendNotify}>
              {acting === 'notify' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />} Send Notification
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reward dialog */}
      <Dialog open={rewardOpen} onOpenChange={setRewardOpen}>
        <DialogContent className="max-w-[420px] border-border bg-card">
          <DialogTitle className="text-lg font-bold">Reward User 🎁</DialogTitle>
          <DialogDescription className="text-xs">Credit any token to @{detail?.user.username}</DialogDescription>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Token</Label>
              <Select value={rewardToken} onValueChange={setRewardToken}>
                <SelectTrigger className="bg-secondary/40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TOKENS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Amount</Label>
              <Input type="number" min="0" step="any" value={rewardAmount} onChange={(e) => setRewardAmount(e.target.value)} placeholder="0.00" className="bg-secondary/40" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Note (optional)</Label>
              <Input value={rewardNote} onChange={(e) => setRewardNote(e.target.value)} placeholder="" className="bg-secondary/40" />
            </div>
            <Button className="bg-gold-gradient h-11 w-full font-semibold text-primary-foreground" disabled={acting === 'reward' || !rewardAmount} onClick={sendReward}>
              {acting === 'reward' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="mr-1 h-4 w-4" />} Send Reward
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Deduct dialog */}
      <Dialog open={deductOpen} onOpenChange={setDeductOpen}>
        <DialogContent className="max-w-[420px] border-border bg-card">
          <DialogTitle className="text-lg font-bold">Deduct Funds ⚠️</DialogTitle>
          <DialogDescription className="text-xs">Remove any token from @{detail?.user.username}</DialogDescription>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Token</Label>
              <Select value={deductToken} onValueChange={setDeductToken}>
                <SelectTrigger className="bg-secondary/40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TOKENS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Amount to deduct</Label>
              <Input type="number" min="0" step="any" value={deductAmount} onChange={(e) => setDeductAmount(e.target.value)} placeholder="0.00" className="bg-secondary/40" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Reason (optional)</Label>
              <Input value={deductNote} onChange={(e) => setDeductNote(e.target.value)} placeholder="" className="bg-secondary/40" />
            </div>
            <Button className="h-11 w-full font-semibold bg-down text-white hover:bg-down/90" disabled={acting === 'deduct' || !deductAmount} onClick={sendDeduct}>
              {acting === 'deduct' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowDownToLine className="mr-1 h-4 w-4" />} Deduct Funds
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Card Deduct dialog */}
      <Dialog open={cardDeductOpen} onOpenChange={setCardDeductOpen}>
        <DialogContent className="max-w-[420px] border-border bg-card">
          <DialogTitle className="text-lg font-bold">Deduct from Card ⚠️</DialogTitle>
          <DialogDescription className="text-xs">Remove funds from @{detail?.user.username}'s Habesha Card balance</DialogDescription>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Amount (USD)</Label>
              <Input type="number" min="0" step="any" value={cardDeductAmount} onChange={(e) => setCardDeductAmount(e.target.value)} placeholder="0.00" className="bg-secondary/40" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Reason (optional)</Label>
              <Input value={cardDeductNote} onChange={(e) => setCardDeductNote(e.target.value)} placeholder="" className="bg-secondary/40" />
            </div>
            <Button className="h-11 w-full font-semibold bg-down text-white hover:bg-down/90" disabled={acting === 'cardDeduct' || !cardDeductAmount} onClick={sendCardDeduct}>
              {acting === 'cardDeduct' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="mr-1 h-4 w-4" />} Deduct from Card
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Warning popup dialog */}
      <Dialog open={warningOpen} onOpenChange={setWarningOpen}>
        <DialogContent className="max-w-[420px] border-border bg-card">
          <DialogTitle className="text-lg font-bold">Send Warning ⚠️</DialogTitle>
          <DialogDescription className="text-xs">Send a warning popup to @{detail?.user.username}. They'll see a ⚠️ animation when they open the website.</DialogDescription>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Warning Title</Label>
              <Input value={warningTitle} onChange={(e) => setWarningTitle(e.target.value)} placeholder="Account Warning" className="bg-secondary/40" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Warning Message</Label>
              <textarea value={warningMsg} onChange={(e) => setWarningMsg(e.target.value)} placeholder="Write the warning message..." className="w-full rounded-lg border border-border bg-secondary/40 p-3 text-sm min-h-[80px]" />
            </div>
            <Button className="h-11 w-full font-semibold bg-down/90 text-white hover:bg-down" disabled={acting === 'warning' || !warningTitle || !warningMsg} onClick={sendWarning}>
              {acting === 'warning' ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="mr-1 h-4 w-4" />} Send Warning
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Info({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="truncate font-medium text-foreground">{value}</div>
      </div>
    </div>
  )
}

/** Colored pill showing the user's KYC status. */
function KycBadge({ status }: { status: string | null }) {
  const map: Record<string, { label: string; cls: string }> = {
    approved: { label: 'KYC APPROVED', cls: 'bg-up/15 text-up' },
    pending: { label: 'KYC PENDING', cls: 'bg-gold/15 text-gold' },
    rejected: { label: 'KYC REJECTED', cls: 'bg-down/15 text-down' },
    none: { label: 'NO KYC', cls: 'bg-secondary text-muted-foreground' },
  }
  const s = map[status || 'none'] || map.none
  return <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${s.cls}`}>{s.label}</span>
}
