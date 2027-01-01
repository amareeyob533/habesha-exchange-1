'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { useAuth, type AppNotification } from '@/hooks/use-auth'
import { useUI } from '@/hooks/use-ui'
import { getNotificationTarget } from '@/components/dashboard/notification-panel'
import { LogoMark } from '@/components/common/logo'
import { timeAgo } from '@/lib/format'

/**
 * Telegram-style notification toasts.
 *
 * While the user is on the site, every NEW notification that arrives
 * (deposit approved, trade invite "come and trade / buy USDT", New Year
 * greeting, support reply…) pops in as a Telegram-style toast in the top
 * right corner:
 *
 *   - Telegram-dark card with the signature blue stripe + round logo
 *   - a short "ding" sound (synthesized with the Web Audio API — no audio
 *     file needed) and a vibration buzz on mobile
 *   - click → jumps straight to the right view (trade invites open the
 *     Exchange screen); auto-dismisses after ~6.5s; max 3 stacked
 *
 * The 3s dashboard poll (useAuth.fetchMe) delivers the notifications —
 * so toasts appear seconds after the server creates them, and the
 * accompanying web push covers users who are NOT on the site (that one
 * shows even with the browser closed, like a Telegram message).
 */

interface ToastItem {
  key: string
  id: string
  title: string
  message: string
  type: string
  createdAt: string
  appearedAt: number
}

const MAX_TOASTS = 3
const TOAST_MS = 6500
// On the very first snapshot after login we only toast notifications that
// arrived in the last 2 minutes — old unread items stay quietly in the
// bell (exactly like Telegram: you only get pinged for what just arrived).
const FRESH_MS = 2 * 60 * 1000

// ---------------------------------------------------------------------------
// Telegram-style "ding" — synthesized, no audio asset required.
// ---------------------------------------------------------------------------

let audioCtx: AudioContext | null = null
let lastDingAt = 0

function playDing() {
  try {
    if (Date.now() - lastDingAt < 700) return // throttle burst of notifications to one ding
    lastDingAt = Date.now()
    if (typeof window === 'undefined') return
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    if (!audioCtx) audioCtx = new AC()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {}) // may fail before any user gesture — fine
    }
    const ctx = audioCtx
    const now = ctx.currentTime
    // Two soft, short sine notes (ding-dong) — gentle on the ears.
    const note = (freq: number, at: number, gain: number, dur: number) => {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      vol.gain.setValueAtTime(0, at)
      vol.gain.linearRampToValueAtTime(gain, at + 0.012)
      vol.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      osc.connect(vol)
      vol.connect(ctx.destination)
      osc.start(at)
      osc.stop(at + dur + 0.05)
    }
    note(987, now, 0.16, 0.35) // B5 — bright ding
    note(740, now + 0.16, 0.1, 0.4) // F#5 — soft tail
  } catch {
    // never let audio break the UI
  }
}

function buzz() {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([60, 40, 80])
    }
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------

export function NotificationToasts() {
  const notifications = useAuth((s) => s.notifications)
  const user = useAuth((s) => s.user)

  const [toasts, setToasts] = useState<ToastItem[]>([])
  const seenRef = useRef<Set<string>>(new Set())
  const initRef = useRef(false)

  // Track which notifications are new and toast them (Telegram-style).
  useEffect(() => {
    // Signed out → reset the baseline so the next login re-baselines.
    if (!user) {
      initRef.current = false
      seenRef.current = new Set()
      return
    }
    if (!initRef.current) {
      // First real snapshot after login — baseline everything, but still
      // toast unread items that arrived in the last 2 minutes.
      initRef.current = true
      const fresh: AppNotification[] = []
      for (const n of notifications) {
        seenRef.current.add(n.id)
        const age = Date.now() - new Date(n.createdAt).getTime()
        if (!n.read && age < FRESH_MS) fresh.push(n)
      }
      if (fresh.length > 0) enqueue(fresh)
      return
    }
    // Poll diff — any notification we've never seen is a live arrival.
    const arriving = notifications.filter((n) => !seenRef.current.has(n.id))
    if (arriving.length > 0) {
      for (const n of arriving) seenRef.current.add(n.id)
      enqueue(arriving)
    }
  }, [notifications, user])

  function enqueue(arriving: AppNotification[]) {
    const items: ToastItem[] = arriving.map((n) => ({
      key: `${n.id}-${Date.now()}`,
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      createdAt: n.createdAt,
      appearedAt: Date.now(),
    }))
    // Keep at most MAX_TOASTS on screen (oldest falls out first).
    setToasts((prev) => [...prev, ...items].slice(-MAX_TOASTS))
    playDing()
    buzz()
  }

  function dismiss(key: string) {
    setToasts((prev) => prev.filter((t) => t.key !== key))
  }

  function handleClick(t: ToastItem) {
    // Jump straight to where the notification points — trade invites open
    // the Exchange screen with the Buy USDT modal ("come and trade / buy
    // USDT" — one click from the toast to buying USDT).
    const target = getNotificationTarget(t.title)
    dismiss(t.key)
    if (target) {
      useUI.getState().setView(target)
      if (target === 'exchange') {
        useUI.getState().openBuy()
      }
    } else {
      useUI.getState().openNotif()
    }
  }

  return (
    <div className="pointer-events-none fixed right-3 top-3 z-[210] flex w-[calc(100vw-1.5rem)] flex-col gap-2 sm:w-80">
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastCard key={t.key} toast={t} onDismiss={dismiss} onClick={() => handleClick(t)} />
        ))}
      </AnimatePresence>
    </div>
  )
}

function ToastCard({
  toast,
  onDismiss,
  onClick,
}: {
  toast: ToastItem
  onDismiss: (key: string) => void
  onClick: () => void
}) {
  // Auto-dismiss (own timer — removed from the DOM => timer cleaned up).
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.key), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast.key, onDismiss])

  const seconds = (Date.now() - toast.appearedAt) / 1000
  const timeLabel = seconds < 45 ? 'now' : timeAgo(toast.createdAt)

  return (
    <motion.div
      layout
      initial={{ x: 80, opacity: 0, scale: 0.95 }}
      animate={{ x: 0, opacity: 1, scale: 1 }}
      exit={{ x: 80, opacity: 0, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className="pointer-events-auto relative cursor-pointer overflow-hidden rounded-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)]"
      style={{ backgroundColor: '#17212B' }} // Telegram dark surface
      onClick={onClick}
      role="alert"
    >
      {/* Telegram blue accent stripe */}
      <div className="absolute inset-y-0 left-0 w-[4px]" style={{ backgroundColor: '#229ED9' }} />

      <div className="flex items-start gap-2.5 p-3 pl-4">
        {/* Round logo "avatar" */}
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: '#229ED9' }}
        >
          <LogoMark className="h-5 w-5 rounded" />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-bold text-white">{toast.title}</span>
            <span className="shrink-0 text-[10px] text-[#7d8b99]">{timeLabel}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[#9db1bf]">
            {toast.message}
          </p>
          <div className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#7d8b99]">
            Habesha Exchange
          </div>
        </div>

        {/* Close */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDismiss(toast.key)
          }}
          className="shrink-0 rounded p-0.5 text-[#7d8b99] transition-colors hover:text-white"
          aria-label="Dismiss notification"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  )
}
