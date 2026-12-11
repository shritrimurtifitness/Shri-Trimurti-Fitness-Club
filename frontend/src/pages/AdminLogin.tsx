import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRightLeft,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { toast } from "sonner";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthSplitShell from "@/components/auth/AuthSplitShell";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (!payload.exp) return true;
    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export default function AdminLogin() {
  const [email, setEmail] = useState(
    () => localStorage.getItem("savedAdminEmail") || "shritrimurtifitness@gmail.com"
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [rememberMe, setRememberMe] = useState(
    () => localStorage.getItem("adminRememberMe") !== "false"
  );
  const [loginMode, setLoginMode] = useState<"password" | "pin">("password");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBiometricLoading, setIsBiometricLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const supportsBiometrics = typeof window !== "undefined" && browserSupportsWebAuthn();
  const navigate = useNavigate();

  const handleBiometricLogin = async (silentIfBlocked = false) => {
    setIsBiometricLoading(true);
    setFormError(null);
    try {
      const optRes = await api.post("/auth/webauthn/login-options", {
        email: email.trim() || undefined,
      });
      const { options, challengeToken } = optRes.data;
      const authResp = await startAuthentication({ optionsJSON: options });
      const verifyRes = await api.post("/auth/webauthn/login-verify", {
        response: authResp,
        challengeToken,
        rememberMe,
      });

      sessionStorage.removeItem("adminJustLoggedOut");
      localStorage.setItem("adminToken", verifyRes.data.token);
      localStorage.setItem("adminLastActive", Date.now().toString());
      localStorage.setItem("adminBiometricEnabled", "true");
      if (verifyRes.data.user?.email) {
        localStorage.setItem("savedAdminEmail", verifyRes.data.user.email);
      }

      const user = verifyRes.data.user;
      toast.success(
        user.role === "admin" ? "Unlocked with biometrics!" : `Welcome, ${user.name}!`
      );
      navigate("/admin");
    } catch (error: any) {
      if (silentIfBlocked) return;
      const msg =
        error?.name === "NotAllowedError"
          ? "Biometric verification cancelled."
          : error?.response?.data?.error || error?.message || "Biometric login failed";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsBiometricLoading(false);
    }
  };

  useEffect(() => {
    const isExpired = new URLSearchParams(window.location.search).get("expired") === "true";
    const existingToken = localStorage.getItem("adminToken");
    if (!isExpired && isTokenValid(existingToken)) {
      navigate("/admin", { replace: true });
      return;
    }

    if (isExpired) {
      setFormError("Your session expired. Sign in again to continue.");
      toast.error("Your session has expired. Please log in to continue.");
    }

    const justLoggedOut = sessionStorage.getItem("adminJustLoggedOut") === "true";
    const bioEnabled = localStorage.getItem("adminBiometricEnabled") === "true";
    if (supportsBiometrics && bioEnabled && !justLoggedOut) {
      const t = setTimeout(() => {
        handleBiometricLogin(true);
      }, 250);
      return () => clearTimeout(t);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !email.includes("@")) {
      setFormError("Please enter a valid admin email address.");
      return;
    }
    if (loginMode === "password" && !password) {
      setFormError("Please enter your password.");
      return;
    }
    if (loginMode === "pin" && pin.length !== 4) {
      setFormError("Please enter your 4-digit access PIN.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response =
        loginMode === "password"
          ? await api.post("/auth/login", { email, password, rememberMe })
          : await api.post("/auth/login-pin", { email, pin, rememberMe });

      sessionStorage.removeItem("adminJustLoggedOut");
      localStorage.setItem("adminToken", response.data.token);
      localStorage.setItem("adminLastActive", Date.now().toString());
      if (rememberMe) {
        localStorage.setItem("savedAdminEmail", email);
        localStorage.setItem("adminRememberMe", "true");
      } else {
        localStorage.removeItem("savedAdminEmail");
        localStorage.setItem("adminRememberMe", "false");
      }

      const user = response.data.user;
      toast.success(user.role === "admin" ? "Welcome back, Admin!" : `Welcome, ${user.name}!`);
      navigate("/admin");
    } catch (error: any) {
      const msg = error.response?.data?.error || "Invalid credentials. Please try again.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <SeoHead {...STATIC_ROUTE_SEO.adminLogin} />
      <AuthSplitShell
      title="Admin Sign In"
      subtitle="Access turf bookings, slot rules, and venue operations."
    >
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-5 shadow-xs">
        {/* Auth Mode Switcher */}
        <div
          role="tablist"
          aria-label="Authentication method"
          className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={loginMode === "password"}
            onClick={() => {
              setLoginMode("password");
              setFormError(null);
            }}
            className={cn(
              "py-2 text-xs font-semibold rounded-lg transition-colors",
              loginMode === "password"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={loginMode === "pin"}
            onClick={() => {
              setLoginMode("pin");
              setFormError(null);
            }}
            className={cn(
              "py-2 text-xs font-semibold rounded-lg transition-colors",
              loginMode === "pin"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            4-Digit PIN
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-destructive font-medium"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="admin-email"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Admin Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="admin-email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                }}
                placeholder="shritrimurtifitness@gmail.com"
                type="email"
                autoComplete="email"
                className="pl-10 h-11"
              />
            </div>
          </div>

          {loginMode === "password" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="admin-password"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </Label>
                <Link
                  to="/admin/forgot-password"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="admin-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Enter password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="pl-10 pr-10 h-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded p-0.5"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label
                htmlFor="admin-pin"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                4-Digit Quick PIN
              </Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="admin-pin"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/[^0-9]/g, "").substring(0, 4));
                    setFormError(null);
                  }}
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  placeholder="••••"
                  className="pl-10 pr-10 text-center tracking-[0.75em] font-mono font-bold h-11"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded p-0.5"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
            <span className="text-xs text-muted-foreground">
              Keep me signed in for 30 days
            </span>
          </label>

          <Button type="submit" disabled={isSubmitting} className="w-full h-11 font-semibold">
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : loginMode === "password" ? (
              "Sign In with Password"
            ) : (
              "Sign In with PIN"
            )}
          </Button>

          {supportsBiometrics && (
            <Button
              type="button"
              variant="outline"
              onClick={() => handleBiometricLogin(false)}
              disabled={isBiometricLoading || isSubmitting}
              className="w-full h-11 font-semibold gap-2"
            >
              {isBiometricLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Fingerprint className="h-4 w-4 text-primary" />
              )}
              {isBiometricLoading ? "Verifying Biometrics…" : "Unlock with Passkey / Fingerprint"}
            </Button>
          )}
        </form>

        <div className="border-t border-border pt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">Staff on gate duty?</span>
          <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs font-semibold">
            <Link to="/admin/staff-login">
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Staff PIN Entry
            </Link>
          </Button>
        </div>
      </div>
    </AuthSplitShell>
    </>
  );
}
