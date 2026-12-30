'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { motion } from 'framer-motion'
import { ArrowLeft, BadgeCheck, ChevronRight, CircleCheckBig, Handshake, Landmark, ShieldCheck } from 'lucide-react'

type LetterKind = 'nbe' | 'partnership'

/* Exchange-style surfaces (Binance/Bybit palette already used by the app) */
const SHEET = '#121417' // letter sheet

/* ------------------------------------------------------------------ */
/* Public component: opens on the overview carousel tap                */
/* ------------------------------------------------------------------ */
export function VerificationModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [selected, setSelected] = useState<LetterKind | null>(null)

  // Reset to the chooser shortly after close (matches other modal patterns)
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setSelected(null), 300)
      return () => clearTimeout(t)
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[560px] glass-strong border-border/40">
        {selected === null ? (
          <Chooser onSelect={(k) => setSelected(k)} />
        ) : (
          <LetterView kind={selected} onBack={() => setSelected(null)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Step 1 — choose a letter                                            */
/* ------------------------------------------------------------------ */
function Chooser({ onSelect }: { onSelect: (k: LetterKind) => void }) {
  const options = [
    {
      kind: 'nbe' as LetterKind,
      img: '/national-bank.jpg',
      title: 'National Bank of Ethiopia',
      sub: 'Letter of Regulatory Standing',
      icon: Landmark,
    },
    {
      kind: 'partnership' as LetterKind,
      img: '/partnership.jpg',
      title: 'M_S Trading × Habesha Exchange',
      sub: 'Letter of Strategic Collaboration',
      icon: Handshake,
    },
  ]

  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold ring-1 ring-gold/20">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <DialogTitle className="text-lg font-bold">Verification &amp; Partnerships</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Choose a letter to view it in full
          </DialogDescription>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        {options.map((o) => (
          <button
            key={o.kind}
            type="button"
            onClick={() => onSelect(o.kind)}
            className="group flex w-full items-center gap-3 overflow-hidden rounded-xl border border-gold/25 bg-gradient-to-br from-[#1a1410] via-[#221a12] to-[#0f0c08] p-3 text-left transition-colors hover:border-gold/50"
          >
            <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg ring-1 ring-gold/20">
              <img src={o.img} alt={o.title} className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
            </div>
            <div className="relative min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <o.icon className="h-3.5 w-3.5 shrink-0 text-gold" />
                <div className="truncate text-sm font-bold text-foreground">{o.title}</div>
              </div>
              <div className="truncate text-[11px] text-muted-foreground">{o.sub}</div>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#0ECB81]/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#0ECB81] ring-1 ring-[#0ECB81]/25">
                <BadgeCheck className="h-3 w-3" /> Verified · Official letter
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-gold transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>

      <div className="mt-3 text-center text-[10px] text-muted-foreground">
        Tap a letter to open it — letters can be viewed at any time.
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Step 2 — the letter itself                                         */
/* ------------------------------------------------------------------ */
function LetterView({ kind, onBack }: { kind: LetterKind; onBack: () => void }) {
  return (
    <div>
      <DialogTitle className="sr-only">Official letter</DialogTitle>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to letters
      </button>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mt-2 overflow-hidden rounded-xl border border-gold/20 shadow-lg"
      >
        {kind === 'nbe' ? <NbeLetter /> : <PartnershipLetter />}
      </motion.div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Shared exchange-style pieces                                        */
/* ------------------------------------------------------------------ */

/** Brand header bar, like the top of a Binance announcement page */
function LetterHeader({ office }: { office: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0b0e11] px-4 py-3">
      <div className="flex items-center gap-2.5">
        <img src="/habesha-mark.jpg" alt="Habesha Exchange" className="h-8 w-8 rounded-full object-cover ring-1 ring-gold/40" />
        <div className="min-w-0">
          <div className="truncate text-[13px] font-black uppercase tracking-[0.08em] text-foreground">Habesha Exchange</div>
          <div className="truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-gold">Digital Asset Exchange · Addis Ababa · Ethiopia</div>
        </div>
      </div>
      <div className="hidden shrink-0 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-wider text-gold sm:block">
        {office}
      </div>
    </div>
  )
}

/** Green verification banner — the trust anchor, like an exchange KYC "Verified" result */
function VerifiedBanner({ title, line }: { title: string; line: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-[#0ECB81]/20 bg-[#0ECB81]/[0.07] px-4 py-3.5">
      <CircleCheckBig className="h-6 w-6 shrink-0 text-[#0ECB81]" strokeWidth={2.2} />
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-[#0ECB81]">{title}</div>
        <div className="text-[10.5px] leading-snug text-muted-foreground">{line}</div>
      </div>
    </div>
  )
}

/** Info grid — label/value rows like a Binance account info panel */
function InfoGrid({ rows }: { rows: [string, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-px border-b border-white/[0.06] bg-white/[0.05]">
      {rows.map(([k, v]) => (
        <div key={k} className="bg-[#121417] px-4 py-2.5">
          <div className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{k}</div>
          <div className="mt-0.5 truncate text-[11.5px] font-semibold text-foreground">{v}</div>
        </div>
      ))}
    </div>
  )
}

/** Subject row + salutation */
function SubjectRow({ subject }: { subject: string }) {
  const now = new Date()
  const today = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="border-b border-white/[0.06] px-4 py-3">
      <div className="text-[12px] font-bold uppercase tracking-wide text-gold">{subject}</div>
      <div className="mt-1 flex items-center justify-between text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>To whom it may concern</span>
        <span>{today}</span>
      </div>
    </div>
  )
}

/** Gold verification seal — round, stamped, exchange-style */
function LetterSeal() {
  return (
    <div className="flex h-[68px] w-[68px] shrink-0 rotate-[-6deg] flex-col items-center justify-center rounded-full border-2 border-gold/50 bg-gold/[0.06] ring-1 ring-gold/20">
      <BadgeCheck className="h-5 w-5 text-gold" />
      <div className="mt-0.5 text-[6.5px] font-black uppercase tracking-[0.16em] text-gold">Verified</div>
      <div className="text-[5.5px] font-semibold uppercase tracking-[0.1em] text-gold/70">Habesha Exchange</div>
    </div>
  )
}

/** Deterministic "barcode" strip for the verification ID */
function Barcode({ seed }: { seed: string }) {
  const bars: number[] = []
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  let r = h || 12345
  for (let i = 0; i < 36; i++) {
    r = (r * 1103515245 + 12345) >>> 0
    bars.push((r % 3) + 1) // widths 1..3
  }
  return (
    <div className="flex h-5 items-end gap-[2px]">
      {bars.map((w, i) => (
        <div key={i} className="h-full bg-foreground/70" style={{ width: `${w}px` }} />
      ))}
    </div>
  )
}

/** Footer: verification ID strip, like an exchange certificate ID */
function VerifyFooter({ verifId }: { verifId: string }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-[#0b0e11] px-4 py-3">
      <div className="min-w-0">
        <div className="text-[8px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Verification ID</div>
        <div className="mt-0.5 truncate font-mono text-[11px] font-bold tracking-wide text-foreground">{verifId}</div>
        <div className="mt-0.5 text-[8px] text-muted-foreground">Issued electronically · verifiable within the platform</div>
      </div>
      <div className="shrink-0 opacity-70">
        <Barcode seed={verifId} />
      </div>
    </div>
  )
}

/** Image block styled like an exchange announcement banner */
function BannerFigure({ img, alt, caption }: { img: string; alt: string; caption: string }) {
  return (
    <figure className="mx-4 mt-4 overflow-hidden rounded-lg border border-white/[0.07]">
      <img src={img} alt={alt} className="h-28 w-full object-cover" />
      <figcaption className="bg-[#0b0e11] px-3 py-2 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  )
}

/** Signature block */
function Signature({ role, company }: { role: string; company: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[8px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{role}</div>
      <div className="mt-1 w-32 border-b border-white/20 pb-0.5 text-[8px] italic text-muted-foreground/60">signature</div>
      <div className="mt-1 text-[10.5px] font-bold text-foreground">{company}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Letter 1 — National Bank of Ethiopia                                */
/* ------------------------------------------------------------------ */

function NbeLetter() {
  return (
    <div style={{ backgroundColor: SHEET }}>
      <LetterHeader office="Compliance & Regulatory Affairs" />
      <VerifiedBanner
        title="Verified — Legitimate & Known"
        line="Habesha Exchange is a legitimate exchange, recognized in the National Bank of Ethiopia's regulatory environment."
      />
      <InfoGrid
        rows={[
          ['Issuing entity', 'Habesha Exchange'],
          ['Status', 'Verified'],
          ['Jurisdiction', 'Ethiopia · Addis Ababa'],
          ['Regulator', 'National Bank of Ethiopia'],
          ['Letter type', 'Regulatory Standing'],
          ['Reference', 'HEX/RGL'],
        ]}
      />
      <SubjectRow subject="Letter of Regulatory Standing" />

      <div className="space-y-3 px-4 py-4 text-[11.5px] leading-relaxed text-muted-foreground">
        <p>
          This letter is issued by Habesha Exchange for the benefit of its customers, partners and
          the wider public, and it concerns the standing of our company within the Federal
          Democratic Republic of Ethiopia.
        </p>
        <p>
          <strong className="text-foreground">Habesha Exchange</strong> is a digital asset exchange
          duly established and operating from Addis Ababa, Ethiopia. The company is{' '}
          <strong className="text-foreground">known to the National Bank of Ethiopia</strong>, the
          country&apos;s central bank and principal financial regulator, and it conducts its
          business with full regard to the applicable financial laws, regulations and directives
          issued for the sector within the Federal Democratic Republic of Ethiopia.
        </p>
        <p>
          Habesha Exchange operates as a legitimate, transparent and law-abiding financial platform.
          In the ordinary course of its business, the company maintains documented relationships
          with licensed Ethiopian banking institutions — including the Commercial Bank of
          Ethiopia (CBE) — for its settlement and payment operations, and it accepts deposits and
          withdrawals solely through officially registered Ethiopian bank and mobile money
          channels.
        </p>
        <p>
          The company upholds recognised compliance standards across its platform, including
          customer identity verification (KYC), transaction monitoring and anti-money-laundering
          (AML) safeguards, so that every customer is served within a secure and accountable
          environment.
        </p>
        <p>
          On the basis of the above, the public may rely on the fact that{' '}
          <strong className="text-foreground">
            Habesha Exchange is a legitimate business, known in the National Bank of Ethiopia&apos;s
            regulatory environment, and operating openly under Ethiopian financial law.
          </strong>
        </p>
      </div>

      <BannerFigure
        img="/national-bank.jpg"
        alt="National Bank of Ethiopia"
        caption="National Bank of Ethiopia — Addis Ababa"
      />

      <div className="mt-4 flex items-end justify-between gap-3 px-4 pb-4">
        <Signature role="Issued by · Compliance Office" company="Compliance & Regulatory Affairs" />
        <LetterSeal />
      </div>

      <VerifyFooter verifId="HEX-RGL-2026-0049137" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Letter 2 — M_S Trading × Habesha Exchange                           */
/* ------------------------------------------------------------------ */

function PartnershipLetter() {
  return (
    <div style={{ backgroundColor: SHEET }}>
      <LetterHeader office="Joint Partnership Declaration" />
      <VerifiedBanner
        title="Verified — Strategic Partnership"
        line="M_S Trading and Habesha Exchange are confirmed strategic partners, working together in the Ethiopian market."
      />
      <InfoGrid
        rows={[
          ['Party one', 'M_S Trading'],
          ['Party two', 'Habesha Exchange'],
          ['Partnership', 'Strategic Collaboration'],
          ['Status', 'Active · Verified'],
          ['Letter type', 'Partnership Declaration'],
          ['Reference', 'HEX/PTR'],
        ]}
      />
      <SubjectRow subject="Letter of Strategic Collaboration" />

      <div className="space-y-3 px-4 py-4 text-[11.5px] leading-relaxed text-muted-foreground">
        <p>
          This letter is issued jointly by <strong className="text-foreground">M_S Trading</strong>{' '}
          and <strong className="text-foreground">Habesha Exchange</strong> to confirm, for the
          benefit of their customers and partners, the formal collaboration established between
          the two companies.
        </p>
        <p>
          <strong className="text-foreground">M_S Trading</strong> is a professional forex trading
          company with expertise in the foreign-exchange markets, and{' '}
          <strong className="text-foreground">Habesha Exchange</strong> is a digital asset exchange
          based in Addis Ababa, Ethiopia. The two companies work together as strategic partners:
          M_S Trading contributes its knowledge of the forex markets and trading practice, while
          Habesha Exchange provides its secure digital-asset platform, Ethiopian banking settlement
          channels and customer service infrastructure.
        </p>
        <p>
          Under this collaboration the partners coordinate their operations to deliver trusted,
          transparent and compliant financial services across Ethiopia — combining the strengths
          of both houses for the benefit of every customer.
        </p>
        <p>
          The partnership reflects the shared commitment of both companies to professionalism,
          accountability and the highest standard of service in the Ethiopian financial market.
        </p>
      </div>

      <BannerFigure
        img="/partnership.jpg"
        alt="M_S Trading × Habesha Exchange"
        caption="M_S Trading × Habesha Exchange — Partnership"
      />

      <div className="mt-4 flex items-end justify-between gap-3 px-4 pb-4">
        <div className="space-y-3.5">
          <Signature role="For M_S Trading" company="Managing Director · M_S Trading" />
          <Signature role="For Habesha Exchange" company="Chief Executive Officer · Habesha Exchange" />
        </div>
        <LetterSeal />
      </div>

      <VerifyFooter verifId="HEX-PTR-2026-0077241" />
    </div>
  )
}
