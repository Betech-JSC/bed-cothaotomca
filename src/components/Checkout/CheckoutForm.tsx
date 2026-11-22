"use client";
/* eslint-disable react-hooks/exhaustive-deps -- Cac effect/useCallback trong file nay co dependency array chu dich (handler/t on dinh hoac co guard ref); them dep vao se gay re-run lap. */

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as NextIntl from "next-intl";
import { useRouter, Link } from "@/i18n/routing";
import * as NextNavigation from "next/navigation";
import { formatPrice, formatOrderPrice, isDefaultVariant, cleanVariantName, formatImageUrl } from "@/lib/format";
import {
  getCanonicalCartItemKey,
  getCartItemTitle,
  getCartItemVariant,
  isSameCartProductVariant,
} from "@/lib/cartLocalization";
import { getActiveCampaigns, type PublicCampaignItem } from "@/services/campaignService";
import { mergePromotionsWithPublicCampaigns } from "@/types/campaign";
import {
  calcOrderTotal,
  calculateShippingFee,
  calculateVoucherDiscount,
  cancelOrderApi,
  createOrder,
  getAdministrativeUnits,
  getAvailableVouchers,
  getCheckoutConfig,
  getShippingSettings,
  OrderApiError,
  validateVoucher,
  FALLBACK_ADMINISTRATIVE_UNITS,
  type AdministrativeProvince,
  type AdministrativeWard,
  type CheckoutConfig,
  type DeliveryType,
  type OrderInitiated,
  type PublicVoucherItem,
  type ShippingSettings,
  type ActivePromotion,
  type PromotionGiftItem,
  getBuyXGetYGiftOnlyItems,
  getLoyaltySettings,
  type LoyaltySettings,
} from "@/services/orderService";
import PaymentQRScreen from "./PaymentQRScreen";
import { getGeneralSettings } from "@/services/generalSettingService";
import { submitAddressCallbackRequest } from "@/services/contactService";
import {
  getCustomerAddressesApi,
  createCustomerAddressApi,
  getCachedCustomerAddresses,
  setCachedCustomerAddresses,
  type CustomerAddress,
} from "@/services/authService";
import GuestTierHintBanner from "./GuestTierHintBanner";
import {
  buildDeliveryAddress,
  cleanAdministrativeUnitName,
  cleanDuplicateAddressParts,
  formatWardLabel,
  hasHouseNumberInAddress,
  isKnownPostMerger94Ward,
  validateAddressWardMatch,
  verifyAddressViaMapApi,
  type AddressWardValidationResult,
  type WardCatalogEntry,
} from "@/data/wardMapping";
import { checkGuestTierByPhone, type GuestTierHint } from "@/services/authService";

import { useAuth, getMemberTier, calculateMemberDiscount } from "@/contexts/AuthContext";
import { formatBranchDisplayName, identifyBrandBranch } from "@/lib/branchHelper";
import { useCart } from "@/contexts/CartContext";
import { checkOperatingHours, formatVietnameseDate, generate15MinTimeSlots, getEarliestPreOrderSlot, getVietnamDate, getVietnamTimeString, isTodayOutOfScheduleSlots, toISODateString } from "@/lib/operatingHours";
import WardSelectCombobox from "./WardSelectCombobox";
import RequiredMark from "./RequiredMark";
import PreOrderNoticeModal from "./PreOrderNoticeModal";
import MobileCartFlow from "@/components/Header/MobileCartFlow";
import CouponModal, { evaluateCampaignEligibility, isShipVoucher } from "@/components/Voucher/CouponModal";
import SmartCartProgressBar from "@/components/Cart/SmartCartProgressBar";
import GiftSelectorModal from "./GiftSelectorModal";
import VoucherTicketBar from "./VoucherTicketBar";
import {
  clearAllPromotionStorage,
  pruneStoredVoucherCode,
  setStoredVoucherCodes,
  getStoredVoucherCodes,
  getStoredCampaignIds,
  setStoredCampaignIds,
} from "@/utils/promotionStorage";

export interface CheckoutOrderItem {
  productId: number;
  productCode: string;
  slug: string;
  categorySlug: string;
  title: string;
  title_vi?: string;
  title_en?: string;
  imageUrl: string;
  variant: string;
  variant_vi?: string;
  variant_en?: string;
  unitPrice: number;
  originalPrice?: number;
  variantId?: number;
  product_variant_id?: number;
  parentProductId?: number;
  parent_product_id?: number;
  product_id?: number | string;
  variant_id?: number | string;
  db_id?: number;
  product_db_id?: number;
  variant_db_id?: number;
  kiotviet_id?: number | string;
}

interface CheckoutFormProps {
  order: CheckoutOrderItem | null;
  config: CheckoutConfig;
  mockTime?: string;
}

// Popular districts in HN & HCMC for optimized address dropdown
const POPULAR_DISTRICTS = [
  // Hà Nội
  { group: "Hà Nội", value: "Quận Cầu Giấy, Hà Nội" },
  { group: "Hà Nội", value: "Quận Đống Đa, Hà Nội" },
  { group: "Hà Nội", value: "Quận Ba Đình, Hà Nội" },
  { group: "Hà Nội", value: "Quận Hoàn Kiếm, Hà Nội" },
  { group: "Hà Nội", value: "Quận Hai Bà Trưng, Hà Nội" },
  { group: "Hà Nội", value: "Quận Thanh Xuân, Hà Nội" },
  { group: "Hà Nội", value: "Quận Nam Từ Liêm, Hà Nội" },
  { group: "Hà Nội", value: "Quận Bắc Từ Liêm, Hà Nội" },
  { group: "Hà Nội", value: "Quận Tây Hồ, Hà Nội" },

  // TP. Hồ Chí Minh
  { group: "TP. Hồ Chí Minh", value: "Quận 1, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận 3, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận 5, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận 7, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận 10, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận Bình Thạnh, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "Quận Phú Nhuận, TP. Hồ Chí Minh" },
  { group: "TP. Hồ Chí Minh", value: "TP. Thủ Đức, TP. Hồ Chí Minh" },
];

const TECHNICAL_ERROR_PATTERNS = [
  /typeerror/i,
  /sqlstate/i,
  /syntax error/i,
  /call to undefined/i,
  /internal server error/i,
  /argument #/i,
  /must be of type/i,
  /null given/i,
  /uncaught exception/i,
  /\.php on line/i,
  /undefined array key/i,
  /server error/i,
  /stack trace/i,
  /called in/i,
  /exception/i,
];

const isTechnicalErrorMessage = (msg: string): boolean => {
  return TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(msg));
};

export default function CheckoutForm({ order, config, mockTime: propMockTime }: CheckoutFormProps) {
  let useSearchParamsHook: () => ReturnType<typeof NextNavigation.useSearchParams> | null = () => null;
  try {
    if (typeof NextNavigation.useSearchParams === "function") {
      useSearchParamsHook = NextNavigation.useSearchParams;
    }
  } catch {
    // Ignore when rendered outside next/navigation context or in tests
  }
  const searchParams = useSearchParamsHook();
  const mockTime = propMockTime || searchParams?.get("mock_time");

  const mockDate = useMemo(() => {
    const rawTime = mockTime || (typeof window !== "undefined" ? window.__MOCK_TIME__ : undefined);
    if (rawTime && /^\d{1,2}:\d{2}$/.test(rawTime)) {
      const [h, m] = rawTime.split(":").map(Number);
      const d = new Date();
      d.setHours(h, m, 0, 0);
      return d;
    }
    return undefined;
  }, [mockTime]);

  const { user, token, refreshUser } = useAuth();
  const t = useTranslations("checkout");
  const tVoucher = useTranslations("voucher");
  const tCart = useTranslations("cart");
  let useLocaleHook: () => string = () =>
    typeof window !== "undefined" && window.location.pathname.startsWith("/en") ? "en" : "vi";
  try {
    if (typeof (NextIntl as any).useLocale === "function") {
      useLocaleHook = (NextIntl as any).useLocale;
    }
  } catch {
    // Ignore when rendered in tests without useLocale mock
  }
  const locale = useLocaleHook() || "vi";
  const router = useRouter();
  const { cartItems, isLoaded, updateQuantity, removeFromCart, clearCart, addToCart, hasOutOfStockItems, restoreCampaignItemsToOriginalPrice } = useCart();
  const isOutOfStockOverall = hasOutOfStockItems ?? cartItems.some((i) => i.isOutOfStock);
  const isCartCheckout = !order;

  // Local config state: initialized from SSR props, updated client-side when cartItems change
  const [configState, setConfigState] = useState<CheckoutConfig>(config);
  const [publicCampaigns, setPublicCampaigns] = useState<PublicCampaignItem[]>([]);
  const [publicCampaignsLoaded, setPublicCampaignsLoaded] = useState(false);

  // SSR fallback: fetch config once on mount (no cartItems — works without JS cart context)
  useEffect(() => {
    getActiveCampaigns(locale)
      .then(setPublicCampaigns)
      .catch(() => { })
      .finally(() => setPublicCampaignsLoaded(true));
    getCheckoutConfig(undefined, locale).then(setConfigState).catch(() => { });
  }, [locale]);

  // Cart-aware refetch: re-fetch with cartItems whenever cart changes (debounced 300ms)
  useEffect(() => {
    if (!cartItems || cartItems.length === 0) return;
    const items = cartItems.map((item) => ({ product_id: item.productId }));
    const timer = setTimeout(() => {
      getCheckoutConfig(items, locale).then(setConfigState).catch(() => { });
    }, 300);
    return () => clearTimeout(timer);
  }, [cartItems, locale]);

  // Refresh điểm KiotViet khi vào trang checkout
  const hasRefreshedUserRef = useRef(false);
  useEffect(() => {
    if (user && !hasRefreshedUserRef.current) {
      hasRefreshedUserRef.current = true;
      refreshUser();
    }
  }, [user, refreshUser]);

  // Sync direct single-product checkout to cart on mobile
  useEffect(() => {
    if (order) {
      const alreadyInCart = cartItems.some((item) =>
        isSameCartProductVariant(item, order)
      );
      if (!alreadyInCart) {
        const canonicalId =
          getCanonicalCartItemKey(order) || `${order.slug}-${order.variant}`;
        addToCart({
          id: canonicalId,
          productId: order.productId,
          productCode: order.productCode,
          slug: order.slug,
          categorySlug: order.categorySlug,
          title: order.title,
          title_vi: order.title_vi,
          title_en: order.title_en,
          imageUrl: order.imageUrl,
          variant: order.variant,
          variant_vi: order.variant_vi,
          variant_en: order.variant_en,
          unitPrice: order.unitPrice,
          originalPrice: order.originalPrice,
          variantId: order.variantId ?? order.product_variant_id,
          product_variant_id: order.product_variant_id ?? order.variantId,
          parentProductId: order.parentProductId ?? order.parent_product_id,
          product_id: order.product_id ?? order.productId,
          variant_id: order.variant_id ?? (order.variantId ?? order.product_variant_id),
          db_id: order.db_id,
          product_db_id: order.product_db_id,
          variant_db_id: order.variant_db_id,
          kiotviet_id: order.kiotviet_id,
        }, 1);
      }
    }
  }, [order, addToCart, cartItems]);

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [quantity, setQuantity] = useState(1);

  // Delivery option state
  const [deliveryType, setDeliveryType] = useState<DeliveryType>("delivery");

  // Contact info
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Check whether current user is authenticated (via AuthContext user/token or stored auth_token)
  const isUserLoggedIn = Boolean(
    isMounted && (user || token || (typeof window !== "undefined" && Boolean(localStorage.getItem("auth_token"))))
  );

  // Regional Shipping & Freeship calculation states
  const [adminProvinces, setAdminProvinces] = useState<AdministrativeProvince[]>(FALLBACK_ADMINISTRATIVE_UNITS);
  const [selectedProvince, setSelectedProvince] = useState("TP. Hồ Chí Minh");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedWard, setSelectedWard] = useState("");
  const [selectedWardId, setSelectedWardId] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [savedAddressWardWarning, setSavedAddressWardWarning] = useState<string | null>(null);
  const [shippingCalculationError, setShippingCalculationError] = useState<boolean>(false);

  const currentProvinceData = useMemo(() => {
    return adminProvinces.find((p) => p.name === selectedProvince);
  }, [adminProvinces, selectedProvince]);

  const availableWards = useMemo(() => {
    return currentProvinceData?.wards || [];
  }, [currentProvinceData]);

  // Customer Address Book states (for logged in customers)
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | string | null>(null);
  const [saveToAddressBook, setSaveToAddressBook] = useState(false);
  const [isLoadingCustomerAddresses, setIsLoadingCustomerAddresses] = useState<boolean>(false);
  const hasAutoFilledDefaultAddressRef = useRef(false);
  const hasFetchedCustomerAddressesRef = useRef(false);
  const prevUserIdRef = useRef(user?.id);
  if (prevUserIdRef.current !== user?.id) {
    hasFetchedCustomerAddressesRef.current = false;
    hasAutoFilledDefaultAddressRef.current = false;
    prevUserIdRef.current = user?.id;
  }

  const availableWardsRef = useRef<AdministrativeWard[]>([]);
  availableWardsRef.current = availableWards;

  const selectedAddressIdRef = useRef(selectedAddressId);
  selectedAddressIdRef.current = selectedAddressId;
  const customerAddressesRef = useRef(customerAddresses);
  customerAddressesRef.current = customerAddresses;

  // Auto-fill address details helper
  const applyAddressToForm = useCallback((addr: CustomerAddress, overrideWards?: AdministrativeWard[]) => {
    setSelectedAddressId(addr.id);
    if (addr.recipient_name) setName(addr.recipient_name);
    if (addr.phone) setPhone(addr.phone);
    if (addr.province) {
      const cleanProv = addr.province.includes("Hồ Chí Minh") ? "TP. Hồ Chí Minh" : addr.province;
      setSelectedProvince(cleanProv);
    }
    if (addr.district) setSelectedDistrict(addr.district);

    // STT 10: Validate whether addr.ward / addr.ward_id belongs to the 91 new wards catalog
    const wardsToCheck = (overrideWards && overrideWards.length > 0) ? overrideWards : availableWardsRef.current;
    let matchedWard: AdministrativeWard | null = null;
    if (addr.ward_id && wardsToCheck && wardsToCheck.length > 0) {
      matchedWard = wardsToCheck.find((w) => w.id === addr.ward_id) || null;
    }
    if (!matchedWard && addr.ward && wardsToCheck && wardsToCheck.length > 0) {
      const cleanAddrWard = cleanAdministrativeUnitName(addr.ward).toLowerCase();
      matchedWard = wardsToCheck.find((w) => {
        const cleanW = cleanAdministrativeUnitName(w.name).toLowerCase();
        return cleanW === cleanAddrWard || w.name.toLowerCase() === addr.ward!.toLowerCase();
      }) || null;
    }

    const isValidPostMergerWard = Boolean(
      matchedWard ||
      (addr.ward && isKnownPostMerger94Ward(addr.ward, wardsToCheck || []))
    );

    if (isValidPostMergerWard) {
      setSelectedWard(matchedWard?.name || addr.ward || "");
      setSelectedWardId(matchedWard?.id || addr.ward_id || "");
      setSavedAddressWardWarning(null);
    } else {
      // Outdated or invalid ward: DO NOT auto-fill, require customer to re-select valid new ward
      setSelectedWard("");
      setSelectedWardId("");
      setSavedAddressWardWarning(t("invalid_saved_ward_notice"));
      setFieldErrors((prev) => ({
        ...prev,
        "delivery.ward": t("invalid_saved_ward_notice"),
      }));
    }

    const addrStreet = addr.street_address || addr.full_address || "";
    setStreetAddress(addrStreet);
  }, [t]);

  // Load administrative units catalog
  useEffect(() => {
    getAdministrativeUnits().then((units) => {
      if (units && units.length > 0) {
        setAdminProvinces(units);
      }
    });
  }, []);


  // Auto-fill from cached address immediately on client mount if available
  useEffect(() => {
    if (!hasAutoFilledDefaultAddressRef.current && customerAddresses.length > 0 && selectedAddressId && selectedAddressId !== "new") {
      const addr = customerAddresses.find((a) => a.id === selectedAddressId);
      if (addr) {
        hasAutoFilledDefaultAddressRef.current = true;
        applyAddressToForm(addr);
      }
    }
  }, [customerAddresses, selectedAddressId, applyAddressToForm]);

  useEffect(() => {
    if (isUserLoggedIn) {
      if (user) {
        setName((prev) => prev || user.name || "");
        setPhone((prev) => prev || user.phone || "");
        setEmail((prev) => prev || user.email || "");
      }

      if (hasFetchedCustomerAddressesRef.current) return;
      hasFetchedCustomerAddressesRef.current = true;

      const cached = getCachedCustomerAddresses();
      if (cached.length > 0) {
        setCustomerAddresses((prev) => (prev.length === 0 ? cached : prev));
        const defaultAddr = cached.find((a) => a.is_default) || cached[0];
        if (defaultAddr && !hasAutoFilledDefaultAddressRef.current) {
          hasAutoFilledDefaultAddressRef.current = true;
          applyAddressToForm(defaultAddr);
        }
      } else {
        setIsLoadingCustomerAddresses(true);
      }

      // Fetch fresh addresses from API (Stale-While-Revalidate if cache exists)
      getCustomerAddressesApi()
        .then((addrs) => {
          setCustomerAddresses(addrs);
          setCachedCustomerAddresses(addrs);
          if (addrs.length > 0) {
            const defaultAddr = addrs.find((a) => a.is_default) || addrs[0];
            setSelectedAddressId((curr) => {
              if (curr === "new" || (curr && addrs.some((a) => a.id === curr))) {
                return curr;
              }
              return defaultAddr ? defaultAddr.id : curr;
            });
            if (defaultAddr && !hasAutoFilledDefaultAddressRef.current) {
              hasAutoFilledDefaultAddressRef.current = true;
              applyAddressToForm(defaultAddr);
            }
          }
        })
        .catch((err) => {
          console.warn("Failed to load customer addresses:", err);
        })
        .finally(() => {
          setIsLoadingCustomerAddresses(false);
        });
    } else {
      setIsLoadingCustomerAddresses(false);
    }
  }, [isUserLoggedIn, user, applyAddressToForm]);

  // COD/Transfer selection (CARD removed)
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "TRANSFER">("COD");

  const isSavedAddressSelected = Boolean(
    isMounted &&
    isUserLoggedIn &&
    customerAddresses.length > 0 &&
    selectedAddressId &&
    selectedAddressId !== "new"
  );

  const selectedSavedAddress = useMemo(() => {
    if (!isSavedAddressSelected) return null;
    return customerAddresses.find((a) => a.id === selectedAddressId) || null;
  }, [customerAddresses, isSavedAddressSelected, selectedAddressId]);

  // STT 10: Re-verify saved address ward whenever availableWards updates
  useEffect(() => {
    if (selectedSavedAddress && availableWards.length > 0) {
      const targetWard = selectedWard || selectedSavedAddress.ward;
      if (targetWard) {
        const cleanTarget = cleanAdministrativeUnitName(targetWard).toLowerCase();
        const matched = availableWards.find((w) => {
          if (selectedWardId && w.id === selectedWardId) return true;
          if (selectedSavedAddress.ward_id && w.id === selectedSavedAddress.ward_id) return true;
          return cleanAdministrativeUnitName(w.name).toLowerCase() === cleanTarget;
        });
        const isValid = Boolean(matched || isKnownPostMerger94Ward(targetWard, availableWards));
        if (isValid) {
          if (matched && (!selectedWard || !selectedWardId)) {
            setSelectedWard(matched.name);
            setSelectedWardId(matched.id);
          }
          setSavedAddressWardWarning(null);
        } else {
          setSelectedWard("");
          setSelectedWardId("");
          setSavedAddressWardWarning(t("invalid_saved_ward_notice"));
        }
      }
    }
  }, [availableWards, selectedSavedAddress, selectedWard, selectedWardId, t]);

  const handleSelectCustomerAddress = (addrId: number | "new") => {
    setCallbackRequestSuccess(null);
    setCallbackRequestError(null);
    callbackSubmittedRef.current = false;
    if (addrId === "new") {
      setSelectedAddressId("new");
      setStreetAddress("");
      setSelectedWard("");
      setSelectedWardId("");
      setSelectedDistrict("");
      setSelectedProvince(adminProvinces[0]?.name || "TP. Hồ Chí Minh");
      setSaveToAddressBook(false);
      setSavedAddressWardWarning(null);
      if (user) {
        setName(user.name || "");
        setPhone(user.phone || "");
      }
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next["delivery.ward"];
        delete next["delivery.address"];
        return next;
      });
      return;
    }
    setSaveToAddressBook(false);
    setSavedAddressWardWarning(null);
    const addr = customerAddresses.find((a) => a.id === addrId);
    if (addr) {
      applyAddressToForm(addr);
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next["delivery.ward"];
        delete next["delivery.address"];
        return next;
      });
    }
  };

  const [shippingFee, setShippingFee] = useState<number>(0);
  const [originalFee, setOriginalFee] = useState<number>(0);
  const [shippingDiscount, setShippingDiscount] = useState<number>(0);
  const [isFreeship, setIsFreeship] = useState<boolean>(false);
  const [freeshipReason, setFreeshipReason] = useState<string | null>(null);
  const [isDeliverable, setIsDeliverable] = useState<boolean>(true);
  const [shippingMessage, setShippingMessage] = useState<string | null>(null);
  const [assignedBranchName, setAssignedBranchName] = useState<string | null>(null);
  const [calculatingShipping, setCalculatingShipping] = useState<boolean>(false);
  const [hasCalculatedFee, setHasCalculatedFee] = useState<boolean>(false);

  // Voucher states
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [bestDealNotice, setBestDealNotice] = useState<string | null>(null);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [availableVouchers, setAvailableVouchers] = useState<PublicVoucherItem[]>([]);
  const [sessionPrivateVouchers, setSessionPrivateVouchers] = useState<PublicVoucherItem[]>([]);
  const [appliedVoucher, setAppliedVoucher] = useState<{
    id: number;
    code: string;
    short_name?: string | null;
    value: number;
    discountType?: "fixed" | "percent" | "freeship";
    maxDiscount?: number | null;
    campaignId: number;
    prereqPrice?: number;
    isFreeship?: boolean;
    canCombineWithPromotions?: boolean;
    canCombineWithFreeship?: boolean;
    discountAmount?: number;
  } | null>(null);
  const [appliedShippingVoucher, setAppliedShippingVoucher] = useState<{
    id: number;
    code: string;
    short_name?: string | null;
    value: number;
    discountType?: "fixed" | "percent" | "freeship";
    maxDiscount?: number | null;
    campaignId: number;
    prereqPrice?: number;
    isFreeship?: boolean;
    canCombineWithPromotions?: boolean;
    canCombineWithFreeship?: boolean;
    discountAmount?: number;
  } | null>(null);
  const [voucherSuccess, setVoucherSuccess] = useState<string | null>(null);
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [isAutoVoucherApplied, setIsAutoVoucherApplied] = useState(false);
  const [confirmInfo, setConfirmInfo] = useState(false);

  // Member card & loyalty settings state
  const [isMemberCardSelected, setIsMemberCardSelected] = useState<boolean>(true);
  const prevUserRef = useRef(user);


  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettings | null>(null);

  useEffect(() => {
    getLoyaltySettings(locale).then((s) => {
      setLoyaltySettings(s);
    });
  }, [locale]);

  // Guest VIP tier hint states
  const [guestTierHint, setGuestTierHint] = useState<GuestTierHint | null>(null);
  const [guestTierChecking, setGuestTierChecking] = useState(false);
  const [guestTierDismissed, setGuestTierDismissed] = useState(false);

  // Auto-check guest VIP tier hint as soon as 10+ digits are typed
  // Chỉ phụ thuộc [phone, user, guestTierDismissed]: không gọi lại khi kết quả cập nhật state,
  // và bỏ qua response cũ (stale) khi SĐT đã đổi nhờ cờ `cancelled` trong cleanup.
  useEffect(() => {
    const cleanPhone = phone.trim().replace(/\s/g, "");
    if (user || guestTierDismissed || cleanPhone.length < 10) {
      if (cleanPhone.length < 10) {
        setGuestTierHint((prev) => (prev ? null : prev));
      }
      return;
    }
    const err = validatePhoneInput(cleanPhone);
    if (err) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setGuestTierChecking(true);
      checkGuestTierByPhone(cleanPhone)
        .then((hint) => {
          if (cancelled) return;
          setGuestTierHint(hint && hint.hasBenefit ? hint : null);
        })
        .catch(() => {
          if (cancelled) return;
          setGuestTierHint(null);
        })
        .finally(() => {
          if (cancelled) return;
          setGuestTierChecking(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      // Request đang bay bị huỷ kết quả → tắt loading tại đây để text loading không bị kẹt
      setGuestTierChecking(false);
    };
  }, [phone, user, guestTierDismissed]);

  useEffect(() => {
    getAvailableVouchers(locale).then(setAvailableVouchers).catch(() => setAvailableVouchers([]));
  }, [locale]);

  // Operating hours check (10:00 - 23:00)
  const operatingStatus = useMemo(() => {
    return checkOperatingHours(config?.operating_hours, mockDate, deliveryType);
  }, [config?.operating_hours, deliveryType, mockDate]);

  // 1. Tiền giảm của khuyến mại món hiện tại: sum((item.originalPrice - item.unitPrice) * quantity) (với các món có originalPrice > unitPrice)
  const totalItemDiscount = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.reduce((sum, item) => {
        if (item.originalPrice && item.originalPrice > item.unitPrice) {
          return sum + (item.originalPrice - item.unitPrice) * item.quantity;
        }
        return sum;
      }, 0);
    }
    if (order) {
      if (order.originalPrice && order.originalPrice > order.unitPrice) {
        return (order.originalPrice - order.unitPrice) * quantity;
      }
    }
    return 0;
  }, [isCartCheckout, cartItems, order, quantity]);

  // 2. Tổng giá trị đơn hàng tính theo Giá gốc: sum(item.originalPrice * quantity)
  const originalSubtotal = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.reduce((sum, item) => {
        const itemOriginalPrice = (item.originalPrice && item.originalPrice > item.unitPrice) ? item.originalPrice : item.unitPrice;
        return sum + itemOriginalPrice * item.quantity;
      }, 0);
    }
    if (order) {
      const itemOriginalPrice = (order.originalPrice && order.originalPrice > order.unitPrice) ? order.originalPrice : order.unitPrice;
      return itemOriginalPrice * quantity;
    }
    return 0;
  }, [isCartCheckout, cartItems, order, quantity]);

  // Tạm tính tính theo giá sale thông thường
  const saleSubtotal = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    }
    if (order) {
      return order.unitPrice * quantity;
    }
    return 0;
  }, [isCartCheckout, cartItems, order, quantity]);

  // Tạm tính các món áp dụng chiết khấu thành viên (áp dụng trên toàn bộ các món bao gồm cả món sale)
  const regularPriceSubtotal = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    }
    if (order) {
      return order.unitPrice * quantity;
    }
    return 0;
  }, [isCartCheckout, cartItems, order, quantity]);

  // Trạng thái Best Deal: Khi voucher có canCombineWithPromotions === false được áp dụng
  const isBestDealVoucherApplied = useMemo(() => {
    return Boolean(appliedVoucher && appliedVoucher.canCombineWithPromotions === false);
  }, [appliedVoucher]);

  const lineItems = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.map(item => ({
        price: isBestDealVoucherApplied
          ? ((item.originalPrice && item.originalPrice > item.unitPrice) ? item.originalPrice : item.unitPrice)
          : item.unitPrice,
        quantity: item.quantity,
        discount: 0,
      }));
    }
    if (order) {
      return [{
        price: isBestDealVoucherApplied
          ? ((order.originalPrice && order.originalPrice > order.unitPrice) ? order.originalPrice : order.unitPrice)
          : order.unitPrice,
        quantity,
        discount: 0,
      }];
    }
    return [];
  }, [isCartCheckout, cartItems, order, quantity, isBestDealVoucherApplied]);

  const hasSelectedWard = Boolean(selectedWard || selectedWardId);
  const activeShippingFee =
    deliveryType === "delivery" && hasSelectedWard && isDeliverable ? shippingFee : 0;

  const { subtotal, shipping } = calcOrderTotal(
    lineItems,
    deliveryType,
    activeShippingFee,
    0,
  );

  // Total cart items count (for buy_x_get_y check)
  const totalCartQuantity = useMemo(() => {
    if (isCartCheckout) {
      return cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    }
    return quantity || 1;
  }, [isCartCheckout, cartItems, quantity]);

  const checkoutCartItems = useMemo(() => {
    if (isCartCheckout) {
      return cartItems;
    }
    if (order) {
      return [
        {
          id: `${order.productId}-${order.variant || "default"}`,
          productId: order.productId,
          productCode: order.productCode,
          variant: order.variant,
          variant_vi: order.variant_vi,
          variant_en: order.variant_en,
          title: order.title,
          title_vi: order.title_vi,
          title_en: order.title_en,
          variantId: order.variantId ?? order.product_variant_id,
          product_variant_id: order.product_variant_id ?? order.variantId,
          parentProductId: order.parentProductId ?? order.parent_product_id,
          product_id: order.product_id,
          variant_id: order.variant_id,
          db_id: order.db_id,
          product_db_id: order.product_db_id,
          variant_db_id: order.variant_db_id,
          kiotviet_id: order.kiotviet_id,
          quantity,
        },
      ];
    }
    return [];
  }, [isCartCheckout, cartItems, order, quantity]);

  // Pure Checkbox Selection for campaigns (default empty array [])
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<(number | string)[]>(() => {
    return typeof window !== "undefined" ? getStoredCampaignIds() : [];
  });

  useEffect(() => {
    const stored = getStoredCampaignIds();
    if (stored.length > 0) {
      setSelectedCampaignIds(stored);
    }
  }, []);

  const handleApplyCampaigns = useCallback((ids: (number | string)[]) => {
    setSelectedCampaignIds(ids);
    setStoredCampaignIds(ids);
  }, []);

  const allPromotionsList = useMemo(() => {
    return mergePromotionsWithPublicCampaigns(
      configState.active_promotions,
      publicCampaigns
    ) as ActivePromotion[];
  }, [configState.active_promotions, publicCampaigns]);

  // Auto-prune stale selected campaigns if cart changes and campaign is no longer eligible
  useEffect(() => {
    if (!publicCampaignsLoaded) return;
    if (selectedCampaignIds.length === 0) return;
    if (!allPromotionsList || allPromotionsList.length === 0) return;
    if (!checkoutCartItems || checkoutCartItems.length === 0) return;

    const validCampaignIds = selectedCampaignIds.filter((id) => {
      const promo = allPromotionsList?.find((p) => String(p.id) === String(id));
      if (!promo) return true;
      const res = evaluateCampaignEligibility(promo, {
        subtotal,
        originalSubtotal,
        cartItems: checkoutCartItems,
        isBrowseMode: false,
      });
      return res.eligible;
    });

    if (validCampaignIds.length !== selectedCampaignIds.length) {
      setSelectedCampaignIds(validCampaignIds);
      setStoredCampaignIds(validCampaignIds);
    }
  }, [publicCampaignsLoaded, selectedCampaignIds, allPromotionsList, subtotal, originalSubtotal, checkoutCartItems]);

  // 1. ORDER DISCOUNT PROMOTION (Giảm giá theo giá trị đơn - chỉ kích hoạt khi nằm trong selectedCampaignIds)
  const eligibleOrderDiscountPromo = useMemo(() => {
    if (isBestDealVoucherApplied) return null;
    if (selectedCampaignIds.length === 0) return null;
    const promo = allPromotionsList?.find(
      (p) =>
        p.promotion_type === "order_discount" &&
        selectedCampaignIds.some((id) => String(id) === String(p.id)) &&
        evaluateCampaignEligibility(p, {
          subtotal,
          originalSubtotal,
          cartItems: checkoutCartItems,
          isBrowseMode: false,
        }).eligible
    ) || null;
    return promo;
  }, [allPromotionsList, subtotal, originalSubtotal, checkoutCartItems, isBestDealVoucherApplied, selectedCampaignIds]);

  const autoOrderDiscountAmount = useMemo(() => {
    if (!eligibleOrderDiscountPromo) return 0;
    const type = eligibleOrderDiscountPromo.discount_type;
    const val = eligibleOrderDiscountPromo.discount_value;
    let disc = 0;
    if (type === "percent") {
      disc = Math.floor((subtotal * (val / 100)) / 1000) * 1000;
      if (eligibleOrderDiscountPromo.max_discount && eligibleOrderDiscountPromo.max_discount > 0) {
        disc = Math.min(disc, eligibleOrderDiscountPromo.max_discount);
      }
    } else if (type === "fixed") {
      disc = Math.floor(val / 1000) * 1000;
      if (eligibleOrderDiscountPromo.max_discount && eligibleOrderDiscountPromo.max_discount > 0) {
        disc = Math.min(disc, eligibleOrderDiscountPromo.max_discount);
      }
    }
    return Math.min(disc, subtotal);
  }, [eligibleOrderDiscountPromo, subtotal]);

  // 2. ORDER GIFT PROMOTION (Quà tặng theo giá trị đơn - chỉ kích hoạt khi nằm trong selectedCampaignIds)
  const eligibleOrderGiftPromo = useMemo(() => {
    if (isBestDealVoucherApplied) return null;
    if (selectedCampaignIds.length === 0) return null;
    const promo = allPromotionsList?.find(
      (p) =>
        p.promotion_type === "order_gift_discount" &&
        p.items &&
        p.items.length > 0 &&
        selectedCampaignIds.some((id) => String(id) === String(p.id)) &&
        evaluateCampaignEligibility(p, {
          subtotal,
          originalSubtotal,
          cartItems: checkoutCartItems,
          isBrowseMode: false,
        }).eligible
    ) || null;
    return promo;
  }, [allPromotionsList, subtotal, originalSubtotal, checkoutCartItems, isBestDealVoucherApplied, selectedCampaignIds]);


  const [selectedOrderGiftId, setSelectedOrderGiftId] = useState<number | null>(null);
  const [isOrderGiftModalOpen, setIsOrderGiftModalOpen] = useState(false);
  const [selectedBuyXGetYPromoForModal, setSelectedBuyXGetYPromoForModal] = useState<ActivePromotion | null>(null);

  useEffect(() => {
    if (eligibleOrderGiftPromo) {
      const giftItems = getBuyXGetYGiftOnlyItems(eligibleOrderGiftPromo);
      if (giftItems.length > 0) {
        setSelectedOrderGiftId((prev) => {
          // State retention: giữ nguyên lựa chọn quà nếu món vẫn còn hợp lệ trong danh sách quà của campaign và còn khả dụng
          if (prev && giftItems.some((i) => i.id === prev && i.is_available !== false)) {
            return prev;
          }
          const firstAvailable = giftItems.find((i) => i.is_available !== false) || giftItems[0];
          return firstAvailable ? firstAvailable.id : null;
        });
      } else {
        setSelectedOrderGiftId(null);
      }
    } else {
      // Chỉ reset quà về null khi đơn hàng không còn thỏa mãn min_order_value hoặc không còn campaign quà khả dụng
      setSelectedOrderGiftId(null);
    }
  }, [eligibleOrderGiftPromo]);

  const selectedOrderGiftItem = useMemo(() => {
    if (!eligibleOrderGiftPromo) return null;
    const giftItems = getBuyXGetYGiftOnlyItems(eligibleOrderGiftPromo);
    if (!giftItems || giftItems.length === 0) return null;
    if (selectedOrderGiftId) {
      const found = giftItems.find((i) => i.id === selectedOrderGiftId);
      if (found && found.is_available !== false) return found;
      if (found) return found;
    }
    return giftItems.find((i) => i.is_available !== false) || giftItems[0] || null;
  }, [eligibleOrderGiftPromo, selectedOrderGiftId]);

  // 3. BUY X GET Y PROMOTIONS (Mua X tặng/giảm Y - chỉ kích hoạt khi nằm trong selectedCampaignIds)
  const eligibleBuyXGetYPromos = useMemo(() => {
    if (isBestDealVoucherApplied || !allPromotionsList) return [];
    if (selectedCampaignIds.length === 0) return [];
    return allPromotionsList.filter((p) => {
      if (p.promotion_type !== "buy_x_get_y" || getBuyXGetYGiftOnlyItems(p).length === 0) return false;
      if (!selectedCampaignIds.some((id) => String(id) === String(p.id))) return false;
      const res = evaluateCampaignEligibility(p, {
        subtotal,
        originalSubtotal,
        cartItems: checkoutCartItems,
        isBrowseMode: false,
      });
      return res.eligible;
    });
  }, [allPromotionsList, checkoutCartItems, subtotal, originalSubtotal, isBestDealVoucherApplied, selectedCampaignIds]);


  const [selectedBuyXGetYMap, setSelectedBuyXGetYMap] = useState<Record<number, number>>({});

  useEffect(() => {
    if (eligibleBuyXGetYPromos.length > 0) {
      setSelectedBuyXGetYMap((prev) => {
        let updated = false;
        const next = { ...prev };
        eligibleBuyXGetYPromos.forEach((promo) => {
          const giftItems = getBuyXGetYGiftOnlyItems(promo);
          const currentId = next[promo.id];
          const isCurrentValid = currentId && giftItems.some((i) => i.id === currentId && i.is_available !== false);
          if (!isCurrentValid && giftItems.length > 0) {
            const firstAvailable = giftItems.find((i) => i.is_available !== false);
            if (firstAvailable) {
              next[promo.id] = firstAvailable.id;
              updated = true;
            } else if (next[promo.id]) {
              delete next[promo.id];
              updated = true;
            }
          }
        });
        return updated ? next : prev;
      });
    }
  }, [eligibleBuyXGetYPromos]);

  const activeBuyXGetYItems = useMemo(() => {
    return eligibleBuyXGetYPromos
      .map((promo) => {
        const giftItems = getBuyXGetYGiftOnlyItems(promo);
        const firstAvailable = giftItems.find((i) => i.is_available !== false);
        const selectedId = selectedBuyXGetYMap[promo.id] || firstAvailable?.id;
        const item = giftItems.find((i) => i.id === selectedId && i.is_available !== false) || firstAvailable;
        if (!item) return null;
        const buyQty = Number(promo.settings?.buy_quantity ?? (promo as any).buy_quantity ?? promo.settings?.min_quantity ?? 1);
        const giftQty = Number(promo.settings?.gift_quantity ?? promo.settings?.get_quantity ?? (promo as any).gift_quantity ?? 1);
        const isFree = item?.campaign_price === 0 || Boolean(item?.is_free);
        const tag = isFree
          ? (locale === "en" ? `Buy ${buyQty} get ${giftQty}` : `Mua ${buyQty} tặng ${giftQty}`)
          : (locale === "en" ? `Buy ${buyQty} discount ${giftQty}` : `Mua ${buyQty} giảm ${giftQty}`);
        return {
          promo,
          item,
          tag,
          giftItems,
        };
      })
      .filter((x): x is { promo: ActivePromotion; item: PromotionGiftItem; tag: string; giftItems: PromotionGiftItem[] } => Boolean(x && x.item));
  }, [eligibleBuyXGetYPromos, selectedBuyXGetYMap, locale]);

  // 4. SAME PRICE DISCOUNT PROMOTIONS (Đồng giá / Giảm giá trực tiếp trên món - khớp cả product_variant_id nếu có)
  const activeSamePricePromos = useMemo(() => {
    if (isBestDealVoucherApplied || !allPromotionsList || allPromotionsList.length === 0) return [];
    const discountedItems = isCartCheckout
      ? cartItems.filter((it) => it.originalPrice && it.originalPrice > it.unitPrice)
      : order && order.originalPrice && order.originalPrice > order.unitPrice
        ? [order]
        : [];
    if (discountedItems.length === 0) return [];
    return allPromotionsList.filter((p) => {
      if (p.promotion_type !== "same_price_discount" || !p.items || p.items.length === 0) return false;
      return p.items.some((pi) =>
        discountedItems.some((di) => {
          const productMatched =
            (pi.product_id && (
              Number(pi.product_id) === Number(di.productId) ||
              (di.product_id && Number(pi.product_id) === Number(di.product_id)) ||
              (di.parentProductId && Number(pi.product_id) === Number(di.parentProductId)) ||
              (di.db_id && Number(pi.product_id) === Number(di.db_id)) ||
              (di.product_db_id && Number(pi.product_id) === Number(di.product_db_id))
            )) ||
            (pi.kiotviet_id && (
              Number(pi.kiotviet_id) === Number(di.productId) ||
              (di.kiotviet_id && Number(pi.kiotviet_id) === Number(di.kiotviet_id))
            )) ||
            (pi.product_code && di.productCode && String(pi.product_code) === String(di.productCode));
          if (!productMatched) return false;
          if (pi.product_variant_id != null && Number(pi.product_variant_id) > 0) {
            const piVarId = Number(pi.product_variant_id);
            const diVarId = Number(di.variantId ?? di.product_variant_id ?? di.variant_id ?? di.variant_db_id ?? 0);
            if (diVarId > 0) {
              const varIdMatched =
                diVarId === piVarId ||
                (Array.isArray(pi.variant_db_ids) && pi.variant_db_ids.some((id) => Number(id) === diVarId)) ||
                (Array.isArray(pi.variant_kiotviet_ids) && pi.variant_kiotviet_ids.some((id) => Number(id) === diVarId));
              if (!varIdMatched) return false;
            } else if (pi.variant_name && di.variant) {
              if (String(pi.variant_name).trim().toLowerCase() !== String(di.variant).trim().toLowerCase()) return false;
            } else {
              return false;
            }
          }
          if (pi.campaign_price != null && Number(pi.campaign_price) > 0 && di.unitPrice > Number(pi.campaign_price)) {
            return false;
          }
          return Boolean(di.originalPrice && di.originalPrice > di.unitPrice);
        })
      );
    });
  }, [allPromotionsList, isBestDealVoucherApplied, isCartCheckout, cartItems, order]);

  // Campaign G1 trong giỏ hàng (nhận diện theo các chương trình thực sự đủ điều kiện và đang áp dụng ưu đãi)
  const cartCampaignG1 = useMemo(() => {
    if (!allPromotionsList || allPromotionsList.length === 0) return null;
    const checkAmount = originalSubtotal > 0 ? originalSubtotal : subtotal;
    const selectedPromos = allPromotionsList.filter((p) => {
      if (!selectedCampaignIds.some((id) => String(id) === String(p.id))) return false;
      const isEligible = evaluateCampaignEligibility(p, {
        subtotal,
        originalSubtotal,
        cartItems: checkoutCartItems,
        isBrowseMode: false,
      }).eligible;
      return isEligible;
    });
    const promos = [
      ...selectedPromos,
      ...activeSamePricePromos.filter((sp) => !selectedPromos.some((p) => String(p.id) === String(sp.id))),
    ];
    if (promos.length === 0) return null;

    const noFreeshipPromo = promos.find(
      (p) => p.can_combine_with_freeship === false && (p.min_order_value || 0) <= checkAmount
    );
    if (noFreeshipPromo) return noFreeshipPromo;

    const orderDiscountPromo = promos.find(
      (p) => p.promotion_type === "order_discount" && checkAmount >= (p.min_order_value || 0)
    );
    if (orderDiscountPromo) return orderDiscountPromo;

    return (
      promos.find(
        (p) => (p.min_order_value || 0) <= checkAmount
      ) || null
    );
  }, [
    allPromotionsList,
    originalSubtotal,
    subtotal,
    selectedCampaignIds,
    checkoutCartItems,
    activeSamePricePromos,
  ]);

  // Ma trận Khuyến mãi & Giảm giá (Promotion Matrix 6 Cases)
  const promotionMatrixVoucherNotice = useMemo(() => {
    if (!appliedVoucher) return null;

    // Case 6: G1 chặn ship, khách add G2 [promo: false, ship: true]
    if (
      cartCampaignG1 &&
      cartCampaignG1.can_combine_with_freeship === false &&
      appliedVoucher.canCombineWithPromotions === false &&
      appliedVoucher.canCombineWithFreeship !== false
    ) {
      return t("promo_voucher_no_combine_ship_restored", { code: appliedVoucher.code });
    }

    // Case 4: G1 active + G2 [promo: false, ship: false]
    if (
      cartCampaignG1 &&
      appliedVoucher.canCombineWithPromotions === false &&
      appliedVoucher.canCombineWithFreeship === false
    ) {
      return t("promo_voucher_no_combine", { code: appliedVoucher.code });
    }

    // Case 2: G1 active + G2 [promo: false]
    if (cartCampaignG1 && appliedVoucher.canCombineWithPromotions === false) {
      return t("promo_voucher_prioritized", { code: appliedVoucher.code });
    }

    return null;
  }, [appliedVoucher, cartCampaignG1, t]);

  const promotionMatrixShippingNotice = useMemo(() => {
    // Case 4: Mã G2 cấm cả promo & ship
    if (
      appliedVoucher &&
      !appliedVoucher.isFreeship &&
      appliedVoucher.canCombineWithPromotions === false &&
      appliedVoucher.canCombineWithFreeship === false
    ) {
      return t("promo_voucher_no_ship_discount", { code: appliedVoucher.code });
    }

    // Case 3: Mã G2 cấm giảm phí ship
    if (appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.canCombineWithFreeship === false) {
      return t("promo_voucher_no_ship_program", { code: appliedVoucher.code });
    }

    // Case 5: Campaign G1 can_combine_with_freeship = false, chưa add G2 (hoặc G2 không override)
    if (
      cartCampaignG1 &&
      cartCampaignG1.can_combine_with_freeship === false &&
      (!appliedVoucher || appliedVoucher.canCombineWithPromotions !== false)
    ) {
      return t("promo_campaign_no_ship_program", { name: cartCampaignG1.name });
    }

    return null;
  }, [appliedVoucher, cartCampaignG1, t]);

  const appliedCartPromotions = useMemo(() => {
    if (isBestDealVoucherApplied) return [];
    const list: ActivePromotion[] = [];
    activeSamePricePromos.forEach((p) => {
      if (!list.some((x) => String(x.id) === String(p.id))) {
        list.push(p);
      }
    });
    if (eligibleOrderDiscountPromo && autoOrderDiscountAmount > 0 && !list.some((x) => String(x.id) === String(eligibleOrderDiscountPromo.id))) {
      list.push(eligibleOrderDiscountPromo);
    }
    if (eligibleOrderGiftPromo && selectedOrderGiftItem && !list.some((x) => String(x.id) === String(eligibleOrderGiftPromo.id))) {
      list.push(eligibleOrderGiftPromo);
    }
    if (activeBuyXGetYItems.length > 0) {
      eligibleBuyXGetYPromos.forEach((p) => {
        if (activeBuyXGetYItems.some((x) => String(x.promo.id) === String(p.id)) && !list.some((x) => String(x.id) === String(p.id))) {
          list.push(p);
        }
      });
    }
    if (cartCampaignG1 && !list.some((p) => String(p.id) === String(cartCampaignG1.id))) {
      list.push(cartCampaignG1);
    }
    return list;
  }, [
    activeSamePricePromos,
    eligibleOrderDiscountPromo,
    autoOrderDiscountAmount,
    eligibleOrderGiftPromo,
    selectedOrderGiftItem,
    eligibleBuyXGetYPromos,
    activeBuyXGetYItems,
    cartCampaignG1,
    isBestDealVoucherApplied,
  ]);

  const promoItemsExtraPrice = useMemo(() => {
    let extra = 0;
    if (selectedOrderGiftItem && selectedOrderGiftItem.campaign_price > 0) {
      extra += selectedOrderGiftItem.campaign_price;
    }
    activeBuyXGetYItems.forEach(({ item }) => {
      if (item && item.campaign_price > 0) {
        extra += item.campaign_price;
      }
    });
    return extra;
  }, [selectedOrderGiftItem, activeBuyXGetYItems]);

  const displaySubtotal = useMemo(() => {
    return subtotal + promoItemsExtraPrice;
  }, [subtotal, promoItemsExtraPrice]);

  const [shippingSettings, setShippingSettings] = useState<ShippingSettings | null>(null);
  const [hotline, setHotline] = useState<string>("024.9999.7122");

  useEffect(() => {
    getShippingSettings(locale).then(setShippingSettings);
    getGeneralSettings()
      .then((settings) => {
        if (settings?.hotline) {
          setHotline(settings.hotline);
        }
      })
      .catch(() => { });
  }, [locale]);

  const canCombineLoyaltyWithPromotions = Boolean(loyaltySettings?.can_combine_with_promotions);
  const canCombineLoyaltyWithFreeship = Boolean(loyaltySettings?.can_combine_with_freeship);

  const isMemberExcludedByPromotions = useMemo(() => {
    // M6: Food Voucher <-> Loyalty
    const activeFoodV = appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.discountType !== "freeship" ? appliedVoucher : null;
    if (activeFoodV && !(Boolean(activeFoodV.canCombineWithPromotions) && canCombineLoyaltyWithPromotions)) {
      return true;
    }
    // M9: Shipping Voucher <-> Loyalty
    const activeShipV = appliedShippingVoucher || (appliedVoucher && (appliedVoucher.isFreeship || appliedVoucher.discountType === "freeship") ? appliedVoucher : null);
    if (activeShipV && !(Boolean(activeShipV.canCombineWithPromotions) && canCombineLoyaltyWithFreeship)) {
      return true;
    }
    // M3: Campaign (all 4 types) <-> Loyalty
    if (appliedCartPromotions.some((p) => !(Boolean(p.can_combine_with_promotions) && canCombineLoyaltyWithPromotions))) {
      return true;
    }

    return false;
  }, [
    canCombineLoyaltyWithPromotions,
    canCombineLoyaltyWithFreeship,
    appliedVoucher,
    appliedShippingVoucher,
    appliedCartPromotions,
  ]);

  const isExcludedByVoucher = isMemberExcludedByPromotions;

  const memberDiscount = useMemo(() => {
    if (!user || !isMemberCardSelected || isMemberExcludedByPromotions) return 0;
    return calculateMemberDiscount(user, regularPriceSubtotal);
  }, [user, isMemberCardSelected, isMemberExcludedByPromotions, regularPriceSubtotal]);

  const isFreeshipBlocked = useMemo(() => {
    const shipPromoFlag = shippingSettings ? Boolean(shippingSettings.can_combine_with_promotions) : true;
    const activeFoodV = appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.discountType !== "freeship" ? appliedVoucher : null;
    const effectivePromosForShip = (activeFoodV && activeFoodV.canCombineWithPromotions === false) ? [] : appliedCartPromotions;

    // M5: Campaign <-> ShippingSetting (Auto Ship 400K)
    const isM5Blocked = effectivePromosForShip.some(
      (p) => !(Boolean(p.can_combine_with_freeship) && shipPromoFlag)
    );
    // M8: Food Voucher <-> ShippingSetting (Auto Ship 400K)
    const isM8Blocked = Boolean(
      activeFoodV && !(Boolean(activeFoodV.canCombineWithFreeship) && shipPromoFlag)
    );

    return isM5Blocked || isM8Blocked;
  }, [
    shippingSettings,
    appliedVoucher,
    appliedCartPromotions,
  ]);

  const appliedPromoKey = useMemo(
    () => appliedCartPromotions.map((p) => p.id).join(","),
    [appliedCartPromotions]
  );

  const isCartEmpty = cartItems.length === 0;

  // Trigger real-time calculation when address, subtotal or voucher changes
  useEffect(() => {
    if (
      deliveryType !== "delivery" ||
      (isCartCheckout && isCartEmpty) ||
      (!selectedWard && !selectedWardId)
    ) {
      setShippingFee(0);
      setOriginalFee(0);
      setShippingDiscount(0);
      setIsFreeship(false);
      setFreeshipReason(null);
      setIsDeliverable(true);
      setShippingMessage(null);
      setAssignedBranchName(null);
      setCalculatingShipping(false);
      setShippingCalculationError(false);
      setHasCalculatedFee(false);
      return;
    }

    let isSubscribed = true;
    setCalculatingShipping(true);
    setHasCalculatedFee(false);
    setShippingCalculationError(false);

    const activeFoodV = appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.discountType !== "freeship" ? appliedVoucher : null;
    const activeShipV = appliedShippingVoucher || (appliedVoucher && (appliedVoucher.isFreeship || appliedVoucher.discountType === "freeship") ? appliedVoucher : null);
    const effectivePromosForShip = (activeFoodV && activeFoodV.canCombineWithPromotions === false) ? [] : appliedCartPromotions;


    calculateShippingFee({
      province: selectedProvince,
      district: selectedDistrict,
      ward: selectedWard,
      ward_id: selectedWardId,
      subtotal,
      voucher_code: activeFoodV?.code || activeShipV?.code,
      shipping_voucher_code: activeShipV?.code,
      can_combine_with_freeship: activeFoodV ? activeFoodV.canCombineWithFreeship : undefined,
      campaign_id: effectivePromosForShip[0]?.id,
      campaign_ids: effectivePromosForShip.map((p) => p.id),
      campaign_can_combine_with_freeship:
        effectivePromosForShip.length > 0
          ? effectivePromosForShip.every((p) => Boolean(p.can_combine_with_freeship))
          : undefined,
      member_discount: memberDiscount,
      has_member_discount: memberDiscount > 0,
    })
      .then((res) => {
        if (!isSubscribed) return;
        setShippingCalculationError(false);
        setHasCalculatedFee(true);

        const shipFreeshipFlag = shippingSettings ? Boolean(shippingSettings.can_combine_with_freeship) : true;
        // M11: Shipping Voucher <-> ShippingSetting (Auto Ship 400K)
        const canStackShipVoucherWithAuto =
          !activeShipV || (Boolean(activeShipV.canCombineWithFreeship) && shipFreeshipFlag);

        const rawAutoDisc =
          res.auto_shipping_discount !== undefined
            ? Number(res.auto_shipping_discount)
            : !activeShipV
              ? (res.shipping_discount ?? (res.original_fee > res.shipping_fee ? res.original_fee - res.shipping_fee : 0))
              : 0;

        const autoDisc = isFreeshipBlocked || !canStackShipVoucherWithAuto ? 0 : rawAutoDisc;
        const feeAfterAuto =
          isFreeshipBlocked || !canStackShipVoucherWithAuto
            ? res.original_fee
            : res.fee_after_auto_discount !== undefined
              ? Number(res.fee_after_auto_discount)
              : Math.max(0, res.original_fee - autoDisc);

        const finalFreeship =
          isFreeshipBlocked || !canStackShipVoucherWithAuto
            ? false
            : (feeAfterAuto === 0 && res.original_fee > 0) || Boolean(res.is_freeship && !activeShipV);

        setShippingFee(feeAfterAuto);
        setOriginalFee(res.original_fee);
        setShippingDiscount(autoDisc);
        setIsFreeship(finalFreeship);
        setFreeshipReason(isFreeshipBlocked || !canStackShipVoucherWithAuto ? null : (res.freeship_reason || null));

        const hasWard = !!selectedWard || !!selectedWardId;
        setIsDeliverable(hasWard ? res.is_deliverable : true);
        setShippingMessage(hasWard ? (res.message || null) : null);

        if (hasWard && res.branch_id) {
          const matchedBranch = config.branches?.find(
            (b) => b.id === res.branch_id || (res.branch_name && b.branchName === res.branch_name)
          );
          if (matchedBranch) {
            setSelectedBranchId(matchedBranch.id);
          } else {
            setSelectedBranchId(res.branch_id);
          }
        }
        if (hasWard && res.branch_name) {
          setAssignedBranchName(res.branch_name);
        } else {
          setAssignedBranchName(null);
        }
      })
      .catch((err) => {
        if (!isSubscribed) return;
        console.error("Error calculating shipping:", err);
        setShippingCalculationError(true);
        setHasCalculatedFee(false);
        setIsDeliverable(false);
        setShippingMessage(t("shipping_calculation_failed"));
      })
      .finally(() => {
        if (isSubscribed) setCalculatingShipping(false);
      });

    return () => {
      isSubscribed = false;
    };
  }, [
    deliveryType,
    selectedProvince,
    selectedDistrict,
    selectedWard,
    selectedWardId,
    subtotal,
    appliedVoucher,
    appliedShippingVoucher,
    config.branches,
    appliedPromoKey,
    memberDiscount,
    isFreeshipBlocked,
    shippingSettings,
    isCartCheckout,
    isCartEmpty,
  ]);

  // Store Pickup input & Auto-assigned delivery branch
  const [selectedBranchId, setSelectedBranchId] = useState<number>(() => {
    return config.branches?.[0]?.id || 1;
  });

  // Expected delivery time & date
  const [deliverySchedule, setDeliverySchedule] = useState<"now" | "schedule">(() => {
    return operatingStatus.defaultDeliverySchedule;
  });
  const [deliveryDate, setDeliveryDate] = useState<string>(() => {
    return operatingStatus.defaultDate;
  });
  const [expectedDeliveryTime, setExpectedDeliveryTime] = useState<string>("10:00");
  const [showNoticeModal, setShowNoticeModal] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        if (sessionStorage.getItem("preorder_notice_dismissed") === "true") {
          return false;
        }
      } catch {
        // ignore
      }
    }
    return !operatingStatus.canOrderNow && !!operatingStatus.notice;
  });

  const handleCloseNoticeModal = useCallback(() => {
    setShowNoticeModal(false);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("preorder_notice_dismissed", "true");
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (!operatingStatus.canOrderNow) {
      setDeliverySchedule("schedule");
      if (operatingStatus.defaultDate) {
        setDeliveryDate(operatingStatus.defaultDate);
      }
    } else {
      setDeliverySchedule(operatingStatus.defaultDeliverySchedule);
      if (operatingStatus.defaultDate) {
        setDeliveryDate(operatingStatus.defaultDate);
      }
    }
  }, [operatingStatus.canOrderNow, operatingStatus.defaultDate, operatingStatus.defaultDeliverySchedule]);

  const availableDeliveryDates = useMemo(() => {
    const dates: { iso: string; label: string }[] = [];
    const refDate = getVietnamDate(mockDate);
    const closeTime = deliveryType === "pickup" ? (operatingStatus.pickupClose || "22:30") : (operatingStatus.deliveryClose || "23:00");
    const outOfSlotsToday = isTodayOutOfScheduleSlots(closeTime, refDate, operatingStatus.bufferMinutes || 90, operatingStatus.scheduleCutoff || "21:30");
    const startOffset = (!operatingStatus.canOrderNow && (operatingStatus.isAfterCutoff || operatingStatus.isAfterClose)) || outOfSlotsToday || !operatingStatus.canScheduleToday ? 1 : 0;

    for (let i = startOffset; i < startOffset + 5; i++) {
      const d = new Date(refDate);
      d.setDate(d.getDate() + i);
      const iso = toISODateString(d);
      let label = formatVietnameseDate(d, locale);
      if (i === 0) label = t("date_today", { date: label });
      else if (i === 1) label = t("date_tomorrow", { date: label });
      dates.push({ iso, label });
    }
    return dates;
  }, [operatingStatus, deliveryType, mockDate, locale, t]);

  const availableTimeSlots = useMemo(() => {
    const refDate = getVietnamDate(mockDate);
    const todayISO = toISODateString(refDate);

    const minTime = deliveryType === "pickup" ? (operatingStatus.pickupOpen || "09:00") : (operatingStatus.deliveryOpen || "10:00");
    const maxTime = deliveryType === "pickup" ? (operatingStatus.pickupClose || "22:30") : (operatingStatus.deliveryClose || "23:00");

    let filterTime: string | undefined = undefined;
    if (deliveryDate === todayISO) {
      filterTime = getEarliestPreOrderSlot(refDate, minTime, 90);
    }

    return generate15MinTimeSlots(minTime, maxTime, filterTime, deliveryType);
  }, [deliveryDate, deliveryType, operatingStatus.deliveryOpen, operatingStatus.deliveryClose, operatingStatus.pickupOpen, operatingStatus.pickupClose, mockDate]);

  // Auto-shift delivery date if current selected date is invalid or out of available list
  useEffect(() => {
    if (availableDeliveryDates.length > 0) {
      const isCurrentDateValid = availableDeliveryDates.some((d) => d.iso === deliveryDate);
      if (!isCurrentDateValid) {
        setDeliveryDate(availableDeliveryDates[0].iso);
      }
    }
  }, [availableDeliveryDates, deliveryDate]);

  useEffect(() => {
    if (availableTimeSlots.length > 0) {
      const exists = availableTimeSlots.some((s) => s.value === expectedDeliveryTime);
      if (!exists) {
        setExpectedDeliveryTime(availableTimeSlots[0].value);
      }
    } else {
      // If no slots for current deliveryDate and we have other dates available, auto switch to next date
      if (availableDeliveryDates.length > 0 && deliveryDate !== availableDeliveryDates[0].iso) {
        setDeliveryDate(availableDeliveryDates[0].iso);
      }
    }
  }, [availableTimeSlots, expectedDeliveryTime, availableDeliveryDates, deliveryDate]);

  const [itemNote] = useState("");
  const [description, setDescription] = useState("");

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const addressSectionRef = useRef<HTMLDivElement | null>(null);

  const [mapAddressValidation, setMapAddressValidation] = useState<AddressWardValidationResult | null>(null);
  const [isVerifyingAddress, setIsVerifyingAddress] = useState(false);
  const [isSubmittingCallback, setIsSubmittingCallback] = useState(false);
  const isSubmittingCallbackRef = useRef(false);
  const callbackSubmittedRef = useRef(false);
  const [callbackRequestSuccess, setCallbackRequestSuccess] = useState<string | null>(null);
  const [callbackRequestError, setCallbackRequestError] = useState<string | null>(null);
  const latestAddressVerifyKeyRef = useRef("");
  const skipVerifyKeyRef = useRef("");
  latestAddressVerifyKeyRef.current = `${deliveryType}|${isSavedAddressSelected}|${streetAddress.trim()}|${selectedWard}|${selectedWardId}|${selectedDistrict}|${selectedProvince}`;

  const hasAddressHouseNumber = useMemo(
    () => hasHouseNumberInAddress(streetAddress),
    [streetAddress]
  );

  const syncAddressValidation = useMemo(() => {
    const res = validateAddressWardMatch({
      streetAddress,
      note: description,
      selectedWard,
      selectedWardId,
      selectedDistrict,
      selectedProvince,
      availableWards,
    });
    return res;
  }, [streetAddress, description, selectedWard, selectedWardId, selectedDistrict, selectedProvince, availableWards]);

  const prevAddressKeyRef = useRef("");
  useEffect(() => {
    const currentKey = `${streetAddress}|${selectedWard}|${selectedWardId}|${selectedDistrict}|${selectedProvince}`;
    if (prevAddressKeyRef.current && prevAddressKeyRef.current !== currentKey) {
      setMapAddressValidation(null);
      setCallbackRequestSuccess(null);
      setCallbackRequestError(null);
      callbackSubmittedRef.current = false;
    }
    prevAddressKeyRef.current = currentKey;
  }, [streetAddress, selectedWard, selectedWardId, selectedDistrict, selectedProvince]);

  useEffect(() => {
    if (
      deliveryType !== "delivery" ||
      !hasAddressHouseNumber ||
      streetAddress.trim().length < 4
    ) {
      setIsVerifyingAddress(false);
      return;
    }

    if (
      skipVerifyKeyRef.current &&
      skipVerifyKeyRef.current === latestAddressVerifyKeyRef.current
    ) {
      skipVerifyKeyRef.current = "";
      setIsVerifyingAddress(false);
      return;
    }

    let cancelled = false;
    setIsVerifyingAddress(true);
    const snapshotKey = latestAddressVerifyKeyRef.current;
    const timer = setTimeout(() => {
      verifyAddressViaMapApi({
        streetAddress,
        note: description,
        selectedWard,
        selectedWardId,
        selectedDistrict,
        selectedProvince,
        availableWards,
      })
        .then((res) => {
          if (!cancelled && res && latestAddressVerifyKeyRef.current === snapshotKey) {
            setMapAddressValidation(res);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) {
            setIsVerifyingAddress(false);
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    deliveryType,
    streetAddress,
    description,
    selectedWard,
    selectedWardId,
    selectedDistrict,
    selectedProvince,
    availableWards,
    hasAddressHouseNumber,
  ]);

  const addressWardValidation = useMemo<AddressWardValidationResult>(() => {
    if (streetAddress.length > 0 && !hasAddressHouseNumber) {
      return {
        isValid: false,
        conflictType: "missing_house_number",
        verificationStatus: "missing_house_number",
        verifiedWard: null,
        isWardMatched: false,
        canOrder: false,
        requiresCallback: false,
        message: "Vui lòng nhập đầy đủ số nhà và tên đường để hệ thống xác minh địa chỉ giao hàng.",
        suggestedWard: null,
        suggestedWards: [],
      };
    }
    if (mapAddressValidation) {
      return mapAddressValidation;
    }
    const hasWardSelected = Boolean(selectedWard.trim() || selectedWardId);
    if (
      !hasWardSelected &&
      hasAddressHouseNumber &&
      !mapAddressValidation
    ) {
      return { isValid: true };
    }
    return syncAddressValidation;
  }, [
    streetAddress,
    syncAddressValidation,
    mapAddressValidation,
    selectedWard,
    selectedWardId,
    hasAddressHouseNumber,
  ]);

  const hasUnconfirmedAddressWarning =
    deliveryType === "delivery" &&
    streetAddress.length > 0 &&
    (!isVerifyingAddress || !hasAddressHouseNumber) &&
    (!addressWardValidation.isValid ||
      addressWardValidation.verificationStatus === "missing_house_number" ||
      addressWardValidation.verificationStatus === "ward_mismatch" ||
      addressWardValidation.verificationStatus === "ambiguous_multiple_wards" ||
      addressWardValidation.verificationStatus === "unverifiable" ||
      addressWardValidation.verificationStatus === "api_error");

  const hasSelectedWardTrimmed = Boolean(selectedWard.trim() || selectedWardId);
  const isDeliveryOrderBlocked =
    deliveryType === "delivery" &&
    (!isDeliverable ||
      shippingCalculationError ||
      calculatingShipping ||
      (hasSelectedWardTrimmed && !hasCalculatedFee) ||
      isVerifyingAddress ||
      hasUnconfirmedAddressWarning ||
      (streetAddress.trim().length > 0 && !hasSelectedWardTrimmed) ||
      (isSavedAddressSelected && !hasSelectedWardTrimmed) ||
      addressWardValidation.canOrder === false);

  const handleApplySuggestedWard = useCallback((suggested: WardCatalogEntry) => {
    const nextDistrict = suggested.district || "";
    prevAddressKeyRef.current = `${streetAddress}|${suggested.name}|${suggested.id}|${nextDistrict}|${selectedProvince}`;
    skipVerifyKeyRef.current = `${deliveryType}|${isSavedAddressSelected}|${streetAddress.trim()}|${suggested.name}|${suggested.id}|${nextDistrict}|${selectedProvince}`;
    setSelectedWardId(suggested.id);
    setSelectedWard(suggested.name);
    setSelectedDistrict(nextDistrict);
    setSavedAddressWardWarning(null);
    setMapAddressValidation((prev) => ({
      isValid: true,
      verificationStatus: "verified_single_ward",
      verifiedWard: suggested.name,
      isWardMatched: true,
      canOrder: true,
      requiresCallback: false,
      detectedArea: formatWardLabel(suggested.name, suggested.district),
      suggestedWard: suggested,
      suggestedWards:
        prev?.suggestedWards && prev.suggestedWards.length > 0
          ? prev.suggestedWards
          : [suggested],
    }));
    setIsVerifyingAddress(false);
    setCallbackRequestSuccess(null);
    setCallbackRequestError(null);
    callbackSubmittedRef.current = false;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next["delivery.ward"];
      delete next["delivery.address"];
      return next;
    });
  }, [deliveryType, isSavedAddressSelected, streetAddress, selectedProvince]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});

  const validatePhoneInput = (val: string): string | null => {
    const clean = val.trim().replace(/\s+/g, "");
    if (!clean) {
      return t("validation.phone_required");
    }
    const normalized = clean.startsWith("+84") ? "0" + clean.slice(3) : clean;
    const phoneRegex = /^0[35789]\d{8}$/;
    if (!phoneRegex.test(normalized)) {
      return t("validation.phone_invalid");
    }
    if (/^(\d)\1{9}$/.test(normalized)) {
      return t("validation.phone_invalid");
    }
    if (normalized === "0123456789") {
      return t("validation.phone_invalid");
    }
    return null;
  };

  const validateNameInput = (val: string): string | null => {
    const clean = val.trim();
    if (!clean) {
      return t("validation.name_required");
    }
    if (clean.length < 2) {
      return t("validation.name_min");
    }
    const nameRegex = /^[a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ\s'-]+$/u;
    if (!nameRegex.test(clean)) {
      return t("validation.name_invalid");
    }
    return null;
  };

  const validateEmailInput = (val: string): string | null => {
    const clean = val.trim();
    if (!clean) return t("validation.email_required");
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(clean)) {
      return t("validation.email_invalid");
    }
    return null;
  };

  const handleBlurField = (fieldKey: string) => {
    setTouchedFields((prev) => ({ ...prev, [fieldKey]: true }));
    let err: string | null = null;
    if (fieldKey === "customer.name") err = validateNameInput(name);
    if (fieldKey === "customer.phone") err = validatePhoneInput(phone);
    if (fieldKey === "customer.email") err = validateEmailInput(email);

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[fieldKey] = err;
      else delete next[fieldKey];
      return next;
    });
  };

  const handleRequestStoreCallback = async () => {
    if (
      isSubmittingCallbackRef.current ||
      callbackSubmittedRef.current ||
      Boolean(callbackRequestSuccess)
    ) {
      return;
    }
    setCallbackRequestError(null);
    setCallbackRequestSuccess(null);

    const nameErr = validateNameInput(name);
    const phoneErr = validatePhoneInput(phone);

    if (nameErr || phoneErr) {
      setTouchedFields((prev) => ({
        ...prev,
        "customer.name": true,
        "customer.phone": true,
      }));
      setFieldErrors((prev) => ({
        ...prev,
        ...(nameErr ? { "customer.name": nameErr } : {}),
        ...(phoneErr ? { "customer.phone": phoneErr } : {}),
      }));
      setCallbackRequestError(
        "Vui lòng nhập đầy đủ Họ và tên và Số điện thoại hợp lệ trên form Checkout trước khi gửi yêu cầu gọi lại."
      );
      if (nameErr && nameInputRef.current) {
        nameInputRef.current.focus();
        nameInputRef.current.scrollIntoView?.({ behavior: "smooth", block: "center" });
      } else if (phoneErr && phoneInputRef.current) {
        phoneInputRef.current.focus();
        phoneInputRef.current.scrollIntoView?.({ behavior: "smooth", block: "center" });
      }
      return;
    }

    isSubmittingCallbackRef.current = true;
    setIsSubmittingCallback(true);
    try {
      const callbackItems = isCartCheckout
        ? cartItems.map((item) => ({
            product_id: item.productId,
            product_code: item.productCode,
            product_name: item.title,
            quantity: item.quantity,
            price: item.unitPrice,
          }))
        : order
          ? [
              {
                product_id: order.productId,
                product_code: order.productCode,
                product_name: order.title,
                quantity,
                price: order.unitPrice,
              },
            ]
          : [];

      await submitAddressCallbackRequest({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        is_callback_request: true,
        type: "address_callback",
        address: streetAddress.trim(),
        ward: selectedWard || undefined,
        suggested_ward:
          addressWardValidation.suggestedWard?.name ||
          addressWardValidation.verifiedWard ||
          undefined,
        verification_status:
          addressWardValidation.verificationStatus || "unverifiable",
        items: callbackItems,
      });

      callbackSubmittedRef.current = true;
      const currentVnTime = getVietnamTimeString(mockDate);
      const openTime = operatingStatus.storeOpen || "09:00";
      const closeTime = operatingStatus.storeClose || "23:00";
      const isWithinOperatingHours =
        typeof configState?.operating_hours?.is_store_open === "boolean" &&
        !mockDate &&
        !(typeof window !== "undefined" && window.__MOCK_TIME__)
          ? configState.operating_hours.is_store_open
          : currentVnTime >= openTime && currentVnTime <= closeTime;
      setCallbackRequestSuccess(
        isWithinOperatingHours
          ? "Quán sẽ gọi lại sau ít phút"
          : "Quán sẽ gọi lại khi mở cửa"
      );
    } catch (err: any) {
      setCallbackRequestError(
        err?.message ||
          "Không thể gửi yêu cầu gọi lại lúc này. Vui lòng liên hệ trực tiếp Hotline."
      );
    } finally {
      isSubmittingCallbackRef.current = false;
      setIsSubmittingCallback(false);
    }
  };

  // Sau khi tạo đơn thành công → chuyển sang màn hình QR
  const [pendingOrder, setPendingOrder] = useState<OrderInitiated | null>(null);
  const [cancelToastMessage, setCancelToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cancelToastMessage) {
      const timer = setTimeout(() => setCancelToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [cancelToastMessage]);

  // Auto-remove voucher if cart subtotal drops below the minimum required price (Applies to all vouchers including Freeship)
  useEffect(() => {
    if (!appliedVoucher) return;

    if (appliedVoucher.canCombineWithPromotions === false) {
      // 1. Kiểm tra prereqPrice dựa trên originalSubtotal
      if (appliedVoucher.prereqPrice && originalSubtotal < appliedVoucher.prereqPrice) {
        pruneStoredVoucherCode(appliedVoucher.code);
        setAppliedVoucher(null);
        setVoucherSuccess(null);
        setBestDealNotice(null);
        setVoucherError(
          t("voucher_removed_min_not_met", { amount: appliedVoucher.prereqPrice.toLocaleString("vi-VN") })
        );
        return;
      }

      // 2. Tính lại voucherDiscountAmount trên originalSubtotal
      const voucherDiscountAmount = calculateVoucherDiscount(
        appliedVoucher,
        originalSubtotal,
        shipping
      );

      // 3. Nếu tổng tiền giảm của CTKM món >= voucherDiscountAmount -> rollback lại CTKM món
      // if (totalItemDiscount >= voucherDiscountAmount) {
      //   setAppliedVoucher(null);
      //   setVoucherSuccess(null);
      //   setVoucherError(null);
      //   setBestDealNotice(
      //     t("best_deal_item_better") ||
      //       "Giá ưu đãi của món đang tốt hơn voucher, hệ thống đã giữ lại mức giảm tối ưu nhất."
      //   );
      // }
    } else {
      // Với voucher cộng dồn, kiểm tra prereqPrice dựa trên saleSubtotal
      if (appliedVoucher.prereqPrice && saleSubtotal < appliedVoucher.prereqPrice) {
        pruneStoredVoucherCode(appliedVoucher.code);
        setAppliedVoucher(null);
        setVoucherSuccess(null);
        setBestDealNotice(null);
        setVoucherError(
          t("voucher_removed_min_not_met", { amount: appliedVoucher.prereqPrice.toLocaleString("vi-VN") })
        );
      }
    }
  }, [appliedVoucher, originalSubtotal, saleSubtotal, totalItemDiscount, shipping]);

  // Tự động dọn dẹp voucher/khuyến mãi và thẻ thành viên CHỈ khi người dùng đăng xuất thực sự (prevUserRef.current && !user)
  useEffect(() => {
    const isLoggingIn = Boolean(!prevUserRef.current && user);
    const isLoggingOut = Boolean(prevUserRef.current && !user);

    if (isLoggingIn) {
      setIsMemberCardSelected(true);
    }

    if (isLoggingOut) {
      const hasActivePromos = Boolean(appliedVoucher || appliedShippingVoucher || selectedCampaignIds.length > 0);
      if (hasActivePromos) {
        setAppliedVoucher(null);
        setAppliedShippingVoucher(null);
        setSelectedCampaignIds([]);
        setVoucherCode("");
        setVoucherSuccess(null);
        setVoucherError(null);
        setBestDealNotice(null);
        clearAllPromotionStorage();
      }
      setIsMemberCardSelected(false);
    }

    prevUserRef.current = user;
  }, [user, appliedVoucher, appliedShippingVoucher, selectedCampaignIds]);

  const foodVoucherDiscount = useMemo(() => {
    if (appliedVoucher?.isFreeship || appliedVoucher?.discountType === "freeship") return 0;
    return calculateVoucherDiscount(appliedVoucher, subtotal, shipping);
  }, [appliedVoucher, subtotal, shipping]);

  const shippingVoucherDiscount = useMemo(() => {
    const shipVoucher = appliedShippingVoucher || (appliedVoucher && (appliedVoucher.isFreeship || appliedVoucher.discountType === "freeship") ? appliedVoucher : null);
    return calculateVoucherDiscount(shipVoucher, subtotal, shipping);
  }, [appliedShippingVoucher, appliedVoucher, subtotal, shipping]);

  const effectiveShippingFee =
    (isCartCheckout && cartItems.length === 0) ||
    deliveryType !== "delivery" ||
    !hasSelectedWard ||
    !isDeliverable
      ? 0
      : Math.max(0, shipping - shippingVoucherDiscount);
  const voucherDiscount = foodVoucherDiscount + shippingVoucherDiscount;

  // Member Tier Discount - Tự động áp dụng chiết khấu hạng thành viên / Mừng lên hạng trên các món nguyên giá
  const memberTier = useMemo(() => (user ? getMemberTier(user) : getMemberTier(0)), [user]);

  const memberDiscountLabel = useMemo(() => {
    if (!user || memberTier.discountPercent <= 0) return "";
    const isDiamond = memberTier.tier === "diamond";
    const isGold = memberTier.tier === "gold";
    const tierName = isDiamond ? (tVoucher("tier_diamond") || "Kim Cương") : isGold ? (tVoucher("tier_gold") || "Vàng") : memberTier.name;
    if (memberTier.isUpgradeCelebration) {
      return (
        t("cost_summary.member_upgrade_label", {
          tier: tierName,
          percent: memberTier.discountPercent,
        }) || memberTier.label
      );
    }
    return (
      t("cost_summary.member_discount_label", {
        tier: tierName,
        percent: memberTier.discountPercent,
      }) || memberTier.label
    );
  }, [user, memberTier, t, tVoucher]);

  const effectiveShippingFeeForTotal =
    hasUnconfirmedAddressWarning || shippingCalculationError ? 0 : effectiveShippingFee;

  const total = (isCartCheckout && cartItems.length === 0) ? 0 : Math.max(0, displaySubtotal - foodVoucherDiscount - autoOrderDiscountAmount - memberDiscount + effectiveShippingFeeForTotal);

  const validateVoucherMutexLock = useCallback((voucherCandidate: {
    discount_type?: string;
    is_freeship?: boolean;
    can_combine_with_promotions?: boolean;
    can_combine_with_freeship?: boolean;
    code?: string;
  }): { allowed: boolean; message?: string } => {
    const activeCampaigns = appliedCartPromotions;

    const isShip = isShipVoucher({
      code: voucherCandidate.code || "",
      discount_type: voucherCandidate.discount_type,
      is_freeship: voucherCandidate.is_freeship,
    });

    // a) Nếu !Boolean(voucherCandidate.can_combine_with_promotions) VÀ activeCampaigns.length > 0 (M2 / M4):
    if (!Boolean(voucherCandidate.can_combine_with_promotions) && activeCampaigns.length > 0) {
      return {
        allowed: false,
        message: t("mutex_voucher_blocks_all_promotions"),
      };
    }

    // b) M2: Voucher món (!isShip) <-> Campaign (2 chiều !(Flag_A && Flag_B)):
    if (!isShip) {
      const blockedCamp = activeCampaigns.find(
        (c) => !(Boolean(c.can_combine_with_promotions) && Boolean(voucherCandidate.can_combine_with_promotions))
      );
      if (blockedCamp) {
        return {
          allowed: false,
          message: t("mutex_campaign_blocks_food_voucher", { name: blockedCamp?.name || t("mutex_default_campaign_name") }),
        };
      }
    }

    // c) M4: Voucher ship (isShip) <-> Campaign (2 chiều !(Flag_A && Flag_B)):
    if (isShip) {
      const blockedCamp = activeCampaigns.find(
        (c) => !(Boolean(c.can_combine_with_freeship) && Boolean(voucherCandidate.can_combine_with_promotions))
      );
      if (blockedCamp) {
        return {
          allowed: false,
          message: t("mutex_campaign_blocks_ship_voucher"),
        };
      }
    }

    // d) M7: Voucher ship (isShip) <-> appliedVoucher (voucher món đang áp) (2 chiều !(Flag_A && Flag_B)):
    if (
      isShip &&
      appliedVoucher &&
      !appliedVoucher.isFreeship &&
      appliedVoucher.discountType !== "freeship" &&
      !(Boolean(appliedVoucher.canCombineWithFreeship) && Boolean(voucherCandidate.can_combine_with_promotions))
    ) {
      return {
        allowed: false,
        message: tVoucher("order_voucher_no_freeship"),
      };
    }

    // e) M7: Voucher món (!isShip) <-> appliedShippingVoucher (2 chiều !(Flag_A && Flag_B)):
    if (
      !isShip &&
      appliedShippingVoucher &&
      !(Boolean(voucherCandidate.can_combine_with_freeship) && Boolean(appliedShippingVoucher.canCombineWithPromotions))
    ) {
      return {
        allowed: false,
        message: t("mutex_food_voucher_blocks_ship_voucher"),
      };
    }

    return { allowed: true };
  }, [appliedCartPromotions, appliedVoucher, appliedShippingVoucher, t, tVoucher]);

  const handleApplyVoucher = async (codeOverride?: string, isAuto = false) => {
    const code = (typeof codeOverride === "string" ? codeOverride : voucherCode).trim().toUpperCase();
    if (!code) {
      setVoucherError(t("validation.voucher_input_required"));
      setVoucherSuccess(null);
      setBestDealNotice(null);
      return;
    }

    setIsAutoVoucherApplied(isAuto);
    setVoucherCode(code);
    setValidatingVoucher(true);
    setVoucherError(null);
    setVoucherSuccess(null);
    setBestDealNotice(null);

    const isG1BlockingFreeship = Boolean(
      cartCampaignG1 && cartCampaignG1.can_combine_with_freeship === false
    );

    const isOrderAutoFreeship = !isG1BlockingFreeship && Boolean(
      (deliveryType === "delivery" && isFreeship && shippingFee === 0) ||
      (deliveryType === "delivery" &&
        shippingSettings?.is_min_amount_enabled &&
        shippingSettings?.min_order_amount &&
        subtotal >= shippingSettings.min_order_amount &&
        (shippingSettings.shipping_discount_type === "free" || !shippingSettings.shipping_discount_type || (shippingSettings.shipping_discount_value ?? 0) >= originalFee))
    );

    const isCodeFreeship = isShipVoucher({ code });

    if (isOrderAutoFreeship && isCodeFreeship) {
      const friendlyMsg = tVoucher("auto_freeship_friendly_tip");
      setBestDealNotice(friendlyMsg);
      setVoucherError(null);
      setVoucherSuccess(null);
      setAppliedVoucher(null);
      setValidatingVoucher(false);
      return;
    }

    if (appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.canCombineWithFreeship === false && isCodeFreeship) {
      const msg = tVoucher("order_voucher_no_freeship");
      setVoucherError(msg);
      setBestDealNotice(null);
      setVoucherSuccess(null);
      setValidatingVoucher(false);
      return;
    }

    try {
      const res = await validateVoucher(
        code,
        originalSubtotal,
        shipping,
        false,
        0,
        phone || user?.phone || undefined,
        token || undefined,
        isOrderAutoFreeship
      );
      if (res.valid && res.voucher) {
        const lockCheck = validateVoucherMutexLock(res.voucher);
        if (!lockCheck.allowed) {
          setVoucherError(lockCheck.message || tVoucher("mutex_selected_promotions"));
          setVoucherSuccess(null);
          setBestDealNotice(null);
          setValidatingVoucher(false);
          return false;
        }
        const isCandidateFreeship = isShipVoucher({
          code: res.voucher.code,
          discount_type: res.voucher.discount_type,
          is_freeship: res.voucher.is_freeship,
        });

        if (isOrderAutoFreeship && isCandidateFreeship) {
          const friendlyMsg = tVoucher("auto_freeship_friendly_tip");
          setBestDealNotice(friendlyMsg);
          setVoucherError(null);
          setVoucherSuccess(null);
          setAppliedVoucher(null);
          return;
        }

        if (appliedVoucher && !appliedVoucher.isFreeship && appliedVoucher.canCombineWithFreeship === false && isCandidateFreeship) {
          const msg = tVoucher("order_voucher_no_freeship");
          setVoucherError(msg);
          setBestDealNotice(null);
          setVoucherSuccess(null);
          return;
        }

        const canCombine = res.voucher.can_combine_with_promotions !== false;

        if (!canCombine) {
          // 1. Điều kiện tối thiểu của voucher (prereqPrice) được xét dựa trên originalSubtotal
          const prereqPrice = Number(res.voucher.prereq_price || 0);
          if (prereqPrice > 0 && originalSubtotal < prereqPrice) {
            const msg = res.voucher.code.toUpperCase() === "WSBCT50K"
              ? t("voucher_min_order_for_code", { amount: prereqPrice.toLocaleString("vi-VN"), code: res.voucher.code })
              : tVoucher("min_spend_not_met", { amount: prereqPrice.toLocaleString("vi-VN") });
            setVoucherError(msg);
            setAppliedVoucher(null);
            throw new Error(msg);
          }

          // 2. Tính tiền giảm của voucher dựa trên originalSubtotal: voucherDiscountAmount
          const voucherCandidate = {
            id: res.voucher.id,
            code: res.voucher.code,
            short_name: res.voucher.short_name,
            value: res.voucher.value,
            discountType: res.voucher.discount_type,
            maxDiscount: res.voucher.max_discount,
            prereqPrice: res.voucher.prereq_price,
            isFreeship: res.voucher.is_freeship,
          };
          const voucherDiscountAmount = calculateVoucherDiscount(
            voucherCandidate,
            originalSubtotal,
            shipping
          );

          // 3. So sánh:
          // if (totalItemDiscount >= voucherDiscountAmount) {
          //   // totalItemDiscount >= voucherDiscountAmount (CTKM món đang tốt hơn):
          //   // -> Giữ nguyên CTKM món (không áp trừ voucher).
          //   // -> Hiển thị thông báo (toast/alert text, dùng text-secondary)
          //   setAppliedVoucher(null);
          //   setVoucherSuccess(null);
          //   setVoucherError(null);
          //   const notice =
          //     t("best_deal_item_better") ||
          //     "Giá ưu đãi của món đang tốt hơn voucher, hệ thống đã giữ lại mức giảm tối ưu nhất.";
          //   setBestDealNotice(notice);
          //   return false;
          // }

          // voucherDiscountAmount > totalItemDiscount (Voucher hời hơn):
          // -> Áp dụng voucher!
          // -> Tạm tính chuyển sang tính theo originalSubtotal (các món hiển thị giá gốc).
          // -> Giảm trừ tiền theo voucherDiscountAmount.
          const candidateData = {
            id: res.voucher.id,
            code: res.voucher.code,
            short_name: res.voucher.short_name,
            value: res.voucher.value,
            discountType: res.voucher.discount_type,
            maxDiscount: res.voucher.max_discount,
            campaignId: res.voucher.campaign_id,
            prereqPrice: res.voucher.prereq_price,
            isFreeship: res.voucher.is_freeship,
            canCombineWithPromotions: false,
            canCombineWithFreeship: res.voucher.can_combine_with_freeship,
            discountAmount: voucherDiscountAmount,
          };
          if (isCandidateFreeship) {
            setAppliedShippingVoucher(candidateData);
            if (appliedVoucher?.isFreeship || appliedVoucher?.discountType === "freeship") {
              setAppliedVoucher(null);
            }
          } else {
            setAppliedVoucher(candidateData);
            if (appliedShippingVoucher && res.voucher.can_combine_with_freeship === false) {
              setAppliedShippingVoucher(null);
            }
          }
          setVoucherSuccess(res.message || t("voucher_apply_success"));
          setBestDealNotice(null);
          const codesToStore = isCandidateFreeship
            ? [appliedVoucher && !appliedVoucher.isFreeship ? appliedVoucher.code : null, res.voucher.code].filter(Boolean) as string[]
            : [res.voucher.code, appliedShippingVoucher?.code].filter(Boolean) as string[];
          setStoredVoucherCodes(codesToStore);
          return true;
        } else {
          // can_combine_with_promotions === true
          const prereqPrice = Number(res.voucher.prereq_price || 0);
          if (prereqPrice > 0 && saleSubtotal < prereqPrice) {
            const msg = res.voucher.code.toUpperCase() === "WSBCT50K"
              ? t("voucher_min_order_for_code", { amount: prereqPrice.toLocaleString("vi-VN"), code: res.voucher.code })
              : tVoucher("min_spend_not_met", { amount: prereqPrice.toLocaleString("vi-VN") });
            setVoucherError(msg);
            setAppliedVoucher(null);
            throw new Error(msg);
          }

          const voucherCandidate = {
            id: res.voucher.id,
            code: res.voucher.code,
            short_name: res.voucher.short_name,
            value: res.voucher.value,
            discountType: res.voucher.discount_type,
            maxDiscount: res.voucher.max_discount,
            prereqPrice: res.voucher.prereq_price,
            isFreeship: res.voucher.is_freeship,
          };
          const voucherDiscountAmount = calculateVoucherDiscount(
            voucherCandidate,
            saleSubtotal,
            shipping
          );

          const candidateData = {
            id: res.voucher.id,
            code: res.voucher.code,
            short_name: res.voucher.short_name,
            value: res.voucher.value,
            discountType: res.voucher.discount_type,
            maxDiscount: res.voucher.max_discount,
            campaignId: res.voucher.campaign_id,
            prereqPrice: res.voucher.prereq_price,
            isFreeship: res.voucher.is_freeship,
            canCombineWithPromotions: true,
            canCombineWithFreeship: res.voucher.can_combine_with_freeship,
            discountAmount: voucherDiscountAmount,
          };
          if (isCandidateFreeship) {
            setAppliedShippingVoucher(candidateData);
            if (appliedVoucher?.isFreeship || appliedVoucher?.discountType === "freeship") {
              setAppliedVoucher(null);
            }
          } else {
            setAppliedVoucher(candidateData);
            if (appliedShippingVoucher && res.voucher.can_combine_with_freeship === false) {
              setAppliedShippingVoucher(null);
            }
          }
          setVoucherSuccess(res.message || t("voucher_apply_success"));
          setBestDealNotice(null);
          const codesToStore = isCandidateFreeship
            ? [appliedVoucher && !appliedVoucher.isFreeship ? appliedVoucher.code : null, res.voucher.code].filter(Boolean) as string[]
            : [res.voucher.code, appliedShippingVoucher?.code].filter(Boolean) as string[];
          setStoredVoucherCodes(codesToStore);
          return true;
        }
      } else {
        if (
          res.message?.includes("Freeship tự động") ||
          res.message?.includes("freeship tự động") ||
          res.message?.includes("miễn phí vận chuyển tự động")
        ) {
          const friendlyMsg = tVoucher("auto_freeship_friendly_tip");
          setBestDealNotice(friendlyMsg);
          setVoucherError(null);
          setVoucherSuccess(null);
          setAppliedVoucher(null);
          throw new Error(friendlyMsg);
        }
        setVoucherError(res.message);
        setAppliedVoucher(null);
        setBestDealNotice(null);
        throw new Error(res.message);
      }
    } catch (err: any) {
      const msg = err?.message || t("voucher_validate_failed");
      if (
        msg.includes("Freeship tự động") ||
        msg.includes("freeship tự động") ||
        msg.includes("miễn phí vận chuyển tự động")
      ) {
        setBestDealNotice(
          tVoucher("auto_freeship_friendly_tip")
        );
        setVoucherError(null);
      } else {
        setVoucherError(msg);
        setBestDealNotice(null);
      }
      setAppliedVoucher(null);
      throw new Error(msg);
    } finally {
      setValidatingVoucher(false);
    }
  };

  const handleRemoveVoucher = useCallback(() => {
    setAppliedVoucher(null);
    setAppliedShippingVoucher(null);
    setVoucherCode("");
    setVoucherSuccess(null);
    setVoucherError(null);
    setBestDealNotice(null);
    setIsAutoVoucherApplied(false);
    setStoredVoucherCodes([]);
  }, []);

  const handleRemoveCampaign = useCallback(() => {
    setSelectedCampaignIds([]);
    setStoredCampaignIds([]);
  }, []);

  const handleClearAllPromotions = useCallback(() => {
    handleRemoveVoucher();
    handleRemoveCampaign();
    setIsMemberCardSelected(false);
  }, [handleRemoveVoucher, handleRemoveCampaign]);

  const handleRemovePromotionFromBar = useCallback(() => {
    const hasVouchers = Boolean(appliedVoucher || appliedShippingVoucher);
    const hasCampaigns = selectedCampaignIds.length > 0;
    const isExclusiveVoucher = Boolean(
      appliedVoucher?.canCombineWithPromotions === false ||
      appliedShippingVoucher?.canCombineWithPromotions === false
    );
    if (isExclusiveVoucher) {
      handleRemoveVoucher();
    } else if (hasVouchers && hasCampaigns) {
      handleClearAllPromotions();
    } else if (hasVouchers) {
      handleRemoveVoucher();
    } else if (hasCampaigns) {
      handleRemoveCampaign();
    } else if (isMemberCardSelected) {
      setIsMemberCardSelected(false);
    } else {
      handleClearAllPromotions();
    }
  }, [appliedVoucher, appliedShippingVoucher, selectedCampaignIds, isMemberCardSelected, handleClearAllPromotions, handleRemoveVoucher, handleRemoveCampaign]);

  const handleApplyVouchers = async (codes: string[]) => {
    if (!codes || codes.length === 0) {
      handleRemoveVoucher();
      return;
    }
    setValidatingVoucher(true);
    setVoucherError(null);
    setVoucherSuccess(null);
    setBestDealNotice(null);
    try {
      let nextFood = null;
      let nextShip = null;
      let validationError: string | null = null;
      for (const rawCode of codes) {
        const c = rawCode.trim().toUpperCase();
        const res = await validateVoucher(
          c,
          originalSubtotal,
          shipping,
          false,
          0,
          phone || user?.phone || undefined,
          token || undefined,
          false
        );
        if (res.valid && res.voucher) {
          const isCandidateFreeship = isShipVoucher({
            code: c,
            discount_type: res.voucher.discount_type,
            is_freeship: res.voucher.is_freeship,
          });
          const canCombine = res.voucher.can_combine_with_promotions !== false;
          const subtotalForCalc = canCombine ? saleSubtotal : originalSubtotal;
          const candidate = {
            id: res.voucher.id,
            code: res.voucher.code,
            short_name: res.voucher.short_name,
            value: res.voucher.value,
            discountType: res.voucher.discount_type,
            maxDiscount: res.voucher.max_discount,
            campaignId: res.voucher.campaign_id,
            prereqPrice: res.voucher.prereq_price,
            isFreeship: res.voucher.is_freeship,
            canCombineWithPromotions: canCombine,
            canCombineWithFreeship: res.voucher.can_combine_with_freeship,
            discountAmount: calculateVoucherDiscount(
              {
                id: res.voucher.id,
                code: res.voucher.code,
                short_name: res.voucher.short_name,
                value: res.voucher.value,
                discountType: res.voucher.discount_type,
                maxDiscount: res.voucher.max_discount,
                prereqPrice: res.voucher.prereq_price,
                isFreeship: res.voucher.is_freeship,
              },
              subtotalForCalc,
              shipping
            ),
          };
          const prereqPrice = Number(res.voucher.prereq_price || 0);
          if (prereqPrice > 0 && subtotalForCalc < prereqPrice) {
            validationError = res.voucher.code.toUpperCase() === "WSBCT50K"
              ? t("voucher_min_order_for_code", { amount: prereqPrice.toLocaleString("vi-VN"), code: res.voucher.code })
              : tVoucher("min_spend_not_met", { amount: prereqPrice.toLocaleString("vi-VN") });
          } else {
            if (isCandidateFreeship) nextShip = candidate;
            else nextFood = candidate;
          }
        } else {
          validationError = res.message || t("voucher_invalid");
        }
      }
      setAppliedVoucher(nextFood);
      setAppliedShippingVoucher(nextShip);
      const appliedCount = (nextFood ? 1 : 0) + (nextShip ? 1 : 0);
      if (appliedCount > 0) {
        setVoucherCode([nextFood?.code, nextShip?.code].filter(Boolean).join(", "));
        setVoucherSuccess(tVoucher("applied_vouchers_success_count", { count: appliedCount }));
        setIsVoucherModalOpen(false);
        const appliedCodes = [nextFood?.code, nextShip?.code].filter(Boolean) as string[];
        setStoredVoucherCodes(appliedCodes);
      } else {
        handleRemoveVoucher();
        if (validationError) {
          setVoucherError(validationError);
        }
        setIsVoucherModalOpen(false);
      }
    } catch (err: any) {
      setVoucherError(err?.message || t("voucher_apply_failed"));
    } finally {
      setValidatingVoucher(false);
    }
  };

  const modalAppliedVoucherCodes = useMemo(
    () => [appliedVoucher?.code, appliedShippingVoucher?.code].filter(Boolean) as string[],
    [appliedVoucher?.code, appliedShippingVoucher?.code]
  );

  const handleApplyVoucherFromModal = useCallback((code: string) => {
    return handleApplyVoucher(code, false);
  }, [handleApplyVoucher]);

  const handleAddPrivateVoucherFromModal = useCallback((v: PublicVoucherItem) => {
    setSessionPrivateVouchers((prev) =>
      prev.some((x) => x.code === v.code) ? prev : [...prev, v]
    );
  }, []);

  const hasLoadedStoredPromotionsRef = useRef(false);
  useEffect(() => {
    if (hasLoadedStoredPromotionsRef.current) return;
    const storedCamps = getStoredCampaignIds();
    if (storedCamps.length > 0) {
      setSelectedCampaignIds(storedCamps);
    }

    if (originalSubtotal > 0) {
      const storedVouchers = getStoredVoucherCodes();
      if (storedVouchers.length > 0) {
        hasLoadedStoredPromotionsRef.current = true;
        handleApplyVouchers(storedVouchers).catch(() => { });
        return;
      }
      hasLoadedStoredPromotionsRef.current = true;
    }
  }, [originalSubtotal]);

  // Address concatenation
  const finalAddress = useMemo(() => {
    if (deliveryType === "pickup") {
      const branch = config.branches?.find((b) => b.id === selectedBranchId);
      return branch
        ? `Nhận tại chi nhánh: ${branch.branchName} - Địa chỉ: ${branch.address}`
        : "Nhận tại chi nhánh Cô Thảo";
    }
    if (
      isSavedAddressSelected &&
      selectedSavedAddress?.full_address &&
      (!selectedSavedAddress.ward ||
        cleanAdministrativeUnitName(selectedWard).toLowerCase() ===
          cleanAdministrativeUnitName(selectedSavedAddress.ward).toLowerCase())
    ) {
      return cleanDuplicateAddressParts(selectedSavedAddress.full_address);
    }
    return buildDeliveryAddress(
      streetAddress,
      selectedWard,
      selectedDistrict,
      selectedProvince
    );
  }, [
    deliveryType,
    selectedBranchId,
    streetAddress,
    selectedWard,
    selectedDistrict,
    selectedProvince,
    config.branches,
    isSavedAddressSelected,
    selectedSavedAddress,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setFieldErrors({});

    const opCheck = checkOperatingHours(config?.operating_hours, undefined, deliveryType);

    if (isCartCheckout && cartItems.length === 0) {
      setError(t("empty"));
      setLoading(false);
      return;
    }

    if (isCartCheckout && isOutOfStockOverall) {
      setError(t("oos_warning"));
      setLoading(false);
      return;
    }

    // Mark fields as touched upon submit
    setTouchedFields({
      "customer.name": true,
      "customer.phone": true,
      "customer.email": true,
      "delivery.ward": true,
      "delivery.address": true,
    });

    const errs: Record<string, string> = {};

    const nameErr = validateNameInput(name);
    if (nameErr) errs["customer.name"] = nameErr;

    const phoneErr = validatePhoneInput(phone);
    if (phoneErr) errs["customer.phone"] = phoneErr;

    const emailErr = validateEmailInput(email);
    if (emailErr) errs["customer.email"] = emailErr;

    // Validate delivery inputs for both saved & manual addresses (Mục 6 & 7 + H07: bắt buộc đã chọn phường, xác minh verified_single_ward + khớp phường + có phí ship hợp lệ)
    if (deliveryType === "delivery") {
      if (!selectedWard.trim() && !selectedWardId) {
        errs["delivery.ward"] = t("validation.ward_required");
      }
      const effectiveStreet = streetAddress.trim();
      if (!effectiveStreet) {
        errs["delivery.address"] = t("validation.address_required");
      } else if (!hasHouseNumberInAddress(effectiveStreet)) {
        errs["delivery.address"] =
          "Vui lòng nhập đầy đủ số nhà và tên đường để hệ thống xác minh địa chỉ giao hàng.";
      } else {
        let activeValidation = addressWardValidation;
        if (isVerifyingAddress || !mapAddressValidation) {
          try {
            setIsVerifyingAddress(true);
            const liveRes = await verifyAddressViaMapApi({
              streetAddress: effectiveStreet,
              note: description,
              selectedWard,
              selectedWardId,
              selectedDistrict,
              selectedProvince,
              availableWards,
            });
            setMapAddressValidation(liveRes);
            activeValidation = liveRes;
          } finally {
            setIsVerifyingAddress(false);
          }
        }

        if (
          !activeValidation.isValid ||
          activeValidation.verificationStatus !== "verified_single_ward" ||
          (Boolean(selectedWard.trim() || selectedWardId) &&
            activeValidation.isWardMatched === false)
        ) {
          errs["delivery.address"] =
            activeValidation.message ||
            "Hệ thống chưa thể xác minh chính xác Phường/Xã cho địa chỉ này. Vui lòng kiểm tra lại số nhà, tên đường hoặc bấm \"Yêu cầu cửa hàng gọi lại\".";
        } else if (
          calculatingShipping ||
          shippingCalculationError ||
          !isDeliverable ||
          !hasCalculatedFee ||
          shippingFee === null
        ) {
          errs["delivery.address"] =
            shippingMessage || t("shipping_calculation_failed");
        }
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError(t("validation.form_incomplete"));
      if (errs["delivery.address"] || errs["delivery.ward"]) {
        addressSectionRef.current?.scrollIntoView?.({
          behavior: "smooth",
          block: "center",
        });
      }
      setLoading(false);
      return;
    }

    const idempotencyKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${isCartCheckout ? "cart" : order?.productId}`;

    let expectedDeliveryISO: string | undefined = undefined;
    if (deliveryType === "delivery" && (deliverySchedule === "schedule" || !opCheck.canOrderNow)) {
      const minAllowed = opCheck.deliveryOpen || "10:00";
      const maxAllowed = opCheck.deliveryClose || "23:00";

      if (!expectedDeliveryTime) {
        const msg = t("validation.delivery_time_required", { min: minAllowed, max: maxAllowed });
        setFieldErrors((prev) => ({ ...prev, "delivery.expected_delivery": msg }));
        setLoading(false);
        return;
      }
      if (expectedDeliveryTime < minAllowed || expectedDeliveryTime > maxAllowed) {
        const msg = t("validation.delivery_time_out_of_range", { min: minAllowed, max: maxAllowed });
        setFieldErrors((prev) => ({ ...prev, "delivery.expected_delivery": msg }));
        setLoading(false);
        return;
      }

      const [eH, eM] = expectedDeliveryTime.split(":").map(Number);
      if (eM % 15 !== 0) {
        const msg = t("validation.delivery_time_step");
        setFieldErrors((prev) => ({ ...prev, "delivery.expected_delivery": msg }));
        setLoading(false);
        return;
      }

      const refDate = getVietnamDate();
      const todayISO = toISODateString(refDate);
      if (deliveryDate === todayISO) {
        const curTime = getVietnamTimeString(refDate);
        if (curTime > (opCheck.scheduleCutoff || "21:30")) {
          const msg = t("validation.schedule_cutoff_passed", { cutoff: opCheck.scheduleCutoff || "21:30" });
          setFieldErrors((prev) => ({ ...prev, "delivery.expected_delivery": msg }));
          setLoading(false);
          return;
        }

        const curH = refDate.getHours();
        const curM = refDate.getMinutes();
        const minBufferM = curH * 60 + curM + 90;
        const selectedM = eH * 60 + eM;
        if (selectedM < minBufferM) {
          const msg = t("validation.preorder_min_buffer", { minutes: 90 });
          setFieldErrors((prev) => ({ ...prev, "delivery.expected_delivery": msg }));
          setLoading(false);
          return;
        }
      }
      try {
        const [hoursStr, minutesStr] = expectedDeliveryTime.split(":");
        const hours = parseInt(hoursStr || "10", 10);
        const minutes = parseInt(minutesStr || "00", 10);

        const targetDateStr = deliveryDate || opCheck.defaultDate;
        const [y, m, d] = targetDateStr.split("-").map((s) => parseInt(s, 10));
        const pad = (n: number) => n.toString().padStart(2, "0");
        expectedDeliveryISO = `${y}-${pad(m)}-${pad(d)}T${pad(hours)}:${pad(minutes)}:00+07:00`;
      } catch (err) {
        expectedDeliveryISO = undefined;
      }
    }

    const activeSamePriceCampaignIds = !isBestDealVoucherApplied
      ? activeSamePricePromos.map((p) => Number(p.id))
      : [];

    const appliedCampaignIds = !isBestDealVoucherApplied
      ? Array.from(
          new Set(
            [
              ...appliedCartPromotions.map((p) => Number(p.id)),
              ...activeSamePriceCampaignIds,
            ].filter((id) => Number.isFinite(id) && id > 0)
          )
        )
      : [];

    try {
      const result = await createOrder({
        idempotency_key: idempotencyKey,
        customer: {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
        },
        delivery_type: deliveryType,
        delivery:
          deliveryType === "delivery"
            ? {
              receiver: name.trim(),
              contact_number: phone.trim(),
              address: finalAddress,
              price: shippingFee,
              expected_delivery: expectedDeliveryISO,
              province: selectedProvince,
              district: selectedDistrict,
              ward: selectedWard,
              ward_id: selectedWardId || undefined,
            }
            : null,
        items: isCartCheckout
          ? [
            ...cartItems.map((item) => ({
              product_id: item.productId,
              product_code: item.productCode,
              product_name: item.title,
              quantity: item.quantity,
              price: isBestDealVoucherApplied
                ? ((item.originalPrice && item.originalPrice > item.unitPrice) ? item.originalPrice : item.unitPrice)
                : item.unitPrice,
              original_price: item.originalPrice ?? undefined,
              discount: 0,
              note: (item as any).note?.trim() || undefined,
            })),
            ...(selectedOrderGiftItem
              ? [
                {
                  product_id: selectedOrderGiftItem.product_id,
                  product_code: selectedOrderGiftItem.product_code,
                  kiotviet_id: selectedOrderGiftItem.kiotviet_id || undefined,
                  product_name: `[QUÀ TẶNG] ${selectedOrderGiftItem.product_name}`,
                  quantity: 1,
                  price: selectedOrderGiftItem.campaign_price > 0 ? selectedOrderGiftItem.campaign_price : 0,
                  discount: 0,
                  is_gift: true,
                  note: `Quà tặng đơn hàng (${eligibleOrderGiftPromo?.name || "Chiến dịch"})`,
                },
              ]
              : []),
            ...(activeBuyXGetYItems.map(({ promo, item, tag }) => {
              const isGift = Boolean(item.is_free || item.campaign_price === 0);
              return {
                product_id: item.product_id,
                product_variant_id: item.product_variant_id || undefined,
                product_code: item.product_code,
                kiotviet_id: item.kiotviet_id || undefined,
                product_name: `[ƯU ĐÃI COMBO] ${item.product_name}`,
                quantity: 1,
                price: isGift ? 0 : item.campaign_price,
                discount: 0,
                is_gift: isGift,
                note: `${tag} (${promo.name})`,
              };
            })),
          ]
          : order
            ? [
              {
                product_id: order.productId,
                product_code: order.productCode,
                product_name: order.title,
                quantity,
                price: isBestDealVoucherApplied
                  ? ((order.originalPrice && order.originalPrice > order.unitPrice) ? order.originalPrice : order.unitPrice)
                  : order.unitPrice,
                original_price: order.originalPrice ?? undefined,
                discount: 0,
                note: itemNote.trim() || undefined,
              },
              ...(selectedOrderGiftItem
                ? [
                  {
                    product_id: selectedOrderGiftItem.product_id,
                    product_code: selectedOrderGiftItem.product_code,
                    kiotviet_id: selectedOrderGiftItem.kiotviet_id || undefined,
                    product_name: `[QUÀ TẶNG] ${selectedOrderGiftItem.product_name}`,
                    quantity: 1,
                    price: selectedOrderGiftItem.campaign_price > 0 ? selectedOrderGiftItem.campaign_price : 0,
                    discount: 0,
                    is_gift: true,
                    note: `Quà tặng đơn hàng (${eligibleOrderGiftPromo?.name || "Chiến dịch"})`,
                  },
                ]
                : []),
              ...activeBuyXGetYItems.map(({ promo, item, tag }) => {
                const isGift = Boolean(item.is_free || item.campaign_price === 0);
                return {
                  product_id: item.product_id,
                  product_variant_id: item.product_variant_id || undefined,
                  product_code: item.product_code,
                  kiotviet_id: item.kiotviet_id || undefined,
                  product_name: `[ƯU ĐÃI COMBO] ${item.product_name}`,
                  quantity: 1,
                  price: isGift ? 0 : item.campaign_price,
                  discount: 0,
                  is_gift: isGift,
                  note: `${tag} (${promo?.name || "Chiến dịch"})`,
                };
              }),
            ]
            : [],
        discount: voucherDiscount + autoOrderDiscountAmount + memberDiscount,
        member_discount: memberDiscount,
        description: description.trim() || undefined,
        is_apply_voucher: !!(appliedVoucher || appliedShippingVoucher),
        voucher_code: appliedVoucher ? appliedVoucher.code : undefined,
        shipping_voucher_code: appliedShippingVoucher ? appliedShippingVoucher.code : (appliedVoucher?.isFreeship ? appliedVoucher.code : undefined),
        applied_deal_type: isBestDealVoucherApplied ? "voucher" : undefined,
        campaign_id: (!isBestDealVoucherApplied && cartCampaignG1?.can_combine_with_freeship === false && Number(cartCampaignG1.id) > 0)
          ? Number(cartCampaignG1.id)
          : (appliedCampaignIds.length > 0 ? appliedCampaignIds[0] : undefined),
        campaign_ids: appliedCampaignIds.length > 0 ? appliedCampaignIds : undefined,
        voucher: appliedVoucher
          ? {
            voucher_id: appliedVoucher.id,
            campaign_id: appliedVoucher.campaignId,
            amount: appliedVoucher.value,
            can_combine_with_freeship: appliedVoucher.canCombineWithFreeship,
          }
          : null,
        shipping_voucher: (appliedShippingVoucher || (appliedVoucher?.isFreeship ? appliedVoucher : null))
          ? {
            voucher_id: (appliedShippingVoucher || appliedVoucher)?.id,
            amount: (appliedShippingVoucher || appliedVoucher)?.value,
          }
          : undefined,
        payment_method: paymentMethod, // CASH (COD) or TRANSFER (SePay)
        branch_id: selectedBranchId,
      });

      if (isCartCheckout) {
        clearCart();
      }

      // Reset sạch state khuyến mãi và xóa toàn bộ localStorage promotion keys
      clearAllPromotionStorage();
      setAppliedVoucher(null);
      setAppliedShippingVoucher(null);
      setSelectedCampaignIds([]);
      setVoucherCode("");
      setVoucherSuccess(null);
      setVoucherError(null);
      setBestDealNotice(null);

      // Tự động lưu địa chỉ mới vào Danh sách địa chỉ nếu khách hàng chọn checkbox
      if (user && saveToAddressBook && (!selectedAddressId || selectedAddressId === "new") && streetAddress.trim() && selectedWard.trim()) {
        const full_addr = buildDeliveryAddress(streetAddress, selectedWard, selectedDistrict, selectedProvince);
        createCustomerAddressApi({
          recipient_name: name.trim() || user.name,
          phone: phone.trim() || user.phone || "",
          province: selectedProvince,
          district: selectedDistrict,
          ward: selectedWard,
          ward_id: selectedWardId || null,
          street_address: streetAddress.trim(),
          full_address: full_addr,
          is_default: customerAddresses.length === 0,
        }).catch((err) => {
          console.warn("Could not auto-save address to address book:", err);
        });
      }

      if (paymentMethod === "COD") {
        // COD order is immediately synced. Go directly to success screen via safe hard redirect!
        const orderCode = result.data.order_code;
        const customerPhone = phone.trim();
        const successPath = locale === "en" ? "/en/order-success" : "/dat-hang-thanh-cong";
        const targetUrl = `${successPath}?code=${encodeURIComponent(orderCode)}&phone=${encodeURIComponent(customerPhone)}`;
        window.location.href = targetUrl;
      } else {
        // Bank transfer: Show SePay QR Code Screen
        setPendingOrder(result.data);
      }
    } catch (err: unknown) {
      const fallbackErrorMessage = t("submit_error_generic");

      if (err instanceof OrderApiError) {
        const displayMessage =
          err.message && !isTechnicalErrorMessage(err.message)
            ? err.message
            : fallbackErrorMessage;
        const campaignErrorMsg = err.errors?.campaign_id?.[0] || displayMessage;
        setError(campaignErrorMsg);

        if (err.errors?.campaign_id || err.errors?.used_campaign_ids) {
          setVoucherError(campaignErrorMsg);
          const rejectedIds = (err.errors?.used_campaign_ids || []).map((id) => String(id));
          setSelectedCampaignIds((prev) => {
            const next =
              rejectedIds.length > 0
                ? prev.filter((id) => !rejectedIds.includes(String(id)))
                : [];
            setStoredCampaignIds(next);
            return next;
          });

          const rejectedSamePricePromos = (allPromotionsList || []).filter(
            (p) =>
              p.promotion_type === "same_price_discount" &&
              (rejectedIds.length === 0 || rejectedIds.includes(String(p.id)))
          );
          const hasDiscountedCartItems = cartItems.some(
            (item) => item.originalPrice && item.originalPrice > item.unitPrice
          );
          if (rejectedSamePricePromos.length > 0 || hasDiscountedCartItems) {
            const blockedProductIds = rejectedSamePricePromos.flatMap((p) =>
              (p.items || [])
                .map((it) => Number(it.product_id || it.kiotviet_id || 0))
                .filter((id) => id > 0)
            );
            restoreCampaignItemsToOriginalPrice?.(
              blockedProductIds.length > 0 ? blockedProductIds : undefined
            );
          }
        }

        if (err.errors) {
          const mapped: Record<string, string> = {};
          Object.entries(err.errors).forEach(([key, msgs]) => {
            if (msgs[0]) mapped[key] = msgs[0];
          });
          setFieldErrors(mapped);
        }
      } else {
        const rawMessage = err instanceof Error ? err.message : t("submit_error");
        const displayMessage =
          rawMessage && !isTechnicalErrorMessage(rawMessage)
            ? rawMessage
            : fallbackErrorMessage;
        setError(displayMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const fieldError = (key: string) => fieldErrors[key];

  // Selected branch details for pickup preview
  const selectedBranch = useMemo(() => {
    return config.branches?.find((b) => b.id === selectedBranchId);
  }, [config.branches, selectedBranchId]);

  // Xử lý hủy đơn hàng đang chờ thanh toán VietQR
  const handleCancelPendingOrder = async () => {
    if (!pendingOrder) return;
    const orderCode = pendingOrder.order_code;
    const customerPhone = phone.trim() || "";
    try {
      await cancelOrderApi(
        orderCode,
        customerPhone,
        "Khách hàng hủy từ màn hình thanh toán VietQR"
      );
      setCancelToastMessage(t("order_cancelled_toast"));
    } catch (err: unknown) {
      console.error("Lỗi khi hủy đơn hàng chờ thanh toán:", err);
      if (err instanceof OrderApiError) {
        setCancelToastMessage(err.message || t("order_cancelled_toast"));
      } else {
        setCancelToastMessage(t("order_cancelled_toast"));
      }
    } finally {
      setPendingOrder(null);
    }
  };

  // ── Màn hình QR (Chỉ dành cho Chuyển khoản ngân hàng) ─────────────────────
  if (pendingOrder) {
    return (
      <PaymentQRScreen
        orderData={pendingOrder}
        phone={phone.trim()}
        onSuccess={() => setPendingOrder(null)}
        onCancel={handleCancelPendingOrder}
      />
    );
  }

  const callbackButtonDisabled = isSubmittingCallback || Boolean(callbackRequestSuccess);
  const callbackButtonLabel = isSubmittingCallback
    ? "Đang gửi yêu cầu..."
    : callbackRequestSuccess
      ? "Đã gửi yêu cầu gọi lại"
      : "Yêu cầu cửa hàng gọi lại";

  const addressVerificationStatusBlock = (
    <>
      {isVerifyingAddress && hasAddressHouseNumber ? (
        <div
          data-testid="address-verifying-loader"
          className="mt-2 flex items-center gap-2 text-xs text-gray-500"
        >
          <span className="inline-block w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>Đang xác định khu vực giao hàng...</span>
        </div>
      ) : streetAddress.length > 0 &&
        (!hasAddressHouseNumber ||
          addressWardValidation.verificationStatus === "missing_house_number") ? (
        <div
          data-testid="address-missing-house-number-warning"
          className="mt-2 rounded-lg border border-secondary/30 bg-yellow/60 p-3 text-xs text-secondary space-y-1.5"
        >
          <p className="font-semibold leading-snug">
            {addressWardValidation.message ||
              "Vui lòng nhập đầy đủ số nhà và tên đường để hệ thống xác minh địa chỉ giao hàng."}
          </p>
        </div>
      ) : addressWardValidation.verificationStatus === "ambiguous_multiple_wards" ? (
        <div
          data-testid="address-ambiguous-support-warning"
          className="mt-2 rounded-lg border border-secondary/30 bg-yellow/60 p-3 text-xs text-secondary space-y-2.5"
        >
          <p className="font-semibold leading-snug">
            {addressWardValidation.message ||
              'Địa chỉ trả về nhiều Phường/Xã khác nhau trên bản đồ. Vui lòng chọn một trong các phường gợi ý bên dưới, liên hệ Hotline hoặc bấm "Yêu cầu cửa hàng gọi lại" để được hỗ trợ đặt đơn.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {(addressWardValidation.suggestedWards && addressWardValidation.suggestedWards.length > 0
              ? addressWardValidation.suggestedWards
              : addressWardValidation.suggestedWard
                ? [addressWardValidation.suggestedWard]
                : []
            ).map((suggestedItem, idx) => (
              <button
                key={suggestedItem.id || suggestedItem.name || idx}
                type="button"
                data-testid={idx === 0 ? "apply-suggested-ward-btn" : `apply-suggested-ward-btn-${idx}`}
                onClick={() => handleApplySuggestedWard(suggestedItem)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-secondary px-3 py-1.5 text-xs font-bold text-white hover:bg-secondary/90 transition-colors cursor-pointer shadow-xs"
              >
                <span>
                  {selectedWard || selectedWardId ? "Đổi sang " : "Chọn "}
                  {formatWardLabel(
                    suggestedItem.name,
                    suggestedItem.district
                  )}
                </span>
              </button>
            ))}
            <a
              href={`tel:${hotline.replace(/[^0-9+]/g, "")}`}
              data-testid="address-support-hotline-link"
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-primary/40 bg-white px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/5 transition-colors shadow-xs"
            >
              <span>📞 Hotline: {hotline}</span>
            </a>
            <button
              type="button"
              data-testid="request-store-callback-btn"
              disabled={callbackButtonDisabled}
              onClick={handleRequestStoreCallback}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-secondary px-3 py-1.5 text-xs font-bold text-white hover:bg-secondary/90 transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{callbackButtonLabel}</span>
            </button>
          </div>
        </div>
      ) : addressWardValidation.verificationStatus === "unverifiable" ||
        addressWardValidation.verificationStatus === "api_error" ? (
        <div
          data-testid="address-unverifiable-support-warning"
          className="mt-2 rounded-lg border border-secondary/30 bg-yellow/60 p-3 text-xs text-secondary space-y-2.5"
        >
          <p className="font-semibold leading-snug">
            {addressWardValidation.message ||
              'Hệ thống chưa thể xác minh chính xác Phường/Xã cho địa chỉ này. Vui lòng kiểm tra lại số nhà, tên đường hoặc bấm "Yêu cầu cửa hàng gọi lại" để nhân viên hỗ trợ.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`tel:${hotline.replace(/[^0-9+]/g, "")}`}
              data-testid="address-support-hotline-link"
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-primary/40 bg-white px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/5 transition-colors shadow-xs"
            >
              <span>📞 Hotline: {hotline}</span>
            </a>
            <button
              type="button"
              data-testid="request-store-callback-btn"
              disabled={callbackButtonDisabled}
              onClick={handleRequestStoreCallback}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-secondary px-3 py-1.5 text-xs font-bold text-white hover:bg-secondary/90 transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{callbackButtonLabel}</span>
            </button>
          </div>
        </div>
      ) : !addressWardValidation.isValid && addressWardValidation.message ? (
        <div
          data-testid="address-ward-mismatch-warning"
          className="mt-2 rounded-lg border border-secondary/30 bg-yellow/60 p-3 text-xs text-secondary space-y-2.5"
        >
          <p className="font-semibold leading-snug">
            {addressWardValidation.message}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {(addressWardValidation.suggestedWards && addressWardValidation.suggestedWards.length > 0
              ? addressWardValidation.suggestedWards
              : addressWardValidation.suggestedWard
                ? [addressWardValidation.suggestedWard]
                : []
            ).map((suggestedItem, idx) => (
              <button
                key={suggestedItem.id || suggestedItem.name || idx}
                type="button"
                data-testid={idx === 0 ? "apply-suggested-ward-btn" : `apply-suggested-ward-btn-${idx}`}
                onClick={() => handleApplySuggestedWard(suggestedItem)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-secondary px-3 py-1.5 text-xs font-bold text-white hover:bg-secondary/90 transition-colors cursor-pointer shadow-xs"
              >
                <span>
                  Đổi sang{" "}
                  {formatWardLabel(
                    suggestedItem.name,
                    suggestedItem.district
                  )}
                </span>
              </button>
            ))}
            <a
              href={`tel:${hotline.replace(/[^0-9+]/g, "")}`}
              data-testid="address-support-hotline-link"
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-primary/40 bg-white px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/5 transition-colors shadow-xs"
            >
              <span>📞 Hotline: {hotline}</span>
            </a>
            <button
              type="button"
              data-testid="request-store-callback-btn"
              disabled={callbackButtonDisabled}
              onClick={handleRequestStoreCallback}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-secondary/50 bg-white px-3 py-1.5 text-xs font-bold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{callbackButtonLabel}</span>
            </button>
          </div>
        </div>
      ) : fieldError("delivery.address") ? (
        <p className="text-sm text-secondary mt-1">{fieldError("delivery.address")}</p>
      ) : addressWardValidation.isValid &&
        !selectedWard &&
        !selectedWardId &&
        ((addressWardValidation.suggestedWards && addressWardValidation.suggestedWards.length > 0) ||
          addressWardValidation.suggestedWard) ? (
        <div
          data-testid="address-ward-suggestion-chip"
          className="mt-2 flex items-center flex-wrap gap-1.5 rounded-lg border border-secondary/25 bg-yellow/50 px-3 py-1.5 text-xs text-brown"
        >
          <span>Gợi ý theo địa chỉ:</span>
          {(addressWardValidation.suggestedWards && addressWardValidation.suggestedWards.length > 0
            ? addressWardValidation.suggestedWards
            : addressWardValidation.suggestedWard
              ? [addressWardValidation.suggestedWard]
              : []
          ).map((suggestedItem, idx) => (
            <button
              key={suggestedItem.id || suggestedItem.name || idx}
              type="button"
              data-testid={idx === 0 ? "select-suggested-ward-btn" : `select-suggested-ward-btn-${idx}`}
              onClick={() => handleApplySuggestedWard(suggestedItem)}
              className="font-bold text-primary underline hover:text-secondary cursor-pointer"
            >
              Chọn{" "}
              {formatWardLabel(
                suggestedItem.name,
                suggestedItem.district
              )}
            </button>
          ))}
        </div>
      ) : null}

      {callbackRequestError && (
        <div
          data-testid="callback-request-error-notice"
          className="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
        >
          {callbackRequestError}
        </div>
      )}

      {callbackRequestSuccess && (
        <div
          data-testid="callback-request-success-notice"
          className="mt-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800"
        >
          ✓ {callbackRequestSuccess}
        </div>
      )}
    </>
  );

  // ── Form checkout ─────────────────────────────────────────────────────────
  return (
    <>
      {cancelToastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-gray-900 text-white px-5 py-3.5 rounded-xl shadow-2xl transition-all"
        >
          <span className="text-secondary font-bold">✓</span>
          <span className="text-sm font-medium">{cancelToastMessage}</span>
          <button
            type="button"
            onClick={() => setCancelToastMessage(null)}
            className="ml-2 text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mobile step-by-step cart & checkout flow */}
      <div className="lg:hidden">
        <MobileCartFlow inline />
      </div>

      {/* Desktop side-by-side checkout layout */}
      <div className="hidden lg:grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">

        {/* CỘT TRÁI: THÔNG TIN LIÊN HỆ & GIAO HÀNG */}
        <div className="lg:col-span-7 font-serif">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-[24px] p-6 md:p-8 space-y-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-gray-100"
          >
            {/* Banner Trạng thái hoạt động */}
            <div
              className={`p-4 rounded-xl border transition-colors ${operatingStatus.canOrderNow
                ? "bg-yellow/60 border-secondary/30 text-brown"
                : "bg-yellow/80 border-secondary/30 text-brown"
                }`}
            >
              <div className="text-sm font-semibold flex-1 leading-relaxed font-sans whitespace-pre-line">
                {operatingStatus.canOrderNow
                  ? t("operating_banner_open", { openHours: operatingStatus.openHoursStr || "09:00 - 22:30" })
                  : t("operating_banner_preorder_only", { openHours: operatingStatus.openHoursStr || "09:00 - 22:30" })}
              </div>
            </div>

            <h2 className="title-1 text-primary border-b border-gray-100 pb-3">
              {t("customer_info")}
            </h2>

            {/* Họ và tên */}
            <div className="space-y-2">
              <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">
                {t("name")}
                <RequiredMark />
              </label>
              <input
                ref={nameInputRef}
                type="text"
                required
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (callbackRequestError) setCallbackRequestError(null);
                  if (callbackRequestSuccess) setCallbackRequestSuccess(null);
                  callbackSubmittedRef.current = false;
                  if (touchedFields["customer.name"]) {
                    const err = validateNameInput(val);
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      if (err) next["customer.name"] = err;
                      else delete next["customer.name"];
                      return next;
                    });
                  }
                }}
                onBlur={() => handleBlurField("customer.name")}
                className={`w-full h-11 rounded-[4px] border ${fieldError("customer.name") ? "border-secondary" : "border-gray-300"
                  } shadow-[0_1px_2px_rgba(16,24,40,0.05)] px-[14px] py-[10px] bg-white text-gray-900 focus:outline-none focus:border-primary transition-colors text-base font-serif font-normal leading-[150%] tracking-[0%]`}
                placeholder={t("name_placeholder")}
              />
              {fieldError("customer.name") ? (
                <p className="text-sm text-secondary font-medium mt-1">{fieldError("customer.name")}</p>
              ) : null}
            </div>

            {/* Số điện thoại */}
            <div className="space-y-2">
              <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">
                {t("phone")}
                <RequiredMark />
              </label>
              <input
                ref={phoneInputRef}
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  const val = e.target.value;
                  setPhone(val);
                  if (callbackRequestError) setCallbackRequestError(null);
                  if (callbackRequestSuccess) setCallbackRequestSuccess(null);
                  callbackSubmittedRef.current = false;
                  if (touchedFields["customer.phone"]) {
                    const err = validatePhoneInput(val);
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      if (err) next["customer.phone"] = err;
                      else delete next["customer.phone"];
                      return next;
                    });
                  }
                }}
                onBlur={() => handleBlurField("customer.phone")}
                className={`w-full h-11 rounded-[4px] border ${fieldError("customer.phone") ? "border-secondary" : "border-gray-300"
                  } shadow-[0_1px_2px_rgba(16,24,40,0.05)] px-[14px] py-[10px] bg-white text-gray-900 focus:outline-none focus:border-primary transition-colors text-base font-serif font-normal leading-[150%] tracking-[0%]`}
                placeholder={t("phone_placeholder")}
              />
              {fieldError("customer.phone") ? (
                <p className="text-sm text-secondary font-medium mt-1">{fieldError("customer.phone")}</p>
              ) : null}
              {!user && !guestTierDismissed && guestTierHint && guestTierHint.hasBenefit && (
                <GuestTierHintBanner
                  tier={guestTierHint.tier as "gold" | "diamond"}
                  discountPercent={guestTierHint.discountPercent}
                  loginHref={{
                    pathname: "/signin",
                    query: {
                      redirect: "/checkout",
                      ...(phone?.trim() ? { phone: phone.trim() } : {})
                    }
                  }}
                  isUpgradeCelebration={guestTierHint.isUpgradeCelebration}
                  onDismiss={() => {
                    setGuestTierDismissed(true);
                    setGuestTierHint(null);
                  }}
                  autoDismissMs={0}
                />
              )}
              {!user && guestTierChecking && (
                <p className="text-xs text-primary/50 font-serif mt-1 animate-pulse">
                  {t("guest_hint_checking")}
                </p>
              )}
            </div>

            {/* Email */}
            <div className="space-y-2">
              <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">
                {t("email_label")}
                <RequiredMark />
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  const val = e.target.value;
                  setEmail(val);
                  if (touchedFields["customer.email"]) {
                    const err = validateEmailInput(val);
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      if (err) next["customer.email"] = err;
                      else delete next["customer.email"];
                      return next;
                    });
                  }
                }}
                onBlur={() => handleBlurField("customer.email")}
                className={`w-full h-11 rounded-[4px] border ${fieldError("customer.email") ? "border-secondary" : "border-gray-300"
                  } shadow-[0_1px_2px_rgba(16,24,40,0.05)] px-[14px] py-[10px] bg-white text-gray-900 focus:outline-none focus:border-primary transition-colors text-base font-serif font-normal leading-[150%] tracking-[0%]`}
                placeholder={t("email_placeholder")}
              />
              {fieldError("customer.email") ? (
                <p className="text-sm text-secondary font-medium mt-1">{fieldError("customer.email")}</p>
              ) : null}
            </div>

            {/* LOẠI GIAO NHẬN (Giao hàng / Tự đến lấy) */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <label className="body-1 text-primary font-bold block">
                {t("delivery_type")}
              </label>
              <div className="flex gap-4">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="radio"
                    name="delivery_type"
                    checked={deliveryType === "delivery"}
                    onChange={() => setDeliveryType("delivery")}
                    className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <span className="body-1 text-gray-900 group-hover:text-primary transition-colors font-bold">
                    {t("delivery_home")}
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="radio"
                    name="delivery_type"
                    checked={deliveryType === "pickup"}
                    onChange={() => {
                      setDeliveryType("pickup");
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next["delivery.expected_delivery"];
                        delete next["delivery.ward"];
                        delete next["delivery.address"];
                        return next;
                      });
                    }}
                    className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <span className="body-1 text-gray-900 group-hover:text-primary transition-colors font-bold">
                    {t("delivery_pickup")}
                  </span>
                </label>
              </div>
            </div>

            {/* HIỂN THỊ ĐỊA CHỈ NHẬN HÀNG TỐI ƯU HÓA CHO DELIVERY */}
            {deliveryType === "delivery" && (
              <div ref={addressSectionRef} className="space-y-4 rounded-2xl bg-gray-50 p-4 border border-gray-100 animate-fade-in">
                <p className="body-1 text-gray-700 font-bold">{t("delivery_home")}</p>

                {/* 1. Skeleton Loading khi đang tải sổ địa chỉ của khách hàng đã đăng nhập */}
                {isMounted && isUserLoggedIn && isLoadingCustomerAddresses && (
                  <div
                    data-testid="address-book-skeleton"
                    className="space-y-3 p-3.5 bg-yellow/30 rounded-xl border border-secondary/20 font-serif animate-pulse"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <span className="text-sm">📍</span>
                        <span>{t("loading_addresses")}</span>
                      </span>
                      <span className="text-xs text-secondary/60 font-semibold">
                        {t("please_wait") || "Vui lòng chờ..."}
                      </span>
                    </div>

                    {/* Mock Dropdown Box */}
                    <div className="w-full h-10 rounded-[6px] border border-gray-200 bg-white/80 px-3 flex items-center justify-between shadow-xs">
                      <div className="h-3.5 bg-gray-200 rounded-sm w-3/5" />
                      <div className="size-3.5 bg-gray-200 rounded-xs" />
                    </div>

                    {/* Mock Selected Address Summary Card */}
                    <div className="mt-2.5 p-3 bg-white/90 rounded-lg border border-secondary/15 shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="size-3.5 bg-gray-200 rounded-full" />
                          <div className="h-3.5 bg-gray-200 rounded-sm w-28" />
                          <div className="h-3 bg-gray-100 rounded-sm w-16" />
                        </div>
                        <div className="h-4 bg-secondary/15 rounded-full w-14" />
                      </div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="size-3.5 bg-gray-200 rounded-xs shrink-0" />
                        <div className="h-3 bg-gray-200 rounded-sm w-4/5" />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Khối Chọn từ Danh sách địa chỉ (dành cho khách hàng đã đăng nhập khi đã tải xong) */}
                {isMounted && isUserLoggedIn && !isLoadingCustomerAddresses && customerAddresses.length > 0 && (
                  <div className="space-y-2 p-3.5 bg-yellow/40 rounded-xl border border-secondary/20 font-serif animate-fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <span>📍</span>
                        <span>{t("address_book_select")}</span>
                      </span>
                      <Link href={"/profile?tab=addresses" as any} className="text-xs text-secondary hover:underline font-semibold">
                        {t("address_book_link")}
                      </Link>
                    </div>
                    <select
                      data-testid="customer-address-select"
                      value={selectedAddressId || "new"}
                      onChange={(e) =>
                        handleSelectCustomerAddress(
                          e.target.value === "new" ? "new" : Number(e.target.value)
                        )
                      }
                      className="w-full h-10 rounded-[6px] border border-gray-300 px-3 bg-white text-gray-900 text-xs sm:text-sm font-serif cursor-pointer focus:border-primary focus:outline-none"
                    >
                      {customerAddresses.map((addr) => (
                        <option key={addr.id} value={addr.id}>
                          {addr.recipient_name} ({addr.phone}) - {cleanDuplicateAddressParts(addr.full_address || buildDeliveryAddress(addr.street_address, addr.ward, addr.district, addr.province))} {addr.is_default ? `(${t("default_badge")})` : ""}
                        </option>
                      ))}
                      <option value="new">{t("enter_other_address")}</option>
                    </select>

                    {/* Hiển thị tóm tắt địa chỉ đã chọn khi dùng địa chỉ trong sổ */}
                    {isSavedAddressSelected && selectedSavedAddress && (
                      <div className="mt-2.5 p-3 bg-white rounded-lg border border-secondary/20 shadow-xs text-xs text-gray-700 space-y-1.5 animate-fade-in">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold text-gray-900 flex items-center gap-1.5 min-w-0">
                            <span className="shrink-0">👤</span>
                            <span className="truncate">{selectedSavedAddress.recipient_name}</span>
                            <span className="text-gray-300 font-normal shrink-0">|</span>
                            <span className="text-gray-600 font-medium shrink-0">{selectedSavedAddress.phone}</span>
                          </div>
                          {selectedSavedAddress.is_default && (
                            <span className="shrink-0 whitespace-nowrap text-[10px] sm:text-[11px] bg-secondary/10 text-secondary font-semibold px-2 py-0.5 rounded-full border border-secondary/20">
                              {t("default_badge")}
                            </span>
                          )}
                        </div>
                        <div className="flex items-start gap-1.5 text-gray-600">
                          <span className="shrink-0 text-primary">🏡</span>
                          <span className="leading-relaxed">
                            {cleanDuplicateAddressParts(
                              selectedSavedAddress.full_address ||
                              buildDeliveryAddress(
                                selectedSavedAddress.street_address,
                                selectedSavedAddress.ward,
                                selectedSavedAddress.district,
                                selectedSavedAddress.province
                              )
                            )}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* STT 10: Cảnh báo địa chỉ đã lưu có Phường cũ và cho phép chọn lại Phường Mới */}
                    {isSavedAddressSelected && (!selectedWard || savedAddressWardWarning) && (
                      <div
                        data-testid="saved-address-invalid-ward-container"
                        className="mt-3 p-3.5 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5 animate-fade-in"
                      >
                        <div className="flex items-start gap-2 text-xs text-amber-900 font-medium leading-relaxed">
                          <span className="text-sm">⚠️</span>
                          <p>{savedAddressWardWarning || t("invalid_saved_ward_notice")}</p>
                        </div>
                        <WardSelectCombobox
                          dataTestId="saved-address-ward-select"
                          wards={availableWards}
                          selectedWardId={selectedWardId}
                          selectedWardName={selectedWard}
                          onSelectWard={(wObj) => {
                            if (wObj) {
                              setSelectedWardId(wObj.id);
                              setSelectedWard(wObj.name);
                              if (wObj.district) setSelectedDistrict(wObj.district);
                              setSavedAddressWardWarning(null);
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next["delivery.ward"];
                                return next;
                              });
                            } else {
                              setSelectedWardId("");
                              setSelectedWard("");
                              setSavedAddressWardWarning(t("invalid_saved_ward_notice"));
                            }
                          }}
                          hasError={!selectedWard}
                          errorMessage={savedAddressWardWarning || t("invalid_saved_ward_notice")}
                        />
                      </div>
                    )}

                    {isSavedAddressSelected && addressVerificationStatusBlock}
                  </div>
                )}

                {/* 3. Các ô input nhập địa chỉ mới: chỉ hiển thị khi chưa chọn địa chỉ đã lưu và không đang tải */}
                {!isSavedAddressSelected && (!isUserLoggedIn || !isLoadingCustomerAddresses) && (
                  <div className="space-y-4 animate-fade-in">
                    {/* Header thông báo nhập mới & nút clear nhanh nếu là khách đăng nhập chọn nhập địa chỉ khác */}
                    {isMounted && isUserLoggedIn && customerAddresses.length > 0 && (
                      <div className="flex items-center justify-between pb-1 border-b border-gray-200">
                        <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                          <span>📝</span>
                          <span>{t("new_address_heading")}</span>
                        </span>
                        {(streetAddress || selectedWard || selectedWardId) && (
                          <button
                            type="button"
                            onClick={() => {
                              setStreetAddress("");
                              setSelectedWard("");
                              setSelectedWardId("");
                              setSelectedDistrict("");
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next["delivery.ward"];
                                delete next["delivery.address"];
                                return next;
                              });
                            }}
                            className="text-xs text-red-500 hover:text-red-700 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>✕</span>
                            <span>{t("clear_form")}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Chọn Tỉnh/Thành & Phường/Xã (Danh mục chuẩn) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <label className="text-sm font-serif font-semibold text-primary block">
                          {t("province_label")}
                          <RequiredMark />
                        </label>
                        <select
                          value={selectedProvince}
                          onChange={(e) => {
                            const newProv = e.target.value;
                            setSelectedProvince(newProv);
                            setSelectedDistrict("");
                            setSelectedWard("");
                            setSelectedWardId("");
                            setShippingFee(0);
                            setOriginalFee(0);
                            setShippingDiscount(0);
                            setIsFreeship(false);
                            setFreeshipReason(null);
                            setIsDeliverable(true);
                            setShippingMessage(null);
                            setAssignedBranchName(null);
                            setHasCalculatedFee(false);
                            setShippingCalculationError(false);
                          }}
                          className="w-full h-11 rounded-[4px] border border-gray-300 px-[14px] bg-white text-gray-900 focus:outline-none focus:border-primary text-sm font-serif cursor-pointer"
                        >
                          {adminProvinces.length > 0 ? (
                            adminProvinces.map((prov) => (
                              <option key={prov.id} value={prov.name}>
                                {prov.name}
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                              <option value="Hà Nội">Hà Nội</option>
                              <option value="Bình Dương">Bình Dương</option>
                            </>
                          )}
                        </select>
                      </div>

                      <WardSelectCombobox
                        dataTestId="desktop-ward-select"
                        wards={availableWards}
                        selectedWardId={selectedWardId}
                        selectedWardName={selectedWard}
                        onSelectWard={(wObj) => {
                          if (wObj) {
                            setSelectedWardId(wObj.id);
                            setSelectedWard(wObj.name);
                            if (wObj.district) setSelectedDistrict(wObj.district);
                          } else {
                            setSelectedWardId("");
                            setSelectedWard("");
                            setSelectedDistrict("");
                            setShippingFee(0);
                            setOriginalFee(0);
                            setShippingDiscount(0);
                            setIsFreeship(false);
                            setFreeshipReason(null);
                            setIsDeliverable(true);
                            setShippingMessage(null);
                            setAssignedBranchName(null);
                            setHasCalculatedFee(false);
                            setShippingCalculationError(false);
                          }
                          if (fieldErrors["delivery.ward"]) {
                            setFieldErrors((prev) => {
                              const next = { ...prev };
                              delete next["delivery.ward"];
                              return next;
                            });
                          }
                        }}
                        hasError={!!fieldError("delivery.ward")}
                        errorMessage={fieldError("delivery.ward") || t("validation.ward_required")}
                      />
                    </div>

                    {/* Số nhà, tên đường */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-serif font-semibold text-primary block">
                          {t("street_label")}
                          <RequiredMark />
                        </label>
                        {streetAddress && (
                          <button
                            type="button"
                            onClick={() => setStreetAddress("")}
                            title={t("clear_address_title")}
                            aria-label={t("clear_street_aria")}
                            className="text-xs text-gray-400 hover:text-red-500 transition-colors flex items-center gap-1 font-serif cursor-pointer"
                          >
                            <span>✕</span>
                            <span>{t("clear_quick")}</span>
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          data-testid="desktop-street-address-input"
                          type="text"
                          required
                          value={streetAddress}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStreetAddress(val);
                            setCallbackRequestSuccess(null);
                            setCallbackRequestError(null);
                            callbackSubmittedRef.current = false;
                            if (hasHouseNumberInAddress(val) && val.trim().length >= 4) {
                              setIsVerifyingAddress(true);
                            } else {
                              setIsVerifyingAddress(false);
                            }
                            if (fieldErrors["delivery.address"]) {
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next["delivery.address"];
                                return next;
                              });
                            }
                          }}
                          onBlur={() => {
                            if (
                              hasAddressHouseNumber &&
                              streetAddress.trim().length >= 4 &&
                              !mapAddressValidation &&
                              !isVerifyingAddress
                            ) {
                              setIsVerifyingAddress(true);
                              const snapshotKey = latestAddressVerifyKeyRef.current;
                              verifyAddressViaMapApi({
                                streetAddress,
                                note: description,
                                selectedWard,
                                selectedWardId,
                                selectedDistrict,
                                selectedProvince,
                                availableWards,
                              })
                                .then((res) => {
                                  if (res && latestAddressVerifyKeyRef.current === snapshotKey) {
                                    setMapAddressValidation(res);
                                  }
                                })
                                .catch(() => {})
                                .finally(() => {
                                  setIsVerifyingAddress(false);
                                });
                            }
                          }}
                          className={`w-full h-11 rounded-[4px] border px-[14px] bg-white text-gray-900 focus:outline-none text-base md:text-sm font-serif ${
                            hasUnconfirmedAddressWarning || fieldError("delivery.address")
                              ? "border-secondary"
                              : "border-gray-300 focus:border-primary"
                          }`}
                          placeholder={t("address_placeholder")}
                        />
                      </div>
                      {addressVerificationStatusBlock}

                      {/* Checkbox lưu địa chỉ cho khách đã đăng nhập */}
                      {isMounted && isUserLoggedIn && (!selectedAddressId || selectedAddressId === "new") && (
                        <div className="pt-1">
                          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 select-none">
                            <input
                              type="checkbox"
                              checked={saveToAddressBook}
                              onChange={(e) => setSaveToAddressBook(e.target.checked)}
                              className="rounded text-secondary focus:ring-secondary size-4 accent-secondary cursor-pointer"
                            />
                            <span>{t("save_address")}</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Thông báo chi nhánh tự động được chọn & thông tin ship */}
                {hasUnconfirmedAddressWarning ? (
                  <div
                    data-testid="branch-pending-ward-confirm"
                    className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800 font-medium"
                  >
                    Vui lòng xác nhận Phường/Xã giao hàng ở trên để xác định chi nhánh & phí vận chuyển.
                  </div>
                ) : shippingCalculationError ? (
                  <div
                    data-testid="shipping-calculation-error-alert"
                    className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 font-medium flex items-center gap-2"
                  >
                    <span>⚠️</span>
                    <span>{shippingMessage || t("shipping_calculation_failed")}</span>
                  </div>
                ) : assignedBranchName ? (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 text-sm text-primary font-medium">
                    {t.rich("auto_assigned_branch", {
                      branchName: assignedBranchName,
                      strong: (chunks) => <strong>{chunks}</strong>,
                    })}
                  </div>
                ) : null}
              </div>
            )}

            {/* HIỂN THỊ CHỌN CHI NHÁNH DỰA TRÊN API KIOTVIET CHO PICKUP */}
            {deliveryType === "pickup" && (
              <div className="space-y-4 rounded-2xl bg-gray-50 p-4 border border-gray-100 animate-fade-in">
                <p className="body-1 text-gray-700 font-bold">{t("pickup_branch_title")}</p>

                <div className="space-y-2">
                  <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">{t("pickup_branch_label")}</label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(Number(e.target.value))}
                    className="w-full h-11 rounded-[4px] border border-gray-300 shadow-[0_1px_2px_rgba(16,24,40,0.05)] px-[14px] py-[10px] bg-white text-gray-900 focus:outline-none focus:border-primary transition-colors text-base cursor-pointer font-serif leading-[150%] tracking-[0%]"
                  >
                    {config.branches?.map((branch) => {
                      const displayName = formatBranchDisplayName(branch, locale);
                      return (
                        <option key={branch.id} value={branch.id} className="text-gray-900 bg-white py-1">
                          {displayName}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Chi tiết chi nhánh đã chọn */}
                {selectedBranch && (
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-2 shadow-sm text-sm">
                    <p className="body-1 text-primary font-bold">
                      {t("pickup_address_label")}
                    </p>
                    <p className="text-gray-600 leading-relaxed font-medium">
                      {locale === "en" ? (identifyBrandBranch(selectedBranch)?.addressEn || selectedBranch.address) : selectedBranch.address}
                    </p>
                    {(selectedBranch.contactNumber || "024.9999.7122") && (
                      <p className="text-gray-500 font-semibold">
                        {t("hotline_label")}{" "}
                        <a
                          href={`tel:${(selectedBranch.contactNumber || "024.9999.7122").replace(/[^0-9+]/g, "")}`}
                          className="text-primary font-bold hover:underline"
                        >
                          {selectedBranch.contactNumber || "024.9999.7122"}
                        </a>
                      </p>
                    )}
                    <div className="text-[14px] text-primary font-bold flex items-center gap-1.5 pt-1.5 border-t border-gray-100">
                      <span className="inline-block size-1.5 rounded-full bg-secondary animate-pulse"></span>
                      <span>{t("pickup_freeship_tip")}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Thời gian nhận hàng cho Pickup (nằm TRÊN ô lời nhắn) */}
            {deliveryType === "pickup" && (
              <div className="pt-2">
                <div className="rounded-xl border border-secondary/20 bg-yellow/40 p-4 text-sm text-brown leading-relaxed font-medium font-sans">
                  {operatingStatus.canOrderNow
                    ? t("pickup_time_notice")
                    : t("pickup_time_notice_out_hours")}
                </div>
              </div>
            )}

            {/* Lời nhắn */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">{t("note")}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full rounded-[4px] border border-gray-300 shadow-[0_1px_2px_rgba(16,24,40,0.05)] px-[14px] py-[10px] bg-white text-gray-900 focus:outline-none focus:border-primary transition-colors text-base resize-none font-serif font-normal leading-[150%] tracking-[0%]"
                placeholder={t("note_placeholder")}
              ></textarea>
            </div>

            {/* Thời gian giao hàng cho Delivery */}
            {deliveryType === "delivery" && (
              <div className="space-y-3 pt-2">
                <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">
                  {t("delivery_time_label")}
                </label>

                <div className="space-y-3">
                  {/* Option 1: Giao ngay (Chỉ hiển thị khi trong giờ nhận đơn ngay 09:00 - 22:30 / canOrderNow) */}
                  {operatingStatus.canOrderNow && (
                    <div>
                      <label className="flex items-center gap-3 cursor-pointer group">
                        <input
                          type="radio"
                          name="delivery_schedule"
                          value="now"
                          checked={deliverySchedule === "now"}
                          onChange={() => setDeliverySchedule("now")}
                          className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                        />
                        <span className="body-1 text-gray-900 group-hover:text-primary transition-colors font-medium">
                          {t("delivery_now")}
                        </span>
                      </label>

                      {/* Microcopy 2 dưới ô Giao ngay */}
                      {deliverySchedule === "now" && (
                        <p className="text-xs text-gray-500 font-normal pl-7 mt-0.5">
                          {t("microcopy_delivery_now")}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Option 2: Hẹn giờ giao hàng (Đặt trước) */}
                  <div>
                    <label className="flex items-center gap-3 cursor-pointer group">
                      <input
                        type="radio"
                        name="delivery_schedule"
                        value="schedule"
                        checked={deliverySchedule === "schedule" || !operatingStatus.canOrderNow}
                        onChange={() => setDeliverySchedule("schedule")}
                        className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                      />
                      <span className="body-1 text-gray-900 group-hover:text-primary transition-colors font-medium">
                        {t("schedule_delivery")}
                      </span>
                    </label>

                    {/* Microcopy cảnh báo khi hết slot đặt trước trong ngày */}
                    {operatingStatus.canOrderNow && !operatingStatus.canScheduleToday && (
                      <p className="text-xs font-normal pl-7 mt-0.5">
                        <span className="text-amber-700 font-medium">
                          {t("microcopy_schedule_cutoff")}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Ô chọn Ngày và Giờ (UI đẹp, Step 15 phút) */}
                {(deliverySchedule === "schedule" || !operatingStatus.canOrderNow) && (
                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 animate-fade-in pl-7">
                    {/* Chọn Ngày */}
                    <div>
                      <label className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center gap-1.5">
                        <svg className="size-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 002-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <span>{t("select_delivery_date")}</span>
                      </label>
                      <div className="relative">
                        <select
                          value={deliveryDate}
                          onChange={(e) => setDeliveryDate(e.target.value)}
                          className="w-full h-11 rounded-lg border border-gray-300 shadow-sm px-3 pr-8 bg-white text-gray-900 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors text-sm font-semibold cursor-pointer appearance-none"
                        >
                          {availableDeliveryDates.map((item) => (
                            <option key={item.iso} value={item.iso}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Chọn Giờ (Step 15 phút) */}
                    <div>
                      <label className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center gap-1.5">
                        <svg className="size-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>{t("select_delivery_time", {
                          range: (operatingStatus.deliveryOpen || "10:00") + " - " + (operatingStatus.deliveryClose || "23:00"),
                          hours: (operatingStatus.deliveryOpen || "10:00") + " - " + (operatingStatus.deliveryClose || "23:00")
                        })}</span>
                      </label>
                      <div className="relative">
                        <select
                          value={expectedDeliveryTime}
                          disabled={availableTimeSlots.length === 0}
                          onChange={(e) => {
                            setExpectedDeliveryTime(e.target.value);
                            if (fieldErrors["delivery.expected_delivery"]) {
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next["delivery.expected_delivery"];
                                return next;
                              });
                            }
                          }}
                          className={`w-full h-11 rounded-lg border shadow-sm px-3 pr-8 bg-white text-gray-900 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors text-sm font-semibold cursor-pointer appearance-none ${fieldError("delivery.expected_delivery") ? "border-red-500 ring-1 ring-red-500" : "border-gray-300"
                            }`}
                        >
                          {availableTimeSlots.length > 0 ? (
                            availableTimeSlots.map((slot) => (
                              <option key={slot.value} value={slot.value}>
                                {slot.label}
                              </option>
                            ))
                          ) : (
                            <option value="" disabled>
                              {t("preorder_closed_today")}
                            </option>
                          )}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                      {fieldError("delivery.expected_delivery") && (
                        <p className="mt-1 text-xs text-red-500 font-semibold italic animate-fade-in">
                          *{fieldError("delivery.expected_delivery")}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Hình thức thanh toán */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <label className="text-base font-serif font-semibold leading-[150%] tracking-[0.04em] text-primary block">
                {t("payment_method_label")}
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="radio"
                    name="payment_method"
                    checked={paymentMethod === "COD"}
                    onChange={() => setPaymentMethod("COD")}
                    className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <span className="body-1 text-gray-900 group-hover:text-primary transition-colors">
                    {t("payment_cod_desc")}
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="radio"
                    name="payment_method"
                    checked={paymentMethod === "TRANSFER"}
                    onChange={() => setPaymentMethod("TRANSFER")}
                    className="size-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <span className="body-1 text-gray-900 group-hover:text-primary transition-colors">
                    {t("payment_qr_desc")}
                  </span>
                </label>
              </div>
            </div>

            {error && !fieldErrors["delivery.expected_delivery"] ? (
              <p className="body-1 text-red-600 font-semibold pt-2">{error}</p>
            ) : null}
          </form>
        </div>

        {/* CỘT PHẢI: THÔNG TIN ĐƠN HÀNG */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-white rounded-[24px] p-6 2xl:p-8 space-y-5 2xl:space-y-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-gray-100">
            <h2 className="title-1 font-display text-primary border-b border-gray-100 pb-3">
              {t("order_summary")}
            </h2>

            {/* Hộp danh sách sản phẩm */}
            <div className="space-y-4 divide-y divide-gray-100">
              {isCartCheckout ? (
                isLoaded === false ? (
                  <div className="py-6 space-y-4 animate-pulse" data-testid="cart-loading-skeleton">
                    <div className="flex gap-4 items-center">
                      <div className="size-16 rounded-[12px] bg-gray-200 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-gray-200 rounded w-3/4" />
                        <div className="h-3 bg-gray-100 rounded w-1/2" />
                      </div>
                    </div>
                  </div>
                ) : cartItems.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="body-1 text-gray-500 font-medium">{t("empty")}</p>
                    <Link
                      href="/product"
                      className="inline-block text-sm font-semibold text-secondary hover:underline"
                    >
                      {t("continue_shopping")}
                    </Link>
                  </div>
                ) : (
                  cartItems.map((item) => (
                    <div key={item.id} className={`flex gap-3 2xl:gap-4 items-start py-3 first:pt-0 last:pb-0 ${item.isOutOfStock ? "opacity-50" : ""}`}>
                      {/* Ảnh */}
                      <div className="relative size-16 2xl:size-20 flex-shrink-0 rounded-[12px] overflow-hidden bg-gray-50 border border-gray-100 shadow-sm">
                        <Image
                          src={item.imageUrl}
                          alt={getCartItemTitle(item, locale)}
                          fill
                          className="object-cover"
                        />
                      </div>

                      {/* Thông tin ở giữa */}
                      <div className="flex-1 min-w-0 space-y-1.5 2xl:space-y-2">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <p className="title-3 font-display text-primary font-bold whitespace-pre-line line-clamp-2">
                              {getCartItemTitle(item, locale)}
                            </p>
                            {item.isOutOfStock && (
                              <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-bold text-red-600 bg-red-100 rounded-full">
                                {t("out_of_stock")}
                              </span>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            {!isBestDealVoucherApplied && item.originalPrice && item.originalPrice > item.unitPrice ? (
                              <p className="text-xs font-semibold text-gray-400 line-through leading-tight">
                                {formatPrice(item.originalPrice)}
                              </p>
                            ) : null}
                            <p className="title-3 text-secondary font-bold leading-tight">
                              {formatPrice(
                                isBestDealVoucherApplied
                                  ? ((item.originalPrice && item.originalPrice > item.unitPrice) ? item.originalPrice : item.unitPrice)
                                  : item.unitPrice
                              )}
                            </p>
                          </div>
                        </div>

                        {!isDefaultVariant(getCartItemVariant(item, locale)) && (
                          <p className="body-2 text-gray-500 font-medium truncate">
                            {cleanVariantName(getCartItemVariant(item, locale))}
                          </p>
                        )}
                        {isBestDealVoucherApplied && item.originalPrice && item.originalPrice > item.unitPrice && (
                          <p className="text-[11px] text-secondary mt-1">
                            {t("promo_voucher_no_combine", { code: appliedVoucher?.code })}
                          </p>
                        )}

                        {/* Dòng điều khiển: Số lượng & Xóa */}
                        <div className="flex items-center justify-between pt-1">
                          {/* Tăng giảm số lượng kiểu Pill */}
                          <div className="flex items-center border border-gray-200 rounded-full px-2 py-0.5 2xl:py-1 bg-white">
                            <button
                              type="button"
                              aria-label={tCart("decrease_quantity")}
                              className="size-6 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 text-sm disabled:opacity-30 cursor-pointer"
                              disabled={item.quantity <= 1 || item.isOutOfStock}
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            >
                              −
                            </button>
                            <span className="w-8 2xl:w-10 text-center body-1 text-primary font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={tCart("increase_quantity")}
                              className="size-6 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 text-sm disabled:opacity-30 cursor-pointer"
                              disabled={item.isOutOfStock}
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            >
                              +
                            </button>
                          </div>

                          {/* Nút Xóa */}
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            aria-label={tCart("remove_item_aria") || tCart("delete")}
                            className="text-gray-400 hover:text-red-500 transition-colors text-xs 2xl:text-sm font-semibold cursor-pointer"
                          >
                            {tCart("delete")}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : order ? (
                <div className="flex gap-3 2xl:gap-4 items-start py-1">
                  {/* Ảnh */}
                  <div className="relative size-16 2xl:size-20 flex-shrink-0 rounded-[12px] overflow-hidden bg-gray-50 border border-gray-100 shadow-sm">
                    <Image
                      src={order.imageUrl}
                      alt={getCartItemTitle(order, locale)}
                      fill
                      className="object-cover"
                    />
                  </div>

                  {/* Thông tin ở giữa */}
                  <div className="flex-1 min-w-0 space-y-1.5 2xl:space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <p className="title-3 font-display text-primary font-bold whitespace-pre-line line-clamp-2">
                        {getCartItemTitle(order, locale)}
                      </p>
                      <div className="text-right shrink-0">
                        {!isBestDealVoucherApplied && order.originalPrice && order.originalPrice > order.unitPrice ? (
                          <p className="text-xs font-semibold text-gray-400 line-through leading-tight">
                            {formatPrice(order.originalPrice)}
                          </p>
                        ) : null}
                        <p className="title-3 text-secondary font-bold leading-tight">
                          {formatPrice(
                            isBestDealVoucherApplied
                              ? ((order.originalPrice && order.originalPrice > order.unitPrice) ? order.originalPrice : order.unitPrice)
                              : order.unitPrice
                          )}
                        </p>
                      </div>
                    </div>

                    {!isDefaultVariant(getCartItemVariant(order, locale)) && (
                      <p className="body-2 text-gray-500 font-medium truncate">
                        {cleanVariantName(getCartItemVariant(order, locale))}
                      </p>
                    )}
                    {isBestDealVoucherApplied && order.originalPrice && order.originalPrice > order.unitPrice && (
                      <p className="text-[11px] text-secondary mt-1">
                        {t("promo_voucher_no_combine", { code: appliedVoucher?.code })}
                      </p>
                    )}

                    {/* Dòng điều khiển: Số lượng & Xóa */}
                    <div className="flex items-center justify-between pt-1">
                      {/* Tăng giảm số lượng kiểu Pill */}
                      <div className="flex items-center border border-gray-200 rounded-full px-2 py-0.5 2xl:py-1 bg-white">
                        <button
                          type="button"
                          aria-label={tCart("decrease_quantity")}
                          className="size-6 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 text-sm disabled:opacity-30 cursor-pointer"
                          disabled={quantity <= 1}
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={quantity === 0 ? "" : quantity}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, "");
                            if (val === "") {
                              setQuantity(0);
                            } else {
                              const parsed = parseInt(val, 10);
                              setQuantity(parsed);
                            }
                          }}
                          onBlur={() => {
                            if (quantity < 1) {
                              setQuantity(1);
                            }
                          }}
                          className="w-8 2xl:w-10 text-center body-1 text-primary font-bold focus:outline-none bg-transparent"
                        />
                        <button
                          type="button"
                          aria-label={tCart("increase_quantity")}
                          className="size-6 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 text-sm cursor-pointer"
                          onClick={() => setQuantity((q) => q + 1)}
                        >
                          +
                        </button>
                      </div>

                      {/* Nút Xóa */}
                      <button
                        type="button"
                        onClick={() => setQuantity(1)}
                        aria-label={tCart("remove_item_aria") || tCart("delete")}
                        className="text-gray-400 hover:text-red-500 transition-colors text-xs 2xl:text-sm font-semibold cursor-pointer"
                      >
                        {tCart("delete")}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Món quà tặng đơn hàng (order_gift_discount) */}
              {selectedOrderGiftItem && (
                <div className="flex gap-3 2xl:gap-4 items-start py-3 bg-yellow/60 rounded-2xl p-3 border border-secondary/30 animate-fade-in shadow-xs">
                  {selectedOrderGiftItem.image ? (
                    <div className="relative size-14 2xl:size-16 flex-shrink-0 rounded-[10px] overflow-hidden bg-white border border-secondary/20">
                      <Image
                        src={formatImageUrl(selectedOrderGiftItem.image)}
                        alt={
                          locale === "en" && selectedOrderGiftItem.product_name_en
                            ? selectedOrderGiftItem.product_name_en
                            : selectedOrderGiftItem.product_name
                        }
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                  ) : (
                    <div className="size-14 2xl:size-16 flex-shrink-0 rounded-[10px] bg-yellow/80 border border-secondary/20 flex items-center justify-center text-xs font-bold text-brown uppercase text-center p-1">
                      {t("order_gift_tag")}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="title-3 font-display text-gray-900 font-bold line-clamp-2">
                          {locale === "en" && selectedOrderGiftItem.product_name_en
                            ? selectedOrderGiftItem.product_name_en
                            : selectedOrderGiftItem.product_name}
                        </p>
                        {(() => {
                          const giftVar =
                            locale === "en" && selectedOrderGiftItem.variant_name_en
                              ? selectedOrderGiftItem.variant_name_en
                              : selectedOrderGiftItem.variant_name;
                          return giftVar && !isDefaultVariant(giftVar) ? (
                            <p className="text-xs text-gray-500 font-medium truncate">
                              {cleanVariantName(giftVar)}
                            </p>
                          ) : null;
                        })()}
                      </div>
                      <div className="text-right shrink-0">
                        {selectedOrderGiftItem.original_price > 0 && (
                          <span className="text-xs text-gray-400 line-through block">
                            {formatPrice(selectedOrderGiftItem.original_price)}
                          </span>
                        )}
                        <span className="title-3 text-secondary font-bold">
                          {selectedOrderGiftItem.campaign_price === 0 ? "0đ" : formatPrice(selectedOrderGiftItem.campaign_price)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-gray-500 font-medium">{t("qty_times", { count: 1 })}</span>
                        {(() => {
                          const giftCount = getBuyXGetYGiftOnlyItems(eligibleOrderGiftPromo).length;
                          return giftCount > 1 ? (
                            <button
                              type="button"
                              onClick={() => setIsOrderGiftModalOpen(true)}
                              className="text-[11px] font-bold text-secondary bg-secondary/10 hover:bg-secondary/20 px-2.5 py-0.5 rounded-full transition-colors cursor-pointer"
                            >
                              {t("change_gift", { count: giftCount })}
                            </button>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Món ưu đãi combo Mua X tặng/giảm Y (buy_x_get_y) - Hỗ trợ nhiều chiến dịch */}
              {activeBuyXGetYItems.map(({ promo, item, tag, giftItems }) => (
                <div key={`buyxy-${promo.id}-${item.id}`} className="flex gap-3 2xl:gap-4 items-start py-3 bg-yellow/40 rounded-2xl p-3 border border-primary/15 animate-fade-in shadow-xs">
                  {item.image ? (
                    <div className="relative size-14 2xl:size-16 flex-shrink-0 rounded-[10px] overflow-hidden bg-white border border-primary/20">
                      <Image
                        src={formatImageUrl(item.image)}
                        alt={locale === "en" && item.product_name_en ? item.product_name_en : item.product_name}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                  ) : (
                    <div className="size-14 2xl:size-16 flex-shrink-0 rounded-[10px] bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary uppercase text-center p-1">
                      {t("combo_tag")}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="title-3 font-display text-gray-900 font-bold line-clamp-2">
                          {locale === "en" && item.product_name_en ? item.product_name_en : item.product_name}
                        </p>
                        {(() => {
                          const giftVar =
                            locale === "en" && item.variant_name_en
                              ? item.variant_name_en
                              : item.variant_name;
                          return giftVar && !isDefaultVariant(giftVar) ? (
                            <p className="text-xs text-gray-500 font-medium truncate">
                              {cleanVariantName(giftVar)}
                            </p>
                          ) : null;
                        })()}
                      </div>
                      <div className="text-right shrink-0">
                        {item.original_price > 0 && (
                          <span className="text-xs text-gray-400 line-through block">
                            {formatPrice(item.original_price)}
                          </span>
                        )}
                        <span className="title-3 text-primary font-bold">
                          {item.campaign_price === 0 ? "0đ" : formatPrice(item.campaign_price)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                          {tag}
                        </span>
                        <span className="text-xs text-gray-500 font-medium">{t("qty_times", { count: 1 })}</span>
                        {giftItems && giftItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSelectedBuyXGetYPromoForModal(promo)}
                            className="text-[11px] font-bold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-0.5 rounded-full transition-colors cursor-pointer"
                          >
                            {t("change_gift", { count: giftItems.length })}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>


            {/* Shopee-style Voucher Ticket Bar */}
            {(!isCartCheckout || (isLoaded !== false && cartItems.length > 0)) && subtotal > 0 && (
              <div className="border-t border-gray-100 pt-4 space-y-2">
                <VoucherTicketBar
                  appliedVoucher={appliedVoucher}
                  appliedShippingVoucher={appliedShippingVoucher}
                  activeCampaignName={
                    appliedVoucher?.canCombineWithPromotions === false
                      ? undefined
                      : (() => {
                          const p: any =
                            cartCampaignG1 ||
                            eligibleOrderGiftPromo ||
                            eligibleBuyXGetYPromos[0] ||
                            eligibleOrderDiscountPromo;
                          return p ? (locale === "en" && p.name_en ? p.name_en : p.name) : undefined;
                        })()
                  }
                  memberTierName={memberTier.name}
                  memberDiscountAmount={memberDiscount}
                  memberDiscountPercent={memberTier.discountPercent}
                  isMemberApplied={memberDiscount > 0 && !isMemberExcludedByPromotions}
                  onClick={() => setIsVoucherModalOpen(true)}
                  onRemove={handleRemovePromotionFromBar}
                />
                {/* Direct voucher input for fast entry & compatibility */}
                <div className="hidden" data-testid="direct-voucher-input-wrapper">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (!appliedVoucher && !validatingVoucher && voucherCode.trim()) {
                          handleApplyVoucher();
                        }
                      }
                    }}
                    readOnly={Boolean(appliedVoucher || appliedShippingVoucher)}
                    disabled={validatingVoucher}
                    placeholder={t("voucher_input_placeholder")}
                  />
                  {appliedVoucher || appliedShippingVoucher ? (
                    <button
                      type="button"
                      onClick={handleRemoveVoucher}
                      className="bg-red-50 text-red-600 hover:bg-red-100 font-bold"
                    >
                      {t("remove_voucher")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApplyVoucher()}
                      disabled={validatingVoucher || !voucherCode.trim()}
                      className="bg-primary hover:bg-primary/95 text-white font-bold"
                    >
                      {validatingVoucher ? t("checking_voucher") : t("apply_voucher")}
                    </button>
                  )}
                  {voucherSuccess && <span>{voucherSuccess}</span>}
                </div>
                {voucherError && (
                  <p className="text-xs text-red-600 font-semibold px-2">{voucherError}</p>
                )}
                {bestDealNotice && (
                  <p className="text-xs text-secondary font-semibold px-2">{bestDealNotice}</p>
                )}
                {appliedVoucher && promotionMatrixVoucherNotice && (
                  <div className="text-xs text-secondary font-semibold px-2 space-y-0.5 animate-fade-in">
                    <p className="flex items-center gap-1.5">
                      <span>{promotionMatrixVoucherNotice}</span>
                    </p>
                    {appliedVoucher?.prereqPrice ? (
                      <p className="text-[11px] text-gray-500 font-normal">
                        {t("voucher_prereq_note", { amount: appliedVoucher.prereqPrice.toLocaleString("vi-VN") })}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {/* Smart Cart Progress Bar (Thanh tiến độ thông minh) */}
            {(!isCartCheckout || (isLoaded !== false && cartItems.length > 0)) && deliveryType !== "pickup" && (deliveryType as string) !== "takeaway" && shippingSettings?.is_min_amount_enabled && subtotal > 0 && (
              <SmartCartProgressBar
                subtotal={subtotal}
                shippingSettings={shippingSettings}
                isFreeship={isFreeship}
                freeshipReason={freeshipReason}
                vouchers={availableVouchers}
                appliedVoucher={appliedVoucher as any}
                appliedShippingVoucher={appliedShippingVoucher as any}
                appliedCampaign={cartCampaignG1}
                onOpenVouchers={() => setIsVoucherModalOpen(true)}
              />
            )}

            {/* Hộp tính giá (Blue-Gray rounded container) */}
            <div className="bg-gray-50 rounded-[16px] p-4 2xl:p-5 space-y-2.5 2xl:space-y-3 border border-gray-100/80">
              <div className="flex justify-between items-center text-sm font-medium">
                <span className="text-gray-600">{t("subtotal")}</span>
                <span className="text-primary font-bold text-base">
                  {isCartCheckout && isLoaded === false ? (
                    <span className="inline-block h-5 w-20 bg-gray-200 rounded animate-pulse align-middle" />
                  ) : (
                    formatOrderPrice(displaySubtotal)
                  )}
                </span>
              </div>

              {/* Giảm giá chiến dịch đơn hàng (order_discount) */}
              {autoOrderDiscountAmount > 0 && (
                <div className="flex justify-between items-start gap-3 text-sm font-medium text-secondary border-t border-gray-200/60 pt-2.5 animate-fade-in">
                  <div className="flex-1 min-w-0 pr-1 leading-snug">
                    <span>{eligibleOrderDiscountPromo?.name}</span>
                  </div>
                  <span className="font-bold text-base shrink-0 whitespace-nowrap text-right leading-snug">
                    -{formatPrice(autoOrderDiscountAmount)}
                  </span>
                </div>
              )}



              {appliedVoucher && foodVoucherDiscount > 0 && (
                <div className="flex justify-between items-center text-sm font-medium text-secondary border-t border-gray-200/60 pt-2.5 gap-2">
                  <span className="flex-1 min-w-0 leading-snug">{t("voucher_label")}</span>
                  <span className="font-bold text-base shrink-0 whitespace-nowrap text-right">
                    -{formatPrice(foodVoucherDiscount)}
                  </span>
                </div>
              )}

              {user && (memberTier.tier === "gold" || memberTier.tier === "diamond") && (
                !isMemberCardSelected ? (
                  <div className="flex justify-between items-center text-sm font-medium text-gray-500 border-t border-gray-200/60 pt-2.5 gap-2 animate-fade-in">
                    <span className="flex-1 min-w-0 leading-snug">
                      {t("cost_summary.member_discount_unselected")}
                    </span>
                    <span className="font-bold text-base shrink-0 whitespace-nowrap text-right">
                      0đ
                    </span>
                  </div>
                ) : isMemberExcludedByPromotions ? (
                  <div className="flex justify-between items-center text-sm font-medium text-gray-500 border-t border-gray-200/60 pt-2.5 gap-2 animate-fade-in">
                    <span className="flex-1 min-w-0 leading-snug">
                      {t("cost_summary.member_discount_mutex")}
                    </span>
                    <span className="font-bold text-base shrink-0 whitespace-nowrap text-right">
                      0đ
                    </span>
                  </div>
                ) : memberDiscount > 0 ? (
                  <div className="flex justify-between items-center text-sm font-medium text-secondary border-t border-gray-200/60 pt-2.5 gap-2 animate-fade-in">
                    <span className="flex-1 min-w-0 leading-snug">
                      {memberDiscountLabel || t("cost_summary.member_discount_default")}
                    </span>
                    <span className="font-bold text-base shrink-0 whitespace-nowrap text-right">
                      -{formatPrice(memberDiscount)}
                    </span>
                  </div>
                ) : null
              )}

              <div className="flex justify-between items-center text-sm font-medium border-t border-gray-200/60 pt-2.5">
                <span className="text-gray-600 flex items-center gap-1.5">
                  <span>{t("shipping_fee")}</span>
                  {calculatingShipping && (
                    <span className="text-xs text-gray-400 animate-pulse">{t("shipping_calculating")}</span>
                  )}
                </span>
                <div className="text-right">
                  {deliveryType === "pickup" ? (
                    <span className="text-secondary font-bold">{t("shipping_free_pickup", { label: t("delivery_pickup") })}</span>
                  ) : hasUnconfirmedAddressWarning ? (
                    <span data-testid="shipping-fee-pending-ward-confirm" className="text-amber-700 font-semibold text-xs">
                      Vui lòng xác nhận Phường/Xã giao hàng ở trên
                    </span>
                  ) : shippingCalculationError ? (
                    <span data-testid="shipping-calculation-error-label" className="text-red-600 font-semibold text-xs">
                      {shippingMessage || t("shipping_calculation_failed")}
                    </span>
                  ) : !isDeliverable || (!selectedWard && !selectedWardId) ? (
                    <span className="text-gray-500 font-bold text-base">--</span>
                  ) : (shippingVoucherDiscount > 0 || appliedShippingVoucher || (appliedVoucher && (appliedVoucher.isFreeship || appliedVoucher.discountType === "freeship"))) ? (
                    effectiveShippingFee === 0 ? (
                      <div className="flex items-center gap-2">
                        {shipping > 0 && (
                          <span className="text-xs text-gray-400 line-through">
                            {formatPrice(shipping)}
                          </span>
                        )}
                        <span className="text-secondary font-bold text-base">0đ</span>
                        <span className="text-[10px] bg-secondary/15 text-secondary px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                          {t("code_badge", { code: appliedShippingVoucher?.code || appliedVoucher?.code || "" })}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-end gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-400 line-through">
                            {formatPrice(shipping)}
                          </span>
                          <span className="text-primary font-bold text-base">
                            {formatPrice(effectiveShippingFee)}
                          </span>
                          <span className="text-[10px] bg-secondary/15 text-secondary px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                            {t("code_badge", { code: appliedShippingVoucher?.code || appliedVoucher?.code || "" })}
                          </span>
                        </div>
                        <span className="text-xs text-secondary font-semibold">
                          {t("shipping_discount_amount", { amount: formatPrice(shippingVoucherDiscount) })}
                        </span>
                      </div>
                    )
                  ) : isFreeship ? (
                    <div className="flex items-center gap-2">
                      {originalFee > 0 && (
                        <span className="text-xs text-gray-400 line-through">
                          {formatPrice(originalFee)}
                        </span>
                      )}
                      <span className="text-secondary font-bold text-base">0đ</span>
                      <span className="text-[10px] bg-secondary/15 text-secondary px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                        {appliedShippingVoucher
                          ? t("code_badge", { code: appliedShippingVoucher.code })
                          : appliedVoucher && (appliedVoucher.isFreeship || appliedVoucher.discountType === "freeship")
                            ? t("code_badge", { code: appliedVoucher.code })
                            : tVoucher("auto_freeship_badge")}
                      </span>
                    </div>
                  ) : shippingDiscount > 0 && shippingFee < originalFee ? (
                    <div className="flex flex-col items-end gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400 line-through">
                          {formatPrice(originalFee)}
                        </span>
                        <span className="text-primary font-bold text-base">
                          {formatPrice(shippingFee)}
                        </span>
                      </div>
                      <span className="text-xs text-secondary font-semibold">
                        {t("shipping_discount_amount", { amount: formatPrice(shippingDiscount) })}
                      </span>
                    </div>
                  ) : shipping > 0 ? (
                    <span className="text-primary font-bold text-base">
                      {formatPrice(shipping)}
                    </span>
                  ) : (
                    <span className="text-gray-500 font-bold text-base">--</span>
                  )}
                </div>
              </div>

              {/* Thông báo inline đỏ dưới dòng phí ship theo Promotion Matrix */}
              {promotionMatrixShippingNotice && (
                <p className="text-xs text-red-600 font-semibold px-1 pt-1 animate-fade-in">
                  {promotionMatrixShippingNotice}
                </p>
              )}

              {/* Thẻ Cảnh báo Chưa hỗ trợ giao hàng */}
              {deliveryType === "delivery" && !isDeliverable && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-xs text-red-800 font-medium space-y-1.5 animate-fade-in">
                  <p className="text-red-900 font-bold text-sm">
                    {t("delivery_area_not_supported_title")}
                  </p>
                  <p className="text-red-700 leading-relaxed">
                    {t("delivery_area_not_supported_lead")} <strong>&quot;{t("delivery_pickup")}&quot;</strong> {t("delivery_area_not_supported_or_contact")}{" "}
                    <a href={`tel:${hotline.replace(/[^0-9+]/g, "")}`} className="font-bold underline text-red-900 hover:text-red-950">
                      {hotline}
                    </a>{" "}
                    {t("delivery_area_not_supported_for_help")}
                  </p>
                </div>
              )}

              <div className="flex justify-between items-center border-t border-gray-200/80 pt-3 gap-2">
                <span className="text-gray-900 font-bold text-sm 2xl:text-base flex-1 min-w-0">{t("total")}</span>
                <span className="text-xl 2xl:text-2xl font-display text-secondary font-extrabold shrink-0 whitespace-nowrap text-right tracking-tight">
                  {isCartCheckout && isLoaded === false ? (
                    <span data-testid="checkout-total-skeleton" className="inline-block h-7 w-28 bg-gray-200 rounded animate-pulse align-middle" />
                  ) : (
                    formatOrderPrice(total)
                  )}
                </span>
              </div>
            </div>

            {/* Confirm details check checkbox */}
            <div className="py-2 2xl:py-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs 2xl:text-sm font-semibold text-gray-700 select-none">
                <div className="relative">
                  <input
                    data-testid="desktop-confirm-checkbox"
                    type="checkbox"
                    checked={confirmInfo}
                    onChange={(e) => setConfirmInfo(e.target.checked)}
                    className="sr-only"
                  />
                  <div
                    className={`w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all ${confirmInfo
                      ? "bg-primary border-primary text-white"
                      : "border-gray-300 bg-white"
                      }`}
                  >
                    {confirmInfo && (
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth="3.5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    )}
                  </div>
                </div>
                <span>{t("confirm_info_checkbox")}</span>
              </label>
            </div>

            {/* Cảnh báo tạm hết hàng */}
            {isCartCheckout && isOutOfStockOverall && (
              <p className="text-red-500 text-xs text-center font-medium">
                {t("oos_warning")}
              </p>
            )}

            {/* Nút submit */}
            <button
              data-testid="checkout-submit-btn"
              type="button"
              onClick={handleSubmit}
              disabled={loading || (isCartCheckout && cartItems.length === 0) || !confirmInfo || (isCartCheckout && isOutOfStockOverall) || isDeliveryOrderBlocked}
              className={`w-full font-bold rounded-full py-3.5 2xl:py-4 text-center transition-all font-display title-2 ${
                loading || (isCartCheckout && cartItems.length === 0) || !confirmInfo || (isCartCheckout && isOutOfStockOverall) || isDeliveryOrderBlocked
                  ? "bg-gray-200! text-gray-400! border-gray-200! shadow-none! cursor-not-allowed pointer-events-none"
                  : "bg-secondary hover:bg-secondary/95 active:scale-[0.98] text-white shadow-[0_4px_12px_rgba(205,72,41,0.2)] cursor-pointer"
              } disabled:opacity-60 disabled:scale-100 disabled:pointer-events-none`}
            >
              {loading
                ? t("submitting")
                : deliveryType === "delivery" && !isDeliverable
                  ? t("delivery_area_not_supported_btn")
                  : !operatingStatus.canOrderNow || (deliveryType === "delivery" && deliverySchedule === "schedule")
                    ? t("preorder_cta")
                    : t("place_order")}
            </button>
          </div>
        </div>
      </div>

      <PreOrderNoticeModal
        isOpen={showNoticeModal}
        onClose={handleCloseNoticeModal}
        notice={operatingStatus.notice}
      />

      <CouponModal
        isOpen={isVoucherModalOpen}
        onClose={() => setIsVoucherModalOpen(false)}
        subtotal={subtotal}
        originalSubtotal={originalSubtotal}
        shippingFee={shipping}
        shippingFeeDiscount={shippingDiscount}
        isFreeship={isFreeship}
        isAutoFreeship={deliveryType === "delivery" && isFreeship && shippingFee === 0}
        isAutoShippingDiscountActive={
          deliveryType === "delivery" &&
          Boolean(
            (shippingDiscount > 0 && shippingFee < originalFee && !appliedShippingVoucher) ||
            (shippingSettings?.is_min_amount_enabled &&
              Number(shippingSettings.min_order_amount) > 0 &&
              subtotal >= Number(shippingSettings.min_order_amount) &&
              !(isFreeship && shippingFee === 0))
          )
        }
        canCombineWithFreeship={appliedVoucher ? appliedVoucher.canCombineWithFreeship : undefined}
        isFreeshipBlocked={isFreeshipBlocked}
        appliedVoucherCode={appliedVoucher?.code || appliedShippingVoucher?.code || ""}
        appliedVoucherCodes={modalAppliedVoucherCodes}
        appliedCampaignIds={selectedCampaignIds}
        cartItems={checkoutCartItems}
        onApplyCampaigns={handleApplyCampaigns}
        onApplyVouchers={handleApplyVouchers}
        onApplyVoucher={handleApplyVoucherFromModal}
        onRemoveVoucher={handleRemoveVoucher}
        isBrowseOnly={false}
        activePromotions={appliedCartPromotions}
        user={user}
        memberTier={memberTier.tier}
        privateVouchers={sessionPrivateVouchers}
        onAddPrivateVoucher={handleAddPrivateVoucherFromModal}
        isMemberCardSelected={isMemberCardSelected}
        onToggleMemberCard={setIsMemberCardSelected}
        loyaltySettings={loyaltySettings}
        shippingSettings={shippingSettings}
        campaigns={publicCampaigns.length > 0 ? publicCampaigns : undefined}
      />

      {/* Order Gift Selector Modal */}
      {eligibleOrderGiftPromo && (
        <GiftSelectorModal
          isOpen={isOrderGiftModalOpen}
          onClose={() => setIsOrderGiftModalOpen(false)}
          title={t("order_gift_tag")}
          subtitle={t("campaign_subtitle", {
            name:
              locale === "en" && eligibleOrderGiftPromo.name_en
                ? eligibleOrderGiftPromo.name_en
                : eligibleOrderGiftPromo.name,
          })}
          items={getBuyXGetYGiftOnlyItems(eligibleOrderGiftPromo)}
          selectedId={selectedOrderGiftId}
          onSelect={(item) => {
            setSelectedOrderGiftId(item.id);
          }}
        />
      )}

      {/* Buy X Get Y Gift Selector Modal */}
      {selectedBuyXGetYPromoForModal && (() => {
        const giftOnlyItems = getBuyXGetYGiftOnlyItems(selectedBuyXGetYPromoForModal);
        return (
          <GiftSelectorModal
            isOpen={!!selectedBuyXGetYPromoForModal}
            onClose={() => setSelectedBuyXGetYPromoForModal(null)}
            title={t("combo_tag")}
            subtitle={t("campaign_subtitle", {
              name:
                locale === "en" && selectedBuyXGetYPromoForModal.name_en
                  ? selectedBuyXGetYPromoForModal.name_en
                  : selectedBuyXGetYPromoForModal.name,
            })}
            items={giftOnlyItems}
            selectedId={selectedBuyXGetYMap[selectedBuyXGetYPromoForModal.id] || giftOnlyItems.find((i) => i.is_available !== false)?.id || null}
            onSelect={(item) => {
              setSelectedBuyXGetYMap((prev) => ({
                ...prev,
                [selectedBuyXGetYPromoForModal.id]: item.id,
              }));
            }}
          />
        );
      })()}
    </>
  );
}
