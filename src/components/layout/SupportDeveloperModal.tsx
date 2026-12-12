import { Heart } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

/**
 * Reusable QR code + message block for supporting the developer.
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
      <div className={compact ? 'space-y-1.5 text-center' : 'space-y-1 text-center'}>
        <p className="text-sm font-medium flex items-center justify-center gap-1.5">
          <Heart className="h-4 w-4 text-rose-500 fill-rose-500 shrink-0" />
          <span>Thank you for using prodwok!</span>
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          If prodwok helps you stay focused and organized, scan this QR code with Google Pay or any UPI app to support ongoing development.
        </p>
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
