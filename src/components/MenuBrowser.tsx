"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  getEligibleWindow,
  getWeekday,
  type CutoffConfigLike,
  type WeekdayName,
} from "@/lib/cutoff";
import {
  getDeliveryTimeSlots,
  formatGuaranteeWindow,
  formatTime12h,
  type DeliveryWindowConfigLike,
} from "@/lib/deliveryTime";
import { CATEGORY_LABELS, DIETARY_TAG_LABELS } from "@/lib/dishOptions";
import { UK_POSTCODE_RE, isDeliverablePostcode, outsideDeliveryAreaMessage } from "@/lib/address";
import { ORDER_DRAFT_KEY, clearOrderDraft } from "@/lib/orderDraft";
import type { Category, DietaryTag } from "@/generated/prisma/enums";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";
import {
  FIRST_ORDER_DISCOUNT_PERCENT,
  FIRST_ORDER_OFFER_TERMS,
  firstOrderDiscountGbp,
  normalizeAddress,
  normalizePhone,
} from "@/lib/promo";
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_TEL,
  SUPPORT_PHONE_WHATSAPP,
} from "@/lib/contact";

export type DishView = {
  id: string;
  name: string;
  category: Category;
  dietaryTag: DietaryTag | null;
  description: string;
  imageUrl: string;
  availableDays: WeekdayName[];
};

export type PlanView = {
  id: string;
  label: string;
  mealCount: number;
  priceGbp: number;
  allowExtraMeals: boolean;
};

type SelectedMeal = { dishId: string; date: string; time: string };

const WEEKDAY_SHORT: Record<WeekdayName, string> = {
  sunday: "Sun",
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
};

function formatGbp(pence: number) {
  return `£${(pence / 100).toFixed(2)}`;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Wed 23 Dec" — used for day tabs and the chosen-meals list.
function formatDayTab(date: string) {
  const [, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAY_SHORT[getWeekday(date)];
  return `${weekday} ${day} ${MONTH_SHORT[month - 1]}`;
}

// The "1 / 2 / 3" section markers double as progress feedback — once a
// step is satisfied its badge fills sage with a checkmark instead of the
// terracotta number, echoing the step-breadcrumb in the original design.
function StepBadge({ number, done }: { number: number; done: boolean }) {
  return (
    <span
      className={`flex h-7 w-7 items-center justify-center rounded-full font-sans text-sm font-semibold text-white transition-colors ${
        done ? "bg-sage" : "bg-terracotta"
      }`}
    >
      {done ? <Icon name="check" className="text-[16px] leading-none" /> : number}
    </span>
  );
}

// The order in progress is kept in sessionStorage so it survives the trip
// to Stripe and back (Cancel or the Back button), and phones switching apps
// mid-order. Cleared once an order is placed (see ConfirmationView).

type OrderDraft = {
  planId?: string | null;
  meals?: SelectedMeal[];
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  postcode?: string;
  notes?: string;
  paymentMethod?: "stripe" | "cash";
};

function readDraft(): OrderDraft | null {
  try {
    const raw = window.sessionStorage.getItem(ORDER_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as OrderDraft) : null;
  } catch {
    return null;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldKey =
  | "contactName"
  | "contactPhone"
  | "contactEmail"
  | "addressLine1"
  | "city"
  | "postcode";
const FIELD_ORDER: FieldKey[] = [
  "contactName",
  "contactPhone",
  "contactEmail",
  "addressLine1",
  "city",
  "postcode",
];

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scrollToElement(el: Element | null, block: ScrollLogicalPosition = "start") {
  el?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block });
}

export default function MenuBrowser({
  dishes,
  plans,
  cutoffConfig,
  initialDishId = null,
  initialDay = null,
  checkoutCancelled = false,
  firstOrderOfferActive = false,
}: {
  dishes: DishView[];
  plans: PlanView[];
  cutoffConfig: CutoffConfigLike & DeliveryWindowConfigLike;
  /** A dish to pre-add, from "Add to order" on the menu page. */
  initialDishId?: string | null;
  /** The day the visitor had filtered the menu to, if any. */
  initialDay?: WeekdayName | null;
  /** Back from Stripe's Cancel button (?checkout=cancelled). */
  checkoutCancelled?: boolean;
  /** Whether the first-order discount is running (decided on the server). */
  firstOrderOfferActive?: boolean;
}) {
  const eligibleDates = useMemo(
    () => getEligibleWindow(cutoffConfig),
    [cutoffConfig],
  );
  const deliveryTimeSlots = useMemo(
    () => getDeliveryTimeSlots(cutoffConfig),
    [cutoffConfig],
  );

  // The menu's "Add to order" pre-adds its dish on the first orderable date
  // it's cooked — on the day the visitor filtered to, when possible. Unknown
  // or inactive dishes are simply ignored.
  const [menuPick, setMenuPick] = useState<SelectedMeal | null>(() => {
    const dish = initialDishId ? dishes.find((d) => d.id === initialDishId) : undefined;
    if (!dish) return null;
    const cookedOn = (date: string) => dish.availableDays.includes(getWeekday(date));
    const date =
      eligibleDates.find((d) => cookedOn(d) && (!initialDay || getWeekday(d) === initialDay)) ??
      eligibleDates.find(cookedOn);
    return date ? { dishId: dish.id, date, time: deliveryTimeSlots[0] } : null;
  });

  const [activeDate, setActiveDate] = useState(menuPick?.date ?? eligibleDates[0]);
  const [activeTime, setActiveTime] = useState(deliveryTimeSlots[0]);
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(
    plans[0]?.id ?? null,
  );
  const [selectedMeals, setSelectedMeals] = useState<SelectedMeal[]>(
    menuPick ? [menuPick] : [],
  );
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "cash">("stripe");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [showCancelledNotice, setShowCancelledNotice] = useState(checkoutCancelled);
  // Saving waits until the restore below has been applied, so the empty
  // first render never overwrites a saved order.
  const [draftRestored, setDraftRestored] = useState(false);

  // Restore the order in progress once, after hydration (sessionStorage
  // isn't available on the server). Anything no longer orderable — a past
  // date, a dish that's gone or not cooked that day, a retired plan — is
  // dropped rather than restored.
  useEffect(() => {
    const draft = readDraft();
    setDraftRestored(true);
    if (!draft) return;
    const plan = plans.find((p) => p.id === draft.planId) ?? null;
    let meals = (Array.isArray(draft.meals) ? draft.meals : []).filter((m) => {
      const dish = dishes.find((d) => d.id === m?.dishId);
      return (
        dish &&
        eligibleDates.includes(m.date) &&
        dish.availableDays.includes(getWeekday(m.date))
      );
    });
    meals = meals.map((m) => ({
      ...m,
      time: deliveryTimeSlots.includes(m.time) ? m.time : deliveryTimeSlots[0],
    }));
    if (menuPick && !meals.some((m) => m.dishId === menuPick.dishId && m.date === menuPick.date)) {
      meals = [...meals, menuPick];
    }
    if (plan && !plan.allowExtraMeals) meals = meals.slice(0, plan.mealCount);
    if (plan) setSelectedPlanId(plan.id);
    setSelectedMeals(meals);
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    setContactName(text(draft.contactName));
    setContactPhone(text(draft.contactPhone));
    setContactEmail(text(draft.contactEmail));
    setAddressLine1(text(draft.addressLine1));
    setAddressLine2(text(draft.addressLine2));
    setCity(text(draft.city));
    setPostcode(text(draft.postcode));
    setNotes(text(draft.notes));
    if (draft.paymentMethod === "cash" || draft.paymentMethod === "stripe") {
      setPaymentMethod(draft.paymentMethod);
    }
    // Runs once on arrival; plans, dishes and the date window are fixed by then.
  }, []);

  useEffect(() => {
    if (!draftRestored) return;
    const draft: OrderDraft = {
      planId: selectedPlanId,
      meals: selectedMeals,
      contactName,
      contactPhone,
      contactEmail,
      addressLine1,
      addressLine2,
      city,
      postcode,
      notes,
      paymentMethod,
    };
    try {
      window.sessionStorage.setItem(ORDER_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Storage full or blocked (some private modes): the order just won't
      // survive a reload, which is how it always behaved.
    }
  }, [
    draftRestored, selectedPlanId, selectedMeals, contactName, contactPhone, contactEmail,
    addressLine1, addressLine2, city, postcode, notes, paymentMethod,
  ]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;
  const mealCount = selectedPlan?.mealCount ?? 0;
  const allowExtraMeals = selectedPlan?.allowExtraMeals ?? false;
  // For open-ended plans, selectedMeals.length can exceed mealCount — the
  // total scales with it rather than staying fixed at the plan's own price.
  const pricePerMealGbp = selectedPlan
    ? Math.round(selectedPlan.priceGbp / selectedPlan.mealCount)
    : 0;
  const fullPriceGbp = selectedPlan
    ? allowExtraMeals
      ? pricePerMealGbp * selectedMeals.length
      : selectedPlan.priceGbp
    : 0;
  // The first-order discount is assumed until the server says this
  // household can't have it (address or phone already used, or not a UK
  // mobile; it answers at checkout with a 409). After that the full price
  // shows for that phone and address.
  const householdKey = `${normalizePhone(contactPhone)}|${normalizeAddress(addressLine1, addressLine2, postcode)}`;
  const [discountRefusedFor, setDiscountRefusedFor] = useState<string | null>(null);
  const discountApplies = firstOrderOfferActive && discountRefusedFor !== householdKey;
  const discountGbp = discountApplies ? firstOrderDiscountGbp(fullPriceGbp) : 0;
  const totalPriceGbp = fullPriceGbp - discountGbp;

  // The 3-meal plan is the natural middle option to steer customers toward;
  // fall back to the middle tier by position if that exact size isn't offered.
  const mostPopularPlanId =
    plans.find((p) => p.mealCount === 3)?.id ??
    (plans.length >= 3 ? plans[Math.floor(plans.length / 2)].id : null);

  const activeWeekday = getWeekday(activeDate);

  // Not every dish is cooked every day — hard-filter to what's actually
  // available on the active day before anything else (category/search
  // filters operate on top of this). The server re-enforces this
  // independently, per meal, at order time.
  const dishesForActiveDay = useMemo(
    () => dishes.filter((d) => d.availableDays.includes(activeWeekday)),
    [dishes, activeWeekday],
  );

  const categories = useMemo(() => {
    const seen = new Set(dishesForActiveDay.map((d) => d.category));
    return Array.from(seen);
  }, [dishesForActiveDay]);

  const filteredDishes = dishesForActiveDay.filter((dish) => {
    const matchesCategory =
      categoryFilter === "all" || dish.category === categoryFilter;
    const matchesSearch =
      search.trim() === "" ||
      `${dish.name} ${dish.description}`
        .toLowerCase()
        .includes(search.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });

  function selectPlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    if (plan) track("order-plan-select", { plan: plan.label, meals: plan.mealCount });
    setSelectedPlanId(planId);
    // Keep what's already picked. Only a smaller fixed plan drops meals, and
    // then only the most recently added ones.
    setSelectedMeals((current) =>
      plan && !plan.allowExtraMeals && current.length > plan.mealCount
        ? current.slice(0, plan.mealCount)
        : current,
    );
  }

  function toggleMeal(dishId: string, date: string, time: string) {
    const dish = dishes.find((d) => d.id === dishId);
    const alreadySelected = selectedMeals.some((m) => m.dishId === dishId && m.date === date);
    if (dish && (alreadySelected || allowExtraMeals || selectedMeals.length < mealCount)) {
      track(alreadySelected ? "order-meal-remove" : "order-meal-add", {
        dish: dish.name,
        category: dish.category,
        day: getWeekday(date),
      });
    }
    setSelectedMeals((current) => {
      const exists = current.some((m) => m.dishId === dishId && m.date === date);
      if (exists) {
        return current.filter((m) => !(m.dishId === dishId && m.date === date));
      }
      if (!allowExtraMeals && current.length >= mealCount) return current; // bounded by the chosen tier
      return [...current, { dishId, date, time }];
    });
  }

  function removeMeal(index: number) {
    const meal = selectedMeals[index];
    if (meal) {
      track("order-meal-remove", { dish: dishName(meal.dishId), day: getWeekday(meal.date) });
    }
    setSelectedMeals((current) => current.filter((_, i) => i !== index));
  }

  // Lets a customer adjust one meal's requested time independently after
  // adding it — two meals can already share the same delivery date, so a
  // per-item override (not just the day-level default) is needed.
  function updateMealTime(index: number, time: string) {
    setSelectedMeals((current) =>
      current.map((m, i) => (i === index ? { ...m, time } : m)),
    );
  }

  function dishName(dishId: string) {
    return dishes.find((d) => d.id === dishId)?.name ?? dishId;
  }

  // Plain-English problems with the delivery details, shown under each
  // field once it's been left (or Pay was pressed). The server re-checks
  // everything regardless.
  const fieldErrors: Partial<Record<FieldKey, string>> = {};
  if (contactName.trim() === "") fieldErrors.contactName = "Please enter your name.";
  const phoneDigits = contactPhone.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors.contactPhone =
      contactPhone.trim() === ""
        ? "Please enter a phone number so our driver can reach you."
        : "That doesn't look like a full phone number, for example 07700 900123.";
  }
  if (!EMAIL_RE.test(contactEmail.trim())) {
    fieldErrors.contactEmail =
      contactEmail.trim() === ""
        ? "Please enter your email so we can send your confirmation."
        : "Please check your email address, for example name@example.com.";
  }
  if (addressLine1.trim() === "") fieldErrors.addressLine1 = "Please enter the first line of your address.";
  if (city.trim() === "") fieldErrors.city = "Please enter your town or city.";
  if (!UK_POSTCODE_RE.test(postcode.trim())) {
    fieldErrors.postcode =
      postcode.trim() === ""
        ? "Please enter your postcode."
        : "Please enter a full UK postcode, for example SS1 1AA.";
  } else if (!isDeliverablePostcode(postcode)) {
    fieldErrors.postcode = outsideDeliveryAreaMessage(postcode);
  }
  const hasContactDetails = FIELD_ORDER.every((k) => !fieldErrors[k]);
  const visibleError = (k: FieldKey) => (touched[k] ? fieldErrors[k] : undefined);
  const fieldA11y = (k: FieldKey) => ({
    id: `field-${k}`,
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
    "aria-invalid": visibleError(k) ? true : undefined,
    "aria-describedby": visibleError(k) ? `field-${k}-error` : undefined,
  });

  const mealsSatisfied = allowExtraMeals
    ? selectedMeals.length >= mealCount
    : selectedMeals.length === mealCount;

  const canCheckout = selectedPlan !== null && mealsSatisfied && hasContactDetails;
  // The sticky checkout bar's only other actionable state besides
  // submitting — meals are done but the form below still needs filling in,
  // so there's somewhere useful to scroll to rather than just disabling it.
  const canScrollToCheckoutForm = mealsSatisfied && !hasContactDetails;
  const checkoutSectionRef = useRef<HTMLElement>(null);
  const mealsSectionRef = useRef<HTMLElement>(null);

  // Pay pressed before everything's ready: take the customer to the first
  // thing that needs doing instead of a disabled button with no explanation.
  function showFirstProblem() {
    if (!selectedPlan || !mealsSatisfied) {
      scrollToElement(mealsSectionRef.current);
      return;
    }
    setTouched(Object.fromEntries(FIELD_ORDER.map((k) => [k, true])));
    const first = FIELD_ORDER.find((k) => fieldErrors[k]);
    const el = first ? document.getElementById(`field-${first}`) : null;
    if (el) {
      scrollToElement(el, "center");
      (el as HTMLInputElement).focus({ preventScroll: true });
    }
  }

  // --- Analytics (src/lib/analytics.ts). Together with the /order page view
  // these make the funnel: plan -> meals complete -> details started ->
  // checkout submitted -> order confirmed (on /order-confirmed). ---

  // Stripe's cancel button sends people back here with ?checkout=cancelled.
  // The menu's "Add to order" arrives with ?dish=…: record that add, then
  // tidy the URL so a refresh or a shared link doesn't look pre-filled.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("checkout") === "cancelled") {
      track("order-checkout-cancelled");
      url.searchParams.delete("checkout");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    if (url.searchParams.has("dish") || url.searchParams.has("day")) {
      if (menuPick) {
        const dish = dishes.find((d) => d.id === menuPick.dishId);
        track("order-meal-add", {
          dish: dish?.name ?? menuPick.dishId,
          category: dish?.category ?? "unknown",
          day: getWeekday(menuPick.date),
          source: "menu",
        });
      }
      url.searchParams.delete("dish");
      url.searchParams.delete("day");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    // Runs once on arrival; menuPick and dishes are fixed by then.
  }, []);

  const wasMealsSatisfied = useRef(false);
  useEffect(() => {
    if (selectedPlan && mealsSatisfied && !wasMealsSatisfied.current) {
      track("order-meals-complete", {
        plan: selectedPlan.label,
        meals: selectedMeals.length,
      });
    }
    wasMealsSatisfied.current = mealsSatisfied;
  }, [mealsSatisfied, selectedPlan, selectedMeals.length]);

  const detailsStarted = useRef(false);
  function handleDetailsFocus() {
    if (detailsStarted.current) return;
    detailsStarted.current = true;
    track("order-details-start", { meals: selectedMeals.length });
  }

  const searchQuery = search.trim().toLowerCase();
  const searchResultCount = filteredDishes.length;
  useEffect(() => {
    if (searchQuery.length < 2) return;
    const timer = setTimeout(() => {
      track("order-search", { term: searchQuery.slice(0, 50), results: searchResultCount });
    }, 1200);
    return () => clearTimeout(timer);
  }, [searchQuery, searchResultCount]);

  // What's still needed before checkout is possible — shown in the order
  // summary card so the customer doesn't have to scan the whole page to
  // work out what's missing.
  const nextStepMessage = (() => {
    if (!selectedPlan) return "Choose a plan above to get started.";
    if (!mealsSatisfied) {
      const remaining = mealCount - selectedMeals.length;
      return `Select ${remaining} more meal${remaining === 1 ? "" : "s"} to continue.`;
    }
    if (!hasContactDetails) return "Fill in your delivery details to complete your order.";
    if (allowExtraMeals) {
      return `Add more meals anytime — each extra one is ${formatGbp(pricePerMealGbp)}.`;
    }
    return null;
  })();

  async function handleCheckout() {
    if (!selectedPlan) return;
    track("order-checkout-submit", {
      plan: selectedPlan.label,
      meals: selectedMeals.length,
      method: paymentMethod,
      total: totalPriceGbp / 100,
    });
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan.id,
          items: selectedMeals.map((m) => ({
            dishId: m.dishId,
            deliveryDate: m.date,
            deliveryTime: m.time,
          })),
          contactName,
          contactPhone,
          contactEmail,
          addressLine1,
          addressLine2: addressLine2.trim() === "" ? undefined : addressLine2,
          city,
          postcode,
          notes: notes.trim() === "" ? undefined : notes.trim(),
          paymentMethod,
          expectedTotalGbp: totalPriceGbp,
        }),
      });

      const data = await res.json();

      if (res.status === 409 && typeof data.totalGbp === "number") {
        // The price we showed was wrong (normally: this number has had the
        // first-order discount already). Show the real one and let them
        // press pay again.
        setDiscountRefusedFor(data.discountGbp === 0 ? householdKey : null);
        setSubmitError(data.error ?? "Your total has changed. Press pay again to continue.");
        setIsSubmitting(false);
        return;
      }

      if (!res.ok) {
        track("order-checkout-error", {
          error: String(data.error ?? `HTTP ${res.status}`).slice(0, 100),
          method: paymentMethod,
        });
        setSubmitError(data.error ?? "Something went wrong. Please try again.");
        setIsSubmitting(false);
        return;
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        // Cash order — no Stripe redirect. Reuse the same confirmation
        // page by passing the order's own id in place of a Stripe
        // session id (the by-session route accepts either for cash
        // orders — see its comment for why that's safe).
        clearOrderDraft();
        window.location.href = `/order-confirmed?session_id=${encodeURIComponent(data.orderId)}`;
      }
    } catch {
      track("order-checkout-error", { error: "network", method: paymentMethod });
      setSubmitError("Could not reach the server. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 bg-cream p-6 pb-28 font-sans text-espresso antialiased sm:p-8 sm:pb-28">
      {showCancelledNotice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-honey/60 bg-honey/15 px-4 py-3 text-sm text-espresso"
        >
          <Icon name="info" className="mt-0.5 shrink-0 text-[20px]" />
          <p className="flex-1">
            Payment cancelled, and you haven&apos;t been charged. Your order is still
            here: press Pay when you&apos;re ready.
          </p>
          <button
            type="button"
            onClick={() => setShowCancelledNotice(false)}
            aria-label="Dismiss"
            className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-espresso/70 hover:bg-white/60 hover:text-espresso"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>
      )}
      {menuPick &&
        selectedMeals.some((m) => m.dishId === menuPick.dishId && m.date === menuPick.date) && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-sage/40 bg-sage-light/50 px-4 py-3 text-sm text-espresso"
        >
          <Icon name="check_circle" className="mt-0.5 shrink-0 text-[20px] text-sage" />
          <p className="flex-1">
            <span className="font-semibold">{dishName(menuPick.dishId)}</span> is in your
            order for {formatDayTab(menuPick.date)}. Choose your plan below, then pick the
            rest of your meals — you can change the day or time any time.
          </p>
          <button
            type="button"
            onClick={() => setMenuPick(null)}
            aria-label="Dismiss"
            className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-espresso/70 hover:bg-white/60 hover:text-espresso"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-espresso">
          <StepBadge number={1} done={selectedPlan !== null} />
          Choose a plan
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          {plans.map((plan) => {
            const isMostPopular = plan.id === mostPopularPlanId;
            return (
              <button
                key={plan.id}
                type="button"
                aria-pressed={plan.id === selectedPlanId}
                onClick={() => selectPlan(plan.id)}
                className={`relative rounded-xl border px-4 py-4 sm:px-5 text-left shadow-sm transition active:scale-[0.98] ${
                  plan.id === selectedPlanId
                    ? "border-terracotta bg-terracotta text-white shadow-md"
                    : "border-card-border bg-white hover:-translate-y-0.5 hover:border-terracotta/50 hover:shadow-md"
                } ${isMostPopular ? "mt-2.5" : ""}`}
              >
                {isMostPopular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-honey px-2.5 py-0.5 text-xs font-semibold text-espresso shadow-sm">
                    Most popular
                  </span>
                )}
                <div className="font-serif text-base font-medium leading-snug sm:text-lg">{plan.label}</div>
                <div
                  className={`text-sm ${
                    plan.id === selectedPlanId ? "text-white/90" : "text-espresso/85"
                  }`}
                >
                  {plan.allowExtraMeals ? "From " : ""}
                  {formatGbp(plan.priceGbp)}
                  <span
                    className={`block sm:inline ${plan.id === selectedPlanId ? "text-white/90" : "text-espresso/75"}`}
                  >
                    <span className="hidden sm:inline"> · </span>
                    {formatGbp(plan.priceGbp / plan.mealCount)} a meal
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section ref={mealsSectionRef} className="flex scroll-mt-24 flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-espresso">
            <StepBadge number={2} done={mealCount > 0 && mealsSatisfied} />
            Pick a meal for each day
          </h2>
          <span className="text-sm text-espresso/75">
            {allowExtraMeals
              ? `${selectedMeals.length} selected (min ${mealCount})`
              : `${selectedMeals.length} of ${mealCount} selected`}
          </span>
        </div>
        <p className="text-sm text-espresso/85">
          Choose which day each meal is delivered — not every dish is made
          every day, so the menu below changes as you switch days.
        </p>

        {selectedMeals.length > 0 && (
          <ul className="flex flex-col gap-2 rounded-xl border border-card-border bg-cream-dim/60 p-4 text-sm">
            {selectedMeals.map((meal, i) => (
              <li
                key={i}
                className="flex flex-col gap-1.5 rounded-lg border border-card-border/60 bg-white/70 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium text-terracotta-dark">
                      {formatDayTab(meal.date)}
                    </span>{" "}
                    — {dishName(meal.dishId)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeMeal(i)}
                    className="-my-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-espresso/70 hover:bg-cream-dim hover:text-terracotta-dark"
                    aria-label={`Remove ${dishName(meal.dishId)} on ${formatDayTab(meal.date)}`}
                  >
                    <Icon name="close" className="text-[20px]" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-espresso/75">
                  <label className="flex items-center gap-1.5">
                    <Icon name="schedule" className="text-[16px] text-terracotta-dark" />
                    <span className="sr-only">Delivery time for {dishName(meal.dishId)}</span>
                    <select
                      value={meal.time}
                      onChange={(e) => updateMealTime(i, e.target.value)}
                      className="min-h-11 rounded-lg border border-card-border bg-white px-3 text-base text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                    >
                      {deliveryTimeSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {formatTime12h(slot)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span>Arrives {formatGuaranteeWindow(meal.time)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Phones: day and category open the phone's own scrolling picker,
            like the delivery time. Bigger screens keep the chips below. */}
        <div className="grid grid-cols-2 gap-3 border-b border-card-border pb-4 sm:hidden">
          <label className="flex flex-col gap-1 text-sm font-medium text-espresso">
            Delivery day
            <select
              value={activeDate}
              onChange={(e) => setActiveDate(e.target.value)}
              className="w-full min-h-11 rounded-lg border border-card-border bg-white px-3 text-base text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
            >
              {eligibleDates.map((date) => {
                const count = selectedMeals.filter((m) => m.date === date).length;
                return (
                  <option key={date} value={date}>
                    {formatDayTab(date)}
                    {count > 0 ? ` · ${count} chosen` : ""}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-espresso">
            Category
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as Category | "all")}
              className="w-full min-h-11 rounded-lg border border-card-border bg-white px-3 text-base text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
            >
              <option value="all">All dishes</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="hidden gap-2 border-b border-card-border pb-4 sm:flex sm:flex-wrap">
          {eligibleDates.map((date) => {
            const count = selectedMeals.filter((m) => m.date === date).length;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={date === activeDate}
                onClick={() => setActiveDate(date)}
                className={`relative min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm transition active:scale-95 ${
                  date === activeDate
                    ? "border-terracotta bg-terracotta text-white shadow-sm"
                    : "border-card-border bg-white text-espresso hover:border-terracotta/50"
                }`}
              >
                {formatDayTab(date)}
                {count > 0 && (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 text-xs ${
                      date === activeDate ? "bg-white/25" : "bg-terracotta/10 text-terracotta"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-espresso/85">
          <label htmlFor="active-delivery-time" className="flex items-center gap-1.5">
            <Icon name="schedule" className="text-[16px] text-terracotta-dark" />
            Delivery time for meals on {formatDayTab(activeDate)}
          </label>
          <select
            id="active-delivery-time"
            value={activeTime}
            onChange={(e) => setActiveTime(e.target.value)}
            className="min-h-11 rounded-lg border border-card-border bg-white px-3 text-base text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
          >
            {deliveryTimeSlots.map((slot) => (
              <option key={slot} value={slot}>
                {formatTime12h(slot)}
              </option>
            ))}
          </select>
          <span className="text-espresso/70">Arrives {formatGuaranteeWindow(activeTime)}</span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="hidden gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              aria-pressed={categoryFilter === "all"}
              onClick={() => setCategoryFilter("all")}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm transition active:scale-95 ${
                categoryFilter === "all"
                  ? "border-sage bg-sage text-white"
                  : "border-card-border bg-white text-espresso hover:border-sage/50"
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm transition active:scale-95 ${
                  categoryFilter === cat
                    ? "border-sage bg-sage text-white"
                    : "border-card-border bg-white text-espresso hover:border-sage/50"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search dishes"
            enterKeyHint="search"
            placeholder="Search dishes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-11 w-full rounded-full border border-card-border bg-white px-4 text-base sm:ml-auto sm:w-64 text-espresso placeholder:text-espresso/60 focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
          />
        </div>

        {!allowExtraMeals && mealCount > 0 && selectedMeals.length >= mealCount && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-honey/60 bg-honey/15 px-4 py-3 text-sm text-espresso"
          >
            <Icon name="info" className="mt-0.5 shrink-0 text-[18px]" />
            Your plan is full. Remove a meal above to swap it, or choose a bigger plan.
          </p>
        )}

        {filteredDishes.length === 0 && (
          <p className="flex items-center gap-2 rounded-xl border border-card-border bg-cream-dim/60 px-4 py-3 text-sm text-espresso/75">
            <Icon name="search_off" className="shrink-0 text-[20px] text-espresso/60" />
            Nothing matches for this day — try a different category, search
            term, or day tab above.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {filteredDishes.map((dish) => {
            const isSelected = selectedMeals.some(
              (m) => m.dishId === dish.id && m.date === activeDate,
            );
            const isDisabled =
              !isSelected && !allowExtraMeals && selectedMeals.length >= mealCount;
            return (
              <button
                key={dish.id}
                type="button"
                disabled={isDisabled}
                onClick={() => toggleMeal(dish.id, activeDate, activeTime)}
                className={`relative flex flex-col overflow-hidden rounded-xl border bg-white text-left shadow-sm transition active:scale-[0.98] ${
                  isSelected
                    ? "border-terracotta shadow-md ring-2 ring-terracotta"
                    : "border-card-border"
                } ${isDisabled ? "opacity-40" : "hover:-translate-y-0.5 hover:border-terracotta/40 hover:shadow-md"}`}
              >
                {isSelected && (
                  <span className="absolute right-2 top-2 z-10 flex h-6 w-6 scale-100 items-center justify-center rounded-full bg-terracotta text-white shadow-sm transition-transform">
                    <Icon name="check" className="text-[16px] leading-none" />
                  </span>
                )}
                <div className="relative aspect-square w-full bg-cream-dim">
                  <Image
                    src={dish.imageUrl}
                    alt={dish.name}
                    fill
                    sizes="(min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                  {dish.dietaryTag && (
                    <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-xs font-medium text-sage shadow-sm">
                      {DIETARY_TAG_LABELS[dish.dietaryTag]}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1 p-4">
                  <span className="font-serif text-lg font-medium text-espresso">
                    {dish.name}
                  </span>
                  <p className="text-sm text-espresso/85">{dish.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section
        ref={checkoutSectionRef}
        className="flex scroll-mt-24 flex-col gap-4 rounded-xl border border-card-border bg-white p-6 shadow-sm"
      >
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-espresso">
          <StepBadge number={3} done={canCheckout} />
          Delivery &amp; payment
        </h2>
        <p className="flex items-start gap-1.5 text-sm text-espresso/85">
          <Icon name="schedule" className="mt-0.5 shrink-0 text-[18px] text-terracotta" />
          <span>
            Order by {formatTime12h(cutoffConfig.cutoffTime)} the day before
            delivery (e.g., order by {formatTime12h(cutoffConfig.cutoffTime)}{" "}
            Monday for Tuesday delivery). Choose a delivery time between{" "}
            {formatTime12h(cutoffConfig.deliveryWindowStart)} and{" "}
            {formatTime12h(cutoffConfig.deliveryWindowEnd)} — we guarantee
            your food arrives within 1 hour of the time you request. Dates
            are reserved upon payment.
          </span>
        </p>

        <form
          id="checkout-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (isSubmitting) return;
            if (canCheckout) handleCheckout();
            else showFirstProblem();
          }}
          className="grid grid-cols-1 gap-8 lg:grid-cols-[1.6fr_1fr]"
        >
          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            onFocus={handleDetailsFocus}
          >
            <label className="flex flex-col gap-1 text-sm text-espresso">
              Name
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("contactName")}
                required
              />
              {visibleError("contactName") && (
                <span id="field-contactName-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("contactName")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso">
              Phone
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                autoComplete="tel"
                inputMode="tel"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("contactPhone")}
                required
              />
              {visibleError("contactPhone") && (
                <span id="field-contactPhone-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("contactPhone")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso">
              Email
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("contactEmail")}
                required
              />
              {visibleError("contactEmail") && (
                <span id="field-contactEmail-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("contactEmail")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso sm:col-span-2">
              Address line 1
              <input
                type="text"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                autoComplete="address-line1"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("addressLine1")}
                required
              />
              {visibleError("addressLine1") && (
                <span id="field-addressLine1-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("addressLine1")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso sm:col-span-2">
              Address line 2
              <input
                type="text"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                autoComplete="address-line2"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso">
              Town/City
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                autoComplete="address-level2"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("city")}
                required
              />
              {visibleError("city") && (
                <span id="field-city-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("city")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso">
              Postcode
              <input
                type="text"
                value={postcode}
                onChange={(e) => setPostcode(e.target.value)}
                autoComplete="postal-code"
                autoCapitalize="characters"
                enterKeyHint="next"
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                {...fieldA11y("postcode")}
                required
              />
              {visibleError("postcode") && (
                <span id="field-postcode-error" className="flex items-start gap-1 text-sm text-red-700">
                  <Icon name="error" className="mt-0.5 shrink-0 text-[16px]" />
                  {visibleError("postcode")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm text-espresso sm:col-span-2">
              Notes / dietary restrictions (optional)
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-11 rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base aria-[invalid=true]:border-red-600 text-espresso focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                rows={2}
                maxLength={1000}
                placeholder="e.g. nut allergy, no dairy, leave at the door…"
              />
            </label>
            <div className="flex flex-col gap-2 text-sm sm:col-span-2">
              <span className="font-medium text-espresso">Payment method</span>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label
                  className={`flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 transition ${
                    paymentMethod === "stripe"
                      ? "border-terracotta bg-terracotta/5"
                      : "border-card-border bg-white hover:border-terracotta/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "stripe"}
                    onChange={() => {
                      setPaymentMethod("stripe");
                      track("order-payment-method", { method: "stripe" });
                    }}
                    className="h-5 w-5 accent-terracotta"
                  />
                  <Icon name="credit_card" className="text-[18px] text-terracotta" />
                  <span>
                    Pay by card now
                    <span className="block text-xs font-normal text-espresso/70">
                      Visa, Mastercard, Apple Pay
                    </span>
                  </span>
                </label>
                <label
                  className={`flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 transition ${
                    paymentMethod === "cash"
                      ? "border-terracotta bg-terracotta/5"
                      : "border-card-border bg-white hover:border-terracotta/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "cash"}
                    onChange={() => {
                      setPaymentMethod("cash");
                      track("order-payment-method", { method: "cash" });
                    }}
                    className="h-5 w-5 accent-terracotta"
                  />
                  <Icon name="payments" className="text-[18px] text-terracotta" />
                  Cash on delivery
                </label>
              </div>
            </div>
          </div>

          <div className="flex h-fit flex-col gap-4 rounded-xl border border-card-border bg-cream-dim/60 p-5 lg:sticky lg:top-20">
            <h3 className="font-serif text-lg font-medium text-espresso">
              Order summary
            </h3>

            {selectedPlan ? (
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-espresso/75">Plan</dt>
                  <dd className="font-medium text-espresso">{selectedPlan.label}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-espresso/75">Meals selected</dt>
                  <dd className="font-medium text-espresso">
                    {allowExtraMeals
                      ? `${selectedMeals.length} (min ${mealCount})`
                      : `${selectedMeals.length} of ${mealCount}`}
                  </dd>
                </div>
                {discountGbp > 0 && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-espresso/75">Subtotal</dt>
                      <dd className="font-medium text-espresso">{formatGbp(fullPriceGbp)}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-sage">
                        First order {FIRST_ORDER_DISCOUNT_PERCENT}% off (one per household)
                      </dt>
                      <dd className="font-medium text-sage">−{formatGbp(discountGbp)}</dd>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between border-t border-card-border pt-2">
                  <dt className="font-semibold text-espresso">Total</dt>
                  <dd className="font-semibold text-terracotta">
                    {formatGbp(totalPriceGbp)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-espresso/75">
                Choose a plan above to see your order summary.
              </p>
            )}

            {firstOrderOfferActive && (
              <p className="flex items-start gap-1.5 text-xs text-espresso/70">
                <Icon name="sell" className="mt-px shrink-0 text-[14px]" />
                {FIRST_ORDER_OFFER_TERMS}
              </p>
            )}

            {nextStepMessage && (
              <p className="flex items-start gap-1.5 text-sm text-espresso/75">
                <Icon name="info" className="mt-0.5 shrink-0 text-[16px]" />
                {nextStepMessage}
              </p>
            )}

            {submitError && (
              <p
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                role="alert"
              >
                <Icon name="error" className="shrink-0 text-[18px]" />
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className={`flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 font-semibold text-white shadow-md transition active:scale-[0.98] ${
                !isSubmitting
                  ? canCheckout
                    ? "bg-terracotta hover:bg-terracotta-dark hover:shadow-lg"
                    : "bg-terracotta/85 hover:bg-terracotta"
                  : "cursor-not-allowed bg-card-border text-espresso/60 shadow-none"
              }`}
            >
              <Icon name="lock" className="text-[18px]" />
              {isSubmitting
                ? paymentMethod === "cash"
                  ? "Placing order…"
                  : "Redirecting to payment…"
                : paymentMethod === "cash"
                  ? `Place order — pay ${selectedPlan ? formatGbp(totalPriceGbp) : ""} cash on delivery`
                  : `Pay ${selectedPlan ? formatGbp(totalPriceGbp) : ""}`}
            </button>

            <p className="flex items-center gap-1.5 text-xs text-espresso/70">
              <Icon name="lock" className="text-[14px]" />
              {paymentMethod === "cash"
                ? "Pay the driver in cash when your meals arrive."
                : "Card payments are handled securely by Stripe."}
            </p>

            <div className="flex flex-col gap-1.5 border-t border-card-border pt-3">
              <span className="text-sm text-espresso/75">Need help ordering?</span>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <a
                  href={SUPPORT_PHONE_TEL}
                  data-umami-event="contact"
                  data-umami-event-method="phone"
                  data-umami-event-location="order-page"
                  className="flex items-center gap-1 text-sm font-medium text-terracotta hover:underline"
                >
                  <Icon name="call" className="text-[16px]" />
                  Call {SUPPORT_PHONE_DISPLAY}
                </a>
                <a
                  href={SUPPORT_PHONE_WHATSAPP}
                  data-umami-event="contact"
                  data-umami-event-method="whatsapp"
                  data-umami-event-location="order-page"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-sm font-medium text-terracotta hover:underline"
                >
                  <Icon name="chat" className="text-[16px]" />
                  WhatsApp
                </a>
              </div>
            </div>
          </div>
        </form>
      </section>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-card-border bg-white/95 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur-sm"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-medium text-espresso">
              {selectedPlan
                ? allowExtraMeals
                  ? `${selectedMeals.length} meal${selectedMeals.length === 1 ? "" : "s"} (min ${mealCount})`
                  : `${selectedMeals.length} of ${mealCount} meal${mealCount === 1 ? "" : "s"}`
                : "Choose a plan"}
            </span>
            {selectedPlan && (
              <span className="text-base font-semibold text-terracotta-dark">
                {formatGbp(totalPriceGbp)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={(!canCheckout && !canScrollToCheckoutForm) || isSubmitting}
            onClick={() => {
              if (canCheckout) {
                handleCheckout();
              } else if (canScrollToCheckoutForm) {
                scrollToElement(checkoutSectionRef.current);
              }
            }}
            className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold shadow-md transition active:scale-[0.98] ${
              (canCheckout || canScrollToCheckoutForm) && !isSubmitting
                ? "bg-terracotta-dark text-white"
                : "cursor-not-allowed bg-card-border text-espresso/70 shadow-none"
            }`}
          >
            {canCheckout && <Icon name="lock" className="text-[16px]" />}
            {isSubmitting
              ? paymentMethod === "cash"
                ? "Placing order…"
                : "Redirecting…"
              : canCheckout
                ? paymentMethod === "cash"
                  ? "Place order"
                  : `Pay ${formatGbp(totalPriceGbp)}`
                : canScrollToCheckoutForm
                  ? "Your details ↓"
                  : !selectedPlan
                    ? "Choose a plan"
                    : `Pick ${mealCount - selectedMeals.length} more`}
          </button>
        </div>
      </div>
    </div>
  );
}
