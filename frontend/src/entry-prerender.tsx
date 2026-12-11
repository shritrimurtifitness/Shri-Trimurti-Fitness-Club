import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StaticRouter } from "react-router-dom/server";
import { Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/components/ThemeProvider";
import Index from "@/pages/Index";
import BookingPage from "@/pages/BookingPage";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import TermsOfService from "@/pages/TermsOfService";
import NotFound from "@/pages/NotFound";
import { STATIC_ROUTE_SEO, renderSeoTagsHtml, type SeoConfig } from "@/lib/seo";

const PRERENDER_CONFIG: Record<string, SeoConfig> = {
  "/": STATIC_ROUTE_SEO.home,
  "/book": STATIC_ROUTE_SEO.book,
  "/privacy": STATIC_ROUTE_SEO.privacy,
  "/terms": STATIC_ROUTE_SEO.terms,
  "/404": STATIC_ROUTE_SEO.notFound,
};

export function renderPrerenderRoute(url: string): { appHtml: string; headHtml: string } {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });

  const appHtml = renderToString(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <StaticRouter location={url}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/book" element={<BookingPage />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </StaticRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );

  const seo = PRERENDER_CONFIG[url] || STATIC_ROUTE_SEO.home;
  const headHtml = renderSeoTagsHtml(seo);

  return { appHtml, headHtml };
}
