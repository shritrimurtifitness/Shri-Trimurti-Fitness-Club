import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface AuthSplitShellProps {
  title: string;
  subtitle: string;
  backTo?: { label: string; to: string };
  children: ReactNode;
}

export default function AuthSplitShell({
  title,
  subtitle,
  backTo = { label: "Back to Arena", to: "/" },
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen bg-background grid grid-cols-1 lg:grid-cols-12">
      {/* Desktop Split-Screen Visual Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 relative bg-forest text-white flex-col justify-between p-10 overflow-hidden">
        <img
          src="/media/arena-koparde-vertical-640.webp"
          width={640}
          height={853}
          alt="Shri Trimurti Sports Arena synthetic turf pitch and floodlight perimeter netting in Koparde"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-forest/85 via-forest/65 to-forest/95"
        />

        <div className="relative z-10 flex items-center gap-3">
          <img src="/media/logo-96.webp" width={40} height={40} alt="Shri Trimurti Sports Arena Logo" className="h-10 w-10 object-contain" />
          <div>
            <p className="font-heading text-base font-bold leading-tight text-white">
              Shri Trimurti
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">
              Sports Arena
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-3 max-w-sm">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-lime">
            Kuditre Factory · Koparde
          </p>
          <h2 className="font-heading text-3xl font-bold leading-tight text-white">
            Operations &amp; Court Control Desk
          </h2>
          <p className="text-sm text-white/75 leading-relaxed">
            Real-time slot verification, QR gate pass check-in, and turf schedule administration.
          </p>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          Shri Trimurti Fitness Club · Authorized Access
        </p>
      </aside>

      {/* Main Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Link
            to={backTo.to}
            className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backTo.label}
          </Link>

          <Link to="/" className="lg:hidden flex items-center gap-2">
            <img src="/media/logo-96.webp" width={32} height={32} alt="Shri Trimurti Sports Arena" className="h-8 w-8 object-contain" />
            <span className="font-heading text-sm font-bold text-foreground">
              Shri Trimurti
            </span>
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>

          {children}
        </div>

        <div className="text-center lg:text-left text-xs text-muted-foreground">
          Looking for your player bookings?{" "}
          <Link to="/my-bookings" className="inline-flex min-h-[32px] items-center font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Track My Bookings
          </Link>
        </div>
      </main>
    </div>
  );
}
