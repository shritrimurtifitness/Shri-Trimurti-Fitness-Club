import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { addDays, format, isAfter, parse, startOfDay } from "date-fns";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Home,
  Infinity as InfinityIcon,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { trackBookingConfirmedOnce, trackEvent } from "@/lib/analytics";
import { cn, formatTime12Hour } from "@/lib/utils";
import { useSocket } from "@/hooks/useSocket";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import SportSelector from "@/components/booking/SportSelector";
import HorizontalDateSelector from "@/components/booking/HorizontalDateSelector";
import SlotGrid from "@/components/booking/SlotGrid";
import BookingSummaryPanel from "@/components/booking/BookingSummaryPanel";

const PlayerDetailsStep = lazy(() => import("@/components/booking/PlayerDetailsStep"));
const PaymentStep = lazy(() => import("@/components/booking/PaymentStep"));
const BookingConfirmationStep = lazy(() => import("@/components/booking/BookingConfirmationStep"));
import {
  BookingBlock,
  BookingStage,
  calculateBookingPricing,
  ConfirmedBooking,
  FacilityItem,
  formatBlockDate,
  getPeriodForTime,
  groupStandardSlots,
  LoyaltyStatus,
  PublicOffer,
  SlotGroup,
  UpiSettings,
} from "@/components/booking/types";

const STAGE_STEPS: { id: BookingStage; number: number; label: string }[] = [
  { id: "schedule", number: 1, label: "Sport & Slot" },
  { id: "details", number: 2, label: "Details & OTP" },
  { id: "payment", number: 3, label: "UPI Payment" },
  { id: "confirmation", number: 4, label: "Gate Pass" },
];

function readSavedPlayerField(key: string): string {
  try {
    const saved = localStorage.getItem(key);
    const lastActive = localStorage.getItem("trimurti_player_last_active");
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    if (saved && lastActive && Date.now() - parseInt(lastActive, 10) < thirtyDaysMs) {
      return saved;
    }
    return "";
  } catch {
    return "";
  }
}

export default function BookingPage() {
  const [searchParams] = useSearchParams();
  const preselectedFacility = searchParams.get("facility") || "";
  const preselectedDateParam = searchParams.get("date") || "";

  const [stage, setStage] = useState<BookingStage>("schedule");

  // Facilities & arena settings
  const [allFacilities, setAllFacilities] = useState<FacilityItem[]>([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [facilitiesError, setFacilitiesError] = useState<string | null>(null);
  const [facility, setFacility] = useState<string>(preselectedFacility);

  const [bookingBlocks, setBookingBlocks] = useState<BookingBlock[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [multiHourDiscountPerHour, setMultiHourDiscountPerHour] = useState(100);
  const [contactPhone, setContactPhone] = useState("+91 9595153006");
  const [arenaAddress, setArenaAddress] = useState("Near Yashwant Bank, Kuditre Factory, Koparde, Kolhapur");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [upiSettings, setUpiSettings] = useState<UpiSettings>({
    upi_id: "harshvardhanp@slc",
    upi_qr_url:
      "https://res.cloudinary.com/dvie6djfw/image/upload/v1794394762/shri-trimurti-fitness-club/upi-qr/active_upi_qr.png",
  });

  // Schedule state (Date, Start offset, Duration, Slots)
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [startInterval, setStartInterval] = useState<"00" | "30">("00");
  const [durationMins, setDurationMins] = useState<60 | 90 | 120 | 180>(60);
  const [groupedSlots, setGroupedSlots] = useState<SlotGroup[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlotGroup, setSelectedSlotGroup] = useState<SlotGroup | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<any | null>(null);
  const [isArenaClosed, setIsArenaClosed] = useState(false);
  const [closureReason, setClosureReason] = useState("");
  const [rangeBlockInfo, setRangeBlockInfo] = useState<{
    from_date: string;
    end_date: string | null;
    reason: string;
  } | null>(null);
  const [blockingTournament, setBlockingTournament] = useState<any | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  // Player details & OTP state
  const [name, setName] = useState(() => readSavedPlayerField("trimurti_player_name"));
  const [phone, setPhone] = useState(() => readSavedPlayerField("trimurti_player_phone"));
  const [email, setEmail] = useState(() => readSavedPlayerField("trimurti_player_email"));
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [verificationChannel, setVerificationChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [verifiedChannel, setVerifiedChannel] = useState<"whatsapp" | "email" | null>(null);
  const [waLink, setWaLink] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);

  // Coupons, Loyalty & Payment state
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<PublicOffer | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [availableOffers, setAvailableOffers] = useState<PublicOffer[]>([]);
  const [loyaltyStatus, setLoyaltyStatus] = useState<LoyaltyStatus | null>(null);
  const [redeemCoins, setRedeemCoins] = useState(false);
  const [utrNumber, setUtrNumber] = useState("");
  const [requiresFullUtr, setRequiresFullUtr] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // Confirmation state
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBooking | null>(null);

  const slotRequestSeq = useRef(0);

  const loadSettings = useCallback(() => {
    api
      .get("/settings/contact")
      .then((res) => {
        if (res.data?.multi_hour_discount_per_hour != null) {
          setMultiHourDiscountPerHour(Math.max(0, Number(res.data.multi_hour_discount_per_hour) || 0));
        }
        if (res.data?.phone) {
          setContactPhone(res.data.phone);
        }
        if (res.data?.address) {
          setArenaAddress(res.data.address);
        }
        if (res.data?.google_maps_url) {
          setGoogleMapsUrl(res.data.google_maps_url);
        }
        if (res.data?.upi_id || res.data?.upi_qr_url) {
          setUpiSettings({
            upi_id: res.data.upi_id || "harshvardhanp@slc",
            upi_qr_url:
              res.data.upi_qr_url ||
              "https://res.cloudinary.com/dvie6djfw/image/upload/v1794394762/shri-trimurti-fitness-club/upi-qr/active_upi_qr.png",
          });
        }
      })
      .catch(() => {});
  }, []);

  const loadFacilities = useCallback(() => {
    setFacilitiesLoading(true);
    setFacilitiesError(null);
    api
      .get("/facilities")
      .then((res) => {
        const active = (Array.isArray(res.data) ? res.data : []).filter(
          (f: FacilityItem) => f.is_active !== false
        );
        setAllFacilities(active);
        if (active.length > 0) {
          setFacility((current) => {
            if (current && active.some((f: FacilityItem) => f.facility_type === current)) {
              return current;
            }
            if (
              preselectedFacility &&
              active.some((f: FacilityItem) => f.facility_type === preselectedFacility)
            ) {
              return preselectedFacility;
            }
            return active[0].facility_type;
          });
        }
      })
      .catch((err) => {
        setFacilitiesError(err.response?.data?.error || "Check your internet connection and retry.");
      })
      .finally(() => {
        setFacilitiesLoading(false);
      });
  }, [preselectedFacility]);

  const loadBookingBlocks = useCallback(() => {
    api
      .get("/slots/booking-blocks")
      .then((res) =>
        setBookingBlocks(
          Array.isArray(res.data)
            ? res.data.filter((b) => b && typeof b.from_date === "string" && b.from_date.length > 0)
            : []
        )
      )
      .catch(() => {});
  }, []);

  const loadTournaments = useCallback(() => {
    api
      .get("/tournaments")
      .then((res) => setTournaments(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSettings();
    loadFacilities();
    loadBookingBlocks();
    loadTournaments();
  }, [loadSettings, loadFacilities, loadBookingBlocks, loadTournaments]);

  useSocket("settings_updated", loadSettings);
  useSocket("facility_updated", loadFacilities);
  useSocket("slot_updated", loadBookingBlocks);

  const getBlockForDate = useCallback(
    (date: Date) => {
      const dateStr = format(date, "yyyy-MM-dd");
      return (
        bookingBlocks.find(
          (b) => b.from_date <= dateStr && (!b.end_date || b.end_date >= dateStr)
        ) || null
      );
    },
    [bookingBlocks]
  );

  const { allDatesBlocked, primaryActiveBlock, firstOpenDate } = useMemo(() => {
    const today = startOfDay(new Date());
    let firstOpen: Date | null = null;
    let blockedCount = 0;

    for (let i = 0; i < 31; i++) {
      const candidate = addDays(today, i);
      const blk = getBlockForDate(candidate);
      if (blk) blockedCount++;
      else if (!firstOpen) firstOpen = candidate;
    }

    const todayBlock = getBlockForDate(today);
    return {
      allDatesBlocked: bookingBlocks.length > 0 && blockedCount === 31,
      primaryActiveBlock: todayBlock || bookingBlocks[0] || null,
      firstOpenDate: firstOpen || today,
    };
  }, [bookingBlocks, getBlockForDate]);

  // Initialize or adjust selectedDate to URL ?date= or firstOpenDate
  useEffect(() => {
    const today = startOfDay(new Date());
    const maxDate = addDays(today, 30);

    if (!selectedDate) {
      if (preselectedDateParam) {
        const parsed = parse(preselectedDateParam, "yyyy-MM-dd", new Date());
        if (
          !isNaN(parsed.getTime()) &&
          parsed >= today &&
          parsed <= maxDate &&
          !getBlockForDate(parsed)
        ) {
          setSelectedDate(parsed);
          return;
        }
      }
      setSelectedDate(firstOpenDate);
      return;
    }

    // If current selectedDate became blocked via live update, move to firstOpenDate
    if (getBlockForDate(selectedDate) && !allDatesBlocked) {
      setSelectedDate(firstOpenDate);
    }
  }, [selectedDate, preselectedDateParam, firstOpenDate, allDatesBlocked, getBlockForDate]);

  const facilityData = useMemo(
    () => allFacilities.find((f) => f.facility_type === facility) || null,
    [allFacilities, facility]
  );
  const facilityName =
    facilityData?.name || (facility ? facility.charAt(0).toUpperCase() + facility.slice(1) : "Sports Turf");
  const isTableSport = facilityData?.pricing_model === "hourly";

  // Fetch slots whenever (facility, selectedDate, startInterval, durationMins) changes
  const fetchSlots = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!facility || !selectedDate || allDatesBlocked) return;

      const reqId = ++slotRequestSeq.current;
      if (!silent) setSlotsLoading(true);
      setSlotsError(null);

      try {
        const formattedDate = format(selectedDate, "yyyy-MM-dd");

        const activeTournament = tournaments.find((t) => {
          if (!t.is_active) return false;
          const tStart = format(new Date(t.start_date), "yyyy-MM-dd");
          const tEnd = format(new Date(t.end_date), "yyyy-MM-dd");
          const isDirectMatch = t.sport_type?.toLowerCase() === facility.toLowerCase();
          const isSharedMatch =
            facilityData?.physical_resource_id != null &&
            allFacilities.some(
              (f) =>
                f.physical_resource_id === facilityData.physical_resource_id &&
                f.facility_type.toLowerCase() === t.sport_type?.toLowerCase()
            );
          return (isDirectMatch || isSharedMatch) && formattedDate >= tStart && formattedDate <= tEnd;
        });

        if (reqId !== slotRequestSeq.current) return;

        if (activeTournament && activeTournament.is_full_day) {
          setBlockingTournament(activeTournament);
          setIsArenaClosed(false);
          setRangeBlockInfo(null);
          setGroupedSlots([]);
          setSelectedSlotGroup(null);
          setSelectedSlot(null);
          return;
        }

        setBlockingTournament(activeTournament || null);

        const useFlexibleApi = !isTableSport && (startInterval === "30" || durationMins !== 60);

        if (useFlexibleApi) {
          const flexRes = await api.get(
            `/slots/flexible-options?date=${formattedDate}&facility_type=${facility}&duration=${durationMins}&interval=30`
          );
          if (reqId !== slotRequestSeq.current) return;

          if (flexRes.data?.is_closed) {
            setIsArenaClosed(true);
            setClosureReason(flexRes.data.reason || "Arena is closed for administrative reasons.");
            setRangeBlockInfo(
              flexRes.data.is_range_blocked
                ? {
                    from_date: flexRes.data.from_date,
                    end_date: flexRes.data.end_date,
                    reason: flexRes.data.reason || "Bookings are temporarily paused.",
                  }
                : null
            );
            setGroupedSlots([]);
            setSelectedSlotGroup(null);
            setSelectedSlot(null);
            return;
          }

          setIsArenaClosed(false);
          setRangeBlockInfo(null);

          const options = Array.isArray(flexRes.data?.options) ? flexRes.data.options : [];
          const filteredOpts = options.filter((o: any) =>
            startInterval === "30" ? o.is_half_hour : !o.is_half_hour
          );

          const flexGroups: SlotGroup[] = filteredOpts.map((opt: any) => {
            const time = `${formatTime12Hour(opt.start_time)} – ${formatTime12Hour(opt.end_time)}`;
            const virtualSlot = {
              id: `custom_${opt.start_time}_${opt.end_time}`,
              start_time: opt.start_time,
              end_time: opt.end_time,
              price: opt.price,
              customRange: {
                turf_id: flexRes.data.turf_id,
                date: formattedDate,
                start_time: opt.start_time,
                end_time: opt.end_time,
              },
            };
            return {
              time,
              startTime: opt.start_time,
              endTime: opt.end_time,
              price: Number(opt.price),
              regularPrice: Number(opt.regular_price || opt.price),
              multiHourDiscount: Number(opt.multi_hour_discount || 0),
              slots: [virtualSlot],
              availableSlots: [virtualSlot],
              status: "available",
              isAvailable: true,
              isTournamentBlocked: false,
              period: getPeriodForTime(opt.start_time),
            };
          });

          setGroupedSlots(flexGroups);

          setSelectedSlotGroup((prevGroup) => {
            if (!prevGroup) return null;
            const stillOpen = flexGroups.find((g) => g.time === prevGroup.time && g.isAvailable);
            if (!stillOpen) {
              setSelectedSlot(null);
              if (silent) {
                setSlotNotice("Your previously highlighted slot is no longer open. Please choose another time.");
              }
              return null;
            }
            setSelectedSlot(stillOpen.availableSlots[0]);
            return stillOpen;
          });
          return;
        }

        const response = await api.get(`/slots?date=${formattedDate}&facility_type=${facility}`);
        if (reqId !== slotRequestSeq.current) return;

        if (response.data?.is_closed) {
          setIsArenaClosed(true);
          setClosureReason(response.data.reason || "Arena is closed for administrative reasons.");
          setRangeBlockInfo(
            response.data.is_range_blocked
              ? {
                  from_date: response.data.from_date,
                  end_date: response.data.end_date,
                  reason: response.data.reason || "Bookings are temporarily paused.",
                }
              : null
          );
          setGroupedSlots([]);
          setSelectedSlotGroup(null);
          setSelectedSlot(null);
          return;
        }

        setIsArenaClosed(false);
        setRangeBlockInfo(null);

        if (!Array.isArray(response.data)) {
          throw new Error("Invalid slot payload from server");
        }

        const mappedGroups = groupStandardSlots(response.data, formattedDate, activeTournament);
        setGroupedSlots(mappedGroups);

        setSelectedSlotGroup((prevGroup) => {
          if (!prevGroup) return null;
          const stillOpen = mappedGroups.find((g) => g.time === prevGroup.time && g.isAvailable);
          if (!stillOpen) {
            setSelectedSlot(null);
            if (silent) {
              setSlotNotice("The slot you selected was just booked or updated. Please select another open window.");
            }
            return null;
          }
          setSelectedSlot(stillOpen.availableSlots[0]);
          return stillOpen;
        });
      } catch (err: any) {
        if (reqId !== slotRequestSeq.current) return;
        setSlotsError(
          err.response?.data?.error || "Could not load live slots. Check your connection and retry."
        );
      } finally {
        if (reqId === slotRequestSeq.current && !silent) {
          setSlotsLoading(false);
        }
      }
    },
    [
      facility,
      selectedDate,
      allDatesBlocked,
      tournaments,
      facilityData?.physical_resource_id,
      allFacilities,
      isTableSport,
      startInterval,
      durationMins,
    ]
  );

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  useSocket("booking_updated", () => {
    if (stage === "schedule") {
      fetchSlots({ silent: true });
    }
  });

  useSocket("slot_updated", () => {
    if (stage === "schedule") {
      fetchSlots({ silent: true });
    }
  });

  useSocket("otp_verified", (data?: any) => {
    if (!data) return;
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();
    const phoneMatched =
      data.channel === "whatsapp" &&
      cleanPhone &&
      (data.phone === cleanPhone ||
        data.phone === "91" + cleanPhone ||
        data.phone10 === cleanPhone ||
        data.phoneNo91 === cleanPhone);
    const emailMatched =
      data.channel === "email" && cleanEmail && data.email === cleanEmail;

    if (phoneMatched || emailMatched) {
      setIsOtpVerified(true);
      setVerifiedChannel(data.channel || "whatsapp");
      try {
        localStorage.setItem("trimurti_player_name", name.trim());
        localStorage.setItem("trimurti_player_phone", cleanPhone);
        if (cleanEmail) localStorage.setItem("trimurti_player_email", cleanEmail);
        localStorage.setItem("trimurti_player_last_active", Date.now().toString());
      } catch {}
      toast.success(
        data.channel === "whatsapp"
          ? "WhatsApp mobile verified."
          : "Email address verified."
      );
    }
  });

  // Scroll cleanly to top on major stage transition
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [stage]);

  // Clear applied coupon if slot selection changes so discount math stays accurate
  const clearSelectionDiscounts = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponCode("");
    setRedeemCoins(false);
    setConflictError(null);
  };

  const lastTrackedSportRef = useRef<string>("");

  useEffect(() => {
    if (!facility || stage !== "schedule" || lastTrackedSportRef.current === facility) {
      return;
    }
    const matched = allFacilities.find((f) => f.facility_type === facility);
    if (!matched && allFacilities.length === 0) return;
    lastTrackedSportRef.current = facility;
    trackEvent("view_sport", {
      sport_type: facility,
      facility_name: matched?.name || facility,
      placement: "booking_page",
    });
  }, [facility, stage, allFacilities]);

  const handleSelectFacility = (facilityType: string) => {
    if (facilityType === facility) return;
    setFacility(facilityType);
    setSelectedSlotGroup(null);
    setSelectedSlot(null);
    setSlotNotice(null);
    clearSelectionDiscounts();
  };

  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
    setSelectedSlotGroup(null);
    setSelectedSlot(null);
    setSlotNotice(null);
    clearSelectionDiscounts();
    trackEvent("select_booking_date", {
      booking_date: format(date, "yyyy-MM-dd"),
      sport_type: facility || undefined,
    });
  };

  const handleChangeStartInterval = (val: "00" | "30") => {
    setStartInterval(val);
    setSelectedSlotGroup(null);
    setSelectedSlot(null);
    setSlotNotice(null);
    clearSelectionDiscounts();
  };

  const handleChangeDuration = (val: 60 | 90 | 120 | 180) => {
    setDurationMins(val);
    setSelectedSlotGroup(null);
    setSelectedSlot(null);
    setSlotNotice(null);
    clearSelectionDiscounts();
  };

  const handleSelectSlotGroup = (group: SlotGroup) => {
    setSlotNotice(null);
    setSelectedSlotGroup(group);
    setSelectedSlot(group.availableSlots[0]);
    clearSelectionDiscounts();
    trackEvent("select_time_slot", {
      sport_type: facility,
      booking_date: selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined,
      slot_start_time: group.startTime,
      duration_mins: durationMins,
      value: group.price,
      currency: "INR",
    });
  };

  const handlePickNextOpenDate = () => {
    const base = selectedDate || startOfDay(new Date());
    for (let i = 1; i <= 30; i++) {
      const candidate = addDays(base, i);
      if (candidate > addDays(startOfDay(new Date()), 30)) break;
      if (!getBlockForDate(candidate)) {
        handleSelectDate(candidate);
        return;
      }
    }
    handleSelectDate(firstOpenDate);
  };

  const handleSendOtp = async (channelOverride?: "whatsapp" | "email") => {
    const channelToUse = channelOverride || verificationChannel;
    if (!name.trim()) {
      toast.error("Please enter your full name first.");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim();

    if (channelToUse === "whatsapp") {
      if (cleanPhone.length !== 10) {
        toast.error("Please enter a valid 10-digit mobile number.");
        return;
      }
    } else if (!cleanEmail || !cleanEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setOtpSending(true);
    try {
      const res = await api.post("/bookings/send-otp", {
        name: name.trim(),
        channel: channelToUse,
        phone: cleanPhone,
        email: cleanEmail,
      });
      setOtpSent(true);
      setVerificationChannel(channelToUse);
      if (res.data.verificationLink) {
        setWaLink(res.data.verificationLink);
      }
      toast.success(res.data.message || "Verification code sent.");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to send verification code.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.trim().length < 4) {
      toast.error("Please enter the 4-digit OTP.");
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await api.post("/bookings/verify-otp", {
        channel: verificationChannel,
        phone: phone.replace(/\D/g, ""),
        email: email.trim(),
        otp: otp.trim(),
      });
      setIsOtpVerified(true);
      setVerifiedChannel(res.data.channel || verificationChannel);
      try {
        localStorage.setItem("trimurti_player_name", name.trim());
        localStorage.setItem("trimurti_player_phone", phone.replace(/\D/g, ""));
        if (email.trim()) localStorage.setItem("trimurti_player_email", email.trim());
        localStorage.setItem("trimurti_player_last_active", Date.now().toString());
      } catch {}
      toast.success(res.data.message || "Verified successfully.");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Invalid or expired OTP.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const loadOffersAndLoyalty = useCallback(async (rawPhone: string) => {
    const clean = rawPhone.replace(/\D/g, "").slice(-10);
    if (!clean) {
      setAvailableOffers([]);
      setLoyaltyStatus(null);
      return;
    }
    try {
      const [offersRes, loyaltyRes] = await Promise.all([
        api.get(`/coupons/public-offers?phone=${clean}`).catch(() => null),
        clean.length === 10 ? api.get(`/loyalty/status/${clean}`).catch(() => null) : null,
      ]);
      setAvailableOffers(Array.isArray(offersRes?.data?.offers) ? offersRes.data.offers : []);
      setLoyaltyStatus(loyaltyRes?.data || null);
    } catch {
      setAvailableOffers([]);
    }
  }, []);

  const handleContinueFromSchedule = () => {
    if (!selectedSlotGroup || !selectedSlot) {
      toast.error("Please select an available time slot first.");
      return;
    }
    trackEvent("begin_checkout", {
      sport_type: facility,
      booking_date: selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined,
      slot_start_time: selectedSlotGroup.startTime,
      duration_mins: durationMins,
      value: selectedSlotGroup.price,
      currency: "INR",
    });
    setStage("details");
  };

  const handleContinueFromDetails = () => {
    if (!name.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim();
    if (!cleanPhone && !cleanEmail) {
      toast.error("Please enter a mobile number or email address.");
      return;
    }
    if (cleanPhone && cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (cleanEmail && !cleanEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!isOtpVerified) {
      toast.error(
        verificationChannel === "whatsapp"
          ? "Please verify your mobile number via WhatsApp OTP first."
          : "Please verify your email address via OTP first."
      );
      return;
    }

    if (cleanPhone) {
      loadOffersAndLoyalty(cleanPhone);
    }
    setConflictError(null);
    setStage("payment");
  };

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride || couponCode).trim().toUpperCase();
    if (!code) {
      toast.error("Enter a promo code to apply.");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) {
      toast.error("A 10-digit mobile number is required to redeem coupons.");
      return;
    }
    const basePrice = selectedSlotGroup?.price || 0;
    if (basePrice <= 0) return;

    setIsApplyingCoupon(true);
    try {
      const slotCount = Math.max(1, Math.floor(durationMins / 60));
      const res = await api.post("/coupons/validate", {
        code,
        phone: cleanPhone,
        amount: basePrice,
        slot_count: slotCount,
      });
      if (res.data?.valid) {
        setAppliedCoupon(res.data.coupon);
        setCouponDiscount(Number(res.data.discount_amount) || 0);
        setCouponCode(res.data.coupon.code);
        toast.success(`Offer ${res.data.coupon.code} applied (-₹${res.data.discount_amount}).`);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Invalid or ineligible coupon code.");
      setAppliedCoupon(null);
      setCouponDiscount(0);
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponCode("");
    toast.info("Coupon removed.");
  };

  const { maxRedeemableCoins, coinsDiscount, finalPayable } = calculateBookingPricing({
    basePrice: selectedSlotGroup?.price || 0,
    couponDiscount,
    loyaltyStatus,
    redeemCoins,
  });

  const isSelectedSlotExpired = useMemo(() => {
    if (!selectedDate || !selectedSlotGroup?.startTime) return false;
    try {
      const dateStr = format(selectedDate, "yyyy-MM-dd");
      const slotDt = parse(
        `${dateStr} ${selectedSlotGroup.startTime.slice(0, 5)}`,
        "yyyy-MM-dd HH:mm",
        new Date()
      );
      return !isAfter(slotDt, new Date());
    } catch {
      return false;
    }
  }, [selectedDate, selectedSlotGroup?.startTime]);

  const handleConfirmUpiBooking = async () => {
    if (!selectedSlot || isSubmitting) return;
    if (isSelectedSlotExpired) {
      setConflictError("This slot start time has already passed. Please select a new upcoming slot.");
      toast.error("Selected time slot has passed.");
      return;
    }
    const minLen = requiresFullUtr ? 10 : 4;
    if (!utrNumber || utrNumber.trim().length < minLen) {
      toast.error(
        requiresFullUtr
          ? "Please enter the full 12-digit UPI Ref ID."
          : "Please enter at least the last 4 digits of your UPI Ref ID."
      );
      return;
    }

    setIsSubmitting(true);
    setConflictError(null);

    const formattedBookingDate = selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined;
    trackEvent("payment_reference_submitted", {
      sport_type: facility,
      booking_date: formattedBookingDate,
      duration_mins: durationMins,
      value: finalPayable,
      currency: "INR",
      has_coupon: Boolean(appliedCoupon),
      coins_used: Boolean(redeemCoins && coinsDiscount > 0),
    });

    try {
      const bookingPayload = selectedSlot.customRange
        ? {
            name: name.trim(),
            phone,
            email,
            turf_id: selectedSlot.customRange.turf_id,
            date: selectedSlot.customRange.date,
            start_time: selectedSlot.customRange.start_time,
            end_time: selectedSlot.customRange.end_time,
            utr_number: utrNumber.trim(),
            coupon_code: appliedCoupon ? appliedCoupon.code : undefined,
            coins_redeemed: redeemCoins && maxRedeemableCoins > 0 ? maxRedeemableCoins : 0,
          }
        : {
            name: name.trim(),
            phone,
            email,
            slot_id: selectedSlot.id,
            utr_number: utrNumber.trim(),
            coupon_code: appliedCoupon ? appliedCoupon.code : undefined,
            coins_redeemed: redeemCoins && maxRedeemableCoins > 0 ? maxRedeemableCoins : 0,
          };

      const res = await api.post("/bookings/submit-upi", bookingPayload);

      if (res.data?.success) {
        try {
          localStorage.setItem("trimurti_player_name", name.trim());
          localStorage.setItem("trimurti_player_phone", phone.replace(/\D/g, ""));
          if (email.trim()) localStorage.setItem("trimurti_player_email", email.trim());
          localStorage.setItem("trimurti_player_last_active", Date.now().toString());
        } catch {}

        const booked = res.data.bookings ? res.data.bookings[0] : res.data.booking;
        const isApproved = Boolean(res.data.autoApproved || booked?.status === "confirmed");
        setConfirmedBooking({
          ...booked,
          status: isApproved ? "confirmed" : "pending_verification",
        });

        trackEvent("booking_request_submitted", {
          sport_type: facility,
          booking_date: formattedBookingDate,
          duration_mins: durationMins,
          value: finalPayable,
          currency: "INR",
          booking_status: isApproved ? "confirmed" : "pending_verification",
        });

        if (isApproved) {
          trackBookingConfirmedOnce({
            bookingId: booked?.id,
            status: "confirmed",
            sportType: facility,
            bookingDate: formattedBookingDate,
            durationMins,
            value: finalPayable,
          });
          toast.success("Payment verified via Bank SMS. Your slot is confirmed.");
        } else {
          toast.info("Booking submitted. Verification is underway.");
        }
        setStage("confirmation");
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.error || "Booking submission failed. Please try again.";
      if (err.response?.data?.requiresFullUtr) {
        setRequiresFullUtr(true);
      }

      const lower = errMsg.toLowerCase();
      if (
        lower.includes("already booked") ||
        lower.includes("overlap") ||
        lower.includes("already passed") ||
        lower.includes("not available") ||
        lower.includes("closed") ||
        lower.includes("blocked") ||
        lower.includes("reserved for")
      ) {
        setConflictError(errMsg);
      }

      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Real-time confirmation unlock via Socket.IO + 4s fallback poll
  const fetchBookingStatus = useCallback(
    async (bookingId: string) => {
      try {
        const res = await api.get(`/bookings/status/${bookingId}`);
        if (res.data?.success && res.data?.booking) {
          const updated = res.data.booking;
          if (updated.status === "confirmed" && confirmedBooking?.status !== "confirmed") {
            setConfirmedBooking((prev) => (prev ? { ...prev, ...updated, status: "confirmed" } : updated));
            trackBookingConfirmedOnce({
              bookingId: updated.id || bookingId,
              status: updated.status,
              sportType: facility,
              bookingDate: selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined,
              durationMins,
              value: finalPayable,
            });
            toast.success("Payment verified! Your QR Gate Entry Pass is unlocked.");
          } else if (
            updated.status === "rejected" ||
            updated.status === "cancelled" ||
            updated.status === "expired"
          ) {
            setConfirmedBooking((prev) => (prev ? { ...prev, ...updated } : updated));
            toast.error("This booking verification failed or was cancelled.");
          }
        }
      } catch {
        // silent fallback
      }
    },
    [confirmedBooking?.status, durationMins, facility, finalPayable, selectedDate]
  );

  const isTerminalBookingState =
    confirmedBooking?.status === "confirmed" ||
    confirmedBooking?.status === "rejected" ||
    confirmedBooking?.status === "cancelled" ||
    confirmedBooking?.status === "expired";

  useSocket("booking_updated", () => {
    if (confirmedBooking?.id && !isTerminalBookingState) {
      fetchBookingStatus(confirmedBooking.id);
    }
  });

  useEffect(() => {
    if (!confirmedBooking?.id || isTerminalBookingState) return;
    const interval = setInterval(() => {
      fetchBookingStatus(confirmedBooking.id);
    }, 4000);
    return () => clearInterval(interval);
  }, [confirmedBooking?.id, isTerminalBookingState, fetchBookingStatus]);

  const handleReset = () => {
    setStage("schedule");
    setSelectedSlotGroup(null);
    setSelectedSlot(null);
    setUtrNumber("");
    setRequiresFullUtr(false);
    setConfirmedBooking(null);
    setConflictError(null);
    clearSelectionDiscounts();
    fetchSlots();
  };

  const activeStageIdx = STAGE_STEPS.findIndex((s) => s.id === stage);

  const isTransactionalStage = stage === "payment" || stage === "confirmation";

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-hidden">
      <SeoHead
        {...STATIC_ROUTE_SEO.book}
        robots={isTransactionalStage ? "noindex, nofollow" : STATIC_ROUTE_SEO.book.robots}
      />
      <Navbar />

      <main
        className={cn(
          "flex-1 pt-24 lg:pt-28",
          !allDatesBlocked && stage !== "confirmation" ? "pb-28 lg:pb-16" : "pb-16"
        )}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {allDatesBlocked && primaryActiveBlock ? (
            <div className="max-w-lg mx-auto my-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/15 text-destructive">
                {primaryActiveBlock.end_date ? (
                  <Lock className="h-7 w-7" />
                ) : (
                  <InfinityIcon className="h-7 w-7" />
                )}
              </div>
              <div className="space-y-2">
                <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground">
                  Bookings Temporarily Paused
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {primaryActiveBlock.reason || "Bookings are currently closed by management."}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground">
                <CalendarDays className="h-4 w-4 text-primary" />
                <span>
                  {primaryActiveBlock.end_date
                    ? `Blocked ${formatBlockDate(primaryActiveBlock.from_date)} – ${formatBlockDate(
                        primaryActiveBlock.end_date
                      )}`
                    : `Blocked indefinitely from ${formatBlockDate(primaryActiveBlock.from_date)}`}
                </span>
              </div>
              <div>
                <Button asChild variant="outline">
                  <Link to="/">
                    <Home className="h-4 w-4" />
                    Back to Home
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Header + Clear Progression Bar */}
              <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-border pb-6">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-1">
                    Shri Trimurti Sports Arena · Direct Booking
                  </p>
                  <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    Book Your Turf Session
                  </h1>
                </div>

                {/* Progress Stepper */}
                <nav aria-label="Booking progression" className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                  {STAGE_STEPS.map((stepObj, idx) => {
                    const isCurrent = stepObj.id === stage;
                    const isCompleted = idx < activeStageIdx;
                    const canNavigateBack =
                      stage !== "confirmation" && idx < activeStageIdx;

                    return (
                      <div key={stepObj.id} className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <button
                          type="button"
                          disabled={!canNavigateBack}
                          aria-current={isCurrent ? "step" : undefined}
                          onClick={() => canNavigateBack && setStage(stepObj.id)}
                          className={cn(
                            "w-full sm:w-auto inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 sm:py-1.5 text-xs font-medium transition-colors",
                            isCurrent
                              ? "border-primary bg-primary text-primary-foreground font-semibold"
                              : isCompleted
                                ? "border-success/40 bg-success/10 text-foreground hover:bg-success/15 cursor-pointer"
                                : "border-border bg-card text-muted-foreground cursor-default"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                              isCurrent
                                ? "bg-lime text-lime-foreground"
                                : isCompleted
                                  ? "bg-success text-white"
                                  : "bg-muted text-muted-foreground"
                            )}
                          >
                            {isCompleted ? <Check className="h-3 w-3" /> : stepObj.number}
                          </span>
                          <span className="whitespace-nowrap">{stepObj.label}</span>
                        </button>

                        {idx < STAGE_STEPS.length - 1 && (
                          <div
                            aria-hidden="true"
                            className={cn(
                              "hidden sm:block h-px w-4",
                              idx < activeStageIdx ? "bg-success" : "bg-border"
                            )}
                          />
                        )}
                      </div>
                    );
                  })}
                </nav>
              </header>

              {/* Main Stage Layout */}
              {stage === "confirmation" ? (
                <Suspense fallback={<div className="min-h-[360px] rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">Loading gate pass…</div>}>
                  <BookingConfirmationStep
                    confirmedBooking={confirmedBooking}
                    facilityName={facilityName}
                    selectedDate={selectedDate}
                    selectedSlotGroup={selectedSlotGroup}
                    finalPayable={finalPayable}
                    name={name}
                    phone={phone}
                    email={email}
                    utrNumber={utrNumber}
                    contactPhone={contactPhone}
                    arenaAddress={arenaAddress}
                    googleMapsUrl={googleMapsUrl}
                    onReset={handleReset}
                  />
                </Suspense>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left Workflow Column */}
                  <div className="lg:col-span-8 space-y-8 min-w-0">
                    {stage === "schedule" && (
                      <>
                        {slotNotice && (
                          <div
                            role="status"
                            className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 flex items-center gap-2.5 text-xs text-foreground"
                          >
                            <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
                            <span>{slotNotice}</span>
                          </div>
                        )}

                        <SportSelector
                          facilities={allFacilities}
                          selectedFacilityType={facility}
                          loading={facilitiesLoading}
                          error={facilitiesError}
                          onSelect={handleSelectFacility}
                          onRetry={loadFacilities}
                        />

                        {facility && !facilitiesError && (
                          <>
                            <HorizontalDateSelector
                              selectedDate={selectedDate}
                              bookingBlocks={bookingBlocks}
                              firstOpenDate={firstOpenDate}
                              onSelectDate={handleSelectDate}
                            />

                            <SlotGrid
                              facilityName={facilityName}
                              pricingModel={facilityData?.pricing_model}
                              selectedDate={selectedDate}
                              startInterval={startInterval}
                              durationMins={durationMins}
                              onChangeStartInterval={handleChangeStartInterval}
                              onChangeDuration={handleChangeDuration}
                              groupedSlots={groupedSlots}
                              selectedSlotGroup={selectedSlotGroup}
                              onSelectSlotGroup={handleSelectSlotGroup}
                              loading={slotsLoading}
                              error={slotsError}
                              onRetry={() => fetchSlots()}
                              isArenaClosed={isArenaClosed}
                              closureReason={closureReason}
                              rangeBlockInfo={rangeBlockInfo}
                              blockingTournament={blockingTournament}
                              onPickNextOpenDate={handlePickNextOpenDate}
                              multiHourDiscountPerHour={multiHourDiscountPerHour}
                            />
                          </>
                        )}
                      </>
                    )}

                    {stage === "details" && (
                      <Suspense fallback={<div className="min-h-[300px] rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">Loading verification form…</div>}>
                        <PlayerDetailsStep
                          name={name}
                          phone={phone}
                          email={email}
                          otp={otp}
                          otpSent={otpSent}
                          isOtpVerified={isOtpVerified}
                          verificationChannel={verificationChannel}
                          verifiedChannel={verifiedChannel}
                          waLink={waLink}
                          otpSending={otpSending}
                          otpVerifying={otpVerifying}
                          onChangeName={setName}
                          onChangePhone={(raw) => {
                            const val = raw.replace(/\D/g, "").substring(0, 10);
                            setPhone(val);
                            if (verificationChannel === "whatsapp") {
                              setOtpSent(false);
                              setIsOtpVerified(false);
                              setVerifiedChannel(null);
                            }
                          }}
                          onChangeEmail={(val) => {
                            setEmail(val);
                            if (verificationChannel === "email") {
                              setOtpSent(false);
                              setIsOtpVerified(false);
                              setVerifiedChannel(null);
                            }
                          }}
                          onChangeOtp={setOtp}
                          onChangeChannel={(ch) => {
                            setVerificationChannel(ch);
                            setOtpSent(false);
                            setOtp("");
                          }}
                          onSendOtp={handleSendOtp}
                          onVerifyOtp={handleVerifyOtp}
                          onBack={() => setStage("schedule")}
                          onContinue={handleContinueFromDetails}
                        />
                      </Suspense>
                    )}

                    {stage === "payment" && selectedSlotGroup && (
                      <Suspense fallback={<div className="min-h-[320px] rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">Loading UPI checkout…</div>}>
                        <PaymentStep
                          facilityName={facilityName}
                          selectedDate={selectedDate}
                          durationMins={durationMins}
                          selectedSlotGroup={selectedSlotGroup}
                          availableOffers={availableOffers}
                          couponCode={couponCode}
                          appliedCoupon={appliedCoupon}
                          couponDiscount={couponDiscount}
                          isApplyingCoupon={isApplyingCoupon}
                          loyaltyStatus={loyaltyStatus}
                          redeemCoins={redeemCoins}
                          maxRedeemableCoins={maxRedeemableCoins}
                          coinsDiscount={coinsDiscount}
                          finalPayable={finalPayable}
                          upiSettings={upiSettings}
                          utrNumber={utrNumber}
                          requiresFullUtr={requiresFullUtr}
                          isSubmitting={isSubmitting}
                          isSlotExpired={isSelectedSlotExpired}
                          conflictError={conflictError}
                          onChangeCouponCode={setCouponCode}
                          onApplyCoupon={handleApplyCoupon}
                          onRemoveCoupon={handleRemoveCoupon}
                          onToggleRedeemCoins={setRedeemCoins}
                          onChangeUtrNumber={setUtrNumber}
                          onBackToDetails={() => setStage("details")}
                          onPickAnotherSlot={() => {
                            setConflictError(null);
                            setSelectedSlotGroup(null);
                            setSelectedSlot(null);
                            setStage("schedule");
                            fetchSlots();
                          }}
                          onSubmitBooking={handleConfirmUpiBooking}
                        />
                      </Suspense>
                    )}
                  </div>

                  {/* Right Desktop Sticky Summary Column (+ Mobile Bottom Bar) */}
                  <div className="lg:col-span-4">
                    <BookingSummaryPanel
                      stage={stage}
                      facilityName={facilityName}
                      selectedDate={selectedDate}
                      durationMins={durationMins}
                      selectedSlotGroup={selectedSlotGroup}
                      playerName={name}
                      playerPhone={phone}
                      playerEmail={email}
                      isOtpVerified={isOtpVerified}
                      appliedCouponCode={appliedCoupon?.code}
                      couponDiscount={couponDiscount}
                      loyaltyStatus={loyaltyStatus}
                      redeemCoins={redeemCoins}
                      coinsDiscount={coinsDiscount}
                      finalPayable={finalPayable}
                      isSubmitting={isSubmitting}
                      canSubmitPayment={
                        !isSelectedSlotExpired &&
                        !conflictError &&
                        utrNumber.trim().length >= (requiresFullUtr ? 10 : 4)
                      }
                      onEditSlot={() => {
                        setConflictError(null);
                        setStage("schedule");
                        fetchSlots();
                      }}
                      onContinueFromSchedule={handleContinueFromSchedule}
                      onContinueFromDetails={handleContinueFromDetails}
                      onSubmitPayment={handleConfirmUpiBooking}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <FooterSection />
    </div>
  );
}
