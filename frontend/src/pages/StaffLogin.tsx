import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, Delete, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import AuthSplitShell from "@/components/auth/AuthSplitShell";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";

interface Profile {
  id: string;
  name: string;
}

export default function StaffLogin() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [pin, setPin] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/auth/staff-profiles")
      .then((res) => {
        setProfiles(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        toast.error("Failed to load staff profiles");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const handleKeyPress = useCallback(
    (num: string) => {
      if (isSubmitting) return;
      setPinError(null);
      setPin((prev) => (prev.length < 6 ? prev + num : prev));
    },
    [isSubmitting]
  );

  const handleBackspace = useCallback(() => {
    if (isSubmitting) return;
    setPinError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [isSubmitting]);

  const submitLogin = useCallback(
    async (profile: Profile, currentPin: string) => {
      setIsSubmitting(true);
      setPinError(null);
      try {
        const res = await api.post("/auth/login-staff-pin", {
          id: profile.id,
          pin: currentPin,
          rememberMe: true,
        });
        sessionStorage.removeItem("adminJustLoggedOut");
        localStorage.setItem("adminToken", res.data.token);
        localStorage.setItem("adminLastActive", Date.now().toString());
        toast.success(`Welcome, ${res.data.user.name}!`);
        navigate("/admin");
      } catch (error: any) {
        const msg = error.response?.data?.error || "Invalid 6-digit PIN";
        setPinError(msg);
        toast.error(msg);
        setPin("");
      } finally {
        setIsSubmitting(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    if (pin.length === 6 && selectedProfile && !isSubmitting) {
      submitLogin(selectedProfile, pin);
    }
  }, [pin, selectedProfile, isSubmitting, submitLogin]);

  // Keyboard support for accessibility on PIN pad
  useEffect(() => {
    if (!selectedProfile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKeyPress(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedProfile, handleKeyPress, handleBackspace]);

  return (
    <>
      <SeoHead {...STATIC_ROUTE_SEO.staffLogin} />
      <AuthSplitShell
      title={selectedProfile ? `Hello, ${selectedProfile.name}` : "Staff Gate Entry"}
      subtitle={
        selectedProfile
          ? "Enter your 6-digit staff PIN using keypad or keyboard."
          : "Select your staff profile to unlock gate check-in."
      }
      backTo={{ label: "Admin Login", to: "/admin/login" }}
    >
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 shadow-xs">
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-xs">Loading staff roster…</span>
          </div>
        ) : !selectedProfile ? (
          <div className="space-y-5">
            {profiles.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {profiles.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => {
                      setSelectedProfile(profile);
                      setPin("");
                      setPinError(null);
                    }}
                    className="rounded-xl border border-border bg-background p-4 flex flex-col items-center text-center gap-2.5 hover:border-primary/50 hover:bg-primary/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-forest text-lime font-heading text-lg font-bold">
                      {profile.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="font-heading text-sm font-bold text-foreground">
                      {profile.name}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-2">
                <Shield className="h-7 w-7 text-muted-foreground mx-auto" />
                <p className="text-sm font-medium text-foreground">No staff profiles configured</p>
                <p className="text-xs text-muted-foreground">
                  Sign in with an administrator account to create staff access PINs.
                </p>
              </div>
            )}

            <div className="border-t border-border pt-4 text-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate("/admin/login")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Use Administrator Password Login
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => {
                setSelectedProfile(null);
                setPin("");
                setPinError(null);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors rounded"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Switch Staff Profile
            </button>

            {pinError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-destructive"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            {/* 6-Dot PIN Display */}
            <div
              aria-label={`Entered ${pin.length} of 6 PIN digits`}
              className="flex justify-center gap-3 py-1"
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "h-3.5 w-3.5 rounded-full border transition-all",
                    pin.length > i
                      ? "bg-primary border-primary scale-110"
                      : "border-border bg-muted"
                  )}
                />
              ))}
            </div>

            {/* Numeric PIN Grid */}
            <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                <Button
                  key={num}
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => handleKeyPress(num)}
                  className="h-14 text-lg font-heading font-bold tabular-nums"
                >
                  {num}
                </Button>
              ))}
              <div aria-hidden="true" />
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => handleKeyPress("0")}
                className="h-14 text-lg font-heading font-bold tabular-nums"
              >
                0
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting || pin.length === 0}
                onClick={handleBackspace}
                aria-label="Backspace digit"
                className="h-14"
              >
                <Delete className="h-5 w-5" />
              </Button>
            </div>

            {isSubmitting && (
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Verifying PIN…
              </div>
            )}
          </div>
        )}
      </div>
    </AuthSplitShell>
    </>
  );
}
