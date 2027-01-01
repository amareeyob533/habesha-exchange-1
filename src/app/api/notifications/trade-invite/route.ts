import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api'
import { sendPushNotification } from '@/lib/push'

/**
 * Telegram-style trade invite — "come and trade / buy USDT".
 *
 * Every registered user gets a friendly invite notification (in-app
 * Notification row + web push to their subscribed devices), at most ONCE
 * EVERY 24 HOURS. Two triggers:
 *
 *   1. POST — called automatically once per session when a signed-in user's
 *      dashboard loads (same auto-seed pattern as the New Year broadcasts).
 *      It invites every user who hasn't been invited in the last 24h.
 *
 *   2. GET  — for a daily cron (see vercel.json), so users who haven't
 *      opened the site still get the daily push — exactly like a Telegram
 *      channel that keeps posting while you're away. If CRON_SECRET is set
 *      in the environment, the request must carry
 *      `Authorization: Bearer <CRON_SECRET>` (Vercel sends this header
 *      automatically for cron jobs when CRON_SECRET exists).
 *
 * Idempotent + throttled: users already invited within 24h are skipped,
 * so double triggers (login + cron) never spam anyone.
 */

// The invite rotates through 4 messages so each day feels fresh,
// like a channel posting new content. One variant per calendar day
// (all users get the same one that day).
const INVITES: { title: string; message: string }[] = [
  {
    title: 'Time to trade! 💱',
    message:
      'The market is open — come and trade on Habesha Exchange. Buy USDT at the best rate, fast and safe. ዛሬ ይግብዙ!',
  },
  {
    title: 'Buy USDT at the best rate 🚀',
    message:
      'Buy USDT quickly and securely with ETB — CBE, Telebirr, Abay Bank or EMPSA. Come trade now and grow your portfolio!',
  },
  {
    title: 'Your trade is waiting ⏳',
    message:
      "Come and trade — buy USDT at today's best rate on Habesha Exchange. Verified, fast and reliable. Start trading now!",
  },
  {
    title: 'USDT is ready for you 💰',
    message:
      "Don't miss today's rate — come and trade, buy USDT in minutes with local bank transfer. Habesha Exchange ✅️",
  },
]

const NOTIFICATION_TYPE = 'trade-invite'
const THROTTLE_MS = 24 * 60 * 60 * 1000 // one invite per user per 24h

function inviteOfToday() {
  const dayOfYear = Math.floor(Date.now() / 86400000)
  return INVITES[dayOfYear % INVITES.length]
}

/**
 * Invite every user who has NOT received a trade invite in the last 24h.
 * Creates their Notification row + sends the web push. Returns how many
 * users were invited.
 */
async function fanOutTradeInvites(): Promise<number> {
  // Users already invited within the throttle window (single query).
  const since = new Date(Date.now() - THROTTLE_MS)
  const recent = await db.notification.findMany({
    where: { type: NOTIFICATION_TYPE, createdAt: { gte: since } },
    select: { userId: true },
  })
  const alreadyInvited = new Set(recent.map((n) => n.userId))

  const users = await db.user.findMany({ select: { id: true } })
  const targets = users.filter((u) => !alreadyInvited.has(u.id))
  if (targets.length === 0) return 0

  const { title, message } = inviteOfToday()

  // In-app Notification rows (batched for SQLite/Postgres parameter limits).
  const CHUNK = 200
  for (let i = 0; i < targets.length; i += CHUNK) {
    const slice = targets.slice(i, i + CHUNK)
    await db.notification.createMany({
      data: slice.map((u) => ({
        userId: u.id,
        title,
        message,
        type: NOTIFICATION_TYPE,
      })),
    })
  }

  // Web push to every invited user's devices (best-effort, non-blocking).
  const pushBody = message.length > 120 ? message.slice(0, 120) + '…' : message
  const PUSH_CONCURRENCY = 8
  let cursor = 0
  const workers: Promise<void>[] = []
  const runNext = async (): Promise<void> => {
    while (cursor < targets.length) {
      const idx = cursor++
      const u = targets[idx]
      await sendPushNotification(u.id, {
        title,
        body: pushBody,
        url: '/',
        tag: 'trade-invite',
      }).catch(() => {})
    }
  }
  for (let w = 0; w < PUSH_CONCURRENCY; w++) workers.push(runNext())
  await Promise.all(workers)

  return targets.length
}

// Trigger 1 — dashboard load (any signed-in user).
export async function POST() {
  try {
    const { user, response } = await requireAuth()
    if (!user) return response!
    const invited = await fanOutTradeInvites()
    return NextResponse.json({ ok: true, invited })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed' }, { status: 500 })
  }
}

// Trigger 2 — daily cron (GET). Vercel cron jobs hit the path with GET and,
// when CRON_SECRET is set, attach `Authorization: Bearer <CRON_SECRET>`.
export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET
    if (secret) {
      const auth = request.headers.get('authorization') || ''
      if (auth !== `Bearer ${secret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    }
    const invited = await fanOutTradeInvites()
    return NextResponse.json({ ok: true, invited })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed' }, { status: 500 })
  }
}
