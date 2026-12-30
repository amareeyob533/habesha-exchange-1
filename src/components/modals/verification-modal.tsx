'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { motion } from 'framer-motion'
import { ArrowLeft, BadgeCheck, ChevronRight, FileText, Handshake, Landmark, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

type LetterKind = 'nbe' | 'partnership'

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
              <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-gold/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gold ring-1 ring-gold/20">
                <FileText className="h-3 w-3" /> Official letter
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
        className="mt-2 overflow-hidden rounded-xl border border-gold/30 shadow-lg"
      >
        {kind === 'nbe' ? <NbeLetter /> : <PartnershipLetter />}
      </motion.div>
    </div>
  )
}

/* Shared pieces ---------------------------------------------------- */

function LetterSeal() {
  return (
    <div className="flex h-[76px] w-[76px] shrink-0 rotate-[-8deg] flex-col items-center justify-center rounded-full border-2 border-dashed border-[#b8912a]/70 text-[#8a6d1f]">
      <BadgeCheck className="h-5 w-5" />
      <div className="mt-0.5 text-[7px] font-black uppercase tracking-[0.14em]">Verified</div>
      <div className="text-[6px] font-semibold uppercase tracking-[0.1em]">Habesha Exchange</div>
    </div>
  )
}

function LetterheadRow({ sub }: { sub: string }) {
  return (
    <div className="flex items-center justify-between border-b-2 border-[#b8912a]/60 pb-3">
      <div className="flex items-center gap-3">
        <img src="/habesha-mark.jpg" alt="Habesha Exchange" className="h-11 w-11 rounded-full object-cover ring-1 ring-[#b8912a]/50" />
        <div>
          <div className="text-[15px] font-black uppercase tracking-[0.08em] text-[#1a1410]">Habesha Exchange</div>
          <div className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-[#8a6d1f]">Digital Asset Exchange · Addis Ababa · Ethiopia</div>
        </div>
      </div>
      <div className="hidden text-right text-[9px] leading-relaxed text-stone-600 sm:block">
        <div>{sub}</div>
      </div>
    </div>
  )
}

function RefRow({ refNo }: { refNo: string }) {
  const now = new Date()
  const today = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="mt-3 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-stone-600">
      <span>Ref: {refNo}/{now.getFullYear()}/{String(now.getMonth() + 1).padStart(2, '0')}</span>
      <span>Date: {today}</span>
    </div>
  )
}

/* Letter 1 — National Bank of Ethiopia ---------------------------- */

function NbeLetter() {
  return (
    <div className="bg-[#faf7ef] p-5 font-serif text-[12.5px] leading-relaxed text-stone-800 sm:p-6">
      <LetterheadRow sub="Compliance & Regulatory Affairs" />
      <RefRow refNo="HEX/RGL" />

      <div className="mt-4">
        <div className="text-[13px] font-bold uppercase tracking-wide text-[#1a1410]">Subject: Letter of Regulatory Standing</div>
        <div className="mt-3">To Whom It May Concern,</div>

        <div className="mt-2 space-y-2.5 text-stone-700">
          <p>
            This letter is issued by Habesha Exchange for the benefit of its customers, partners and
            the wider public, and it concerns the standing of our company within the Federal
            Democratic Republic of Ethiopia.
          </p>
          <p>
            <strong>Habesha Exchange</strong> is a digital asset exchange duly established and
            operating from Addis Ababa, Ethiopia. The company is <strong>known to the National Bank
            of Ethiopia</strong>, the country&apos;s central bank and principal financial regulator,
            and it conducts its business with full regard to the applicable financial laws,
            regulations and directives issued for the sector within the Federal Democratic
            Republic of Ethiopia.
          </p>
          <p>
            Habesha Exchange operates as a legitimate, transparent and law-abiding financial
            platform. In the ordinary course of its business, the company maintains documented
            relationships with licensed Ethiopian banking institutions — including the Commercial
            Bank of Ethiopia (CBE) — for its settlement and payment operations, and it accepts
            deposits and withdrawals solely through officially registered Ethiopian bank and mobile
            money channels.
          </p>
          <p>
            The company upholds recognised compliance standards across its platform, including
            customer identity verification (KYC), transaction monitoring and anti-money-laundering
            (AML) safeguards, so that every customer is served within a secure and accountable
            environment.
          </p>
          <p>
            On the basis of the above, the public may rely on the fact that <strong>Habesha
            Exchange is a legitimate business, known in the National Bank of Ethiopia&apos;s
            regulatory environment, and operating openly under Ethiopian financial law.</strong>
          </p>
        </div>
      </div>

      <figure className="mt-4">
        <img src="/national-bank.jpg" alt="National Bank of Ethiopia" className="h-32 w-full rounded-md border border-stone-300 object-cover" />
        <figcaption className="mt-1 text-center text-[8.5px] font-semibold uppercase tracking-wider text-stone-500">
          National Bank of Ethiopia — Addis Ababa
        </figcaption>
      </figure>

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-[10px] font-semibold text-stone-600">Issued by</div>
          <div className="mt-1 w-40 border-b border-stone-400 pb-0.5 text-[9px] italic text-stone-500">signature</div>
          <div className="mt-1 text-[10.5px] font-bold text-[#1a1410]">Compliance &amp; Regulatory Affairs Office</div>
          <div className="text-[9px] text-stone-600">Habesha Exchange · Addis Ababa, Ethiopia</div>
        </div>
        <LetterSeal />
      </div>

      <div className="mt-4 border-t border-stone-300 pt-2 text-center text-[7.5px] uppercase tracking-wider text-stone-500">
        This letter is issued electronically by Habesha Exchange and is available within the platform at any time.
      </div>
    </div>
  )
}

/* Letter 2 — M_S Trading × Habesha Exchange ------------------------ */

function PartnershipLetter() {
  return (
    <div className="bg-[#faf7ef] p-5 font-serif text-[12.5px] leading-relaxed text-stone-800 sm:p-6">
      <LetterheadRow sub="Joint Partnership Declaration" />
      <RefRow refNo="HEX/PTR" />

      <div className="mt-4">
        <div className="text-[13px] font-bold uppercase tracking-wide text-[#1a1410]">Subject: Letter of Strategic Collaboration</div>
        <div className="mt-3">To Whom It May Concern,</div>

        <div className="mt-2 space-y-2.5 text-stone-700">
          <p>
            This letter is issued jointly by <strong>M_S Trading</strong> and{' '}
            <strong>Habesha Exchange</strong> to confirm, for the benefit of their customers and
            partners, the formal collaboration established between the two companies.
          </p>
          <p>
            <strong>M_S Trading</strong> is a professional forex trading company with expertise in
            the foreign-exchange markets, and <strong>Habesha Exchange</strong> is a digital asset
            exchange based in Addis Ababa, Ethiopia. The two companies work together as strategic
            partners: M_S Trading contributes its knowledge of the forex markets and trading
            practice, while Habesha Exchange provides its secure digital-asset platform,
            Ethiopian banking settlement channels and customer service infrastructure.
          </p>
          <p>
            Under this collaboration the partners coordinate their operations to deliver trusted,
            transparent and compliant financial services across Ethiopia — combining the
            strengths of both houses for the benefit of every customer.
          </p>
          <p>
            The partnership reflects the shared commitment of both companies to professionalism,
            accountability and the highest standard of service in the Ethiopian financial market.
          </p>
        </div>
      </div>

      <figure className="mt-4">
        <img src="/partnership.jpg" alt="M_S Trading × Habesha Exchange" className="h-32 w-full rounded-md border border-stone-300 object-cover" />
        <figcaption className="mt-1 text-center text-[8.5px] font-semibold uppercase tracking-wider text-stone-500">
          M_S Trading × Habesha Exchange — Partnership
        </figcaption>
      </figure>

      <div className="mt-5 flex items-end justify-between gap-4">
        <div className="space-y-4">
          <div>
            <div className="text-[10px] font-semibold text-stone-600">For M_S Trading</div>
            <div className="mt-1 w-36 border-b border-stone-400 pb-0.5 text-[9px] italic text-stone-500">signature</div>
            <div className="mt-1 text-[10.5px] font-bold text-[#1a1410]">Managing Director</div>
            <div className="text-[9px] text-stone-600">M_S Trading</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-stone-600">For Habesha Exchange</div>
            <div className="mt-1 w-36 border-b border-stone-400 pb-0.5 text-[9px] italic text-stone-500">signature</div>
            <div className="mt-1 text-[10.5px] font-bold text-[#1a1410]">Chief Executive Officer</div>
            <div className="text-[9px] text-stone-600">Habesha Exchange · Addis Ababa</div>
          </div>
        </div>
        <LetterSeal />
      </div>

      <div className="mt-4 border-t border-stone-300 pt-2 text-center text-[7.5px] uppercase tracking-wider text-stone-500">
        This letter is issued electronically by the partners and is available within the platform at any time.
      </div>
    </div>
  )
}
