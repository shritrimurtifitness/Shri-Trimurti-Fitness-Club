import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthSplitShell from "@/components/auth/AuthSplitShell";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("Enter a valid admin email address.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSubmitted(true);
      toast.success("Password reset link sent.");
    } catch (err: any) {
      const msg = err.response?.data?.error || "Unable to send reset link right now.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SeoHead {...STATIC_ROUTE_SEO.forgotPassword} />
      <AuthSplitShell
      title={submitted ? "Check Your Inbox" : "Reset Password"}
      subtitle={
        submitted
          ? "A password recovery email has been dispatched if that address matches an administrator account."
          : "Enter your registered administrator email to receive a secure password reset link."
      }
      backTo={{ label: "Back to Sign In", to: "/admin/login" }}
    >
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 shadow-xs">
        {submitted ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-success/30 bg-success/12 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Check <strong className="text-foreground">{email}</strong> for your password reset link. Check spam or junk folders if it does not arrive within 2 minutes.
            </p>
            <Button asChild variant="outline" className="w-full h-11 font-semibold gap-2">
              <Link to="/admin/login">
                <ArrowLeft className="h-4 w-4" />
                Return to Sign In
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-destructive"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="forgot-email"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Admin Email Address
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="forgot-email"
                  type="email"
                  placeholder="shritrimurtifitness@gmail.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMsg(null);
                  }}
                  autoComplete="email"
                  className="pl-10 h-11"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full h-11 font-semibold gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending Reset Link…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Send Reset Link
                </>
              )}
            </Button>
          </form>
        )}
      </div>
    </AuthSplitShell>
    </>
  );
}
