'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Camera, Loader2, Check, RefreshCw, AlertCircle, ScanFace } from 'lucide-react'
import { motion } from 'framer-motion'

interface LiveCameraCaptureProps {
  /**
   * Called when the live verification finishes. Contains ONE still JPEG
   * snapshot captured silently from the live preview.
   * NO video is ever recorded, saved or uploaded.
   */
  onCaptured: (result: { snapshots: Blob[] }) => void
  /** Duration of the verification animation in seconds. */
  duration?: number
  /** Optional: called when the user chooses to continue without a live photo
   *  (only offered in the error state, e.g. no camera available). */
  onSkip?: () => void
}

type Status = 'starting' | 'ready' | 'recording' | 'done' | 'error'

/**
 * Live camera verification step.
 * - Opens the FRONT camera (`facingMode: 'user'`, no audio).
 * - On "Start": runs a `duration`-second verification sequence with a pulsing
 *   REC indicator + countdown and a smooth zoom animation on the preview.
 * - Mid-sequence it silently captures ONE still JPEG snapshot from the live
 *   <video> into an offscreen canvas (mirrored to match the selfie preview,
 *   JPEG-compressed). No MediaRecorder, no video file, ever.
 * - When the sequence ends it stops all camera tracks and reports the
 *   snapshot via onCaptured.
 */
export function LiveCameraCapture({
  onCaptured,
  duration = 3,
  onSkip,
}: LiveCameraCaptureProps) {
  const liveRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const snapshotsRef = useRef<Blob[]>([])
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const [status, setStatus] = useState<Status>('starting')
  const [errorMsg, setErrorMsg] = useState('')
  const [countdown, setCountdown] = useState(duration)

  /** Stop every camera track and clear pending timers. */
  const stopEverything = useCallback(() => {
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  /** Start (or restart) the front camera. */
  const start = useCallback(async () => {
    setStatus('starting')
    setErrorMsg('')
    stopEverything()
    try {
      // Front ("user") camera, no microphone — exactly as specified.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      streamRef.current = stream
      if (liveRef.current) {
        liveRef.current.srcObject = stream
        await liveRef.current.play().catch(() => {})
      }
      setStatus('ready')
    } catch (err: any) {
      console.error('Camera error:', err)
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Camera access was blocked. Please allow camera permission in your browser settings, then retry.'
          : err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError'
          ? 'No camera found on this device. Connect a camera and retry, or continue without the live photo.'
          : 'Could not start the camera. ' + (err?.message || 'Please retry.'),
      )
      setStatus('error')
    }
  }, [stopEverything])

  // Start camera on mount; stop everything on unmount.
  useEffect(() => {
    start()
    return () => {
      stopEverything()
    }
  }, [start, stopEverything])

  /**
   * Silently capture ONE still JPEG snapshot from the live <video> element
   * using an offscreen canvas. The image is mirrored horizontally so it
   * matches what the user sees in the selfie preview.
   */
  const captureSnapshot = useCallback((): Blob | null => {
    const video = liveRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return null
    const canvas = document.createElement('canvas')
    const w = Math.min(640, video.videoWidth)
    const h = Math.round((w * video.videoHeight) / video.videoWidth)
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    // Mirror horizontally to match the selfie preview.
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    const base64 = dataUrl.split(',')[1]
    if (!base64) return null
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: 'image/jpeg' })
  }, [])

  /** Run the verification sequence: countdown + zoom + silent snapshots. */
  const runVerification = useCallback(() => {
    if (!streamRef.current) return
    snapshotsRef.current = []
    setCountdown(duration)
    setStatus('recording')

    // Countdown: duration → 1 (e.g. 00:04 → 00:01).
    const tick = setInterval(() => {
      setCountdown((c) => (c > 1 ? c - 1 : 1))
    }, 1000)
    timersRef.current.push(setTimeout(() => clearInterval(tick), duration * 1000))

    // One silent still snapshot mid-sequence (single JPEG — one picture is enough).
    const at = (ms: number) =>
      timersRef.current.push(
        setTimeout(() => {
          const snap = captureSnapshot()
          if (snap && snapshotsRef.current.length === 0) snapshotsRef.current.push(snap)
        }, ms),
      )
    at(Math.round(duration * 500))

    // End of sequence: stop ALL camera tracks, then hand over the snapshots.
    timersRef.current.push(
      setTimeout(() => {
        clearInterval(tick)
        stopEverything()
        if (snapshotsRef.current.length === 0) {
          // Extremely rare (camera produced no frames) — let the user retry.
          setErrorMsg('Live photo could not be captured. Please retry.')
          setStatus('error')
          return
        }
        setStatus('done')
        onCaptured({ snapshots: [...snapshotsRef.current] })
      }, duration * 1000),
    )
  }, [duration, captureSnapshot, onCaptured, stopEverything])

  const countdownLabel = `00:${String(Math.max(1, countdown)).padStart(2, '0')}`

  return (
    <div className="space-y-3">
      {/* Circular dark-mode live preview frame */}
      <div className="relative mx-auto h-[224px] w-[224px]">
        <div className="absolute inset-0 overflow-hidden rounded-full border-2 border-gold/40 bg-black shadow-lg">
          {/* Mirror wrapper (CSS mirror) + zoom-animated <video> inside it */}
          <div className="absolute inset-0" style={{ transform: 'scaleX(-1)' }}>
            <motion.video
              ref={liveRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
              animate={
                status === 'recording'
                  ? { scale: [1, 1.12, 1.04, 1] }
                  : { scale: 1 }
              }
              transition={{ duration, times: [0, 0.45, 0.75, 1], ease: 'easeInOut' }}
            />
          </div>

          {/* Pulsing face-guide ring while verifying */}
          {status === 'recording' && (
            <div className="pointer-events-none absolute inset-[10%] animate-pulse rounded-full border-2 border-up/80" />
          )}

          {/* REC indicator + countdown */}
          {status === 'recording' && (
            <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 backdrop-blur-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              <span className="font-mono text-[10px] font-bold tracking-widest text-white">
                REC {countdownLabel}
              </span>
            </div>
          )}

          {/* Starting overlay */}
          {status === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-gold" />
              <span className="text-xs">Starting camera…</span>
            </div>
          )}

          {/* Error overlay */}
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 p-5 text-center">
              <AlertCircle className="h-7 w-7 text-down" />
              <span className="text-[11px] leading-snug text-muted-foreground">{errorMsg}</span>
            </div>
          )}

          {/* Done checkmark */}
          {status === 'done' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-up text-white ring-4 ring-up/30">
                <Check className="h-6 w-6" />
              </div>
              <span className="text-xs font-semibold text-up">Live verification complete</span>
            </div>
          )}
        </div>
      </div>

      {/* Instructional text */}
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <ScanFace className="h-3.5 w-3.5 shrink-0 text-gold" />
        Hold still and look at the camera
      </p>
      <p className="text-center text-[10px] text-muted-foreground/70">
        Live face check · no video is recorded or stored — only one still photo
      </p>

      {/* Controls */}
      {status === 'ready' && (
        <Button
          type="button"
          className="bg-gold-gradient h-10 w-full font-semibold text-primary-foreground"
          onClick={runVerification}
        >
          <Camera className="mr-1 h-4 w-4" /> Start Live Verification ({duration}s)
        </Button>
      )}
      {status === 'recording' && (
        <Button type="button" disabled className="h-10 w-full">
          <Loader2 className="mr-1 h-4 w-4 animate-spin" /> Verifying… {countdownLabel}
        </Button>
      )}
      {status === 'error' && (
        <div className="space-y-2">
          <Button type="button" className="h-10 w-full" onClick={start}>
            <RefreshCw className="mr-1 h-4 w-4" /> Retry Camera
          </Button>
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="w-full text-center text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Continue without live photo
            </button>
          )}
        </div>
      )}
    </div>
  )
}
