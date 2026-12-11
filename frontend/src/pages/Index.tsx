import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/landing/HeroSection";
import QuickBookingSection from "@/components/landing/QuickBookingSection";
import FacilitiesSection from "@/components/landing/FacilitiesSection";
import PricingSection from "@/components/landing/PricingSection";
import AboutSection from "@/components/landing/AboutSection";
import FeaturesSection from "@/components/landing/FeaturesSection";
import UpcomingTournaments from "@/components/landing/UpcomingTournaments";
import GallerySection from "@/components/landing/GallerySection";
import TestimonialsSection from "@/components/landing/TestimonialsSection";
import FAQSection from "@/components/landing/FAQSection";
import ContactSection from "@/components/landing/ContactSection";
import FinalCTASection from "@/components/landing/FinalCTASection";
import FooterSection from "@/components/landing/FooterSection";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";

const Index = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      const timer = setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: "smooth" });
        }
      }, 150);
      return () => clearTimeout(timer);
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-background overflow-x-hidden relative">
      <SeoHead {...STATIC_ROUTE_SEO.home} />
      <Navbar />
      <main>
        <HeroSection />
        <QuickBookingSection />
        <FacilitiesSection />
        <PricingSection />
        <AboutSection />
        <FeaturesSection />
        <UpcomingTournaments />
        <GallerySection />
        <TestimonialsSection />
        <FAQSection />
        <ContactSection />
        <FinalCTASection />
      </main>
      <FooterSection />
      <WhatsAppFloat />
    </div>
  );
};

export default Index;
