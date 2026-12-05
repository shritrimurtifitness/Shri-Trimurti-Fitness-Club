import { useState } from "react";
import { Tag, X, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api from "@/lib/api";

export interface AppliedAdminCoupon {
  code: string;
  discountAmount: number;
}

interface AdminCouponFieldProps {
  phone: string;
  slotPrice: number;
  appliedCoupon: AppliedAdminCoupon | null;
  onApply: (coupon: AppliedAdminCoupon | null) => void;
}

export default function AdminCouponField({
  phone,
  slotPrice,
  appliedCoupon,
  onApply,
}: AdminCouponFieldProps) {
  const [codeInput, setCodeInput] = useState("");
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleApply = async () => {
    const trimmed = codeInput.trim().toUpperCase();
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
                handleApply();
              }
            }}
            className="bg-background font-mono uppercase text-xs h-9"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={validating || !codeInput.trim()}
            onClick={handleApply}
            className="h-9 px-3 font-bold text-xs shrink-0"
          >
            {validating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
          </Button>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] text-destructive font-medium">{errorMsg}</p>
      )}
    </div>
  );
}
