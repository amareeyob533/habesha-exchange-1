'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Heart, Loader2, Sparkles } from 'lucide-react'
import { apiFetch } from '@/lib/api-client'

export interface NewYear2027Broadcast {
  id: string
  title: string
  message: string
  createdAt: string
  seen: boolean
  reaction: string | null
  reactionCount: number
}

interface NewYear2027PopupProps {
  broadcast: NewYear2027Broadcast | null
  onClose: () => void
}

const seenKey = (id: string) => `newyear2027-seen-${id}`

/** Festive palette for the confetti burst — Christmas red/green + gold + snow white. */
const CONFETTI_COLORS = ['#FFD93D', '#FF5252', '#22C55E', '#FFFFFF', '#F0B90B', '#4DD0E1', '#FFE873', '#FFB347']
/** Snow flake sizes/drifts are generated per-flake in the Snow layer. */
const SNOW_COUNT = 28
/** Ambient fireworks colors. */
const FIREWORK_COLORS = ['#FFD93D', '#FF5252', '#4DD0E1', '#22C55E', '#FFB347']

/**
 * Gregorian New Year 2027 popup with a Christmas effect.
 *
 * Scene: a snowy night sky with continuous falling snow, ambient fireworks
 * bursting in the background, and a decorated Christmas tree (built from CSS
 * layers — three green tiers, a glowing gold star, twinkling colored ornaments).
 * Beneath the tree, the big gold "2027" digits drop in one-by-one with a
 * spring, under a "HAPPY NEW YEAR" label.
 *
 * Interaction: tap the tree → the tree bursts into a confetti explosion
 * (red/green/gold/white particles) and the New Year message card springs in
 * with a festive red + gold design, Like and "Thank you!" actions, and
 * floating snowflake decorations.
 *
 * Shows once per browser (localStorage) while the broadcast is unexpired
 * (7-day window set by the seed route).
 */
export function NewYear2027Popup({ broadcast, onClose }: NewYear2027PopupProps) {
  const [opened, setOpened] = useState(false)
  const [reacting, setReacting] = useState(false)
  const [reaction, setReaction] = useState<string | null>(null)
  const [reactionCount, setReactionCount] = useState(0)

  useEffect(() => {
    setReaction(broadcast?.reaction || null)
    setReactionCount(broadcast?.reactionCount || 0)
    setOpened(false)
  }, [broadcast?.id, broadcast?.reaction, broadcast?.reactionCount])

  // Mark as seen the moment we display the popup (so it only shows once).
  useEffect(() => {
    if (!broadcast) return
    try {
      localStorage.setItem(seenKey(broadcast.id), String(Date.now()))
    } catch {
      // ignore
    }
    if (!broadcast.seen) {
      apiFetch('/api/broadcasts/seen', {
        method: 'POST',
        body: JSON.stringify({ broadcastId: broadcast.id }),
      }).catch(() => {})
    }
  }, [broadcast])

  // Confetti particles for the tree-tap burst.
  const confetti = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const angle = (i / 34) * Math.PI * 2 + Math.random() * 0.25
        const distance = 170 + Math.random() * 240
        return {
          id: i,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance + 90, // gravity pull
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          size: 8 + Math.random() * 10,
          delay: Math.random() * 0.2,
          rotate: Math.random() * 720 - 360,
          round: i % 3 === 0, // mix circles + confetti rects
        }
      }),
    [opened, broadcast?.id],
  )

  function handleOpen() {
    if (opened || !broadcast) return
    setOpened(true)
  }

  async function toggleReact() {
    if (!broadcast) return
    const prevReacted = !!reaction
    const prevCount = reactionCount
    setReaction(prevReacted ? null : 'like')
    setReactionCount(prevReacted ? Math.max(0, prevCount - 1) : prevCount + 1)
    setReacting(true)
    try {
      const res = await apiFetch<{ ok: boolean; reacted: boolean }>('/api/broadcasts/react', {
        method: 'POST',
        body: JSON.stringify({ broadcastId: broadcast.id, type: 'like' }),
      })
      setReaction(res.reacted ? 'like' : null)
      setReactionCount((c) => (res.reacted ? Math.max(c, prevCount + 1) : Math.max(0, prevCount - 1)))
    } catch {
      setReaction(prevReacted ? 'like' : null)
      setReactionCount(prevCount)
    } finally {
      setReacting(false)
    }
  }

  return (
    <AnimatePresence>
      {broadcast && (
        <motion.div
          className="fixed inset-0 z-[185] flex items-center justify-center overflow-hidden p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          {/* Christmas-night backdrop: deep blue with a warm golden glow */}
          <motion.div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, rgba(240,185,11,0.16) 0%, rgba(34,64,120,0.35) 35%, rgba(0,0,0,0.86) 70%)',
              backdropFilter: 'blur(8px)',
            }}
            onClick={() => !opened && onClose()}
          />

          {/* Close (X) button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 z-50 flex h-10 w-10 items-center justify-center rounded-full bg-secondary/60 text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Continuous falling snow */}
          <Snow />

          {/* Ambient fireworks in the background */}
          <Fireworks />

          {/* Confetti explosion after tapping the tree */}
          {opened && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              {confetti.map((p) => (
                <motion.div
                  key={p.id}
                  className="absolute"
                  style={{ width: p.size, height: p.size }}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    x: [0, p.x * 0.5, p.x],
                    y: [0, p.y * 0.5, p.y],
                    scale: [0, 1.6, 0.6],
                    opacity: [0, 1, 0],
                    rotate: p.rotate,
                  }}
                  transition={{ duration: 1.9, delay: p.delay, ease: 'easeOut' }}
                >
                  {p.round ? (
                    <div
                      className="h-full w-full rounded-full"
                      style={{ background: p.color, boxShadow: `0 0 10px ${p.color}` }}
                    />
                  ) : (
                    <div
                      className="h-full w-full"
                      style={{ background: p.color, borderRadius: 2, boxShadow: `0 0 8px ${p.color}aa` }}
                    />
                  )}
                </motion.div>
              ))}
            </div>
          )}

          {/* Main content */}
          <AnimatePresence mode="wait">
            {!opened ? (
              <motion.div
                key="closed"
                className="relative flex flex-col items-center text-center"
                initial={{ y: 60, opacity: 0, scale: 0.7 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.3 } }}
                transition={{ type: 'spring', stiffness: 190, damping: 15 }}
              >
                {/* Warm halo behind the tree */}
                <motion.div
                  className="absolute -z-10 rounded-full"
                  style={{
                    width: 430,
                    height: 430,
                    background:
                      'radial-gradient(circle, rgba(240,185,11,0.42) 0%, rgba(255,82,82,0.14) 38%, transparent 70%)',
                  }}
                  animate={{ scale: [1, 1.16, 1], opacity: [0.6, 0.95, 0.6] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                />

                {/* Orbiting sparkles around the tree */}
                <div className="absolute -z-10 h-80 w-80">
                  {Array.from({ length: 10 }).map((_, i) => {
                    const angle = (i / 10) * Math.PI * 2
                    const r = 148
                    return (
                      <motion.div
                        key={i}
                        className="absolute"
                        style={{ left: '50%', top: '50%' }}
                        animate={{
                          x: [Math.cos(angle) * r * 0.7, Math.cos(angle) * r, Math.cos(angle) * r * 0.7],
                          y: [Math.sin(angle) * r * 0.7, Math.sin(angle) * r, Math.sin(angle) * r * 0.7],
                          opacity: [0.3, 1, 0.3],
                          scale: [0.5, 1.1, 0.5],
                        }}
                        transition={{ duration: 2.7, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 }}
                      >
                        <Sparkles
                          className="h-3 w-3 text-gold"
                          style={{ filter: 'drop-shadow(0 0 6px rgba(240,185,11,0.9))' }}
                        />
                      </motion.div>
                    )
                  })}
                </div>

                {/* The decorated Christmas tree (clickable) */}
                <ChristmasTree onTap={handleOpen} />

                {/* "HAPPY NEW YEAR" label */}
                <motion.div
                  className="mt-6"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-base">🎄</span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.28em] text-gold">
                      Happy New Year
                    </span>
                    <span className="text-base">🎄</span>
                  </div>

                  {/* The big 2027 digits — drop in one-by-one with a spring */}
                  <div className="mt-1 flex items-center justify-center gap-1">
                    {'2027'.split('').map((d, i) => (
                      <motion.span
                        key={i}
                        className="bg-gradient-to-b from-[#FFE873] via-[#F0B90B] to-[#B7860B] bg-clip-text text-6xl font-black leading-none text-transparent sm:text-7xl"
                        style={{ filter: 'drop-shadow(0 6px 26px rgba(240,185,11,0.55))' }}
                        initial={{ y: -70, opacity: 0, rotate: -8 }}
                        animate={{ y: 0, opacity: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 240, damping: 13, delay: 0.7 + i * 0.16 }}
                      >
                        {d}
                      </motion.span>
                    ))}
                    {/* Twinkling sparkles beside the digits */}
                    <motion.span
                      className="ml-1 text-2xl"
                      animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.15, 0.8], rotate: [0, 12, 0] }}
                      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      ✨
                    </motion.span>
                  </div>
                </motion.div>

                {/* "Tap the tree" prompt */}
                <motion.div
                  className="mt-4"
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <span className="text-sm font-semibold text-muted-foreground">
                    Tap the tree to open your message 🎄
                  </span>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                key="opened"
                className="relative w-full max-w-md"
                initial={{ scale: 0.7, opacity: 0, y: 30 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 200, damping: 18, delay: 0.2 }}
              >
                {/* Festive message card — Christmas red + gold */}
                <div className="overflow-hidden rounded-3xl border border-red-500/50 bg-card shadow-[0_8px_70px_rgba(220,60,60,0.4)]">
                  {/* Header with red gradient */}
                  <div className="relative flex items-center gap-2 border-b border-red-500/30 bg-gradient-to-r from-red-600/30 via-red-500/12 to-red-600/30 px-5 py-4">
                    <motion.div
                      initial={{ rotate: -25, scale: 0.5 }}
                      animate={{ rotate: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 10, delay: 0.25 }}
                      className="text-2xl"
                    >
                      🎄
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">
                        Habesha Exchange
                      </div>
                      <div className="truncate text-base font-bold text-gold-gradient">
                        {broadcast.title}
                      </div>
                    </div>
                  </div>

                  {/* Body — the New Year message */}
                  <div className="space-y-3 p-6">
                    {/* Festive divider with snowflakes */}
                    <div className="flex items-center justify-center gap-2 text-red-300">
                      <span>❄️</span>
                      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-red-400/40 to-transparent" />
                      <span>❄️</span>
                    </div>

                    <p className="whitespace-pre-wrap break-words text-center text-base leading-relaxed text-foreground">
                      {broadcast.message}
                    </p>

                    {/* Festive divider with snowflakes */}
                    <div className="flex items-center justify-center gap-2 text-red-300">
                      <span>❄️</span>
                      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-red-400/40 to-transparent" />
                      <span>❄️</span>
                    </div>

                    {/* Action row */}
                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={toggleReact}
                        disabled={reacting}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                          reaction
                            ? 'bg-red-500/15 text-red-400'
                            : 'bg-secondary/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                        }`}
                      >
                        {reacting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Heart className={`h-3.5 w-3.5 ${reaction ? 'fill-current' : ''}`} />
                        )}
                        {reactionCount > 0 ? reactionCount : 'Like'}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-red-600"
                      >
                        <span className="text-base">🎄</span>
                        Thank you!
                      </button>
                    </div>
                  </div>
                </div>

                {/* Floating decorations around the opened card */}
                {['🎄', '❄️', '🎉', '⭐', '🎁', '✨'].map((emoji, i) => (
                  <motion.div
                    key={`deco-${i}`}
                    className="absolute text-xl"
                    style={{ left: `${6 + i * 17.5}%`, top: `${-20 + (i % 2) * 8}%` }}
                    animate={{
                      y: [0, -18, 0],
                      opacity: [0.4, 1, 0.4],
                      scale: [0.7, 1.2, 0.7],
                      rotate: [0, 14, -14, 0],
                    }}
                    transition={{ duration: 2.4 + i * 0.3, repeat: Infinity, ease: 'easeInOut', delay: i * 0.22 }}
                  >
                    {emoji}
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------------------------------- pieces --------------------------------- */

/** Continuous falling snow — white flakes drifting down with a sway. */
function Snow() {
  const flakes = useMemo(
    () =>
      Array.from({ length: SNOW_COUNT }, (_, i) => ({
        id: i,
        left: (i * 3.7 + Math.random() * 4) % 100,
        size: 3 + ((i * 7) % 5),
        duration: 6 + ((i * 13) % 9),
        delay: (i * 0.47) % 7,
        drift: 18 + ((i * 11) % 40),
        opacity: 0.45 + ((i * 17) % 45) / 100,
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((f) => (
        <motion.div
          key={f.id}
          className="absolute rounded-full bg-white"
          style={{ left: `${f.left}%`, top: '-4%', width: f.size, height: f.size, opacity: f.opacity }}
          animate={{ y: ['0vh', '112vh'], x: [0, f.drift, 0, -f.drift, 0] }}
          transition={{ duration: f.duration, repeat: Infinity, delay: f.delay, ease: 'easeInOut' }}
        />
      ))}
    </div>
  )
}

/**
 * Ambient fireworks — 4 bursts that repeatedly explode in the background.
 * Each burst = 12 particles flying radially outward then fading.
 */
function Fireworks() {
  const bursts = useMemo(
    () => [
      { left: '12%', top: '16%', color: FIREWORK_COLORS[0], delay: 0 },
      { left: '82%', top: '20%', color: FIREWORK_COLORS[1], delay: 0.9 },
      { left: '22%', top: '38%', color: FIREWORK_COLORS[2], delay: 1.7 },
      { left: '76%', top: '34%', color: FIREWORK_COLORS[3], delay: 2.6 },
    ],
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0">
      {bursts.map((b, bi) => (
        <div key={bi} className="absolute" style={{ left: b.left, top: b.top }}>
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i / 12) * Math.PI * 2
            const r = 55 + (i % 4) * 14
            return (
              <motion.div
                key={i}
                className="absolute h-1.5 w-1.5 rounded-full"
                style={{ background: b.color, boxShadow: `0 0 8px ${b.color}` }}
                initial={{ x: 0, y: 0, opacity: 0 }}
                animate={{ x: Math.cos(angle) * r, y: Math.sin(angle) * r, opacity: [0, 1, 0], scale: [1, 1.4, 0.4] }}
                transition={{
                  duration: 1.1,
                  delay: b.delay + (i % 3) * 0.06,
                  repeat: Infinity,
                  repeatDelay: 2.3,
                  ease: 'easeOut',
                }}
              />
            )
          })}
          {/* Bright flash core on each explosion */}
          <motion.div
            className="absolute h-2.5 w-2.5 -translate-x-1 -translate-y-1 rounded-full"
            style={{ background: '#FFFFFF', boxShadow: `0 0 14px ${b.color}` }}
            animate={{ opacity: [0, 1, 0], scale: [0.4, 1.6, 0.4] }}
            transition={{ duration: 0.7, delay: b.delay, repeat: Infinity, repeatDelay: 2.3 }}
          />
        </div>
      ))}
    </div>
  )
}

/** Ornament colors + positions on the tree tiers. */
const ORNAMENTS: { x: string; y: string; color: string; delay: number }[] = [
  { x: '46%', y: '22%', color: '#FF5252', delay: 0.1 },
  { x: '58%', y: '30%', color: '#FFD93D', delay: 0.55 },
  { x: '38%', y: '34%', color: '#4DD0E1', delay: 1.0 },
  { x: '30%', y: '50%', color: '#FFD93D', delay: 0.3 },
  { x: '52%', y: '52%', color: '#FF5252', delay: 0.85 },
  { x: '68%', y: '48%', color: '#FFFFFF', delay: 1.25 },
  { x: '22%', y: '66%', color: '#4DD0E1', delay: 0.65 },
  { x: '44%', y: '70%', color: '#FFFFFF', delay: 1.5 },
  { x: '60%', y: '68%', color: '#FF5252', delay: 0.05 },
  { x: '78%', y: '64%', color: '#FFD93D', delay: 1.05 },
]

/**
 * The decorated Christmas tree — built from CSS layers so it matches the
 * site's custom design language:
 *   - gold star on top (glowing + gently pulsing)
 *   - three green triangle tiers with a subtle gradient
 *   - twinkling colored ball ornaments (red/gold/cyan/white)
 *   - brown trunk
 * The whole tree floats and sways gently, and is tappable.
 */
function ChristmasTree({ onTap }: { onTap: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onTap}
      className="relative cursor-pointer select-none focus:outline-none"
      whileHover={{ scale: 1.07 }}
      whileTap={{ scale: 0.9 }}
      animate={{ y: [0, -13, 0], rotate: [0, 2.5, 0, -2.5, 0] }}
      transition={{
        y: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
        rotate: { duration: 6.5, repeat: Infinity, ease: 'easeInOut' },
      }}
      aria-label="Open your New Year message"
    >
      <div className="relative h-[250px] w-[190px]">
        {/* Gold star on top — glowing + pulsing */}
        <motion.div
          className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1 text-3xl"
          animate={{ opacity: [0.75, 1, 0.75], scale: [0.92, 1.12, 0.92], rotate: [0, 8, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          style={{ filter: 'drop-shadow(0 0 14px rgba(255,216,61,0.95))' }}
        >
          ⭐
        </motion.div>

        {/* Tier 1 (top) */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-[34px] h-[64px] w-[84px]"
          style={{
            clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)',
            background: 'linear-gradient(180deg, #17A673 0%, #0B7A54 55%, #065F46 100%)',
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.45))',
          }}
        />
        {/* Tier 2 (middle) */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-[88px] h-[76px] w-[128px]"
          style={{
            clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)',
            background: 'linear-gradient(180deg, #15996A 0%, #0B7A54 55%, #065F46 100%)',
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.45))',
          }}
        />
        {/* Tier 3 (bottom) */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-[156px] h-[88px] w-[172px]"
          style={{
            clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)',
            background: 'linear-gradient(180deg, #17A673 0%, #0B7A54 55%, #065F46 100%)',
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.45))',
          }}
        />

        {/* Trunk */}
        <div
          className="absolute left-1/2 bottom-[10px] h-[18px] w-[16px] -translate-x-1/2 rounded-[3px]"
          style={{ background: 'linear-gradient(180deg, #8B5A2B, #5D3A1A)' }}
        />

        {/* Twinkling ball ornaments scattered across the tiers */}
        {ORNAMENTS.map((o, i) => (
          <motion.div
            key={i}
            className="absolute h-[9px] w-[9px] rounded-full"
            style={{
              left: o.x,
              top: o.y,
              background: o.color,
              boxShadow: `0 0 10px ${o.color}, 0 0 4px ${o.color}`,
            }}
            animate={{ opacity: [0.55, 1, 0.55], scale: [0.85, 1.18, 0.85] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut', delay: o.delay }}
          />
        ))}

        {/* Soft light glow under the tree */}
        <motion.div
          className="absolute -bottom-1 left-1/2 h-[26px] w-[150px] -translate-x-1/2 rounded-[50%]"
          style={{ background: 'radial-gradient(ellipse, rgba(255,213,61,0.28) 0%, transparent 70%)' }}
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
    </motion.button>
  )
}

/* -------------------------------- detection -------------------------------- */

/** True if this broadcast is the New Year 2027 / Christmas one. */
function is2027Broadcast(b: NewYear2027Broadcast): boolean {
  const TEXT_2027_RE = /2027|christmas/i
  return (
    TEXT_2027_RE.test(b.title) ||
    TEXT_2027_RE.test(b.message) ||
    b.title.includes('🎄') ||
    b.message.includes('🎄')
  )
}

/** Returns true if this New Year 2027 broadcast has been seen (in localStorage). */
export function isNewYear2027Seen(broadcastId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(seenKey(broadcastId)) !== null
  } catch {
    return false
  }
}

/**
 * Find the first unseen New Year 2027 / Christmas broadcast from a list.
 * Detected by title/message containing "2027", "Christmas" or the 🎄 emoji.
 */
export function pickUnseenNewYear2027Broadcast(
  broadcasts: NewYear2027Broadcast[],
): NewYear2027Broadcast | null {
  for (const b of broadcasts) {
    if (!is2027Broadcast(b)) continue
    if (isNewYear2027Seen(b.id)) continue
    return b
  }
  return null
}
