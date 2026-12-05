import { useEffect, useState } from "react";
import { Tag, X, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api from "@/lib/api";

export interface AppliedAdminCoupon {
  code: string;
  discountAmount: number;
}

interface PublicOffer {
  id: string;
  code: string;
  title?: string;
  discount_type: "flat" | "percent";
  discount_value: number;
  max_discount?: number | null;
  min_booking_amount: number;
  is_first_booking_only: boolean;
}

interface AdminCouponFieldProps {
  phone: string;
  slotPrice: number;
  slotCount?: number;
  appliedCoupon: AppliedAdminCoupon | null;
  onApply: (coupon: AppliedAdminCoupon | null) => void;
}

export default function AdminCouponField({
  phone,
  slotPrice,
  slotCount = 1,
  appliedCoupon,
  onApply,
}: AdminCouponFieldProps) {
  const [codeInput, setCodeInput] = useState("");
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [publicOffers, setPublicOffers] = useState<PublicOffer[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);

  useEffect(() => {
    const cleanPhone = (phone || "").replace(/\D/g, "");
    if (cleanPhone.length > 0 && cleanPhone.length < 10) return;

    const timer = setTimeout(async () => {
      setLoadingOffers(true);
      try {
        const res = await api.get("/coupons/public-offers", {
          params: {
            ...(cleanPhone.length >= 10 ? { phone: cleanPhone } : {}),
            ...(slotPrice > 0 ? { amount: slotPrice } : {}),
          },
        });
        setPublicOffers(Array.isArray(res.data?.offers) ? res.data.offers : []);
      } catch {
        setPublicOffers([]);
      } finally {
        setLoadingOffers(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [phone, slotPrice]);

  const validateAndApply = async (rawCode: string) => {
    const trimmed = rawCode.trim().toUpperCase();
    if (!trimmed) return;
    if (slotPrice <= 0) {
      setErrorMsg("Select a slot first before applying a coupon.");
      return;
    }

    setValidating(true);
    setErrorMsg("");
    try {
      const res = await api.post("/coupons/validate", {
        code: trimmed,
        phone: phone.trim(),
        amount: slotPrice,
        slot_count: slotCount,
      });
      if (res.data?.valid) {
        onApply({
          code: res.data.coupon?.code || trimmed,
          discountAmount: Number(res.data.discount_amount) || 0,
        });
        setCodeInput("");
      } else {
        setErrorMsg(res.data?.error || "Invalid coupon code");
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to validate coupon");
    } finally {
      setValidating(false);
    }
  };

  const handleRemove = () => {
    onApply(null);
    setErrorMsg("");
  };

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-primary" />
        <span>Coupon Code (Optional)</span>
      </Label>

      {appliedCoupon ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              <strong className="font-mono tracking-wider">{appliedCoupon.code}</strong> applied (-₹{appliedCoupon.discountAmount})
            </span>
          </div>
          <button
            type="button"
            onClick={handleRemove}
            className="p-1 hover:bg-emerald-500/20 rounded-md transition-colors"
            title="Remove coupon"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <Input
              placeholder="e.g. WELCOME50"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  validateAndApply(codeInput);
                }
              }}
              className="bg-background font-mono uppercase text-xs h-9"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={validating || !codeInput.trim()}
              onClick={() => validateAndApply(codeInput)}
              className="h-9 px-3 font-bold text-xs shrink-0"
            >
              {validating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
            </Button>
          </div>

          {publicOffers.length > 0 && (
            <div className="pt-1 space-y-1">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                <Sparkles className="w-3 h-3 text-primary" />
                <span>Available Public Coupons (1-Click Apply)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {publicOffers.map((offer) => {
                  const meetsMin = slotPrice >= (offer.min_booking_amount || 0);
                  const mult = Math.max(1, Math.floor(slotCount || 1));
                  const discountLabel = offer.discount_type === "percent"
                    ? `${offer.discount_value}% OFF`
                    : mult > 1
                      ? `₹${offer.discount_value * mult} OFF (₹${offer.discount_value}×${mult})`
                      : `₹${offer.discount_value} OFF`;
                  return (
                    <button
                      key={offer.id}
                      type="button"
                      disabled={validating || !meetsMin}
                      onClick={() => validateAndApply(offer.code)}
                      title={
                        !meetsMin
                          ? `Requires min booking of ₹${offer.min_booking_amount}`
                          : offer.title || `Click to apply ${offer.code}`
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] transition-all ${
                        meetsMin
                          ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer font-semibold"
                          : "border-border bg-muted/30 text-muted-foreground/60 cursor-not-allowed"
                      }`}
                    >
                      <span className="font-mono font-bold">{offer.code}</span>
                      <span className="text-[10px] opacity-85">• {discountLabel}</span>
                      {!meetsMin && (
                        <span className="text-[9px] opacity-75">(Min ₹{offer.min_booking_amount})</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {loadingOffers && publicOffers.length === 0 && (
            <p className="text-[10px] text-muted-foreground">Loading available coupons...</p>
          )}
        </>
      )}

      {errorMsg && (
        <p className="text-[11px] text-destructive font-medium">{errorMsg}</p>
      )}
    </div>
  );
}
