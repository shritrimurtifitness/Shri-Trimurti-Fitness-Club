import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SeoHead {...STATIC_ROUTE_SEO.notFound} />
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 pt-24 pb-16">
        <div className="max-w-md w-full text-center space-y-5">
          <p className="text-overline uppercase tracking-[0.12em] text-primary font-semibold">
            404 · Page Not Found
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            The link may have moved or expired. Return to the main arena page or book your turf
            session directly.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button asChild size="lg" className="w-full sm:w-auto font-semibold">
              <Link to="/book">
                Book Turf Slot
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto font-semibold">
              <Link to="/">Return to Arena Home</Link>
            </Button>
          </div>
        </div>
      </main>
      <FooterSection />
    </div>
  );
};

export default NotFound;
