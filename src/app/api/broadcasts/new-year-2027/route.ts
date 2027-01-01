import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api'
import { sendPushNotification } from '@/lib/push'

/**
 * POST /api/broadcasts/new-year-2027
 *
 * Idempotent auto-seed for the Gregorian New Year 2027 + Christmas broadcast.
 *
 * Called by the client when the dashboard loads. If the 2027 broadcast
 * doesn't exist yet, it creates it (as the admin) with a 7-DAY expiry —
 * so the popup shows to every user who logs in within the 7-day window,
 * and stops appearing after that. On creation it fans out:
 *   - a Notification row for EVERY user (shows in their notification panel)
 *   - a web push notification to EVERY user (best-effort)
 *
 * Auth required: any signed-in user can trigger the seed (the broadcast is
 * always created by the configured admin email). Idempotent — safe to call
 * on every dashboard load.
 */
export async function POST() {
  try {
    const { user, response } = await requireAuth()
    if (!user) return response!

    // The canonical New Year 2027 + Christmas broadcast content.
    const TITLE = 'Happy New Year 2027! 🎄✨'
    const MESSAGE =
      'እንኳን በዓመቱ አደረሳችሁ! 🎉 Wishing you a joyful and prosperous New Year 2027 ' +
      'filled with peace, health, happiness and success. May all your dreams ' +
      'come true! Thank you for being part of our family. 🎄🎁\n\nHABESHA EXCHANGE ✅️'

    // Look for an existing 2027 broadcast by title/message match (plain
    // string contains — works on both SQLite dev + Postgres production).
    // NOTE: deliberately specific markers ("2027" / "🎄") so it can never
    // collide with the Ethiopian New Year (Enkutatash 🌼) broadcast.
    const existing = await db.broadcast.findFirst({
      where: {
        OR: [
          { title: { contains: '2027' } },
          { title: { contains: '🎄' } },
          { message: { contains: '2027' } },
          { message: { contains: '🎄' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 1,
    })

    if (existing) {
      // Already seeded — return it so the caller can pick it up + mark seen.
      return NextResponse.json({
        ok: true,
        seeded: false,
        broadcast: { id: existing.id, title: existing.title, message: existing.message, createdAt: existing.createdAt },
      })
    }

    // Find the admin user to attach as the broadcast author.
    const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'amareeyob533@gmail.com'
    const admin = await db.user.findUnique({ where: { email: adminEmail }, select: { id: true } })
    if (!admin) {
      // Admin doesn't exist yet on this DB (e.g. fresh deploy). We can't
      // create a broadcast without an adminId. Return empty so the popup
      // just doesn't show — the user will see it once the admin signs up.
      return NextResponse.json({ ok: false, reason: 'no_admin' }, { status: 200 })
    }

    // Create the broadcast with a 7-day display window.
    const EXPIRY_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
    const broadcast = await db.broadcast.create({
      data: {
        adminId: admin.id,
        title: TITLE,
        message: MESSAGE,
        videoData: null,
        videoMime: null,
        videoSize: 0,
        isGift: false,
        expiresAt: new Date(Date.now() + EXPIRY_MS), // shows for 7 days, then auto-hides
      },
    })

    // Fan-out: create a Notification row for EVERY user so it shows in their
    // notification panel. Batched for SQLite/Postgres parameter limits.
    const users = await db.user.findMany({ select: { id: true } })
    if (users.length > 0) {
      const CHUNK = 200
      for (let i = 0; i < users.length; i += CHUNK) {
        const slice = users.slice(i, i + CHUNK)
        await db.notification.createMany({
          data: slice.map((u) => ({
            userId: u.id,
            title: TITLE,
            message: MESSAGE,
            type: 'info',
          })),
        })
      }
    }

    // Send a web push notification to every user (best-effort, non-blocking).
    if (users.length > 0) {
      const pushTitle = `Happy New Year 2027! 🎄✨`
      const pushBody = MESSAGE.length > 120 ? MESSAGE.slice(0, 120) + '…' : MESSAGE
      const PUSH_CONCURRENCY = 8
      let cursor = 0
      const workers: Promise<void>[] = []
      const runNext = async (): Promise<void> => {
        while (cursor < users.length) {
          const idx = cursor++
          const u = users[idx]
          await sendPushNotification(u.id, { title: pushTitle, body: pushBody, url: '/', tag: `broadcast-${broadcast.id}` }).catch(() => {})
        }
      }
      for (let w = 0; w < PUSH_CONCURRENCY; w++) workers.push(runNext())
      await Promise.all(workers)
    }

    return NextResponse.json({
      ok: true,
      seeded: true,
      broadcast: { id: broadcast.id, title: broadcast.title, message: broadcast.message, createdAt: broadcast.createdAt },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed' }, { status: 500 })
  }
}
