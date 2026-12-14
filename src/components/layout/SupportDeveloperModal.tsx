import { ExternalLink, Heart } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const RAZORPAY_SUPPORT_URL = 'https://razorpay.me/@prodwok';

/**
 * Reusable QR code + Razorpay link block for supporting the developer.
 */
export function SupportDeveloperContent({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'flex flex-col sm:flex-row items-center gap-4' : 'flex flex-col items-center text-center gap-3'}>
      <div className="rounded-2xl bg-white p-3 shadow-sm border border-border/60 shrink-0">
        <img
          src="/support-qr.jpg"
          alt="Scan QR code with Google Pay or UPI to support the developer"
          className={compact ? 'h-40 w-40 object-contain rounded-lg' : 'h-56 w-56 object-contain rounded-lg'}
        />
      </div>
      <div className={compact ? 'space-y-2 text-center sm:text-left' : 'space-y-2 text-center'}>
        <p className={compact ? 'text-sm font-medium flex items-center justify-center sm:justify-start gap-1.5' : 'text-sm font-medium flex items-center justify-center gap-1.5'}>
          <Heart className="h-4 w-4 text-rose-500 fill-rose-500 shrink-0" />
          <span>Thank you for using prodwok!</span>
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          If prodwok helps you stay focused and organized, scan this QR code with Google Pay / UPI
          or support online via Razorpay (cards, UPI, and international payments).
        </p>
        <div className={compact ? 'pt-0.5 flex flex-wrap items-center justify-center sm:justify-start gap-2' : 'pt-1 flex flex-col items-center gap-1.5'}>
          <a
            href={RAZORPAY_SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary/90 active:scale-[0.98]"
          >
            <Heart className="h-3.5 w-3.5 text-rose-400 fill-rose-400 shrink-0" />
            <span>Support via Razorpay</span>
            <ExternalLink className="h-3 w-3 opacity-80 shrink-0" />
          </a>
          <span className="text-[11px] text-muted-foreground">Cards, UPI &amp; International</span>
        </div>
      </div>
    </div>
  );
}

export function SupportDeveloperModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogTitle className="text-center">Support the Developer</DialogTitle>
        <div className="pt-2">
          <SupportDeveloperContent />
        </div>
      </DialogContent>
    </Dialog>
  );
}
