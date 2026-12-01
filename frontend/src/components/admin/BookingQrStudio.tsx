import { useState, useRef } from "react";
import * as htmlToImage from "html-to-image";
import { QRCodeSVG } from "qrcode.react";
import {
  Download,
  Loader2,
  QrCode,
  MessageCircle,
  Globe,
  Layers,
  Copy,
  Check,
  Smartphone,
  Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import logoImage from "@/assets/logo.png";

type QrMode = "dual" | "whatsapp" | "website";
type PosterFormat = "story" | "print";
type PosterTheme = "dark" | "light";

const DEFAULT_WEBSITE_URL = "https://shritrimurtifitnessclub.in/book";
const DEFAULT_WHATSAPP_NUMBER = "919595153006";
const DEFAULT_WHATSAPP_TEXT = "Hi, I want to book a turf slot";

function sanitizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits || DEFAULT_WHATSAPP_NUMBER;
}

export default function BookingQrStudio() {
  const [qrMode, setQrMode] = useState<QrMode>("dual");
  const [posterFormat, setPosterFormat] = useState<PosterFormat>("story");
  const [theme, setTheme] = useState<PosterTheme>("dark");
  const [headline, setHeadline] = useState("SCAN & BOOK IN 30 SEC");
  const [tagline, setTagline] = useState("BOX CRICKET • FOOTBALL • SNOOKER");
  const [waNumber, setWaNumber] = useState(DEFAULT_WHATSAPP_NUMBER);
  const [waMessage, setWaMessage] = useState(DEFAULT_WHATSAPP_TEXT);
  const [websiteUrl, setWebsiteUrl] = useState(DEFAULT_WEBSITE_URL);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const captureRef = useRef<HTMLDivElement>(null);

  const cleanWaPhone = sanitizeWaNumber(waNumber);
  const whatsappUrl = `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(waMessage || DEFAULT_WHATSAPP_TEXT)}`;
  const cleanWebsiteUrl = websiteUrl.trim() || DEFAULT_WEBSITE_URL;

  const isLight = theme === "light";
  const isPrint = posterFormat === "print";
  const canvasWidth = isPrint ? 1240 : 1080;
  const canvasHeight = isPrint ? 1754 : 1920;
  const previewScale = isPrint ? 0.34 : 0.32;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success("Link copied!");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleDownload = async () => {
    if (!captureRef.current) return;
    setIsGenerating(true);
    try {
      const dataUrl = await htmlToImage.toPng(captureRef.current, {
        quality: 1,
        pixelRatio: 1,
        cacheBust: true,
      });
      const link = document.createElement("a");
      link.download = `trimurti-${qrMode}-qr-${posterFormat}-${theme}.png`;
      link.href = dataUrl;
      link.click();
      toast.success("Sporty QR poster downloaded!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate QR poster");
    } finally {
      setIsGenerating(false);
    }
  };

  const qrSize = qrMode === "dual" ? (isPrint ? 330 : 310) : isPrint ? 460 : 440;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 items-center bg-card p-2 rounded-2xl border border-border">
          <Button
            variant={qrMode === "dual" ? "default" : "ghost"}
            onClick={() => setQrMode("dual")}
            className="rounded-xl gap-2"
          >
            <Layers className="w-4 h-4" /> Both QRs (Turf Gate)
          </Button>
          <Button
            variant={qrMode === "whatsapp" ? "default" : "ghost"}
            onClick={() => setQrMode("whatsapp")}
            className="rounded-xl gap-2"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp QR
          </Button>
          <Button
            variant={qrMode === "website" ? "default" : "ghost"}
            onClick={() => setQrMode("website")}
            className="rounded-xl gap-2"
          >
            <Globe className="w-4 h-4" /> Website QR
          </Button>
        </div>

        <Button
          onClick={handleDownload}
          disabled={isGenerating}
          className="bg-gradient-turf text-primary-foreground font-bold h-12 px-6 shadow-turf hover:opacity-90 transition-all rounded-full w-full sm:w-auto"
        >
          {isGenerating ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Download className="w-5 h-5 mr-2" />}
          Download {isPrint ? "Print Poster" : "Story / Status"} (PNG)
        </Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr,500px] gap-8">
        {/* Controls Panel */}
        <div className="space-y-5">
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <QrCode className="w-4 h-4 text-primary" /> Format & Theme
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Format</label>
                <div className="grid grid-cols-2 gap-2 bg-background p-1.5 rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setPosterFormat("story")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      posterFormat === "story" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> Story (9:16)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosterFormat("print")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      posterFormat === "print" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" /> Print (A4)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Theme</label>
                <div className="grid grid-cols-2 gap-2 bg-background p-1.5 rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      !isLight ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Night Turf
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      isLight ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Daylight Print
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <h3 className="font-bold text-base">Poster Copy & Links</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Main Headline</label>
                <Input value={headline} onChange={(e) => setHeadline(e.target.value)} className="bg-background border-border" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sports Tagline</label>
                <Input value={tagline} onChange={(e) => setTagline(e.target.value)} className="bg-background border-border" />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">WhatsApp Bot Number</label>
                <Input value={waNumber} onChange={(e) => setWaNumber(e.target.value)} className="bg-background border-border" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">WhatsApp Pre-filled Message</label>
                <Input value={waMessage} onChange={(e) => setWaMessage(e.target.value)} className="bg-background border-border" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Website Booking URL</label>
              <Input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} className="bg-background border-border" />
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(whatsappUrl, "wa")}
                className="rounded-xl gap-2 text-xs"
              >
                {copiedKey === "wa" ? <Check className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
                Copy WhatsApp Link
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(cleanWebsiteUrl, "web")}
                className="rounded-xl gap-2 text-xs"
              >
                {copiedKey === "web" ? <Check className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Website Link
              </Button>
            </div>
          </div>
        </div>

        {/* Live Scaled Preview */}
        <div className="bg-neutral-900 border border-border rounded-2xl p-4 overflow-hidden flex justify-center items-center h-[700px] relative">
          <p className="absolute top-4 left-4 text-xs font-bold text-muted-foreground z-20 uppercase tracking-widest bg-black/50 px-2 py-1 rounded">
            {canvasWidth}×{canvasHeight} Preview
          </p>

          <div
            className="shrink-0 origin-center"
            style={{ width: canvasWidth, height: canvasHeight, transform: `scale(${previewScale})` }}
          >
            <div
              ref={captureRef}
              style={{ width: canvasWidth, height: canvasHeight }}
              className={`flex flex-col justify-between relative overflow-hidden ${isLight ? "bg-stone-100" : "bg-[#040d07]"}`}
            >
              {/* Stadium Turf Backdrop */}
              <div
                className={`absolute inset-0 bg-[url('https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?q=80&w=3532&auto=format&fit=crop')] bg-cover bg-center ${
                  isLight ? "opacity-15" : "opacity-35"
                }`}
              />
              {isLight ? (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-100 via-stone-100/92 to-stone-100/60" />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#10b981]/10 via-transparent to-transparent" />
                </>
              ) : (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#040d07] via-[#071d11]/90 to-[#041109]/50" />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#10b981]/25 via-transparent to-transparent" />
                </>
              )}

              {/* Content */}
              <div className="relative z-10 flex flex-col items-center justify-between h-full px-14 py-16 text-center">
                {/* Top Club Header */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-36 h-36 rounded-full overflow-hidden mb-5 shadow-2xl flex items-center justify-center ${
                      isLight ? "bg-white border-[4px] border-[#059669]" : "bg-white/10 border-[4px] border-[#10b981]/60"
                    }`}
                  >
                    <img src={logoImage} alt="Logo" className="w-[110%] h-[110%] object-cover object-center" />
                  </div>
                  <p className={`font-black text-3xl uppercase tracking-[0.22em] mb-3 ${isLight ? "text-[#059669]" : "text-[#10b981]"}`}>
                    SHRI TRIMURTI FITNESS CLUB
                  </p>
                  <div
                    className={`px-7 py-2.5 rounded-full text-2xl font-extrabold uppercase tracking-widest mb-6 border ${
                      isLight
                        ? "bg-white border-[#059669]/30 text-neutral-800"
                        : "bg-white/10 border-[#10b981]/40 text-white"
                    }`}
                  >
                    {tagline}
                  </div>
                  <h1
                    className={`font-black uppercase italic leading-[0.95] tracking-tight ${
                      isPrint ? "text-[76px]" : "text-[82px]"
                    } ${isLight ? "text-neutral-900" : "text-white"}`}
                  >
                    {headline}
                  </h1>
                  <div
                    className={`w-32 h-2 mx-auto mt-6 rounded-full ${
                      isLight ? "bg-[#059669]" : "bg-[#10b981] shadow-[0_0_30px_rgba(16,185,129,0.9)]"
                    }`}
                  />
                </div>

                {/* Center QR Cards */}
                <div className={`w-full flex ${qrMode === "dual" ? "flex-row justify-center gap-10" : "justify-center"} items-stretch my-6`}>
                  {(qrMode === "dual" || qrMode === "whatsapp") && (
                    <div
                      className={`rounded-[3rem] p-9 flex flex-col items-center justify-between border-[4px] shadow-2xl ${
                        qrMode === "dual" ? "w-[460px]" : "w-[640px]"
                      } ${
                        isLight
                          ? "bg-white border-[#25D366] text-neutral-900"
                          : "bg-black/75 border-[#25D366] text-white backdrop-blur-md shadow-[0_0_50px_rgba(37,211,102,0.2)]"
                      }`}
                    >
                      <div className="bg-[#25D366] text-black px-7 py-3 rounded-full text-2xl font-black uppercase tracking-wider mb-6">
                        💬 Book on WhatsApp
                      </div>
                      <div className="bg-white p-6 rounded-[2rem] border-[4px] border-[#25D366]/30 shadow-inner">
                        <QRCodeSVG
                          value={whatsappUrl}
                          size={qrSize}
                          level="H"
                          imageSettings={{
                            src: logoImage,
                            height: Math.round(qrSize * 0.2),
                            width: Math.round(qrSize * 0.2),
                            excavate: true,
                          }}
                        />
                      </div>
                      <div className="mt-6">
                        <p className={`text-2xl font-bold ${isLight ? "text-neutral-600" : "text-white/80"}`}>
                          Scan &amp; Tap Send
                        </p>
                        <p className="text-3xl font-black tracking-wide text-[#25D366] mt-1">
                          +{cleanWaPhone}
                        </p>
                      </div>
                    </div>
                  )}

                  {(qrMode === "dual" || qrMode === "website") && (
                    <div
                      className={`rounded-[3rem] p-9 flex flex-col items-center justify-between border-[4px] shadow-2xl ${
                        qrMode === "dual" ? "w-[460px]" : "w-[640px]"
                      } ${
                        isLight
                          ? "bg-white border-[#059669] text-neutral-900"
                          : "bg-black/75 border-[#10b981] text-white backdrop-blur-md shadow-[0_0_50px_rgba(16,185,129,0.2)]"
                      }`}
                    >
                      <div className="bg-[#10b981] text-black px-7 py-3 rounded-full text-2xl font-black uppercase tracking-wider mb-6">
                        🌐 Book on Website
                      </div>
                      <div className="bg-white p-6 rounded-[2rem] border-[4px] border-[#10b981]/30 shadow-inner">
                        <QRCodeSVG
                          value={cleanWebsiteUrl}
                          size={qrSize}
                          level="H"
                          imageSettings={{
                            src: logoImage,
                            height: Math.round(qrSize * 0.2),
                            width: Math.round(qrSize * 0.2),
                            excavate: true,
                          }}
                        />
                      </div>
                      <div className="mt-6">
                        <p className={`text-2xl font-bold ${isLight ? "text-neutral-600" : "text-white/80"}`}>
                          Live Slots &amp; Instant Pass
                        </p>
                        <p className={`text-2xl font-black tracking-wide mt-1 ${isLight ? "text-[#059669]" : "text-[#10b981]"}`}>
                          shritrimurtifitnessclub.in
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom 3-Step Strip & Footer */}
                <div className="w-full space-y-6">
                  <div
                    className={`grid grid-cols-3 gap-4 rounded-[2rem] p-6 border ${
                      isLight
                        ? "bg-white/95 border-neutral-200 text-neutral-800 shadow-lg"
                        : "bg-black/60 border-white/15 text-white backdrop-blur-md"
                    }`}
                  >
                    <div>
                      <p className="text-2xl font-black text-[#10b981]">01. SCAN QR</p>
                      <p className={`text-xl font-medium mt-1 ${isLight ? "text-neutral-600" : "text-white/75"}`}>Open Camera or GPay</p>
                    </div>
                    <div>
                      <p className="text-2xl font-black text-[#10b981]">02. PICK SLOT</p>
                      <p className={`text-xl font-medium mt-1 ${isLight ? "text-neutral-600" : "text-white/75"}`}>Choose Sport &amp; Time</p>
                    </div>
                    <div>
                      <p className="text-2xl font-black text-[#10b981]">03. PLAY!</p>
                      <p className={`text-xl font-medium mt-1 ${isLight ? "text-neutral-600" : "text-white/75"}`}>Instant QR Gate Pass</p>
                    </div>
                  </div>

                  <p className={`text-3xl font-black tracking-widest uppercase ${isLight ? "text-[#059669]" : "text-[#10b981]"}`}>
                    ⚽ shritrimurtifitnessclub.in
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
